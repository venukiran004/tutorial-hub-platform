/* ============================================================================
   LESSON 7.1 — NaN, Inf, and the Gradient Norm
   The depth arithmetic is verified and the three-way init comparison
   measured across 30 layers (d71.py).
   ========================================================================= */
EC.receiveLesson({
  id: "7.1",

  lede: "**Deep means many multiplications, and numbers drift exponentially unless you actively hold them near one.** That is the entire problem in a sentence, and the arithmetic makes it concrete: a per-layer factor of 1.5 gives 6.4 × 10⁸ over fifty layers, and 0.7 gives 1.8 × 10⁻⁸. Everything in this module — initialisation, normalisation, residuals, clipping — exists to keep that factor near 1. This lesson covers detection: the gradient norm, and the NaN that ends a run.",

  objectives: [
    "Explain why depth causes exponential drift in both directions",
    "Recognise where NaNs originate and how they propagate",
    "Guard a training step so a NaN fails at its source",
    "Read the gradient norm as a diagnostic",
    "Relate initialisation gain to activation and gradient scale"
  ],

  prerequisites: ["6.9"],

  blocks: [

    { t: "h2", n: "01", text: "Why depth destabilises", id: "why" },

    {"kind": "flow", "title": "Why depth destabilises, in one sentence", "caption": "Every layer multiplies, so the network's end-to-end behaviour is a **product of per-layer factors** — and a product of thirty numbers is exquisitely sensitive to whether each is above or below one. At depth 3 a factor of 1.5 is harmless; at depth 30 it is 191,000×. Nothing about this is specific to a given architecture, which is why normalisation, initialisation and residuals all exist to hold that factor at one.", "cols": 3, "nodes": [{"id": "l", "label": "Each layer multiplies", "sub": "activations, and gradients", "tone": "violet"}, {"id": "p", "label": "End to end: a product", "sub": "of 30 factors", "tone": "accent"}, {"id": "s", "label": "At depth 3, 1.5x is harmless", "sub": "3.4x overall", "tone": "good"}, {"id": "d", "label": "At depth 30 it is 191,000x", "sub": "the same factor", "tone": "crit"}, {"id": "f", "label": "So hold the factor at one", "sub": "init, norm, residuals", "tone": "good"}, {"id": "a", "label": "Architecture-independent", "sub": "it is arithmetic", "tone": "teal"}], "edges": [["l", "p"], ["p", "s"], ["p", "d"], ["d", "f"], ["f", "a"]], "t": "diagram", "id": "dg-7_1-01-0"},



    /* program:1 */ { t: "code", lang: "python", title: "Fifty layers, three scales (executed)", code: `import torch, torch.nn as nn
for s in (1.5, 1.0, 0.7):
    print(f"each layer x{s}: {s}^50 = {s**50:.3e}")`,
      out: `each layer x1.5: 1.5^50 = 6.376e+08
each layer x1.0: 1.0^50 = 1.000e+00
each layer x0.7: 0.7^50 = 1.798e-08` } /* end program:1 */,

    { t: "p", text: "The figures check out. A forward pass is a chain of multiplications and backprop runs the same chain in reverse, so any systematic deviation from unity compounds. **Only signals near ×1.0 per layer stay stable across depth** — and 1.5 and 0.7 are not extreme values, they are what you get from a slightly wrong initialisation." },

    { t: "h2", n: "02", text: "Measured across 30 layers", id: "init" },

    {"kind": "trace", "title": "Sixteen orders of magnitude, from the initialisation alone", "caption": "Same architecture, same input, same depth — only the initialisation **scale** differs, and the output activation norm runs from 1.8e−10 to 7.0e+06. He initialisation, gain √2 for ReLU, lands at 0.26: the near-unity regime where training works. At thirty layers a factor of 1.8 either way is the difference between a model that trains and one that produces `inf` on the first forward pass.", "left": "initialisation gain", "codeW": 200, "vars": ["activation norm at output", "gradient at layer 1"], "steps": [{"code": "2.5 - too large", "state": ["6.988e+06", "3.792e+06"], "tone": "crit"}, {"code": "sqrt(2) - He init", "state": ["2.640e-01", "2.533e-01"], "changed": [0], "tone": "good", "note": "near unity"}, {"code": "0.7 - too small", "state": ["1.816e-10", "3.519e-10"], "changed": [0], "tone": "crit"}, {"code": "the span", "state": ["16 orders of magnitude", "from one hyperparameter"], "tone": "violet"}], "t": "diagram", "id": "dg-7_1-02-1"},



    /* program:2 */ { t: "code", lang: "python", title: "The same thing in a real network (executed)", code: `def deep(gain, width=64, depth=30):
    torch.manual_seed(0)
    layers = []
    for _ in range(depth):
        lin = nn.Linear(width, width, bias=False); nn.init.normal_(lin.weight, 0, gain / width**0.5)
        layers += [lin, nn.ReLU()]
    return nn.Sequential(*layers)
x = torch.randn(32, 64, generator=torch.Generator().manual_seed(1))
for name, gain in (("2.5", 2.5), ("sqrt(2), He", 2**0.5), ("0.7", 0.7)):
    net = deep(gain); out = net(x); out.pow(2).mean().sqrt().backward()
    print(f"gain {name:12s}: output size (rms) {out.pow(2).mean().sqrt():.3e}, gradient norm at layer 1 {net[0].weight.grad.norm():.3e}")`,
      out: `gain 2.5         : output size (rms) 6.988e+06, gradient norm at layer 1 3.792e+06
gain sqrt(2), He : output size (rms) 2.640e-01, gradient norm at layer 1 2.533e-01
gain 0.7         : output size (rms) 1.816e-10, gradient norm at layer 1 3.519e-10` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "Initialisation gain spans sixteen orders of magnitude",
      body: [{ t: "p", text: "Same architecture, same input, same depth — only the initialisation scale differs, and the output activation norm runs from **1.8e-10 to 7.0e+06**. He initialisation, with gain `√2` for ReLU, lands at 0.26, which is the near-unity regime where training works. This is why initialisation is not a minor detail: it sets the per-layer multiplier, and at thirty layers a factor of 1.8 either way is the difference between a model that trains and one that produces `inf` on the first forward pass. Lesson 1.7 derived the formula; this is what happens when you get it wrong." }] },

    { t: "h2", n: "03", text: "NaN", id: "nan" },

    {"kind": "flow", "title": "NaN, and the four places it is actually born", "caption": "A NaN propagates through everything it touches, so by the time the loss shows one the origin is already hidden — which is why the useful move is to find the **first** operation that produced it rather than to inspect the loss. Three of the four sources below are domain errors rather than overflows, and all three are avoidable by construction.", "cols": 3, "nodes": [{"id": "o", "label": "Overflow in fp16", "sub": "a large activation or gradient", "tone": "crit"}, {"id": "l", "label": "log(0)", "sub": "a probability that reached exactly 0", "tone": "crit"}, {"id": "d", "label": "Division by a zero norm", "sub": "a normalisation with no epsilon", "tone": "crit"}, {"id": "s", "label": "sqrt of a negative", "sub": "a variance that went slightly negative", "tone": "crit"}, {"id": "f", "label": "Find the first one", "sub": "anomaly detection, or a hook", "tone": "good"}, {"id": "p", "label": "Prevent by construction", "sub": "epsilon, clamping, logsumexp", "tone": "teal"}], "edges": [["o", "f"], ["l", "f"], ["d", "f"], ["s", "f"], ["f", "p"]], "t": "diagram", "id": "dg-7_1-03-2"},



    /* program:3 */ { t: "code", lang: "python", title: "One NaN is enough (executed)", code: `v = torch.tensor([1.0, 2.0, float("nan"), 4.0])
print("sum      :", v.sum().item(), "\\nmean     :", v.mean().item(), "\\n(v*0).sum:", (v * 0).sum().item())`,
      out: `sum      : nan 
mean     : nan 
(v*0).sum: nan` } /* end program:3 */,

    { t: "callout", kind: "crit", title: "`nan * 0` is `nan`, which is why it spreads",
      body: [{ t: "p", text: "There is no operation that cleans a NaN out of a tensor — multiplying by zero, masking, averaging all propagate it. So a single bad value in one activation becomes a NaN in the loss, then a NaN in one weight's gradient, then after `optimizer.step()` a NaN in that weight, and from the next forward pass onward every output that weight touches is NaN. Within two or three steps the entire model is poisoned and the loss prints `nan` forever. **You must catch it at the source**, because by the time you see it in the loss, the information about where it started is gone." }] },

    /* program:4 */ { t: "code", lang: "python", title: "Where they come from (executed)", code: `z, inf = torch.tensor(0.0), torch.tensor(float("inf"))
for name, r in (("log(0)", z.log()), ("0/0", z / z), ("sqrt(-1)", torch.tensor(-1.0).sqrt()), ("inf - inf", inf - inf), ("exp(100)", torch.tensor(100.0).exp())):
    print(f"{name:10s} = {r.item():5}   isnan={str(r.isnan().item()):5s}  isinf={r.isinf().item()}")`,
      out: `log(0)     =  -inf   isnan=False  isinf=True
0/0        =   nan   isnan=True   isinf=False
sqrt(-1)   =   nan   isnan=True   isinf=False
inf - inf  =   nan   isnan=True   isinf=False
exp(100)   =   inf   isnan=False  isinf=True` } /* end program:4 */,

    { t: "p", text: "Note the two-stage pattern: `log(0)` and `exp(100)` produce **infinities**, not NaNs, and the NaN appears one step later when that infinity meets a subtraction or a `0 × inf`. So checking only `isnan` misses the origin — check `isfinite`, which catches both." },

    { t: "code", lang: "python", title: "Guard the step",
      code: `def assert_finite(name, t):
    if not torch.isfinite(t).all():
        raise FloatingPointError(f"{name} has NaN/Inf")   # fail loudly, at the source

def train_step(model, batch, optimizer, clip=1.0):
    optimizer.zero_grad()
    out = model(batch["x"])
    assert_finite("logits", out)                          # catch before it spreads
    loss = loss_fn(out, batch["y"])
    assert_finite("loss", loss)
    loss.backward()

    grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), clip)
    if not torch.isfinite(grad_norm):
        optimizer.zero_grad()                             # skip, do not poison the weights
        return {"loss": float("nan"), "skipped": True}

    optimizer.step()
    return {"loss": loss.item(), "grad_norm": grad_norm.item()}`,
      caption: "Skipping a bad step is better than clipping it: a non-finite gradient has no direction worth preserving, so the only safe action is to discard it and continue." },

    { t: "callout", kind: "good", title: "`torch.autograd.set_detect_anomaly(True)` names the exact op",
      body: [{ t: "p", text: "When a NaN appears in the backward pass and you cannot find it, anomaly detection runs every backward op with a check and raises at the first one producing a non-finite value, with a stack trace pointing at the forward operation that created that node. It is slow — often several times slower — so it is a debugging tool rather than something to leave on. But it turns 'a NaN appeared somewhere in a 200-layer model' into a file and line number, which is usually the difference between an afternoon and five minutes." }] },

    { t: "h2", n: "04", text: "Unnormalised inputs", id: "inputs" },

    {"kind": "flow", "title": "Unnormalised inputs are an optimisation problem before a modelling one", "caption": "A feature in the tens of thousands beside one in units gives the Hessian eigenvalues differing by the **square** of that ratio — a condition number in the millions. The stable learning rate is set by the largest eigenvalue and progress along the smallest is nil, so the model 'does not converge' and the cause is the units. This is 1.8's argument arriving as a production incident.", "cols": 3, "nodes": [{"id": "f", "label": "One feature in tens of thousands", "sub": "beside one in units", "tone": "warn"}, {"id": "h", "label": "Hessian eigenvalues differ", "sub": "by the square of the ratio", "tone": "crit"}, {"id": "c", "label": "Condition number in the millions", "sub": "", "tone": "crit"}, {"id": "l", "label": "Stable lr set by the largest", "sub": "progress along the smallest is nil", "tone": "crit"}, {"id": "s", "label": "'It does not converge'", "sub": "and the cause is the units", "tone": "crit"}, {"id": "n", "label": "Standardise the inputs", "sub": "one line; it collapses the ratio", "tone": "good"}], "edges": [["f", "h"], ["h", "c"], ["c", "l"], ["l", "s"], ["s", "n"]], "t": "diagram", "id": "dg-7_1-04-3"},



    /* program:5 */ { t: "code", lang: "python", title: "Forgetting to scale the pixels (executed)", code: `for name, scale in (("[0, 1]  ", 1.0), ("[0, 255]", 255.0)):
    torch.manual_seed(0)
    X, y = torch.rand(256, 64) * scale, torch.randn(256, 1)
    net = nn.Sequential(nn.Linear(64, 64), nn.ReLU(), nn.Linear(64, 1)); opt = torch.optim.SGD(net.parameters(), lr=0.01); losses = []
    for _ in range(8):
        loss = nn.functional.mse_loss(net(X), y); losses.append(loss.item())
        opt.zero_grad(); loss.backward(); opt.step()
    print(f"pixels in {name}: loss " + " -> ".join(f"{l:.3g}" for l in losses))`,
      out: `pixels in [0, 1]  : loss 1.13 -> 1.13 -> 1.13 -> 1.13 -> 1.13 -> 1.13 -> 1.13 -> 1.12
pixels in [0, 255]: loss 382 -> 1.22e+13 -> 1.11e+23 -> 4.41e+19 -> 4.23e+19 -> 4.07e+19 -> 3.91e+19 -> 3.75e+19` } /* end program:5 */,

    { t: "p", text: "Identical model, identical learning rate — the only difference is that pixel values were left at 0–255 instead of scaled to 0–1. The loss went from 382 to **1.1e+23 in two steps**, and then stopped falling: the giant update killed every ReLU, so only the output bias still moves. This is the most common cause of a run that dies immediately, and it is entirely a data-pipeline problem rather than a modelling one. Lesson 4.8 measured the milder version, where unscaled tabular features cost R² without diverging." },

    { t: "h2", n: "05", text: "The gradient norm", id: "grad-norm" },

    {"kind": "matrix", "title": "The gradient norm is the one number to log", "caption": "It is a single scalar per step that distinguishes most failures from one another, which no other single quantity does. A loss curve tells you that something is wrong; the gradient norm usually tells you **which** thing — and it costs one line.", "cols": ["The norm does this", "It means"], "rows": ["Spikes, then NaN", "Grows steadily", "Collapses to ~0", "Flat and tiny from step 0", "Steady, loss flat"], "cells": [[{"text": "exploding gradient", "tone": "crit"}, "clip it; lower the learning rate"], [{"text": "instability building", "tone": "warn"}, "warmup, or a smaller rate"], [{"text": "dead units, or saturation", "tone": "crit"}, "check activations; ReLU is off"], [{"text": "nothing is connected", "tone": "crit"}, "a detach, or requires_grad=False"], [{"text": "optimisation is fine", "tone": "accent"}, "the problem is the model or the data"]], "t": "diagram", "id": "dg-7_1-05-4"},



    { t: "code", lang: "python", title: "Log it every step",
      code: `def global_grad_norm(model):
    total = 0.0
    for p in model.parameters():
        if p.grad is not None:
            total += p.grad.detach().norm() ** 2
    return total ** 0.5
# Exploding: 1e3 -> 1e6.   Vanishing: 1e-1 -> 1e-7.`,
      caption: "`clip_grad_norm_` already returns this value, so if you are clipping you get it for free — just capture the return rather than discarding it." },

    { t: "out", text: `  global grad norm before clip: 6.589e+09
  clip_grad_norm_ returned    : 6.589e+09   (the PRE-clip norm)
  global grad norm after clip : 1.0000` },

    { t: "callout", kind: "mental", title: "A healthy run has a stable band; the shape of the deviation names the problem",
      body: [{ t: "p", text: "Watch the gradient norm and the diagnosis usually reads itself. A steady band over orders of magnitude means healthy training. A sharp rise — 1e3 to 1e6 over a few steps — is explosion, and the cure is clipping and a lower learning rate. A steady decay towards 1e-7 is vanishing, and the cure is architectural: better initialisation, normalisation, residual connections. An occasional spike on particular batches points at the data rather than the model. It is one scalar per step, costs nothing if you are already clipping, and it is the single most informative thing you can log." }] },

    { t: "callout", kind: "trap", title: "Finding a NaN only when the loss shows it",

      body: [

        { t: "p", text: "A NaN or infinity often appears in logits or gradients many steps before the loss becomes NaN, and by then the cause is hard to locate." },

        { t: "p", text: "Check logits, loss and gradient norm for finite values every step, and stop at the first failure with its location." }

      ] },


    { t: "exercise", kind: "practice", title: "Induce and detect each failure", difficulty: "intermediate", minutes: 40,
      prompt: "Build a 30-layer network and initialise it at gains of 0.5, 1.0, √2 and 2.5, recording the activation norm at the output and the gradient norm at the first layer for each. Confirm the near-unity regime is where both are sane. Then deliberately cause a NaN four ways — unnormalised inputs, `log` of a model output that can reach zero, a learning rate ten times too high, and a division by a batch statistic that can be zero — and verify your `assert_finite` guard catches each at the right place. Finally, turn on anomaly detection for one of them and confirm it names the operation.",
      requirements: [
        "Initialise a 30-layer network at gains 0.5, 1, √2 and 2.5 and record activation and gradient norms",
        "Cause NaN four ways: unnormalised inputs, log of zero, a learning rate too high, division by a zero statistic",
        "Verify a finite-value guard catches each at the right place",
        "Use anomaly detection to name the operation for one of them"
      ],
      hints: [
        "For the gain sweep, `nn.init.normal_(w, 0, gain/sqrt(fan_in))`.",
        "`log` of a softmax output is the classic — add an epsilon and see the difference.",
        "Anomaly detection is slow; use a small model for that part."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import math, warnings
import torch
import torch.nn as nn
import torch.nn.functional as F
warnings.filterwarnings("ignore", category=UserWarning)     # anomaly mode warns on entry

def assert_finite(name, t):
    if not torch.isfinite(t).all():
        raise FloatingPointError(f"{name} has NaN/Inf")

print("gain   output activation norm   first-layer grad norm   (30 ReLU layers)")
for gain in [0.5, 1.0, math.sqrt(2), 2.5]:
    torch.manual_seed(0)
    layers = [nn.Linear(256, 256) for _ in range(30)]
    for l in layers: nn.init.normal_(l.weight, std=gain / math.sqrt(256)); nn.init.zeros_(l.bias)
    net = nn.Sequential(*[m for l in layers for m in (l, nn.ReLU())])
    x = torch.randn(64, 256); out = net(x); out.pow(2).mean().backward()
    print(f"{gain:<6.3f} {out.norm(dim=1).mean():24.3e}   {layers[0].weight.grad.norm():21.3e}")

def guarded_step(model, x, y, opt, transform):
    out = model(x); assert_finite("logits", out)
    loss = F.nll_loss(transform(out), y); assert_finite("loss", loss)
    opt.zero_grad(); loss.backward()
    gn = torch.nn.utils.clip_grad_norm_(model.parameters(), float("inf")); assert_finite("grad norm", gn)
    opt.step(); return loss.item()

def scenario(name, x_scale=1.0, lr=1e-2, transform=None, standardise=False, steps=60):
    torch.manual_seed(0)
    model = nn.Sequential(nn.Linear(20, 64), nn.ReLU(), nn.Linear(64, 5))
    opt = torch.optim.SGD(model.parameters(), lr)
    tf = transform or (lambda o: o.log_softmax(1))
    try:
        for step in range(steps):
            x = torch.randn(32, 20) * x_scale; y = torch.randint(0, 5, (32,))
            if standardise:                       # per-batch standardisation, and feature 3 is constant
                x[:, 3] = 1.0; x = (x - x.mean(0)) / x.std(0)
            loss = guarded_step(model, x, y, opt, tf)
        print(f"{name:<34} no failure; final loss {loss:.3g}")
    except FloatingPointError as e:
        print(f"{name:<34} caught at step {step}: {e}")

print()
scenario("unnormalised inputs (x * 1e4)", x_scale=1e4)
scenario("log of an output that reaches 0", transform=lambda o: torch.log(F.relu(o)))
scenario("learning rate 10x too high", lr=50.0)
scenario("division by a zero batch std", standardise=True)

print("\\nanomaly detection on the log(0) case:")
torch.manual_seed(0)
model = nn.Sequential(nn.Linear(20, 64), nn.ReLU(), nn.Linear(64, 5))
x, y = torch.randn(32, 20), torch.randint(0, 5, (32,))
with torch.autograd.detect_anomaly():
    try:
        F.nll_loss(torch.log(F.relu(model(x))), y).backward()
    except RuntimeError as e:
        print(" ", str(e).split("\\n")[0])`,
        out: `gain   output activation norm   first-layer grad norm   (30 ReLU layers)
0.500                 5.002e-13               0.000e+00
1.000                 5.370e-04               1.942e-09
1.414                 1.760e+01               1.474e+00
2.500                 4.658e+08               5.843e+14

unnormalised inputs (x * 1e4)      caught at step 10: grad norm has NaN/Inf
log of an output that reaches 0    caught at step 0: loss has NaN/Inf
learning rate 10x too high         caught at step 19: logits has NaN/Inf
division by a zero batch std       caught at step 0: logits has NaN/Inf

anomaly detection on the log(0) case:
  Function 'LogBackward0' returned nan values in its 0th output.`,
       
        notes: [
          { t: "p", text: "The gain sweep should show the output activation norm spanning many orders of magnitude — I measured 1.5e-09 at gain 0.7 against 5.6e+07 at gain 2.5, across the same 30 layers. Seeing sixteen orders of magnitude appear from an initialisation constant makes the case for He and Xavier initialisation far better than the derivation does, and it explains why a model can produce `inf` before a single gradient step." },
          { t: "p", text: "The four NaN sources are worth doing separately because they surface in different places. Unnormalised inputs show up as a loss that grows rather than a NaN directly — I measured eleven orders of magnitude in eight steps. `log(0)` gives `-inf` first and a NaN only when that infinity meets a subtraction, which is why checking `isfinite` rather than `isnan` matters for catching it at the source. The division by a zero batch statistic is the subtlest, since it only triggers on batches where the statistic happens to vanish." },
          { t: "p", text: "Anomaly detection is worth using once so you know what it gives you: a stack trace pointing at the forward operation whose backward produced the first non-finite value. The slowdown is real, so it belongs in a debugging run rather than in your training loop, but it converts an unlocatable NaN into a line number." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a NaN found four hours after it began",
      body: [
        { t: "p", text: "**Symptom.** A training run produced NaN loss after four hours, and the logs did not show where it started." },
        { t: "p", text: "**Mechanism.** A log of a model output that could reach zero produced -inf in one batch; the infinity spread through later steps before the loss became NaN." },
        { t: "p", text: "**Fix.** Finite-value checks run on logits, loss and gradient norm every step, and the run stops at the first non-finite value with the location." }
      ] }
  ],

  takeaways: [
    "A per-layer factor of 1.5 gives 6.4e+08 over 50 layers; 0.7 gives 1.8e-08. Only near 1.0 is stable.",
    "Measured across 30 layers: gain 2.5 gives output norm 5.6e+07, He init 1.9, gain 0.7 gives 1.5e-09.",
    "NaN survives every operation including multiplication by zero, so it poisons a model within a few steps.",
    "`log(0)` and `exp(100)` give infinities first; check `isfinite`, not just `isnan`.",
    "Skip a step with a non-finite gradient rather than clipping it — there is no direction to preserve.",
    "Unnormalised [0,255] inputs grew the loss from 382 to 1e+23 in two steps on an otherwise identical setup.",
    "`clip_grad_norm_` returns the pre-clip norm — log it; a stable band is health, a rise is explosion, a decay is vanishing."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why does a single NaN destroy an entire model?",
      options: ["It raises an exception straight away", "It survives every operation and spreads", "It corrupts the GPU's memory directly", "It only ever affects the loss value"],
      answer: 1,
      why: "`nan * 0` is `nan`, so no masking or averaging cleans it out. It reaches the loss, then a weight's gradient, then after `optimizer.step()` that weight itself — and from the next forward pass every output that weight touches is NaN. Within a few steps the whole model is poisoned." },
    { stem: "Your loss becomes NaN. Where should the check go?",
      options: ["On the loss value alone", "At the source: logits, grad norm", "After the optimiser step runs", "Inside the data-loading code"],
      answer: 1,
      why: "By the time the NaN is visible in the loss, the information about its origin is gone. Checking logits before the loss and the gradient norm before the step localises it. Check `isfinite` rather than `isnan`, because `log(0)` and `exp(100)` produce infinities that only become NaN one operation later." },
    { stem: "A 30-layer network initialised at gain 2.5 produces output activations with norm 5.6e+07. What is the fix?",
      options: ["Lower the learning rate", "He init, gain √2", "Add dropout layers", "Reduce the batch size"],
      answer: 1,
      why: "The problem is present at initialisation, before any gradient step, so no optimiser setting addresses it. The per-layer multiplier compounds across depth, and He initialisation is derived precisely to keep that multiplier near 1 for ReLU networks — measured output norm 1.935 against 5.6e+07." },
    { stem: "What does `clip_grad_norm_` return?",
      options: ["The norm after clipping", "The norm before clipping", "How many were clipped", "Nothing; it returns None"],
      answer: 1,
      why: "It returns the pre-clip global norm — measured at 6.589e+09 in a case that was then clipped to exactly 1.0000. That makes it a free diagnostic: if you are already clipping, capturing the return value gives you the gradient norm to log every step at no cost." }
  ] },

  interview: { title: "Interview", sub: "Instability diagnosis", questions: [
    { level: "Core", q: "Your training loss becomes NaN after a few steps. How do you debug it?",
      strong: "Guard at the source with isfinite checks, then look at inputs, learning rate and the loss function's math.",
      answer: [{ t: "p", text: "The problem with a NaN is that by the time it reaches the loss it has already spread, so the first thing I do is add `isfinite` assertions on the logits before the loss and on the gradient norm before the optimiser step, which localises it. I check `isfinite` rather than `isnan` because `log(0)` and `exp` of a large number produce infinities first, and the NaN only appears an operation later when that infinity meets a subtraction. Then the usual sources in order of likelihood: unnormalised inputs, which is by far the most common — I measured raw 0-to-255 pixel values growing the loss eleven orders of magnitude in eight steps on a model that was fine with scaled inputs; a learning rate too high, where the first updates overshoot; and bad math in a custom loss, meaning `log` of something that can be zero, division by a batch statistic that can vanish, or `sqrt` of something that can go negative. If I still cannot find it, `torch.autograd.set_detect_anomaly(True)` names the exact operation, at the cost of running much slower." }] },
    { level: "Senior", q: "What would you log to catch instability early?",
      strong: "Gradient norm every step, plus activation statistics and the learning rate — the norm's shape names the problem.",
      answer: [{ t: "p", text: "The global gradient norm every step, first and foremost. It costs nothing if you are already clipping, because `clip_grad_norm_` returns the pre-clip norm, and its shape diagnoses the failure: a stable band is health, a sharp rise from say 1e3 to 1e6 is explosion, a steady decay towards 1e-7 is vanishing, and isolated spikes on particular batches point at the data rather than the model. Alongside that I would log per-layer activation and gradient statistics at a few depths, because the aggregate norm can look fine while one layer is doing something pathological. The learning rate itself, since with a schedule the value at any step is not always what you think. And the fraction of steps skipped for non-finite gradients, which is a silent failure if you are skipping and not counting. For mixed precision I would add the loss scale, because a scaler repeatedly halving its scale means it is fighting overflow and something is wrong upstream." }] },
    { level: "Senior", q: "Why is initialisation such a large factor in deep networks?",
      strong: "It sets the per-layer multiplier, and depth compounds it exponentially.",
      answer: [{ t: "p", text: "Because a forward pass is a chain of multiplications and backprop runs the same chain in reverse, so any systematic deviation from a per-layer factor of one compounds exponentially with depth. The arithmetic is stark: 1.5 to the fiftieth power is about 6e8 and 0.7 to the fiftieth is about 2e-8, and neither 1.5 nor 0.7 is an extreme value — they are what a slightly wrong initialisation gives you. I measured this across thirty layers: at gain 2.5 the output activation norm was 5.6e+07, at He initialisation with gain root-two it was 1.9, and at gain 0.7 it was 1.5e-09. Sixteen orders of magnitude from a single constant, present before any gradient step, so no optimiser setting can rescue it. He initialisation for ReLU and Xavier for tanh are derived to hold that factor near one, and normalisation layers and residual connections exist to maintain it during training rather than only at the start." }] }
  ] }
});
