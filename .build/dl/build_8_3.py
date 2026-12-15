"""Lesson 8.3 — Diffusion Models."""
import math
from mk import (CALLOUT, Cells, DIAGRAM, EX, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
SCHED = C.code("The noise schedule (executed)", '''
import math, torch, torch.nn as nn, torch.nn.functional as F
T = 100
beta = torch.linspace(1e-3, 0.12, T)                             # variance of the noise added at each step
alpha_bar = torch.cumprod(1 - beta, 0)                           # share of the original variance left after t steps
print("  t   signal kept   noise added")
for t in (0, 10, 25, 50, 99):
    print(f"{t:3d}   {alpha_bar[t].sqrt():.3f}         {(1 - alpha_bar[t]).sqrt():.3f}")
''')
CLOSED = C.code("Jumping straight to step t gives the same distribution (executed)", '''
torch.manual_seed(0)
x0 = torch.full((200_000,), 2.0)
x = x0.clone()
for t in range(50):                                              # fifty small steps
    x = (1 - beta[t]).sqrt() * x + beta[t].sqrt() * torch.randn_like(x)
jump = alpha_bar[49].sqrt() * x0 + (1 - alpha_bar[49]).sqrt() * torch.randn_like(x0)      # one jump
print(f"step by step: mean {x.mean():.3f}, std {x.std():.3f}\\none jump    : mean {jump.mean():.3f}, std {jump.std():.3f}")
''')
DATA = C.code("A toy dataset we can see: two moons (executed)", '''
from sklearn.datasets import make_moons
X, label = make_moons(8000, noise=0.05, random_state=0)
X = torch.tensor(X, dtype=torch.float32); mean, std = X.mean(0), X.std(0)
X = (X - mean) / std                                             # diffusion assumes roughly unit scale
label = torch.tensor(label)
print("points:", tuple(X.shape), " std:", [round(v, 3) for v in X.std(0).tolist()])
''')
TRAIN = C.code("Training: guess the noise (executed)", '''
class Denoiser(nn.Module):
    """Predicts the noise in x_t. It is told t, because the right answer depends on how noisy the input is."""
    def __init__(self, classes=0, width=256):
        super().__init__()
        self.classes = classes
        self.net = nn.Sequential(nn.Linear(2 + 32 + (classes + 1 if classes else 0), width), nn.SiLU(),
                                 nn.Linear(width, width), nn.SiLU(), nn.Linear(width, width), nn.SiLU(), nn.Linear(width, 2))
    def forward(self, x, t, c=None):
        freq = torch.exp(-math.log(1000) * torch.arange(16) / 16)
        a = t[:, None].float() * freq
        parts = [x, a.sin(), a.cos()]                            # the same sinusoidal encoding as in a transformer
        if self.classes: parts.append(F.one_hot(c, self.classes + 1).float())
        return self.net(torch.cat(parts, 1))

def train(model, steps=8000, labels=None, drop=0.15):
    opt = torch.optim.Adam(model.parameters(), lr=1e-3)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps)
    for step in range(steps):
        i = torch.randint(0, len(X), (256,)); t = torch.randint(0, T, (256,)); eps = torch.randn(256, 2)
        xt = alpha_bar[t, None].sqrt() * X[i] + (1 - alpha_bar[t, None]).sqrt() * eps          # jump to step t
        c = None
        if labels is not None:
            c = labels[i].clone(); c[torch.rand(256) < drop] = model.classes                    # sometimes hide the label
        loss = F.mse_loss(model(xt, t, c), eps)
        opt.zero_grad(); loss.backward(); opt.step(); sched.step()
        if step % 2000 == 0 or step == steps - 1: print(f"step {step:4d}: loss {loss.item():.3f}")
    return model.eval()
torch.manual_seed(0)
model = train(Denoiser())
''')
SAMPLE = C.code("Sampling: start from noise and remove a little at a time (executed)", '''
@torch.no_grad()
def ddpm(predict, n):
    x = torch.randn(n, 2)
    for t in reversed(range(T)):
        eps = predict(x, torch.full((n,), t))
        x = (x - beta[t] / (1 - alpha_bar[t]).sqrt() * eps) / (1 - beta[t]).sqrt()             # remove the predicted noise
        if t: x = x + beta[t].sqrt() * torch.randn_like(x)                                      # and add a little back
    return x

@torch.no_grad()
def ddim(predict, n, steps):
    """Deterministic and can skip steps: estimate the clean point, then jump to the next noise level."""
    x = torch.randn(n, 2); ts = torch.linspace(T - 1, 0, steps).long().tolist()
    for k, t in enumerate(ts):
        eps = predict(x, torch.full((n,), t))
        clean = (x - (1 - alpha_bar[t]).sqrt() * eps) / alpha_bar[t].sqrt()
        prev = alpha_bar[ts[k + 1]] if k + 1 < len(ts) else torch.tensor(1.0)
        x = prev.sqrt() * clean + (1 - prev).sqrt() * eps
    return x

def report(name, s):
    off = torch.cdist(s, X).min(1).values.mean(); miss = torch.cdist(X[:2000], s).min(1).values.mean()
    print(f"{name:26s} sample to nearest data {off:.3f}   data to nearest sample {miss:.3f}")
torch.manual_seed(0)
report("fresh real data", (torch.tensor(make_moons(2000, noise=0.05, random_state=1)[0], dtype=torch.float32) - mean) / std)
report("pure noise", torch.randn(2000, 2))
report("DDPM, 100 network calls", ddpm(model, 2000))
for k in (50, 10, 4): report(f"DDIM, {k} network calls", ddim(model, 2000, k))
''')
GUIDE = C.code("Asking for a class: classifier-free guidance (executed)", '''
torch.manual_seed(0)
cond = train(Denoiser(classes=2), labels=label)
def guided(c, w):
    def predict(x, t):
        with_label = cond(x, t, torch.full((len(x),), c)); without = cond(x, t, torch.full((len(x),), 2))
        return without + w * (with_label - without)              # w > 1 pushes past the ordinary conditional answer
    return predict
def share_correct(s, c): return (label[torch.cdist(s, X).argmin(1)] == c).float().mean()
for w in (0.0, 1.0, 3.0):
    torch.manual_seed(0); s = ddpm(guided(1, w), 1000)
    print(f"guidance {w}: {share_correct(s, 1):.1%} land on moon 1   spread of the samples {s.std(0).mean():.3f}")
''')
C.data("frames", '''
torch.manual_seed(3); n = 260; x = torch.randn(n, 2); out = [{"t": T, "x": x.tolist()}]
with torch.no_grad():
    for t in reversed(range(T)):
        eps = model(x, torch.full((n,), t)); x = (x - beta[t] / (1 - alpha_bar[t]).sqrt() * eps) / (1 - beta[t]).sqrt()
        if t: x = x + beta[t].sqrt() * torch.randn_like(x)
        if t in (50, 25, 10, 0): out.append({"t": t, "x": x.tolist()})
print(json.dumps([{"t": f["t"], "x": [[round(a, 2), round(b, 2)] for a, b in f["x"]], "d": torch.cdist(torch.tensor(f["x"]), X).min(1).values.mean().item()} for f in out]))
''')
SOL = C.solution("solution.py", '''
@torch.no_grad()
def loss_by_t(predict):
    torch.manual_seed(0); out = []
    for t in (0, 5, 20, 50, 99):
        eps = torch.randn(4000, 2); xt = alpha_bar[t].sqrt() * X[:4000] + (1 - alpha_bar[t]).sqrt() * eps
        out.append(F.mse_loss(predict(xt, torch.full((4000,), t)), eps).item())
    return out
print("noise level t          0      5     20     50     99")
print("trained network  ", "  ".join(f"{v:.3f}" for v in loss_by_t(model)))
print("always predict 0 ", "  ".join(f"{v:.3f}" for v in loss_by_t(lambda x, t: torch.zeros_like(x))))
print("predict the input", "  ".join(f"{v:.3f}" for v in loss_by_t(lambda x, t: x)))
''', ["Predicting the noise is hard when there is almost none (t near 0) and easy when the input is nearly all noise (t near 99). Copying the input is almost a perfect answer there.",
      "So the average training loss hides a lot. A loss that looks stuck can still be improving at the levels that decide the fine detail. Judge diffusion models by their samples."])
C.run()
fr = []
for f in C["frames"]:
    note = {100: "**Pure noise.** 260 points drawn from a standard normal. Nothing about the data is in them.",
            50: "**Half-way.** Still looks like noise, and the distance to real data has not dropped. Nothing has gone wrong: most of the visible work happens in the later, low-noise steps.",
            25: "**t = 25.** A faint tilt appears and the distance starts to fall.", 10: "**t = 10.** Points move onto the curves.",
            0: "**Done.** Almost every point ended on one of the moons; a few strays remain between them. Each started from its own random position."}[f["t"]]
    fr.append({"label": f"t = {f['t']}", "points": [{"x": max(-3.1, min(3.1, a)), "y": max(-3.1, min(3.1, b)), "tone": "accent", "r": 2.6} for a, b in f["x"]],
               "vars": f"average distance to the nearest real point: {f['d']:.3f}", "note": note})
trace = PLOT("Noise becoming data", "The trained network's own samples at five moments of the 100-step reverse process.", fr, xlim=[-3.2, 3.2], ylim=[-3.2, 3.2], xlabel="x₁", ylabel="x₂", hint="Five steps")

blocks = [
    H2("01", "idea", "Learn to undo noise"),
    P("Take an image and add a little noise, again and again, until nothing is left but static. That direction is easy and needs no learning. Now train a network to undo **one small step**. Start from static, apply it many times, and you get a new image. That is a diffusion model, the method behind most current image generators."),
    DIAGRAM("flow", "Two directions", "The top row is fixed arithmetic. The bottom row is the network, called once per step.", cols=4,
            nodes=[N("a", "x₀", "data", "good"), N("b", "x₁ … ", "a little noise", "accent"), N("c", "x_t", "mostly noise", "warn"), N("d", "x_T", "pure noise", "crit")],
            edges=[["a", "b", "add noise"], ["b", "c"], ["c", "d"], ["d", "c", "denoise", "dashed"], ["c", "b", "", "dashed"], ["b", "a", "", "dashed"]]),
    H2("02", "forward", "Forward: adding noise"),
    MATH("x_t = \\sqrt{\\bar\\alpha_t}\\, x_0 + \\sqrt{1-\\bar\\alpha_t}\; \\varepsilon, \\qquad \\varepsilon \\sim \\mathcal N(0, I), \\qquad \\bar\\alpha_t = \\prod_{s\\le t}(1-\\beta_s)", "β is the variance added at each step. ᾱ is the share of the original variance that survives to step t."),
    SCHED, CLOSED,
    P("Adding Gaussian noise many times equals adding it once with a larger variance. That shortcut is what makes training cheap: pick a random step t and jump straight there."),
    H2("03", "train", "Training: guess the noise"),
    MATH("L = \\mathbb E_{x_0,\\, t,\\, \\varepsilon}\; \\big\\| \\varepsilon - \\varepsilon_\\theta(x_t, t) \\big\\|^2", "The network sees the noisy point and the step, and predicts the noise that was added. It is ordinary regression."),
    P("We use points in a plane instead of images, so you can watch the whole process. For images, only the network changes: a U-Net (2.8) or a transformer (8.4) in place of this small one."),
    DATA, TRAIN,
    P("The loss never goes near zero, and it should not. Much of the noise cannot be predicted from the noisy point. The exercise breaks this down by noise level."),
    H2("04", "sample", "Sampling"),
    SAMPLE, trace,
    P("The two columns check different failures. A large first number means samples fall off the data. A large second number means part of the data is never generated, which is the GAN's mode collapse. The baseline row shows what real data scores."),
    P("Training needed 100 noise levels. Sampling does not need 100 calls: **DDIM** skips levels. Here fifty calls score the same as a hundred, ten a little worse and four clearly worse. This matters because cost per image is the number of calls times the cost of the network."),
    H2("05", "guide", "Steering it"),
    P("To generate *what you ask for*, give the network a label or a text embedding as extra input. **Classifier-free guidance** trains one network with the label sometimes hidden, then exaggerates the difference the label makes:"),
    MATH("\\hat\\varepsilon = \\varepsilon_\\theta(x_t, \\varnothing) + w\\,\\big(\\varepsilon_\\theta(x_t, c) - \\varepsilon_\\theta(x_t, \\varnothing)\\big)", "w = 0 ignores the label, w = 1 is the ordinary conditional model, and w > 1 follows the label more strictly."),
    GUIDE,
    P("More guidance means samples follow the prompt more closely and vary less. It also doubles the cost, since each step calls the network twice."),
    TABLE(["Idea", "What it changes"], [
        ["Latent diffusion", "Runs in an autoencoder's code space (8.2) instead of on pixels, so the network handles far fewer values. Stable Diffusion works this way."],
        ["Text conditioning", "Cross-attention (4.5) from image positions to the tokens of the prompt"],
        ["Flow matching", "Learns a direction from noise to data along straighter paths; used by several recent image models"],
        ["Distillation", "Trains a student to do many steps in one to four"]]),
    CALLOUT("trap", "Getting the data scale wrong", "The method ends in noise with variance 1 and assumes data of a similar size. Feed it pixels from 0 to 255 and even the last step still shows the image, so sampling starts from something training never saw. Scale images to [−1, 1], and check that ᾱ at the last step is close to zero."),
    CALLOUT("insight", "Why it beat GANs", "The GAN's generator has to turn noise into an image in one jump while a second network keeps changing the target (2.13). Diffusion splits the job into many small regression problems with a fixed target. Training is stable and covers the whole data distribution. You pay at sampling time, with many calls instead of one."),
    EX("Where is the loss coming from?", "advanced", 30, [
        "Measure the trained network's loss separately at t = 0, 5, 20, 50 and 99. Compare it with two trivial predictors: always answer zero, and answer with the input itself. Explain the pattern."],
       ["At least 2,000 samples per noise level", "Include both trivial predictors", "Explain why the average loss is a poor guide to sample quality"],
       "At a high t the input is almost entirely noise. What does that make the easiest good answer?", SOL),
    CALLOUT("scenario", "The image feature that cost too much", "A design tool generates previews with 50 network calls per image and guidance, so 100 calls. Response time and GPU cost are both too high. The team measures quality against calls on its own prompts, moves previews to a distilled four-step model without guidance, and keeps the full sampler for final exports. Most of the saving comes from counting network calls, not from buying faster hardware."),
]
L = lesson("8.3",
    lede="**A diffusion model learns to remove a little noise, then uses that skill many times to turn static into data.** The training step is plain regression. This lesson builds one end to end on data small enough to watch.",
    objectives=["Add noise to any level in one step", "Train a network to predict the noise", "Sample with DDPM and with fewer DDIM steps", "Use classifier-free guidance", "Explain the cost and quality trade-offs of sampling"],
    prerequisites=["2.8", "8.2"], blocks=blocks,
    takeaways=["The forward process adds Gaussian noise and needs no learning.", "ᾱ_t lets you jump to any noise level directly, which makes training cheap.", "The loss is mean squared error between the true and the predicted noise.", "Sampling calls the network once per step, so steps set the cost.", "DDIM uses fewer steps with a trained model, with no retraining.", "Guidance above 1 follows the condition more closely and reduces variety.", "Judge by samples: the training loss mixes very easy and very hard noise levels."],
    quiz=[Q("What does the network predict in the standard training setup?", ["The class label belonging to the clean image", "The noise that was mixed into the input", "The next image in the training set", "The probability that the input is real"], 1, "It receives the noisy input and the step number, and regresses the noise. From that you can work out an estimate of the clean data."),
          Q("Why can training pick a random step t instead of simulating every step?", ["The network only needs the final step", "Noise steps combine into one Gaussian jump", "Each of the steps uses exactly the same noise value", "The loss is averaged over the whole batch"], 1, "A sum of independent Gaussian noises is Gaussian, so x_t can be drawn directly from x_0 with the cumulative factor ᾱ_t."),
          Q("You cut sampling from 50 DDIM steps to 10. What else must change?", ["The network must be retrained", "The dataset must be rescaled", "Nothing else has to change", "The schedule must be relearned"], 2, "DDIM reuses the trained network and jumps between a subset of the noise levels. Quality falls somewhat, and cost falls five-fold."),
          Q("Raising the guidance weight from 1 to 8 usually gives images that…", ["match the prompt more and vary less", "vary more and match the prompt less", "are generated in half of the time", "no longer depend on the starting noise"], 0, "Guidance amplifies what the condition contributes. Samples crowd toward the most typical answers, and very high values cause over-saturated images.")],
    interview=[IQ("Junior", "Explain diffusion models to someone who knows basic ML.", "Forward noise, learned reverse, regression loss.", "Take training images and mix in known amounts of random noise. Train a network to look at a noisy image and predict the noise in it, which is ordinary regression. To generate, start from pure noise and repeatedly subtract a little of the predicted noise. After many small steps you have a new image.", "**Likely follow-up:** *Why not remove it all in one step?* From heavy noise, many clean images are possible and the best single guess is a blurry average. Small steps commit gradually."),
               IQ("Mid", "How does classifier-free guidance work?", "Explains label dropout, extrapolation, and cost.", "During training the condition is hidden part of the time, so one network learns both conditional and unconditional predictions. At sampling I compute both and move past the conditional one by a factor w. A higher w follows the prompt more closely but reduces variety and can distort colours. It needs two predictions per step, so it doubles compute unless it is distilled away.", "**Likely follow-up:** *What does a negative prompt do?* It replaces the unconditional prediction with one for the unwanted content, so the extrapolation moves away from that."),
               IQ("Senior", "You must serve image generation with a two-second budget. What are your options?", "Works through steps, latent space, batching, precision and evaluation.", "Cost is calls times cost per call. I reduce calls with a better sampler, then with a distilled few-step model, and I drop guidance if the distilled model has it built in. I reduce the cost per call by working in a latent space, using half precision, compiling the network, and batching requests. Each change gets measured on our own prompts with a quality score and human comparison, because general benchmarks hide failures such as text or hands. I also decide whether previews and final images need the same quality.", "**Likely follow-up:** *What do you monitor?* Latency percentiles, queue time, safety-filter rate, and user signals such as regenerations per accepted image.")])
emit(L, "courses/dl/lessons/08_generative/8.3.js", "Diffusion Models")
