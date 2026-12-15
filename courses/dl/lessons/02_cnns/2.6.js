/* ============================================================================
   LESSON 2.6 — Data Augmentation
   Transform behaviour, MixUp/CutMix arithmetic and TTA are all executed in
   d26.py.
   ========================================================================= */
EC.receiveLesson({
  id: "2.6",

  lede: "**Augmentation is the cheapest regularisation there is: you tell the model which changes to an image should not change its answer.** Flip a cat and it is still a cat, so a horizontally flipped training image is a free extra example — and a model that has seen both cannot latch onto left-versus-right as a feature. The whole discipline is deciding which transformations preserve your labels, and that answer is different for photographs, X-rays, satellite tiles and pictures of text.",

  objectives: [
    "Build a standard augmentation pipeline and explain what each transform buys",
    "State why augmentation applies to training data only, and verify it",
    "Compute MixUp and CutMix targets, including where lambda comes from",
    "Choose augmentations by asking what preserves the label in your domain",
    "Apply test-time augmentation and describe its cost"
  ],

  prerequisites: ["2.5", "1.9"],

  blocks: [

    { t: "h2", n: "01", text: "The standard pipeline", id: "pipeline" },

    {"kind": "flow", "title": "The standard augmentation pipeline, in order", "caption": "Order matters for two reasons. Geometric transforms come first because they are defined on the image; normalisation comes **last** because it must see the final pixel values; and the tensor conversion sits between them. Random erasing is applied after normalisation on purpose — it erases to the normalised mean, which is zero.", "cols": 3, "nodes": [{"id": "c", "label": "RandomResizedCrop", "sub": "scale and aspect jitter", "tone": "accent"}, {"id": "f", "label": "RandomHorizontalFlip", "sub": "if the label survives it", "tone": "accent"}, {"id": "j", "label": "ColorJitter", "sub": "brightness, contrast, saturation", "tone": "accent"}, {"id": "t", "label": "ToTensor", "sub": "HWC uint8 -> CHW float in [0,1]", "tone": "good"}, {"id": "n", "label": "Normalise", "sub": "the dataset's mean and sd: last", "tone": "good"}, {"id": "e", "label": "RandomErasing", "sub": "after normalising, so it erases to 0", "tone": "teal"}], "edges": [["c", "f"], ["f", "j"], ["j", "t"], ["t", "n"], ["n", "e"]], "t": "diagram", "id": "dg-2_6-01-0"},









    { t: "code", lang: "python", title: "What almost every vision project starts with",
      code: `import torchvision.transforms as T

train_transform = T.Compose([
    T.RandomResizedCrop(224, scale=(0.8, 1.0)),
    T.RandomHorizontalFlip(p=0.5),
    T.RandomRotation(15),
    T.ColorJitter(brightness=0.2, contrast=0.2, saturation=0.2, hue=0.1),
    T.RandomAffine(degrees=0, translate=(0.1, 0.1)),
    T.ToTensor(),
    T.Normalize(mean=[0.485, 0.456, 0.406],   # ImageNet stats
                std=[0.229, 0.224, 0.225]),
])

eval_transform = T.Compose([
    T.Resize(256), T.CenterCrop(224), T.ToTensor(),
    T.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])`,
      caption: "Two pipelines, not one. The normalisation is identical in both — lesson 2.5 showed why it must match what the pretrained weights expect." },

    { t: "p", text: "Pushing the *same* image through the training pipeline five times gives five different tensors:" },

    /* program:1 */ { t: "code", lang: "python", title: "One image through the training pipeline five times (executed)", code: `import numpy as np, torch
from torchvision.transforms import v2
train_tf = v2.Compose([v2.RandomResizedCrop(224, scale=(0.3, 1.0)), v2.RandomHorizontalFlip(), v2.ColorJitter(0.4, 0.4, 0.4)])
eval_tf = v2.Compose([v2.Resize(256), v2.CenterCrop(224)])
yy, xx = torch.meshgrid(torch.linspace(0, 1, 256), torch.linspace(0, 1, 256), indexing="ij")
img = torch.stack([xx, yy, (xx * yy + 0.3 * torch.sin(12 * xx)).clamp(0, 1)])          # a smooth test image
torch.manual_seed(0)
draws = [train_tf(img) for _ in range(5)]
for i, d in enumerate(draws):
    print(f"draw {i}: {tuple(d.shape)}  mean {d.mean():.3f}  std {d.std():.3f}  mean |difference from draw 0| {(d - draws[0]).abs().mean():.3f}")`,
      out: `draw 0: (3, 224, 224)  mean 0.396  std 0.248  mean |difference from draw 0| 0.000
draw 1: (3, 224, 224)  mean 0.348  std 0.264  mean |difference from draw 0| 0.251
draw 2: (3, 224, 224)  mean 0.328  std 0.214  mean |difference from draw 0| 0.242
draw 3: (3, 224, 224)  mean 0.327  std 0.169  mean |difference from draw 0| 0.233
draw 4: (3, 224, 224)  mean 0.522  std 0.327  mean |difference from draw 0| 0.217` } /* end program:1 */,

    { t: "p", text: "The model never sees the same training image twice. With a 2,000-image dataset and 50 epochs it sees 100,000 distinct inputs, all carrying labels you already have." },

    { t: "h2", n: "02", text: "Training only — and why", id: "train-only" },

    {"kind": "flow", "title": "Augment training only, and why that is not arbitrary", "caption": "Augmentation exists to make the training distribution wider than the data. Applying it to validation makes the validation set **harder than reality**, so the number you read is not the number production will give you — and worse, it is noisy, because a different random crop each epoch means the metric moves for reasons unrelated to the model.", "cols": 3, "nodes": [{"id": "t", "label": "Train: augment", "sub": "a wider distribution than the data", "tone": "good"}, {"id": "v", "label": "Validate: deterministic", "sub": "resize and centre-crop only", "tone": "good"}, {"id": "a", "label": "Augmenting validation", "sub": "makes it harder than reality", "tone": "crit"}, {"id": "n", "label": "And noisy", "sub": "a different crop every epoch", "tone": "crit"}, {"id": "e", "label": "Early stopping then misfires", "sub": "it is reading augmentation noise", "tone": "crit"}, {"id": "s", "label": "One exception: TTA", "sub": "deliberate, averaged, at the end", "tone": "accent"}], "edges": [["t", "v"], ["a", "n"], ["n", "e"], ["v", "s"]], "t": "diagram", "id": "dg-2_6-02-1"},









    /* program:2 */ { t: "code", lang: "python", title: "Evaluation must be deterministic (executed)", code: `for name, tf in (("eval ", eval_tf), ("train", train_tf)):
    a, b, c = tf(img), tf(img), tf(img)
    print(f"three {name} passes identical: {torch.equal(a, b) and torch.equal(b, c)}")`,
      out: `three eval  passes identical: True
three train passes identical: False` } /* end program:2 */,

    { t: "callout", kind: "trap", title: "Augmenting the validation set makes your metric noise",
      body: [{ t: "p", text: "If validation images are randomly transformed, the same model scores differently on every run and you can no longer tell a real improvement from a lucky draw. Worse, a random crop can cut the object out of the frame entirely, so your validation accuracy understates the model and you tune against a corrupted signal. Evaluation must be deterministic: resize, centre crop, normalise. The one legitimate exception is test-time augmentation, covered below, where you average over several views *deliberately* and apply the same procedure every time." }] },

    { t: "h2", n: "03", text: "Which transforms preserve your label", id: "domain" },

    {"kind": "matrix", "title": "Which transforms preserve your label", "caption": "This is a question about the task, not about images in general — and getting it wrong teaches the model something false. A horizontal flip is free on a cat and destroys a digit; a rotation is free on satellite imagery and wrong on a chest X-ray, where left and right are anatomy.", "cols": ["Safe on", "Wrong on"], "rows": ["Horizontal flip", "Vertical flip", "Rotation", "Colour jitter", "Crop", "Elastic distortion"], "cells": [[{"text": "natural photographs", "tone": "good"}, {"text": "digits, text, chest X-rays", "tone": "crit"}], [{"text": "satellite, microscopy", "tone": "good"}, {"text": "anything with a ground plane", "tone": "crit"}], [{"text": "satellite, cells", "tone": "good"}, {"text": "6 and 9; anatomical sides", "tone": "crit"}], [{"text": "most object recognition", "tone": "good"}, {"text": "when colour is the label", "tone": "crit"}], [{"text": "almost everything", "tone": "good"}, {"text": "when the object can be cropped out", "tone": "warn"}], [{"text": "handwriting, medical", "tone": "good"}, {"text": "rigid objects", "tone": "warn"}]], "t": "diagram", "id": "dg-2_6-03-2"},









    { t: "p", text: "Every augmentation is an assertion about invariance. A horizontal flip says *left-right orientation carries no class information*, and that assertion is sometimes false:" },

    /* program:3 */ { t: "code", lang: "python", title: "A horizontal flip is a claim about the labels (executed)", code: `t = torch.arange(6.0).reshape(1, 2, 3)
print("original:\\n", t[0].numpy())
print("flipped :\\n", v2.functional.horizontal_flip(t)[0].numpy())`,
      out: `original:
 [[0. 1. 2.]
 [3. 4. 5.]]
flipped :
 [[2. 1. 0.]
 [5. 4. 3.]]` } /* end program:3 */,

    { t: "table", head: ["Domain", "Safe", "Harmful", "Why"],
      rows: [
        ["Natural photographs", "Flip, crop, rotate ±15°, colour jitter", "Vertical flip", "Gravity is real — upside-down dogs are rare"],
        ["Medical imaging", "Small rotations, flips", "Colour jitter, heavy contrast", "Intensity *is* the diagnostic signal"],
        ["Satellite / aerial", "All rotations, both flips", "—", "There is no canonical orientation from above"],
        ["Text in images", "Perspective, slight blur", "Horizontal flip", "Mirrored text is not text"],
        ["Digits, characters", "Small affine", "Flips, large rotation", "6 becomes 9, b becomes d"]
      ] },

    { t: "callout", kind: "mental", title: "The one question to ask",
      body: [{ t: "p", text: "Before adding any transform, ask: *would a human expert still give this image the same label?* If a radiologist would call a contrast-jittered scan a different finding, that augmentation is teaching your model something false. This question also tells you how far to push a parameter — rotation is safe at 15°, questionable at 45°, and usually wrong at 180° for anything photographed on the ground." }] },

    { t: "h2", n: "04", text: "MixUp and CutMix", id: "mixup" },

    { t: "p", text: "These go further than transforming one image: they blend two, and blend the labels by the same amount." },

    { t: "math", tex: "\\tilde{x} = \\lambda x_i + (1-\\lambda)x_j, \\qquad \\tilde{y} = \\lambda y_i + (1-\\lambda)y_j" },

    /* program:4 */ { t: "code", lang: "python", title: "MixUp blends the pixels and the labels together (executed)", code: `white, black = torch.ones(3, 4, 4), torch.zeros(3, 4, 4)
ya, yb = torch.tensor([1.0, 0, 0]), torch.tensor([0, 0, 1.0])
for lam in (0.9, 0.7, 0.5):
    x, y = lam * white + (1 - lam) * black, lam * ya + (1 - lam) * yb
    print(f"lambda={lam}: pixel value {x[0, 0, 0]:.2f}, label {[round(v, 3) for v in y.tolist()]}")`,
      out: `lambda=0.9: pixel value 0.90, label [0.9, 0.0, 0.1]
lambda=0.7: pixel value 0.70, label [0.7, 0.0, 0.3]
lambda=0.5: pixel value 0.50, label [0.5, 0.0, 0.5]` } /* end program:4 */,

    { t: "p", text: "The target is now *soft* — a distribution rather than a one-hot vector — which is why MixUp is often described as a strong regulariser: the model is explicitly forbidden from being confident about an ambiguous input. `λ` is drawn from `Beta(α, α)`, and the usual `α = 0.2` has a counter-intuitive shape:" },

    /* program:5 */ { t: "code", lang: "python", title: "What Beta(0.2, 0.2) actually draws (executed)", code: `lam = np.random.default_rng(0).beta(0.2, 0.2, 100_000)
print(f"mean {lam.mean():.3f}, share below 0.1 or above 0.9: {((lam < 0.1) | (lam > 0.9)).mean():.1%}")`,
      out: `mean 0.499, share below 0.1 or above 0.9: 67.1%` } /* end program:5 */,

    { t: "p", text: "**Two thirds of draws are above 0.9 or below 0.1**, so most batches are barely mixed and only a minority are the dramatic half-and-half blends people picture. `α < 1` puts the mass at the extremes; raising `α` towards 1 makes the mixing uniform and much more aggressive." },

    { t: "diagram", kind: "compare", title: "MixUp against CutMix",
      caption: "Both mix the label by λ. They differ in whether the mixture is per-pixel or spatial.",
      columns: [
        { title: "MixUp", tone: "accent", items: [
          "Every pixel is a weighted blend of both images",
          "Result looks like a double exposure — unnatural",
          "λ drawn from Beta(α, α)",
          "Strong on label smoothing and calibration"
        ] },
        { title: "CutMix", tone: "violet", items: [
          "A rectangular patch of image j is pasted onto image i",
          "Every pixel is a real pixel from a real image",
          "λ is derived from the patch area",
          "Also teaches localisation — the object may be occluded"
        ] }
      ] },

    /* program:6 */ { t: "code", lang: "python", title: "CutMix: the area you get is not the area you asked for (executed)", code: `H = W = 224
for lam in (0.9, 0.5):
    side = int(H * np.sqrt(1 - lam))                             # integer pixels, so the area is rounded
    print(f"target lambda={lam}: patch {side}x{side} = {side**2:,} of {H*W:,} pixels -> actual lambda {1 - side**2 / (H*W):.4f}")`,
      out: `target lambda=0.9: patch 70x70 = 4,900 of 50,176 pixels -> actual lambda 0.9023
target lambda=0.5: patch 158x158 = 24,964 of 50,176 pixels -> actual lambda 0.5025` } /* end program:6 */,

    { t: "p", text: "CutMix recomputes `λ` from the *actual* pasted area rather than using the drawn value, because integer patch dimensions never land exactly on the target. Skipping that recomputation is a real bug — it puts the label mix slightly out of step with the image mix on every batch." },

    { t: "h2", n: "05", text: "Test-time augmentation", id: "tta" },

    {"kind": "flow", "title": "Test-time augmentation: the one place augmenting evaluation is right", "caption": "Run each test image through several deterministic transforms and average the predictions. It reliably buys a small amount of accuracy for a multiple of the inference cost — so it is a decision about latency budget, not about modelling, and it must be applied identically to any baseline you compare against.", "cols": 3, "nodes": [{"id": "i", "label": "One test image", "sub": "", "tone": "violet"}, {"id": "v", "label": "n deterministic views", "sub": "original, flip, a few crops", "tone": "accent"}, {"id": "p", "label": "Predict each", "sub": "n forward passes", "tone": "accent"}, {"id": "a", "label": "Average the probabilities", "sub": "not the labels", "tone": "good"}, {"id": "g", "label": "A small, reliable gain", "sub": "often a few tenths of a point", "tone": "good"}, {"id": "c", "label": "At n times the latency", "sub": "a budget decision", "tone": "warn"}], "edges": [["i", "v"], ["v", "p"], ["p", "a"], ["a", "g"], ["g", "c"]], "t": "diagram", "id": "dg-2_6-05-3"},









    { t: "p", text: "Predict on several augmented copies of a test image and average. Five views, where one view goes wrong:" },

    /* program:7 */ { t: "code", lang: "python", title: "Test-time augmentation: vote or average (executed)", code: `logits = torch.tensor([[0.2, 1.8, 2.1], [0.1, 2.6, 2.2], [0.3, 1.0, 2.4], [0.0, 1.2, 2.0], [0.4, 1.5, 2.3]])
print("per-view predictions:", logits.argmax(1).tolist())
print("majority vote       :", logits.argmax(1).mode().values.item())
print("averaged probability:", logits.softmax(1).mean(0).argmax().item(), [round(v, 3) for v in logits.softmax(1).mean(0).tolist()])`,
      out: `per-view predictions: [2, 1, 2, 2, 2]
majority vote       : 2
averaged probability: 2 [0.079, 0.341, 0.58]` } /* end program:7 */,

    { t: "p", text: "Typically worth one to two points of accuracy, at the cost of running inference `k` times. Average the logits or probabilities rather than voting — voting throws away the confidence information that makes a single dissenting view easy to outweigh." },

    { t: "callout", kind: "tradeoff", title: "Start light and let overfitting tell you when to add more",
      body: [{ t: "p", text: "Augmentation trades training fit for generalisation, and it is possible to overdo it: a pipeline so aggressive that the training signal is destroyed gives a model that underfits everything. The practical rule is to start with flip and crop, train, and look at the gap between training and validation accuracy. A large gap means add more augmentation. No gap, with both numbers low, means you already have too much — or a capacity problem that augmentation will not fix." }] },

    { t: "exercise", kind: "practice", title: "Measure what augmentation is worth", difficulty: "intermediate", minutes: 35,
      prompt: "Take a small image dataset (2,000 training images is plenty) and train the same model four ways: no augmentation, flip plus crop, the full standard pipeline, and the full pipeline plus MixUp. For each, record training accuracy, validation accuracy and the gap. Then add test-time augmentation to the best model and measure what it adds. Finally, deliberately apply the training transform to your validation set and observe what happens to the metric's run-to-run variance.",
      requirements: [
        "Train four ways: no augmentation, flip plus crop, the full pipeline, and full plus MixUp",
        "Record training accuracy, validation accuracy and the gap",
        "Add test-time augmentation to the best model",
        "Apply the training transform to validation and measure the run-to-run variance"
      ],
      hints: [
        "Keep the number of epochs fixed across runs, or you are comparing two things at once.",
        "The train/validation *gap* is the quantity augmentation targets — watch it, not just validation accuracy.",
        "For the last part, evaluate the same fixed model three times and compare the three numbers."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import sys
import torch
import torch.nn as nn
import torch.nn.functional as F
import torchvision
import torchvision.transforms.v2 as T

DATA = sys.argv[1] if len(sys.argv) > 1 else "data"
cifar_tr = torchvision.datasets.CIFAR10(DATA, train=True, download=True)
cifar_te = torchvision.datasets.CIFAR10(DATA, train=False, download=True)
to_t = lambda ds, n: (torch.tensor(ds.data[:n]).permute(0, 3, 1, 2).float() / 255, torch.tensor(ds.targets[:n]))
Xtr, ytr = to_t(cifar_tr, 2000); Xva, yva = to_t(cifar_te, 1000)
mean, std = Xtr.mean((0, 2, 3), keepdim=True), Xtr.std((0, 2, 3), keepdim=True)
norm = lambda x: (x - mean) / std

flip_crop = T.Compose([T.RandomHorizontalFlip(), T.RandomCrop(32, padding=4)])
full = T.Compose([T.RandomHorizontalFlip(), T.RandomCrop(32, padding=4), T.ColorJitter(0.3, 0.3, 0.3), T.RandomErasing(p=0.25)])

def net():
    def blk(i, o): return [nn.Conv2d(i, o, 3, padding=1), nn.BatchNorm2d(o), nn.ReLU(), nn.MaxPool2d(2)]
    return nn.Sequential(*blk(3, 32), *blk(32, 64), *blk(64, 128), nn.AdaptiveAvgPool2d(1), nn.Flatten(), nn.Linear(128, 10))

def augment(x, tf): return torch.stack([tf(img) for img in x]) if tf else x

def evaluate(m, X, y, tf=None):
    m.eval()
    with torch.no_grad(): return (m(norm(augment(X, tf))).argmax(1) == y).float().mean().item()

def train(tf, mixup=False, epochs=80):            # augmentation needs more epochs to pay off
    torch.manual_seed(0); m = net(); opt = torch.optim.SGD(m.parameters(), 0.05, momentum=0.9, weight_decay=5e-4)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 0.05, total_steps=epochs * 32)
    for _ in range(epochs):
        m.train(); perm = torch.randperm(2000)
        for i in range(0, 2000, 64):
            x, y = augment(Xtr[perm[i:i + 64]], tf), ytr[perm[i:i + 64]]
            if mixup:
                lam = torch.distributions.Beta(0.2, 0.2).sample().item(); j = torch.randperm(len(x))
                out = m(norm(lam * x + (1 - lam) * x[j])); loss = lam * F.cross_entropy(out, y) + (1 - lam) * F.cross_entropy(out, y[j])
            else: loss = F.cross_entropy(m(norm(x)), y)
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
    return m

print("pipeline              train acc  val acc  gap")
models = {}
for name, tf, mix in [("none", None, False), ("flip + crop", flip_crop, False), ("full", full, False), ("full + MixUp", full, True)]:
    m = train(tf, mix); models[name] = m
    tr_acc, va_acc = evaluate(m, Xtr, ytr), evaluate(m, Xva, yva)
    print(f"{name:<21} {tr_acc:9.3f}  {va_acc:7.3f}  {tr_acc - va_acc:+.3f}")

best = max(models, key=lambda k: evaluate(models[k], Xva, yva)); m = models[best]; m.eval()
with torch.no_grad():
    p = F.softmax(m(norm(Xva)), 1) + F.softmax(m(norm(Xva.flip(3))), 1)            # TTA: original + horizontal flip
print(f"\\nbest ({best}) without TTA {evaluate(m, Xva, yva):.3f}, with flip TTA {(p.argmax(1) == yva).float().mean():.3f}")

runs = [evaluate(m, Xva, yva, full) for _ in range(5)]
print("validation with the TRAINING transform, 5 evaluations of the same model: " + " ".join(f"{r:.3f}" for r in runs)
      + f"   spread {max(runs) - min(runs):.3f};  with no transform the spread is 0.000")`,
        out: `pipeline              train acc  val acc  gap
none                      1.000    0.570  +0.430
flip + crop               0.872    0.619  +0.253
full                      0.801    0.615  +0.186
full + MixUp              0.776    0.625  +0.151

best (full + MixUp) without TTA 0.625, with flip TTA 0.621
validation with the TRAINING transform, 5 evaluations of the same model: 0.579 0.574 0.576 0.573 0.590   spread 0.017;  with no transform the spread is 0.000`,
       
        notes: [
          { t: "p", text: "The expected pattern is that no-augmentation gives the highest training accuracy and the worst validation accuracy — a large gap, which is overfitting by definition. Each augmentation step should narrow the gap, usually by lowering training accuracy and raising validation accuracy at the same time. MixUp typically lowers training accuracy a lot, because the model is being scored against soft targets it is not allowed to match exactly, so compare validation numbers only." },
          { t: "p", text: "The last part is the one worth doing. Evaluating a *fixed* model on a randomly augmented validation set gives a different number each time, which makes the metric useless for comparing checkpoints — you cannot tell a 0.5-point improvement from noise. That is why the evaluation transform is deterministic, and it is a mistake that survives in real codebases for a surprisingly long time because it degrades the number without ever throwing an error." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a validation score that changed every run",
      body: [
        { t: "p", text: "**Symptom.** A team could not tell whether a change helped, because validation accuracy varied by several points between identical runs." },
        { t: "p", text: "**Mechanism.** Random augmentation had been applied to the validation set, so every evaluation saw different images." },
        { t: "p", text: "**Fix.** Validation uses a fixed, deterministic transform, and augmentation is applied only to training data." }
      ] }
  ],

  takeaways: [
    "Augmentation asserts an invariance: apply only transforms under which a human expert would keep the label.",
    "Five draws of the same image through a training pipeline give five different tensors; the eval pipeline gives one, deterministically.",
    "Augmenting validation data makes the metric noisy and can hide the object — it is always a bug.",
    "MixUp blends images and labels by the same λ, producing soft targets.",
    "`Beta(0.2, 0.2)` puts 67 % of its mass outside [0.1, 0.9], so most MixUp batches are only mildly mixed.",
    "CutMix recomputes λ from the actual pasted area so image and label stay consistent.",
    "TTA averages predictions over several views for roughly +1–2 points, at k× inference cost."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why must augmentation be applied to training data only?",
      options: ["It is slower on validation data", "Random validation makes metrics noisy", "Validation data is already augmented", "It causes data leakage"],
      answer: 1,
      why: "A fixed model scored on randomly transformed validation images produces a different number each run, so you cannot distinguish a real improvement from a lucky draw. The verified behaviour is that three eval passes are identical while three train passes are not — that determinism is the whole point of a separate eval pipeline." },
    { stem: "MixUp with λ = 0.7 combines a class-0 image and a class-2 image. What is the target?",
      options: ["[1, 0, 0]", "[0.7, 0, 0.3]", "[0, 0, 1]", "[0.5, 0, 0.5]"],
      answer: 1,
      why: "The label is mixed by exactly the same λ as the pixels: `ỹ = λy_i + (1−λ)y_j`. The result is a soft target summing to 1, which forbids the model from being fully confident about an input that genuinely contains two things." },
    { stem: "With α = 0.2, what do most MixUp draws look like?",
      options: ["Close to a 50/50 blend", "Mostly near 0 or 1", "Uniformly spread", "Always exactly 0.5"],
      answer: 1,
      why: "`Beta(α, α)` with α < 1 is U-shaped, putting its mass at the ends. Measured over 100,000 draws, 67.1 % fell below 0.1 or above 0.9. So most batches are only lightly mixed and the dramatic double-exposure images are the minority — which is why α = 0.2 is a mild setting despite MixUp's reputation." },
    { stem: "You are classifying handwritten digits. Which augmentation is dangerous?",
      options: ["Small rotation", "Slight translation", "Horizontal flip", "Mild scaling"],
      answer: 2,
      why: "Flipping changes the class — a mirrored 2 is not a 2, and 6 and 9 become each other under rotation. The general test is whether a human expert would still assign the same label; for digits, characters and text the answer for flips is no, while for satellite imagery every flip and rotation is fine because there is no canonical orientation." }
  ] },

  interview: { title: "Interview", sub: "Augmentation questions", questions: [
    { level: "Core", q: "How do you choose augmentations for a new problem?",
      strong: "By asking what transformations preserve the label in that domain, then starting light and watching the train/validation gap.",
      answer: [{ t: "p", text: "Every augmentation is a claim that some change should not alter the answer, so I start by asking whether a domain expert would still give the transformed image the same label. For natural photographs that admits flips, crops, modest rotations and colour jitter. For medical images colour and contrast jitter are dangerous because intensity is the diagnostic signal. For satellite imagery all rotations and both flips are fine because there is no canonical orientation. For anything containing text or digits, horizontal flips are out. Then I start with flip and crop, train, and use the gap between training and validation accuracy to decide whether to add more — a wide gap means add, and both numbers being low means I have overdone it or have a capacity problem instead." }] },
    { level: "Senior", q: "Explain MixUp and why it works.",
      strong: "Blend two images and their labels by the same λ; the soft target regularises confidence and smooths the decision boundary.",
      answer: [{ t: "p", text: "You take a convex combination of two images and the same combination of their one-hot labels, so a 0.7 mix of class 0 and class 2 has target [0.7, 0, 0.3]. The model is trained to be exactly 70 % confident, which directly penalises the over-confidence networks fall into, and it encourages linear behaviour between training examples rather than the sharp, arbitrary decision surfaces you otherwise get in the gaps between data. In practice it improves calibration as much as accuracy. One detail worth knowing is that λ comes from `Beta(α, α)` and the standard α = 0.2 is U-shaped — I measured 67 % of draws outside [0.1, 0.9] — so most batches are barely mixed and it is a gentler technique than the example images suggest." }] },
    { level: "Senior", q: "A colleague reports that validation accuracy fluctuates by two points between runs of the same checkpoint. What would you check?",
      strong: "Whether the training transform is being applied to the validation set.",
      answer: [{ t: "p", text: "The same weights on the same data should give the same number, so something stochastic is in the evaluation path. The first thing I would check is whether the validation loader is using the training transform — random resized crop and colour jitter on evaluation images will move the metric by exactly that sort of margin, and a random crop can remove the object from the frame entirely, which also depresses the number rather than just adding noise. After that I would check for dropout or batch norm left in training mode, which is `model.eval()` not being called, and for non-determinism in the data loader's ordering if the metric is computed per-batch. All three fail silently — nothing throws, the number is just quietly wrong — which is why this can survive in a codebase for months." }] }
  ] }
});
