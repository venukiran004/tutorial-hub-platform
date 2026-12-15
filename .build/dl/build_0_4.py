"""Lesson 0.4 — nn.Module, DataLoader and a Training Loop You Can Trust."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, H2, IQ, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
MOD = C.code("A model is a class (executed)", '''
import copy, random, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from torch.utils.data import Dataset, DataLoader, random_split

class Classifier(nn.Module):
    def __init__(self, n_in=784, hidden=128, n_out=10, p=0.2):
        super().__init__()                                       # registers everything assigned below
        self.hidden = nn.Linear(n_in, hidden)
        self.drop = nn.Dropout(p)
        self.out = nn.Linear(hidden, n_out)
    def forward(self, x):                                        # (N, 1, 28, 28)
        x = x.flatten(1)                                         # (N, 784)
        x = self.drop(F.relu(self.hidden(x)))                    # (N, 128)
        return self.out(x)                                       # (N, 10) raw scores, no softmax

model = Classifier()
for name, p in model.named_parameters():
    print(f"{name:14s} {str(tuple(p.shape)):12s} {p.numel():>7,}")
print(f"{'total':27s} {sum(p.numel() for p in model.parameters()):>7,}")
''')
LIST = C.code("Layers in a plain list are invisible (executed)", '''
class Broken(nn.Module):
    def __init__(self):
        super().__init__(); self.layers = [nn.Linear(8, 8) for _ in range(3)]
class Fixed(nn.Module):
    def __init__(self):
        super().__init__(); self.layers = nn.ModuleList(nn.Linear(8, 8) for _ in range(3))
print("plain list :", len(list(Broken().parameters())), "parameter tensors for the optimiser")
print("ModuleList :", len(list(Fixed().parameters())), "parameter tensors for the optimiser")
''')
DATA = C.code("Dataset and DataLoader (executed)", '''
from torchvision import datasets
class Digits(Dataset):
    def __init__(self, train, n):
        d = datasets.MNIST("data", train=train, download=True)
        self.x, self.y = d.data[:n], d.targets[:n]
    def __len__(self): return len(self.y)
    def __getitem__(self, i):                                    # one example; transforms go here
        return (self.x[i][None].float() / 255 - 0.1307) / 0.3081, self.y[i]

full = Digits(train=True, n=6000)
train_set, val_set = random_split(full, [5000, 1000], generator=torch.Generator().manual_seed(0))
test_set = Digits(train=False, n=2000)
train_loader = DataLoader(train_set, batch_size=64, shuffle=True)
val_loader, test_loader = DataLoader(val_set, batch_size=256), DataLoader(test_set, batch_size=256)
x, y = next(iter(train_loader))
print("batch:", tuple(x.shape), tuple(y.shape), x.dtype, y.dtype, f"  {len(train_loader)} batches per epoch")
''')
LOOP = C.code("The training loop (executed)", '''
def set_seed(seed):
    random.seed(seed); np.random.seed(seed); torch.manual_seed(seed)

def run_epoch(model, loader, optimizer=None, device="cpu"):
    """One pass over the data. With an optimiser it trains; without, it only measures."""
    training = optimizer is not None
    model.train(training)                                        # switches dropout and batch norm
    total, correct, n = 0.0, 0, 0
    with torch.set_grad_enabled(training):
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            logits = model(x)
            loss = F.cross_entropy(logits, y)
            if training:
                optimizer.zero_grad(); loss.backward(); optimizer.step()
            total += loss.item() * len(y); correct += (logits.argmax(1) == y).sum().item(); n += len(y)
    return total / n, correct / n

def fit(model, train_loader, val_loader, epochs, lr=1e-3, patience=3, path="best.pt"):
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr)
    best, waited, history = float("inf"), 0, []
    for epoch in range(epochs):
        tl, ta = run_epoch(model, train_loader, optimizer)
        vl, va = run_epoch(model, val_loader)
        history.append((tl, vl, va))
        mark = ""
        if vl < best:
            best, waited, mark = vl, 0, "  saved"
            torch.save({"model": model.state_dict(), "optimizer": optimizer.state_dict(), "epoch": epoch, "val_loss": vl}, path)
        else:
            waited += 1
        print(f"epoch {epoch}: train loss {tl:.4f}  val loss {vl:.4f}  val accuracy {va:.1%}{mark}")
        if waited == patience:
            print("early stop: no improvement for", patience, "epochs"); break
    return history

set_seed(0)
model = Classifier()
history = fit(model, train_loader, val_loader, epochs=20)
''')
LOAD = C.code("Load the best checkpoint, then test once (executed)", '''
ckpt = torch.load("best.pt", weights_only=True)                  # loads tensors only, never arbitrary code
best = Classifier(); best.load_state_dict(ckpt["model"])
loss, acc = run_epoch(best, test_loader)
print(f"best epoch {ckpt['epoch']}; test loss {loss:.4f}, test accuracy {acc:.1%}")
''')
EVAL = C.code("What forgetting eval() does (executed)", '''
x, y = next(iter(test_loader))
with torch.no_grad():
    best.train(); a, b = best(x), best(x)
    print(f"train mode: same input twice differs by {(a - b).abs().max():.3f}; accuracy {(a.argmax(1) == y).float().mean():.1%}")
    best.eval();  a, b = best(x), best(x)
    print(f"eval mode : same input twice differs by {(a - b).abs().max():.3f}; accuracy {(a.argmax(1) == y).float().mean():.1%}")
''')
SEED = C.code("Same seed, same numbers (executed)", '''
def short(seed):
    set_seed(seed); m = Classifier(); opt = torch.optim.AdamW(m.parameters(), lr=1e-3)
    return run_epoch(m, train_loader, opt)[0]
print(f"seed 1: {short(1):.6f}   seed 1 again: {short(1):.6f}   seed 2: {short(2):.6f}")
''')
C.data("hist", 'print(json.dumps(history))')
SOL = C.solution("solution.py", '''
def train_steps(model, opt, epochs):
    for _ in range(epochs): loss = run_epoch(model, train_loader, opt)[0]
    return loss

set_seed(3); a = Classifier(); opt = torch.optim.AdamW(a.parameters(), lr=1e-3)
straight = train_steps(a, opt, 4)                                # four epochs without stopping

set_seed(3); b = Classifier(); opt = torch.optim.AdamW(b.parameters(), lr=1e-3)
train_steps(b, opt, 2)
torch.save({"model": b.state_dict(), "optimizer": opt.state_dict(), "rng": torch.get_rng_state()}, "resume.pt")

def resume(parts):
    s = torch.load("resume.pt", weights_only=True)
    m = Classifier(); m.load_state_dict(s["model"]); o = torch.optim.AdamW(m.parameters(), lr=1e-3)
    if "optimizer" in parts: o.load_state_dict(s["optimizer"])
    if "rng" in parts: torch.set_rng_state(s["rng"])
    return train_steps(m, o, 2)
print(f"no interruption             {straight:.6f}")
print(f"resumed with everything     {resume(('optimizer', 'rng')):.6f}")
print(f"optimiser state forgotten   {resume(('rng',)):.6f}")
''', ["Restoring the weights, the optimiser state and the random state reproduces the uninterrupted run exactly on a CPU.",
      "Without the optimiser state, Adam's running averages restart from zero, so the first steps after resuming have a different size. The loss here is not worse, only different: it is no longer the same run.",
      "Creating `Classifier()` uses random numbers, so the random state must be restored after the model is built."])
C.run()
h = C["hist"]
n = len(h); best = min(range(n), key=lambda i: h[i][1])
tr = [[i, round(a, 4)] for i, (a, _, _) in enumerate(h)]; va = [[i, round(b, 4)] for i, (_, b, _) in enumerate(h)]
steps = sorted({1, 3, best, n - 1})
fr = []
for i in steps:
    tail = " **This is the best epoch, and the checkpoint we keep.**" if i == best else (f" Training loss is still falling, but validation loss has not improved for {n - 1 - best} epochs, so we stop." if i == n - 1 else " Both curves are falling: the model is learning patterns that carry over to new digits.")
    fr.append({"label": f"epoch {i}", "series": [S(tr[:i + 1], "accent", label="training loss", width=2.4), S(va[:i + 1], "crit", label="validation loss", width=2.4)],
               "points": [{"x": min(i, best), "y": va[min(i, best)][1], "tone": "good", "r": 5}], "vars": f"train {h[i][0]:.3f}   validation {h[i][1]:.3f}   gap {h[i][1] - h[i][0]:.3f}",
               "note": f"After epoch {i}, training loss is {h[i][0]:.3f} and validation loss {h[i][1]:.3f}." + tail})
trace = PLOT("Early stopping, as it happened", "The losses printed above. Green marks the lowest validation loss so far.", fr, xlim=[-0.3, n - 0.5], ylim=[0, 0.75], xlabel="epoch", ylabel="loss", hint=f"{len(fr)} steps")

blocks = [
    H2("01", "module", "A model is a class with parameters"),
    P("`nn.Module` is a container. Assign a layer to `self` in `__init__` and PyTorch registers its weights. You describe the computation in `forward` and autograd handles the rest."),
    MOD,
    P("The model returns raw scores, called **logits**. `F.cross_entropy` applies the softmax itself, in a numerically stable way. Add your own softmax and training gets slower and weaker, with no error (Lesson 1.3)."),
    LIST,
    P("The broken model runs, and its layers never train, because the optimiser is never told about them. Use `nn.ModuleList` or `nn.Sequential`."),
    H2("02", "data", "Dataset and DataLoader"),
    P("A `Dataset` answers two questions: how many examples are there, and what is example `i`? A `DataLoader` shuffles, groups examples into batches, and can prepare them in parallel processes."),
    DATA,
    H2("03", "loop", "The loop"),
    DIAGRAM("steps", "One training step, in order", "Change the order and it still runs, and trains badly.", items=[
        {"label": "model.train()", "desc": "Dropout on; batch norm uses the batch's own statistics.", "tone": "violet"},
        {"label": "logits = model(x)", "desc": "Forward pass.", "tone": "accent"}, {"label": "loss = criterion(logits, y)", "desc": "One number.", "tone": "warn"},
        {"label": "optimizer.zero_grad()", "desc": "Clear the last batch's gradients.", "tone": "accent"}, {"label": "loss.backward()", "desc": "Fill .grad on every parameter.", "tone": "accent"},
        {"label": "optimizer.step()", "desc": "Update the weights.", "tone": "good"}]),
    LOOP, trace, LOAD,
    P("Three separate sets, three jobs. The training set fits the weights. The validation set decides when to stop and which settings to use. The test set is used **once**, at the end, so it stays an honest estimate."),
    P("Test accuracy is lower than validation accuracy here, and the reason is worth knowing. MNIST's test digits were written by different people from its training digits. Our validation set was cut from the training images, so it shares writers with them. **A validation set only predicts production if it is as different from the training data as production will be.**"),
    H2("04", "modes", "train() and eval()"),
    EVAL,
    CALLOUT("trap", "Evaluating in training mode", "Dropout keeps deleting random units and batch norm keeps using the current batch. Predictions change from call to call and the score drops. `model.eval()` switches both off. `torch.no_grad()` is a separate thing and does **not** do it for you."),
    H2("05", "repro", "Reproducibility and checkpoints"),
    SEED,
    TABLE(["Save this", "Because"], [
        ["Model `state_dict`", "The weights"], ["Optimiser `state_dict`", "Adam's running averages; without them a resumed run takes a wrong first step"], ["Scheduler state and epoch", "So the learning rate continues from the right place"],
        ["Random state", "So shuffling and dropout continue the same sequence"], ["Config and class names", "So someone else can rebuild the model in a year"]]),
    CALLOUT("insight", "Save state_dict, load with weights_only", "Saving the whole model object ties the file to your exact code. A `state_dict` is just names and tensors. `weights_only=True`, now the default, refuses to run code hidden inside the file. Never turn it off for a file you did not create."),
    P("On a GPU, full reproducibility also needs `torch.use_deterministic_algorithms(True)`, which can be slower. Without it, two runs with the same seed may differ in the last digits. Keras hides this loop behind `model.fit`; Lesson 1.11 compares the two."),
    EX("Stop and resume without a trace", "core", 30, [
        "Train for four epochs straight. Then train for two epochs, save a checkpoint, build everything again from scratch, load it, and train two more. The final losses must match to six decimals. Then leave out the optimiser state and see what changes."],
       ["Save the model, optimiser and random state", "Show that a full resume matches exactly", "Show the effect of forgetting the optimiser state"],
       "Build the new model before you restore the random state: creating layers uses random numbers.", SOL),
    CALLOUT("scenario", "Good in the notebook, worse in the service", "A classifier scores 94 % in its notebook and noticeably less behind an API, and two identical requests return different probabilities. The service loads the weights and never calls `eval()`, so dropout is still active. The team adds one line at start-up, and a test that sends the same image twice and requires equal answers."),
]
L = lesson("0.4",
    lede="**This is the training loop you will use for the rest of the course.** Build it once, with validation, early stopping and checkpoints, and every later model is a change to one class.",
    objectives=["Write a model as an nn.Module and count its parameters", "Serve batches with Dataset and DataLoader", "Write a training loop with validation and early stopping", "Use train and eval mode correctly", "Save, load and resume a run exactly"],
    prerequisites=["0.3"], blocks=blocks,
    takeaways=["Layers assigned to `self` are registered; layers in a plain list are not.", "Return logits and let `cross_entropy` apply the softmax.", "Order: forward, loss, zero_grad, backward, step.", "`eval()` changes layer behaviour; `no_grad()` stops recording. Evaluation needs both.", "Validation chooses, test reports, and the test set is used once.", "Checkpoint the optimiser and random state as well as the weights."],
    quiz=[Q("A model stores its layers in a Python list. What happens when you train it?", ["PyTorch raises an error in the constructor", "Those layers never receive any updates", "Training works but uses far more memory", "Only the first layer in the list is trained"], 1, "Modules in a plain list are not registered, so model.parameters() does not return them and the optimiser never changes them. nn.ModuleList fixes it."),
          Q("Your model ends with softmax and you train with F.cross_entropy. What is wrong?", ["The loss will always be exactly zero", "Softmax is applied twice, weakening gradients", "cross_entropy needs one-hot encoded labels here", "Nothing; this is the recommended way to do it"], 1, "cross_entropy applies log-softmax itself. A second softmax squashes the scores into a narrow range, so the loss cannot get near zero and gradients are small."),
          Q("Which set decides when early stopping triggers?", ["The training set", "The test set", "The validation set", "All three combined"], 2, "Stopping is a choice, so it uses validation data. Using the test set would make the final score optimistic, because you picked the epoch that suited it."),
          Q("What does torch.no_grad() do to dropout?", ["It switches dropout off", "It has no effect on it", "It doubles the drop rate", "It fixes the dropout mask"], 1, "no_grad only stops gradient recording. Dropout is controlled by the module's mode, so you need model.eval() as well.")],
    interview=[IQ("Junior", "Walk me through a PyTorch training step.", "Gives the order and the reason for each call.", "Put the model in training mode and take a batch. The forward pass gives logits, and the loss compares them with the labels. I clear old gradients because they accumulate, call backward to compute new ones, and step the optimiser. After each epoch I evaluate on validation data in eval mode without recording gradients, and save the weights if the loss improved.", "**Likely follow-up:** *Where would gradient clipping go?* Between backward and step, when the gradients exist and have not been used yet."),
               IQ("Mid", "Two runs with the same seed give different results. Why?", "Lists sources of randomness and how to control them.", "I look for an unseeded source: NumPy, Python's random, data-loader workers, or shuffling that depends on another call to the generator. On a GPU, some operations are non-deterministic unless I ask for deterministic versions, and different hardware or library versions can change the last digits. I seed everything, record versions, and report the average over several seeds, because a result that depends on one seed is not a result.", "**Likely follow-up:** *Is determinism worth the cost?* For debugging and tests, yes. For large training runs I usually accept small differences and report the spread."),
               IQ("Senior", "How would you make a training job survive interruption on cheap, preemptible machines?", "Covers what to save, how often, atomic writes and verification.", "Checkpoint the model, optimiser, scheduler, random state and position in the data, on a time interval set by how much work I can afford to lose. Write to a temporary file and rename it, so a crash never leaves a half-written checkpoint, and keep the last few. On start, the job looks for the newest valid checkpoint and continues. I test it by killing the job on purpose and checking that the loss curve matches an uninterrupted run.", "**Likely follow-up:** *What about the data order?* Either save the sampler's position or derive each epoch's shuffle from the seed and epoch number, so any epoch can be rebuilt.")])
emit(L, "courses/dl/lessons/00_start/0.4.js", "nn.Module, DataLoader and a Training Loop You Can Trust")
