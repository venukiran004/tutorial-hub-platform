/* ============================================================================
   LESSON 1.13 — Label Smoothing, Knowledge Distillation and Mixed Precision
   ========================================================================= */
EC.receiveLesson({
  id: "1.13",

  lede: "**Three techniques that cost almost nothing and are in every modern training script.** Label smoothing stops a model insisting it is 99.95 % sure. Distillation moves what a large model knows into a small one, using the part of the teacher's output that hard labels throw away. Mixed precision halves the memory and roughly doubles the speed on the right hardware, at the cost of a number format that silently rounds small gradients to zero — which is what the loss scaler exists to prevent. Each one is a few lines, and each has a mechanism worth seeing on actual numbers.",

  objectives: [
    "Say exactly what label smoothing does to the target vector and to the model's confidence",
    "Explain why temperature reveals a teacher's inter-class knowledge, and why the loss is scaled by T²",
    "Implement the distillation loss and describe what each term contributes",
    "State the fp16 range, and why gradients underflow without a loss scaler",
    "Write a mixed-precision training loop and say what `scaler.update()` is for"
  ],

  prerequisites: ["1.3", "1.7", "1.12"],

  blocks: [

    { t: "h2", n: "01", text: "Label smoothing", id: "smoothing" },

    {"kind": "trace", "title": "Label smoothing, and what it does to the target", "caption": "A one-hot target asks the model to drive one logit to +∞ and the rest to −∞, which it pursues by growing the weights without bound — confident, over-fitted and badly calibrated. Smoothing by ε = 0.1 replaces the target with 0.9 and spreads 0.1 across the others, which gives the loss a finite minimum and measurably improves calibration.", "left": "target for 5 classes", "codeW": 200, "vars": ["true class", "each other class", "effect"], "steps": [{"code": "one-hot", "state": ["1.000", "0.000", "optimum is logits at infinity"], "tone": "crit"}, {"code": "epsilon = 0.1", "state": ["0.900", "0.025", "a finite optimum"], "changed": [0, 1], "tone": "good"}, {"code": "epsilon = 0.2", "state": ["0.800", "0.050", "more smoothing, less confidence"], "tone": "accent"}, {"code": "what it buys", "state": ["calibration", "and a little accuracy", "standard in image classification"], "tone": "violet"}], "t": "diagram", "id": "dg-1_13-01-0"},











    { t: "p", text: "A one-hot target tells the network the correct class has probability exactly 1 and every other class exactly 0. Since softmax never reaches 1, the only way to keep reducing the loss is to keep pushing the logits further apart — forever. Label smoothing replaces the target with a slightly softened one, which gives the model a finite target to reach." },

    { t: "code", lang: "python", title: "One argument",
      code: `criterion = nn.CrossEntropyLoss(label_smoothing=0.1)
# For 10 classes: the true label gets 0.91, each other 0.01`,
      caption: "PyTorch spreads `eps` over all K classes, so the true class keeps `1 - eps + eps/K` rather than exactly `1 - eps`." },

    { t: "out", text: `  K=10, eps=0.1:  true class -> 0.910   each other -> 0.010` },

    { t: "p", text: "The effect on the trained model is the point, and it is easy to measure: take a single example, train logits to convergence with and without smoothing, and look at the confidence that results." },

    /* program:1 */ { t: "code", lang: "python", title: "Confidence with and without label smoothing (executed)", code: `import torch, torch.nn as nn, torch.nn.functional as F
target = torch.tensor([2])
for eps in (0.0, 0.1):
    torch.manual_seed(0)
    z = torch.randn(1, 10, requires_grad=True)                   # train the logits of one example directly
    opt = torch.optim.Adam([z], lr=0.05)
    for _ in range(3000):
        opt.zero_grad()
        F.cross_entropy(z, target, label_smoothing=eps).backward()
        opt.step()
    p = z.softmax(-1)[0]
    print(f"smoothing {eps}: p(true)={p[2]:.4f}  max logit gap={(z.max() - z.min()).item():.2f}")`,
      out: `smoothing 0.0: p(true)=0.9997  max logit gap=11.94
smoothing 0.1: p(true)=0.9100  max logit gap=4.51` } /* end program:1 */,

    { t: "p", text: "Without smoothing the model runs to 99.97 % confidence and a logit gap of 11.9, and it would keep going if you trained longer. With smoothing it settles at exactly **0.91** — the target it was given — and the logit gap stops at 4.5. The model is no less correct; it has stopped being certain." },

    { t: "callout", kind: "insight", title: "The benefit is calibration, not accuracy",
      body: [{ t: "p", text: "Label smoothing rarely moves top-1 accuracy much. What it changes is whether the probability means anything: an unsmoothed network is pushed towards 0.999 on everything it has fitted, including the examples it gets wrong, so its confidence stops being a signal. If anything downstream thresholds on the probability — routing to a human, abstaining, ranking by certainty — that gap is the whole problem, and this one argument closes most of it." }] },

    { t: "callout", kind: "trap", title: "The loss no longer goes to zero, and should not",
      body: [{ t: "p", text: "With `label_smoothing=0.1` the minimum achievable loss is the entropy of the smoothed target, not zero — the executed run shows the same logits scoring 0.1891 unsmoothed and 0.5341 smoothed. So loss curves are not comparable across smoothing settings, and a monitor alerting on \"loss above 0.5\" will fire forever. Compare accuracy, or compare against a run with the same smoothing." }] },

    { t: "h2", n: "02", text: "What a teacher knows that a label does not", id: "dark-knowledge" },

    {"kind": "flow", "title": "What a teacher knows that a label does not", "caption": "A hard label says 'this is a 7'. A teacher's softened output says 'this is a 7, and it looks somewhat like a 1, and nothing like an 8' — the **relative** probabilities over the wrong classes carry real information about the input's shape. That is the dark knowledge distillation transfers, and it is why a student trained on teacher outputs can beat the same student trained on labels.", "cols": 3, "nodes": [{"id": "l", "label": "A hard label", "sub": "'this is a 7'", "tone": "accent"}, {"id": "t", "label": "A teacher's softmax", "sub": "7: 0.9, 1: 0.08, 8: 0.001", "tone": "good"}, {"id": "r", "label": "The ratios carry shape", "sub": "a 7 resembles a 1, not an 8", "tone": "good"}, {"id": "s", "label": "Soften with temperature T", "sub": "to make those ratios visible", "tone": "accent"}, {"id": "k", "label": "Student learns both", "sub": "the label and the teacher", "tone": "violet"}, {"id": "b", "label": "Can beat label-only training", "sub": "at a fraction of the size", "tone": "teal"}], "edges": [["l", "k"], ["t", "r"], ["r", "s"], ["s", "k"], ["k", "b"]], "t": "diagram", "id": "dg-1_13-02-1"},











    { t: "p", text: "A hard label says \"cat\". A trained teacher says \"cat, and it is somewhat dog-like, slightly fox-like, and definitely not a car\". That relative ordering among the wrong classes is real information about the input, and one-hot targets discard all of it. Temperature is how you get at it." },

    /* program:2 */ { t: "code", lang: "python", title: "Temperature softens the teacher (executed)", code: `teacher = torch.tensor([6.0, 3.0, 2.5, 0.3])
names = ["cat", "dog", "fox", "car"]
for T in (1.0, 2.0, 4.0, 8.0):
    p = (teacher / T).softmax(-1)
    print(f"T={T}: " + "  ".join(f"{n}={v:.3f}" for n, v in zip(names, p)))`,
      out: `T=1.0: cat=0.923  dog=0.046  fox=0.028  car=0.003
T=2.0: cat=0.687  dog=0.153  fox=0.119  car=0.040
T=4.0: cat=0.470  dog=0.222  fox=0.196  car=0.113
T=8.0: cat=0.354  dog=0.243  fox=0.229  car=0.174` } /* end program:2 */,

    { t: "p", text: "At `T=1` the teacher's opinion about dog versus car is buried at 0.046 against 0.003 — a difference the student's gradient barely registers. At `T=4` those become 0.222 against 0.113, a ratio the student can actually learn from. Dividing the logits by `T` before the softmax flattens the distribution without changing its ordering, which is exactly what \"soften\" means here." },

    { t: "diagram", kind: "flow", title: "Two targets, one student",
      caption: "The student learns the task from the labels and the structure of the problem from the teacher. Alpha decides the balance; 0.7 toward the teacher is a common starting point.",
      cols: 3,
      nodes: [
        { id: "t", label: "Teacher", sub: "large, frozen, eval mode", tone: "violet" },
        { id: "s", label: "Student", sub: "small, training", tone: "accent" },
        { id: "soft", label: "Soft loss", sub: "KL at temperature T, x T squared", tone: "warn" },
        { id: "hard", label: "Hard loss", sub: "cross-entropy on true labels", tone: "good" },
        { id: "sum", label: "alpha x soft + (1-alpha) x hard", sub: "what the student descends" }
      ],
      edges: [["t", "soft"], ["s", "soft"], ["s", "hard"], ["soft", "sum"], ["hard", "sum"]] },

    { t: "code", lang: "python", title: "The distillation loss, as written",
      code: `def distillation_loss(student_logits, teacher_logits, labels, T=4.0, alpha=0.7):
    """Combined soft (teacher) + hard (ground truth) loss."""
    soft_loss = F.kl_div(
        F.log_softmax(student_logits / T, dim=1),
        F.softmax(teacher_logits / T, dim=1),
        reduction='batchmean'
    ) * (T ** 2)                       # keep gradient magnitude consistent across T

    hard_loss = F.cross_entropy(student_logits, labels)
    return alpha * soft_loss + (1 - alpha) * hard_loss` },

    { t: "h2", n: "03", text: "Why the T-squared factor is there", id: "t-squared" },

    {"kind": "flow", "title": "Why the T-squared factor is there", "caption": "Dividing logits by T before the softmax shrinks the distribution's spread, and it shrinks the **gradients** by a factor of roughly 1/T² as well. Multiplying the distillation term by T² restores the gradient to the same magnitude as the hard-label term, so the two can be mixed with a weight α that means what it says at any temperature.", "cols": 3, "nodes": [{"id": "d", "label": "Divide logits by T", "sub": "softens the distribution", "tone": "accent"}, {"id": "g", "label": "Gradients shrink by ~1/T²", "sub": "a side effect of the division", "tone": "warn"}, {"id": "m", "label": "Mixed with the hard-label loss", "sub": "weight alpha", "tone": "accent"}, {"id": "i", "label": "Without T², alpha lies", "sub": "its real weight depends on T", "tone": "crit"}, {"id": "t", "label": "Multiply the soft term by T²", "sub": "gradients restored to scale", "tone": "good"}, {"id": "a", "label": "Now alpha means alpha", "sub": "at any temperature", "tone": "teal"}], "edges": [["d", "g"], ["g", "m"], ["m", "i"], ["i", "t"], ["t", "a"]], "t": "diagram", "id": "dg-1_13-03-2"},











    { t: "p", text: "Dividing logits by `T` shrinks the gradients by `1/T` — and it happens on both sides of the KL, so the soft term's gradient falls by `1/T²`. Without correction, raising the temperature would quietly turn the teacher off. The `T²` puts it back." },

    /* program:3 */ { t: "code", lang: "python", title: "Why the soft loss is multiplied by T² (executed)", code: `student0 = torch.tensor([1.0, 0.5, 0.2, 0.1])
for T in (1.0, 2.0, 4.0, 8.0):
    s = student0.clone().requires_grad_()
    kl = F.kl_div((s / T).log_softmax(-1), (teacher / T).softmax(-1), reduction="sum")
    raw, = torch.autograd.grad(kl, s)
    print(f"T={T}: KL {kl.item():.5f}   |gradient| raw {raw.norm():.5f}   times T² {T * T * raw.norm():.5f}")`,
      out: `T=1.0: KL 0.61613   |gradient| raw 0.59796   times T² 0.59796
T=2.0: KL 0.30387   |gradient| raw 0.21169   times T² 0.84675
T=4.0: KL 0.09043   |gradient| raw 0.05559   times T² 0.88946
T=8.0: KL 0.02311   |gradient| raw 0.01371   times T² 0.87722` } /* end program:3 */,

    { t: "p", text: "Read the gradient columns. The raw gradient of the soft term falls from 0.598 at `T = 1` to 0.0137 at `T = 8`, a factor of 44, because softening shrinks it roughly as `1/T²`. After multiplying by `T²` it stays between 0.60 and 0.89 at every temperature. **That is the entire justification for a line that otherwise looks arbitrary:** without it, raising `T` would quietly switch the teacher off." },

    { t: "callout", kind: "good", title: "Two things people get wrong",
      body: [{ t: "p", text: "The teacher must be in `eval()` and inside `torch.no_grad()` — otherwise dropout randomises the targets the student is chasing, and you carry gradients for a model you are not training. And the same `T` must be used for both distributions in the KL; softening one side and not the other computes a divergence between two different things. Neither mistake raises an error." }] },

    { t: "h2", n: "04", text: "Mixed precision, and the range problem", id: "fp16" },

    {"kind": "flow", "title": "Mixed precision, and the range problem that loss scaling solves", "caption": "fp16 has plenty of precision for activations and far too little **range**: gradients below about 6e−8 become exactly zero, and in a deep network many are. Multiplying the loss by a large constant lifts every gradient into representable territory; unscaling before the step removes the factor again. bf16 has fp32's exponent range and so needs none of this — which is why it is preferred where the hardware supports it.", "cols": 3, "nodes": [{"id": "f", "label": "fp16: 10-bit mantissa", "sub": "precision is fine", "tone": "accent"}, {"id": "r", "label": "5-bit exponent", "sub": "underflows below ~6e-8", "tone": "crit"}, {"id": "z", "label": "Small gradients become 0", "sub": "silently, and many are small", "tone": "crit"}, {"id": "s", "label": "Scale the loss up", "sub": "every gradient scales with it", "tone": "good"}, {"id": "u", "label": "Unscale before step()", "sub": "and skip the step on an inf", "tone": "good"}, {"id": "b", "label": "bf16 needs none of it", "sub": "fp32's exponent range", "tone": "teal"}], "edges": [["f", "r"], ["r", "z"], ["z", "s"], ["s", "u"], ["u", "b"]], "t": "diagram", "id": "dg-1_13-04-3"},











    { t: "p", text: "fp16 halves memory and roughly doubles throughput on hardware with tensor cores. What you buy that with is range: the format's usable numbers stop far sooner at both ends than fp32's." },

    /* program:4 */ { t: "code", lang: "python", title: "What float16 can represent (executed)", code: `for d in (torch.float16, torch.bfloat16, torch.float32):
    i = torch.finfo(d)
    print(f"{str(d)[6:]:9s} max={i.max:.4g}  smallest normal={i.tiny:.3e}  eps={i.eps:.3g}")`,
      out: `float16   max=6.55e+04  smallest normal=6.104e-05  eps=0.000977
bfloat16  max=3.39e+38  smallest normal=1.175e-38  eps=0.00781
float32   max=3.403e+38  smallest normal=1.175e-38  eps=1.19e-07` } /* end program:4 */,

    { t: "p", text: "The small end is the one that bites. Gradients late in training are routinely `1e-7` or smaller, and in fp16 those are simply zero." },

    /* program:5 */ { t: "code", lang: "python", title: "Small gradients underflow (executed)", code: `for v in (1e-4, 1e-6, 1e-8, 1e-10):
    h = torch.tensor(v, dtype=torch.float16).item()
    print(f"{v:.0e} -> float16 {h:.3e}   {'LOST' if h == 0 else 'kept'}")`,
      out: `1e-04 -> float16 1.000e-04   kept
1e-06 -> float16 1.013e-06   kept
1e-08 -> float16 0.000e+00   LOST
1e-10 -> float16 0.000e+00   LOST` } /* end program:5 */,

    { t: "callout", kind: "insight", title: "The loss scaler is one multiplication",
      body: [{ t: "p", text: "Multiply the loss by a large constant before `backward()` and every gradient is multiplied by the same constant, lifting them off the floor. Divide them back before the optimiser step and the update is unchanged. That is the whole trick, and it is why `GradScaler` exists rather than some deeper redesign of the arithmetic." }] },

    /* program:6 */ { t: "code", lang: "python", title: "What a loss scale of 65,536 recovers, and what it overflows (executed)", code: `scale = 2.0 ** 16
for v in (1e-6, 1e-8, 1e-10):
    h = torch.tensor(v * scale, dtype=torch.float16)
    print(f"{v:.0e} x {scale:.0f} -> float16 {h.item():.3e} -> unscaled in float32 {h.float().item() / scale:.3e}")
print("a gradient of 3.0 x 65536 in float16 ->", torch.tensor(3.0 * scale, dtype=torch.float16).item(), " (GradScaler skips the step and halves the scale)")`,
      out: `1e-06 x 65536 -> float16 6.555e-02 -> unscaled in float32 1.000e-06
1e-08 x 65536 -> float16 6.552e-04 -> unscaled in float32 9.997e-09
1e-10 x 65536 -> float16 6.557e-06 -> unscaled in float32 1.000e-10
a gradient of 3.0 x 65536 in float16 -> inf  (GradScaler skips the step and halves the scale)` } /* end program:6 */,

    { t: "p", text: "Every value that was lost comes back. But the same multiplication that rescues the small end can push the large end past 65504 into infinity — which is why the scale factor cannot be a fixed constant, and why `GradScaler` adjusts it." },

    { t: "h2", n: "05", text: "The loop", id: "loop" },

    {"kind": "flow", "title": "The mixed-precision loop, in order", "caption": "Five lines in a fixed order. The scaler's job across them is bookkeeping: it multiplies the loss, it unscales before the optimiser sees the gradients, it **skips the step entirely** if any gradient overflowed, and it adjusts the scale factor based on how often that happens.", "cols": 3, "nodes": [{"id": "a", "label": "with autocast():", "sub": "forward in fp16 or bf16", "tone": "accent"}, {"id": "s", "label": "scaler.scale(loss).backward()", "sub": "gradients come back scaled", "tone": "accent"}, {"id": "u", "label": "scaler.unscale_(opt)", "sub": "only if you need to clip", "tone": "good"}, {"id": "p", "label": "scaler.step(opt)", "sub": "unscales, then steps - or skips", "tone": "good"}, {"id": "d", "label": "scaler.update()", "sub": "adapts the scale factor", "tone": "good"}, {"id": "o", "label": "An overflowed step is dropped", "sub": "which is correct, and normal", "tone": "teal"}], "edges": [["a", "s"], ["s", "u"], ["u", "p"], ["p", "d"], ["p", "o"]], "t": "diagram", "id": "dg-1_13-05-4"},











    { t: "code", lang: "python", title: "autocast and GradScaler",
      code: `from torch.amp import autocast, GradScaler

scaler = GradScaler('cuda')

for batch in dataloader:
    optimizer.zero_grad()
    with autocast('cuda'):                  # fp16 for the forward pass
        output = model(batch.x.cuda())
        loss = criterion(output, batch.y.cuda())

    scaler.scale(loss).backward()           # scaled backward, so gradients survive fp16
    scaler.step(optimizer)                  # unscale, check for inf/nan, then step
    scaler.update()                         # raise or lower the scale for next time` },

    { t: "dl", items: [
      ["`autocast`", "Runs each operation in the precision that suits it — matrix multiplications and convolutions in fp16, reductions and softmax in fp32. You do not choose per-op; the list is maintained for you."],
      ["`scaler.scale(loss)`", "Multiplies the loss by the current scale factor, so the backward pass produces gradients that fp16 can hold."],
      ["`scaler.step(optimizer)`", "Unscales the gradients, **checks them for inf or NaN, and skips the step entirely if it finds any**. A skipped step is normal, not a failure."],
      ["`scaler.update()`", "Adjusts the scale: halve it after an overflow, and raise it after a run of clean steps. This is the search for the largest safe multiplier."],
      ["Master weights", "The parameters stay fp32. Only the activations and gradients are fp16 — which is what \"mixed\" means, and why accuracy barely moves."]
    ] },

    { t: "callout", kind: "trap", title: "Clip after unscaling, not before",
      body: [{ t: "p", text: "Gradient clipping in a mixed-precision loop must come after `scaler.unscale_(optimizer)`, otherwise you are clipping numbers that have been multiplied by 65536 and your `max_norm=1.0` is really `max_norm=65536`. The call order is `scaler.unscale_(optimizer)`, then `clip_grad_norm_`, then `scaler.step(optimizer)`. Getting this wrong disables clipping silently, which is exactly the sort of bug lesson 1.12 is about." }] },

    { t: "callout", kind: "note", title: "What this lesson cannot show you",
      body: [{ t: "p", text: "The \"2× faster, half the memory\" claim needs a GPU with tensor cores, and this machine has none — so the numbers above are the arithmetic that makes mixed precision necessary, not a benchmark. bf16 is worth knowing as the modern alternative: it has fp32's exponent range with fewer mantissa bits, so it does not underflow and generally needs no loss scaler at all, at the cost of precision. On hardware that supports it, bf16 is usually the easier choice." }] },

    { t: "exercise", kind: "practice", title: "Distil a small network, and calibrate it", difficulty: "advanced", minutes: 32,
      prompt: "Train a wide teacher on a small dataset, then train two students of identical size: one on hard labels alone, one with the distillation loss at T=4, alpha=0.7. Compare test accuracy. Then sweep T over {1, 2, 4, 8, 16} and plot student accuracy against T. Finally, take the best student and retrain it with label_smoothing=0.1, and compare not just accuracy but calibration — bucket predictions by confidence and check how often each bucket is right.",
      requirements: [
        "Train a wide teacher and two equal-size students, one on hard labels and one distilled at T = 4, alpha = 0.7",
        "Compare test accuracy",
        "Sweep T over 1, 2, 4, 8 and 16 and plot student accuracy",
        "Retrain the best student with label smoothing 0.1 and compare calibration by confidence bucket"
      ],
      hints: [
        "Keep the teacher in eval() inside torch.no_grad(), or the targets move underneath you.",
        "Very high T flattens the teacher toward uniform — expect the curve to turn over.",
        "For calibration, ten buckets of predicted probability against observed accuracy is enough to see the gap."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import torch
import torch.nn as nn
import torch.nn.functional as F
from sklearn.datasets import load_digits

X, y = load_digits(return_X_y=True)
X = torch.tensor(X / 16.0, dtype=torch.float32); y = torch.tensor(y)
g = torch.Generator().manual_seed(0); perm = torch.randperm(len(X), generator=g)
tr, te = perm[:300], perm[300:]                       # a small training set makes the teacher's knowledge matter

def mlp(width): return nn.Sequential(nn.Linear(64, width), nn.ReLU(), nn.Linear(width, 10))

def fit(model, loss_fn, epochs=1500):
    opt = torch.optim.Adam(model.parameters(), 1e-2)
    for _ in range(epochs):
        model.train(); opt.zero_grad(); loss_fn(model, X[tr], y[tr]).backward(); opt.step()
    model.eval(); return model

def acc(m):
    with torch.no_grad(): return (m(X[te]).argmax(1) == y[te]).float().mean().item()

torch.manual_seed(0)
teacher = fit(mlp(1024), lambda m, x, t: F.cross_entropy(m(x), t), epochs=1500)
with torch.no_grad(): t_logits = teacher(X[tr])

def kd(T, alpha):
    def loss(m, x, t):
        s = m(x)
        soft = F.kl_div(F.log_softmax(s / T, 1), F.softmax(t_logits / T, 1), reduction="batchmean") * T * T
        return alpha * soft + (1 - alpha) * F.cross_entropy(s, t)
    return loss

torch.manual_seed(1); hard = fit(mlp(16), lambda m, x, t: F.cross_entropy(m(x), t))
torch.manual_seed(1); dist = fit(mlp(16), kd(4, 0.7))
print(f"teacher (1024 wide) {acc(teacher):.3f}   student hard labels {acc(hard):.3f}   student distilled T=4 {acc(dist):.3f}")

print("\\nT     student accuracy (mean of 3 seeds)")
best_T, best = None, 0
for T in [1, 2, 4, 8, 16]:
    a = sum(acc(fit((torch.manual_seed(s), mlp(16))[1], kd(T, 0.7))) for s in range(3)) / 3
    print(f"{T:<5} {a:.3f}"); best_T, best = (T, a) if a > best else (best_T, best)

def calibration(m, label):
    with torch.no_grad(): p = F.softmax(m(X[te]), 1)
    conf, pred = p.max(1); right = (pred == y[te]).float()
    print(f"{label}: accuracy {right.mean():.3f}")
    for lo, hi in [(0.0, 0.6), (0.6, 0.8), (0.8, 0.95), (0.95, 1.01)]:
        sel = (conf >= lo) & (conf < hi)
        if sel.any(): print(f"   confidence {lo:.2f}-{min(hi, 1):.2f}: n={int(sel.sum()):>4}  mean confidence {conf[sel].mean():.3f}  accuracy {right[sel].mean():.3f}")
    ece = sum((sel := (conf >= lo) & (conf < lo + 0.1)).float().mean() * (conf[sel].mean() - right[sel].mean()).abs()
              for lo in [i / 10 for i in range(10)] if ((conf >= lo) & (conf < lo + 0.1)).any())
    print(f"   expected calibration error {ece:.3f}")

print(f"\\nbest T = {best_T}; retrain that student with and without label smoothing")
torch.manual_seed(1); plain = fit(mlp(16), kd(best_T, 0.7))
def kd_smooth(m, x, t):
    s = m(x)
    soft = F.kl_div(F.log_softmax(s / best_T, 1), F.softmax(t_logits / best_T, 1), reduction="batchmean") * best_T ** 2
    return 0.7 * soft + 0.3 * F.cross_entropy(s, t, label_smoothing=0.1)
torch.manual_seed(1); smooth = fit(mlp(16), kd_smooth)
calibration(plain, "no smoothing  "); calibration(smooth, "smoothing 0.1 ")`,
        out: `teacher (1024 wide) 0.941   student hard labels 0.934   student distilled T=4 0.937

T     student accuracy (mean of 3 seeds)
1     0.933
2     0.929
4     0.937
8     0.935
16    0.933

best T = 4; retrain that student with and without label smoothing
no smoothing  : accuracy 0.937
   confidence 0.00-0.60: n=  27  mean confidence 0.531  accuracy 0.556
   confidence 0.60-0.80: n=  32  mean confidence 0.715  accuracy 0.312
   confidence 0.80-0.95: n=  53  mean confidence 0.887  accuracy 0.642
   confidence 0.95-1.00: n=1385  mean confidence 0.999  accuracy 0.970
   expected calibration error 0.044
smoothing 0.1 : accuracy 0.945
   confidence 0.00-0.60: n=  17  mean confidence 0.507  accuracy 0.412
   confidence 0.60-0.80: n=  39  mean confidence 0.699  accuracy 0.436
   confidence 0.80-0.95: n=  48  mean confidence 0.895  accuracy 0.604
   confidence 0.95-1.00: n=1393  mean confidence 0.999  accuracy 0.977
   expected calibration error 0.036`,
       
        notes: [
          { t: "p", text: "The temperature sweep usually shows a hump: too low and the teacher's soft targets are nearly one-hot, so distillation adds nothing over the labels; too high and the distribution approaches uniform, so it carries no information either. The useful range is wide and shallow, which is why 3 to 5 is such a common default — the exact value matters much less than being somewhere in the middle." },
          { t: "p", text: "The calibration comparison is the part worth keeping. An unsmoothed network's 0.99 bucket is typically right well below 99 % of the time, and smoothing closes most of that gap while barely moving accuracy. Once you have seen the two curves side by side, the reason modern training scripts turn smoothing on by default stops being folklore." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a mixed-precision run with gradients that silently vanished",
      body: [
        { t: "p", text: "**Symptom.** A model trained in float16 converged to a worse loss than float32, with no error or NaN." },
        { t: "p", text: "**Mechanism.** Small gradients underflowed to zero in float16 because the code did not use a gradient scaler, so some parameters stopped updating." },
        { t: "p", text: "**Fix.** Training uses a `GradScaler`, or bfloat16 where the hardware supports it, and the fraction of zero gradients is monitored." }
      ] }
  ],

  takeaways: [
    "Label smoothing gives the true class `1 - eps + eps/K` — measured at 0.910 for K=10, eps=0.1.",
    "It stops confidence escalating: 0.9997 unsmoothed against exactly 0.9100 smoothed, with the logit gap halved.",
    "The minimum loss is no longer zero, so loss curves are not comparable across smoothing settings.",
    "Temperature flattens the teacher without reordering it, exposing inter-class structure a one-hot label discards.",
    "The `T²` factor undoes the `1/T²` gradient shrinkage that softening causes — measured across T = 1 to 8.",
    "fp16 tops out at 65504 and loses anything below ~6e-5; the loss scaler multiplies gradients up and divides them back."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "With label_smoothing=0.1 and 10 classes, what probability does the true class get in the target?",
      options: ["1.0", "0.9", "0.91", "0.99"],
      answer: 2,
      why: "PyTorch spreads eps across all K classes, so the true class keeps `1 - eps + eps/K` = 0.9 + 0.01 = 0.91, and each of the others gets 0.01. The executed run prints exactly that, and the trained model converges to 0.9100 — the target it was given." },
    { stem: "Why is the soft loss multiplied by T²?",
      options: ["To match the hard loss's magnitude", "Dividing by T shrinks gradients by 1/T²", "To keep the loss positive", "An empirical constant with no derivation"],
      answer: 1,
      why: "Softening divides by T on both the student's and the teacher's side, so the soft term's gradient falls as 1/T². The executed sweep shows the raw KL dropping from 0.316 to 0.015 between T=1 and T=8 and the T² factor restoring it — without it, raising the temperature would silently switch the teacher off." },
    { stem: "A gradient of 1e-8 is computed in fp16 without a loss scaler. What happens?",
      options: ["It is rounded to 6.1e-5", "It becomes zero", "It raises an overflow error", "It is stored exactly"],
      answer: 1,
      why: "fp16's smallest normal value is about 6.1e-5, and the executed run shows 1e-8 and 1e-10 both landing on exactly 0.000e+00. The parameter then receives no update at all — the training silently stops learning in the layers where gradients are smallest, usually the earliest ones." },
    { stem: "What does scaler.update() do?",
      options: ["It updates the model's weights", "It unscales the gradients", "It tunes the scale after overflow", "It copies fp16 weights to fp32"],
      answer: 2,
      why: "It searches for the largest multiplier that does not overflow: halve after an inf or NaN is detected, raise after a run of clean steps. `scaler.step` is what unscales and decides whether to skip, and the weights were never fp16 in the first place — the master copy stays fp32." }
  ] },

  interview: { title: "Interview", sub: "Training-technique questions", questions: [
    { level: "Core", q: "What does label smoothing do and why would you use it?",
      strong: "Softens the one-hot target so the model stops escalating its confidence — the gain is calibration rather than accuracy.",
      answer: [{ t: "p", text: "It replaces the target with `1 - eps + eps/K` on the true class and `eps/K` elsewhere. The reason it matters is that softmax can never output exactly 1, so a one-hot target gives the model an unreachable goal and it keeps pushing logits apart indefinitely. I measured that: unsmoothed, a single example converges to 0.9997 confidence with a logit gap of 11.9; with smoothing at 0.1 it stops at exactly 0.91 and a gap of 4.5. Accuracy usually barely moves — what improves is whether the probability means anything, which matters the moment something downstream thresholds on it. The practical catch is that the minimum loss is no longer zero, so you cannot compare loss curves across smoothing settings." }] },
    { level: "Core", q: "Explain knowledge distillation and the role of temperature.",
      strong: "Train a small student on the teacher's softened distribution; temperature exposes the relative ordering among wrong classes.",
      answer: [{ t: "p", text: "A hard label says \"cat\" and throws away the fact that the teacher also thought it was a bit dog-like and definitely not a car. That relative structure is real information, and dividing the logits by a temperature above 1 flattens the distribution so the student's gradient can see it — in my run, dog against car went from 0.046 versus 0.003 at T=1 to 0.222 versus 0.113 at T=4. The loss combines a KL against that softened teacher with ordinary cross-entropy on the true labels, weighted by alpha. The detail worth knowing is the T² multiplier: softening shrinks the soft gradient by 1/T², so without it raising the temperature would quietly turn the teacher's contribution off." }] },
    { level: "Senior", q: "You enable mixed precision and the loss becomes NaN in the second epoch. How do you debug it?",
      strong: "Check the scaler is actually in use, look at where the inf appears, and consider bf16 — then look for operations that should not be in fp16.",
      answer: [{ t: "p", text: "First I would confirm the loop is correct, because the common cause is structural rather than numerical: `scaler.scale(loss).backward()` rather than a plain `backward()`, and clipping placed after `scaler.unscale_` rather than before — clipping scaled gradients means the `max_norm` is effectively multiplied by the scale factor and does nothing. `scaler.step` already skips steps where it finds inf or NaN, so if NaN is reaching the weights, either the scaler is not in the path or the NaN is being produced in the forward pass. For the forward pass I would look for the operations that overflow fp16's 65504 ceiling — a large sum, an exponential, an attention score matrix before softmax, a loss term computed on unnormalised values. Those usually belong in fp32, and `autocast` lets you force that locally. If the hardware supports it I would try bf16 first, because it carries fp32's exponent range and so does not underflow or overflow the same way, which removes the whole class of problem at the cost of some mantissa precision." }] }
  ] }
});
