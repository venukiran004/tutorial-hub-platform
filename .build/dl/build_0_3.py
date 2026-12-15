"""Lesson 0.3 — Autograd: Gradients Without the Algebra."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, curve, emit, lesson)

C = Cells()
HAND = C.code("One neuron: gradients by hand and by autograd (executed)", '''
import torch
x, y = torch.tensor(2.0), torch.tensor(1.0)
w = torch.tensor(0.5, requires_grad=True)                        # "track everything done to this"
b = torch.tensor(0.1, requires_grad=True)

z = w * x + b                                                    # 1.1
a = torch.sigmoid(z)
loss = (a - y) ** 2
loss.backward()                                                  # fills w.grad and b.grad

with torch.no_grad():
    dz = 2 * (a - y) * a * (1 - a)                               # chain rule, written out
print(f"z={z.item():.4f}  a={a.item():.4f}  loss={loss.item():.4f}")
print(f"by hand : dL/dw = {(dz * x).item():.6f}   dL/db = {dz.item():.6f}")
print(f"autograd: dL/dw = {w.grad.item():.6f}   dL/db = {b.grad.item():.6f}")
print("the graph remembers how loss was made:", loss.grad_fn.name(), "<-", loss.grad_fn.next_functions[0][0].name())
''')
CHECK = C.code("Checking a gradient numerically (executed)", '''
def f(w):
    return (torch.sigmoid(w * 2.0 + 0.1) - 1.0) ** 2
w0 = torch.tensor(0.5, dtype=torch.float64, requires_grad=True)
exact, = torch.autograd.grad(f(w0), w0)
for h in (1e-1, 1e-3, 1e-5, 1e-13):
    approx = (f(w0.detach() + h) - f(w0.detach() - h)) / (2 * h)
    print(f"h={h:.0e}: numerical {approx.item():.10f}   |error| {abs(approx - exact).item():.1e}")
print("torch.autograd.gradcheck:", torch.autograd.gradcheck(f, (w0,)))
''')
ACC = C.code("Gradients add up until you clear them (executed)", '''
w = torch.tensor(3.0, requires_grad=True)
for step in range(3):
    (w ** 2).backward()                                          # the true gradient is always 6
    print(f"step {step}: w.grad = {w.grad.item()}")
w.grad = None                                                    # what optimizer.zero_grad() does
(w ** 2).backward(); print("after clearing:", w.grad.item())
''')
OFF = C.code("Turning tracking off (executed)", '''
w = torch.randn(1000, 1000, requires_grad=True)
tracked = w @ w
with torch.no_grad():
    plain = w @ w
cut = tracked.detach()
print("tracked:", tracked.requires_grad, "  no_grad:", plain.requires_grad, "  detach:", cut.requires_grad)
try:
    w += 1
except RuntimeError as e:
    print("in-place edit of a tracked leaf:", str(e)[:75])
with torch.no_grad():
    w += 1                                                       # fine: this is how an optimiser updates weights
print("inside no_grad it works; w still tracks:", w.requires_grad)
''')
FIT = C.code("Gradient descent with nothing but autograd (executed)", '''
torch.manual_seed(0)
X = torch.randn(200, 1) * 2
Y = 3.0 * X + 1.0 + 0.3 * torch.randn(200, 1)                    # true slope 3, true intercept 1
w, b = torch.zeros(1, requires_grad=True), torch.zeros(1, requires_grad=True)
lr, history = 0.1, []
for step in range(41):
    loss = ((X * w + b - Y) ** 2).mean()
    history.append((w.item(), b.item(), loss.item()))
    loss.backward()
    with torch.no_grad():
        for p in (w, b):
            p -= lr * p.grad
            p.grad = None
for s in (0, 1, 3, 10, 40):
    print(f"step {s:2d}: w={history[s][0]:.3f}  b={history[s][1]:.3f}  loss={history[s][2]:.4f}")
''')
C.data("fit", '''
print(json.dumps({"h": history[:12] + [history[40]], "pts": [[round(a, 3), round(c, 3)] for a, c in zip(X[:60, 0].tolist(), Y[:60, 0].tolist())]}))
''')
CUSTOM = C.code("Your own backward rule (executed)", '''
class SteepSign(torch.autograd.Function):
    """sign(x) has zero gradient almost everywhere; pass the gradient straight through instead."""
    @staticmethod
    def forward(ctx, x):
        return x.sign()
    @staticmethod
    def backward(ctx, grad):
        return grad
x = torch.tensor([-1.5, 0.3], requires_grad=True)
x.sign().sum().backward(); print("ordinary sign  :", x.grad.tolist())
x.grad = None
SteepSign.apply(x).sum().backward(); print("straight-through:", x.grad.tolist())
''')
SOL = C.solution("solution.py", '''
torch.manual_seed(0)
X, t = torch.randn(64, 3, dtype=torch.float64), torch.randint(0, 2, (64, 1)).double()
W1 = torch.randn(3, 5, dtype=torch.float64, requires_grad=True)
W2 = torch.randn(5, 1, dtype=torch.float64, requires_grad=True)
h = torch.tanh(X @ W1); p = torch.sigmoid(h @ W2)
loss = -(t * p.log() + (1 - t) * (1 - p).log()).mean()
loss.backward()
with torch.no_grad():
    d2 = (p - t) / len(X)                                        # sigmoid and cross-entropy simplify to this
    g2 = h.T @ d2
    g1 = X.T @ ((d2 @ W2.T) * (1 - h ** 2))
print(f"W2: max |difference| {(g2 - W2.grad).abs().max():.1e}")
print(f"W1: max |difference| {(g1 - W1.grad).abs().max():.1e}")
''', ["For a sigmoid output with binary cross-entropy, the gradient at the input of the sigmoid is simply `p - t`, divided by the batch size because the loss is a mean.",
      "Each weight gradient has the shape of its weight: (inputs transposed) @ (error at the outputs). If shapes do not match, a transpose is missing."])
C.run()
d = C["fit"]
pts = [{"x": a, "y": c, "tone": "muted", "r": 2.4} for a, c in d["pts"] if abs(a) < 4 and abs(c) < 11]
fr = []
for i, label in ((0, "step 0"), (1, "step 1"), (3, "step 3"), (6, "step 6"), (12, "step 40")):
    w, b, l = d["h"][i]
    note = {0: "**Before training.** w = 0 and b = 0, so the line is flat. The gradient of the loss says: increase both.",
            1: "**After one step.** autograd supplied both gradients; we moved each parameter by 0.1 times its gradient, downhill.",
            3: "**After three steps.** The slope is nearly right already. Its gradient is larger, because the inputs spread widely.",
            6: "**After six steps.** The intercept is still catching up.",
            12: "**After forty steps.** The line sits on the data. What remains of the loss is the noise we added, with variance about 0.09."}[i]
    fr.append({"label": label, "series": [S([[-4, round(-4 * w + b, 3)], [4, round(4 * w + b, 3)]], "accent", width=2.6, label="w·x + b")],
               "points": pts, "vars": f"w = {w:.3f}   b = {b:.3f}   loss = {l:.3f}", "note": note})
trace = PLOT("Fitting a line with autograd", "Sixty of the 200 points. The data was generated with slope 3 and intercept 1.", fr, xlim=[-4, 4], ylim=[-13, 17], xlabel="x", ylabel="y", hint="Five steps")

blocks = [
    H2("01", "why", "Why you never differentiate by hand again"),
    P("Training needs the gradient of the loss with respect to every weight. A modern network has millions. **Autograd** computes them all for you, exactly, by recording what you do to each tensor and replaying it backwards with the chain rule. Lesson 1.4 derives that process by hand. Here you learn to use it and to check it."),
    MATH("L = (\\sigma(wx+b) - y)^2 \\qquad \\frac{\\partial L}{\\partial w} = \\underbrace{2(a-y)}_{\\partial L/\\partial a}\;\\underbrace{a(1-a)}_{\\partial a/\\partial z}\;\\underbrace{x}_{\\partial z/\\partial w}", "One neuron: a = σ(z) and z = wx + b. Each factor is the derivative of one step."),
    HAND,
    DIAGRAM("flow", "The graph autograd recorded", "Forward fills the values from left to right. Backward multiplies the local derivatives from right to left.", cols=4,
            nodes=[N("w", "w = 0.5", "leaf: gets .grad", "violet"), N("z", "z = wx + b", "dz/dw = x = 2", "accent"), N("a", "a = σ(z)", "da/dz = a(1 − a)", "accent"), N("l", "L = (a − y)²", "dL/da = 2(a − y)", "warn"), N("b", "b = 0.1", "leaf: gets .grad", "violet")],
            edges=[["w", "z"], ["b", "z"], ["z", "a"], ["a", "l"]]),
    H2("02", "check", "Checking a gradient"),
    P("Nudge the input a little each way and see how much the output changes. The slope between the two is an independent estimate of the gradient. Use it whenever you write a custom layer or loss."),
    CHECK,
    P("The error shrinks as h shrinks, then grows again: at 1e-13 the two outputs are so close that subtracting them leaves mostly rounding error. Use `float64` and h around 1e-5."),
    H2("03", "rules", "Four rules that prevent most bugs"),
    TABLE(["Rule", "What happens if you forget"], [
        ["Call `zero_grad()` before each backward pass", "Gradients from old batches are added to the new one"],
        ["Use `torch.no_grad()` for evaluation", "Memory fills with graphs you never use"],
        ["Log `loss.item()`, not `loss`", "Keeping the tensor keeps its whole graph alive, so memory grows every step"],
        ["Use `detach()` to stop a gradient on purpose", "A branch you meant to freeze keeps learning (as with a GAN's generator, 2.13)"]]),
    ACC,
    CALLOUT("trap", "Forgetting zero_grad", "`backward()` **adds** to `.grad`. That is deliberate: it lets you build a large batch from several small ones (Lesson 9.3). Forget to clear it and each step uses the sum of all past gradients, so training becomes unstable and nothing tells you why."),
    OFF,
    H2("04", "fit", "A whole training run in ten lines"),
    FIT, trace,
    P("Everything later adds convenience to these lines: `nn.Module` holds the parameters, an optimiser does the update, a `DataLoader` supplies batches."),
    H2("05", "custom", "When autograd needs help"),
    P("Some functions have no useful derivative. Rounding is one: its gradient is zero almost everywhere, so nothing before it can learn. You can supply your own backward rule. The one below, the *straight-through estimator*, is how networks are trained with quantised weights (Lesson 9.2)."),
    CUSTOM,
    CALLOUT("insight", "Backward costs about as much as forward", "One backward pass gives the gradient for every parameter, at a small constant multiple of the cost of the forward pass. Checking numerically needs two forward passes *per parameter*. That difference is why networks with billions of weights can be trained at all."),
    EX("Derive a two-layer gradient and prove it", "core", 30, [
        "Build a network with one hidden layer of 5 tanh units and a sigmoid output, using two weight matrices and binary cross-entropy. Derive the gradient of both matrices by hand, write it with matrix operations, and compare with autograd."],
       ["Use float64", "No loops over examples", "Agreement to about 1e-15 for both matrices"],
       "Start at the output: the error at the input of the sigmoid is `p - t`. Carry it back through `W2`, then multiply by the tanh derivative `1 - h²`.", SOL),
    CALLOUT("scenario", "The run that died at step 9,000", "A training job runs for an hour and then crashes, out of memory, on a batch no bigger than the others. The log line was `losses.append(loss)`. Each stored loss kept its batch's entire graph alive. Changing it to `losses.append(loss.item())` fixed it. If memory grows steadily, look for a tensor you are keeping that still has a `grad_fn`."),
]
L = lesson("0.3",
    lede="**Autograd is the engine under every deep-learning framework.** You write the forward computation, and it returns exact gradients for every parameter. Know its four rules and you avoid the most common training bugs.",
    objectives=["Get exact gradients with requires_grad and backward", "Match autograd against the chain rule by hand", "Verify any gradient numerically", "Know when to use zero_grad, no_grad and detach", "Train a model using only autograd"],
    prerequisites=["0.2"], blocks=blocks,
    takeaways=["`requires_grad=True` records operations; `backward()` replays them with the chain rule.", "`.grad` accumulates, so clear it before every backward pass.", "Check custom gradients with central differences in float64, h near 1e-5.", "`no_grad` for evaluation and updates; `detach` to cut one branch.", "Store `loss.item()`, never `loss`, or the graphs pile up in memory.", "One backward pass gives all gradients for a few times the cost of the forward pass."],
    quiz=[Q("You call backward() twice on the same kind of loss without clearing. What is in .grad?", ["Only the second gradient", "The sum of both gradients", "The average of both gradients", "Nothing; it raises an error"], 1, "backward() adds to whatever is already stored. This is useful for gradient accumulation and a bug everywhere else, so call zero_grad() each step."),
          Q("Why does a numerical gradient get worse when h becomes extremely small?", ["The function stops being smooth at that scale", "Autograd switches to single precision", "Rounding error dominates the difference", "The chain rule no longer applies to it"], 2, "The two function values agree in nearly all their digits, so subtracting them leaves mostly rounding noise, which is then divided by a tiny number."),
          Q("Which line leaks memory during training?", ["total += loss.item()", "history.append(loss)", "with torch.no_grad(): evaluate()", "optimizer.zero_grad()"], 1, "The loss tensor holds a reference to its whole computation graph. Keeping it in a list keeps every graph. item() returns a plain Python number."),
          Q("What does x.detach() give you?", ["A copy of x with its gradient set to zero", "The same values, cut off from the graph", "A version of x that is moved to the CPU", "The gradient of the loss with respect to x"], 1, "It returns a tensor sharing the same data, which autograd treats as a constant. Gradients stop there, as in the discriminator step of a GAN.")],
    interview=[IQ("Junior", "Why do we call optimizer.zero_grad()?", "Says gradients accumulate, and why that is by design.", "`backward()` adds new gradients to the ones already stored. Without clearing, each update would use the sum of all past batches. The accumulation is deliberate, because it lets you split a large batch into small ones and step once.", "**Likely follow-up:** *Where in the loop should it go?* Anywhere between one step and the next backward pass. I put it right before backward so the two cannot be separated."),
               IQ("Mid", "What is the difference between no_grad, detach and eval()?", "Separates graph recording from layer behaviour.", "`no_grad` stops recording inside a block, which saves memory in evaluation. `detach` cuts one tensor from the graph so no gradient flows past it. `eval()` is unrelated to gradients: it changes how dropout and batch norm behave. Evaluation needs both `eval()` and `no_grad`.", "**Likely follow-up:** *And inference_mode?* It is a stricter, slightly faster no_grad. Tensors made inside it can never be used in autograd later, which suits serving."),
               IQ("Senior", "Why reverse mode and not forward mode for training?", "Explains cost in terms of inputs and outputs.", "Training has one output, the loss, and millions of inputs, the weights. Reverse mode computes the derivative of one output with respect to all inputs in one pass. Forward mode computes the derivative of all outputs along one input direction per pass, so it would need one pass per weight. The price of reverse mode is memory: the intermediate values of the forward pass must be kept, which is what gradient checkpointing trades against computation.", "**Likely follow-up:** *When is forward mode better?* With few inputs and many outputs, or when you need only a directional derivative, such as a Jacobian-vector product.")])
emit(L, "courses/dl/lessons/00_start/0.3.js", "Autograd: Gradients Without the Algebra")
