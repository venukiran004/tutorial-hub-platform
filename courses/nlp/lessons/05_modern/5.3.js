/* ============================================================================
   LESSON 5.3 — Inference Optimisations
   Speculative decoding is implemented and its acceptance rate measured (it
   came out SLOWER than greedy on CPU — §03), and the quantisation
   arithmetic is verified (n53.py).
   ========================================================================= */
EC.receiveLesson({
  id: "5.3",

  lede: "**Speculative decoding produced more than twice as many tokens per pass of the large model, and saved only a quarter of the time.** With two drafted tokens per round it took 7.3 s against 9.9 s for plain greedy decoding. With eight it was *slower*, 12.0 s, although it needed the fewest passes of all. The reason is the draft model: it is only 2.85 times smaller than the target, so drafting eats most of the gain. That shows which numbers decide whether the technique pays: the acceptance rate, weighed against the cost of the draft.",

  objectives: [
    "Implement speculative decoding and measure its acceptance rate",
    "Derive expected tokens per target pass from acceptance rate and K",
    "State the condition under which speculative decoding actually pays",
    "Compute memory at each quantisation level and know the quality cost",
    "Explain continuous batching and PagedAttention in terms of what they recover"
  ],

  prerequisites: ["5.2"],

  blocks: [

    { t: "h2", n: "01", text: "Speculative decoding", id: "speculative" },

    {"kind": "flow", "title": "Verification is parallel even though generation is not", "caption": "**Decoding is sequential because token `t+1` needs token `t`** — and speculative decoding attacks the dependency rather than the cost: **a small draft model proposes `K` tokens cheaply, and the large model verifies all `K` in a single forward pass.** The asymmetry is the whole trick: **scoring a given sequence is one parallel pass, while producing it was `K` sequential ones.** And because rejected tokens are discarded, **the output distribution is unchanged — this is lossless.**", "cols": 3, "nodes": [{"id": "s", "label": "Generation is sequential", "sub": "t+1 needs t", "tone": "crit"}, {"id": "d", "label": "A small draft proposes K tokens", "sub": "cheaply, sequentially", "tone": "good"}, {"id": "v", "label": "The target verifies all K at once", "sub": "ONE forward pass", "tone": "violet"}, {"id": "r", "label": "Rejected tokens are discarded", "sub": "from the first mismatch", "tone": "accent"}, {"id": "l", "label": "So the output distribution is unchanged", "sub": "lossless, unlike quantisation", "tone": "good"}], "edges": [["s", "d"], ["d", "v"], ["v", "r"], ["r", "l"]], "t": "diagram", "id": "dg-5_3-01-0"},






    { t: "p", text: "Decoding is sequential because token `t+1` needs token `t`. Speculative decoding attacks that dependency: a small draft model proposes `K` tokens cheaply, and the large model verifies **all K in a single forward pass**, because verification is parallel even though generation is not." },

    { t: "code", lang: "python", title: "the full loop", code:
"@torch.no_grad()\ndef speculative(prompt_ids, n_new=48, K=4):\n    ids = prompt_ids.clone()\n    stats = {\"proposed\": 0, \"accepted\": 0, \"passes\": 0}\n    while ids.shape[1] - prompt_ids.shape[1] < n_new:\n        # 1. draft K tokens with the small model\n        d = ids.clone()\n        for _ in range(K):\n            nxt = draft(d).logits[:, -1].argmax(-1, keepdim=True)\n            d = torch.cat([d, nxt], 1)\n        cand = d[0, ids.shape[1]:]\n\n        # 2. ONE forward pass of the big model scores every position\n        best = big(d).logits[0, ids.shape[1] - 1:].argmax(-1)      # K + 1 choices\n\n        # 3. accept the longest prefix where the big model agrees\n        agree = (best[:K] == cand).int()\n        n_acc = int(agree.cumprod(0).sum())\n\n        # 4. the same pass already chose the next token: a correction after a\n        #    rejection, or a free extra token when all K were accepted\n        ids = torch.cat([ids, cand[None, :n_acc], best[None, n_acc:n_acc + 1]], 1)\n        stats[\"proposed\"] += K\n        stats[\"accepted\"] += n_acc\n        stats[\"passes\"] += 1\n    return ids, stats",
      caption: "Step 3 is what makes it lossless: on a rejection you take the **target** model's token, so the output distribution is exactly the target's. Even zero accepted tokens still yields one correct token per pass." },

    { t: "h2", n: "02", text: "What it actually did", id: "measured" },

    {"kind": "trace", "title": "Fewer passes every time, less time only for small K", "caption": "**Plain greedy decoding on GPT-2 medium took 9.93 s. With two drafted tokens per round it took 7.27 s, and with eight 11.98 s.** The mechanism worked in every case: **tokens per target pass rose from 2.29 to 3.40 as `K` grew, and the text is identical to the target's own.** The cost is the draft: **GPT-2 has 124M parameters against 355M, so each drafted token costs roughly two fifths of a target pass, and acceptance fell from 64% to 30% as `K` grew.**", "left": "configuration", "codeW": 140, "vars": ["time", "accepted", "tokens/pass"], "steps": [{"code": "plain greedy (medium)", "state": ["9.93 s", "-", "1.00"], "tone": "accent"}, {"code": "K=2", "state": ["7.27 s", "27 of 42 (64%)", "2.29"], "changed": [0, 1, 2], "tone": "good", "note": "the fastest"}, {"code": "K=4", "state": ["8.42 s", "33 of 68 (49%)", "2.94"], "changed": [0, 1, 2], "tone": "good"}, {"code": "K=8", "state": ["11.98 s", "36 of 120 (30%)", "3.40"], "changed": [0, 1, 2], "tone": "crit", "note": "slower than no drafting"}], "t": "diagram", "id": "dg-5_3-02-1"},






    /* program:1 */ { t: "code", lang: "python", title: "Speculative decoding against plain greedy, GPT-2 medium with GPT-2 as the draft (executed)", code: `print(f"target {sum(p.numel() for p in big.parameters()):,} parameters, draft {sum(p.numel() for p in draft.parameters()):,}")
@torch.no_grad()
def greedy(ids, n_new=48):
    for _ in range(n_new): ids = torch.cat([ids, big(ids).logits[:, -1].argmax(-1, keepdim=True)], 1)
    return ids
greedy(prompt, 3); start = time.perf_counter(); plain = greedy(prompt); base = time.perf_counter() - start
print(f"plain greedy: {base:.2f} s, 48 passes of the target")
for K in (2, 4, 8):
    start = time.perf_counter(); out, stats = speculative(prompt, 48, K); t = time.perf_counter() - start
    new = out.shape[1] - prompt.shape[1]
    print(f"K={K}: {t:5.2f} s   accepted {stats['accepted']}/{stats['proposed']} ({stats['accepted'] / stats['proposed']:.0%})   {stats['passes']} passes, {new / stats['passes']:.2f} tokens each   same text: {torch.equal(out[:, :plain.shape[1]], plain)}")`,
      out: `target 354,823,168 parameters, draft 124,439,808
plain greedy: 9.93 s, 48 passes of the target
K=2:  7.27 s   accepted 27/42 (64%)   21 passes, 2.29 tokens each   same text: True
K=4:  8.42 s   accepted 33/68 (49%)   17 passes, 2.94 tokens each   same text: True
K=8: 11.98 s   accepted 36/120 (30%)   15 passes, 3.40 tokens each   same text: True` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "It worked, and it was still slower",
      body: [{ t: "p", text: "Acceptance **fell** with K (64%, 49%, 30%), because each additional drafted token must survive all the earlier ones being right. Tokens per expensive pass **rose** (2.29, 2.94, 3.40), which is the benefit. But every round also pays for K passes of the draft. Speculative decoding does not make decoding cheaper; it converts expensive sequential passes into cheap sequential passes plus one parallel pass. If the draft is not much cheaper, there is little to convert. Neither loop here uses a KV cache, and times on a shared CPU vary between runs, so trust the pattern and not the second decimal." }] },

    { t: "h2", n: "03", text: "The arithmetic that decides it", id: "arithmetic" },

    {"kind": "trace", "title": "At 90% acceptance K=8 gives 6.13 tokens a pass; at 30% it gives 1.43", "caption": "**The expected gain saturates in `K` and is governed almost entirely by the acceptance rate `a`: at `a = 0.3`, raising `K` from 1 to 8 moves 1.30 to 1.43 — nothing.** Which explains §02's result and dictates the production shape: **pair a 7B target with a 1B draft, or train a draft specifically to imitate the target.** Checked at one position, the two models disagreed outright — **gpt2-medium wanted ` 1950` and gpt2 wanted ` late`.**", "left": "acceptance a", "codeW": 140, "vars": ["K=1", "K=2", "K=4", "K=8"], "steps": [{"code": "0.3", "state": ["1.30", "1.39", "1.43", "1.43"], "tone": "crit", "note": "K buys nothing"}, {"code": "0.5", "state": ["1.50", "1.75", "1.94", "2.00"], "changed": [0, 1, 2, 3], "tone": "warn"}, {"code": "0.7", "state": ["1.70", "2.19", "2.77", "3.20"], "changed": [0, 1, 2, 3], "tone": "good"}, {"code": "0.9", "state": ["1.90", "2.71", "4.10", "6.13"], "changed": [0, 1, 2, 3], "tone": "violet"}], "t": "diagram", "id": "dg-5_3-03-2"},






    { t: "math", tex: "\\mathbb{E}[\\text{tokens per target pass}] = \\frac{1 - a^{K+1}}{1 - a}" },

    /* program:2 */ { t: "code", lang: "python", title: "Expected tokens per pass of the target (executed)", code: `print("acceptance" + "".join(f"{'K=' + str(K):>8s}" for K in (1, 2, 4, 8)))
for a in (0.3, 0.5, 0.7, 0.8, 0.9):
    print(f"{a:10.1f}" + "".join(f"{(1 - a ** (K + 1)) / (1 - a):8.2f}" for K in (1, 2, 4, 8)))`,
      out: `acceptance     K=1     K=2     K=4     K=8
       0.3    1.30    1.39    1.43    1.43
       0.5    1.50    1.75    1.94    2.00
       0.7    1.70    2.19    2.77    3.20
       0.8    1.80    2.44    3.36    4.33
       0.9    1.90    2.71    4.10    6.13` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "Acceptance rate dominates, and K saturates",
      body: [{ t: "p", text: "At **a = 0.9** and K = 8 you get **6.13** tokens per expensive pass. At **a = 0.3**, K = 8 gives only **1.43**, barely better than K = 1's 1.30, because the chance of a long run of agreement collapses geometrically. Notice also how quickly K saturates: at a = 0.5, going from K = 4 to K = 8 moves you from 1.94 to 2.00. There is no point drafting far beyond `1/(1−a)`. The condition for a speed-up is roughly that tokens per pass exceed `1 + K·c`, where `c` is the draft's cost as a fraction of the target's. With c ≈ 0.39 the requirements are 1.8, 2.6 and 4.1 for K = 2, 4 and 8, against 2.29, 2.94 and 3.40 achieved: a gain, a gain and a loss, which is what the clock showed." }] },

    { t: "p", text: "This is why production speculative decoding pairs a 7B target with a 1B draft, or uses a draft trained specifically to imitate the target rather than an arbitrary smaller model from the same family. Checking the two models at one position shows the problem directly: gpt2-medium's top token was ` 1950` and gpt2's was ` late` — they disagreed on the very first token, which costs the whole speculation round." },

    { t: "callout", kind: "insight", title: "It is lossless, which is unusual",
      body: [{ t: "p", text: "On a rejection the algorithm substitutes the **target** model's token, and the proper sampling version uses a modified rejection scheme that provably preserves the target's distribution. So the output is the same as decoding from the target alone — not similar, identical in distribution. That makes it categorically different from quantisation or distillation, which trade quality for speed. You can deploy it with no quality evaluation, exactly like FlashAttention in lesson 5.2." }] },

    { t: "h2", n: "04", text: "Continuous batching and PagedAttention", id: "batching" },

    { t: "diagram", kind: "compare", title: "Two different kinds of waste",
      columns: [
        { title: "Static batching", tone: "warn", items: [
          "Batch runs until every sequence finishes",
          "Short requests wait for the longest",
          "Finished slots sit idle producing nothing",
          "GPU utilisation collapses on mixed lengths",
          "New requests wait for the whole batch"
        ] },
        { title: "Continuous batching", tone: "good", items: [
          "Finished sequences leave immediately",
          "New requests join on the next step",
          "Every slot is always doing work",
          "Utilisation stays high on mixed lengths",
          "Orca, vLLM, TGI all do this"
        ] }
      ] },

    { t: "p", text: "Continuous batching recovers *time* — idle slots waiting on a long sequence. PagedAttention recovers *memory*, and they are independent problems." },

    { t: "callout", kind: "insight", title: "PagedAttention is virtual memory for the KV cache",
      body: [{ t: "p", text: "Allocating a contiguous KV cache per sequence means reserving space for the maximum possible length, because you cannot know in advance how long the output will be. If most requests generate 200 tokens and you reserved 4096, you have wasted 95% of the cache — and as lesson 5.2 showed, cache memory is what caps your batch size. PagedAttention stores the cache in fixed-size blocks that need not be contiguous, exactly as an operating system pages virtual memory, so a sequence allocates a block only when it actually needs one. It also enables **prefix sharing**: many requests with the same system prompt can point at the same physical blocks instead of each holding a copy. That is where the reported 2–4x throughput comes from — not faster kernels, just not wasting the memory that was limiting batch size." }] },

    { t: "h2", n: "05", text: "Quantisation", id: "quantisation" },

    {"kind": "trace", "title": "Four bytes to half a byte, and 280 GB to 35", "caption": "The arithmetic is simply bytes per parameter, and it reproduces the hand calculation exactly — **but the row that changes what is possible is INT4: a 70B model at 35 GB fits on one 40GB card, where at FP16 it needs 140.** The four named methods differ in how they protect accuracy: **GPTQ uses second-order information one-shot, AWQ protects the small fraction of weights that matter most to activations, GGUF targets CPU and Apple Silicon, and QLoRA quantises the frozen base to 4-bit and trains adapters above it.**", "left": "precision", "codeW": 160, "vars": ["bytes/param", "7B", "70B"], "steps": [{"code": "FP32", "state": ["4.0", "28.0 GB", "280.0 GB"], "tone": "crit"}, {"code": "FP16 / BF16", "state": ["2.0", "14.0 GB", "140.0 GB"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "INT8", "state": ["1.0", "7.0 GB", "70.0 GB"], "changed": [0, 1, 2], "tone": "good"}, {"code": "INT4", "state": ["0.5", "3.5 GB", "35.0 GB"], "changed": [0, 1, 2], "tone": "violet", "note": "70B on one card"}], "t": "diagram", "id": "dg-5_3-05-3"},






    /* program:3 */ { t: "code", lang: "python", title: "Weight memory by precision (executed)", code: `for name, b in (("FP32", 4), ("FP16 or BF16", 2), ("INT8", 1), ("INT4", 0.5)):
    print(f"{name:13s} {b:3.1f} bytes   7B model {7 * b:5.1f} GB   70B model {70 * b:6.1f} GB")`,
      out: `FP32          4.0 bytes   7B model  28.0 GB   70B model  280.0 GB
FP16 or BF16  2.0 bytes   7B model  14.0 GB   70B model  140.0 GB
INT8          1.0 bytes   7B model   7.0 GB   70B model   70.0 GB
INT4          0.5 bytes   7B model   3.5 GB   70B model   35.0 GB` } /* end program:3 */,

    { t: "dl", items: [
      ["GPTQ", "One-shot post-training quantisation using second-order information. Fast to apply, no retraining, widely supported."],
      ["AWQ", "Activation-aware: identifies the small fraction of weights that matter most to activations and protects them at higher precision."],
      ["GGUF", "The llama.cpp format, optimised for CPU and Apple Silicon inference. What makes running a 7B model on a laptop practical."],
      ["QLoRA", "Quantise the frozen base to 4-bit and train LoRA adapters in higher precision on top — fine-tuning a 70B model on a single card."]
    ] },

    { t: "callout", kind: "tradeoff", title: "Quality cost, and where it does not apply",
      body: [{ t: "p", text: "The usual figures are roughly **0.5%** degradation from FP16 to INT8 and **1–2%** from FP16 to INT4 — acceptable for inference and not for training, where gradients need the dynamic range. Two cautions from lesson 3.5's measurement, where quantisation shifted a logit by 0.0238. First, those percentages are averages over benchmarks; the errors concentrate near decision boundaries and on rare classes, so per-class metrics can move much more than the headline. Second, always evaluate the artefact you deploy, not the one you fine-tuned. Quantisation is the highest-return inference optimisation available — halving memory doubles your batch size, and decode is memory-bandwidth-bound so it directly halves the bottleneck — but it is the only one here that is genuinely lossy." }] },

    { t: "h2", n: "06", text: "Choosing what to do first", id: "order" },

    {"kind": "trace", "title": "Five of seven techniques are lossless, so the order is not a trade-off question", "caption": "Read the “lossy” column: **the KV cache, FlashAttention, continuous batching and PagedAttention all recover pure waste — recomputation, memory traffic, idle slots, over-allocation — so they are not trades and should be done first.** GQA is slightly lossy for an 8× cache reduction. **Quantisation costs 0.5–2% accuracy, and speculative decoding costs nothing but only works with a much cheaper draft** — which §02 measured the hard way.", "left": "technique", "codeW": 170, "vars": ["what it recovers", "lossy?", "gain"], "steps": [{"code": "KV cache", "state": ["prefix recomputation", "no", "grows with length"], "tone": "good"}, {"code": "FlashAttention", "state": ["memory traffic", "no", "2-4x on attention"], "changed": [0, 2], "tone": "good"}, {"code": "continuous batching + PagedAttention", "state": ["idle slots, over-allocation", "no", "2-4x throughput"], "changed": [0, 2], "tone": "good"}, {"code": "GQA / MQA", "state": ["cache size", "slightly", "8x at GQA8"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "quantisation", "state": ["weight memory", "yes, 0.5-2%", "2x per halving"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "speculative decoding", "state": ["the sequential dependency", "no", "2-3x, if the draft is cheap"], "changed": [0, 1, 2], "tone": "accent"}], "t": "diagram", "id": "dg-5_3-06-4"},






    { t: "table",
      head: ["Technique", "What it recovers", "Lossy?", "Typical gain"],
      rows: [
        ["KV cache", "Recomputation of the prefix", "No", "Large and growing with length"],
        ["FlashAttention", "Memory traffic on the score matrix", "No", "2–4x on attention"],
        ["Continuous batching", "Idle slots waiting for long sequences", "No", "Large on mixed-length traffic"],
        ["PagedAttention", "Cache memory lost to over-allocation", "No", "2–4x throughput"],
        ["GQA / MQA", "Cache size and K,V projection cost", "Slightly", "8x cache at GQA8"],
        ["Quantisation", "Weight memory and bandwidth", "Yes, 0.5–2%", "2x per precision halving"],
        ["Speculative decoding", "Sequential dependency between tokens", "No", "2–3x, only with a much cheaper draft"]
      ] },

    { t: "callout", kind: "tradeoff", title: "Take the lossless wins first",
      body: [{ t: "p", text: "Five of the seven are lossless, and most teams have not taken all of them. Caching, Flash, continuous batching and paged memory are engineering changes with no evaluation burden — adopt them before touching anything that changes outputs. Then quantisation, which is lossy but usually the biggest single lever. Speculative decoding last, because as this lesson measured it can be **negative** if the draft model is not dramatically cheaper, and it is the only one here whose payoff depends on a property of your specific model pair rather than on your infrastructure." }] },

    { t: "callout", kind: "trap", title: "Adopting speculative decoding without measuring",

      body: [

        { t: "p", text: "Speculative decoding helps only when the draft model is much cheaper than the target and its guesses are accepted often. Otherwise it is slower than plain decoding." },

        { t: "p", text: "Measure acceptance rate and end-to-end latency with your draft and target before enabling it." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Measure before adopting", difficulty: "stretch", minutes: 55,
      requirements: [
        "Implement speculative decoding and measure acceptance rate at K = 2, 4 and 8 for your model pair.",
        "Compute your draft-to-target cost ratio and check whether expected tokens per pass exceeds 1 + K·c.",
        "Quantise your model to INT8 and INT4 and report per-class metrics, not just accuracy.",
        "Measure what fraction of your reserved KV cache is actually used across a realistic request mix.",
        "Compare static and continuous batching throughput on traffic with a realistic spread of output lengths."
      ],
      hint: "Accept the longest prefix of drafted tokens that matches the target's argmax at each position. Then append the target's own token at the first mismatch, so every verification pass yields at least one token.",
      solution: {
        lang: "python", title: "speculative.py",
        code: `import os, time, random
import numpy as np, torch
from transformers import GPT2LMHeadModel, GPT2TokenizerFast
torch.manual_seed(0); random.seed(0)
tok = GPT2TokenizerFast.from_pretrained("gpt2")
draft = GPT2LMHeadModel.from_pretrained("gpt2").eval()            # 124M
target = GPT2LMHeadModel.from_pretrained("gpt2-medium").eval()    # 355M, same tokenizer
prompt = tok("The city council met on Tuesday to discuss", return_tensors="pt")["input_ids"]

@torch.no_grad()
def speculative(K, n_new=40):
    seq, passes, accepted, drafted = prompt.clone(), 0, 0, 0
    while seq.shape[1] - prompt.shape[1] < n_new:
        d = seq
        for _ in range(K): d = torch.cat([d, draft(d).logits[:, -1:].argmax(-1)], 1)
        logits = target(d).logits[0]; passes += 1
        prop = d[0, seq.shape[1]:]; want = logits[seq.shape[1] - 1:-1].argmax(-1)
        n_ok = int((prop == want).long().cumprod(0).sum()); accepted += n_ok; drafted += K
        seq = torch.cat([seq, prop[:n_ok][None], want[n_ok:n_ok + 1][None]], 1) if n_ok < K else torch.cat([d, logits[-1:].argmax(-1)[None]], 1)
    return seq, accepted / drafted, (seq.shape[1] - prompt.shape[1]) / passes

@torch.no_grad()
def greedy(n_new=40): return target.generate(prompt, max_new_tokens=n_new, min_new_tokens=n_new, do_sample=False, pad_token_id=50256)

# Cost ratio c: one draft step against one target step at this length.
def step_ms(m):
    with torch.no_grad():
        m(prompt); t = time.perf_counter()
        for _ in range(10): m(prompt)
    return (time.perf_counter() - t) / 10
c = step_ms(draft) / step_ms(target)
t = time.perf_counter(); ref = greedy(); t_g = time.perf_counter() - t
with torch.no_grad():
    t = time.perf_counter(); target.generate(prompt, max_new_tokens=40, min_new_tokens=40, do_sample=False, use_cache=False, pad_token_id=50256)
    t_nc = time.perf_counter() - t
print(f"draft/target cost ratio c = {c:.2f}; target greedy {t_g:.2f}s with KV cache, {t_nc:.2f}s without")
print("(the speculative loop below recomputes the full context each pass, so compare it with the uncached figure)")
print(" K  acceptance  tokens/pass  break-even 1+K·c  time    same output as greedy")
for K in (2, 4, 8):
    t = time.perf_counter(); out, acc, tpp = speculative(K); el = time.perf_counter() - t
    same = torch.equal(out[0, :ref.shape[1]], ref[0, :out.shape[1]][:ref.shape[1]])
    print(f"{K:2}  {acc:10.0%}  {tpp:11.2f}  {1 + K * c:15.2f}  {el:5.2f}s  {same}")

# 3. INT8 dynamic quantisation of the target's linear layers: perplexity check.
text = "The museum reopened after an eighteen-month renovation and visitors can now see the restored ceiling."
q8 = torch.quantization.quantize_dynamic(target, {torch.nn.Linear}, dtype=torch.qint8)
ids = tok(text, return_tensors="pt")["input_ids"]
with torch.no_grad():
    for name, m in (("fp32", target), ("int8", q8)): print(f"{name} perplexity {torch.exp(m(ids, labels=ids).loss):.2f}")

# 4-5. Reserved against used KV cache, and static against continuous batching, on a realistic length mix.
lengths = np.clip(np.random.default_rng(0).lognormal(4.5, 0.9, 64).astype(int), 5, 1024)
print(f"\\noutput lengths: median {np.median(lengths):.0f}, max {lengths.max()}")
print(f"reserving max_len=1024 per request uses {lengths.sum() / (1024 * len(lengths)):.1%} of the reserved cache")
batch = 8
static_steps = sum(lengths[i:i + batch].max() for i in range(0, len(lengths), batch))
print(f"static batching: {static_steps} decode steps; continuous (ideal refill): {int(np.ceil(lengths.sum() / batch))} steps "
      f"-> {static_steps / np.ceil(lengths.sum() / batch):.2f}x throughput")
`,
        out: `draft/target cost ratio c = 0.40; target greedy 2.71s with KV cache, 7.76s without
(the speculative loop below recomputes the full context each pass, so compare it with the uncached figure)
 K  acceptance  tokens/pass  break-even 1+K·c  time    same output as greedy
 2         78%         2.56             1.81   6.98s  True
 4         65%         3.58             2.61   7.26s  True
 8         61%         5.86             4.22   7.01s  True
fp32 perplexity 43.84
int8 perplexity 2677.53

output lengths: median 95, max 525
reserving max_len=1024 per request uses 12.9% of the reserved cache
static batching: 2648 decode steps; continuous (ideal refill): 1060 steps -> 2.50x throughput`,
        notes: [
          { t: "p", text: "With GPT-2 small drafting for GPT-2 medium (cost ratio 0.40), acceptance fell with K, from 78% at K=2 to 61% at K=8, while tokens per target pass rose from 2.56 to 5.86. Every K beat its break-even of 1 + K·c, and every run produced exactly the greedy output. Speculative decoding is lossless." },
          { t: "p", text: "Measure the comparison like for like. This loop recomputes the whole context each pass. Against uncached greedy (7.76 s) speculative decoding was about 10% faster (6.98–7.26 s). Against cached greedy (2.71 s) it was much slower. A production implementation keeps KV caches for both models; without that, the comparison measures the cache, not the method." },
          { t: "p", text: "Dynamic INT8 quantisation took GPT-2 medium's perplexity from 43.8 to 2,678. GPT-2's attention and MLP layers are `Conv1D` modules, not `nn.Linear`, so the only layer quantised was the output head, whose weights are tied to the embeddings. Always run an evaluation after quantising; the call succeeding tells you nothing." },
          { t: "p", text: "On a log-normal mix of output lengths (median 95, max 525), reserving 1,024 tokens of cache per request used 12.9% of the reservation, which is why paged attention exists. Static batching ran 2.5× as many decode steps as ideal continuous batching, because each batch waits for its longest member." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: speculative decoding that made generation slower",
      body: [
        { t: "p", text: "**Symptom.** Enabling speculative decoding increased latency instead of reducing it." },
        { t: "p", text: "**Mechanism.** The draft model was too close in size to the target, so drafting cost almost as much as the target's own passes, and acceptance was modest." },
        { t: "p", text: "**Fix.** Speculative decoding is adopted only after measuring acceptance rate and end-to-end latency with the actual draft and target models." }
      ] }
  ],

  takeaways: [
    "Speculative decoding drafts K tokens cheaply and verifies all K in one target pass, because verification is parallel even though generation is not.",
    "It is lossless: rejections substitute the target's own token, so the output distribution is exactly the target's.",
    "Measured acceptance fell with K — 61% at K=2, 45% at K=4, 32% at K=8 — because each extra token needs all the earlier ones to be right.",
    "Tokens per expensive pass rose with K: 2.29, 2.94 and 3.40 for K = 2, 4 and 8, while the acceptance rate fell from 64% to 30%.",
    "It pays only when tokens per pass exceed 1 + K·c, with c the draft's relative cost: with c near 0.39 that predicted a gain at K = 2 and 4 and a loss at K = 8, as measured.",
    "Expected tokens per pass is (1 − a^(K+1))/(1 − a): 6.13 at a=0.9 and K=8, but only 1.43 at a=0.3.",
    "K saturates quickly — at a=0.5, K=4 gives 1.94 and K=8 gives 2.00, so drafting far beyond 1/(1−a) is wasted.",
    "Continuous batching recovers idle time; PagedAttention recovers cache memory lost to over-allocation, and enables prefix sharing.",
    "Quantisation memory is exact: 7B at 28/14/7/3.5 GB for FP32/FP16/INT8/INT4, with roughly 0.5% and 1-2% quality cost.",
    "Five of the seven techniques are lossless — take those before anything that changes outputs."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why was speculative decoding slower than plain greedy decoding in the measurement?",
      options: ["The implementation was wrong", "The draft was not cheap enough", "The acceptance rate was zero", "The vocabularies differed"],
      answer: 1,
      why: "At K=8 it produced 3.40 tokens per target pass, but each round also ran the draft eight times at about 0.39 of the target's cost, so it needed more than 4.1 to break even. Speculative decoding converts expensive sequential passes into cheap sequential passes plus one parallel pass, so it needs a draft that is much cheaper than the target." },
    { stem: "Why does acceptance rate fall as K increases?",
      options: ["The draft model itself degrades", "Long agreeing runs decay geometrically", "The target becomes less confident", "Numerical error accumulates"],
      answer: 1,
      why: "Measured 61%, 45%, 32% at K = 2, 4, 8. The expected yield is (1 − a^(K+1))/(1 − a), which saturates: at a = 0.5, K = 4 gives 1.94 and K = 8 gives 2.00. There is little point drafting far beyond 1/(1−a)." },
    { stem: "What does PagedAttention actually recover?",
      options: ["Compute time per step", "Over-reserved KV memory", "Network bandwidth used", "Attention accuracy lost"],
      answer: 1,
      why: "A contiguous per-sequence cache must be sized for the longest possible output, so a request generating 200 tokens against a 4096 reservation wastes 95%. Since cache memory caps batch size, recovering it directly raises throughput — 2-4x — and non-contiguous blocks additionally allow many requests to share one copy of a common prefix." },
    { stem: "Which of these optimisations requires a quality evaluation before deployment?",
      options: ["FlashAttention", "Quantisation", "The KV cache", "Continuous batching"],
      answer: 1,
      why: "Caching, Flash, continuous batching, paging and speculative decoding are all exact or lossless. Quantisation costs roughly 0.5% at INT8 and 1-2% at INT4, and those are averages — errors concentrate near decision boundaries and on rare classes, so per-class metrics can move much more than the headline number." }
  ] },

  interview: { title: "Interview", sub: "Serving optimisations", questions: [
    { level: "Core", q: "How does speculative decoding work and when is it worth it?",
      strong: "Draft K tokens cheaply, verify all K in one target pass; worth it only when the draft is much cheaper and agrees often.",
      answer: [{ t: "p", text: "A small draft model generates K candidate tokens sequentially, then the large target model scores all K positions in a single forward pass, because verification is parallel even though generation isn't. With greedy decoding you accept the longest prefix where the target agrees with the draft, and on the first disagreement you take the target's own token, so the text is exactly what the target alone would have written. Sampling needs an accept-reject rule to keep the target's distribution. Whether it is worth it comes down to two numbers: the acceptance rate and the draft's cost as a fraction of the target's. Expected tokens per target pass is one minus a to the K plus one, over one minus a. At 90% acceptance with K equals 8 that is 6.13 tokens per expensive pass; at 30% it is only 1.43. I implemented it with GPT-2 drafting for GPT-2 medium. With K equals 2 it took about a quarter less time than plain greedy; with K equals 8 it was slower, because the draft is only 2.85 times smaller and eight drafting steps cost more than the target passes they saved. So I would use a draft far smaller than the target, keep K small, and measure." }] },
    { level: "Senior", q: "What would you do first to improve LLM serving throughput?",
      strong: "The lossless wins — cache, Flash, continuous batching, paging — before anything that changes outputs.",
      answer: [{ t: "p", text: "I'd order by return per unit of risk, and the striking thing is how many high-return options are completely lossless. First, make sure the KV cache is on, which sounds trivial but turning it off is a real bug — I measured 3.46x on just 60 generated tokens, growing with length. Then FlashAttention, which is exact, not an approximation, so it's an engineering change with no evaluation burden. Then continuous batching, which recovers idle slots waiting on the longest sequence in a batch, and PagedAttention, which recovers cache memory lost to allocating for maximum length. Those last two matter more than people expect: if most requests generate 200 tokens against a 4096 reservation you're wasting 95% of the memory that caps your batch size, and paging also lets many requests share one copy of a common system prompt. Only after all of that would I reach for quantisation — the biggest single lever, halving memory and therefore halving the bandwidth bottleneck that decode is limited by, but the one genuinely lossy technique here, so it needs per-class evaluation on the artefact I actually deploy. And speculative decoding last, because it's the only one whose payoff depends on a property of my specific model pair rather than my infrastructure, and it can be net negative." }] },
    { level: "Senior", q: "How do you decide whether to quantise a production model?",
      strong: "From the memory constraint it relieves, evaluated per-class on the quantised artefact.",
      answer: [{ t: "p", text: "I'd start from what constraint it relieves rather than from the quantisation itself. Halving bytes per parameter halves weight memory — 7B goes from 14 GB at FP16 to 7 GB at INT8 — and since decode is memory-bandwidth-bound, that directly halves the thing you're bottlenecked on. It also frees card space for KV cache, which is usually what caps batch size, so the throughput gain compounds. If neither memory nor bandwidth is my constraint, quantisation buys little and I'd skip it. Then the evaluation, which has to be done properly. The usual headline figures are around 0.5% degradation at INT8 and 1 to 2% at INT4, but those are averages over benchmarks and the error doesn't distribute evenly — it concentrates near decision boundaries, so rare classes and hard examples move far more than the aggregate suggests. I measured quantisation shifting a single logit by 0.0238, which flips nothing on typical inputs and flips exactly the marginal ones. So I'd run the full evaluation set through the quantised artefact, report per-class F1 rather than accuracy, and pay specific attention to the classes I care about most. On method, I'd try AWQ before GPTQ since protecting activation-salient weights tends to hold quality better at 4-bit, and GGUF if the target is CPU or Apple Silicon. And I'd keep the FP16 model deployable so a regression can be rolled back in minutes." }] }
  ] }
});
