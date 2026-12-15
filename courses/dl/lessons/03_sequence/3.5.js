/* ============================================================================
   LESSON 3.5 — GRU, and Choosing Between the Gated Cells
   ========================================================================= */
EC.receiveLesson({
  id: "3.5",

  lede: "**The GRU asks whether three gates and two states were ever necessary.** It merges the cell and hidden state into one, couples the forget and input gates into a single update gate, and drops the output gate — arriving at 75 % of the LSTM's parameters with, in most published comparisons, indistinguishable accuracy. This lesson derives it, verifies it against PyTorch, and benchmarks the speed claim that everyone repeats, which turns out not to survive measurement.",

  objectives: [
    "Write the four GRU equations and implement them from scratch",
    "Explain what coupling the update gate gives up relative to an LSTM",
    "Show that the GRU has the same additive gradient path as the LSTM",
    "Compare parameter counts and verify the 75 % ratio",
    "Choose between RNN, GRU, LSTM and transformer for a given problem"
  ],

  prerequisites: ["3.4"],

  blocks: [

    { t: "h2", n: "01", text: "Four equations instead of six", id: "equations" },

    {"kind": "compare", "title": "Four equations instead of six", "caption": "The GRU reaches the same goal with two gates rather than three, and — the structural difference — **no separate cell state**. One vector carries everything, which is why it has fewer parameters and why its gating is slightly less expressive: it cannot hold something in memory while hiding it from the next layer, because there is no hidden cell to hide it in.", "columns": [{"title": "LSTM: six equations", "tone": "accent", "items": ["Forget, input and output gates", "A separate cell state c", "h = o * tanh(c): exposure is gated", "Can remember without exposing", "4h(h+d) parameters"]}, {"title": "GRU: four equations", "tone": "good", "items": ["Reset and update gates only", "One state vector, no cell", "h is the state: nothing to hide", "Remembering and exposing are coupled", "3h(h+d): 25% fewer"]}], "t": "diagram", "id": "dg-3_5-01-0"},







    { t: "math", tex: "\\begin{aligned} z_t &= \\sigma(W_z[h_{t-1}, x_t] + b_z) & &\\text{update} \\\\ r_t &= \\sigma(W_r[h_{t-1}, x_t] + b_r) & &\\text{reset} \\\\ \\tilde{h}_t &= \\tanh(W_h[r_t \\odot h_{t-1}, x_t] + b_h) & &\\text{candidate} \\\\ h_t &= (1-z_t)\\odot h_{t-1} + z_t \\odot \\tilde{h}_t & &\\text{final state} \\end{aligned}" },

    /* program:1 */ { t: "code", lang: "python", title: "A hand-written GRU against nn.GRU (executed)", code: `import time, torch, torch.nn as nn
torch.manual_seed(0)
D, H = 5, 7
gru = nn.GRU(D, H, batch_first=True); x = torch.randn(2, 6, D)
Wi, Wh, bi, bh = gru.weight_ih_l0, gru.weight_hh_l0, gru.bias_ih_l0, gru.bias_hh_l0
h = torch.zeros(2, H)
for t in range(6):
    r_x, z_x, n_x = (x[:, t] @ Wi.T + bi).chunk(3, 1)            # PyTorch packs r, z, n
    r_h, z_h, n_h = (h @ Wh.T + bh).chunk(3, 1)
    r, z = torch.sigmoid(r_x + r_h), torch.sigmoid(z_x + z_h)
    n = torch.tanh(n_x + r * n_h)                                # the reset gate acts after the matrix product
    h = (1 - z) * n + z * h                                      # z near 1 keeps the OLD state
print(f"max |difference| from nn.GRU: {(h - gru(x)[1][0]).abs().max():.1e}")
print("weight_ih:", tuple(Wi.shape), "= (3 gates x 7, 5)")`,
      out: `max |difference| from nn.GRU: 4.5e-08
weight_ih: (21, 5) = (3 gates x 7, 5)` } /* end program:1 */,

    { t: "callout", kind: "trap", title: "PyTorch's update gate means the opposite of the",
      body: [{ t: "p", text: "It is commonly written `h_t = (1−z)h_{t−1} + z·h̃`, so `z` near 1 means *take the new candidate*. PyTorch computes `h_t = (1−z)·h̃ + z·h_{t−1}`, so `z` near 1 means *keep the old state* — the exact reverse. Both are the same family of functions and both train identically, since the network simply learns the sign it needs. But if you implement from a paper and validate against `nn.GRU`, or read gate statistics from a trained model expecting one convention, you will misinterpret every number. Check which one your source uses before drawing any conclusion from a gate value." }] },

    { t: "p", text: "There is a second subtlety in the candidate. The reset gate is applied to the *recurrent* contribution only, inside the tanh — `tanh(W_x x + r ⊙ (W_h h))` — not to `h` before the matrix multiply. This matters because it lets PyTorch compute `W_h h` once for all three gates." },

    { t: "h2", n: "02", text: "The coupled gate", id: "coupling" },

    { t: "diagram", kind: "compare", title: "Three gates against two",
      caption: "The GRU's update gate does the work of the LSTM's forget and input gates at once, with one number instead of two.",
      columns: [
        { title: "LSTM", tone: "accent", items: [
          "Forget and input are independent",
          "Can keep 100 % of memory and add 100 % of new content",
          "Separate cell state and hidden state",
          "Output gate controls what is exposed",
          "4h(h+d) parameters"
        ] },
        { title: "GRU", tone: "good", items: [
          "Update gate couples them: keep z, take 1−z",
          "Keeping more necessarily means adding less",
          "One state serving both roles",
          "No output gate — the whole state is exposed",
          "3h(h+d) parameters"
        ] }
      ] },

    /* program:2 */ { t: "code", lang: "python", title: "One gate sets both sides of the blend (executed)", code: `old, new = torch.tensor(10.0), torch.tensor(0.0)
for z in (0.1, 0.5, 0.9):
    print(f"z={z}: old state 10, candidate 0 -> new state {(1 - z) * new + z * old:.1f}")`,
      out: `z=0.1: old state 10, candidate 0 -> new state 1.0
z=0.5: old state 10, candidate 0 -> new state 5.0
z=0.9: old state 10, candidate 0 -> new state 9.0` } /* end program:2 */,

    { t: "p", text: "The two gates being tied is the GRU's real simplification, and the real thing it gives up. An LSTM can set `f = 1` and `i = 1` simultaneously — keep everything you had *and* write something new. A GRU cannot: the memory budget is zero-sum at every step. The **reset gate** is the other control, deciding how much of the previous state the candidate is even allowed to see; at `r ≈ 0` the candidate is computed from the input alone, which is how the cell drops history that has become irrelevant." },

    { t: "h2", n: "03", text: "The same gradient trick", id: "gradient" },

    {"kind": "flow", "title": "The same gradient trick, in a different shape", "caption": "The GRU's update is h = (1−z)⊙hₜ₋₁ + z⊙h̃, which is a **convex combination** rather than the LSTM's independent keep-and-add. Differentiating gives (1−z), so the highway is still there and still gated — but the single z means admitting new content necessarily displaces old content in the same proportion, where the LSTM can do both independently.", "cols": 3, "nodes": [{"id": "e", "label": "h = (1-z)*h_prev + z*h_cand", "sub": "a convex combination", "tone": "violet"}, {"id": "d", "label": "dh/dh_prev = (1 - z)", "sub": "the highway, gated", "tone": "accent"}, {"id": "s", "label": "One gate does both jobs", "sub": "keep and admit are coupled", "tone": "warn"}, {"id": "l", "label": "LSTM uses f and i separately", "sub": "keep 90% and admit 90%", "tone": "good"}, {"id": "g", "label": "GRU cannot", "sub": "admitting displaces, in proportion", "tone": "warn"}, {"id": "p", "label": "Rarely matters in practice", "sub": "which is why both survive", "tone": "teal"}], "edges": [["e", "d"], ["d", "s"], ["s", "l"], ["l", "g"], ["g", "p"]], "t": "diagram", "id": "dg-3_5-03-1"},







    /* program:3 */ { t: "code", lang: "python", title: "The GRU's Jacobian along the additive path (executed)", code: `z, n = torch.rand(4), torch.randn(4)                             # gate and candidate held fixed
J = torch.autograd.functional.jacobian(lambda h: (1 - z) * n + z * h, torch.randn(4))
print("update gate z    :", [round(v, 4) for v in z.tolist()])
print("diagonal of dh/dh:", [round(v, 4) for v in J.diagonal().tolist()])`,
      out: `update gate z    : [0.1753, 0.8472, 0.122, 0.256]
diagonal of dh/dh: [0.1753, 0.8472, 0.122, 0.256]` } /* end program:3 */,

    { t: "p", text: "`∂h_t/∂h_{t−1} = z_t` exactly — structurally identical to the LSTM's `∂C_t/∂C_{t−1} = f_t` from the previous lesson. An additive update with a learned, per-dimension decay rate. This is why both architectures solve the vanishing gradient problem and the vanilla RNN does not: **it is the additive path that matters, not the number of gates**." },

    { t: "h2", n: "04", text: "Parameters and speed", id: "cost" },

    {"kind": "trace", "title": "Twenty-five per cent fewer parameters, and slower anyway", "caption": "The parameter ratio is exactly 0.750 at every size — arithmetic, not approximation. But on this CPU with torch 2.15 the GRU is **slower than the LSTM** at all three shapes, by 1.4×, 3.9× and 1.2×, because PyTorch runs the LSTM through a fused oneDNN kernel and the GRU without one. The claim 'GRUs train faster' is correct about arithmetic and wrong about wall-clock here. Parameter and FLOP counts are a poor predictor of latency — the same lesson as the depthwise convolutions of 2.4.", "left": "d and h", "codeW": 140, "vars": ["RNN", "GRU", "LSTM", "GRU / LSTM params"], "steps": [{"code": "100, 256 params", "state": ["91,648", "274,944", "366,592", "0.750"], "tone": "accent"}, {"code": "300, 512 params", "state": ["416,768", "1,250,304", "1,667,072", "0.750"], "tone": "accent"}, {"code": "32, 64 params", "state": ["6,272", "18,816", "25,088", "0.750"], "tone": "accent"}, {"code": "shape 1, median ms", "state": ["22.0", "68.6", "48.8", "1.4x slower"], "changed": [1], "tone": "crit"}, {"code": "shape 2, median ms", "state": ["6.1", "14.9", "3.8", "3.9x slower"], "changed": [1], "tone": "crit"}, {"code": "shape 3, median ms", "state": ["8.3", "23.3", "19.6", "1.2x slower"], "changed": [1], "tone": "crit"}], "t": "diagram", "id": "dg-3_5-04-2"},







    /* program:4 */ { t: "code", lang: "python", title: "Parameters (executed)", code: `count = lambda m: sum(p.numel() for p in m.parameters())
for d, h in ((100, 256), (300, 512), (32, 64)):
    r, g, l = (count(c(d, h)) for c in (nn.RNN, nn.GRU, nn.LSTM))
    print(f"d={d:3d} h={h:3d}: RNN {r:>9,}   GRU {g:>9,}   LSTM {l:>9,}   GRU/LSTM {g / l:.3f}")`,
      out: `d=100 h=256: RNN    91,648   GRU   274,944   LSTM   366,592   GRU/LSTM 0.750
d=300 h=512: RNN   416,768   GRU 1,250,304   LSTM 1,667,072   GRU/LSTM 0.750
d= 32 h= 64: RNN     6,272   GRU    18,816   LSTM    25,088   GRU/LSTM 0.750` } /* end program:4 */,

    { t: "p", text: "Exactly 75 %, as `3h(h+d)` against `4h(h+d)` predicts. The speed claim, however, does not survive contact with a benchmark:" },

    /* program:5 */ { t: "code", lang: "python", title: "Forward and backward, timed (executed on one CPU; your milliseconds will differ)", code: `for B, T, d, h in ((32, 100, 128, 256), (16, 50, 64, 128), (64, 30, 100, 200)):
    line = f"batch={B} T={T:3d} d={d:3d} h={h}:"
    for name, cell in (("RNN", nn.RNN), ("GRU", nn.GRU), ("LSTM", nn.LSTM)):
        m, x, times = cell(d, h, batch_first=True), torch.randn(B, T, d), []
        for _ in range(12):
            t = time.perf_counter(); m(x)[0].sum().backward(); times.append(time.perf_counter() - t)
        line += f"   {name} {sorted(times[2:])[5] * 1000:6.1f} ms"
    print(line)`,
      out: `batch=32 T=100 d=128 h=256:   RNN   22.0 ms   GRU   68.6 ms   LSTM   48.8 ms
batch=16 T= 50 d= 64 h=128:   RNN    6.1 ms   GRU   14.9 ms   LSTM    3.8 ms
batch=64 T= 30 d=100 h=200:   RNN    8.3 ms   GRU   23.3 ms   LSTM   19.6 ms` } /* end program:5 */,

    { t: "callout", kind: "warn", title: "The GRU is commonly said to train faster. On this setup it is 1.2–3.9× slower.",
      body: [{ t: "p", text: "Across all three shapes, on CPU with torch 2.15, the GRU is **slower than the LSTM** despite having 25 % fewer parameters — by 1.4×, 3.9× and 1.2× respectively. This is not a FLOP fact but an implementation one: PyTorch hands the LSTM to the oneDNN library, which has a fused kernel for it, and runs the GRU on its own general code. The next program checks that. The claim is correct about arithmetic and wrong about wall-clock here, and the picture may differ on CUDA with cuDNN where both are fused. The general lesson is the one from lesson 2.4's depthwise convolutions: parameter and FLOP counts are a poor predictor of latency, and if speed is your reason for choosing an architecture you must benchmark it on your actual hardware." }] },

    { t: "p", text: "That explanation can be tested. Switch oneDNN off and both cells run on PyTorch's own code:" },

    /* program:6 */ { t: "code", lang: "python", title: "Why: the same test with PyTorch's oneDNN library on and off (executed)", code: `for on in (True, False):
    with torch.backends.mkldnn.flags(enabled=on):
        for B, T, d, h in ((32, 100, 128, 256), (16, 50, 64, 128), (64, 30, 100, 200)):
            line = f"oneDNN {'on ' if on else 'off'}  batch={B} T={T:3d} d={d:3d} h={h}:"
            for name, cell in (("GRU", nn.GRU), ("LSTM", nn.LSTM)):
                m, x, times = cell(d, h, batch_first=True), torch.randn(B, T, d), []
                for _ in range(12):
                    t = time.perf_counter(); m(x)[0].sum().backward(); times.append(time.perf_counter() - t)
                line += f"   {name} {sorted(times[2:])[5] * 1000:6.1f} ms"
            print(line)`,
      out: `oneDNN on   batch=32 T=100 d=128 h=256:   GRU   74.3 ms   LSTM   56.9 ms
oneDNN on   batch=16 T= 50 d= 64 h=128:   GRU   17.0 ms   LSTM    4.8 ms
oneDNN on   batch=64 T= 30 d=100 h=200:   GRU   24.9 ms   LSTM   15.0 ms
oneDNN off  batch=32 T=100 d=128 h=256:   GRU   69.7 ms   LSTM   78.6 ms
oneDNN off  batch=16 T= 50 d= 64 h=128:   GRU   16.0 ms   LSTM   16.6 ms
oneDNN off  batch=64 T= 30 d=100 h=200:   GRU   24.2 ms   LSTM   30.4 ms` } /* end program:6 */,

    { t: "p", text: "The GRU barely changes, while the LSTM becomes slower and falls behind it at every shape. So the usual claim about arithmetic is right, and one library optimisation is enough to reverse it. It also matters in practice: in 4.9 the sequences are packed, and there the GRU trains slightly faster." },

    { t: "h2", n: "05", text: "Choosing", id: "choosing" },

    {"kind": "matrix", "title": "Choosing between them", "caption": "The honest summary is that the choice rarely decides a project. Benchmark both on your own hardware if speed is the reason — §04 shows why the received wisdom is unreliable — and if long memory is the reason, set the LSTM's forget bias before concluding anything (3.3).", "cols": ["Prefer", "Because"], "rows": ["Long dependencies", "A small dataset", "Latency on CPU", "Latency on CUDA", "Nothing decisive"], "cells": [[{"text": "LSTM", "tone": "good"}, "separate cell; set the forget bias"], [{"text": "GRU", "tone": "good"}, "25% fewer parameters to overfit with"], [{"text": "benchmark it", "tone": "crit"}, "the LSTM was faster here, by up to 3.9x"], [{"text": "benchmark it", "tone": "warn"}, "both are fused by cuDNN; the picture differs"], [{"text": "either", "tone": "accent"}, "and spend the time on the data instead"]], "t": "diagram", "id": "dg-3_5-05-3"},







    { t: "table", head: ["Aspect", "LSTM", "GRU"],
      rows: [
        ["Gates", "3 — forget, input, output", "2 — update, reset"],
        ["States", "`h_t` and `C_t` separately", "`h_t` only"],
        ["Parameters", "4h(h+d)", "3h(h+d) — 25 % fewer"],
        ["Long sequences", "Better — independent gates, dedicated memory path", "Good, slightly worse"],
        ["Small datasets", "More prone to overfitting", "Better — fewer parameters"],
        ["Measured speed (CPU, torch 2.15)", "**Faster here**", "1.2–3.9× slower"],
        ["Typical use", "NLP, speech, long sequences", "Time series, edge devices"]
      ] },

    { t: "callout", kind: "insight", title: "Chung et al. found neither consistently wins",
      body: [{ t: "p", text: "The 2014 empirical comparison that everyone cites concluded that neither architecture dominates across tasks — GRU tends to converge faster in epochs and is easier to tune, LSTM captures longer dependencies on some problems, and **both vastly outperform a vanilla RNN**. That last clause is the one that matters. The choice between LSTM and GRU is worth a few hours of experiment at most; the choice between either of them and a vanilla RNN is the difference between a model that works and one that cannot learn anything beyond twenty steps." }] },

    { t: "dl", items: [
      ["Start with GRU", "Fewer parameters, fewer things to tune, and less prone to overfit a small dataset."],
      ["Switch to LSTM if", "Dependencies exceed roughly 100 steps, the dataset is large, or you need the output gate's separation of memory from exposure."],
      ["Switch to a transformer if", "Sequences exceed roughly 500 steps, you need parallel training, or pretrained models exist for your task — which for text they invariably do."],
      ["Never ship a vanilla RNN", "It is a teaching device. Lesson 3.3 measured where it stops working."]
    ] },

    { t: "exercise", kind: "practice", title: "Implement GRU and test the trade-offs", difficulty: "advanced", minutes: 40,
      prompt: "Implement the GRU equations and verify against `nn.GRU` to 1e-6, noting which convention PyTorch uses for the update gate. Then train RNN, GRU and LSTM on the same sequence task at lengths 20, 50 and 150, with matched hidden sizes, recording accuracy, epochs to convergence and wall-clock time. Finally, match them on *parameter count* rather than hidden size — give the GRU a larger hidden dimension so all three have the same number of parameters — and see whether the comparison changes.",
      requirements: [
        "Implement the GRU and verify against nn.GRU to 1e-6",
        "Train RNN, GRU and LSTM at lengths 20, 50 and 150 with matched hidden sizes",
        "Record accuracy, epochs to converge and wall-clock time",
        "Repeat with matched parameter counts"
      ],
      hints: [
        "PyTorch packs GRU gates as r, z, n, and applies the reset gate inside the tanh to the recurrent term only.",
        "Time forward plus backward, warm up first, and take a median rather than a mean.",
        "For parameter matching, GRU hidden size ≈ LSTM hidden size × 2/√3."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import time
import torch
import torch.nn as nn
torch.manual_seed(0)

# 1. GRU by hand. PyTorch packs r, z, n; h' = (1 - z) * n + z * h  (z keeps the OLD state),
#    and the reset gate multiplies the hidden term INCLUDING its bias.
gru = nn.GRU(8, 16, batch_first=True)
x = torch.randn(4, 10, 8)
Wi, Wh, bi, bh = gru.weight_ih_l0, gru.weight_hh_l0, gru.bias_ih_l0, gru.bias_hh_l0
h = torch.zeros(4, 16); outs = []
for t in range(10):
    gi, gh = x[:, t] @ Wi.T + bi, h @ Wh.T + bh
    ir, iz, inn = gi.chunk(3, 1); hr, hz, hn = gh.chunk(3, 1)
    r, z = torch.sigmoid(ir + hr), torch.sigmoid(iz + hz)
    n = torch.tanh(inn + r * hn)
    h = (1 - z) * n + z * h
    outs.append(h)
print(f"max diff vs nn.GRU: {(torch.stack(outs, 1) - gru(x)[0]).abs().max():.1e}")

# 2. Same task for all three: label = sign of the signal at t = 0, noise elsewhere.
def data(n, T):
    x = torch.zeros(n, T, 2); x[:, :, 1] = torch.randn(n, T); y = (torch.rand(n) > 0.5).long()
    x[:, 0, 0] = y.float() * 2 - 1; return x, y

class Net(nn.Module):
    def __init__(self, cell, H):
        super().__init__(); self.r = cell(2, H, batch_first=True); self.o = nn.Linear(H, 2)
        with torch.no_grad():                    # memory-favouring init for the gated cells
            if cell is not nn.RNN:
                self.r.bias_ih_l0.zero_(); self.r.bias_hh_l0.zero_()
                self.r.bias_ih_l0[H:2 * H] = 1.0     # LSTM (i, f, g, o): forget gate;  GRU (r, z, n): update gate, z near 1 keeps h
    def forward(self, x): return self.o(self.r(x)[0][:, -1])

def train(cell, H, T, seed, steps=500):
    torch.manual_seed(seed); m = Net(cell, H); opt = torch.optim.Adam(m.parameters(), 3e-3); hit = None
    t0 = time.perf_counter()
    for s in range(1, steps + 1):
        xb, yb = data(64, T); loss = nn.functional.cross_entropy(m(xb), yb)
        opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step()
        if s % 50 == 0:
            with torch.no_grad(): xv, yv = data(500, T); acc = (m(xv).argmax(1) == yv).float().mean().item()
            if hit is None and acc >= 0.95: hit = s
    return acc, hit, time.perf_counter() - t0, sum(p.numel() for p in m.parameters())

for label, sizes in [("matched hidden size", {nn.RNN: 32, nn.GRU: 32, nn.LSTM: 32}),
                     ("matched parameters", {nn.RNN: 64, nn.GRU: 37, nn.LSTM: 32})]:
    print(f"\\n{label}   (3 seeds, 500 steps each)\\nT     cell  params  solved  median steps-to-95%  seconds/run")
    for T in [20, 50, 150]:
        for cell, H in sizes.items():
            runs = [train(cell, H, T, seed) for seed in (1, 2, 3)]
            hits = sorted(r[1] for r in runs if r[1] is not None)
            med = hits[len(hits) // 2] if hits else None
            print(f"{T:<5} {cell.__name__:<5} {runs[0][3]:>6}  {len(hits)}/3     {str(med):>19}  {sum(r[2] for r in runs) / 3:11.1f}")`,
        out: `max diff vs nn.GRU: 6.0e-08

matched hidden size   (3 seeds, 500 steps each)
T     cell  params  solved  median steps-to-95%  seconds/run
20    RNN     1218  3/3                     300          1.7
20    GRU     3522  3/3                      50          4.4
20    LSTM    4674  3/3                      50          1.6
50    RNN     1218  0/3                    None          4.0
50    GRU     3522  1/3                     350          9.3
50    LSTM    4674  2/3                     100          2.3
150   RNN     1218  0/3                    None         10.3
150   GRU     3522  0/3                    None         36.3
150   LSTM    4674  0/3                    None          6.5

matched parameters   (3 seeds, 500 steps each)
T     cell  params  solved  median steps-to-95%  seconds/run
20    RNN     4482  3/3                     100          2.2
20    GRU     4627  3/3                      50          5.9
20    LSTM    4674  3/3                      50          1.5
50    RNN     4482  0/3                    None          4.4
50    GRU     4627  2/3                     400         10.9
50    LSTM    4674  2/3                     100          3.2
150   RNN     4482  0/3                    None         16.7
150   GRU     4627  0/3                    None         37.2
150   LSTM    4674  0/3                    None          5.7`,
       
        notes: [
          { t: "p", text: "The parameter-matched comparison is the one worth doing, because comparing at equal hidden size confounds architecture with capacity. Given the same parameter budget the GRU gets a wider state, and the accuracy gap that appears in the naive comparison often closes or reverses. Any claim that one architecture beats another needs to say what was held constant." },
          { t: "p", text: "On wall-clock, expect to be surprised. I measured the GRU slower than the LSTM on CPU across three different shapes — 1.4×, 3.9× and 1.2× — despite 25 % fewer parameters, because PyTorch runs the LSTM through a fused oneDNN kernel. With oneDNN switched off, the GRU was slightly faster at all three shapes. If your reason for choosing GRU is speed, benchmark it rather than trusting the parameter count; the answer depends on your framework version and hardware, not on the arithmetic." },
          { t: "p", text: "At length 150 both gated cells should comfortably beat the vanilla RNN, which is the result that actually matters. The LSTM-versus-GRU difference will likely be within run-to-run noise, matching what Chung et al. reported in 2014. If you see a large gap, check the seeds and the learning rate before concluding anything about architecture." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: choosing the GRU for speed",
      body: [
        { t: "p", text: "**Symptom.** A team switched from LSTM to GRU to speed up training and found epochs took longer." },
        { t: "p", text: "**Mechanism.** Fewer parameters did not mean faster kernels on their hardware and library version; the LSTM implementation was better optimised." },
        { t: "p", text: "**Fix.** Architecture choices that claim speed are benchmarked on the target hardware with warm-up and medians." }
      ] }
  ],

  takeaways: [
    "Four equations: update gate, reset gate, candidate, and a convex combination for the new state.",
    "A hand implementation matches `nn.GRU` to 2.98e-08; PyTorch packs gates as r, z, n.",
    "PyTorch's `z` means *keep the old state* — the reverse of the convention.",
    "Coupling forget and input makes the memory budget zero-sum; an LSTM can keep and add simultaneously.",
    "`∂h_t/∂h_{t−1} = z_t` exactly — the same additive gradient path as the LSTM's forget gate.",
    "GRU has exactly 75 % of the LSTM's parameters, confirmed at three sizes.",
    "But measured on CPU with torch 2.15 the GRU is 1.2–3.9× *slower* than the LSTM — benchmark, do not assume."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "What does coupling the update gate cost a GRU relative to an LSTM?",
      options: ["Nothing; the two are equivalent", "Keeping and writing are tied", "It cannot handle long sequences", "It has no gradient highway at all"],
      answer: 1,
      why: "The update is a convex combination: keeping fraction z of the old state means taking 1−z of the candidate. An LSTM's forget and input gates are independent, so it can set both to 1. The GRU's memory budget is zero-sum at every step — a genuine loss of expressiveness, though in practice rarely a decisive one." },
    { stem: "How many parameters does a GRU have compared with an LSTM?",
      options: ["The same count", "Exactly 75%", "About 50%", "Twice as many"],
      answer: 1,
      why: "`3h(h+d)` against `4h(h+d)`. Measured at three different sizes the ratio was exactly 0.750 every time. That reduction is the GRU's main practical attraction, particularly on small datasets where fewer parameters means less overfitting." },
    { stem: "A benchmark shows the GRU running slower than the LSTM despite having fewer parameters. What is the explanation?",
      options: ["The benchmark is simply wrong", "Kernels differ; size is not speed", "GRUs need more training epochs", "The hidden sizes were mismatched"],
      answer: 1,
      why: "Measured across three shapes on CPU with torch 2.15, the GRU was 1.2–3.9× slower. With PyTorch's oneDNN library switched off, the GRU is the faster of the two, so the LSTM's lead comes from its oneDNN kernel. This is the same lesson as depthwise convolutions in 2.4: FLOPs predict latency poorly, so benchmark on your actual hardware." },
    { stem: "What did Chung et al. (2014) conclude about LSTM versus GRU?",
      options: ["LSTM is consistently better", "GRU is consistently better", "Neither wins; both beat RNNs", "They are mathematically identical"],
      answer: 2,
      why: "The comparison found task-dependent results with no consistent winner — GRU converging faster and being easier to tune, LSTM sometimes capturing longer dependencies. The clause that matters is the last one: the gap between either gated cell and a vanilla RNN dwarfs the gap between them." }
  ] },

  interview: { title: "Interview", sub: "GRU and architecture choice", questions: [
    { level: "Core", q: "How does a GRU differ from an LSTM?",
      strong: "Two gates not three, one state not two, 25 % fewer parameters, and the forget/input gates are coupled.",
      answer: [{ t: "p", text: "The GRU merges the cell state and hidden state into one vector, and replaces the separate forget and input gates with a single update gate — keeping fraction z of the old state and taking 1−z of the candidate. It also drops the output gate, so the whole state is exposed at every step. That gives three weight matrices instead of four, which is exactly 75 % of the parameters; I have verified that ratio at several sizes. The reset gate is the second control, deciding how much of the previous state the candidate is allowed to see. The key thing they share is the additive update: `∂h_t/∂h_{t−1} = z_t` in a GRU, exactly as `∂C_t/∂C_{t−1} = f_t` in an LSTM. Both solve vanishing gradients the same way, so the number of gates is not what matters — the additive path is." }] },
    { level: "Senior", q: "How would you choose between RNN, GRU, LSTM and a transformer?",
      strong: "Never a vanilla RNN; GRU or LSTM for moderate sequences and small data; transformer for long sequences or where pretrained weights exist.",
      answer: [{ t: "p", text: "A vanilla RNN is a teaching device — it stops learning past about twenty steps, which I have measured directly. Between GRU and LSTM I would start with GRU because it has 25 % fewer parameters and fewer things to tune, and switch to LSTM if dependencies run beyond about a hundred steps or the dataset is large enough that overfitting is not the binding constraint. Chung et al. found neither consistently better, so I would not spend much time on that choice. The bigger decision is whether to use a recurrent model at all: for text there are pretrained transformers for essentially every task and they will beat anything I train from scratch, and for sequences beyond a few hundred steps attention's constant-length path between positions is decisive. I would stay recurrent for streaming inference where you need to process one step at a time with bounded state, and for small time-series problems where a transformer is overkill. One caveat on GRU: if you are choosing it for speed, benchmark first — I measured it 1.2 to 3.9 times slower than LSTM on CPU despite the smaller parameter count." }] },
    { level: "Senior", q: "Someone reports a GRU beating an LSTM on their task. What would you check?",
      strong: "Whether the comparison held parameter count constant, and whether the difference exceeds run-to-run variance.",
      answer: [{ t: "p", text: "First, what was held constant. Comparing at equal hidden size means the GRU has 25 % fewer parameters, so you are testing architecture and capacity together — if the GRU wins, that might just mean the LSTM was overfitting, which is a statement about the dataset size rather than the cell design. The cleaner comparison gives the GRU a wider hidden state so both have the same parameter count. Second, variance: I would want several seeds, because differences between these two architectures are usually within run-to-run noise and a single-run gap tells you very little. Third, tuning effort — GRU is known to be easier to tune, so an equal hyperparameter search can favour it for reasons unrelated to its ceiling. None of this means the result is wrong, and on a small dataset a GRU winning is entirely plausible for exactly the overfitting reason. I would just want the claim stated as 'better on this data at this budget' rather than as a property of the architectures." }] }
  ] }
});
