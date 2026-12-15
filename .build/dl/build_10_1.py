"""Lesson 10.1 — Project: Handwritten Digits, NumPy to PyTorch."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
DATA = C.code("The data, split three ways (executed)", '''
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets
tr, te = (datasets.MNIST("data", train=t, download=True) for t in (True, False))
X, y = tr.data.numpy().reshape(-1, 784) / 255.0, tr.targets.numpy()
Xt, yt = te.data.numpy().reshape(-1, 784) / 255.0, te.targets.numpy()
Xa, ya, Xv, yv = X[:20000], y[:20000], X[50000:55000], y[50000:55000]
print("train", Xa.shape, " validation", Xv.shape, " test", Xt.shape, " pixel range", Xa.min(), "to", Xa.max())
print("images per digit in train:", np.bincount(ya).tolist())
from sklearn.linear_model import LogisticRegression
base = LogisticRegression(max_iter=200).fit(Xa, ya)
print(f"baseline, logistic regression: validation {base.score(Xv, yv):.1%}")
''')
NET = C.code("A two-layer network in NumPy (executed)", '''
def init(sizes, rng):
    return [[rng.standard_normal((a, b)) * np.sqrt(2 / a), np.zeros(b)] for a, b in zip(sizes, sizes[1:])]
def forward(params, x):
    acts = [x]
    for i, (W, b) in enumerate(params):
        z = acts[-1] @ W + b
        acts.append(np.maximum(z, 0) if i < len(params) - 1 else z)
    return acts                                                  # the last one holds the logits
def loss_and_grads(params, x, t):
    acts = forward(params, x); z = acts[-1]; n = len(x)
    p = np.exp(z - z.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
    loss = -np.log(p[np.arange(n), t] + 1e-12).mean()
    d = p; d[np.arange(n), t] -= 1; d /= n                       # softmax with cross-entropy: probability minus truth
    grads = []
    for i in reversed(range(len(params))):
        grads.append([acts[i].T @ d, d.sum(0)])
        if i: d = (d @ params[i][0].T) * (acts[i] > 0)           # back through W, then through the ReLU
    return loss, grads[::-1]
params = init([784, 128, 10], np.random.default_rng(0))
print("shapes:", [a.shape for a in forward(params, Xa[:64])])
print(f"first loss {loss_and_grads(params, Xa[:64], ya[:64])[0]:.3f}; a uniform guess would give {np.log(10):.3f}")
''')
CHECK = C.code("Two independent checks of the gradient (executed)", '''
x, t = Xa[:16], ya[:16]; _, g = loss_and_grads(params, x, t); rng, worst = np.random.default_rng(1), 0
for (W, _), (dW, _) in zip(params, g):
    for i, j in [np.unravel_index(k, dW.shape) for k in rng.choice(np.flatnonzero(np.abs(dW) > 1e-4), 20)]:
        old, e = W[i, j], 1e-5
        W[i, j] = old + e; up = loss_and_grads(params, x, t)[0]
        W[i, j] = old - e; down = loss_and_grads(params, x, t)[0]; W[i, j] = old
        num = (up - down) / (2 * e); worst = max(worst, abs(num - dW[i, j]) / abs(num))
print(f"against finite differences, 40 weights: largest relative error {worst:.1e}")
torch_w = [[torch.tensor(a, requires_grad=True) for a in layer] for layer in params]
h = torch.tensor(x)
for i, (W, b) in enumerate(torch_w):
    h = h @ W + b
    if i == 0: h = h.relu()
F.cross_entropy(h, torch.tensor(t)).backward()
gap = max(np.abs(a.grad.numpy() - b).max() for l, m in zip(torch_w, g) for a, b in zip(l, m))
print(f"against PyTorch autograd, every weight: largest difference {gap:.1e}")
''')
TRAIN = C.code("Training it with mini-batches and momentum (executed)", '''
def score(params, x, t): return (forward(params, x)[-1].argmax(1) == t).mean()
rng = np.random.default_rng(0); vel = [[np.zeros_like(a) for a in layer] for layer in params]; hist = []
for epoch in range(10):
    order, total = rng.permutation(len(Xa)), 0
    for k in range(0, len(Xa), 64):
        b = order[k:k + 64]; loss, g = loss_and_grads(params, Xa[b], ya[b]); total += loss * len(b)
        for layer, v, d in zip(params, vel, g):
            for j in (0, 1): v[j] = 0.9 * v[j] - 0.05 * d[j]; layer[j] += v[j]
    hist.append([total / len(Xa), loss_and_grads(params, Xv, yv)[0]])
    if epoch in (0, 1, 2, 4, 9): print(f"epoch {epoch}: train loss {hist[-1][0]:.4f}, validation loss {hist[-1][1]:.4f}, validation accuracy {score(params, Xv, yv):.1%}")
''')
C.data("hist", "print(json.dumps([[round(float(v), 4) for v in h] for h in hist]))")
CNN = C.code("The same data, a small CNN in PyTorch (executed)", '''
img = lambda a: torch.tensor(a, dtype=torch.float32).view(-1, 1, 28, 28)
class Digits(nn.Module):
    def __init__(self):
        super().__init__()
        block = lambda a, b: nn.Sequential(nn.Conv2d(a, b, 3, padding=1), nn.BatchNorm2d(b), nn.ReLU(), nn.MaxPool2d(2))
        self.body = nn.Sequential(block(1, 16), block(16, 32), nn.Flatten(), nn.Dropout(0.3), nn.Linear(32 * 49, 10))
    def forward(self, x): return self.body(x)
torch.manual_seed(0); cnn = Digits(); opt = torch.optim.AdamW(cnn.parameters(), lr=2e-3); A, B = img(Xa), torch.tensor(ya)
best, keep = 0, None
for epoch in range(6):
    cnn.train()
    for b in torch.randperm(len(A)).split(64):
        opt.zero_grad(); F.cross_entropy(cnn(A[b]), B[b]).backward(); opt.step()
    cnn.eval()
    with torch.no_grad(): v = (cnn(img(Xv)).argmax(1).numpy() == yv).mean()
    if v > best: best, keep = v, {k: t.clone() for k, t in cnn.state_dict().items()}
cnn.load_state_dict(keep)
print(f"NumPy network {sum(a.size for l in params for a in l):,} parameters, validation {score(params, Xv, yv):.1%}")
print(f"CNN           {sum(p.numel() for p in cnn.parameters()):,} parameters, validation {best:.1%}")
''')
TEST = C.code("The test set, used once (executed)", '''
with torch.no_grad(): prob = cnn(img(Xt)).softmax(1).numpy()
pred = prob.argmax(1); wrong = np.flatnonzero(pred != yt)
print(f"test accuracy: logistic regression {base.score(Xt, yt):.1%}, NumPy network {score(params, Xt, yt):.1%}, CNN {(pred == yt).mean():.1%}")
print(f"the CNN makes {len(wrong)} mistakes in {len(yt):,}; the most confident ones:")
for i in wrong[prob[wrong].max(1).argsort()[::-1][:4]]: print(f"  image {i}: true {yt[i]}, predicted {pred[i]} with confidence {prob[i].max():.1%}")
conf = prob.max(1)
for c in (0.0, 0.9, 0.99):
    k = conf >= c; print(f"answer only when confidence >= {c:.2f}: answers {k.mean():.1%} of images, accuracy on those {(pred[k] == yt[k]).mean():.2%}")
''')
SOL = C.solution("solution.py", '''
def shift(x, dx, dy): return torch.roll(x, (dy, dx), (2, 3))
torch.manual_seed(0); aug = Digits(); opt = torch.optim.AdamW(aug.parameters(), lr=2e-3)
for epoch in range(6):
    for b in torch.randperm(len(A)).split(64):
        dx, dy = torch.randint(-5, 6, (2,)).tolist()
        opt.zero_grad(); F.cross_entropy(aug(shift(A[b], dx, dy)), B[b]).backward(); opt.step()
aug.eval(); print("shift   NumPy network      CNN   CNN trained with shifts")
for dx in (0, 2, 4, 6):
    s = shift(img(Xt), dx, 0)
    with torch.no_grad(): a, b = ((m(s).argmax(1).numpy() == yt).mean() for m in (cnn, aug))
    print(f"{dx:5d}   {score(params, s.numpy().reshape(-1, 784), yt):13.1%}   {a:6.1%}   {b:23.1%}")
''', ["A fully connected network has a separate weight for every pixel position, so a small shift gives it an unfamiliar input.",
      "Convolution and pooling help, but the final linear layer still depends on position. Training with shifts teaches it that position does not matter."])
C.run()
h = C["hist"]; n = len(h)
def frame(k, label, note):
    return {"label": label, "series": [S([[i, a] for i, (a, _) in enumerate(h[:k + 1])], "accent", label="train", width=2.2), S([[i, b] for i, (_, b) in enumerate(h[:k + 1])], "warn", label="validation", width=2.2)],
            "points": [{"x": i, "y": v, "tone": t, "r": 3} for i, (a, b) in enumerate(h[:k + 1]) for v, t in ((a, "accent"), (b, "warn"))],
            "vars": f"train {h[k][0]:.3f}, validation {h[k][1]:.3f}", "note": note}
trace = PLOT("The NumPy network learning", "Loss after each epoch, from the run above. The training loss is averaged during the epoch, while the weights are still improving.", [
    frame(1, "epochs 0-1", "**Both fall fast.** Validation starts lower than training, because it is measured at the end of the epoch with better weights."),
    frame(4, "epochs 0-4", "**The lines have crossed.** Training loss keeps dropping quickly and validation improves slowly: the network is starting to learn details of its own training images."),
    frame(n - 1, "all ten", f"**A wide gap, but not harm yet.** Validation is now about {h[-1][1] / h[-1][0]:.0f} times the training loss, and it has stopped improving over the last two epochs. More epochs would gain little. More data, or a network that knows about images, would.")],
    xlim=[-0.3, n - 0.7], ylim=[0, 0.5], xlabel="epoch", ylabel="loss", hint="Three steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("Read a handwritten digit from a 28 × 28 image. Everyone knows this dataset, which makes it ideal for checking yourself: if your own backpropagation is wrong, you will see it. You will write a network in NumPy, prove its gradient is correct, beat it with a small CNN, and look for what both get wrong."),
    DATA,
    P("Classes are roughly balanced, so accuracy is a fair metric. The baseline takes no design at all and already reaches 90.9 %. Every later model has to justify itself against that number."),
    H2("02", "numpy", "The network, written out"),
    DIAGRAM("flow", "Shapes for a batch of 64", "The backward pass visits the same boxes from right to left.", cols=5,
            nodes=[N("x", "x", "(64, 784)", "violet"), N("z", "xW₁ + b₁", "(64, 128)", "accent"), N("a", "ReLU", "(64, 128)", "accent"), N("o", "logits", "(64, 10)", "good"), N("l", "loss", "one number", "crit")],
            edges=[["x", "z"], ["z", "a"], ["a", "o", "W₂, b₂"], ["o", "l"]]),
    MATH("\\frac{\\partial L}{\\partial z} = \\frac{p - y}{n}, \\qquad \\frac{\\partial L}{\\partial W_2} = a^\\top \\frac{\\partial L}{\\partial z}, \\qquad \\frac{\\partial L}{\\partial a} = \\frac{\\partial L}{\\partial z} W_2^\\top", "Three lines are the whole backward pass. Lesson 1.4 derives them."),
    NET,
    P("Check the first loss before training. A network that knows nothing should score near ln 10 = 2.303. This one starts at 2.429, close enough. A value like 8 would mean the starting weights are too large."),
    H2("03", "check", "Prove the gradient"), CHECK,
    P("Two checks that share no code agree: finite differences to about 3 parts in 100 million, and PyTorch to the limits of 64-bit arithmetic. Do this whenever you write a backward pass by hand. A wrong gradient often still trains, just worse, so the loss curve alone will not tell you."),
    H2("04", "train", "Train it"), TRAIN, trace,
    H2("05", "cnn", "A CNN with a fifth of the parameters"), CNN,
    P("The CNN has 20,586 parameters against 101,770 and is still more accurate. It looks for the same small patterns everywhere in the image instead of learning each position separately. It also keeps the weights from its best validation epoch."),
    H2("06", "test", "The test set, and the mistakes"), TEST,
    P("The test set was not used for any decision, so these numbers are honest. Overall accuracy is only half of the story. The network is 99.9 % sure about some wrong answers, so a high confidence does not rule out a mistake. Still, refusing the unsure cases helps a lot: answering only above 0.90 confidence covers 95.2 % of the images with 99.54 % accuracy. A postal service could send the rest to a person."),
    CALLOUT("trap", "Choose the confidence limit on validation data", "The table above shows the trade-off on the test set, for information. If you *pick* the limit there, you have used the test set to make a decision, and its accuracy is no longer an honest estimate. Pick on validation, then report once on test."),
    EX("Shift the digits by a few pixels", "core", 35, ["Move every test image 2, 4 and 6 pixels to the right and test both networks again. Then train a second CNN on randomly shifted images. What do you gain, and what does it cost?"],
       ["Test the NumPy network and the CNN at each shift", "Train with shifts of up to 5 pixels in both directions", "Report the cost on unshifted images too"], "`torch.roll(x, (dy, dx), (2, 3))` shifts a whole batch.", SOL),
    P("The result surprises most people. A shift of 4 pixels, which you would hardly notice, takes the NumPy network from 97.1 % to 26.8 %. MNIST digits are all centred, so neither network learned to handle anything else. Training with shifts fixes most of it and costs 1.4 points on centred digits after the same six epochs."),
    CALLOUT("scenario", "98 % in the lab, 60 % at the counter", "A bank trains a digit reader on MNIST, gets 98 %, and installs it for paper forms. In use it misses many digits. Customers write off-centre, with thick pens, in boxes with printed borders. MNIST had none of that. The fix was not a bigger network. The team collected 2,000 images from its own forms, cropped and centred digits the same way in training and in use, and added shifts and line thickness as augmentation."),
]
L = lesson("10.1",
    lede="**Build the same digit reader twice: once with nothing but NumPy, once with PyTorch.** You will prove your own gradient is right, beat it with a network one fifth the size, and then break both by moving the digits a few pixels.",
    objectives=["Write forward and backward passes in NumPy", "Verify a gradient in two independent ways", "Beat a baseline and say by how much", "Analyse confident mistakes", "Test a model on inputs unlike its training data"],
    prerequisites=["0.4", "1.10", "2.2"], blocks=blocks,
    takeaways=["Start with a baseline: logistic regression already reaches about 91 %.", "Before training, the loss should be near ln(number of classes).", "Check a hand-written gradient against finite differences and autograd.", "The CNN was more accurate with a fifth of the parameters.", "High confidence does not rule out a mistake.", "Refusing uncertain cases trades coverage for accuracy.", "A good test score says nothing about inputs the test set lacks, such as shifted digits."],
    quiz=[Q("Your ten-class network has a loss of 9.8 before any training. What does that suggest?", ["The learning rate is far too low", "The starting weights are too large", "The test set has leaked into training", "Nothing, since any value is normal here"], 1, "An untrained ten-class model should score near 2.3. A much larger loss means it starts out very confident and wrong, typically because of the initial scale."),
          Q("Why check a hand-written gradient if the loss is going down?", ["The check makes training run faster", "A wrong gradient can still reduce the loss", "The optimiser needs the checked values", "Finite differences are more exact than calculus"], 1, "A missing term or a wrong scale often leaves a direction that is roughly downhill. The model trains, only worse than it should."),
          Q("Why does the CNN need fewer parameters than the dense network?", ["It is trained for many more epochs than the other", "It reuses the same filters everywhere", "It looks at smaller input images", "It has no bias terms in any layer"], 1, "One small filter is applied at every position. A dense layer has its own weight for each pair of pixel and unit."),
          Q("Validation loss is ten times the training loss but no longer falling. What is the best next step?", ["Train for many more epochs", "Add data, augmentation or structure", "Report the training loss in place of it", "Remove the validation set to train on more"], 1, "The network already fits its training data. What it lacks is information that generalises, and that comes from data or from structure such as convolution.")],
    interview=[IQ("Junior", "Walk me through training a digit classifier.", "Split, scale, baseline, model, loss, loop, validation, one test.", "I split off validation and test data, scale pixels to 0 to 1, and fit logistic regression as a baseline. Then a small CNN with cross-entropy and AdamW. I check that the first loss is near 2.3, watch the validation loss each epoch, and keep the best weights. At the end I evaluate once on the test set and look at the mistakes.", "**Likely follow-up:** *Why cross-entropy and not squared error?* Its gradient for the logits is simply probability minus truth, so a confident wrong answer gets a strong correction."),
               IQ("Mid", "How do you verify a custom backward pass?", "Finite differences in double precision, relative error, random weights.", "I compare it with central differences in 64-bit precision on a small batch, for random weights in each layer, and look at the *relative* error. Around 1e-7 or less is good, 1e-2 is a bug. I avoid points where a ReLU switches, since the derivative jumps there. In PyTorch, `torch.autograd.gradcheck` does this for a custom function.", "**Likely follow-up:** *Why not float32?* The difference between two nearly equal losses drowns in rounding error."),
               IQ("Senior", "Your model has 98 % accuracy on the test set and fails in the field. Where do you look?", "Distribution gap, measured, then preprocessing, data, monitoring.", "I assume the field data differs and measure how. I collect a few hundred real inputs, label them, and compare them with the test set. First I check preprocessing, because a different crop or scale is common and cheap to fix. Then I test suspected changes one at a time, such as shift, blur and contrast. In my digit project a 4-pixel shift alone took one network from 97 % to 27 %. The fix is data from the field plus augmentation that matches the change, and the new real sample becomes the test set that decides releases.", "**Likely follow-up:** *How would you have seen it earlier?* By testing on real inputs before launch and by monitoring input statistics and confidence afterwards.")])
emit(L, "courses/dl/lessons/10_projects/10.1.js", "Project: Handwritten Digits, NumPy to PyTorch")
