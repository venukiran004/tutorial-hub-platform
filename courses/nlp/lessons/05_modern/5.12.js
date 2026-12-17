/* ============================================================================
   LESSON 5.12 — Long Context and Training at Scale
   ========================================================================= */
EC.receiveLesson({
  id: "5.12",

  lede: "**Ring attention across 8 devices brings a 1M-token KV cache from 524.3 GB to 65.5 GB per device — and the result matches full attention to 4.2e-07, which is float32 rounding.** It is not an approximation, a windowing scheme or a compression. It is the same computation, with the sequence split across devices and partial results recombined by the online softmax from lesson 5.2. This lesson covers how long context is actually achieved, and why a model advertising 1M tokens may not usefully use them.",

  objectives: [
    "Compute KV cache at extreme context and identify what limits it",
    "Explain ring attention and verify it is exact",
    "Show how sliding-window attention still propagates information globally",
    "Explain the 'lost in the middle' effect from mechanisms measured earlier",
    "Choose the right parallelism for a given training constraint"
  ],

  prerequisites: ["5.11", "5.2"],

  blocks: [

    { t: "h2", n: "01", text: "The problem at one million tokens", id: "problem" },

    {"kind": "trace", "title": "Half a terabyte of KV cache for one million tokens", "caption": "A 32-layer, 4096-wide 7B model at a million tokens in fp16: **524.3 GB with full multi-head attention, 131.1 GB with GQA8.** Neither fits on any single accelerator, **and the weights are 14 GB** — so at this length **the model is a rounding error and the cache is the system.** Which frames everything that follows: the techniques in this lesson are about the cache and the score matrix, not about the parameters.", "left": "scheme", "codeW": 170, "vars": ["KV cache at 1M tokens", "against 14 GB of weights"], "steps": [{"code": "full MHA (n_kv = 32)", "state": ["524.3 GB", "37x the model"], "tone": "crit"}, {"code": "GQA8 (n_kv = 8)", "state": ["131.1 GB", "9x the model"], "changed": [0, 1], "tone": "crit", "note": "still no single device"}], "t": "diagram", "id": "dg-5_12-01-0"},




    /* program:1 */ { t: "code", lang: "python", title: "The cache at one million tokens (executed)", code: `import math, torch
def cache_gb(tokens, kv_heads, layers=32, d_head=128): return 2 * layers * tokens * kv_heads * d_head * 2 / 1e9
for name, kv in (("every head its own (MHA)", 32), ("8 groups (GQA)", 8)): print(f"{name:25s} {cache_gb(1_000_000, kv):6.1f} GB")`,
      out: `every head its own (MHA)   524.3 GB
8 groups (GQA)             131.1 GB` } /* end program:1 */,

    { t: "callout", kind: "warn", title: "The \"~120 GB\" is a GQA figure",
      body: [{ t: "p", text: "It is commonly stated that a 7B model at 1M tokens needs roughly **120 GB** of KV cache. That matches **GQA with 8 groups** at 131.1 GB, not full multi-head attention, which comes to **524.3 GB** — more than four times the quoted number. The distinction matters because it changes the conclusion: at 524 GB you need seven 80GB cards for the cache alone, at 131 GB you need two. Worth stating explicitly, because \"a 7B model needs 120 GB at 1M tokens\" silently assumes an architectural choice that older models do not make." }] },

    { t: "h2", n: "02", text: "Ring attention", id: "ring" },

    { t: "diagram", kind: "steps", title: "How the ring works",
      items: [
        { title: "1. Partition", text: "Split N tokens across P devices. Each device holds N/P tokens, and keeps its own Q block permanently." },
        { title: "2. Rotate", text: "KV blocks pass around the ring — each device sends its KV to the next and receives from the previous." },
        { title: "3. Accumulate", text: "At each step, every device computes attention between its local Q and whichever KV block it currently holds." },
        { title: "4. Combine", text: "After P steps every Q has seen every KV. The running (max, denominator, output) statistics merge the partial results exactly." }
      ] },

    /* program:2 */ { t: "code", lang: "python", title: "The same cache around a ring (executed)", code: `for n in (1, 2, 4, 8, 16, 64):
    each = cache_gb(1_000_000 // n, 32); print(f"{n:2d} devices: {1_000_000 // n:>9,} tokens and {each:6.1f} GB each   fits in 80 GB: {each < 80}")`,
      out: ` 1 devices: 1,000,000 tokens and  524.3 GB each   fits in 80 GB: False
 2 devices:   500,000 tokens and  262.1 GB each   fits in 80 GB: False
 4 devices:   250,000 tokens and  131.1 GB each   fits in 80 GB: False
 8 devices:   125,000 tokens and   65.5 GB each   fits in 80 GB: True
16 devices:    62,500 tokens and   32.8 GB each   fits in 80 GB: True
64 devices:    15,625 tokens and    8.2 GB each   fits in 80 GB: True` } /* end program:2 */,

    { t: "h2", n: "03", text: "Proving it is exact", id: "exact" },

    {"kind": "trace", "title": "Four devices, four partial answers, and the last one is exact", "caption": "**Each device attends to one KV block at a time and must combine `P` partial results into the true softmax over all `N` keys, which is precisely 5.2's running update. So FlashAttention's online softmax is what makes ring attention possible.** The partial values mean nothing on the way: **-0.1741, then -0.1140, then -0.0482.** The final value is **-0.0824, the same as full attention**, and the largest difference anywhere is 4.2e-07.", "left": "after device", "codeW": 150, "vars": ["running output[0,0]", "meaningful?"], "steps": [{"code": "after block 0", "state": ["-0.1741", "a partial value"], "tone": "warn"}, {"code": "after block 1", "state": ["-0.1140", "a partial value"], "changed": [0], "tone": "warn"}, {"code": "after block 2", "state": ["-0.0482", "a partial value"], "changed": [0], "tone": "warn"}, {"code": "after block 3", "state": ["-0.0824", "complete"], "changed": [0, 1], "tone": "good"}, {"code": "full attention", "state": ["-0.0824", "largest difference 4.2e-07"], "changed": [1], "tone": "violet"}], "t": "diagram", "id": "dg-5_12-03-1"},




    { t: "p", text: "Each device attends to one KV block at a time and must combine `P` partial results into the true softmax over all `N` keys. That is precisely the running-statistics update from lesson 5.2 — which is why FlashAttention's online softmax is the enabling idea for ring attention, not merely a related one." },

    /* program:3 */ { t: "code", lang: "python", title: "Four blocks of keys, one after another (executed)", code: `torch.manual_seed(0)
Q, K, V = torch.randn(64, 32), torch.randn(64, 32), torch.randn(64, 32)
full = (Q @ K.T / math.sqrt(32)).softmax(-1) @ V
m, l, O = torch.full((64, 1), -torch.inf), torch.zeros(64, 1), torch.zeros(64, 32)
for device in range(4):                                               # each device holds 16 of the 64 keys and values
    Kb, Vb = K[16 * device:16 * device + 16], V[16 * device:16 * device + 16]
    s = Q @ Kb.T / math.sqrt(32)
    m_new = torch.maximum(m, s.max(-1, keepdim=True).values); fix = torch.exp(m - m_new); p = torch.exp(s - m_new)
    l, O, m = fix * l + p.sum(-1, keepdim=True), fix * O + p @ Vb, m_new
    print(f"after block {device}: first output value {(O / l)[0, 0]:+.4f}")
print(f"full attention:      first output value {full[0, 0]:+.4f}   largest difference anywhere {(O / l - full).abs().max():.1e}")`,
      out: `after block 0: first output value -0.1741
after block 1: first output value -0.1140
after block 2: first output value -0.0482
after block 3: first output value -0.0824
full attention:      first output value -0.0824   largest difference anywhere 4.2e-07` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "The intermediate values are meaningless, and the final one is exact",
      body: [{ t: "p", text: "After device 0 the running output is **-0.1741**, which is not an approximation of the answer. It is a partial sum divided by a partial denominator, and it bears no particular relationship to the truth: after block 2 it is further away than after block 1. Each block rescales everything accumulated so far by `exp(m − m_new)` and adds its own contribution. Only after all four does the value land on **-0.0824**, the same as full attention. That is exactness by construction, not convergence. Communication also overlaps with computation: while a device attends to its current KV block, the next one is already in flight, so the ring costs bandwidth more than latency." }] },

    { t: "table",
      head: ["Technique", "How it splits", "Advantage", "Cost"],
      rows: [
        ["Ring attention", "KV blocks rotate around a ring", "Exact; overlaps communication with compute", "Needs a high-bandwidth ring topology"],
        ["Striped attention", "Round-robin token assignment", "Better load balance under a causal mask", "More complex to implement"],
        ["DeepSpeed Ulysses", "Partitions attention heads across devices", "Less communication volume", "Per-head memory unchanged"],
        ["Megatron SP", "Sequence dimension in non-attention layers", "Complements ring attention", "Does not address attention itself"]
      ] },

    { t: "callout", kind: "note", title: "Why striped attention exists",
      body: [{ t: "p", text: "A causal mask makes ring attention **load-imbalanced**. The device holding the first block of tokens has queries that attend to almost nothing, while the device holding the last block has queries attending to everything — so one device does a fraction of the work of another and the ring waits for the slowest. Striped attention assigns tokens round-robin rather than in contiguous blocks, so every device holds a mix of early and late positions and the causal work is spread evenly. It is a pure scheduling fix to a problem that only exists because of the mask." }] },

    { t: "h2", n: "04", text: "Sliding window attention", id: "sliding" },

    {"kind": "trace", "title": "A 4,096-token window reaches 131,072 tokens once you stack 32 layers", "caption": "**Restricting every token to the previous `W` positions is `O(N·W)` instead of `O(N²)`, and it looks like it should destroy long-range dependency — except that stacking layers recovers it.** Each layer extends the reach by `W`, so **Mistral 7B's 32 layers × 4096 is 131,072 tokens of effective reach.** And the saving grows with length: **2× less compute at 8,192 tokens, 8× at 32,768, 32× at 131,072** — because the window is constant while full attention is not.", "left": "layers / length", "codeW": 160, "vars": ["effective reach", "compute saving"], "steps": [{"code": "1 layer", "state": ["4,096 tokens", "-"], "tone": "warn"}, {"code": "8 layers", "state": ["32,768", "-"], "changed": [0], "tone": "good"}, {"code": "32 layers", "state": ["131,072", "-"], "changed": [0], "tone": "violet", "note": "Mistral 7B"}, {"code": "N = 32,768", "state": ["-", "8x less"], "changed": [0, 1], "tone": "good"}, {"code": "N = 131,072", "state": ["-", "32x less"], "changed": [1], "tone": "good"}], "t": "diagram", "id": "dg-5_12-04-2"},




    { t: "p", text: "Mistral's approach is different: restrict every token to attending only to the previous `W` positions. That is `O(N·W)` instead of `O(N²)`, and it looks like it should destroy long-range dependency — except that stacking layers recovers it." },

    /* program:4 */ { t: "code", lang: "python", title: "How far a 4,096-token window reaches (executed)", code: `for layers in (1, 4, 8, 16, 32): print(f"{layers:2d} layers: {layers * 4096:>7,} tokens of reach")
for n in (8192, 32768, 131072): print(f"{n:>7,} tokens: full attention {n * n:.2e} scores, window {n * 4096:.2e}, {n // 4096}x fewer")`,
      out: ` 1 layers:   4,096 tokens of reach
 4 layers:  16,384 tokens of reach
 8 layers:  32,768 tokens of reach
16 layers:  65,536 tokens of reach
32 layers: 131,072 tokens of reach
  8,192 tokens: full attention 6.71e+07 scores, window 3.36e+07, 2x fewer
 32,768 tokens: full attention 1.07e+09 scores, window 1.34e+08, 8x fewer
131,072 tokens: full attention 1.72e+10 scores, window 5.37e+08, 32x fewer` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "Depth buys range, exactly as in a CNN",
      body: [{ t: "p", text: "A token at layer 1 sees 4,096 positions back. At layer 2 it sees tokens that themselves saw 4,096 back, so its effective reach is 8,192 — and after 32 layers, **131,072**. This is precisely the receptive-field argument from lesson 5.7 about convolutional hierarchy, applied along the sequence instead of across an image. Information genuinely propagates the full distance; it just takes several hops rather than one. The cost is that a long-range dependency must survive being relayed through intermediate representations, which is weaker than attending directly — the same distinction that made attention better than recurrence in lesson 4.1, reappearing at a coarser granularity." }] },

    { t: "h2", n: "05", text: "Extending a trained model", id: "extending" },

    {"kind": "layers", "title": "Six ways to extend a trained model, and two of them need no fine-tuning", "caption": "The first three are all operations on RoPE's frequency spectrum from 4.9. **Position Interpolation scales the indices and compresses high-frequency detail uniformly; NTK-aware raises the base so high frequencies are barely touched and low ones stretch, and often works with no fine-tuning at all; YaRN adds attention temperature and took LLaMA-3 from 8K to 128K.** The last two change the architecture instead: **landmark tokens summarise preceding context, and Infini-attention keeps a fixed-size compressive memory.**", "items": [{"label": "Position Interpolation", "sub": "scale indices by L_train / L_target", "tone": "good", "side": "light FT"}, {"label": "NTK-aware scaling", "sub": "raise the RoPE base; low frequencies stretch", "tone": "violet", "side": "often no FT"}, {"label": "YaRN", "sub": "NTK-by-parts + attention temperature", "tone": "violet", "side": "8K -> 128K"}, {"label": "Dynamic NTK", "sub": "scale by the actual length, at inference", "tone": "good", "side": "no FT"}, {"label": "Landmark / beacon tokens", "sub": "summary tokens for distant context", "tone": "accent", "side": "architecture"}, {"label": "Infini-attention", "sub": "local attention + a compressive memory", "tone": "accent", "side": "architecture"}], "t": "diagram", "id": "dg-5_12-05-3"},




    { t: "dl", items: [
      ["Position Interpolation", "Scale position indices by `L_train / L_target`. Cheap, needs light fine-tuning, compresses high-frequency detail uniformly — lesson 4.9 measured the ratios."],
      ["NTK-aware scaling", "Raise the RoPE base so high frequencies are barely touched and low ones stretch. Often works with no fine-tuning."],
      ["YaRN", "NTK-by-parts plus attention temperature. LLaMA-3 went from 8K to 128K with it."],
      ["Dynamic NTK", "Adjust the scaling factor at inference according to the actual sequence length, so short inputs are unaffected."],
      ["Landmark / beacon tokens", "Insert special tokens summarising preceding context; attend to those for distant information and keep full attention local."],
      ["Infini-attention", "Local attention plus a compressive memory updated by linear attention — a fixed-size running summary of everything before the current segment."]
    ] },

    { t: "callout", kind: "insight", title: "Infini-attention is an SSM bolted onto attention",
      body: [{ t: "p", text: "Look at what its compressive memory actually is: a fixed-size state, updated linearly as segments stream past, queried to retrieve information about the whole past. That is the state-space model from lesson 5.11, running alongside local attention rather than replacing it. The combination gives exact recall within the current segment and lossy compressed recall beyond it — which is the same resolution the SSM field reached with hybrid models, arrived at from the attention side. Worth noticing when two lines of work converge on the same structure from opposite directions." }] },

    { t: "h2", n: "06", text: "Advertised context is not usable context", id: "middle" },

    {"kind": "flow", "title": "The U-shape is two mechanisms this course already measured", "caption": "Needle-in-a-haystack accuracy is **high at the start, high at the end, with a pronounced dip in the middle** — and both halves have a measured cause. **Attention sinks: 4.4 measured a head sending 86.4% of its mass to a structural token, and early positions attract attention regardless of content. RoPE's decay: 4.9 measured aligned scores falling to 5.36% of their distance-0 value by 2,048 positions.** **The beginning is favoured by the first, the end by the second, and the middle gets neither** — so **measure effective context rather than reading it off a spec sheet.**", "cols": 3, "nodes": [{"id": "s", "label": "Attention sinks favour the start", "sub": "4.4: 86.4% to a structural token", "tone": "crit"}, {"id": "r", "label": "RoPE's decay favours the end", "sub": "4.9: 5.36% of score by 2048", "tone": "crit"}, {"id": "m", "label": "The middle gets neither", "sub": "hence the U-shape", "tone": "crit"}, {"id": "a", "label": "So 128K may degrade past 32K", "sub": "measure, do not read the spec", "tone": "warn"}, {"id": "q", "label": "Retrieval into a short window competes", "sub": "2.8 is not superseded", "tone": "violet"}], "edges": [["s", "m"], ["r", "m"], ["m", "a"], ["a", "q"]], "t": "diagram", "id": "dg-5_12-06-4"},




    { t: "callout", kind: "crit", title: "Lost in the middle, explained by two things already measured",
      body: [{ t: "p", text: "Hide a fact at a random position in a long context and ask for it — the standard needle-in-a-haystack benchmark — and retrieval accuracy forms a **U-shape**: high at the start, high at the end, a pronounced dip in the middle. Two mechanisms from earlier lessons both point that way. **Attention sinks**: lesson 4.4 measured a BERT head sending 86.4% of its mass to a structural token, and early positions attract attention regardless of content. **RoPE's distance decay**: lesson 4.9 measured aligned query-key scores falling to 5.36% of their distance-0 value by 2,048 positions, so recent tokens are structurally easier to attend to. The beginning is favoured by the first mechanism and the end by the second. The middle gets neither." }] },

    { t: "p", text: "The practical consequence is that a model advertising 128K may degrade substantially beyond 32K on real tasks, and **effective context** should be measured rather than read off a spec sheet. Run needle-in-a-haystack at the positions and lengths your application actually uses. Where genuinely long context is needed, retrieval into a shorter window is often more reliable than trusting a long one — lesson 2.8's retrieve-then-read is competing with long context, not superseded by it." },

    { t: "h2", n: "07", text: "Parallelism for training", id: "parallelism" },

    {"kind": "trace", "title": "Four parallelisms, and each one is named for what it cannot do", "caption": "Read the cost column as the selection rule. **Data parallel is the cheapest and requires the full model on every device, so it solves nothing about model size.** Tensor parallel splits individual matrices and pays **high communication per layer.** Pipeline parallel splits layers and pays **bubble overhead between stages.** And sequence/ring parallel is the only one that addresses context length — **at the price of a high-bandwidth ring topology**, which is why it is a datacentre technique rather than a general one.", "left": "technique", "codeW": 150, "vars": ["what it splits", "use when", "cost"], "steps": [{"code": "data parallel", "state": ["the batch", "batch too large", "full model per device"], "tone": "good"}, {"code": "tensor parallel", "state": ["individual matrices", "one layer too large", "high comms per layer"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "pipeline parallel", "state": ["layers across devices", "model too deep", "bubble overhead"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "sequence / ring", "state": ["the sequence itself", "context too long", "a high-bandwidth ring"], "changed": [0, 1, 2], "tone": "violet"}], "t": "diagram", "id": "dg-5_12-07-5"},




    { t: "table",
      head: ["Technique", "What it splits", "Use when", "Cost"],
      rows: [
        ["Data parallel", "Replicate model, split the batch", "Batch too large for one device", "Full model must fit on each device"],
        ["Tensor parallel", "Individual matrices across devices", "One layer too large for one device", "High communication per layer"],
        ["Pipeline parallel", "Different layers on different devices", "Model too deep for one device", "Bubble overhead between stages"],
        ["Sequence / ring", "The sequence itself", "Context too long for one device", "Needs a high-bandwidth ring"],
        ["ZeRO / FSDP", "Optimiser state, gradients, parameters", "Optimiser state too large", "Communication at every step"]
      ] },

    /* program:5 */ { t: "code", lang: "python", title: "Training memory for 7B and 70B parameters (executed)", code: `for b in (7, 70):
    parts = {"weights": 2 * b, "gradients": 2 * b, "Adam moments": 8 * b, "32-bit master copy": 4 * b}
    print(f"{b}B: " + " + ".join(f"{k} {v}" for k, v in parts.items()) + f" = {sum(parts.values())} GB")`,
      out: `7B: weights 14 + gradients 14 + Adam moments 56 + 32-bit master copy 28 = 112 GB
70B: weights 140 + gradients 140 + Adam moments 560 + 32-bit master copy 280 = 1120 GB` } /* end program:5 */,

    { t: "callout", kind: "insight", title: "The optimiser state is the biggest term",
      body: [{ t: "p", text: "For a 7B model, weights are 14 GB and **Adam's two fp32 moments are 56 GB** — four times the weights, and the single largest item. Add fp32 master weights and you are at 112 GB before a single activation. That is why **ZeRO stage 1**, which shards only the optimiser state, already removes half the problem, and why LoRA's saving in lesson 5.6 was so large: eliminating trainable parameters eliminates this term. The techniques compose — a large run typically uses data, tensor and pipeline parallelism together with FSDP, which is what \"3D parallelism\" refers to." }] },

    { t: "code", lang: "python", title: "FSDP: sharding the states that do not fit, block by block",
      code: "import torch\nfrom torch.distributed.device_mesh import init_device_mesh\nfrom torch.distributed.fsdp import MixedPrecisionPolicy, fully_shard\n\n# Run under torchrun, after torch.distributed.init_process_group(\"nccl\").\n# WHAT IS SHARDED: parameters, gradients and optimizer states -- the three\n# things that make a 7B model need far more than 7B of memory. Each rank holds\n# a slice, and gathers a layer's full parameters only while computing it.\nmesh = init_device_mesh(\"cuda\", (torch.distributed.get_world_size(),))\nprecision = MixedPrecisionPolicy(param_dtype=torch.bfloat16,\n                                 reduce_dtype=torch.float32)\n\n# WHERE YOU CALL IT IS THE SETTING THAT MATTERS. Sharding the whole model as\n# one unit means gathering every parameter at once, which defeats the point.\n# Sharding each transformer block first means one block's parameters are\n# gathered at a time, and the gather for block k+1 overlaps the work of block k.\nfor block in model.layers:\n    fully_shard(block, mesh=mesh, mp_policy=precision)\nfully_shard(model, mesh=mesh, mp_policy=precision)   # embeddings, final norm\n\n# Create the optimizer AFTER sharding, so that its states are sharded too.\noptimizer = torch.optim.AdamW(model.parameters(), lr=3e-4)\n\n# offload_policy=CPUOffloadPolicy() also moves the shards to main memory. It\n# is the last resort: it works, and the PCIe transfer becomes the bottleneck.",
      caption: "**Where you call `fully_shard` decides whether FSDP helps.** Sharding the model as a single unit gathers every parameter at once, which is the memory problem you started with; sharding each transformer block keeps one block's parameters gathered at a time and lets the gather for the next block overlap the compute for the current one. The calls were checked on one CPU process; real sharding needs several GPUs. Older code uses the class `FullyShardedDataParallel` with an `auto_wrap_policy` for the same purpose." },
    { t: "p", text: "**Sharding trades memory against communication, and the right setting depends on your interconnect.** Sharding the parameters as well as the gradients and optimiser states, as `fully_shard` does, holds the least and communicates the most, so it suits fast links between GPUs and can be slow across a slow network. ZeRO stage 2 keeps the parameters on every device and so communicates less. CPU offload makes an impossible model merely slow, with the PCIe link as the new bottleneck." },

    { t: "callout", kind: "trap", title: "Treating the advertised context length as usable",

      body: [

        { t: "p", text: "A model that accepts a million tokens may answer poorly about facts in the middle of that context." },

        { t: "p", text: "Measure retrieval accuracy at each position and length, and chunk documents to the length that performs well." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Size a long-context deployment", difficulty: "core", minutes: 40,
      requirements: [
        "Compute your model's KV cache at your target context, and note whether the figure assumes MHA or GQA.",
        "Work out how many devices ring attention would need to fit that cache, and whether your interconnect supports the ring.",
        "For a sliding-window model, compute layers × window and compare it against the advertised context.",
        "Run needle-in-a-haystack at several positions and lengths, and find where your model's effective context ends.",
        "For a training run, compute the four memory terms and identify which ZeRO stage you actually need."
      ],
      hint: "Put the needle at a fixed fraction of the filler and read the probability of the code's first token after a cue that repeats the needle's wording. Rank 1 means the model retrieved it.",
      solution: {
        lang: "python", title: "long_context.py",
        code: `import os
import torch
from transformers import GPT2LMHeadModel, GPT2TokenizerFast

# 1. KV cache at the target context, MHA against GQA (7B-class: 32 layers, 32 heads x 128, fp16).
def kv_gb(ctx, kv_heads, layers=32, d_head=128, b=2): return 2 * layers * kv_heads * d_head * ctx * b / 1e9
for ctx in (32_768, 131_072, 1_048_576):
    print(f"{ctx:>9,} tokens: MHA {kv_gb(ctx, 32):7.1f} GB   GQA-8 {kv_gb(ctx, 8):6.1f} GB")

# 2. Ring attention: devices needed to hold a 1M-token MHA cache in 60 GB each.
need = kv_gb(1_048_576, 32); P = 1
while need / P > 60: P *= 2
print(f"ring attention: {need:.0f} GB over {P} devices = {need / P:.1f} GB each; every step passes a KV block to the next device")

# 3. Sliding window: what the receptive field really is.
layers, window = 32, 4096
print(f"sliding window {window} x {layers} layers = theoretical reach {layers * window:,} tokens; direct attention still only {window:,}")

# 4. Needle in a haystack on GPT-2 (1,024-token limit): does the model recall the code at each depth?
tok = GPT2TokenizerFast.from_pretrained("gpt2"); lm = GPT2LMHeadModel.from_pretrained("gpt2").eval()
filler = "The weather was mild and the market opened on time. "
needle = "The secret code is 7342. "
question = "Reminder: the secret code is"
target = tok.encode(" 7342")[0]
print("\\ncontext  depth  P(first token of the code)  rank")
for total in (200, 500, 900):
    for depth in (0.1, 0.5, 0.9):
        n_fill = total // len(tok.encode(filler))
        parts = [filler] * n_fill; parts.insert(int(depth * n_fill), needle)
        ids = tok("".join(parts) + question, return_tensors="pt")["input_ids"][:, -1000:]
        with torch.no_grad(): p = lm(ids).logits[0, -1].softmax(-1)
        print(f"{ids.shape[1]:7}  {depth:5}  {p[target]:26.4f}  {int((p > p[target]).sum()) + 1}")

# 5. Training memory terms for 7B with Adam in mixed precision, and the ZeRO stage that fits 8 x 80 GB.
N, gpus = 7e9, 8
terms = {"weights fp16": 2 * N, "grads fp16": 2 * N, "optimiser fp32 (master + m + v)": 12 * N}
for k, v in terms.items(): print(f"{k:32} {v / 1e9:5.0f} GB")
per = {"no sharding": sum(terms.values()), "ZeRO-1 (shard optimiser)": 4 * N + 12 * N / gpus,
       "ZeRO-2 (+ grads)": 2 * N + 14 * N / gpus, "ZeRO-3 (+ weights)": 16 * N / gpus}
for k, v in per.items(): print(f"{k:26} {v / 1e9:6.1f} GB per GPU {'fits' if v / 1e9 < 60 else 'too big'} (leaving ~20 GB for activations)")
`,
        out: `   32,768 tokens: MHA    17.2 GB   GQA-8    4.3 GB
  131,072 tokens: MHA    68.7 GB   GQA-8   17.2 GB
1,048,576 tokens: MHA   549.8 GB   GQA-8  137.4 GB
ring attention: 550 GB over 16 devices = 34.4 GB each; every step passes a KV block to the next device
sliding window 4096 x 32 layers = theoretical reach 131,072 tokens; direct attention still only 4,096

context  depth  P(first token of the code)  rank
    190    0.1                      0.5909  1
    190    0.5                      0.6486  1
    190    0.9                      0.6804  1
    465    0.1                      0.5586  1
    465    0.5                      0.6657  1
    465    0.9                      0.6070  1
    839    0.1                      0.5685  1
    839    0.5                      0.6371  1
    839    0.9                      0.6522  1
weights fp16                        14 GB
grads fp16                          14 GB
optimiser fp32 (master + m + v)     84 GB
no sharding                 112.0 GB per GPU too big (leaving ~20 GB for activations)
ZeRO-1 (shard optimiser)     38.5 GB per GPU fits (leaving ~20 GB for activations)
ZeRO-2 (+ grads)             26.2 GB per GPU fits (leaving ~20 GB for activations)
ZeRO-3 (+ weights)           14.0 GB per GPU fits (leaving ~20 GB for activations)`,
        notes: [
          { t: "p", text: "At one million tokens a 7B-class model needs 550 GB of KV cache under full multi-head attention and 137 GB under GQA-8. Always check which one a published figure assumes. Holding the MHA figure at 60 GB per device takes 16 devices in a ring, and every attention step moves a KV block to the next device, so the interconnect sets the speed." },
          { t: "p", text: "A 4,096-token sliding window over 32 layers reaches 131,072 tokens in theory, but each layer attends directly to only 4,096. Information from further back arrives only by being relayed layer to layer. Treat the advertised context as an upper bound, not a guarantee of recall." },
          { t: "p", text: "GPT-2 retrieved the code at rank 1 at every depth and length up to its 1,024-token limit, with probability 0.56–0.68. Repeated filler plus a cue that copies the needle's wording is an easy test: the induction pattern 'secret code is → 7342' does all the work. Real effective-context tests use varied filler and a question phrased differently from the needle, and that is where models degrade." },
          { t: "p", text: "Mixed-precision Adam on 7B needs 112 GB before activations, which does not fit an 80 GB GPU. Sharding only the optimiser state (ZeRO-1) across 8 GPUs brings it to 38.5 GB each, which fits with room for activations. ZeRO-2 and ZeRO-3 save more but add communication; use the lowest stage that fits." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: an advertised context window that did not hold",
      body: [
        { t: "p", text: "**Symptom.** A model advertised with a long context answered questions about the middle of long documents poorly." },
        { t: "p", text: "**Mechanism.** Being able to accept a long input is not the same as using it well; accuracy dropped for facts placed in the middle." },
        { t: "p", text: "**Fix.** Usable context is measured with needle tests at each position and length, and documents are chunked to the length that performs well." }
      ] }
  ],

  takeaways: [
    "A 7B model at 1M tokens needs 524.3 GB of KV cache under full MHA and 131.1 GB under GQA8 — the ~120 GB is the GQA figure.",
    "Ring attention splits the sequence across P devices, rotating KV blocks; memory per device is O(N/P), and 8 devices bring 524.3 GB down to 65.5 GB each.",
    "It is exact, not approximate: agreement with full attention to 4.2e-07 in float32, because the online softmax recombines partial results correctly.",
    "Intermediate ring values are meaningless partial sums (-0.1741 after the first block, -0.0482 after the third, against a true -0.0824), and only the final combination is correct.",
    "A causal mask makes ring attention load-imbalanced; striped attention assigns tokens round-robin to fix it.",
    "Sliding-window attention is O(N·W), and depth recovers range: Mistral's 32 layers × 4096 window reaches 131,072 tokens.",
    "Infini-attention's compressive memory is structurally an SSM running alongside local attention — the same hybrid resolution reached from the attention side.",
    "'Lost in the middle' follows from two measured mechanisms: attention sinks favour the start, RoPE's distance decay favours the end.",
    "Advertised context is not effective context — measure it with needle-in-a-haystack at your own lengths.",
    "Adam's optimiser state is 56 GB for a 7B model against 14 GB of weights, which is why ZeRO stage 1 alone removes most of the training memory problem."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Is ring attention an approximation?",
      options: ["Yes, it drops distant attention", "No: online softmax recombines it", "Yes, it uses lower precision", "Only under a causal mask"],
      answer: 1,
      why: "Each device attends to one KV block at a time and merges partial results using the running max, denominator and output from FlashAttention's online softmax. The intermediate values are meaningless, -0.1741 after the first of four blocks against a true -0.0824, but the final combination is exact by construction, not by convergence." },
    { stem: "How does sliding-window attention still capture long-range dependencies?",
      options: ["It does not capture them at all", "Each layer moves information W further", "It relies on special global tokens", "The window widens with each layer"],
      answer: 1,
      why: "A token at layer 2 sees tokens that themselves saw W positions back, so reach multiplies with depth — the same receptive-field argument as a CNN. The cost is that a long dependency must be relayed through intermediate representations rather than attended to directly, which is weaker than one hop." },
    { stem: "Why do models struggle to retrieve facts from the middle of a long context?",
      options: ["Training data is front-loaded", "Sinks favour the start, RoPE the end", "Positional embeddings run out", "Tokenisation degrades mid-text"],
      answer: 1,
      why: "Two independently measured mechanisms point in opposite directions. Lesson 4.4 found a head sending 86.4% of its mass to a structural token near the start; lesson 4.9 found aligned query-key scores falling to 5.36% by 2,048 positions, favouring recency. The U-shape follows, and it means advertised context must be verified rather than trusted." },
    { stem: "Which term dominates training memory for a 7B model?",
      options: ["The weights, at 14 GB", "Adam's state, at 56 GB", "The stored activations", "The gradients, at 14 GB"],
      answer: 1,
      why: "Two fp32 moments per parameter is 8 bytes against the weights' 2, so the optimiser state is the largest single item — 56 GB against 14 GB of weights, with gradients at 14 GB and fp32 master weights at 28 GB. That is why ZeRO stage 1, sharding only optimiser state, already removes most of the problem, and why LoRA's saving was so large." }
  ] },

  interview: { title: "Interview", sub: "Scale", questions: [
    { level: "Core", q: "How do models handle a one-million-token context?",
      strong: "Distribute the sequence (ring attention), restrict attention (sliding window), or compress the past.",
      answer: [{ t: "p", text: "Three broad families. Distribute it: ring attention splits the sequence across devices, each keeping its own query block while KV blocks rotate around a ring, so memory per device is order N over P. I computed that for a 7B model at 1M tokens — 524 GB of KV cache under full MHA becomes 65.5 GB per device across eight devices, which fits. The crucial property is that it's exact, agreeing with full attention to float32 rounding, 4.2e-07 in my test, because partial results are merged using the same online softmax statistics that make FlashAttention work. Restrict it: sliding-window attention lets each token see only the previous W positions, order N times W instead of N squared, and depth recovers the range — Mistral's 32 layers with a 4096 window reaches 131,072 tokens, the same receptive-field argument as a CNN. Compress it: Infini-attention keeps local attention plus a fixed-size compressive memory of everything earlier, which is structurally a state space model bolted onto attention. And separately from all three, you extend a trained model's positional encoding with YaRN or NTK scaling, which is lesson 4.9's material. In practice a long-context model uses several of these at once." }] },
    { level: "Senior", q: "A model advertises 128K context. What do you check before relying on it?",
      strong: "Effective context by needle-in-a-haystack at your own lengths and positions — advertised is not usable.",
      answer: [{ t: "p", text: "I'd measure it rather than trust it, because effective context is routinely much shorter than the maximum. The standard test is needle-in-a-haystack: hide a specific fact at a known position in a long context and ask for it, sweeping both the position and the total length. What you typically see is a U-shape — good retrieval near the start, good near the end, a pronounced dip in the middle — and I'd expect that from mechanisms I've measured directly. Attention sinks mean early positions attract attention regardless of content; I measured a head sending 86.4% of its mass to a structural token. And RoPE's distance decay means recent tokens are structurally easier to attend to; aligned query-key scores fell to 5.36% of their distance-zero value by 2,048 positions. The start is favoured by one mechanism, the end by the other, the middle by neither. So I'd run that benchmark at the lengths and positions my application actually uses, not at a round number, and I'd use a needle that resembles my real content rather than a synthetic sentence, since a jarringly out-of-place fact is easier to find than a plausible one. If effective context turns out to be well short of the advertised figure, the right response is usually retrieval into a shorter window rather than pushing the long context harder — retrieve-then-read is competing with long context, not obsoleted by it." }] },
    { level: "Senior", q: "You are training a 70B model. Which parallelism do you use?",
      strong: "All of them — but start from which memory term is binding.",
      answer: [{ t: "p", text: "I'd start from the memory arithmetic rather than the technique list, because the numbers tell you which constraint binds. For 70B in mixed precision: 140 GB of fp16 weights, 140 GB of gradients, 560 GB of Adam state in fp32, and 280 GB of fp32 master weights — about 1.1 terabytes before a single activation. The optimiser state is by far the largest term, four times the weights, which immediately says ZeRO or FSDP is the first move, and stage 1 alone — sharding just optimiser state — removes half the problem. Then the model still doesn't fit on one device, so tensor parallelism within a node, where the interconnect is fast, since it communicates within every layer. Pipeline parallelism across nodes, splitting layers, since that communicates only at stage boundaries — but sized carefully because pipeline bubbles waste real compute and you need enough micro-batches to fill them. Data parallelism on top for throughput once the model fits. That combination is what's meant by 3D parallelism. If I also need long context I'd add sequence or ring parallelism as a fourth axis, which is a separate concern from the model not fitting. And I'd reach for gradient checkpointing before adding more devices, because activations are the term I left out of that arithmetic and they trade cheaply against recompute." }] }
  ] }
});
