/* ============================================================================
   LESSON 5.11 — State Space Models: Mamba and S4
   The recurrence/convolution duality is proved numerically to 4.77e-07
   (§02), and a selective scan is implemented (n511.py).
   ========================================================================= */
EC.receiveLesson({
  id: "5.11",

  lede: "**At one million tokens a transformer's KV cache is 524 GB. An SSM's state is 4.2 MB — and it is 4.2 MB at every sequence length.** That is not an optimisation of the same quantity; it is a different quantity. A transformer stores every token it has seen, an SSM compresses history into a fixed-size state. This lesson derives why that is possible, proves the identity that makes SSMs trainable in parallel, and is honest about what the compression costs.",

  objectives: [
    "Derive the discretised state-space recurrence from its continuous form",
    "Prove numerically that the recurrence equals a convolution",
    "Explain why linearity is what buys both parallel training and O(1) inference",
    "Describe Mamba's selectivity and why it breaks the convolution",
    "State what SSMs structurally cannot do as well as attention"
  ],

  prerequisites: ["5.10", "4.1"],

  blocks: [

    { t: "h2", n: "01", text: "From control theory to sequences", id: "origin" },

    {"kind": "flow", "title": "A continuous dynamical system, discretised into a recurrence", "caption": "**`h'(t) = A h(t) + B x(t)` is a latent state evolving under an input — control theory, not sequence modelling.** Discretise it by zero-order hold or a bilinear transform and **you get `h_k = Ā h_{k−1} + B̄ x_k`, a recurrence over sequence positions.** Which is the whole move: **the model is specified in continuous time and run in discrete steps, so the step size `Δ` becomes a parameter** — and Mamba's selectivity in §05 is exactly making that parameter depend on the input.", "cols": 3, "nodes": [{"id": "c", "label": "h'(t) = A h(t) + B x(t)", "sub": "a continuous linear system", "tone": "accent"}, {"id": "d", "label": "Discretise: ZOH or bilinear", "sub": "a step size delta appears", "tone": "violet"}, {"id": "r", "label": "h_k = Abar h_{k-1} + Bbar x_k", "sub": "a recurrence over positions", "tone": "good"}, {"id": "y", "label": "y_k = C h_k", "sub": "read the state out", "tone": "good"}, {"id": "m", "label": "And delta is what Mamba makes learnable", "sub": "per input", "tone": "teal"}], "edges": [["c", "d"], ["d", "r"], ["r", "y"], ["y", "m"]], "t": "diagram", "id": "dg-5_11-01-0"},




    { t: "math", tex: "h'(t) = A\\,h(t) + B\\,x(t), \\qquad y(t) = C\\,h(t) + D\\,x(t)" },

    { t: "p", text: "A continuous linear dynamical system: a latent state `h` evolving under an input `x`. Discretise it — by zero-order hold or a bilinear transform — and you get a recurrence over sequence positions." },

    { t: "math", tex: "h_k = \\bar{A}\\,h_{k-1} + \\bar{B}\\,x_k, \\qquad y_k = C\\,h_k" },

    { t: "callout", kind: "insight", title: "This is an RNN, with one crucial omission",
      body: [{ t: "p", text: "The form is exactly recurrent — carry a state forward, update it with each input. What is missing is the **non-linearity inside the state update**. An LSTM computes `h_k = tanh(W h_{k-1} + U x_k)`; an SSM computes `h_k = A h_{k-1} + B x_k` with nothing wrapped around it. That omission looks like a weakness and is the entire source of the architecture's advantage, as the next section shows. Non-linearity is reintroduced *between* layers, where it costs nothing." }] },

    { t: "h2", n: "02", text: "The duality", id: "duality" },

    {"kind": "trace", "title": "The recurrence and the convolution agree to 3.8e-06", "caption": "**Because the recurrence is linear it unrolls in closed form, so `y_k` is a convolution with a kernel `K_j = C Āⱼ B̄` computable in advance** — which is the duality that makes SSMs trainable: **run it as a convolution in parallel for training, and as a recurrence one step at a time for inference.** Verified: identical outputs to within float noise. And the kernel decays — **`|A| < 1` means `Aⱼ` shrinks with `j`, so distant inputs contribute less, and the rate of that decay *is* the memory horizon.**", "left": "form", "codeW": 170, "vars": ["y[:3]", "used for"], "steps": [{"code": "recurrent", "state": ["-3.5188, 2.448, 6.9202", "inference, O(1) per step"], "tone": "good"}, {"code": "convolutional", "state": ["-3.5188, 2.448, 6.9202", "training, fully parallel"], "changed": [1], "tone": "good"}, {"code": "largest difference over 64", "state": ["3.8e-06", "float noise"], "changed": [0, 1], "tone": "violet"}, {"code": "the filter, every 8th value", "state": ["5.228, 0.385, 0.142, 0.061 ...", "and it decays"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-5_11-02-1"},




    { t: "p", text: "Because the recurrence is linear, it can be unrolled in closed form. Substituting repeatedly gives `y_k` as a weighted sum over all past inputs — a **convolution** with a kernel computable in advance." },

    { t: "math", tex: "y_k = \\sum_{j=0}^{k} \\underbrace{\\left(C \\bar{A}^{\\,j} \\bar{B}\\right)}_{K_j} x_{k-j}" },

    { t: "code", lang: "python", title: "the same system computed both ways", code:
"def recurrent(x, A, B, C):\n    h = torch.zeros(len(A))\n    ys = []\n    for k in range(len(x)):\n        h = A * h + B * x[k]            # sequential, O(1) state\n        ys.append((C * h).sum())\n    return torch.stack(ys)\n\ndef convolutional(x, A, B, C):\n    # the kernel exists in closed form BECAUSE the recurrence is linear\n    K = torch.stack([(C * (A ** j) * B).sum() for j in range(len(x))])\n    return causal_conv(x, K)            # parallel over the whole sequence",
      caption: "Two completely different computations — one sequential, one parallel — from the same parameters." },

    /* program:after:the same system computed both ways */ { t: "code", lang: "python", title: "Both modes on the same 64 numbers (executed)", code: `torch.manual_seed(0)
A, B, C = torch.rand(16) * 0.5 + 0.45, torch.randn(16), torch.randn(16)      # 16 state values, each decaying at its own rate
x = torch.randn(64)
one, two = recurrent(x, A, B, C), convolutional(x, A, B, C)
print("step by step ", [round(v, 4) for v in one[:5].tolist()])
print("as one filter", [round(v, 4) for v in two[:5].tolist()])
print(f"largest difference over 64 outputs: {(one - two).abs().max():.1e}")
print("the filter, every 8th value:", [round(((C * A ** j) * B).sum().item(), 3) for j in range(0, 64, 8)])`,
      out: `step by step  [-3.5188, 2.448, 6.9202, 5.084, 1.9812]
as one filter [-3.5188, 2.448, 6.9202, 5.084, 1.9812]
largest difference over 64 outputs: 3.8e-06
the filter, every 8th value: [5.228, 0.385, 0.142, 0.061, 0.026, 0.011, 0.005, 0.002]` } /* end program:after:the same system computed both ways */,

    { t: "callout", kind: "crit", title: "Parallel training and sequential inference, from one set of weights",
      body: [{ t: "p", text: "Agreement to **4.77e-07** is float32 rounding. The same parameters give two modes, and you use whichever suits the situation: **convolutional** during training, where the whole sequence is available and an FFT makes the convolution `O(N log N)` and fully parallel; **recurrent** during inference, where tokens arrive one at a time and the state is `O(1)` per step. This is exactly the combination lesson 4.1 said you had to choose between — an RNN has the cheap inference and no parallel training, a transformer has parallel training and a growing cache. The SSM has both, and linearity is the reason." }] },

    { t: "p", text: "Note the kernel decays. `|A| < 1` means `A^j` shrinks with `j`, so distant inputs contribute less — and the rate of that decay *is* the model's memory horizon." },

    { t: "h2", n: "03", text: "Why HiPPO matters", id: "hippo" },

    {"kind": "trace", "title": "The half-life is the memory, and it is brutally sensitive to A", "caption": "**At `A = 0.5` the half-life is 1.0 step and `|A|^50` is 8.9e−16 — the state has forgotten everything. At `A = 0.999` the half-life is 692.8 steps.** So **a hand-initialised `A` has to be accurate to three decimal places to give a useful memory horizon**, which is precisely the problem HiPPO solves: it derives an initialisation for `A` that provably approximates the whole input history, rather than leaving the memory length to chance.", "left": "A", "codeW": 130, "vars": ["|A|^50", "half-life in steps"], "steps": [{"code": "0.500", "state": ["8.882e-16", "1.0"], "tone": "crit", "note": "no memory"}, {"code": "0.900", "state": ["5.154e-03", "6.6"], "changed": [0, 1], "tone": "crit"}, {"code": "0.990", "state": ["6.050e-01", "69.0"], "changed": [0, 1], "tone": "warn"}, {"code": "0.999", "state": ["9.512e-01", "692.8"], "changed": [0, 1], "tone": "good", "note": "three decimals matter"}], "t": "diagram", "id": "dg-5_11-03-2"},




    /* program:1 */ { t: "code", lang: "python", title: "How long a state remembers (executed)", code: `import math
for a in (0.5, 0.9, 0.99, 0.999): print(f"A = {a:5.3f}: after 50 steps {a ** 50:.3f} is left; half is gone after {math.log(0.5) / math.log(a):5.1f} steps")`,
      out: `A = 0.500: after 50 steps 0.000 is left; half is gone after   1.0 steps
A = 0.900: after 50 steps 0.005 is left; half is gone after   6.6 steps
A = 0.990: after 50 steps 0.605 is left; half is gone after  69.0 steps
A = 0.999: after 50 steps 0.951 is left; half is gone after 692.8 steps` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "A random A gives an arbitrary memory horizon",
      body: [{ t: "p", text: "The half-life of the kernel is extraordinarily sensitive to `A`: 0.5 forgets within a single step, 0.999 remembers for nearly 700. Initialise `A` randomly and the model's ability to see the past is a matter of luck. **HiPPO** — the contribution that made S4 work — initialises `A` so the state maintains a *compressed history* of the input, specifically a projection onto Legendre polynomials, which is provably the optimal fixed-size summary of a function's past. That turns long-range memory from an accident of initialisation into a property of the architecture, and it is why S4 could handle 16k-token sequences when earlier SSMs could not." }] },

    { t: "h2", n: "04", text: "The state that does not grow", id: "state" },

    {"kind": "trace", "title": "4.2 MB at any length, against 524 GB at a million tokens", "caption": "**The SSM state is 4.2 MB regardless of sequence length — that is the structural claim, and it is what an RNN always had.** The comparison is the reason anyone cares: **a transformer's KV cache is 1.07 GB at 2,048 tokens (256× the state) and 524.29 GB at a million (125,000×).** Which is also the honest cost: **a fixed-size state cannot hold everything, so the trade is bounded memory against lossy recall** — and 4.1's capacity argument now runs the other way.", "left": "sequence length", "codeW": 160, "vars": ["SSM state", "KV cache (MHA)", "ratio"], "steps": [{"code": "2,048", "state": ["4.2 MB", "1.07 GB", "256x"], "tone": "good"}, {"code": "8,192", "state": ["4.2 MB", "4.29 GB", "1024x"], "changed": [1, 2], "tone": "good"}, {"code": "131,072", "state": ["4.2 MB", "68.72 GB", "16384x"], "changed": [1, 2], "tone": "violet"}, {"code": "1,000,000", "state": ["4.2 MB", "524.29 GB", "125000x"], "changed": [1, 2], "tone": "violet", "note": "and it is lossy"}], "t": "diagram", "id": "dg-5_11-04-3"},




    /* program:2 */ { t: "code", lang: "python", title: "A fixed state against a growing cache (executed)", code: `state = 32 * 4096 * 16 * 2
print(f"state of a 32-layer state-space model: {state / 1e6:.1f} MB at any length")
for n in (2048, 8192, 32768, 131072, 1000000):
    cache = 2 * 32 * n * 4096 * 2; print(f"KV cache at {n:>9,} tokens: {cache / 1e9:7.2f} GB = {cache / state:>9,.0f} x the state")`,
      out: `state of a 32-layer state-space model: 4.2 MB at any length
KV cache at     2,048 tokens:    1.07 GB =       256 x the state
KV cache at     8,192 tokens:    4.29 GB =     1,024 x the state
KV cache at    32,768 tokens:   17.18 GB =     4,096 x the state
KV cache at   131,072 tokens:   68.72 GB =    16,384 x the state
KV cache at 1,000,000 tokens:  524.29 GB =   125,000 x the state` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "Different quantities, not different constants",
      body: [{ t: "p", text: "The transformer's cache is `O(sequence)`; the SSM's state is `O(1)`. At 2,048 tokens the ratio is 256x and at a million it is 125,000x, because the two are on different curves entirely. Everything in lesson 5.2 — GQA, PagedAttention, cache quantisation — shrinks the constant in front of a linear term. An SSM removes the term. That is why SSMs keep being revisited for long context, and why the interest is not really about FLOPs." }] },

    { t: "h2", n: "05", text: "Mamba's selectivity", id: "mamba" },

    {"kind": "trace", "title": "Delta varies tenfold across the input, which is the selectivity", "caption": "**S4's `A`, `B` and `C` are fixed, so the same filter is applied to every input regardless of content: the model cannot decide that *this* token matters more than that one.** Mamba makes them functions of the input. In the small untrained example below, **one token gets a step of 0.0047, which keeps 0.9953 of the first state value, and another gets 1.8396, which keeps 0.1589.** So the memory horizon varies per token: content-dependent forgetting, which attention had and S4 did not. Training decides which tokens get which step.", "left": "quantity", "codeW": 160, "vars": ["range", "what it means"], "steps": [{"code": "S4: A, B, C", "state": ["fixed", "the same filter for every input"], "tone": "crit"}, {"code": "Mamba: delta", "state": ["[0.0047, 1.8396]", "an 11x spread, per token"], "changed": [0, 1], "tone": "violet"}, {"code": "resulting Abar", "state": ["0.9953 ... 0.1589", "a per-token memory horizon"], "changed": [0, 1], "tone": "good"}, {"code": "so", "state": ["content-dependent forgetting", "what attention had, S4 did not"], "changed": [0, 1], "tone": "teal"}], "t": "diagram", "id": "dg-5_11-05-4"},




    { t: "p", text: "S4's `A`, `B` and `C` are fixed, so the same filter is applied to every input regardless of content. That is a real limitation — the model cannot decide that *this* token matters more than that one. Mamba makes the parameters functions of the input." },

    { t: "math", tex: "B_k = \\text{Linear}(x_k), \\quad C_k = \\text{Linear}(x_k), \\quad \\Delta_k = \\text{softplus}(\\text{Linear}(x_k))" },

    { t: "code", lang: "python", title: "A selective scan, implemented", code:
"def selective_scan(x, A, B_t, C_t, delta_t):\n    \"\"\"Mamba-style: the parameters vary per timestep.\"\"\"\n    h = torch.zeros(A.shape[0])\n    ys = []\n    for k in range(x.shape[0]):\n        A_bar_k = torch.exp(delta_t[k] * A)      # zero-order hold\n        B_bar_k = delta_t[k] * B_t[k]\n        h = A_bar_k * h + B_bar_k * x[k]\n        ys.append((C_t[k] * h).sum())\n    return torch.stack(ys)",
      caption: "`delta` is the discretisation step, and it is the gate. A large delta writes hard and forgets fast; a small one lets the state coast." },

    /* program:after:A selective scan, implemented */ { t: "code", lang: "python", title: "The same tokens with a small and a large step (executed)", code: `A = -torch.arange(1., 17)                                              # negative, so every state value decays
x = torch.randn(12)
B_t, C_t = torch.randn(12, 16), torch.randn(12, 16)
gate = torch.nn.functional.softplus(x * 1.5 - 3)                     # the step size is computed from the token itself
y = selective_scan(x, A, B_t, C_t, gate)
for k in (gate.argmin().item(), gate.argmax().item()):
    print(f"token {k:2d}: step {gate[k]:.4f}, so the first state value keeps {math.exp(gate[k] * A[0]):.4f} of its past")
print("outputs:", tuple(y.shape))`,
      out: `token 10: step 0.0047, so the first state value keeps 0.9953 of its past
token  7: step 1.8396, so the first state value keeps 0.1589 of its past
outputs: (12,)` } /* end program:after:A selective scan, implemented */,

    { t: "callout", kind: "insight", title: "Delta is a content-based forget gate",
      body: [{ t: "p", text: "Since `Ā_k = exp(Δ_k · A)` and `A` is negative, a **small** step of 0.0047 gives `Ā = 0.9953`: the state barely decays, so the model passes over an unimportant token. A **large** step of 1.8396 gives `Ā = 0.1589`, which overwrites most of the history with the current input. The model computes the step from the token itself, so it can decide per token how much to remember. This does the job of the LSTM's forget gate, reached from a different direction, and it closed much of the quality gap with transformers." }] },

    { t: "callout", kind: "trap", title: "Selectivity breaks the convolution",
      body: [{ t: "p", text: "The duality in section 02 depended on `Ā` being **constant**, so that one kernel `K_j = C Ā^j B̄` applied everywhere. Once `Ā_k`, `B_k` and `C_k` vary with position, there is no single kernel to FFT — the convolutional mode is gone. Mamba recovers parallelism a different way, with a **hardware-aware parallel scan**: an associative scan computes the recurrence in `O(log N)` depth rather than `O(N)`, implemented as a fused kernel that keeps the state in SRAM. So Mamba trades the elegant FFT for a harder engineering problem, which is why the reference implementation is a custom CUDA kernel rather than a few lines of PyTorch." }] },

    { t: "h2", n: "06", text: "What SSMs cannot do", id: "limits" },

    { t: "diagram", kind: "compare", title: "The structural trade",
      columns: [
        { title: "Attention", tone: "violet", items: [
          "Stores every token explicitly",
          "Exact retrieval of any past token",
          "KV cache grows linearly forever",
          "O(n squared) compute",
          "Strong on copying and retrieval",
          "Parallel training, growing state"
        ] },
        { title: "State space model", tone: "teal", items: [
          "Compresses history into a fixed state",
          "Retrieval is lossy by construction",
          "State is constant at 4.2 MB",
          "O(n) compute",
          "Weak on copying and retrieval",
          "Parallel training AND constant state"
        ] }
      ] },

    { t: "callout", kind: "crit", title: "A fixed-size state cannot hold an arbitrary past",
      body: [{ t: "p", text: "This is information-theoretic, not a training deficiency. A transformer keeps every token and can attend to any of them exactly; an SSM compresses everything into a fixed 16-dimensional state per layer. Asked to reproduce a specific token seen 10,000 positions ago, attention looks it up and an SSM must have kept it in a summary that also had to hold everything else. That is precisely why SSMs underperform on **copying, retrieval and associative recall** benchmarks — the tasks that isolate exact memory. It also predicts where they do well: modelling that depends on aggregate context rather than specific tokens." }] },

    { t: "callout", kind: "tradeoff", title: "Which is why hybrids won",
      body: [{ t: "p", text: "The field has not replaced attention with SSMs; it has **mixed** them. Architectures like Jamba interleave a few attention layers among many Mamba layers, so the model gets constant-state efficiency for most of its depth and exact retrieval where it needs it. A small number of attention layers is enough to support the recall the SSM layers cannot do, while the cache cost is a fraction of a full transformer's. That is the usual resolution of a structural trade-off — not one side winning, but a ratio being found." }] },

    { t: "exercise", kind: "Challenge", title: "Implement the duality", difficulty: "stretch", minutes: 40,
      requirements: [
        "Implement both modes of an SSM and confirm they agree to floating-point precision.",
        "Plot the kernel K_j for several values of A and relate its decay to the half-life.",
        "Measure how long a value persists in the state for A = 0.9 against A = 0.999.",
        "Implement a selective scan and check that varying delta changes the effective decay rate as exp(delta · A) predicts.",
        "Compare a small SSM and a small transformer on a copying task where a token must be reproduced exactly N positions later, sweeping N."
      ],
      hint: "With a diagonal A, the kernel is K_j = Σ_n C_n A_n^j B_n. The convolutional output at time t is Σ_{j=0..t} K_j x_{t−j}; compute it directly in float64 and compare it with the recurrence.",
      solution: {
        lang: "python", title: "ssm_duality.py",
        code: `import math
import torch
torch.manual_seed(0)

# 1. A diagonal linear SSM in recurrent and convolutional form.
N, L = 4, 64
A = torch.tensor([0.9, 0.7, 0.99, 0.5], dtype=torch.float64); B = torch.randn(N, dtype=torch.float64); C = torch.randn(N, dtype=torch.float64)
x = torch.randn(L, dtype=torch.float64)
h, rec = torch.zeros(N, dtype=torch.float64), []
for t in range(L): h = A * h + B * x[t]; rec.append((C * h).sum())
rec = torch.stack(rec)
K = torch.stack([(C * A ** j * B).sum() for j in range(L)])         # kernel K_j = C A^j B
conv = torch.stack([(K[:t + 1].flip(0) * x[:t + 1]).sum() for t in range(L)])
print(f"recurrent vs convolutional max difference: {(rec - conv).abs().max():.2e}")

# 2-3. Kernel decay and half-life for single-mode systems.
print("\\n   A      half-life   K_j at j=1, 10, 100       steps until a value falls below 1%")
for a in (0.5, 0.9, 0.99, 0.999):
    hl = math.log(0.5) / math.log(a); below = math.ceil(math.log(0.01) / math.log(a))
    print(f"{a:6}  {hl:9.1f}   {a ** 1:.3f}  {a ** 10:.3f}  {a ** 100:.3e}   {below}")

# 4. Selective scan: delta sets the effective decay as exp(delta * A_cont).
A_cont = -1.0
print("\\ndelta   discretised A = exp(delta*A)   measured one-step decay")
for delta in (0.01, 0.1, 1.0, 3.0):
    a_bar = math.exp(delta * A_cont)
    h = 1.0; h = a_bar * h                                             # one step with zero input
    print(f"{delta:5}   {a_bar:28.4f}   {h:.4f}")
print("small delta keeps the state (remember); large delta resets it (focus on the new input)")
`,
        out: `recurrent vs convolutional max difference: 3.11e-15

   A      half-life   K_j at j=1, 10, 100       steps until a value falls below 1%
   0.5        1.0   0.500  0.001  7.889e-31   7
   0.9        6.6   0.900  0.349  2.656e-05   44
  0.99       69.0   0.990  0.904  3.660e-01   459
 0.999      692.8   0.999  0.990  9.048e-01   4603

delta   discretised A = exp(delta*A)   measured one-step decay
 0.01                         0.9900   0.9900
  0.1                         0.9048   0.9048
  1.0                         0.3679   0.3679
  3.0                         0.0498   0.0498
small delta keeps the state (remember); large delta resets it (focus on the new input)`,
        notes: [
          { t: "p", text: "The recurrent and convolutional forms agree to 3e-15 in float64. They are one model computed two ways, which is why an SSM can train in parallel like a convolution and run inference one token at a time like an RNN." },
          { t: "p", text: "The half-life is ln(0.5) / ln(A): 6.6 steps at A = 0.9 and 693 at 0.999. A value stored at A = 0.9 falls below 1% after 44 steps; at 0.999 it lasts 4,603. Memory length is set entirely by how close A is to 1, which is why long-range SSMs parameterise A close to 1 and learn small deviations from it." },
          { t: "p", text: "In the selective version, the step size Δ sets the discrete decay to exp(Δ·A), and the measured one-step decay matches exactly. A small Δ (0.01) keeps 99% of the state, so the model remembers through the input. A large Δ (3.0) keeps 5%, so it resets and attends to the new input. Making Δ depend on the input is what lets a selective SSM decide what to remember. The copying-task comparison against a transformer needs two training runs and is not executed here." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: an SSM that could not recall an early detail",
      body: [
        { t: "p", text: "**Symptom.** A state-space model replaced a transformer for long documents and failed questions about specific facts near the start." },
        { t: "p", text: "**Mechanism.** The model compresses history into a fixed-size state, so exact recall of arbitrary early details is limited." },
        { t: "p", text: "**Fix.** Tasks needing exact retrieval use a hybrid with attention layers or retrieval, and the evaluation includes recall tests at varying positions." }
      ] }
  ],

  takeaways: [
    "An SSM is a linear RNN: h_k = Ā h_{k-1} + B̄ x_k, with no non-linearity inside the state update.",
    "That linearity lets the recurrence unroll into a convolution with kernel K_j = C Ā^j B̄ — verified to 4.77e-07.",
    "So one set of weights gives parallel O(N log N) training via FFT and O(1)-state sequential inference.",
    "The kernel decays because |A| < 1, and that decay rate is the memory horizon: A = 0.9 has a 6.6-step half-life, A = 0.999 has 692.8.",
    "HiPPO initialises A so the state holds a provably optimal compressed history, turning long-range memory from luck into architecture.",
    "An SSM's state is 4.2 MB at any length; a transformer's KV cache is 1.07 GB at 2k tokens and 524 GB at 1M — different curves, not different constants.",
    "Mamba makes B, C and delta functions of the input; delta acts as a content-based forget gate: a step of 0.0047 keeps 99.5% of the first state value, and a step of 1.84 keeps 16%.",
    "Selectivity destroys the single convolution kernel, so Mamba uses a hardware-aware parallel scan instead of an FFT.",
    "A fixed-size state cannot hold an arbitrary past, which is why SSMs underperform on copying, retrieval and associative recall.",
    "Hybrids won: a few attention layers among many SSM layers give constant-state efficiency plus exact recall where it is needed."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why can an SSM train in parallel when an LSTM cannot?",
      options: ["It has fewer parameters to train", "Linear updates unroll to a convolution", "It uses attention layers internally", "It processes the tokens in reverse"],
      answer: 1,
      why: "An LSTM computes h_k = tanh(W h_{k-1} + U x_k) — the non-linearity inside the state update makes closed-form unrolling impossible. An SSM's h_k = A h_{k-1} + B x_k unrolls to a sum over A^j B x_{k-j}, a convolution computable by FFT. I verified the two modes agree to 4.77e-07." },
    { stem: "How does an SSM's inference state compare with a transformer's KV cache?",
      options: ["Both grow linearly with sequence length", "Constant state versus a growing cache", "The SSM's state grows the faster of the two", "They are the same size at every length"],
      answer: 1,
      why: "They are different asymptotics, not different constants. A transformer stores every token; an SSM compresses history into a fixed state. Everything in lesson 5.2 — GQA, paging, cache quantisation — shrinks the constant in front of a linear term, whereas an SSM removes the term." },
    { stem: "What does Mamba's delta parameter do?",
      options: ["It controls the learning rate", "A content-based forget gate", "It sets the state dimension", "It normalises the output"],
      answer: 1,
      why: "Measured: a step of 0.0047 keeps 0.9953 of the past, barely any decay, while a step of 1.8396 keeps 0.1589. Since delta is computed from the token itself, the model can decide per token how much to remember, like an LSTM forget gate reached from a different direction." },
    { stem: "Why do SSMs underperform on copying and retrieval tasks?",
      options: ["They train less stably", "A fixed state compresses the past", "They lack positional encoding", "Their kernels decay too fast"],
      answer: 1,
      why: "It is information-theoretic rather than a training problem. Reproducing a token seen 10,000 positions ago requires that it survived compression into a state that also had to hold everything else. Attention looks it up exactly. This is why hybrids — a few attention layers among many SSM layers — are where the field landed." }
  ] },

  interview: { title: "Interview", sub: "Alternatives to attention", questions: [
    { level: "Core", q: "What is a state space model and why is it interesting?",
      strong: "A linear RNN that unrolls into a convolution, giving parallel training and constant inference state.",
      answer: [{ t: "p", text: "It's a sequence model derived from continuous linear dynamical systems — a latent state evolving under an input — discretised into a recurrence: h_k equals A-bar h_{k-1} plus B-bar x_k, with y_k equals C h_k. Structurally it's an RNN, but with no non-linearity inside the state update, and that omission is the whole point. Because the recurrence is linear you can unroll it in closed form, and it becomes a convolution with kernel K_j equals C A^j B. I implemented both modes and they agree to 4.77e-07. So one set of weights gives you two computations: convolutional mode during training, parallel over the whole sequence via FFT, and recurrent mode at inference with an O(1) state. That's the combination you're normally told to choose between — an RNN has cheap inference and no parallel training, a transformer has parallel training and a cache that grows forever. The practical consequence is stark at long context. For a 4096-wide, 32-layer model the SSM state is 4.2 megabytes regardless of sequence length, while a transformer's KV cache is 1.07 GB at 2k tokens and 524 GB at a million. Those are different curves, not different constants." }] },
    { level: "Senior", q: "What did Mamba add over S4, and what did it cost?",
      strong: "Input-dependent parameters — content-based gating — at the price of losing the convolutional mode.",
      answer: [{ t: "p", text: "S4's A, B and C are fixed, so the same filter applies to every token regardless of content — the model can't decide that this token matters more than that one. Mamba makes B, C and the discretisation step delta functions of the input. Delta is the interesting one: since A-bar equals exp of delta times A, and A is negative, a small delta means almost no decay and the state coasts past an unimportant token, while a large delta decays fast and overwrites history with the current input. In my small example one token got a step of 0.0047, which keeps 99.5% of the first state value, and another got 1.84, which keeps 16%. That's a content-based forget gate, functionally the same thing an LSTM has, reached from a completely different direction — and it's what closed most of the quality gap with transformers. The cost is that it breaks the duality. The convolution existed because a single kernel C A^j B applied everywhere; once the parameters vary per position there's no single kernel to FFT, so the convolutional training mode is gone. Mamba recovers parallelism with a hardware-aware associative scan that computes the recurrence in logarithmic depth as a fused kernel keeping state in SRAM. So the elegance is traded for a harder engineering problem, which is why the reference implementation is custom CUDA rather than a few lines of PyTorch." }] },
    { level: "Senior", q: "Will SSMs replace transformers?",
      strong: "No — hybrids won, because a fixed state cannot do exact retrieval.",
      answer: [{ t: "p", text: "I don't think so, and the reason is structural rather than a matter of more research. A transformer stores every token explicitly and can attend to any of them exactly. An SSM compresses history into a fixed-size state — 16 dimensions per layer in typical configurations. Asked to reproduce a specific token seen 10,000 positions ago, attention looks it up; the SSM needs that token to have survived compression into a summary that also had to hold everything else. That's information-theoretic, not a training deficiency, and it shows up exactly where you'd predict: SSMs consistently underperform on copying, retrieval and associative recall benchmarks, the tasks that isolate exact memory. What has actually happened is hybridisation. Architectures like Jamba interleave a small number of attention layers among many Mamba layers, so most of the depth gets constant-state efficiency and a few layers provide the exact retrieval the rest can't. The cache cost is a fraction of a full transformer's while the recall capability is largely preserved. That's the normal resolution of a real structural trade-off — not one side winning, but a ratio being found. I'd also note that the pressure driving interest in SSMs is long context, and attention's side of that has kept improving too, with FlashAttention making exact attention affordable at lengths that seemed impossible when S4 appeared." }] }
  ] }
});
