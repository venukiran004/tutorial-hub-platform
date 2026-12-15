"""Lesson 9.2 — Making Models Smaller and Cheaper to Adapt."""
from mk import (CALLOUT, Cells, DIAGRAM, DISCLOSE, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, UL, emit, lesson)

C = Cells()
SETUP = C.code("A trained network to compress (executed)", '''
import copy, io, math, os, time, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from torch.nn.utils import prune
from torchvision import datasets
def load(cls, train, n):
    d = cls("data", train=train, download=True); return d.data[:n, None].float() / 255, d.targets[:n]
(X, y), (Xt, yt) = load(datasets.FashionMNIST, True, 20000), load(datasets.FashionMNIST, False, 5000)
def cnn(w=32):
    return nn.Sequential(nn.Conv2d(1, w, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Conv2d(w, 2 * w, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
                         nn.Flatten(), nn.Linear(2 * w * 49, 4 * w), nn.ReLU(), nn.Linear(4 * w, 10))
def train(m, steps, lr=1e-3, data=None, loss_fn=None, params=None, seed=0):
    torch.manual_seed(seed); xs, ys = data or (X, y); opt = torch.optim.Adam(params or m.parameters(), lr=lr); m.train()
    for _ in range(steps):
        b = torch.randint(0, len(xs), (64,)); out = m(xs[b])
        opt.zero_grad(); (loss_fn(out, b) if loss_fn else F.cross_entropy(out, ys[b])).backward(); opt.step()
    return m.eval()
@torch.no_grad()
def acc(m, x=None, t=None):
    x, t = (Xt, yt) if x is None else (x, t); return (m(x).argmax(1) == t).float().mean().item()
count = lambda m: sum(p.numel() for p in m.parameters())
torch.manual_seed(0); teacher = train(cnn(), 2500)
print(f"{count(teacher):,} parameters, {count(teacher) * 4 / 1e6:.2f} MB as 32-bit floats, test accuracy {acc(teacher):.1%}")
''')
PRUNE = C.code("Magnitude pruning, before and after a short repair (executed)", '''
def pruned(amount, repair):
    m = copy.deepcopy(teacher); parts = [(l, "weight") for l in m if isinstance(l, (nn.Conv2d, nn.Linear))]
    if amount: prune.global_unstructured(parts, prune.L1Unstructured, amount=amount)      # keeps a mask, so zeros stay zero in training
    if repair: train(m, 600, lr=5e-4)
    for l, n in parts:
        if amount: prune.remove(l, n)
    return m
print("weights removed   straight after   after 600 repair steps")
for a in (0.5, 0.8, 0.9, 0.95, 0.98): print(f"{a:15.0%}   {acc(pruned(a, False)):14.1%}   {acc(pruned(a, True)):22.1%}")
sparse = pruned(0.9, True); w = sparse[7].weight.detach()
t = lambda f: min(f() for _ in range(20))
def size(m): b = io.BytesIO(); torch.save(m.state_dict(), b); return len(b.getvalue()) / 1e6
print(f"file size: dense {size(teacher):.2f} MB, 90 % zeros {size(sparse):.2f} MB; zeros in the large layer {float((w == 0).float().mean()):.0%}")
''')
QHAND = C.code("Eight-bit quantisation by hand (executed)", '''
w = torch.tensor([-0.62, -0.10, 0.00, 0.07, 0.31, 0.95])
scale = w.abs().max() / 127                                      # symmetric: zero maps exactly to zero
q = (w / scale).round().clamp(-127, 127).to(torch.int8)
back = q * scale
print(f"scale {scale:.5f}"); print("integers ", q.tolist()); print("restored ", [round(v, 4) for v in back.tolist()])
print(f"largest error {(w - back).abs().max():.5f}, never more than half a step = {scale / 2:.5f}")
outlier = torch.cat([w, torch.tensor([20.0])]); s2 = outlier.abs().max() / 127
print("with one weight of 20:", (w / s2).round().int().tolist(), "- five distinct values are left")
''')
QORT = C.code("Quantising a whole model with ONNX Runtime (executed)", '''
import logging; logging.disable(logging.WARNING)
import onnxruntime as ort
from onnxruntime.quantization import CalibrationDataReader, QuantFormat, quantize_static
from onnxruntime.quantization.shape_inference import quant_pre_process
torch.onnx.export(teacher, (Xt[:1],), "net.onnx", input_names=["x"], dynamic_shapes=({0: torch.export.Dim("n")},), dynamo=True, external_data=False, verbose=False)
quant_pre_process("net.onnx", "net_ready.onnx")
class Reader(CalibrationDataReader):                             # training images, to measure the range of each activation
    def __init__(self): self.it = iter([{"x": X[i:i + 50].numpy()} for i in range(0, 500, 50)])
    def get_next(self): return next(self.it, None)
quantize_static("net_ready.onnx", "net_int8.onnx", Reader(), quant_format=QuantFormat.QDQ, per_channel=True)
for name in ("net.onnx", "net_int8.onnx"):
    s = ort.InferenceSession(name, providers=["CPUExecutionProvider"]); out = s.run(None, {"x": Xt.numpy()})[0]
    print(f"{name:14s} {os.path.getsize(name) / 1e6:.2f} MB   accuracy {(out.argmax(1) == yt.numpy()).mean():.1%}")
''')
KD = C.code("A small student, taught by labels or by the teacher (executed)", '''
few = (X[:1000], y[:1000])                                       # 1,000 labels, and 19,000 images without labels
with torch.no_grad(): soft = torch.cat([teacher(b) for b in X.split(1000)])
def kd(out, b, T=3.0): return F.kl_div(F.log_softmax(out / T, 1), F.softmax(soft[b] / T, 1), reduction="batchmean") * T * T
rows = []
for s in range(3):
    torch.manual_seed(s); a = train(cnn(8), 1500, data=few, seed=s)
    torch.manual_seed(s); b = train(cnn(8), 1500, loss_fn=kd, seed=s)
    torch.manual_seed(s); c = train(cnn(8), 1500, seed=s)
    rows.append((acc(a), acc(b), acc(c)))
print(f"student: {count(cnn(8)):,} parameters, {count(teacher) / count(cnn(8)):.0f} times fewer than the teacher ({acc(teacher):.1%})")
for name, v in zip(("1,000 labels", "teacher's outputs on 20,000 images", "20,000 true labels"), zip(*rows)): print(f"  {name:36s} " + "  ".join(f"{a:.1%}" for a in v))
''')
LORA = C.code("LoRA from scratch: adapt a clothes model to digits (executed)", '''
class LoRA(nn.Module):
    """Frozen layer plus a trainable update of rank r: W x + (alpha / r) B A x"""
    def __init__(self, base, r=8, alpha=16):
        super().__init__(); self.base, self.k = base, alpha / r
        for p in base.parameters(): p.requires_grad_(False)
        self.A = nn.Parameter(torch.randn(r, base.in_features) / math.sqrt(r)); self.B = nn.Parameter(torch.zeros(base.out_features, r))
    def forward(self, x): return self.base(x) + self.k * (x @ self.A.T @ self.B.T)
D, Dt = load(datasets.MNIST, True, 2000), load(datasets.MNIST, False, 5000)
def adapt(kind):
    torch.manual_seed(0); m = copy.deepcopy(teacher)
    if kind != "everything":
        for p in m.parameters(): p.requires_grad_(False)
    if kind == "LoRA rank 8": m[7] = LoRA(m[7])
    m[9] = nn.Linear(128, 10)                                    # a new head: the classes are new
    if kind == "LoRA rank 8":
        x = D[0][:4]; assert torch.allclose(m[7](m[:7](x)), teacher[7](teacher[:7](x)))      # B = 0, so nothing has changed yet
    params = [p for p in m.parameters() if p.requires_grad]
    return acc(train(m, 800, data=D, params=params), *Dt), sum(p.numel() for p in params), m
for kind in ("head only", "LoRA rank 8", "everything"):
    a, n, m = adapt(kind); print(f"{kind:12s} trains {n:7,} of {count(teacher):,} parameters   accuracy on digits {a:.1%}")
    if kind == "LoRA rank 8": lora = m
layer = lora[7]; merged = layer.base.weight + layer.k * layer.B @ layer.A; x = torch.randn(5, 3136)
print("merged into one matrix, same output:", torch.allclose(F.linear(x, merged, layer.base.bias), layer(x), atol=1e-4))
''')
SOL = C.solution("solution.py", '''
def structured(keep):
    """Remove whole channels of the second convolution, so the tensors really get smaller."""
    c1, c2, f1 = teacher[0], teacher[3], teacher[7]
    idx = c2.weight.abs().sum((1, 2, 3)).topk(keep).indices.sort().values
    m = copy.deepcopy(teacher); m[3] = nn.Conv2d(32, keep, 3, padding=1); m[7] = nn.Linear(keep * 49, 128)
    with torch.no_grad():
        m[3].weight.copy_(c2.weight[idx]); m[3].bias.copy_(c2.bias[idx])
        m[7].weight.copy_(f1.weight.view(128, 64, 49)[:, idx].reshape(128, -1)); m[7].bias.copy_(f1.bias)
    return m.eval()
for keep in (64, 32, 16, 8):
    m = structured(keep); before = acc(m); train(m, 600, lr=5e-4)
    print(f"{keep:2d} channels: {count(m):7,} parameters, {size(m):.2f} MB, accuracy {before:.1%} -> {acc(m):.1%} after repair")
''', ["Removing a channel from a convolution also removes the matching inputs of the next layer. Here the flatten gives each channel 49 consecutive inputs.",
      "The file and the work really shrink, on any hardware, because the tensors are smaller."])
C.run()
trace = GRID("Magnitude pruning on a 3 × 4 weight matrix", "Remove the half of the weights closest to zero.", [
    {"label": "trained", "cells": [[0.8, -0.05, 0.3, 0.02], [-0.6, 0.1, -0.04, 0.5], [0.07, -0.9, 0.2, -0.15]], "note": "**Twelve trained weights.** Large ones move the output. Small ones barely matter."},
    {"label": "rank", "cells": [["2", "10", "5", "12"], ["3", "8", "11", "4"], ["9", "1", "6", "7"]], "note": "**Rank them by absolute value.** The sign is irrelevant: -0.9 is the most important weight here."},
    {"label": "mask", "cells": [[1, 0, 1, 0], [1, 0, 0, 1], [0, 1, 1, 0]], "note": "**Keep the top six.** The mask is stored, so the removed weights stay at zero during further training."},
    {"label": "pruned", "cells": [[0.8, 0, 0.3, 0], [-0.6, 0, 0, 0.5], [0, -0.9, 0.2, 0]], "note": "**Multiply by the mask.** Half the weights are zero. The matrix still has 12 entries, so a normal file and a normal matrix product are exactly as big as before."}], hint="Four steps")
blocks = [
    H2("01", "why", "Four ways to pay less"),
    P("A trained model has to be stored, moved and run, often on a phone or a busy server. Four techniques reduce that cost. They answer different questions:"),
    TABLE(["Technique", "Idea", "Reduces", "Needs training data?"], [
        ["Quantisation", "Store numbers in 8 bits or fewer", "Size and, on suitable hardware, time", "A few hundred examples to calibrate"],
        ["Pruning", "Remove weights or whole channels", "Size and time, if whole channels go", "Yes, to repair the model"],
        ["Distillation", "Train a small model to copy a large one", "Everything, by design", "Yes, labels not required"],
        ["LoRA", "Adapt a large model through a few new weights", "The cost of *fine-tuning*, not of running", "Yes, for the new task"]]),
    SETUP,
    H2("02", "quant", "Quantisation: fewer bits per number"),
    P("Choose a step size so the largest weight becomes 127, then store each weight as a whole number of steps:"),
    MATH("q = \\mathrm{round}\\left(\\frac{w}{s}\\right), \\qquad s = \\frac{\\max |w|}{127}, \\qquad \\hat w = s\\,q", "Symmetric 8-bit quantisation. The rounding error is at most s/2 for each weight."),
    QHAND,
    P("The last line shows the weak spot. One large weight stretches the step size and the others lose nearly all their detail. That is why tools use a separate step size for each channel. For a whole model, let a library do it. The activations need a range too, and it is measured on a few hundred training images:"),
    QORT,
    P("The file is about a quarter of the size and the accuracy has not dropped. The difference of 0.3 points in favour of int8 is noise on 5,000 images, not an improvement. Speed depends on the processor, so measure it on the machine you will use."),
    H2("03", "prune", "Pruning: remove what does little"), trace, PRUNE,
    P("Up to 80 % can go with little harm, and a short repair brings back even 95 %. Note a detail before celebrating: the repaired models beat the original because they trained 600 steps longer. The unpruned model gains from the same extra steps too (88.9 % to 89.8 %, in the exercise)."),
    CALLOUT("trap", "Zeros do not make a file smaller", "The 90 % pruned model has the same file size as the dense one, and a normal matrix product is no faster. You need sparse storage and kernels that use it, or **structured** pruning, which removes whole channels so the tensors really shrink. The exercise does that."),
    H2("04", "distil", "Distillation: a small student"),
    P("Lesson 1.13 derived the loss. Here is the practical reason to use it: the teacher can label data that nobody has labelled."),
    KD,
    P("Each column is one seed. The student that copies the teacher on 20,000 images, without seeing a label, beats the one trained on 1,000 labels in all three runs, by anything from 0.1 to 1.9 points. Real labels on all the images are better still, as they should be. Keep in mind that the teacher was trained on those labels, so the student benefits from them indirectly."),
    H2("05", "lora", "LoRA: adapt without touching the weights"),
    P("Fine-tuning a large model normally means a full copy of it for every task. **LoRA** freezes the weights and learns a small correction, written as the product of two thin matrices:"),
    MATH("W' = W + \\frac{\\alpha}{r}\\, B A, \\qquad A \\in \\mathbb R^{r \\times d_{in}},\; B \\in \\mathbb R^{d_{out} \\times r}", "B starts at zero, so training starts from exactly the original model."),
    DIAGRAM("flow", "The two paths of a LoRA layer", "Only the lower path is trained. After training, the two can be merged into one matrix.", cols=3,
            nodes=[N("x", "input x", "3,136 numbers", "violet"), N("w", "W (frozen)", "401,408 weights", None), N("y", "sum", "128 numbers", "good"), N("a", "A", "down to 8", "accent"), N("b", "B", "up to 128", "accent")],
            edges=[["x", "w"], ["w", "y"], ["x", "a"], ["a", "b"], ["b", "y"]]),
    LORA,
    P("LoRA trains 6.5 % of the parameters and gets most of the way from head-only to full fine-tuning: 92.0 % against 81.6 % and 95.2 %. On this tiny model that saves nothing you would notice. With billions of weights it decides whether fine-tuning fits on one GPU, and each task needs only its small A and B files. This practice is called **parameter-efficient fine-tuning** (PEFT), and the `peft` library applies it to Hugging Face models."),
    CALLOUT("insight", "The order that usually works", "Start with a smaller architecture, if one is good enough. Then quantise, which is cheap and needs no training. Distil when you need a much smaller model and have plenty of unlabelled data. Prune channels last, when you know which layer is the bottleneck."),
    EX("Pruning that really shrinks", "advanced", 40, ["Remove whole channels from the second convolution: keep the 64, 32, 16 or 8 with the largest total weight, and build a smaller network. Report parameters, file size, and accuracy before and after a 600-step repair."],
       ["The new model has smaller tensors, not zeros", "The next layer's inputs are selected to match", "Include the unpruned model with the same repair as a control"], "After `Flatten`, channel c owns inputs 49c to 49c + 48 of the linear layer.", SOL),
    CALLOUT("scenario", "The int8 model that failed one customer", "A team quantises a defect detector. Average accuracy is unchanged and it ships. One factory then reports missed scratches. Its images are much darker than the 200 calibration images, all taken from a different factory, so its activations used only a few of the 256 levels. Calibrate on data from every source you serve, and compare the two models per customer and per class, not only on average."),
]
L = lesson("9.2",
    lede="**A trained model is usually bigger than it needs to be.** On this page one network loses up to 98 % of its weights, is stored in a quarter of the space, and teaches a student 16 times smaller. Every result is measured, including the parts that do not help.",
    objectives=["Quantise a weight by hand and a model with a tool", "Prune by magnitude and repair the model", "Explain why zeros alone save nothing", "Distil a teacher into a small student", "Build a LoRA layer and merge it"],
    prerequisites=["1.13", "2.12"], blocks=blocks,
    takeaways=["8-bit weights cut the file to about a quarter, here with no loss of accuracy.", "Outliers ruin a shared step size, so quantise per channel.", "Unstructured pruning creates zeros, not smaller files or faster code.", "Give the unpruned model the same extra training before you compare.", "Distillation turns unlabelled data into training data.", "LoRA trained 6.5 % of the weights and kept the original model intact.", "Check a compressed model on every group of data, not just on average."],
    quiz=[Q("You prune 90 % of the weights to zero and save with `torch.save`. What happens to the file?", ["It shrinks to a tenth", "It stays the same size", "It shrinks to a quarter", "It cannot be loaded again"], 1, "A zero takes four bytes like any other float32. You need sparse storage, compression or smaller tensors to save space."),
          Q("Why is per-channel quantisation usually better than per-tensor?", ["It stores fewer numbers in total", "One large channel cannot spoil the others", "It avoids the rounding of small weights altogether", "It works without any calibration data"], 1, "Each channel gets a step size that suits its own range. With one shared step, a single large weight leaves few distinct levels for the rest."),
          Q("In LoRA, why does B start at zero?", ["To save memory in the first epoch", "So the model starts out unchanged", "Because A is frozen while B is trained", "To keep the rank of the update at one"], 1, "With B at zero the correction BA is zero, so the first output equals the pretrained model's and training improves from there."),
          Q("What does calibration data do in static quantisation?", ["It retrains the weights in 8 bits", "It measures the range of activations", "It tests the final model's accuracy", "It chooses which weights should be removed"], 1, "Weights are known in advance, activations are not. Running a few hundred typical inputs shows their range, which fixes the step sizes.")],
    interview=[IQ("Junior", "What is quantisation and what does it cost?", "Fewer bits, rounding error, calibration, hardware.", "It stores numbers with fewer bits, usually 8-bit integers in place of 32-bit floats, using a step size per tensor or channel. The model gets about four times smaller, and faster where the hardware has fast integer instructions. The cost is rounding error. For many networks it is tiny, but I measure it on real data.", "**Likely follow-up:** *What if accuracy drops too much?* Use per-channel steps, better calibration data, leave sensitive layers in float, or use quantisation-aware training."),
               IQ("Mid", "Explain LoRA and when you would use it.", "Low-rank update, frozen base, small adapters, merging.", "LoRA freezes the pretrained weights and learns an update BA of low rank next to chosen linear layers. Only A and B get gradients and optimiser state, so memory falls sharply, and each task is a small file. After training I can merge the update into the weights, so inference costs nothing extra. I use it to adapt large models on limited hardware or to keep many task versions. For a small model with enough data, full fine-tuning was better in my test: 95.2 % against 92.0 %.", "**Likely follow-up:** *How do you choose the rank?* Start with 8 or 16 and raise it only if validation improves."),
               IQ("Senior", "A model must run in 20 ms on a phone and takes 90 ms. What is your plan?", "Profiles on the device, picks big wins first, guards quality per group.", "I profile on the actual phone, because the bottleneck may be preprocessing or an operator that falls back to the CPU. Then I look for the largest wins first: lower input resolution and an architecture made for phones, trained by distillation from the current model. After that int8 for the phone's accelerator, since unsupported layers cost more than they save. Structured pruning only if I still miss the target. At each step I compare accuracy by group with the original, and I measure p95 latency on a warm device, since phones slow down when hot.", "**Likely follow-up:** *Why not prune first?* Sparse weights give nothing without sparse kernels, and structured pruning takes several training rounds for a gain that a better architecture often gives directly.")])
emit(L, "courses/dl/lessons/09_engineering/9.2.js", "Making Models Smaller and Cheaper to Adapt")
