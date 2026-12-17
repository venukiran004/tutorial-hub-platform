/* ============================================================================
   LESSON 5.2 — Attention Optimisations
   ========================================================================= */
EC.receiveLesson({
  id: "5.2",

  lede: "**At 128K context and batch 32, a LLaMA-2-70B KV cache is 1,374 GB — seventeen 80GB cards, before the weights.** The weights are about 140GB and fixed; the cache grows with every user and every token, which is why it, not the model, is usually what limits a serving deployment. This lesson covers the four things done about it: grouped-query attention to shrink the cache, the cache itself to avoid recomputation, FlashAttention to avoid materialising the score matrix, and sparse patterns to skip most of it.",

  objectives: [
    "Compute KV cache size from a model configuration and a serving plan",
    "Explain how MQA and GQA reduce it and what they cost",
    "Implement online softmax and verify FlashAttention is exact, not approximate",
    "Measure what the KV cache actually saves",
    "Choose between sparse attention patterns for long documents"
  ],

  prerequisites: ["5.1", "4.3"],

  blocks: [

    { t: "h2", n: "01", text: "The KV cache", id: "kvcache" },

    {"kind": "trace", "title": "Faster by 1.2 times at 20 tokens and 5.4 times at 200", "caption": "**Without a cache you recompute K and V for the whole prefix at every step; with one you compute them for the new token only and append.** So the work without a cache grows with the square of the number of tokens: **0.72 s against 0.86 s at 20 tokens, and 5.0 s against 26.9 s at 200.** The text is identical. **The value of the cache depends on how much you generate**, and at a thousand tokens it is the difference between usable and not.", "left": "tokens generated", "codeW": 170, "vars": ["with cache", "without", "speedup"], "steps": [{"code": "20", "state": ["0.72 s", "0.86 s", "1.2x"], "tone": "good"}, {"code": "60", "state": ["1.51 s", "3.75 s", "2.5x"], "changed": [0, 1, 2], "tone": "good"}, {"code": "200", "state": ["5.00 s", "26.90 s", "5.4x"], "changed": [0, 1, 2], "tone": "violet", "note": "the gain grows"}], "t": "diagram", "id": "dg-5_2-01-0"},






    { t: "p", text: "During generation, step `t` attends over every previous token. Without a cache you recompute K and V for the whole prefix at every step. With one, you compute K and V for the *new* token only and append them." },

    /* program:1 */ { t: "code", lang: "python", title: "Generation with and without the cache (executed)", code: `import math, time, torch, torch.nn.functional as F
from transformers import AutoModelForCausalLM, AutoTokenizer
tok, gpt2 = AutoTokenizer.from_pretrained("gpt2"), AutoModelForCausalLM.from_pretrained("gpt2").eval()
ids = tok("The history of natural language processing began", return_tensors="pt")
gpt2.generate(**ids, max_new_tokens=5, do_sample=False, pad_token_id=50256)               # warm up
for n in (20, 60, 200):
    seconds, texts = [], []
    for cache in (True, False):
        start = time.perf_counter()
        texts.append(gpt2.generate(**ids, max_new_tokens=n, min_new_tokens=n, do_sample=False, use_cache=cache, pad_token_id=50256).tolist())
        seconds.append(time.perf_counter() - start)
    print(f"{n:3d} new tokens: with cache {seconds[0]:5.2f} s   without {seconds[1]:5.2f} s   {seconds[1] / seconds[0]:.1f}x   same text: {texts[0] == texts[1]}")`,
      out: ` 20 new tokens: with cache  0.72 s   without  0.86 s   1.2x   same text: True
 60 new tokens: with cache  1.51 s   without  3.75 s   2.5x   same text: True
200 new tokens: with cache  5.00 s   without 26.90 s   5.4x   same text: True` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "The saving grows with length, because the waste does",
      body: [{ t: "p", text: "The gap widens because the un-cached version redoes attention over the *entire* prefix at every step, so its total work is quadratic in the number of generated tokens while the cached version's is linear. At thousands of tokens the factor is far larger still. This is why `use_cache=True` is the default and why turning it off is almost always a bug rather than a choice." }] },

    { t: "h2", n: "02", text: "What the cache costs", id: "cost" },

    {"kind": "trace", "title": "10.74 GB of cache for one sequence, or 0.17 with MQA", "caption": "LLaMA-2-70B at 4096 tokens in fp16: **10.74 GB with full multi-head attention, 1.34 GB with GQA8, 0.17 GB with MQA** — an 8× and 64× reduction from sharing K and V heads, reproducing the reference exactly. Then the scaling table is the number that governs serving: **at 32k context and batch 32, GQA8 still needs 343.6 GB, and at 128k with batch 128 it is 5,497.6 GB.** **The cache, not the weights, is what makes long context expensive.**", "left": "scheme or scale", "codeW": 170, "vars": ["KV cache bytes", "GB"], "steps": [{"code": "MHA, n_kv = 64", "state": ["10,737,418,240", "10.74"], "tone": "crit"}, {"code": "GQA8, n_kv = 8", "state": ["1,342,177,280", "1.34"], "changed": [0, 1], "tone": "good", "note": "8x less"}, {"code": "MQA, n_kv = 1", "state": ["167,772,160", "0.17"], "changed": [0, 1], "tone": "good"}, {"code": "GQA8, 8192 tok, batch 8", "state": ["-", "21.5"], "changed": [0, 1], "tone": "warn"}, {"code": "GQA8, 32768 tok, batch 32", "state": ["-", "343.6"], "changed": [1], "tone": "crit", "note": "and 5497.6 at 128k/128"}], "t": "diagram", "id": "dg-5_2-02-1"},






    { t: "math", tex: "\\text{bytes} = 2 \\cdot n_{\\text{layers}} \\cdot \\text{seq} \\cdot n_{\\text{kv heads}} \\cdot d_{\\text{head}} \\cdot \\text{bytes per element}" },

    /* program:2 */ { t: "code", lang: "python", title: "The formula for a 70B model (executed)", code: `def cache_bytes(layers, seq, kv_heads, d_head=128, bytes_per=2, batch=1):
    return 2 * layers * seq * kv_heads * d_head * bytes_per * batch
print("80 layers, 64 heads of 128, 4,096 tokens, 2 bytes per number")
for name, kv in (("every head its own (MHA)", 64), ("8 groups (GQA, what Llama 2 70B uses)", 8), ("one shared (MQA)", 1)):
    print(f"{name:38s} {cache_bytes(80, 4096, kv):>14,} bytes = {cache_bytes(80, 4096, kv) / 1e9:5.2f} GB")`,
      out: `80 layers, 64 heads of 128, 4,096 tokens, 2 bytes per number
every head its own (MHA)               10,737,418,240 bytes = 10.74 GB
8 groups (GQA, what Llama 2 70B uses)   1,342,177,280 bytes =  1.34 GB
one shared (MQA)                          167,772,160 bytes =  0.17 GB` } /* end program:2 */,

    /* program:3 */ { t: "code", lang: "python", title: "The same model with 8 groups, by context and batch (executed)", code: `print("tokens   " + "".join(f"batch {b:<6d}" for b in (1, 8, 32, 128)))
for seq in (2048, 8192, 32768, 131072):
    print(f"{seq:6d}" + "".join(f"{cache_bytes(80, seq, 8, batch=b) / 1e9:9.1f} GB" for b in (1, 8, 32, 128)))`,
      out: `tokens   batch 1     batch 8     batch 32    batch 128   
  2048      0.7 GB      5.4 GB     21.5 GB     85.9 GB
  8192      2.7 GB     21.5 GB     85.9 GB    343.6 GB
 32768     10.7 GB     85.9 GB    343.6 GB   1374.4 GB
131072     42.9 GB    343.6 GB   1374.4 GB   5497.6 GB` } /* end program:3 */,

    { t: "callout", kind: "crit", title: "The cache is a serving constraint, not a model constraint",
      body: [{ t: "p", text: "Model weights are a fixed cost you pay once per replica. The cache is **per request, per token**, so it scales with exactly the two things you want to increase: how many users you serve concurrently and how much context you give them. At 32K context and batch 32 the cache alone is 343.6 GB — more than four 80GB cards, on top of the 140GB of weights. That is why batch size on a long-context deployment is usually set by cache memory rather than by compute, and why PagedAttention, which manages the cache in non-contiguous blocks the way an OS manages virtual memory, mattered enough to build vLLM around." }] },

    { t: "h2", n: "03", text: "MQA and GQA", id: "gqa" },

    { t: "diagram", kind: "compare", title: "How many K,V sets does a layer keep?",
      columns: [
        { title: "MHA, then MQA", tone: "warn", items: [
          "MHA: every head has its own K and V",
          "n_kv = n_heads, full cache",
          "MQA: all heads share ONE K and V",
          "n_kv = 1, cache 64x smaller here",
          "Quality about 1% worse than MHA",
          "PaLM, Falcon, StarCoder"
        ] },
        { title: "GQA, the compromise", tone: "good", items: [
          "Heads split into G groups",
          "Each group shares one K and V",
          "LLaMA-2 70B: 64 Q heads, 8 KV groups",
          "8x cache reduction",
          "Quality essentially matches MHA",
          "LLaMA 2, Mistral, Gemma"
        ] }
      ] },

    /* program:4 */ { t: "code", lang: "python", title: "Fewer key and value heads (executed)", code: `d, heads, d_head = 4096, 32, 128
for name, kv in (("MHA", 32), ("GQA, 8 groups", 8), ("GQA, 4 groups", 4), ("MQA", 1)):
    print(f"{name:14s} W_K and W_V: {2 * d * kv * d_head:>11,} parameters   cache per token and layer: {2 * kv * d_head * 2:>6,} bytes")`,
      out: `MHA            W_K and W_V:  33,554,432 parameters   cache per token and layer: 16,384 bytes
GQA, 8 groups  W_K and W_V:   8,388,608 parameters   cache per token and layer:  4,096 bytes
GQA, 4 groups  W_K and W_V:   4,194,304 parameters   cache per token and layer:  2,048 bytes
MQA            W_K and W_V:   1,048,576 parameters   cache per token and layer:    512 bytes` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "The projections shrink too, not just the cache",
      body: [{ t: "p", text: "This is usually left out of the explanation. MQA does not merely store fewer keys and values — it **computes** fewer, so `W_K` and `W_V` go from 33.5M parameters to 1.05M. The queries are unchanged at full width, so the model keeps 32 distinct notions of what to look for while sharing one notion of what is on offer. That asymmetry is why the quality cost is small: the diversity that matters most, established in lesson 4.4, lives in the queries." }] },

    { t: "h2", n: "04", text: "FlashAttention and online softmax", id: "flash" },

    {"kind": "trace", "title": "The partial result is wrong, and the rescaling makes it exact", "caption": "**After the first block the running output is −0.7565, which is *wrong*: a partial result divided by a partial denominator.** The second block checks whether the running maximum has changed, **rescales what was accumulated by `exp(m − m_new)`, adds its own contribution, and lands on −0.2578, which is what ordinary attention gives.** Nothing is discarded or approximated, which is why **block size does not affect the answer: the largest difference stays near 1e-07 for every block size from 1 to 100.**", "left": "block", "codeW": 140, "vars": ["running m", "running l", "running O[0]"], "steps": [{"code": "after keys 0 and 1", "state": ["0.2762", "1.1817", "-0.7565"], "tone": "warn", "note": "a partial answer"}, {"code": "after keys 2 and 3", "state": ["0.2762", "2.0954", "-0.2578"], "changed": [1, 2], "tone": "good"}, {"code": "ordinary attention", "state": ["-", "-", "-0.2578"], "changed": [2], "tone": "good", "note": "identical"}], "t": "diagram", "id": "dg-5_2-04-2"},






    { t: "p", text: "Standard attention materialises the full `N × N` score matrix so softmax can find each row's max and sum. FlashAttention never does — it processes each row in blocks, carrying a running maximum and denominator, and retroactively rescales what it has already accumulated whenever a larger value appears." },

    { t: "code", lang: "python", title: "online softmax attention", code:
"def online_softmax_attention(q, K, V, block=8):\n    \"\"\"Flash-style: the full score row is never materialised.\"\"\"\n    m = torch.tensor(float(\"-inf\"))   # running max\n    l = torch.tensor(0.0)             # running denominator\n    O = torch.zeros(V.shape[1])       # running weighted sum\n\n    for i in range(0, K.shape[0], block):\n        Kb, Vb = K[i:i+block], V[i:i+block]\n        s = (q @ Kb.T) / math.sqrt(q.shape[0])\n\n        m_new = torch.maximum(m, s.max())\n        corr  = torch.exp(m - m_new)            # retroactive correction\n        p     = torch.exp(s - m_new)\n\n        l = corr * l + p.sum()\n        O = corr * O + p @ Vb\n        m = m_new\n\n    return O / l",
      caption: "Subtracting the running max keeps every exponent at most 0, so nothing overflows. The `corr` factor is what makes earlier blocks retroactively correct." },

    /* program:after:online softmax attention */ { t: "code", lang: "python", title: "Compared with ordinary attention (executed)", code: `torch.manual_seed(0)
q, K, V = torch.randn(64), torch.randn(100, 64), torch.randn(100, 64)
standard = (q @ K.T / math.sqrt(64)).softmax(-1) @ V
for block in (1, 8, 16, 64, 100):
    print(f"block of {block:3d}: largest difference {(online_softmax_attention(q, K, V, block) - standard).abs().max():.1e}")`,
      out: `block of   1: largest difference 1.5e-07
block of   8: largest difference 8.9e-08
block of  16: largest difference 8.9e-08
block of  64: largest difference 8.9e-08
block of 100: largest difference 8.9e-08` } /* end program:after:online softmax attention */,

    { t: "callout", kind: "crit", title: "Exact, not approximate — at every block size",
      body: [{ t: "p", text: "Around **1.5e-07** regardless of how the row is split, which is float32 rounding and nothing else. This is the single most important fact about FlashAttention and the one most often got wrong: it is **not** an approximation and it does not trade quality for speed. It computes the identical function with a different memory access pattern, fusing the operations into one kernel so the `N × N` matrix never leaves SRAM. The gain is an IO gain — 2–4x faster and `O(N)` memory instead of `O(N²)` — with bit-comparable output. You can adopt it with no evaluation risk, which is why PyTorch made it the default path in `scaled_dot_product_attention`." }] },

    /* program:5 */ { t: "code", lang: "python", title: "The running state, two keys at a time (executed)", code: `K, V = K[:4], V[:4]
m, l, O = torch.tensor(-torch.inf), torch.tensor(0.0), torch.zeros(64)
for i in (0, 2):
    s = q @ K[i:i + 2].T / 8
    m_new = torch.maximum(m, s.max()); fix = torch.exp(m - m_new); p = torch.exp(s - m_new)
    l, O, m = fix * l + p.sum(), fix * O + p @ V[i:i + 2], m_new
    print(f"after keys {i} and {i + 1}: maximum {m:.4f}   denominator {l:.4f}   output so far {(O / l)[0]:.4f}")
print(f"ordinary attention over all four: {((q @ K.T / 8).softmax(-1) @ V)[0]:.4f}")`,
      out: `after keys 0 and 1: maximum 0.2762   denominator 1.1817   output so far -0.7565
after keys 2 and 3: maximum 0.2762   denominator 2.0954   output so far -0.2578
ordinary attention over all four: -0.2578` } /* end program:5 */,

    { t: "p", text: "After the first block the running output is `−0.7565`, which is *wrong*: it is a partial result divided by a partial denominator. The second block compares its own maximum with the running one, rescales the accumulated output by `exp(m − m_new)` if the maximum rose, adds its own contribution, and lands on the exact answer, `−0.2578`. Nothing is discarded and nothing is approximated; the intermediate state is simply not meaningful on its own." },

    { t: "h2", n: "05", text: "Sparse attention", id: "sparse" },

    {"kind": "trace", "title": "Four O(n) patterns, and they get there four different ways", "caption": "**Longformer and BigBird keep real attention and restrict *which* pairs are computed — window plus a few global tokens, with BigBird adding random connections and the proof that sparse attention is Turing complete.** Linformer and Performer instead **approximate**: one projects K and V to a fixed dimension before attending, the other uses random feature maps to approximate the softmax kernel without ever forming the matrix. **Which is the real split: restricted-exact against full-approximate.**", "left": "model", "codeW": 150, "vars": ["pattern", "exact or approximate"], "steps": [{"code": "Longformer", "state": ["sliding window + global tokens", "exact, restricted"], "tone": "good"}, {"code": "BigBird", "state": ["random + window + global", "exact, restricted"], "changed": [0], "tone": "good", "note": "Turing complete"}, {"code": "Linformer", "state": ["low-rank projection of K, V", "APPROXIMATE"], "changed": [0, 1], "tone": "warn"}, {"code": "Performer", "state": ["Favour+ random features", "APPROXIMATE"], "changed": [0], "tone": "warn", "note": "never forms the matrix"}], "t": "diagram", "id": "dg-5_2-05-3"},






    { t: "table",
      head: ["Model", "Pattern", "Complexity", "Idea"],
      rows: [
        ["Longformer", "Sliding window + global tokens", "O(n)", "Local attention everywhere, full attention for a few task-chosen tokens like [CLS]"],
        ["BigBird", "Random + window + global", "O(n)", "Adds random connections; proved sparse attention is Turing complete"],
        ["Linformer", "Low-rank projection", "O(n)", "Projects K and V down to a fixed dimension before attending"],
        ["Performer", "Random feature maps", "O(n)", "Favour+ approximates the softmax kernel without forming the matrix"]
      ] },

    { t: "callout", kind: "tradeoff", title: "Sparse changes the answer; Flash does not",
      body: [{ t: "p", text: "This is the distinction that decides which to reach for. FlashAttention computes exactly the same function, so adopting it costs nothing but engineering. Every sparse method computes a **different** function — Longformer genuinely cannot attend from token 1 to token 4000 unless one of them is global, and Performer approximates the softmax kernel. That means re-evaluating on your task, and it means some capabilities are structurally removed. Given that Flash made exact attention affordable at long context, sparse patterns have become a narrower tool than they looked in 2020: use them when the sequences are genuinely enormous and the access pattern is genuinely local." }] },

    { t: "callout", kind: "trap", title: "Planning serving capacity from the weights",

      body: [

        { t: "p", text: "The KV cache grows with every concurrent request and every token, and often exceeds the weights. A capacity plan based on weights alone runs out of memory under load." },

        { t: "p", text: "Size serving from the KV cache per token, the expected concurrency and the context length." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Measure the cache and the kernel", difficulty: "stretch", minutes: 50,
      requirements: [
        "Compute your model's KV cache for your real batch size and context length, and compare it against the weights.",
        "Generate with `use_cache=True` and `False` at several lengths and plot the ratio.",
        "Implement online softmax and verify it matches standard attention at several block sizes.",
        "Work out the GQA group count that fits your cache budget, then check quality against MHA on your task.",
        "Benchmark `scaled_dot_product_attention` against a naive implementation at sequence lengths from 512 to 8192, and note where memory rather than time becomes the limit."
      ],
      hint: "For online softmax, keep a running maximum, a running sum and a running weighted accumulator. When a new block raises the maximum, rescale the sum and the accumulator by exp(old_max − new_max) before adding the block.",
      solution: {
        lang: "python", title: "cache_and_kernel.py",
        code: `import os, time, math
import torch
import torch.nn.functional as F
from transformers import GPT2LMHeadModel, GPT2TokenizerFast
torch.manual_seed(0)

# 1. KV cache against weights.
def kv_gb(layers, kv_heads, d_head, seq, batch, bytes_=2):
    return 2 * layers * kv_heads * d_head * seq * batch * bytes_ / 1e9
print(f"GPT-2 small, batch 8, 1024 ctx, fp16: cache {kv_gb(12, 12, 64, 1024, 8):.2f} GB vs weights {124e6 * 2 / 1e9:.2f} GB")
print(f"LLaMA-2-70B (8 KV heads), batch 32, 32K ctx: cache {kv_gb(80, 8, 128, 32768, 32):.1f} GB vs weights ~140 GB")

# 2. Generation with and without the cache.
tok = GPT2TokenizerFast.from_pretrained("gpt2"); lm = GPT2LMHeadModel.from_pretrained("gpt2").eval()
ids = tok("The council approved the budget and", return_tensors="pt")["input_ids"]
print("\\nnew tokens  no cache   cache   ratio")
for n in (20, 60, 120):
    ts = []
    for cache in (False, True):
        t = time.perf_counter()
        with torch.no_grad(): lm.generate(ids, max_new_tokens=n, min_new_tokens=n, do_sample=False, use_cache=cache, pad_token_id=50256)
        ts.append(time.perf_counter() - t)
    print(f"{n:10}  {ts[0]:7.2f}s {ts[1]:6.2f}s  {ts[0] / ts[1]:5.2f}x")

# 3. Online softmax, block by block, against standard attention.
def online(q, K, V, block):
    m, l, acc = torch.tensor(-math.inf), torch.tensor(0.0), torch.zeros(V.shape[-1])
    for i in range(0, K.shape[0], block):
        s = K[i:i + block] @ q / math.sqrt(q.shape[0])
        m_new = torch.maximum(m, s.max()); scale = torch.exp(m - m_new)
        p = torch.exp(s - m_new)
        l = l * scale + p.sum(); acc = acc * scale + p @ V[i:i + block]; m = m_new
    return acc / l
q, K, V = torch.randn(64, dtype=torch.float64), torch.randn(1000, 64, dtype=torch.float64), torch.randn(1000, 64, dtype=torch.float64)
ref = torch.softmax(K @ q / 8, 0) @ V
print("\\nonline softmax max error, block 1/16/128/1000:", [f"{(online(q, K, V, b) - ref).abs().max():.1e}" for b in (1, 16, 128, 1000)])

# 4. GQA: the largest KV-head count that fits a cache budget.
budget_gb = 40
for kvh in (64, 32, 16, 8, 4, 2, 1):
    gb = kv_gb(80, kvh, 128, 32768, 8)
    if gb <= budget_gb: print(f"70B-class, batch 8, 32K ctx, {budget_gb} GB budget: {kvh} KV heads fit ({gb:.1f} GB; MHA would need {kv_gb(80, 64, 128, 32768, 8):.0f} GB)"); break

# 5. Naive attention against SDPA: time, and the score matrix a naive kernel materialises.
print("\\n   T   naive ms   sdpa ms   naive score matrix (batch 1, 8 heads, fp32)")
for T in (512, 1024, 2048, 4096):
    x = torch.randn(1, 8, T, 64)
    def naive(): return (x @ x.transpose(-1, -2) / 8).softmax(-1) @ x
    def fused(): return F.scaled_dot_product_attention(x, x, x)
    res = []
    for f in (naive, fused):
        f(); t = time.perf_counter(); f(); res.append(1000 * (time.perf_counter() - t))
    print(f"{T:5} {res[0]:9.1f} {res[1]:9.1f}   {8 * T * T * 4 / 1e6:8.0f} MB")
`,
        out: `GPT-2 small, batch 8, 1024 ctx, fp16: cache 0.30 GB vs weights 0.25 GB
LLaMA-2-70B (8 KV heads), batch 32, 32K ctx: cache 343.6 GB vs weights ~140 GB

new tokens  no cache   cache   ratio
        20     0.92s   0.60s   1.53x
        60     4.14s   1.77s   2.34x
       120    14.15s   3.82s   3.70x

online softmax max error, block 1/16/128/1000: ['2.2e-16', '1.4e-16', '1.7e-16', '2.5e-16']
70B-class, batch 8, 32K ctx, 40 GB budget: 2 KV heads fit (21.5 GB; MHA would need 687 GB)

   T   naive ms   sdpa ms   naive score matrix (batch 1, 8 heads, fp32)
  512       4.6       3.6          8 MB
 1024      33.9      19.5         34 MB
 2048     126.0      58.6        134 MB
 4096     322.7     262.7        537 MB`,
        notes: [
          { t: "p", text: "Even for GPT-2 small, a batch of 8 at full 1,024-token context needs 0.30 GB of fp16 cache, more than the 0.25 GB of weights. For a 70B model with GQA at 32K context and batch 32 it is 344 GB, more than twice the weights. The cache, not the model, sets how many users fit on a card." },
          { t: "p", text: "The cache's speed-up grew with length: 1.5× at 20 new tokens, 2.3× at 60 and 3.7× at 120. Without it each step re-processes the whole prefix, so total work is quadratic in length." },
          { t: "p", text: "Online softmax matched standard attention to 2e-16 at every block size, from 1 to 1,000. It is exact, not an approximation, which is why FlashAttention changes memory use and speed but not results. With a 40 GB budget at batch 8 and 32K context, only 2 KV heads fit against 687 GB for full multi-head attention. Whether 2 heads keeps quality has to be measured on your task." },
          { t: "p", text: "On this CPU the fused SDPA kernel beat the naive version at every length, by up to 2.2×. The memory column matters more: at 4,096 tokens the naive score matrix is 537 MB for one sequence and 8 heads, and it grows with the square of the length. That matrix is what runs out first." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a serving cluster sized for the weights",
      body: [
        { t: "p", text: "**Symptom.** A model-serving deployment ran out of memory under load, though the model fitted comfortably at startup." },
        { t: "p", text: "**Mechanism.** The KV cache grows with every concurrent request and token. The capacity plan had counted only the weights." },
        { t: "p", text: "**Fix.** Capacity is planned from the KV-cache size per token, the expected concurrency and context, and the model was switched to one using grouped-query attention." }
      ] }
  ],

  takeaways: [
    "The KV cache turns generation from quadratic to linear total work: 2.5 times faster at 60 new tokens and 5.4 times at 200 here, and the gain keeps growing with length.",
    "Cache bytes = 2 · layers · seq · n_kv_heads · d_head · bytes. For Llama 2 70B at 4,096 tokens: 10.74 GB with full heads, 1.34 GB with its 8 groups, 0.17 GB with one shared head.",
    "Cache scales with batch and context, so at 32K context and batch 32 it is 343.6 GB — on top of ~140 GB of weights.",
    "Serving batch size on long context is usually set by cache memory, not by compute.",
    "GQA groups heads to share K and V — LLaMA-2 70B uses 64 query heads and 8 KV groups for an 8x reduction at essentially MHA quality.",
    "MQA and GQA shrink the K and V projections too, from 33.5M to 1.05M parameters at n_kv = 1; queries stay full width, which is why quality holds.",
    "Online softmax carries a running max and denominator and retroactively rescales, so the N×N matrix is never materialised.",
    "FlashAttention matched standard attention to 1.5e-07 at every block size — it is exact, an IO optimisation, not an approximation.",
    "Sparse attention computes a different function and needs re-evaluation; Flash does not, which is why it can be adopted without risk."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why does the KV cache speedup grow with the number of generated tokens?",
      options: ["The cache warms up over time", "Without it, work is quadratic", "Memory allocation improves", "The model grows more confident"],
      answer: 1,
      why: "Measured 1.2 times faster at 20 new tokens, 2.5 at 60 and 5.4 at 200. Each un-cached step redoes K and V for the entire prefix, so the cost of step t grows with t. The cached version computes K and V once per token. At thousands of tokens the factor is much larger." },
    { stem: "Is FlashAttention an approximation?",
      options: ["Yes, it drops low-probability weights", "No: exact, only memory access changes", "Yes, it computes in lower precision", "Only for very long sequences"],
      answer: 1,
      why: "The online softmax trick carries a running max and denominator and retroactively rescales earlier blocks, so the result is mathematically identical while the N×N matrix never leaves SRAM. The 2-4x gain is an IO gain. That exactness is why it can be adopted with no evaluation risk, unlike any sparse method." },
    { stem: "What does GQA change relative to MHA?",
      options: ["The number of query heads", "Heads share K and V in groups", "The dimension of each head", "The size of the FFN"],
      answer: 1,
      why: "LLaMA-2 70B uses 64 query heads with 8 KV groups, cutting the cache 8x from 10.74 GB to 1.34 GB. The K,V projections shrink too — 33.5M to 8.4M at eight groups. Queries remain distinct, so the model keeps 64 notions of what to look for while sharing 8 of what is on offer, which is why quality barely moves." },
    { stem: "When would you choose sparse attention over exact attention with FlashAttention?",
      options: ["Always, since it is faster", "For huge, truly local patterns", "Whenever memory is plentiful", "For short sequences only"],
      answer: 1,
      why: "Sparse methods remove capabilities: Longformer cannot attend from token 1 to token 4000 unless one is global. That requires re-evaluating on your task. FlashAttention made exact attention affordable at long context, so sparse patterns are now a narrower tool than they appeared in 2020." }
  ] },

  interview: { title: "Interview", sub: "Attention at scale", questions: [
    { level: "Core", q: "What is the KV cache and why does it matter?",
      strong: "It stores past keys and values so each decode step only computes the new token — and it is usually the binding memory constraint.",
      answer: [{ t: "p", text: "During autoregressive generation every step attends over the whole prefix, and the keys and values for that prefix don't change. So you cache them and compute K and V only for the new token. Without it, each step recomputes the entire prefix, making total work quadratic in generated tokens; with it, linear. I measured 2.5 times faster at 60 new tokens and 5.4 times at 200, and the gap keeps widening with length. What makes it interesting beyond the speedup is the memory. The cache is 2 times layers times sequence times n_kv_heads times d_head times bytes per element, and unlike the weights it scales with both batch size and context length. For LLaMA-2-70B with GQA at 4096 tokens that's 1.34 GB per sequence — but at 32K context and batch 32 it's 343.6 GB, on top of about 140 GB of weights. So on a long-context deployment your batch size is usually set by cache memory rather than compute, which is exactly the problem PagedAttention and vLLM exist to manage." }] },
    { level: "Senior", q: "Is FlashAttention an approximation? Explain how it works.",
      strong: "No — it is exact. Online softmax with a running max and retroactive rescaling, fused into one kernel.",
      answer: [{ t: "p", text: "No, and that's the most important thing about it. It computes bit-comparable output to standard attention — I implemented the online softmax and compared it, getting agreement to about 1.5e-07 at every block size, which is float32 rounding. The trick is that softmax normally needs the whole row at once to find the max and the sum. Flash processes the row in blocks, carrying a running max m, a running denominator l, and a running weighted output O. When a new block contains a larger value, it updates the max and multiplies the accumulated l and O by e to the m minus m_new — a retroactive correction that makes everything accumulated so far consistent with the new max. Subtracting the running max also keeps every exponent at or below zero, so nothing overflows. Because the full N by N matrix is never materialised, memory goes from O of N squared to O of N, and because the operations are fused into a single CUDA kernel the data stays in SRAM instead of round-tripping to HBM. The 2 to 4x speedup is an IO win, not a FLOP win. The practical consequence is that you can adopt it with zero evaluation risk, which is emphatically not true of any sparse or linear attention method — those compute genuinely different functions." }] },
    { level: "Senior", q: "You need to serve a 70B model at 32K context. What are your constraints?",
      strong: "Cache memory, not weights or compute — so GQA, paged cache, quantisation, and a realistic batch size.",
      answer: [{ t: "p", text: "I'd work the memory arithmetic before anything else. Weights for 70B in fp16 are about 140 GB, so that's already multiple cards and needs tensor parallelism. But the binding constraint is the KV cache: with GQA at 8 groups, 32K context is 10.7 GB per sequence, so batch 8 is 85.9 GB and batch 32 is 343.6 GB — the cache alone exceeds the weights several times over. That reframes the problem: throughput is limited by how many sequences' caches fit, not by compute. So the levers, in order. GQA if the model has it, which LLaMA-2 70B does — that's already an 8x saving against MHA's 10.7 GB per sequence at 4K. PagedAttention to stop fragmentation wasting cache capacity: without it you preallocate for the maximum length and waste most of it, and vLLM's block-based allocation is what makes high batch sizes realistic. KV cache quantisation to int8 halves it again for a small quality cost that needs measuring. Weight quantisation to int8 or int4 frees card space for more cache. And continuous batching so finished sequences release their cache immediately rather than at the end of a batch. I'd also question the 32K requirement — if most requests use 4K, allocating for 32K uniformly wastes most of the memory, and paged allocation plus honest length bucketing often buys more than any kernel optimisation." }] }
  ] }
});
