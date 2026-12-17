/* ============================================================================
   LESSON 4.1 — Why Transformers
   The sequential bottleneck is benchmarked against attention: it wins at
   short lengths and LOSES at 512 (n41.py). Embeddings move
   to 4.2.
   ========================================================================= */
EC.receiveLesson({
  id: "4.1",

  lede: "**At 512 tokens, attention took 64 ms and the LSTM it replaced took 44 ms.** On this CPU attention won at short lengths, broke even near 256 tokens and lost badly by 1,024. That is not an argument against transformers. It is the start of understanding what they bought, which is not fewer operations. Attention does *more* arithmetic, but none of it has to wait for the previous token, and the benefit shows up in training on parallel hardware and in how far a gradient has to travel. This lesson measures both.",

  objectives: [
    "State precisely which RNN limitation attention removes, and which it does not",
    "Measure the crossover where attention's quadratic cost overtakes recurrence",
    "Explain why constant path length matters for gradients",
    "Read the original paper's configuration and its parameter split",
    "Place the architecture in the timeline of what branched from it"
  ],

  prerequisites: ["3.6", "3.3", "dl:3.7"],

  blocks: [

    { t: "h2", n: "01", text: "What was wrong with recurrence", id: "rnn" },

    {"kind": "trace", "title": "Four problems, four answers, and the third is the one people underrate", "caption": "**An RNN compresses everything it has read into one fixed-size vector, so information about token 5 must survive being overwritten 500 times to reach token 505. Attention has no such compression — token 505 reads token 5 directly.** That is a different claim from the gradient one: even with perfect optimisation, the bottleneck is a capacity limit rather than a training difficulty. And the last row is why the architecture won in practice: **the whole computation is matrix multiplies.**", "left": "RNN problem", "codeW": 190, "vars": ["transformer answer", "kind of fix"], "steps": [{"code": "sequential along time", "state": ["all positions attend in parallel", "throughput"], "tone": "good"}, {"code": "vanishing gradients over long spans", "state": ["a direct connection between any two", "optimisation"], "changed": [0, 1], "tone": "good"}, {"code": "a fixed-size hidden state", "state": ["every token reads every other", "CAPACITY"], "changed": [0, 1], "tone": "violet", "note": "not a training problem"}, {"code": "poor GPU utilisation", "state": ["it is all matrix multiplies", "hardware"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-4_1-01-0"},









    { t: "table",
      head: ["RNN problem", "Transformer answer"],
      rows: [
        ["Sequential processing along time", "All positions attend in parallel"],
        ["Vanishing gradients over long spans", "Direct connection between any two positions"],
        ["Fixed-size hidden state bottleneck", "Every token can read every other token"],
        ["Poor GPU utilisation", "The whole computation is matrix multiplies"]
      ] },

    { t: "p", text: "The third row is the one people underrate. An RNN compresses everything it has read into one fixed-size vector, so information about token 5 must survive being overwritten 500 times to reach token 505. Attention has no such compression — token 505 reads token 5 directly." },

    { t: "h2", n: "02", text: "Timing both", id: "timing" },

    {"kind": "trace", "title": "Attention is faster on short sequences and slower on long ones", "caption": "The crossover is the measurement worth having, because the usual summary is that attention is the fast one. **It is faster up to 128 tokens, level near 256, and slower at 512 and beyond.** That is what the complexity says: **attention is `O(n²)` in sequence length and an LSTM is `O(n)`, so parallelism wins at short lengths and the quadratic term wins eventually.** The exact crossover moves between runs and machines; the pattern does not. The transformer's advantage at scale is **hardware utilisation and gradient paths, not asymptotic cost.**", "left": "sequence length", "codeW": 160, "vars": ["LSTM ms", "attention ms", "ratio"], "steps": [{"code": "32", "state": ["3.03", "1.79", "1.69x faster"], "tone": "good"}, {"code": "128", "state": ["12.44", "6.67", "1.86x faster"], "changed": [0, 1, 2], "tone": "good"}, {"code": "256", "state": ["23.68", "20.61", "1.15x faster"], "changed": [0, 1, 2], "tone": "warn", "note": "the crossover"}, {"code": "512", "state": ["43.94", "64.31", "0.68x: slower"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "1024", "state": ["85.89", "244.93", "0.35x: slower"], "changed": [0, 1, 2], "tone": "crit"}], "t": "diagram", "id": "dg-4_1-02-1"},









    { t: "code", lang: "python", title: "LSTM against attention, same width", code:
"import torch, torch.nn as nn\n\nD, B = 256, 16\nrnn  = nn.LSTM(D, D, batch_first=True).eval()\nattn = nn.MultiheadAttention(D, 8, batch_first=True).eval()\n\nfor T in [32, 64, 128, 256, 512]:\n    x = torch.randn(B, T, D)\n    with torch.no_grad():\n        r = bench(lambda: rnn(x))\n        a = bench(lambda: attn(x, x, x, need_weights=False))\n    print(T, r, a, r / a)",
      caption: "Forward pass only, four CPU threads, timed after warm-up. Both modules are the same width so the comparison is like for like." },

    /* program:after:LSTM against attention, same width */ { t: "code", lang: "python", title: "LSTM against attention, timed on a CPU (executed)", code: `import time, statistics, torch, torch.nn as nn
def bench(run, repeats=15):
    run(); times = []
    for _ in range(repeats):
        start = time.perf_counter(); run(); times.append((time.perf_counter() - start) * 1000)
    return statistics.median(times)
D, B = 256, 16
rnn  = nn.LSTM(D, D, batch_first=True).eval()
attn = nn.MultiheadAttention(D, 8, batch_first=True).eval()
print("tokens   LSTM ms   attention ms   LSTM / attention")
for T in (32, 64, 128, 256, 512, 1024):
    x = torch.randn(B, T, D)
    with torch.no_grad():
        r = bench(lambda: rnn(x)); a = bench(lambda: attn(x, x, x, need_weights=False))
    print(f"{T:6d}   {r:7.2f}   {a:12.2f}   {r / a:15.2f}")`,
      out: `tokens   LSTM ms   attention ms   LSTM / attention
    32      3.03           1.79              1.69
    64      6.20           2.79              2.22
   128     12.44           6.67              1.86
   256     23.68          20.61              1.15
   512     43.94          64.31              0.68
  1024     85.89         244.93              0.35` } /* end program:after:LSTM against attention, same width */,

    { t: "callout", kind: "warn", title: "The \"10-100x faster\" is about training on GPUs, not this",
      body: [{ t: "p", text: "Attention's advantage *shrinks* with sequence length here and reverses by 512. That is exactly what the complexities predict: the LSTM is **O(T)** in sequential steps but each step is cheap, while attention is **O(T²)** in arithmetic but perfectly parallel. On a CPU forward pass there is little parallelism to exploit, so the quadratic term simply wins. The paper's speedup is a *training* claim on GPUs, where the RNN's sequential dependency leaves the hardware idle between steps and the transformer's matrix multiplies saturate it. Both statements are true; they measure different things, and conflating them is how people end up surprised that a transformer is slow on long inputs." }] },

    { t: "h2", n: "03", text: "Path length", id: "path" },

    { t: "p", text: "The durable advantage is structural rather than temporal. Count the steps a gradient must traverse to connect two positions:" },

    /* program:1 */ { t: "code", lang: "python", title: "How far a gradient travels, and what is left of it (executed)", code: `torch.manual_seed(0)
cell = nn.LSTM(64, 64, batch_first=True); layer = nn.MultiheadAttention(64, 4, batch_first=True)
print("tokens   LSTM steps   attention steps   gradient, LSTM   gradient, attention")
for T in (10, 100, 512):
    norms = []
    for model in (lambda x: cell(x)[0], lambda x: layer(x, x, x)[0]):
        x = torch.randn(1, T, 64, requires_grad=True)
        model(x)[0, -1].sum().backward()
        norms.append(x.grad[0, 0].norm().item())          # how much the last output depends on the first input
    print(f"{T:6d}   {T - 1:10d}   {1:15d}   {norms[0]:14.1e}   {norms[1]:19.1e}")`,
      out: `tokens   LSTM steps   attention steps   gradient, LSTM   gradient, attention
    10            9                 1          7.8e-03               3.7e-01
   100           99                 1          2.5e-22               4.6e-02
   512          511                 1          0.0e+00               9.4e-03` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "Constant path length is the real win",
      body: [{ t: "p", text: "Every step an RNN's gradient passes through multiplies it by a Jacobian, and a product of 511 such factors either vanishes or explodes — the problem gating mitigates but does not remove. Attention connects any two positions in **one** step regardless of distance, so that product never forms along the time axis. This is why a transformer can learn a dependency spanning hundreds of tokens that an LSTM cannot, and it holds no matter what the wall clock says. When you hear that attention \"solved\" long-range dependencies, this is the mechanism." }] },

    { t: "diagram", kind: "compare", title: "What each architecture costs",
      columns: [
        { title: "Recurrence", tone: "warn", items: [
          "O(T) sequential steps, cannot parallelise",
          "O(T) arithmetic in the sequence length",
          "Path between positions: up to T-1",
          "Fixed hidden state is a bottleneck",
          "Memory constant in T",
          "Faster per forward pass at long T"
        ] },
        { title: "Self-attention", tone: "good", items: [
          "1 parallel step per layer",
          "O(T squared) arithmetic and memory",
          "Path between positions: always 1",
          "Every token reads every token",
          "Memory quadratic in T",
          "Wins on training throughput, not FLOPs"
        ] }
      ] },

    { t: "h2", n: "04", text: "The architecture", id: "architecture" },

    { t: "diagram", kind: "flow", title: "Encoder-decoder, as the paper defined it", cols: 3,
      nodes: [
        { id: "s", text: "Source tokens", tone: "accent" },
        { id: "e", text: "Encoder x N: self-attention then FFN", tone: "teal" },
        { id: "r", text: "Contextualised representations", tone: "teal" },
        { id: "t", text: "Target tokens so far", tone: "accent" },
        { id: "d", text: "Decoder x N: masked self-attn, cross-attn, FFN", tone: "violet" },
        { id: "o", text: "Next-token probabilities", tone: "good" }
      ],
      edges: [["s","e"],["e","r"],["t","d"],["r","d"],["d","o"]] },

    { t: "dl", items: [
      ["Encoder block", "Multi-head self-attention, then a feed-forward network, each wrapped in a residual connection and layer normalisation."],
      ["Decoder block", "The same, plus a cross-attention sublayer between them that reads the encoder output — three sublayers rather than two."],
      ["Masked self-attention", "The decoder's first sublayer, prevented from attending to future positions so training can be parallel while inference stays autoregressive."],
      ["Cross-attention", "Queries from the decoder, keys and values from the encoder. This is the only place the two stacks meet."]
    ] },

    /* program:2 */ { t: "code", lang: "python", title: "The configuration PyTorch still uses as its default (executed)", code: `model = nn.Transformer()
enc = model.encoder.layers[0]
print("d_model", model.d_model, "  heads", model.nhead, "  d_ff", enc.linear1.out_features)
print("encoder layers", len(model.encoder.layers), "  decoder layers", len(model.decoder.layers))
print("d_k = d_model / heads =", model.d_model // model.nhead)`,
      out: `d_model 512   heads 8   d_ff 2048
encoder layers 6   decoder layers 6
d_k = d_model / heads = 64` } /* end program:2 */,

    { t: "h2", n: "05", text: "Where the parameters actually are", id: "params" },

    {"kind": "trace", "title": "The feed-forward network is twice the attention block", "caption": "At the paper's configuration, **attention is four 512×512 projections for 1,050,624 parameters and the FFN is 512→2048→512 for 2,099,712 — so the FFN is 2.00× the attention block.** Which is the opposite of where the attention goes when the architecture is explained: **two thirds of every encoder block's parameters are in the part with no interaction between positions at all.** 4.6 is about what that part does, and 4.10 counts the whole model this way.", "left": "component", "codeW": 210, "vars": ["parameters", "share of the block"], "steps": [{"code": "attention: 4 x (512 x 512)", "state": ["1,050,624", "33%"], "tone": "accent"}, {"code": "FFN: 512 -> 2048 -> 512", "state": ["2,099,712", "67%"], "changed": [0, 1], "tone": "violet", "note": "2.00x the attention"}, {"code": "and the FFN is position-wise", "state": ["no cross-token interaction", "two thirds of the block"], "changed": [0, 1], "tone": "teal"}], "t": "diagram", "id": "dg-4_1-05-2"},









    /* program:3 */ { t: "code", lang: "python", title: "Parameters of one encoder block, by part (executed)", code: `count = lambda *mods: sum(p.numel() for m in mods for p in m.parameters())
attention, ffn = count(enc.self_attn), count(enc.linear1, enc.linear2)
print(f"attention, four 512 x 512 projections: {attention:,}")
print(f"feed-forward, 512 -> 2048 -> 512     : {ffn:,}   ({ffn / attention:.2f}x attention)")
print(f"two LayerNorms                       : {count(enc.norm1, enc.norm2):,}")`,
      out: `attention, four 512 x 512 projections: 1,050,624
feed-forward, 512 -> 2048 -> 512     : 2,099,712   (2.00x attention)
two LayerNorms                       : 2,048` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "Two-thirds of a block is the feed-forward network",
      body: [{ t: "p", text: "Attention gets all the attention, and it holds a third of the parameters. The FFN — two linear layers with a non-linearity between them, applied identically at every position — holds twice as many. That ratio is fixed by `d_ff = 4 x d_model`, a convention from the original paper that nearly every model since has kept. It matters practically: when you are budgeting memory or choosing what to quantise, the FFN is the larger target, and much of the recent efficiency work (mixture of experts in particular, which lesson 5.10 covers) is about making those specific parameters cheaper to use." }] },

    { t: "h2", n: "06", text: "The timeline", id: "timeline" },

    { t: "diagram", kind: "timeline", title: "From one paper to everything", span: [2017, 2024], tick: 1,
      lanes: [
        { label: "Encoder-only", tone: "teal", bars: [[2018, 2020, "BERT, RoBERTa", "teal"]] },
        { label: "Decoder-only", tone: "violet", bars: [[2018, 2024, "GPT-1 onwards, Llama, Claude", "violet"]] },
        { label: "Encoder-decoder", tone: "accent", bars: [[2019, 2021, "T5, BART", "accent"]] },
        { label: "Beyond text", tone: "good", bars: [[2020, 2024, "ViT, multimodal, Gemini", "good"]] }
      ] },

    { t: "p", text: "The striking thing is the convergence. Three architectural families branched immediately from the 2017 paper, and by 2023 the decoder-only line had absorbed most of the attention and most of the funding — not because encoder-only models are worse at what they do, but because next-token prediction turned out to be a training objective that scales without needing labelled data. Lesson 5.1 covers what each family is still genuinely better at." },

    { t: "callout", kind: "trap", title: "Expecting attention to be faster at inference",

      body: [

        { t: "p", text: "The transformer's advantage is parallel training. At inference on a CPU with long sequences, attention's quadratic cost can make it slower than an LSTM." },

        { t: "p", text: "Measure latency at your sequence lengths and hardware before replacing a model for speed." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Measure the crossover yourself", difficulty: "core", minutes: 35,
      requirements: [
        "Reproduce the LSTM-against-attention benchmark on your hardware and find the sequence length where they cross.",
        "Re-run it on a GPU if you have one and see how far the crossover moves.",
        "Time the backward pass as well as the forward. The gap should widen in attention's favour — explain why.",
        "Compute the FFN-to-attention parameter ratio for a model you use and confirm it is close to 2.",
        "Measure the embedding and positional-encoding magnitudes in a model of your choice and check whether it scales at all."
      ],
      hint: "Time with `time.perf_counter()`, discard the first run as warm-up, and take the median of several. For the backward pass, call `.sum().backward()` on the output so both layers get a scalar loss.",
      solution: {
        lang: "python", title: "crossover.py",
        code: `import os, time
import torch, torch.nn as nn
from transformers import AutoModel
torch.manual_seed(0); torch.set_num_threads(4)
d, B = 256, 8
lstm = nn.LSTM(d, d, batch_first=True)
attn = nn.MultiheadAttention(d, 4, batch_first=True)

def bench(f, x, backward=False, reps=5):
    ts = []
    for _ in range(reps + 1):
        x_ = x.clone().requires_grad_(backward)
        t = time.perf_counter(); y = f(x_)
        if backward: y.sum().backward()
        ts.append(time.perf_counter() - t)
    return 1000 * sorted(ts[1:])[len(ts) // 2]

# 1 and 3. Forward and forward+backward across sequence lengths.
print("  T   LSTM fwd  attn fwd   LSTM f+b  attn f+b")
for T in (32, 64, 128, 256, 512, 1024):
    x = torch.randn(B, T, d)
    f_l, f_a = lambda z: lstm(z)[0], lambda z: attn(z, z, z, need_weights=False)[0]
    print(f"{T:4} {bench(f_l, x):9.2f} {bench(f_a, x):9.2f}  {bench(f_l, x, True):9.2f} {bench(f_a, x, True):9.2f}")

# 4. FFN-to-attention parameter ratio in a real model.
bert = AutoModel.from_pretrained("bert-base-uncased")
layer = bert.encoder.layer[0]
n = lambda m: sum(p.numel() for p in m.parameters())
ffn = n(layer.intermediate) + n(layer.output.dense)
att = n(layer.attention.self) + n(layer.attention.output.dense)
print(f"\\nBERT-base layer: FFN {ffn:,} vs attention {att:,} parameters, ratio {ffn / att:.2f}")

# 5. Token-embedding and positional-embedding magnitudes.
emb = bert.embeddings
print(f"mean L2 norm: word embeddings {emb.word_embeddings.weight.norm(dim=1).mean():.3f}, "
      f"position embeddings {emb.position_embeddings.weight.norm(dim=1).mean():.3f}")
`,
        out: `  T   LSTM fwd  attn fwd   LSTM f+b  attn f+b
  32      5.10      3.17      13.79      4.29
  64      3.82      2.66      12.22      7.86
 128      8.48      7.03      24.89     18.36
 256     15.75     12.91      44.64     59.03
 512     36.97     35.61     105.59    121.52
1024     59.15     90.57     190.20    311.38

BERT-base layer: FFN 4,722,432 vs attention 2,362,368 parameters, ratio 2.00
mean L2 norm: word embeddings 1.401, position embeddings 0.437`,
        notes: [
          { t: "p", text: "On this CPU, attention's forward pass was faster up to about 512 tokens and lost clearly at 1,024 (91 ms against 59 ms). The crossover is set by hardware and threading, so expect it to move on yours." },
          { t: "p", text: "The backward-pass result is the opposite of what the exercise predicts, and it shows where that prediction applies. At 32 tokens attention's forward-plus-backward was 3.2 times faster than the LSTM's. From 256 tokens upward the LSTM was faster, because attention's backward pass is quadratic as well. The 'gap widens in attention's favour' claim is about GPUs, where the LSTM's sequential steps leave the hardware idle and attention's matrix multiplications fill it. On a CPU with four threads there is little idle capacity to fill." },
          { t: "p", text: "BERT-base's feed-forward block holds exactly twice the attention block's parameters (4.72M against 2.36M), because d_ff is 4 × d_model. Its position embeddings have a mean norm about a third of the word embeddings' (0.44 against 1.40). BERT learns positions rather than adding a fixed sinusoid, so the 'scale embeddings by √d' step from the original paper is not done explicitly here." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: replacing an LSTM made inference slower",
      body: [
        { t: "p", text: "**Symptom.** A team replaced an LSTM text model with a small transformer expecting faster inference, and CPU latency rose." },
        { t: "p", text: "**Mechanism.** On long sequences on CPU, attention's quadratic cost exceeded the LSTM's sequential cost. The transformer's speed advantage is in parallel training on accelerators." },
        { t: "p", text: "**Fix.** Latency was measured on the deployment hardware at real sequence lengths before the switch, and the transformer was kept for its accuracy with inputs truncated." }
      ] }
  ],

  takeaways: [
    "On a CPU attention was faster than an LSTM up to about 128 tokens, level at 256 and about 1.5 times slower at 512: its arithmetic is quadratic in sequence length.",
    "The paper's 10-100x is a GPU training claim: recurrence leaves hardware idle between sequential steps, attention saturates it.",
    "The durable advantage is path length — 1 step between any two positions against up to T-1 — which removes vanishing gradients along the time axis.",
    "Original configuration: d_model 512, 8 heads, d_ff 2048, 6 layers, d_k = d_v = 64.",
    "The FFN holds 2.00x the parameters of the attention block; two-thirds of each block is not attention."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why was attention slower than the LSTM at 512 tokens?",
      options: ["A benchmarking error in the measurement", "Quadratic arithmetic with little CPU parallelism", "The LSTM had far fewer parameters to run", "MultiheadAttention is entirely unoptimised"],
      answer: 1,
      why: "64 ms against 44 ms at 512 tokens, and three times slower at 1,024. The LSTM takes T sequential steps of cheap work; attention does T squared work in parallel. The paper's speed claim is about training on GPUs, where the RNN's sequential dependency leaves hardware idle, which is a different measurement." },
    { stem: "What is the structural advantage attention has regardless of wall clock?",
      options: ["It has fewer parameters", "Constant path length", "It uses less memory", "It initialises better"],
      answer: 1,
      why: "At 4,096 tokens an RNN gradient traverses 4,095 steps, each multiplying by a Jacobian, and that product vanishes or explodes. Attention connects any pair in one step, so the product never forms along the time axis. This is what actually lets transformers learn dependencies an LSTM cannot." },
    { stem: "Where are most of a transformer block's parameters?",
      options: ["In the attention projections", "In the feed-forward network", "In the layer norms", "Split evenly between them"],
      answer: 1,
      why: "At the paper's configuration, attention holds 1,050,624 parameters per encoder block and the FFN holds 2,099,712. The ratio follows from d_ff = 4 x d_model, a convention nearly every later model kept. It matters when budgeting memory or choosing what to quantise." }
  ] },

  interview: { title: "Interview", sub: "Transformer motivation", questions: [
    { level: "Core", q: "Why did transformers replace RNNs?",
      strong: "Training parallelism and constant path length — not fewer FLOPs.",
      answer: [{ t: "p", text: "Two reasons, and it's worth being precise because the usual answer — 'they're faster' — is only true in a specific sense. The first is training parallelism. An RNN processes tokens sequentially, so on a GPU the hardware sits idle between steps and you can't use the parallelism you're paying for. Attention computes every position at once as matrix multiplies, which saturates the hardware, and that's what made it practical to train much larger models on much more text. But it's not fewer FLOPs — attention is quadratic in sequence length where recurrence is linear. I benchmarked both on CPU and attention won by about 1.7x at 32 tokens, then was about 1.5x slower at 512, because on a CPU forward pass there's little parallelism to exploit and the quadratic term simply dominates. The second reason is the durable one: path length. In an RNN a gradient connecting two positions traverses up to T-1 steps, each multiplying by a Jacobian, and at 4,096 tokens that product vanishes or explodes — gating mitigates it but doesn't remove it. Attention connects any two positions in one step, so the product never forms along the time axis. That's what actually lets a transformer learn long-range dependencies, and it holds regardless of the wall clock." }] },
    { level: "Core", q: "Walk through the original encoder-decoder architecture.",
      strong: "Encoder blocks of self-attention plus FFN; decoder adds masked self-attention and cross-attention.",
      answer: [{ t: "p", text: "The encoder takes source tokens, embeds them, adds positional information, and passes them through N identical blocks. Each block is multi-head self-attention followed by a position-wise feed-forward network, with a residual connection and layer normalisation around each sublayer. The output is one contextualised vector per source token. The decoder has N blocks with three sublayers rather than two: masked self-attention over the target tokens generated so far, then cross-attention where the queries come from the decoder and the keys and values from the encoder output — that's the only place the two stacks meet — then the feed-forward network. The masking is what lets training be parallel while inference stays autoregressive: you feed the whole target sequence at once and the mask prevents each position seeing its own future. The original configuration was d_model 512, 8 heads, d_ff 2048, 6 layers each side, d_k and d_v of 64. One detail worth knowing is where the parameters sit: the FFN holds twice as many as the attention block, about 2.1M against 1.05M per encoder block, because d_ff is four times d_model. Most of a transformer is not attention." }] },
    { level: "Senior", q: "Someone says a transformer is always faster than an LSTM. How do you respond?",
      strong: "Ask which measurement — it's a training-throughput claim, and it reverses on long sequences.",
      answer: [{ t: "p", text: "I'd ask what's being measured, because the claim is true for training throughput on a GPU and false in general. Attention is O(T squared) in arithmetic and memory where recurrence is O(T); what attention buys is that all of that work is parallel, whereas an RNN's is inherently sequential. So on a GPU during training, where the batch and sequence dimensions can saturate the hardware, transformers win enormously. On a single CPU forward pass they may not: I measured PyTorch's MultiheadAttention against an LSTM at matched width and attention led by about 1.7x at 32 tokens, was roughly level at 256, about 1.5x slower at 512 and three times slower at 1,024. The advantage disappears with length, as the complexities predict. This matters practically in two places. Long-context inference is where the quadratic memory term becomes the binding constraint, which is why there's a whole literature on FlashAttention, sliding windows and linear attention. And autoregressive generation is the case people find most surprising — decoding is sequential regardless of architecture, so a transformer generates one token at a time just like an RNN, and it recomputes or caches attention over the whole prefix each step. That's why KV caching exists and why state-space models like Mamba are interesting again: constant per-token state during generation is a real advantage there." }] }
  ] }
});
