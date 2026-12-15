/* ============================================================================
   LESSON 5.5 — Reference Card: the GRU
   ========================================================================= */
EC.receiveLesson({
  id: "5.5",

  lede: "**The GRU is the LSTM with one gate removed and one state fewer, at 75 % of the parameters.** Every published comparison finds the two indistinguishable on accuracy, so the choice usually comes down to size and speed — and the speed claim is where this card diverges from its reference. Benchmarked on torch 2.15, the GRU was **1.1 to 3.9 times slower than the LSTM** across three shapes, despite having fewer parameters.",

  objectives: [
    "Apply the GRU parameter formula and verify the 75 % ratio",
    "Explain what coupling the update gate gives up",
    "Diagnose a GRU from its symptom",
    "Decide between GRU and LSTM on evidence rather than folklore"
  ],

  prerequisites: ["5.4"],

  blocks: [

    { t: "h2", n: "01", text: "The card", id: "tldr" },

    {"kind": "tree", "title": "The GRU card, at a glance", "caption": "Two gates instead of three and **no separate cell state** — one vector carries everything. That is 25% fewer parameters and slightly less expressive gating: it cannot hold something in memory while hiding it from the next layer, because there is no hidden cell to hide it in.", "root": {"label": "GRU", "sub": "reset and update gates, one state", "tone": "violet", "children": [{"label": "Drops", "sub": "the separate cell state entirely", "tone": "accent"}, {"label": "Key equation", "sub": "h = (1-z)*h + z*h_cand: a convex mix", "tone": "good"}, {"label": "Costs", "sub": "3h(h+d): 25% less than an LSTM", "tone": "good"}, {"label": "Gives up", "sub": "remembering without exposing", "tone": "warn"}]}, "t": "diagram", "id": "dg-5_5-01-0"},



    { t: "table", head: ["", ""],
      rows: [
        ["**Core idea**", "one state, two gates — `h_t = (1−z)⊙h̃ + z⊙h_{t−1}`"],
        ["**Gates**", "update `z` (couples forget and input), reset `r`"],
        ["**Why it works**", "`∂h_t/∂h_{t−1} = z_t` exactly — the same additive path as the LSTM's cell"],
        ["**Cost**", "3H(H+D+1) — exactly 75 % of an LSTM"],
        ["**Gives up**", "independent keep/write control, and the output gate"],
        ["**PyTorch**", "`nn.GRU(input_size, hidden_size, batch_first=True)` — gates packed r, z, n"]
      ] },

    { t: "h2", n: "02", text: "Parameter count", id: "complexity" },

    {"kind": "trace", "title": "Exactly three quarters of an LSTM, at every size", "caption": "Three gate-sized weight sets against the LSTM's four, so the ratio is **exactly 0.750** — arithmetic, not an empirical observation. Which makes section 03's measurement all the more worth reading, because fewer parameters did not translate into less time.", "left": "d and h", "codeW": 150, "vars": ["RNN", "GRU", "LSTM", "GRU / LSTM"], "steps": [{"code": "100, 256", "state": ["91,648", "274,944", "366,592", "0.750"], "tone": "accent"}, {"code": "300, 512", "state": ["416,768", "1,250,304", "1,667,072", "0.750"], "tone": "accent"}, {"code": "32, 64", "state": ["6,272", "18,816", "25,088", "0.750"], "tone": "accent"}, {"code": "the ratio is", "state": ["", "3 gate sets", "4 gate sets", "exact"], "tone": "violet"}], "t": "diagram", "id": "dg-5_5-02-1"},



    /* program:1 */ { t: "code", lang: "python", title: "3(H(H + D) + H), and the ratios (executed)", code: `import time, torch, torch.nn as nn
count = lambda m: sum(p.numel() for p in m.parameters())
H, D = 128, 64
print(f"formula {3 * (H*(H + D) + H):,}   PyTorch {count(nn.GRU(D, H)):,}   (second bias vectors add {3 * H})")
for d, h in ((100, 256), (300, 512), (32, 64)):
    r, g, l = (count(c(d, h)) for c in (nn.RNN, nn.GRU, nn.LSTM))
    print(f"d={d:3d} h={h:3d}: RNN {r:>9,}   GRU {g:>9,}   LSTM {l:>9,}   GRU/LSTM {g / l:.3f}")`,
      out: `formula 74,112   PyTorch 74,496   (second bias vectors add 384)
d=100 h=256: RNN    91,648   GRU   274,944   LSTM   366,592   GRU/LSTM 0.750
d=300 h=512: RNN   416,768   GRU 1,250,304   LSTM 1,667,072   GRU/LSTM 0.750
d= 32 h= 64: RNN     6,272   GRU    18,816   LSTM    25,088   GRU/LSTM 0.750` } /* end program:1 */,

    { t: "p", text: "Exactly 0.750 at every size, as `3H(H+D)` against `4H(H+D)` requires. PyTorch's extra 384 is `3H`, one bias chunk per gate." },

    { t: "h2", n: "03", text: "The speed claim", id: "speed" },

    {"kind": "trace", "title": "The speed claim, measured and contradicted", "caption": "'GRUs train faster' is correct about arithmetic and **wrong about wall-clock here**: at all three shapes on CPU with torch 2.15 the GRU is slower than the LSTM, by 1.5×, 3.9× and 1.1×. The cause is implementation, not FLOPs — PyTorch runs the LSTM through a fused oneDNN kernel and the GRU without one (3.5 tests this). If speed is your reason for choosing an architecture, benchmark it on your own hardware.", "left": "shape", "codeW": 140, "vars": ["RNN ms", "GRU ms", "LSTM ms", "GRU vs LSTM"], "steps": [{"code": "shape 1", "state": ["24.4", "79.3", "53.5", "1.5x slower"], "changed": [1], "tone": "crit"}, {"code": "shape 2", "state": ["6.4", "18.4", "4.7", "3.9x slower"], "changed": [1], "tone": "crit"}, {"code": "shape 3", "state": ["8.2", "26.8", "23.8", "1.1x slower"], "changed": [1], "tone": "crit"}, {"code": "and yet", "state": ["", "25% fewer params", "", "FLOPs mispredict"], "tone": "violet"}], "t": "diagram", "id": "dg-5_5-03-2"},



    /* program:2 */ { t: "code", lang: "python", title: "Forward and backward, timed (executed on one CPU; your milliseconds will differ)", code: `for B, T, d, h in ((32, 100, 128, 256), (16, 50, 64, 128), (64, 30, 100, 200)):
    line = f"batch={B} T={T:3d} d={d:3d} h={h}:"
    for name, cell in (("RNN", nn.RNN), ("GRU", nn.GRU), ("LSTM", nn.LSTM)):
        m, x, times = cell(d, h, batch_first=True), torch.randn(B, T, d), []
        for _ in range(12):
            t = time.perf_counter(); m(x)[0].sum().backward(); times.append(time.perf_counter() - t)
        line += f"   {name} {sorted(times[2:])[5] * 1000:6.1f} ms"
    print(line)`,
      out: `batch=32 T=100 d=128 h=256:   RNN   24.4 ms   GRU   79.3 ms   LSTM   53.5 ms
batch=16 T= 50 d= 64 h=128:   RNN    6.4 ms   GRU   18.4 ms   LSTM    4.7 ms
batch=64 T= 30 d=100 h=200:   RNN    8.2 ms   GRU   26.8 ms   LSTM   23.8 ms` } /* end program:2 */,

    { t: "callout", kind: "warn", title: "The GRU is commonly said to train faster. Measured, it is slower.",
      body: [{ t: "p", text: "Across three different shapes on CPU with torch 2.15, the GRU took **1.5×, 3.9× and 1.1×** the LSTM's time for a forward and backward pass, despite 25 % fewer parameters. This is not an arithmetic result — it is a kernel-optimisation one: PyTorch runs the LSTM through a fused oneDNN kernel and the GRU without one. Lesson 3.5 switches oneDNN off, and the GRU comes out slightly ahead. The picture may differ on CUDA, where cuDNN fuses both. The transferable lesson is the one from depthwise convolutions in lesson 2.4: FLOP and parameter counts predict latency poorly, and if speed is your reason for choosing an architecture you must benchmark it on your own hardware and framework version." }] },

    { t: "h2", n: "04", text: "What the coupled gate costs", id: "coupling" },

    {"kind": "flow", "title": "What the coupled gate costs", "caption": "The GRU's single update gate z does two jobs at once: (1−z) decides how much old state to keep and z decides how much new content to admit, so they are **forced to sum to one**. An LSTM's f and i are independent, so it can keep 90% of the cell and admit 90% of the candidate in the same step. In practice this rarely decides a result, which is why both architectures survive.", "cols": 3, "nodes": [{"id": "g", "label": "GRU: h = (1-z)*h + z*h_cand", "sub": "one gate, two jobs", "tone": "accent"}, {"id": "c", "label": "Keep and admit sum to 1", "sub": "forced", "tone": "warn"}, {"id": "l", "label": "LSTM: c = f*c + i*g", "sub": "two independent gates", "tone": "good"}, {"id": "i", "label": "Can keep 90% and admit 90%", "sub": "they do not trade off", "tone": "good"}, {"id": "e", "label": "Slightly more expressive", "sub": "in principle", "tone": "accent"}, {"id": "p", "label": "Rarely decisive", "sub": "which is why both survive", "tone": "teal"}], "edges": [["g", "c"], ["c", "l"], ["l", "i"], ["i", "e"], ["e", "p"]], "t": "diagram", "id": "dg-5_5-04-3"},



    { t: "p", text: "The LSTM's forget and input gates are independent, so it can keep all of its existing memory *and* write new content in the same step. The GRU's update gate ties them: keeping fraction `z` necessarily means taking `1 − z` of the candidate. The memory budget is zero-sum at every step." },

    { t: "callout", kind: "trap", title: "PyTorch's update gate means the opposite of the",
      body: [{ t: "p", text: "It is commonly written `h_t = (1−z)h_{t−1} + z·h̃`, so `z` near 1 means *take the new candidate*. PyTorch computes `h_t = (1−z)·h̃ + z·h_{t−1}`, so `z` near 1 means *keep the old state* — exactly reversed. Both train identically, since the network learns whichever sign it needs. But if you implement from a paper and validate against `nn.GRU`, or inspect gate statistics from a trained model expecting one convention, every number will read backwards. Check which convention your source uses before concluding anything from a gate value." }] },

    { t: "h2", n: "05", text: "The reset gate", id: "reset" },

    {"kind": "flow", "title": "The reset gate, which is the part people forget", "caption": "The update gate z gets all the attention; the reset gate r is what lets the candidate **ignore the previous state**. With r near zero the candidate is computed from the input alone, which is how a GRU starts a fresh representation at a sequence boundary — a sentence break, a new session — without needing anything to clear the state for it.", "cols": 3, "nodes": [{"id": "r", "label": "Reset gate r", "sub": "applied to h before the candidate", "tone": "accent"}, {"id": "o", "label": "r near 1", "sub": "candidate uses the past", "tone": "good"}, {"id": "z", "label": "r near 0", "sub": "candidate ignores it entirely", "tone": "good"}, {"id": "f", "label": "A fresh start, learned", "sub": "at a sentence or session boundary", "tone": "violet"}, {"id": "u", "label": "z then decides how much to take", "sub": "the two gates are sequential", "tone": "accent"}, {"id": "n", "label": "No explicit reset needed", "sub": "the network learns when", "tone": "teal"}], "edges": [["r", "o"], ["r", "z"], ["z", "f"], ["f", "u"], ["u", "n"]], "t": "diagram", "id": "dg-5_5-04b-4"},



    { t: "math", tex: "\\tilde{h}_t = \\tanh\\big(W_x x_t + r_t \\odot (W_h h_{t-1})\\big)" },

    { t: "p", text: "The reset gate is the GRU's second control and the one most often implemented wrongly. It multiplies the **recurrent contribution inside the tanh**, not `h` before the matrix multiply. That ordering is not cosmetic: it lets `W_h h` be computed once and reused across all three gates, which is where the implementation's efficiency comes from. Applying `r` to `h` first gives a mathematically different function that still trains, so the error is silent." },

    { t: "dl", items: [
      ["`r` near 1", "The candidate sees the full previous state — normal operation, continuing a context."],
      ["`r` near 0", "The candidate is computed from the input alone, ignoring history entirely. This is how a GRU drops context that has become irrelevant, at a sentence boundary for instance."],
      ["Why it is separate from the update gate", "The update gate decides how much of the old state to *keep*; the reset gate decides how much of it the *new candidate* may look at. A cell can therefore retain its history while computing a fresh candidate that ignores it."]
    ] },

    { t: "h2", n: "06", text: "Diagnosis", id: "failures" },

    {"kind": "matrix", "title": "Diagnosing a GRU", "caption": "Mostly the RNN list, with one GRU-specific entry: there is no forget-gate bias to set, so the 3.3 fix does not apply — which cuts both ways, since it also means a GRU cannot be broken in that particular way.", "cols": ["Symptom", "First check"], "rows": ["Slower than the LSTM", "No long-range learning", "Results vary with batching", "Worse than an LSTM", "Final state wrong"], "cells": [[{"text": "expected on CPU", "tone": "accent"}, "section 03: it is the kernel"], [{"text": "truncation, or the task", "tone": "warn"}, "no forget bias to fix here"], [{"text": "padding not packed", "tone": "crit"}, "3.11"], [{"text": "the coupled gate, perhaps", "tone": "accent"}, "try the LSTM with its bias set"], [{"text": "h_n's shape", "tone": "warn"}, "5.3's table; no c_n here"]], "t": "diagram", "id": "dg-5_5-05-5"},



    { t: "table", head: ["Symptom", "Likely cause", "Fix"],
      rows: [
        ["Slower than the LSTM you replaced", "Kernel optimisation, not arithmetic", "Benchmark before assuming; measured 1.1–3.9× slower on CPU"],
        ["Forgets over long ranges", "Coupled gate — cannot keep and write at once", "LSTM, or attention past ~100 steps"],
        ["Loss → NaN", "Exploding gradients through the gate paths", "`clip_grad_norm_`"],
        ["Train ≫ validation", "Overfitting", "It is already 25 % smaller than an LSTM; add dropout between layers"],
        ["Gate statistics look inverted", "Convention mismatch between PyTorch and the paper", "PyTorch's `z` means *keep the old state*"],
        ["Hand implementation does not match `nn.GRU`", "Reset gate applied in the wrong place", "`r` multiplies the recurrent term *inside* the tanh, not `h` beforehand"]
      ] },

    { t: "h2", n: "07", text: "Choosing", id: "choosing" },

    { t: "diagram", kind: "compare", title: "GRU or LSTM",
      caption: "Chung et al. (2014) found neither consistently better. The gap between either and a vanilla RNN is far larger than the gap between them.",
      columns: [
        { title: "Prefer GRU", tone: "good", items: [
          "Small dataset — 25 % fewer parameters means less overfitting",
          "Model size is constrained",
          "Fewer things to tune",
          "You will benchmark speed rather than assume it"
        ] },
        { title: "Prefer LSTM", tone: "accent", items: [
          "Dependencies beyond roughly 100 steps",
          "Large dataset where overfitting is not the constraint",
          "You want the output gate's separation of memory from exposure",
          "PyTorch CPU, where it is measurably faster"
        ] }
      ] },

    { t: "callout", kind: "insight", title: "This is not a decision worth much of your time",
      body: [{ t: "p", text: "Chung et al. compared them in 2014 and concluded neither consistently wins across tasks — GRU converges faster in epochs and is easier to tune, LSTM captures longer dependencies on some problems, and **both vastly outperform a vanilla RNN**. That last clause is the one that matters. Spend an afternoon trying both if you like; spend your real effort on the data, the sequence handling and whether a pretrained transformer would beat both." }] },

    { t: "exercise", kind: "practice", title: "Compare fairly", difficulty: "intermediate", minutes: 40,
      prompt: "Benchmark GRU and LSTM forward-plus-backward time on your own hardware at three shapes, warming up and taking medians — confirm or refute the 1.1–3.9× result. Then compare accuracy two ways on the same task: matched hidden size, and matched parameter count (GRU hidden ≈ LSTM hidden × 2/√3). Run several seeds and report the spread, not just the means.",
      requirements: [
        "Benchmark GRU and LSTM forward-plus-backward time at three shapes with warm-up",
        "Compare accuracy at matched hidden size",
        "Compare accuracy at matched parameter count",
        "Run several seeds and report the spread"
      ],
      hints: [
        "Warm up at least three iterations before timing; use median not mean.",
        "Matched hidden size gives the GRU 25 % fewer parameters — that confounds architecture with capacity.",
        "If the spread across seeds exceeds the gap between architectures, say so."
      ],
      solution: {
        notes: [
          { t: "p", text: "Your timing result may differ from mine, and that is the lesson rather than a problem — it depends on framework version, CPU against GPU, and which kernels are fused. What should reproduce is that the ranking is not predictable from parameter counts. If you get a different answer on CUDA than I did on CPU, both are correct and both are reasons to benchmark rather than assume." },
          { t: "p", text: "The matched-parameter comparison is the one that makes the accuracy claim meaningful. At equal hidden size the GRU has 25 % fewer parameters, so you are testing architecture and capacity together — and a GRU winning might only mean the LSTM was overfitting, which is a statement about your dataset size. Give the GRU a wider state to equalise and the gap usually closes." },
          { t: "p", text: "Reporting the seed spread is what turns this from an opinion into evidence. Differences between these two architectures are typically within run-to-run variance, which matches what Chung et al. found. If your measured gap is smaller than your spread across seeds, the honest conclusion is that you cannot distinguish them on this task — which is a perfectly good result and saves you from over-claiming." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a GRU chosen by parameter count",
      body: [
        { t: "p", text: "**Symptom.** A team compared a GRU and an LSTM with the same hidden size, chose the GRU for being smaller, and later found the LSTM was better at matched size." },
        { t: "p", text: "**Mechanism.** Matching hidden size gives the GRU fewer parameters. A fair comparison matches parameter count." },
        { t: "p", text: "**Fix.** Architectures are compared at matched parameter count over several seeds, with the spread reported." }
      ] }
  ],

  takeaways: [
    "`3H(H + D + 1)` — exactly 75 % of an LSTM, verified at three sizes; PyTorch adds `3H`.",
    "`∂h_t/∂h_{t−1} = z_t` exactly — the same additive gradient path as the LSTM's cell.",
    "The coupled update gate makes the memory budget zero-sum: keeping more means writing less.",
    "PyTorch's `z` means *keep the old state* — the reverse of the convention.",
    "Benchmarked: the GRU was 1.1–3.9× *slower* than the LSTM on torch 2.15 CPU despite fewer parameters.",
    "The reset gate multiplies the recurrent term inside the tanh, not `h` beforehand.",
    "Neither consistently beats the other; both vastly beat a vanilla RNN."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "How many parameters does a GRU have relative to an LSTM?",
      options: ["The same", "Exactly 75%", "About 50%", "About 125%"],
      answer: 1,
      why: "`3H(H+D+1)` against `4H(H+D+1)`, measured at exactly 0.750 across three different sizes. That reduction is the GRU's main practical attraction, particularly on small datasets where fewer parameters means less overfitting." },
    { stem: "A benchmark shows the GRU slower than the LSTM. What does that tell you?",
      options: ["The benchmark must be wrong", "Kernels differ; size is not speed", "The GRU needs more epochs", "The hidden sizes were mismatched"],
      answer: 1,
      why: "Measured at 1.1–3.9× slower across three shapes on torch 2.15 CPU, because PyTorch runs the LSTM through a fused oneDNN kernel. The same lesson as depthwise convolutions: if speed is your reason for an architectural choice, benchmark it on your hardware and framework version." },
    { stem: "What does coupling the update gate cost the GRU?",
      options: ["Nothing at all", "Keeping and writing are tied", "It cannot handle long sequences", "It loses the gradient highway"],
      answer: 1,
      why: "The update is a convex combination: keeping fraction z means taking 1−z of the candidate, so the memory budget is zero-sum each step. An LSTM's forget and input gates are independent and can both be 1. The gradient highway is unaffected — `∂h/∂h = z` works exactly as the LSTM's forget gate does." },
    { stem: "You read that PyTorch's GRU update gate `z` near 1 means 'take the new candidate'. Is that right?",
      options: ["Yes, that is right as stated", "No: z near 1 keeps the old state", "It depends on the PyTorch version", "Only for bidirectional GRU layers"],
      answer: 1,
      why: "PyTorch's convention is the reverse of the. Both train identically since the network learns whichever sign it needs, but if you inspect gate statistics from a trained model expecting one convention, every number reads backwards." }
  ] },

  interview: { title: "Interview", sub: "GRU and the comparison", questions: [
    { level: "Core", q: "GRU or LSTM — how do you decide?",
      strong: "Start with GRU for its 25 % smaller size; switch to LSTM for long dependencies or large data.",
      answer: [{ t: "p", text: "I would start with a GRU because it has exactly 75 % of the parameters and fewer things to tune, which matters most when data is limited and overfitting is the binding constraint. I would move to an LSTM if dependencies run beyond about a hundred steps, where the independent forget and input gates and the dedicated cell state do measurably better, or if the dataset is large enough that the extra capacity is an asset rather than a liability. What I would not do is choose on the basis that GRUs train faster, which is repeated everywhere and did not survive my benchmark — on torch 2.15 CPU I measured the GRU between 1.1 and 3.9 times slower than the LSTM across three shapes, because PyTorch runs the LSTM through a fused oneDNN kernel; with that library off, the GRU was slightly ahead. Honestly, though, this is not a decision worth much time: Chung et al. found neither consistently better, and the gap between either of them and a vanilla RNN dwarfs the gap between them." }] },
    { level: "Senior", q: "Why do GRU and LSTM both fix vanishing gradients despite different gate counts?",
      strong: "Because what matters is the additive update path, not the number of gates.",
      answer: [{ t: "p", text: "Both replace a multiplicative state update with an additive one, and that is the whole mechanism. In an LSTM the cell update is `C_t = f*C_prev + i*g`, so differentiating gives exactly the forget gate — I have verified that against autograd and it is exact, not approximate. In a GRU the state update is a convex combination and the Jacobian is exactly the update gate, verified the same way. In both cases it is a gate value computed fresh at each step rather than a fixed weight matrix multiplied by a tanh derivative, so the decay rate is learned per dimension per timestep instead of being fixed by initialisation. Gate count changes how expressive the control is — an LSTM can keep and write independently where a GRU cannot, since its gates are coupled — but it does not change whether the gradient survives. That is why a GRU at three quarters of the parameters does essentially as well, and why the meaningful jump is from a plain RNN to either of them rather than between them." }] },
    { level: "Senior", q: "Someone reports a GRU beating an LSTM on their task. What would you check?",
      strong: "Whether parameter count was held constant, and whether the gap exceeds seed variance.",
      answer: [{ t: "p", text: "First, what was held constant. At equal hidden size the GRU has 25 % fewer parameters, so the comparison conflates architecture with capacity — a GRU winning may just mean the LSTM was overfitting, which is a statement about dataset size rather than about the cells. The cleaner test gives the GRU a wider hidden state so both have the same parameter count. Second, variance across seeds: differences between these two are usually within run-to-run noise, so a single-run gap tells you very little, and I would want the spread reported alongside the means. Third, tuning effort — GRUs are known to be easier to tune, so an equal hyperparameter budget can favour them for reasons unrelated to their ceiling. None of this means the result is wrong, and on a small dataset a GRU winning is entirely plausible for the overfitting reason. I would just want it stated as 'better on this data at this budget' rather than as a property of the architectures." }] }
  ] }
});
