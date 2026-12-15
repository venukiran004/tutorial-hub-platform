"""Lesson 0.2 — Tensors, Shapes and Broadcasting."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, N, P, Q, TABLE, emit, lesson)

C = Cells()
MAKE = C.code("Creating tensors, and the three things to check (executed)", '''
import torch, numpy as np
x = torch.tensor([[1.0, 2.0, 3.0], [4.0, 5.0, 6.0]])
print("shape", tuple(x.shape), " dtype", x.dtype, " device", x.device)
print("zeros   ", torch.zeros(2, 3).shape, "  arange", torch.arange(5), "  random", torch.randn(2, 2, generator=torch.Generator().manual_seed(0)))
print("integers become", torch.tensor([1, 2]).dtype, "and decimals", torch.tensor([1.0, 2.0]).dtype, "- NumPy would give", np.array([1.0, 2.0]).dtype)
device = "cuda" if torch.cuda.is_available() else "cpu"          # write this once, use it everywhere
print("this machine will use:", device)
''')
SHARE = C.code("NumPy arrays and tensors can share memory (executed)", '''
a = np.ones(3)
shared, copied = torch.from_numpy(a), torch.tensor(a)
a[0] = 99
print("from_numpy:", shared.tolist(), "  torch.tensor:", copied.tolist())
''')
SHAPE = C.code("Changing shape (executed)", '''
t = torch.arange(12)
print("reshape(3, 4):\\n", t.reshape(3, 4).numpy())
print("reshape(2, -1):", tuple(t.reshape(2, -1).shape), " -1 means: work it out")
img = torch.zeros(3, 32, 48)                                     # channels, height, width
print("permute(1, 2, 0):", tuple(img.permute(1, 2, 0).shape), " height, width, channels - what matplotlib wants")
print("unsqueeze(0)    :", tuple(img.unsqueeze(0).shape), " a batch of one")
print("flatten(1)      :", tuple(torch.zeros(8, 3, 32, 48).flatten(1).shape), " keeps the batch, flattens the rest")
''')
RESH = C.code("reshape is not transpose (executed)", '''
m = torch.arange(6).reshape(2, 3)
print("original  :", m.tolist())
print("transpose :", m.T.tolist(), "  rows became columns")
print("reshape   :", m.reshape(3, 2).tolist(), "  the same numbers re-cut, columns destroyed")
''')
BC = C.code("Broadcasting (executed)", '''
X = torch.tensor([[1.0, 10.0, 100.0], [2.0, 20.0, 200.0]])       # (2, 3): two rows, three features
mean = X.mean(dim=0)                                             # (3,): one mean per feature
print("X - mean =", (X - mean).tolist())
row_mean = X.mean(dim=1)                                         # (2,): one mean per row
try:
    X - row_mean
except RuntimeError as e:
    print("error:", e)
print("keepdim:", tuple(X.mean(dim=1, keepdim=True).shape), "->", (X - X.mean(dim=1, keepdim=True)).tolist())
''')
BUG = C.code("The broadcasting bug that raises nothing (executed)", '''
torch.manual_seed(0)
y = torch.randn(4)                                               # targets: shape (4,)
pred = y[:, None].clone()                                        # perfect predictions: shape (4, 1)
diff = pred - y
print("pred", tuple(pred.shape), "- y", tuple(y.shape), "=", tuple(diff.shape))
print(f"loss of a perfect model : {diff.pow(2).mean():.4f}")
print(f"after pred.squeeze(1)   : {(pred.squeeze(1) - y).pow(2).mean():.4f}")
''')
MM = C.code("Matrix products on batches, and einsum (executed)", '''
X = torch.randn(32, 784); W = torch.randn(784, 10)
print("X @ W:", tuple((X @ W).shape), " inner sizes must match, and they disappear")
Q, K = torch.randn(32, 8, 20, 64), torch.randn(32, 8, 20, 64)    # batch, heads, tokens, size per head
scores = Q @ K.transpose(-2, -1)
print("Q @ K^T:", tuple(scores.shape), " the last two sizes multiply, the rest are batches")
print("same with einsum:", torch.allclose(scores, torch.einsum("bhqd,bhkd->bhqk", Q, K), atol=1e-4))
''')
SPEED = C.code("Why we avoid Python loops (executed; your times will differ)", '''
import time
A = torch.randn(256, 512); B = torch.randn(512, 128)
t = time.perf_counter()
out = torch.stack([torch.stack([(A[i] * B[:, j]).sum() for j in range(128)]) for i in range(256)])
loop = time.perf_counter() - t
t = time.perf_counter(); fast = A @ B; once = time.perf_counter() - t
print(f"loop {loop * 1000:.0f} ms, A @ B {once * 1000:.2f} ms, largest difference {(out - fast).abs().max():.1e}")
''')
SOL = C.solution("solution.py", '''
torch.manual_seed(0)
batch = torch.rand(16, 3, 8, 8)                                  # images, channels, height, width
mean = batch.mean(dim=(0, 2, 3), keepdim=True)                   # (1, 3, 1, 1)
std = batch.std(dim=(0, 2, 3), keepdim=True)
z = (batch - mean) / std
print("mean shape:", tuple(mean.shape))
print("per-channel mean:", [round(v, 4) + 0.0 for v in z.mean(dim=(0, 2, 3)).tolist()], " std:", [round(v, 4) for v in z.std(dim=(0, 2, 3)).tolist()])

points, centres = torch.randn(100, 2), torch.randn(5, 2)
d = (points[:, None] - centres[None]).pow(2).sum(-1).sqrt()      # (100, 1, 2) - (1, 5, 2) -> (100, 5, 2) -> (100, 5)
print("distances:", tuple(d.shape), " matches torch.cdist:", torch.allclose(d, torch.cdist(points, centres), atol=1e-5))
''', ["`keepdim=True` leaves the reduced axes in place with size 1, so the mean lines up with the batch without any reshaping.",
      "`points[:, None]` is (100, 1, 2) and `centres[None]` is (1, 5, 2). Both size-1 axes stretch, giving every pair at once."])
C.run()

X = [[1, 10, 100], [2, 20, 200]]; m = [1.5, 15, 150]
trace = GRID("Broadcasting X − mean, one rule at a time", "X has shape (2, 3) and the mean has shape (3,). Broadcasting lines up shapes from the right.", [
    {"label": "X", "cells": X, "colLabels": ["f0", "f1", "f2"], "rowLabels": ["row 0", "row 1"], "note": "**X, shape (2, 3).** Two examples with three features each."},
    {"label": "the mean", "cells": [m], "colLabels": ["f0", "f1", "f2"], "rowLabels": ["mean"], "note": "**mean, shape (3,).** It has one axis fewer. Rule 1: add a size-1 axis on the **left**, giving (1, 3)."},
    {"label": "stretch", "cells": [m, m], "colLabels": ["f0", "f1", "f2"], "rowLabels": ["mean", "copy"], "note": "Rule 2: an axis of size 1 stretches to match the other tensor, so (1, 3) acts like (2, 3). No memory is copied; this is only how the numbers are read."},
    {"label": "subtract", "cells": [[a - b for a, b in zip(r, m)] for r in X], "colLabels": ["f0", "f1", "f2"], "rowLabels": ["row 0", "row 1"], "note": "**X − mean.** Now the shapes match and the subtraction is element by element. Each feature is centred on zero."}], hint="Four steps")

blocks = [
    H2("01", "tensor", "A tensor is an array with three facts attached"),
    P("Everything in deep learning is a **tensor**: a grid of numbers with any number of axes. One number has no axes. A list has one. A table has two. A batch of colour images has four. For each tensor you need to know its **shape** (the size of each axis), its **dtype** (the kind of number) and its **device** (which processor holds it). Most beginner errors are a mismatch in one of the three."),
    MAKE, SHARE,
    P("`torch.from_numpy` looks at the same memory, so changing one changes the other. `torch.tensor` always copies."),
    H2("02", "shapes", "Shapes are the language of the field"),
    TABLE(["Data", "Shape", "Read as"], [
        ["Table", "(N, F)", "N rows, F features"], ["Text as token ids", "(N, T)", "N sequences, T tokens"], ["Text after embedding", "(N, T, D)", "each token is now D numbers"],
        ["Images", "(N, C, H, W)", "N images, C channels, height, width"], ["Video", "(N, C, T, H, W)", "T frames each"], ["Attention scores", "(N, heads, T, T)", "every token against every token"]]),
    SHAPE, RESH,
    CALLOUT("trap", "Using reshape to swap axes", "`reshape` re-cuts the same sequence of numbers into new rows. It never moves an axis. To go from (N, C, H, W) to (N, H, W, C) use `permute(0, 2, 3, 1)`. Use `reshape` by mistake and the shape is right, no error appears, and every image is scrambled."),
    H2("03", "broadcast", "Broadcasting"),
    P("When two shapes differ, PyTorch tries to stretch one to fit. Compare the shapes **from the right**: each pair of sizes must be equal, or one of them must be 1, or missing."),
    trace, BC,
    P("The second case fails because (2, 3) and (2,) compare 3 with 2. `keepdim=True` keeps the averaged axis as size 1, so (2, 1) lines up with (2, 3)."),
    BUG,
    P("The model is perfect and the loss is not zero. Shapes (4, 1) and (4,) broadcast to (4, 4), so every prediction was compared with every target. Training on this loss pulls every prediction toward the average target. **Print both shapes before you write a loss.**"),
    H2("04", "matmul", "Matrix products on whole batches"),
    MM,
    P("`@` multiplies the last two axes and treats everything before them as a batch. `einsum` names each axis with a letter; any letter missing from the right-hand side is summed over. It is the clearest way to write attention (Lesson 4.3)."),
    SPEED,
    DIAGRAM("flow", "Follow the shapes through a small classifier", "Write this line above every model you build. If you cannot, you do not yet know what it does.", cols=5,
            nodes=[N("a", "(32, 1, 28, 28)", "batch of images", "violet"), N("b", "(32, 784)", "flatten(1)", "accent"), N("c", "(32, 128)", "@ W1 (784, 128)", "accent"), N("d", "(32, 10)", "@ W2 (128, 10)", "good"), N("e", "(32,)", "argmax(1): classes", "teal")],
            edges=[["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"]]),
    CALLOUT("insight", "Same device, same dtype", "Two tensors can only be combined on the same device. \"Expected all tensors to be on the same device\" means you moved the model and forgot the batch, or the other way round. Class labels must be `int64` for `cross_entropy`; inputs and weights are normally `float32`."),
    EX("Normalise a batch and compute all distances, without loops", "core", 25, [
        "(a) Given images of shape (16, 3, 8, 8), normalise each colour channel to mean 0 and standard deviation 1 over the whole batch. (b) Given 100 points and 5 centres in two dimensions, compute the (100, 5) table of distances."],
       ["No Python loops", "Print the shape of the mean before you subtract it", "Check the distances against `torch.cdist`"],
       "For (b), give the points shape (100, 1, 2) and the centres shape (1, 5, 2), then subtract.", SOL),
    CALLOUT("scenario", "A review comment that saves a week", "A regression model's loss falls for a while and settles near the variance of the target. The reviewer asks for one line: `assert pred.shape == target.shape`. It fails: (256, 1) against (256,). The model had been learning to predict the average. The assertion stays in the code for good."),
]
L = lesson("0.2",
    lede="**Most deep-learning bugs are shape bugs.** Learn to read shapes and predict what broadcasting will do, and you will be able to follow any architecture in this course by tracing four or five shapes.",
    objectives=["Check the shape, dtype and device of a tensor", "Reshape, permute, squeeze and flatten correctly", "Predict the result of broadcasting two shapes", "Multiply batches of matrices with @ and einsum", "Recognise the silent (N, 1) against (N,) loss bug"],
    prerequisites=["0.1"], blocks=blocks,
    takeaways=["Shape, dtype and device: check these three first when something breaks.", "`reshape` re-cuts the numbers; `permute` and `transpose` move axes.", "Broadcasting compares shapes from the right; sizes must match or be 1.", "`keepdim=True` keeps a reduced axis so the result lines up again.", "(N, 1) minus (N,) is (N, N): a wrong loss with no error.", "`@` multiplies the last two axes and treats the rest as batches."],
    quiz=[Q("What is the shape of `a + b` for a of shape (8, 1, 5) and b of shape (3, 5)?", ["(8, 5)", "(8, 3, 5)", "(3, 8, 5)", "It raises an error"], 1, "Line up from the right: 5 with 5, then 1 with 3 stretches to 3, then 8 with a missing axis stays 8. The result is (8, 3, 5)."),
          Q("Images are stored as (N, H, W, C). How do you get (N, C, H, W)?", ["x.reshape(N, C, H, W)", "x.permute(0, 3, 1, 2)", "x.view(N, C, H, W)", "x.flatten(1).unsqueeze(1)"], 1, "permute moves the axes. reshape and view give the right shape with scrambled contents, because they re-cut the same sequence of numbers."),
          Q("A perfect model has shape (64, 1) predictions and (64,) targets. What does the squared-error loss do?", ["It is exactly zero, as it should be", "It raises a shape mismatch error", "It compares every prediction with every target", "It uses only the first prediction in the batch"], 2, "The two shapes broadcast to (64, 64), so the mean runs over all pairs. Nothing raises an error, and the loss stays above zero even for perfect predictions."),
          Q("Q has shape (32, 8, 20, 64). What is the shape of `Q @ Q.transpose(-2, -1)`?", ["(32, 8, 20, 20)", "(32, 8, 64, 64)", "(32, 20, 20)", "(8, 20, 20, 32)"], 0, "The last two axes multiply: (20, 64) times (64, 20) gives (20, 20). The first two axes, 32 and 8, are carried along as batches.")],
    interview=[IQ("Junior", "What is the difference between view, reshape and permute?", "Separates re-reading memory from moving axes.", "`view` and `reshape` keep the order of the numbers in memory and change how they are cut into axes. `view` refuses if that needs a copy; `reshape` copies when it has to. `permute` changes which axis is which. Getting (N, C, H, W) from (N, H, W, C) needs permute; using reshape gives the right shape with scrambled data.", "**Likely follow-up:** *Why does view sometimes fail after permute?* permute only changes how memory is read, so neighbouring elements are no longer next to each other. Call `contiguous()` first, or use `reshape`."),
               IQ("Mid", "A model's loss falls at first and then settles near the variance of the target. What do you check?", "Goes to shapes before hyperparameters.", "That value is what you get by always predicting the mean, so I suspect the output does not depend on the input. First I print the shapes of predictions and targets: (N, 1) against (N,) broadcasts to (N, N) and produces exactly this. Then I check that the inputs vary across the batch, and that the model can overfit ten examples.", "**Likely follow-up:** *How do you prevent it?* Assert equal shapes just before the loss, in the training step itself, so it fails on the first batch."),
               IQ("Senior", "How do you keep tensor code readable on a team?", "Names conventions that make shapes checkable.", "A comment with the shape at each step, einsum or named rearrangements when there are more than three axes, assertions at module boundaries, and one convention for axis order across the codebase. For each model I also keep a test that pushes a small batch through and checks the output shape. Together these catch most mistakes before training starts.", "**Likely follow-up:** *Do assertions slow training?* A shape comparison costs almost nothing next to a matrix product. Checks that read tensor values, such as looking for NaN, do cost time on a GPU, so I put those behind a flag.")])
emit(L, "courses/dl/lessons/00_start/0.2.js", "Tensors, Shapes and Broadcasting")
