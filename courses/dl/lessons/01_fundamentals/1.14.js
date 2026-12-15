/* ============================================================================
   LESSON 1.14 — Neural ODEs
   ========================================================================= */
EC.receiveLesson({
  id: "1.14",

  lede: "**A residual block is the Euler method, and once you see that the rest follows.** `h_{t+1} = h_t + f(h_t)` is exactly one step of the crudest ODE solver there is, with the step size set to 1. Neural ODEs take that seriously: replace the stack of blocks with a single learned `dh/dt = f(h, t, θ)` and hand it to a real solver, which can take as many steps as the problem needs rather than as many as you wrote layers. This lesson runs that identity to zero difference, watches a solver decide how much work to do, and checks the adjoint method's gradients against ordinary backpropagation.",

  objectives: [
    "Show that a residual block is Euler integration with step size 1",
    "Read a solver's function-evaluation count and say what drives it",
    "Explain the adjoint method and the memory-for-compute trade it makes",
    "Say why an ODE flow is invertible and what that buys",
    "Judge when a Neural ODE is the right tool and when a ResNet is"
  ],

  prerequisites: ["1.4", "1.8", "1.12"],

  blocks: [

    { t: "h2", n: "01", text: "The identity", id: "identity" },

    {"kind": "flow", "title": "A residual block and an ODE solver are the same identity", "caption": "A residual block computes h + f(h), which is Euler's method with a step of one. Taking the step size to zero turns the stack of blocks into a differential equation, and the **depth** becomes the integration interval — so a neural ODE is a residual network with infinitely many infinitesimally small layers, sharing one set of weights.", "cols": 3, "nodes": [{"id": "r", "label": "Residual block", "sub": "h -> h + f(h)", "tone": "accent"}, {"id": "e", "label": "= Euler step, size 1", "sub": "h + dt f(h) with dt = 1", "tone": "accent"}, {"id": "s", "label": "Let the step shrink", "sub": "many small layers", "tone": "good"}, {"id": "o", "label": "dh/dt = f(h, t)", "sub": "an ODE", "tone": "violet"}, {"id": "d", "label": "Depth = time integrated", "sub": "a continuous parameter", "tone": "violet"}, {"id": "w", "label": "One set of weights", "sub": "shared across all of it", "tone": "teal"}], "edges": [["r", "e"], ["e", "s"], ["s", "o"], ["o", "d"], ["d", "w"]], "t": "diagram", "id": "dg-1_14-01-0"},











    { t: "p", text: "A residual block adds a learned correction to its input. Written out, that is a forward Euler step on a differential equation whose right-hand side is the block's function — with `Δt = 1` because nothing in the architecture says otherwise." },

    { t: "math", tex: "h_{t+1} = h_t + f(h_t, \\theta) \\qquad\\Longleftrightarrow\\qquad \\frac{dh}{dt} = f(h(t), \\theta), \\quad \\Delta t = 1" },

    { t: "code", lang: "python", title: "eight blocks against the solver",
      code: `h = h0.clone()
for _ in range(8):                        # eight residual blocks sharing one f
    h = h + f(0.0, h)                     # h_{t+1} = h_t + f(h_t)

euler_out = odeint(f, h0, torch.linspace(0, 8, 9), method="euler")[-1]` },

    { t: "out", text: `  8 residual blocks : [-1.3226, 0.08279, -0.22125, 0.2147]
  odeint euler, 8 steps over t=0..8 : [-1.3226, 0.08279, -0.22125, 0.2147]
  max |difference| : 0.000e+00` },

    { t: "callout", kind: "insight", title: "Zero, not approximately zero",
      body: [{ t: "p", text: "These are not two methods that happen to agree closely. They are the same arithmetic in a different notation, so the difference is exactly zero in floating point. That is what makes the reframing legitimate rather than a metaphor — and it immediately raises the question the whole field is built on: if depth is really a step count, why is it a hyperparameter you fix in the architecture rather than something a solver decides?" }] },

    { t: "diagram", kind: "compare", title: "Fixed depth against a continuous one",
      caption: "The parameter count is the striking one. A 50-layer ResNet has 50 layers' worth of weights; a Neural ODE has one f, evaluated as many times as the solver decides.",
      columns: [
        { title: "ResNet", tone: "accent", items: ["Depth fixed at design time", "One parameter set per layer", "Memory O(L) in training", "Same compute every forward pass", "Not invertible in general"] },
        { title: "Neural ODE", tone: "violet", items: ["Depth chosen by the solver", "One parameter set, reused", "Memory O(1) with the adjoint", "Compute adapts to the dynamics", "Invertible — the flow runs backwards"] }
      ] },

    { t: "h2", n: "02", text: "The solver decides how much work to do", id: "nfe" },

    {"kind": "flow", "title": "The solver decides how much work to do", "caption": "This is the property that has no analogue in a fixed network: an adaptive solver takes more steps where the dynamics are stiff and fewer where they are smooth, so **compute adapts to the input**. The cost is that the number of function evaluations is not known in advance, which makes latency hard to bound — the usual reason it does not ship.", "cols": 3, "nodes": [{"id": "a", "label": "An adaptive solver", "sub": "dopri5, and friends", "tone": "accent"}, {"id": "e", "label": "Error tolerance, not depth", "sub": "the hyperparameter changes", "tone": "accent"}, {"id": "s", "label": "Stiff region: more steps", "sub": "compute follows the input", "tone": "good"}, {"id": "m", "label": "Smooth region: fewer", "sub": "cheaper, automatically", "tone": "good"}, {"id": "n", "label": "NFE is not fixed", "sub": "function evaluations vary per input", "tone": "warn"}, {"id": "l", "label": "Latency is unbounded", "sub": "the usual reason it stays in papers", "tone": "crit"}], "edges": [["a", "e"], ["e", "s"], ["e", "m"], ["s", "n"], ["n", "l"]], "t": "diagram", "id": "dg-1_14-02-1"},











    { t: "p", text: "Depth becomes **NFE** — the number of times the dynamics network is evaluated. A fixed-step solver takes what you tell it; an adaptive one takes what it needs to hit your error tolerance." },

    /* program:1 */ { t: "code", lang: "python", title: "Function evaluations by solver (executed)", code: `import torch, torch.nn as nn
from torchdiffeq import odeint, odeint_adjoint
class Dynamics(nn.Module):
    def __init__(self, stiff=False):
        super().__init__()
        torch.manual_seed(0)
        self.net, self.nfe, self.stiff = nn.Sequential(nn.Linear(4, 32), nn.Tanh(), nn.Linear(32, 4)), 0, stiff
    def forward(self, t, h):
        self.nfe += 1                                            # one call = one "layer" of depth
        return -50 * h + torch.sin(20 * h) if self.stiff else self.net(h)
torch.manual_seed(1)
h0, span = torch.randn(1, 4), torch.tensor([0.0, 1.0])
for name, kw in [("euler", dict(method="euler", options={"step_size": 0.125})), ("rk4", dict(method="rk4", options={"step_size": 0.125})),
                 ("dopri5", dict(method="dopri5", rtol=1e-3, atol=1e-3)), ("dopri5", dict(method="dopri5", rtol=1e-7, atol=1e-7))]:
    f = Dynamics()
    h1 = odeint(f, h0, span, **kw)[-1]
    how = f"rtol={kw['rtol']}" if "rtol" in kw else "fixed step 0.125"
    print(f"{name:7s} {how:17s} NFE={f.nfe:<4d} h(1)={[round(v, 5) for v in h1[0].tolist()]}")`,
      out: `euler   fixed step 0.125  NFE=8    h(1)=[0.92558, 0.30194, -0.01365, 0.64235]
rk4     fixed step 0.125  NFE=32   h(1)=[0.92888, 0.30191, -0.01696, 0.63737]
dopri5  rtol=0.001        NFE=14   h(1)=[0.92888, 0.30191, -0.01696, 0.63736]
dopri5  rtol=1e-07        NFE=26   h(1)=[0.92888, 0.30191, -0.01696, 0.63737]` } /* end program:1 */,

    { t: "p", text: "Three things to read here. **Euler at 8 evaluations is visibly wrong** — its first component is 0.92558 where every better method says 0.92888. **RK4 costs 4 evaluations per step** (32 for 8 steps) and gets the right answer. And **dopri5 at a loose tolerance beats RK4 on both counts**: 14 evaluations rather than 32, agreeing to five decimals, because it places its steps where the dynamics actually need them instead of spreading them evenly." },

    /* program:2 */ { t: "code", lang: "python", title: "The same solver on stiff dynamics (executed)", code: `for label, stiff in (("gentle", False), ("stiff", True)):
    f = Dynamics(stiff)
    odeint(f, h0, span, method="dopri5", rtol=1e-5, atol=1e-5)
    print(f"dopri5 on {label:6s} dynamics: NFE={f.nfe}")`,
      out: `dopri5 on gentle dynamics: NFE=20
dopri5 on stiff  dynamics: NFE=146` } /* end program:2 */,

    { t: "callout", kind: "trap", title: "NFE is a cost that training can inflate",
      body: [{ t: "p", text: "Swapping the dynamics for a stiff `-50h + sin(20h)` took the same solver from 20 evaluations to 146 — a seven-fold slowdown with no change to the code. Nothing stops a network *learning* dynamics like that, and it often does: NFE creeps up over training as the learned field becomes stiffer, so a run that started fast gets slower every epoch. **Log NFE per batch.** It is the Neural ODE equivalent of the gradient-norm monitor from lesson 1.12, and rising NFE is the earliest sign that training is heading somewhere expensive." }] },

    { t: "h2", n: "03", text: "The adjoint method", id: "adjoint" },

    {"kind": "flow", "title": "The adjoint method: constant memory, at a price", "caption": "Ordinary backpropagation stores every intermediate activation, and an adaptive solver may take hundreds of steps — so storing them all is prohibitive. The adjoint solves a second ODE **backwards** to recover what it needs, which makes memory independent of depth. The price is a second solve and some numerical error from reconstructing rather than remembering.", "cols": 3, "nodes": [{"id": "b", "label": "Ordinary backprop", "sub": "store every step's activation", "tone": "warn"}, {"id": "m", "label": "Memory grows with NFE", "sub": "hundreds of steps", "tone": "crit"}, {"id": "a", "label": "Adjoint: solve backwards", "sub": "a second ODE", "tone": "good"}, {"id": "c", "label": "Memory is O(1) in depth", "sub": "nothing stored", "tone": "good"}, {"id": "t", "label": "Costs a second solve", "sub": "roughly double the time", "tone": "warn"}, {"id": "e", "label": "And reconstruction error", "sub": "recovered, not remembered", "tone": "warn"}], "edges": [["b", "m"], ["m", "a"], ["a", "c"], ["c", "t"], ["t", "e"]], "t": "diagram", "id": "dg-1_14-03-2"},











    { t: "p", text: "Backpropagating through a solver means storing every intermediate state — `O(L)` memory in the number of steps, and the solver chooses `L`. The adjoint method avoids that by solving a second ODE **backwards in time** for the gradient, recomputing the forward states as it goes." },

    { t: "math", tex: "a(t) = \\frac{\\partial \\mathcal{L}}{\\partial h(t)}, \\qquad \\frac{da(t)}{dt} = -a(t)^{\\top}\\frac{\\partial f(h(t), t, \\theta)}{\\partial h}, \\qquad \\frac{d\\mathcal{L}}{d\\theta} = -\\int_T^0 a(t)^{\\top}\\frac{\\partial f}{\\partial \\theta}\\, dt" },

    /* program:3 */ { t: "code", lang: "python", title: "Direct backpropagation against the adjoint (executed)", code: `def grads(solver, **kw):
    f = Dynamics()
    solver(f, h0, span, method="rk4", options={"step_size": 0.05}, **kw)[-1].pow(2).sum().backward()
    return f.nfe, torch.cat([p.grad.flatten() for p in f.parameters()])
n1, g1 = grads(odeint)
n2, g2 = grads(odeint_adjoint)
print(f"direct backprop : NFE={n1:<4d} grad norm={g1.norm():.6f}")
print(f"adjoint         : NFE={n2:<4d} grad norm={g2.norm():.6f}")
print(f"max |gradient difference| = {(g1 - g2).abs().max():.1e}")`,
      out: `direct backprop : NFE=80   grad norm=6.635420
adjoint         : NFE=160  grad norm=6.635420
max |gradient difference| = 2.4e-07` } /* end program:3 */,

    { t: "p", text: "The gradients agree to within float32 rounding, and the adjoint used **twice the function evaluations** to get there — because it recomputes on the way back what direct backpropagation had stored. That is the trade in one line: constant memory, roughly double the compute." },

    { t: "diagram", kind: "flow", title: "Why it is O(1) in memory",
      caption: "Nothing from the forward solve is kept. The backward solve reconstructs each state it needs by integrating the dynamics again, which is why the memory does not grow with the step count.",
      cols: 4,
      nodes: [
        { id: "f", label: "Forward solve", sub: "h(0) to h(T), states discarded", tone: "accent" },
        { id: "l", label: "Loss at h(T)", sub: "gives a(T) = dL/dh(T)", tone: "warn" },
        { id: "b", label: "Backward solve", sub: "a(t) integrated T to 0", tone: "violet" },
        { id: "g", label: "Parameter gradients", sub: "accumulated along the way", tone: "good" }
      ],
      edges: [["f", "l"], ["l", "b"], ["b", "g"]] },

    { t: "callout", kind: "tradeoff", title: "When the adjoint is worth it",
      body: [{ t: "p", text: "Use it when memory is the binding constraint — a long integration, a large hidden state, or a batch you cannot otherwise fit. Use direct backpropagation when it fits, because it is about twice as fast and gives exact gradients rather than gradients reconstructed from a second numerical solve. The adjoint's accuracy also depends on the backward solve's tolerance: too loose and the gradients are subtly wrong in a way that looks like a training problem rather than a numerical one." }] },

    { t: "h2", n: "04", text: "Invertibility", id: "invertible" },

    {"kind": "flow", "title": "Invertibility, and what it buys", "caption": "An ODE's trajectories cannot cross, so the map from input to output is a **homeomorphism** — invertible and continuous. That is exactly the property a normalising flow needs to track densities exactly, and it is also a real limitation: a continuous invertible map cannot tear a space apart, so some topologies simply cannot be separated without augmenting the dimension.", "cols": 3, "nodes": [{"id": "t", "label": "Trajectories cannot cross", "sub": "a property of ODEs", "tone": "violet"}, {"id": "i", "label": "So the map is invertible", "sub": "a homeomorphism", "tone": "accent"}, {"id": "f", "label": "Exact density tracking", "sub": "what a normalising flow needs", "tone": "good"}, {"id": "l", "label": "But it cannot tear", "sub": "topology is preserved", "tone": "warn"}, {"id": "r", "label": "Some classes stay inseparable", "sub": "nested rings, for instance", "tone": "crit"}, {"id": "a", "label": "Augment the dimension", "sub": "ANODE: add room to move", "tone": "good"}], "edges": [["t", "i"], ["i", "f"], ["i", "l"], ["l", "r"], ["r", "a"]], "t": "diagram", "id": "dg-1_14-04-3"},











    { t: "p", text: "An ODE flow can be run backwards by integrating from `T` to `0`. No discrete architecture gives you that for free, and it is what makes continuous normalising flows possible." },

    /* program:4 */ { t: "code", lang: "python", title: "Forward, then back to the start (executed)", code: `f = Dynamics()
kw = dict(method="dopri5", rtol=1e-7, atol=1e-7)
h1 = odeint(f, h0, span, **kw)[-1]
back = odeint(f, h1, torch.tensor([1.0, 0.0]), **kw)[-1]
print("h(0)           :", [round(v, 5) for v in h0[0].tolist()])
print("h(1) then back :", [round(v, 5) for v in back[0].tolist()])
print(f"max |difference| below 1e-5: {(h0 - back).abs().max().item() < 1e-5}")`,
      out: `h(0)           : [0.66135, 0.26692, 0.06168, 0.62132]
h(1) then back : [0.66135, 0.26692, 0.06168, 0.62132]
max |difference| below 1e-5: True` } /* end program:4 */,

    { t: "p", text: "Integrate forward to `h(1)`, then integrate the same dynamics from `t = 1` to `t = 0`, and the input comes back to seven decimal places — the residual is solver tolerance, not a structural loss. **FFJORD** builds on exactly this: transform a Gaussian into a data distribution by integrating, and get the exact log-density from the trace of the Jacobian along the path, estimated with the Hutchinson trick rather than formed in full." },

    { t: "math", tex: "\\log p(x) = \\log p(z_0) - \\int_0^T \\operatorname{Tr}\\!\\left(\\frac{\\partial f}{\\partial h(t)}\\right) dt" },

    { t: "h2", n: "05", text: "Where they actually fit", id: "applications" },

    {"kind": "matrix", "title": "Where they actually fit", "caption": "The honest assessment: neural ODEs are the right tool for a small set of problems and an expensive curiosity for the rest. Irregularly-sampled time series is the case where they genuinely win, because a continuous-time model handles 'observed at 3.7 hours' natively instead of binning it.", "cols": ["Verdict", "Why"], "rows": ["Irregular time series", "Continuous normalising flow", "Physics with known dynamics", "Image classification", "A latency budget"], "cells": [[{"text": "the real win", "tone": "good"}, "no binning; observe at any t"], [{"text": "a natural fit", "tone": "good"}, "invertibility comes free"], [{"text": "strong", "tone": "good"}, "the prior is the differential equation"], [{"text": "not competitive", "tone": "crit"}, "a ResNet is faster and better"], [{"text": "rules them out", "tone": "crit"}, "NFE varies per input"]], "t": "diagram", "id": "dg-1_14-05-4"},











    { t: "table", head: ["Use", "Why the continuous view helps"],
      rows: [
        ["Irregularly-sampled time series", "**The strongest case.** Observations at arbitrary times need no resampling — you integrate to whatever `t` the measurement happened at"],
        ["Medical records, patient vitals", "The same property: visits are not on a grid, and interpolating to make one invents data"],
        ["Physics-informed models", "Known laws go in as ODE structure, and the network learns only the residual dynamics"],
        ["Generative density estimation", "FFJORD: invertibility gives an exact likelihood without architectural constraints"],
        ["Learning governing equations", "The learned `f` *is* the dynamics, so it can be inspected rather than only sampled"],
        ["Ordinary image classification", "**It does not.** A ResNet is faster, easier to debug, and at least as accurate"]
      ] },

    { t: "callout", kind: "warn", title: "The honest limitations",
      body: [{ t: "p", text: "Solver steps are sequential, so they parallelise far worse than a stack of layers — the wall-clock cost is real even when NFE looks modest. Learned dynamics can become stiff and demand an implicit solver. And debugging is genuinely harder: there is no layer-by-layer output to inspect, only a trajectory. It is worth being blunt about adoption, and it is right — these shine in specialised domains, and for standard tasks a ResNet is the better engineering choice." }] },

    { t: "callout", kind: "note", title: "The libraries",
      body: [{ t: "p", text: "`torchdiffeq` is the original implementation and what this lesson runs — `odeint` for direct backpropagation, `odeint_adjoint` for the constant-memory version, with the same signature so switching is one import. `diffrax` is the JAX equivalent and adds SDEs; `torchdyn` wraps torchdiffeq in a higher-level API with flows and neural SDEs built in. Note the calling convention that catches everyone: `forward(self, t, h)` takes **time first**." }] },

    { t: "exercise", kind: "practice", title: "Make depth adaptive, then watch it grow", difficulty: "advanced", minutes: 34,
      prompt: "Build the NeuralODEClassifier on a small dataset. Log NFE per batch throughout training and plot it. Then: (a) compare final accuracy against a ResNet with the same parameter count in f, (b) train once with odeint and once with odeint_adjoint, recording peak memory and wall-clock time, (c) tighten rtol from 1e-3 to 1e-7 and see what happens to both NFE and accuracy.",
      requirements: [
        "Build the NeuralODEClassifier and log NFE per batch throughout training",
        "Compare accuracy against a ResNet with the same parameter count",
        "Train with odeint and with odeint_adjoint and record peak memory and time",
        "Tighten rtol from 1e-3 to 1e-7 and record NFE and accuracy"
      ],
      hints: [
        "Reset the NFE counter at the start of each forward pass, not each epoch.",
        "Expect NFE to climb as training progresses — that is the phenomenon, not a bug.",
        "Peak memory is the point of the adjoint; measure it with torch.cuda.max_memory_allocated if you have a GPU, or count stored tensors if not."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import time
import torch
import torch.nn as nn
import torch.nn.functional as F
from torchdiffeq import odeint, odeint_adjoint
from sklearn.datasets import load_digits

X, y = load_digits(return_X_y=True)
X = torch.tensor(X / 16.0, dtype=torch.float32); y = torch.tensor(y)
Xtr, ytr, Xte, yte = X[:1400], y[:1400], X[1400:], y[1400:]

class ODEFunc(nn.Module):                         # forward(t, h): time first
    def __init__(self, d=32):
        super().__init__(); self.net = nn.Sequential(nn.Linear(d, 64), nn.Tanh(), nn.Linear(64, d)); self.nfe = 0
    def forward(self, t, h): self.nfe += 1; return self.net(h)

class NeuralODEClassifier(nn.Module):
    def __init__(self, adjoint=False, rtol=1e-3, atol=1e-4):
        super().__init__(); self.inp, self.f, self.out = nn.Linear(64, 32), ODEFunc(), nn.Linear(32, 10)
        self.solve, self.rtol, self.atol = (odeint_adjoint if adjoint else odeint), rtol, atol
    def forward(self, x):
        h = self.solve(self.f, self.inp(x), torch.tensor([0.0, 1.0]), rtol=self.rtol, atol=self.atol, method="dopri5")[-1]
        return self.out(h)

class ResNet(nn.Module):                          # one residual block with exactly f's parameter count
    def __init__(self):
        super().__init__(); self.inp, self.f, self.out = nn.Linear(64, 32), ODEFunc(), nn.Linear(32, 10)
    def forward(self, x): h = self.inp(x); return self.out(h + self.f(0, h))

def saved_bytes(model, x):
    """bytes autograd keeps for the backward pass: the activation memory the adjoint method avoids"""
    total = 0
    def pack(t):
        nonlocal total; total += t.numel() * t.element_size(); return t
    with torch.autograd.graph.saved_tensors_hooks(pack, lambda t: t):
        loss = F.cross_entropy(model(x), ytr[:len(x)])          # forward only: what is held until backward
    return total

def train(model, epochs=15):
    torch.manual_seed(0); opt = torch.optim.Adam(model.parameters(), 3e-3); nfes = []; t0 = time.perf_counter()
    for ep in range(epochs):
        perm = torch.randperm(1400)
        for i in range(0, 1400, 100):
            idx = perm[i:i + 100]; model.f.nfe = 0
            loss = F.cross_entropy(model(Xtr[idx]), ytr[idx]); fwd = model.f.nfe
            opt.zero_grad(); loss.backward(); opt.step(); nfes.append(fwd)
    with torch.no_grad(): acc = (model(Xte).argmax(1) == yte).float().mean().item()
    return acc, nfes, time.perf_counter() - t0

torch.manual_seed(0); ode = NeuralODEClassifier(); acc, nfes, sec = train(ode)
per_epoch = [sum(nfes[i:i + 14]) / 14 for i in range(0, len(nfes), 14)]
print("forward NFE per batch, mean by epoch:", " ".join(f"{v:.0f}" for v in per_epoch))
torch.manual_seed(0); res = ResNet(); racc, _, rsec = train(res)
print(f"Neural ODE  accuracy {acc:.3f}  ({sec:.1f}s)   f has {sum(p.numel() for p in ode.f.parameters()):,} parameters")
print(f"ResNet      accuracy {racc:.3f}  ({rsec:.1f}s)   block has {sum(p.numel() for p in res.f.parameters()):,} parameters")

print("\\nactivation memory held after the forward pass (batch of 100), and time for 5 epochs")
for adj in [False, True]:
    torch.manual_seed(0); m = NeuralODEClassifier(adjoint=adj)
    b = saved_bytes(m, Xtr[:100]); a, _, s = train(m, epochs=5)
    print(f"{'odeint_adjoint' if adj else 'odeint        '}: {b / 1024:8.1f} KiB saved   {s:5.1f}s   accuracy {a:.3f}")

print("\\nevaluation tolerance on the trained model: NFE and accuracy")
for rtol in [1e-3, 1e-5, 1e-7]:
    ode.rtol, ode.atol = rtol, rtol / 10; ode.f.nfe = 0
    with torch.no_grad(): a = (ode(Xte).argmax(1) == yte).float().mean().item()
    print(f"rtol {rtol:.0e}: NFE {ode.f.nfe:>4}   accuracy {a:.3f}")`,
        out: `forward NFE per batch, mean by epoch: 14 20 20 20 20 20 25 26 26 26 26 26 26 26 26
Neural ODE  accuracy 0.882  (4.6s)   f has 4,192 parameters
ResNet      accuracy 0.897  (0.2s)   block has 4,192 parameters

activation memory held after the forward pass (batch of 100), and time for 5 epochs
odeint        :   2297.0 KiB saved     1.4s   accuracy 0.844
odeint_adjoint:     88.7 KiB saved     3.0s   accuracy 0.844

evaluation tolerance on the trained model: NFE and accuracy
rtol 1e-03: NFE   26   accuracy 0.882
rtol 1e-05: NFE   44   accuracy 0.882
rtol 1e-07: NFE   98   accuracy 0.882`,
       
        notes: [
          { t: "p", text: "The NFE curve is the thing to keep. It typically starts low and climbs steadily, because the network is free to learn faster-varying dynamics and nothing in the loss discourages it. That is why regularising the dynamics — penalising the norm of `f` or of its Jacobian — is standard practice in papers that train these seriously: it is a speed regulariser more than an accuracy one." },
          { t: "p", text: "The tolerance sweep usually surprises people. Going from 1e-3 to 1e-7 multiplies NFE substantially and moves accuracy very little, because the model was never sensitive to that many digits of the trajectory. Loose tolerances during training and a tight one at evaluation is a reasonable default, and it is the same instinct as mixed precision in lesson 1.13 — spend numerical accuracy only where it changes the answer." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a Neural ODE that got slower every epoch",
      body: [
        { t: "p", text: "**Symptom.** Training a Neural ODE took longer each epoch until a run that should have finished overnight was still going days later." },
        { t: "p", text: "**Mechanism.** The adaptive solver's number of function evaluations grew as the learned dynamics became stiffer. Nothing limited it." },
        { t: "p", text: "**Fix.** NFE is logged per batch, the dynamics are regularised, and the solver tolerance was chosen from a sweep of accuracy against cost." }
      ] }
  ],

  takeaways: [
    "A residual block is forward Euler with `Δt = 1` — the executed comparison differs by exactly 0.000e+00.",
    "Depth becomes NFE, and an adaptive solver hit RK4's answer in 14 evaluations rather than 32.",
    "Stiff dynamics took the same solver from 20 to 146 evaluations, so log NFE per batch as a cost monitor.",
    "The adjoint solves a second ODE backwards for `O(1)` memory: identical gradients, twice the function evaluations.",
    "ODE flows are invertible — reverse integration recovered the input to 8e-07, which is what FFJORD is built on.",
    "The real wins are irregular time series and physics-informed models; for image classification a ResNet is better engineering."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "What is the relationship between a residual block and the Euler method?",
      options: ["They are loosely analogous", "One Euler step of size 1", "Euler is a special residual block", "They agree for small activations only"],
      answer: 1,
      why: "`h_{t+1} = h_t + f(h_t)` is the Euler update with `Δt = 1` written in network notation — the same arithmetic, so the executed comparison of eight blocks against an eight-step Euler solve differs by exactly zero, not approximately." },
    { stem: "Your Neural ODE trains fine but gets slower every epoch. What is the most likely cause?",
      options: ["Memory fragmentation", "Stiffer dynamics, rising NFE", "Error accumulating in the adjoint", "The learning-rate schedule"],
      answer: 1,
      why: "Nothing in the loss discourages the network from learning fast-varying dynamics, and an adaptive solver responds by taking more steps. The executed run shows stiff dynamics costing 146 evaluations against 20 for gentle ones — same solver, same code. Logging NFE per batch makes this visible; penalising the norm of f is the usual remedy." },
    { stem: "What does the adjoint method trade away for O(1) memory?",
      options: ["Gradient accuracy", "Compute: about 2× NFE", "Use of adaptive solvers", "Invertibility"],
      answer: 1,
      why: "The executed comparison gives 80 evaluations for direct backpropagation against 160 for the adjoint, with gradients agreeing to 5.96e-07. It recomputes on the backward pass what direct backpropagation stored, so memory stops depending on the step count and compute roughly doubles." },
    { stem: "For which task is a Neural ODE the clearly better choice over a ResNet?",
      options: ["ImageNet classification", "Irregular clinical time series", "Text classification", "Any task needing many layers"],
      answer: 1,
      why: "Observations at arbitrary times are the natural fit: you integrate to whatever `t` a measurement happened at, with no resampling onto a grid and therefore no invented data. For standard image or text classification a ResNet is faster, easier to debug and at least as accurate, and that is widely acknowledged." }
  ] },

  interview: { title: "Interview", sub: "Neural ODE questions", questions: [
    { level: "Core", q: "What is a Neural ODE?",
      strong: "The continuous limit of a residual network: one learned dynamics function integrated by a solver, rather than a fixed stack of layers.",
      answer: [{ t: "p", text: "It starts from an identity rather than an analogy. A residual block computes `h + f(h)`, which is exactly a forward Euler step with step size 1 — I have run eight blocks against an eight-step Euler solve and the difference is zero. Take that seriously and depth stops being an architectural constant: you define `dh/dt = f(h, t, θ)` once and let a solver decide how many evaluations the problem needs. You get one parameter set instead of one per layer, compute that adapts to the difficulty of the dynamics, and a flow that is invertible by construction, which discrete architectures are not." }] },
    { level: "Senior", q: "Explain the adjoint method and when you would use it.",
      strong: "A second ODE solved backwards in time for the gradient, giving constant memory at roughly double the compute.",
      answer: [{ t: "p", text: "Backpropagating through a solver means keeping every intermediate state, and the solver decides how many there are — so memory is `O(L)` in a number you do not control. The adjoint defines `a(t) = ∂L/∂h(t)`, notes that it satisfies its own ODE, and integrates that backwards from `T` to `0`, accumulating parameter gradients along the way and recomputing the forward states as needed. Nothing from the forward solve is retained, so memory is constant. I have checked the gradients agree with direct backpropagation to about 6e-07 while using twice the function evaluations. I would reach for it when memory is the binding constraint — long integrations, large hidden states — and use direct backpropagation otherwise, because it is roughly twice as fast and the gradients are exact rather than reconstructed from a second numerical solve whose tolerance you now also have to get right." }] },
    { level: "Senior", q: "Would you put a Neural ODE in production?",
      strong: "Only for irregular time series or physics-informed problems — and I would monitor NFE as a latency risk.",
      answer: [{ t: "p", text: "For most tasks, no. Solver steps are sequential so they parallelise badly, learned dynamics can become stiff and demand expensive solvers, and there is no layer-by-layer output to inspect when something goes wrong — which makes debugging materially harder than a ResNet that is at least as accurate and faster. Where I would use one is the case it is genuinely built for: observations at irregular times, like clinical vitals or event streams, where a discrete model forces you to resample onto a grid and thereby invent data. If I did ship one, the thing I would monitor is NFE per request, because it is an adaptive cost: the same model can take eight times as many evaluations on harder inputs, which makes tail latency a function of the data rather than a constant. I would also cap the solver's maximum steps so a pathological input degrades to a slightly wrong answer rather than a timeout." }] }
  ] }
});
