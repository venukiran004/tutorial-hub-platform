"""Plotted step-throughs for the hand-written Deep Learning lessons.

The same method as ../ml/add_traces.py: every number in every frame is computed
by running PyTorch or NumPy on the pinned Python, and notes are formatted from
those numbers. Each plot sits before a fixed anchor, between marker comments, so
re-running replaces it. Run:
    DL_PY=... LESSONKIT_TMP=... python -X utf8 .build/dl/add_traces.py [key ...]
"""
import json
import math
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mk import GRID, PLOT, ROOT, S, _js, curve

LESSONS = ROOT / "courses" / "dl" / "lessons"


def sup(v: float, digits: int) -> str:
    return f"{v:.{digits}f}".translate(str.maketrans('0123456789-.', '⁰¹²³⁴⁵⁶⁷⁸⁹⁻·'))


def sim(code: str):
    r = subprocess.run([os.environ["DL_PY"], "-X", "utf8", "-I", "-c", "import json, math, numpy as np, torch, torch.nn as nn, torch.nn.functional as F\n" + code],
                       capture_output=True, text=True, encoding="utf8")
    if r.returncode:
        raise SystemExit(r.stderr[-2000:])
    return json.loads(r.stdout)


# ---------------------------------------------------------------- 1.2 activations and their derivatives
def act_trace():
    sg = lambda z: 1 / (1 + math.exp(-z))
    phi = lambda z: 0.5 * (1 + math.erf(z / math.sqrt(2)))
    pdf = lambda z: math.exp(-z * z / 2) / math.sqrt(2 * math.pi)
    rows = [("sigmoid", sg, lambda z: sg(z) * (1 - sg(z)), "**Sigmoid squeezes everything into 0 to 1.** Look at its derivative: at most 0.25, and {d3:.3f} at z = 3. Every sigmoid layer shrinks the gradient that passes back through it."),
            ("tanh", math.tanh, lambda z: 1 - math.tanh(z) ** 2, "**Tanh is centred on zero, and its derivative reaches 1.** That helps, but only near zero. At z = 3 the derivative is {d3:.3f}, so large inputs still stop learning."),
            ("ReLU", lambda z: max(z, 0), lambda z: float(z > 0), "**ReLU passes positive values through unchanged.** The derivative is exactly 1 for z > 0, so the gradient does not shrink. For z < 0 it is exactly 0: a unit that is always negative never recovers."),
            ("GELU", lambda z: z * phi(z), lambda z: phi(z) + z * pdf(z), "**GELU is a smooth ReLU.** The derivative is small but not zero for moderate negative inputs, and it has no corner. Transformers commonly use it.")]
    fr = [{"label": n, "series": [S(curve(f, -4, 4), "accent", label=n, width=2.4), S(curve(d, -4, 4, 400), "crit", label="derivative", dash=True)],
           "vars": f"derivative at z = -3, 0.5, 3:  {d(-3):.3f}   {d(0.5):.3f}   {d(3):.3f}", "note": note.format(d3=d(3))} for n, f, d, note in rows]
    return PLOT("The function and the gradient it lets through", "Solid: the activation. Dashed: its derivative, the number that multiplies the gradient on the way back.", fr,
                xlim=[-4, 4], ylim=[-1.3, 4.6], xlabel="z", ylabel="output", hint="Four activations")


# ---------------------------------------------------------------- 1.5 optimiser paths
OPT = """
def path(make):
    p = torch.tensor([-4.0, 2.0], requires_grad=True); opt = make([p]); out = [p.tolist()]
    for _ in range(60):
        opt.zero_grad(); (0.5 * (p[0] ** 2 + 25 * p[1] ** 2)).backward(); opt.step(); out.append([round(v, 4) for v in p.tolist()])
    return out
o = torch.optim
print(json.dumps({"SGD": path(lambda p: o.SGD(p, lr=0.07)), "momentum": path(lambda p: o.SGD(p, lr=0.03, momentum=0.8)),
                  "RMSprop": path(lambda p: o.RMSprop(p, lr=0.2)), "Adam": path(lambda p: o.Adam(p, lr=0.3))}))
"""


def opt_trace():
    d = sim(OPT)
    rings = [S([[r * math.cos(t / 40 * 2 * math.pi), r / 5 * math.sin(t / 40 * 2 * math.pi)] for t in range(41)], "muted", width=1) for r in (0.8, 1.8, 3, 4.4)]
    loss = lambda p: 0.5 * (p[0] ** 2 + 25 * p[1] ** 2)
    notes = {"SGD": ("learning rate 0.07", "**Plain SGD zig-zags.** The valley is 25 times steeper up and down than along it. A rate small enough for the steep direction is too small for the flat one, so it bounces across while creeping towards the centre."),
             "momentum": ("learning rate 0.03, momentum 0.8", "**Momentum adds up the steps that agree.** Up-and-down moves partly cancel and the movement along the valley builds speed, with some overshoot."),
             "RMSprop": ("learning rate 0.2", "**RMSprop divides each coordinate by its recent gradient size.** Both directions now move at a similar pace, so the path heads for the centre more directly. Its first steps are long, because the running average starts at zero."),
             "Adam": ("learning rate 0.3", "**Adam combines both ideas,** momentum and scaling per coordinate, with a correction for the first steps. Here the momentum carries it past the centre before it comes back. Each path depends on its learning rate, so this picture shows behaviour. It does not rank the optimisers.")}
    fr = []
    for k, (setting, note) in notes.items():
        p = d[k]
        fr.append({"label": k, "series": rings + [S(p, "accent", width=2)],
                   "points": [{"x": a, "y": b, "tone": "accent", "r": 2.4} for a, b in p[:25]] + [{"x": p[-1][0], "y": p[-1][1], "tone": "good", "r": 5}],
                   "vars": f"{setting}: loss {loss(p[0]):.0f} -> {loss(p[10]):.3f} after 10 steps, {loss(p[30]):.4f} after 30", "note": note})
    return PLOT("Four optimisers in the same narrow valley", "Loss ½(x² + 25y²), started from (−4, 2), run for 60 steps with torch.optim. Rings join points of equal loss; the green dot is the last step.", fr,
                xlim=[-4.8, 4.8], ylim=[-2.4, 2.4], xlabel="x (flat direction)", ylabel="y (steep direction)", hint="Four optimisers")


# ---------------------------------------------------------------- 1.8 gradient size through depth
GRADS = """
def run(act, init, norm=False):
    torch.manual_seed(0); layers = []
    for _ in range(20):
        l = nn.Linear(100, 100); nn.init.zeros_(l.bias)
        nn.init.normal_(l.weight, 0, init); layers += [l] + ([nn.BatchNorm1d(100)] if norm else []) + [act()]
    m = nn.Sequential(*layers, nn.Linear(100, 10)); x, y = torch.randn(256, 100), torch.randint(0, 10, (256,))
    F.cross_entropy(m(x), y).backward()
    return [max(round(math.log10(l.weight.grad.norm().item() + 1e-30), 3), -30) for l in m[:-1] if isinstance(l, nn.Linear)]
g = 1 / math.sqrt(100)
print(json.dumps({"sig": run(nn.Sigmoid, g), "big": run(nn.ReLU, 3 * g), "he": run(nn.ReLU, math.sqrt(2) * g), "bn": run(nn.ReLU, 3 * g, True)}))
"""


def depth_trace():
    d = sim(GRADS)
    cl = lambda v: [[i + 1, max(min(a, 9.5), -15.5)] for i, a in enumerate(v)]
    say = lambda v: f"layer 1: 1e{v[0]:.1f}    layer 20: 1e{v[-1]:.1f}    ratio 1e{v[0] - v[-1]:.1f}"
    mk = lambda k, lab, tone, note: {"label": lab, "series": [S(cl(d[k]), tone, width=2.4, label=lab)], "points": [{"x": x, "y": y, "tone": tone, "r": 3} for x, y in cl(d[k])], "vars": say(d[k]), "note": note}
    fr = [mk("sig", "sigmoid", "crit", f"**Vanishing.** Each sigmoid layer multiplies the gradient by a small number. Read the curve from right to left, the way backpropagation goes: the first layer receives 10{sup(d['sig'][0] - d['sig'][-1], 0)} times what the last one does. It hardly learns."),
          mk("big", "ReLU, weights too large", "warn", "**Exploding.** ReLU does not shrink the gradient, but weights about twice the right size make every layer enlarge it. All the layers get enormous gradients, because the forward values have grown too, and the first update destroys the weights."),
          mk("he", "ReLU, He initialisation", "good", f"**Balanced.** With weights of standard deviation √(2/n) the signal keeps its size in both directions. From layer 1 to layer 20 the gradient differs only by a factor of {10 ** abs(d['he'][0] - d['he'][-1]):.1f}."),
          mk("bn", "too-large weights + batch norm", "good", f"**Batch norm repairs the bad start.** These are the same oversized weights as in step 2. Normalising after every layer brings the first layer's gradient from 10{sup(d['big'][0], 1)} down to 10{sup(d['bn'][0], 1)}, so training can begin.")]
    return PLOT("Gradient size, layer by layer, in a 20-layer network", "The norm of each layer's weight gradient for one random batch, before any training. The vertical axis is a power of ten.", fr,
                xlim=[0.5, 20.5], ylim=[-16, 14], xlabel="layer (1 is next to the input)", ylabel="log₁₀ gradient norm", hint="Four networks")


# ---------------------------------------------------------------- 2.1 a filter sliding
def conv_trace():
    x = [[0, 0, 0, 9, 9, 9]] * 4
    k = [[-1, 0, 1]] * 3
    out = [[""] * 4 for _ in range(2)]
    fr = []
    for i in range(2):
        for j in range(4):
            terms = [x[i + a][j + b] * k[a][b] for a in range(3) for b in range(3)]
            out[i][j] = sum(terms)
            patch = [[i + a, j + b] for a in range(3) for b in range(3)]
            show = [row[:] + ["", *o] for row, o in zip(x, [["", "", "", ""], out[0][:], out[1][:], ["", "", "", ""]])]
            if i == 0:
                note = {0: "**Multiply nine pairs and add.** The patch is all zeros, so the output is 0.",
                        1: "**One step to the right.** The right column of the patch now lies on the bright side: 3 × 9 × 1 = 27. The filter has found the edge.",
                        2: "**Still on the edge.** Left column dark, right column bright: 27 again.",
                        3: "**Past the edge.** Bright on both sides: 27 − 27 = 0. This filter reacts to a change and ignores flat areas, dark or bright."}[j]
            elif j == 0:
                note = "**Next row, the same nine weights.** Sharing them is why a convolution has so few parameters."
            elif j == 3:
                note = "**Done.** A 4 × 6 input and a 3 × 3 filter give a 2 × 4 output. The two 27s in each row mark where the vertical edge is."
            else:
                continue
            fr.append({"label": f"row {i}, column {j}", "cells": show, "from": patch, "cur": [i + 1, 7 + j], "vars": f"left column × -1 = {-sum(x[i + a][j] for a in range(3))}, right column × +1 = {sum(x[i + a][j + 2] for a in range(3))}, sum = {out[i][j]}", "note": note})
            if i == 1 and j == 0:
                out[1][1], out[1][2] = 27, 27
    return GRID("A filter that finds vertical edges", "Left: a 4 × 6 image, dark then bright. Filter: three rows of −1, 0, +1. Right: the output as it fills in. The blue cells are the patch under the filter.", fr,
                colLabels=["0", "1", "2", "3", "4", "5", "", "out 0", "1", "2", "3"], hint=f"{len(fr)} steps")


# ---------------------------------------------------------------- 3.2 gradient through time
BPTT = """
def run(make, T=50):
    torch.manual_seed(0); r = make(); x = torch.randn(1, T, 16, requires_grad=True)
    r(x)[0][0, -1].sum().backward(); g = x.grad[0].norm(dim=1)
    return [round(math.log10(max(v, 1e-30)), 3) for v in g.tolist()]
def scaled(s):
    r = nn.RNN(16, 64, batch_first=True, nonlinearity="relu")
    with torch.no_grad(): nn.init.orthogonal_(r.weight_hh_l0); r.weight_hh_l0.mul_(s); r.bias_hh_l0.zero_(); r.bias_ih_l0.zero_()
    return r
print(json.dumps({"tanh": run(lambda: nn.RNN(16, 64, batch_first=True)), "big": run(lambda: scaled(2.0)), "lstm": run(lambda: nn.LSTM(16, 64, batch_first=True))}))
"""


def bptt_trace():
    d = sim(BPTT)
    cl = lambda v: [[i + 1, max(min(a, 14.5), -24.5)] for i, a in enumerate(v)]
    v, b, l = d["tanh"], d["big"], d["lstm"]
    one = lambda x: f"step 1: 1e{x[0]:.1f}    step 25: 1e{x[24]:.1f}    step 50: 1e{x[-1]:.1f}"
    fr = [{"label": "tanh RNN", "series": [S(cl(v), "crit", width=2.4, label="tanh RNN")], "vars": one(v),
           "note": f"**Read from right to left.** The last step gets a healthy gradient. Every step further back loses a constant factor, which is a straight line on this scale. The first input receives 10{sup(v[0] - v[-1], 0)} times as much: for training purposes it does not exist."},
          {"label": "ReLU RNN, large weights", "series": [S(cl(b), "warn", width=2.4, label="large recurrent weights")], "vars": one(b),
           "note": "**The same line, sloping the other way.** If each step enlarges the gradient, it explodes into the past. Clipping (section 04) controls this case. Nothing rescues the vanishing one, because the information is gone."},
          {"label": "LSTM, for comparison", "series": [S(cl(v), "crit", width=1.6, label="tanh RNN"), S(cl(l), "good", width=2.4, label="LSTM")], "vars": one(l),
           "note": ("**An LSTM fresh from PyTorch decays more slowly, but it still decays.** " if l[0] > v[0] + 1 else "**A fresh LSTM is no better than the RNN here.** ") + "Its forget gates start near 0.5, so half the memory goes at each step. The gain comes from *learning* to hold the gates open, or from starting them open with a forget-gate bias of 1 (Lesson 3.3)."}]
    return PLOT("The gradient that reaches each time step", "A 50-step random sequence, 64 hidden units, untrained. The loss is at step 50. The vertical axis is a power of ten.", fr,
                xlim=[1, 50], ylim=[-25, 20], xlabel="time step of the input", ylabel="log₁₀ gradient norm", hint="Three networks")


# ---------------------------------------------------------------- 4.2 attention on three tokens
def attn_trace():
    tok = ["the", "cat", "sat"]
    Q, K, V = [[1, 0], [0, 2], [2, 1]], [[1, 0], [1, 2], [0, 1]], [[1, 0], [0, 2], [3, 1]]
    sc = [[sum(a * b for a, b in zip(q, k)) for k in K] for q in Q]
    sd = [[v / math.sqrt(2) for v in r] for r in sc]
    w = [[math.exp(v) / sum(math.exp(u) for u in r) for v in r] for r in sd]
    out = [[sum(w[i][j] * V[j][c] for j in range(3)) for c in range(2)] for i in range(3)]
    f = lambda m, n=2: [[round(v, n) for v in r] for r in m]
    i, j = 2, max(range(3), key=lambda t: w[2][t])
    fr = [{"label": "Q and K", "cells": [q + [""] + k for q, k in zip(Q, K)], "rowLabels": tok, "colLabels": ["q₁", "q₂", "", "k₁", "k₂"],
           "note": "**Each token has a query and a key,** two small vectors made from its embedding. The query says what the token is looking for, the key what it offers."},
          {"label": "scores QKᵀ", "cells": sc, "rowLabels": tok, "colLabels": tok, "cur": [2, 1], "vars": f"sat · cat = 2×1 + 1×2 = {sc[2][1]}",
           "note": "**The dot product of every query with every key.** Row: who is looking. Column: who is being looked at. The result is always a T × T table, here 3 × 3."},
          {"label": "divide by √d", "cells": f(sd), "rowLabels": tok, "colLabels": tok, "cur": [2, 1], "vars": f"{sc[2][1]} / √2 = {sd[2][1]:.2f}",
           "note": "**Divide by the square root of the key size,** here √2. With long keys the raw scores grow large and softmax would put almost all the weight in one place."},
          {"label": "softmax", "cells": f(w), "rowLabels": tok, "colLabels": tok, "cur": [i, j], "vars": f"row 'sat' sums to {sum(w[2]):.2f}",
           "note": f"**Softmax along each row turns scores into weights that sum to 1.** '{tok[i]}' gives {w[i][j]:.0%} of its attention to '{tok[j]}'."},
          {"label": "output = weights × V", "cells": [f([o])[0] + [""] + v for o, v in zip(out, V)], "rowLabels": tok, "colLabels": ["out₁", "out₂", "", "v₁", "v₂"], "cur": [2, 0],
           "vars": f"sat: {w[2][0]:.2f}×1 + {w[2][1]:.2f}×0 + {w[2][2]:.2f}×3 = {out[2][0]:.2f}",
           "note": "**Each output row is a weighted average of the value vectors.** The shape is the same as the input's: one vector per token, now mixed with its context."}]
    return GRID("Self-attention with numbers small enough to check", "Three tokens, vectors of length two. The numbers for Q, K and V are chosen by hand; the rest is computed.", fr, hint="Five steps")


TARGETS = [
    ("activation-shapes", "01_fundamentals/1.2.js", '    { t: "h2", n: "03", text: "Which one where"', act_trace),
    ("optimiser-paths", "01_fundamentals/1.5.js", '    { t: "h2", n: "02", text: "Each rule by hand, and checked"', opt_trace),
    ("depth-gradients", "01_fundamentals/1.8.js", None, depth_trace),
    ("edge-filter", "02_cnns/2.1.js", '    { t: "h2", n: "02", text: "The worked example, recomputed"', conv_trace),
    ("bptt-decay", "03_sequence/3.2.js", '    { t: "h2", n: "03", text: "Why the decay is one-sided"', bptt_trace),
    ("attention-grid", "04_guide/4.2.js", '    { t: "h2", n: "02", text: "Running it"', attn_trace),
]


def main():
    only = set(sys.argv[1:])
    for key, rel, anchor, make in TARGETS:
        if only and key not in only:
            continue
        path = LESSONS / rel
        src = path.read_text(encoding="utf8")
        src = re.sub(r"    /\* trace:" + re.escape(key) + r" .*?/\* end trace:" + re.escape(key) + r" \*/\n\n?", "", src, flags=re.S)
        if anchor is None:                       # straight after the "vanishing" heading
            head = re.search(r'    \{ t: "h2", n: "03".*\n\n?', src)
            anchor = src[head.end():head.end() + 120]
        if src.count(anchor) != 1:
            raise SystemExit(f"{rel}: anchor for {key} found {src.count(anchor)} times")
        block = make()
        for f in block["frames"]:
            print("  ", f["label"], "|", f.get("vars", ""))
            assert len(f.get("vars", "")) < 100
        text = (f"    /* trace:{key} — generated by .build/dl/add_traces.py; edit that script, not this block */\n"
                f"    {_js(block, 2)},\n    /* end trace:{key} */\n\n")
        path.write_text(src.replace(anchor, text + anchor), encoding="utf8", newline="\n")
        print(f"{rel}: {key}, {len(block['frames'])} frames, {len(text) // 1024} KB")


if __name__ == "__main__":
    main()
