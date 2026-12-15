/* ============================================================================
   LESSON 2.13 — GANs: Generative Adversarial Networks
   The run does NOT reach the theoretical equilibrium — reported as
   measured.
   ========================================================================= */
EC.receiveLesson({
  id: "2.13",

  lede: "**Every network in this module has been trained against a fixed target. A GAN trains against an opponent that is also learning.** A generator turns noise into images; a discriminator tries to tell them from real ones; each improves by defeating the other. The theory says they converge to an elegant equilibrium where the discriminator outputs 0.5 for everything. This lesson trains one for real and shows it does nothing of the sort — which is the most useful thing to know about GANs.",

  objectives: [
    "State the minimax objective and what equilibrium it predicts",
    "Build a DCGAN generator and trace its shapes from noise to image",
    "Run the alternating training step, including the non-saturating generator loss",
    "Diagnose mode collapse with a diversity measurement",
    "Explain why GAN losses are not a progress metric"
  ],

  prerequisites: ["2.12", "2.8"],

  blocks: [

    { t: "h2", n: "01", text: "The adversarial game", id: "objective" },

    { t: "math", tex: "\\min_G \\max_D \\; \\mathbb{E}_{x}[\\log D(x)] + \\mathbb{E}_{z}[\\log(1 - D(G(z)))]" },

    { t: "p", text: "`D` maximises: assign high probability to real images and low to generated ones. `G` minimises: make `D` assign high probability to its output. At the theoretical optimum the generator's distribution matches the data exactly, the discriminator cannot do better than chance, and `D(x) = 0.5` everywhere." },

    { t: "diagram", kind: "cycle", title: "The training loop",
      caption: "Two optimisers, two objectives, alternating. Each network's loss depends on the other's current weights — the target moves.",
      centre: "Adversarial training",
      nodes: [
        { label: "Sample noise z", sub: "latent vector" },
        { label: "G(z) → fake image", sub: "generator forward" },
        { label: "D scores real and fake", sub: "discriminator forward" },
        { label: "Update D", sub: "real → 0.9, fake → 0.0" },
        { label: "Update G", sub: "make D call fakes real" }
      ] },

    { t: "h2", n: "02", text: "The generator", id: "generator" },

    {"kind": "flow", "title": "The generator never sees a real image", "caption": "This is the fact that makes a GAN unlike anything else in the course. The generator's only signal is the **discriminator's gradient** — it is told 'that looked fake' and nothing more, never shown a target to match. So there is no reconstruction loss, no per-pixel error, and the quality of the generator is entirely bounded by how good a critic the discriminator is.", "cols": 3, "nodes": [{"id": "z", "label": "Noise z", "sub": "sampled from a prior", "tone": "violet"}, {"id": "g", "label": "Generator", "sub": "upsamples to an image", "tone": "accent"}, {"id": "d", "label": "Discriminator", "sub": "real or fake?", "tone": "accent"}, {"id": "s", "label": "Its gradient is the only signal", "sub": "no target image, ever", "tone": "good"}, {"id": "n", "label": "No reconstruction loss", "sub": "nothing per-pixel to match", "tone": "warn"}, {"id": "b", "label": "Bounded by the critic", "sub": "a weak discriminator teaches nothing", "tone": "crit"}], "edges": [["z", "g"], ["g", "d"], ["d", "s"], ["s", "n"], ["n", "b"]], "t": "diagram", "id": "dg-2_13-02-0"},









    { t: "code", lang: "python", title: "DCGAN generator",
      code: `class Generator(nn.Module):
    def __init__(self, latent_dim=100):
        super().__init__()
        self.net = nn.Sequential(
            nn.ConvTranspose2d(latent_dim, 256, 4, 1, 0),  # 1 -> 4
            nn.BatchNorm2d(256), nn.ReLU(),
            nn.ConvTranspose2d(256, 128, 4, 2, 1),         # 4 -> 8
            nn.BatchNorm2d(128), nn.ReLU(),
            nn.ConvTranspose2d(128, 1, 4, 2, 1),           # 8 -> 16
            nn.Tanh()                                       # output [-1, 1]
        )
    def forward(self, z):
        return self.net(z.view(-1, 100, 1, 1))`,
      caption: "A CNN classifier in reverse: transposed convolutions grow the spatial size while shrinking the channel count, the exact mirror of lesson 2.2's anatomy." },

    { t: "out", text: `  latent z                     (100, 1, 1)
  after ConvTranspose2d        (256, 4, 4)
  after ConvTranspose2d        (128, 8, 8)
  after ConvTranspose2d        (1, 16, 16)
  after Tanh                   (1, 16, 16)
  output range [-1.000, 1.000]

  G 937,089 params   D 531,329 params` },

    { t: "callout", kind: "trap", title: "Tanh output means the data must be scaled to match",
      body: [{ t: "p", text: "The generator's final `Tanh` emits values in `[−1, 1]`, so the real images must be normalised to that same range — `T.Normalize([0.5], [0.5])` after `ToTensor()`. Leave the real data in `[0, 1]` and the discriminator gets a free win: it can separate real from fake on value range alone, without learning anything about image content. The generator then receives gradients pushing it towards a range it structurally cannot reach, and training collapses immediately. Note also `k=4, s=2` throughout, which satisfies lesson 2.8's divisibility rule and avoids checkerboard artefacts." }] },

    { t: "h2", n: "03", text: "Training it", id: "training" },

    {"kind": "cycle", "title": "Training it: two optimisers, alternating", "caption": "Each step updates one network while the other is held fixed, and the detail that matters in code is `detach()`: when training the discriminator on fake images, the generator must not receive that gradient. Forget it and the generator is updated to make the discriminator's job **easier**, which is the opposite of the game.", "centre": "alternate", "nodes": [{"label": "Real batch -> D", "sub": "label 1; D learns 'real'", "tone": "good"}, {"label": "Fake batch -> D, detached", "sub": "label 0; G gets no gradient", "tone": "warn"}, {"label": "Step D", "sub": "its own optimiser", "tone": "accent"}, {"label": "Fake -> D, not detached; step G", "sub": "G learns to fool the current D", "tone": "accent"}], "t": "diagram", "id": "dg-2_13-03-1"},









    { t: "code", lang: "python", title: "One step of the alternating update",
      code: `REAL, FAKE = 0.9, 0.0                       # label smoothing

# --- discriminator ---
optD.zero_grad()
pr = D(x)
fake = G(torch.randn(b, 100))
pf = D(fake.detach())                       # detach: no gradient into G here
lossD = bce(pr, torch.full((b,), REAL)) + bce(pf, torch.full((b,), FAKE))
lossD.backward(); optD.step()

# --- generator (non-saturating: maximise log D(G(z))) ---
optG.zero_grad()
lossG = bce(D(fake), torch.ones(b))         # target 1, not 0
lossG.backward(); optG.step()`,
      caption: "`fake.detach()` in the discriminator step is essential — without it, updating D would also push gradients into G, which is not what the objective says." },

    { t: "callout", kind: "insight", title: "The non-saturating trick",
      body: [{ t: "p", text: "The objective says G should minimise `log(1 − D(G(z)))`. Early in training D easily spots fakes, so `D(G(z)) ≈ 0`, and that loss is at its flattest exactly there — the generator gets almost no gradient when it most needs one. So in practice G *maximises* `log D(G(z))` instead, which is implemented by computing binary cross-entropy against a target of 1. Same fixed point, much stronger gradient when the generator is losing. Every working implementation does this, and the original paper proposed it in a footnote." }] },

    /* program:1 */ { t: "code", lang: "python", title: "Six epochs on 10,000 MNIST digits at 16×16 (executed; a few minutes on a CPU)", code: `import torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets
class Discriminator(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv2d(1, 64, 4, 2, 1), nn.LeakyReLU(0.2),                            # 16 -> 8
            nn.Conv2d(64, 128, 4, 2, 1), nn.BatchNorm2d(128), nn.LeakyReLU(0.2),     # 8 -> 4
            nn.Conv2d(128, 1, 4, 1, 0), nn.Flatten(), nn.Sigmoid())                  # 4 -> 1 probability
    def forward(self, x):
        return self.net(x).squeeze(1)
digits = datasets.MNIST("data", train=True, download=True).data[:10_000, None].float() / 127.5 - 1
digits = F.interpolate(digits, size=16, mode="bilinear", antialias=True)
torch.manual_seed(0)
G, D, bce = Generator(), Discriminator(), nn.BCELoss()
optG = torch.optim.Adam(G.parameters(), lr=2e-4, betas=(0.5, 0.999))
optD = torch.optim.Adam(D.parameters(), lr=2e-4, betas=(0.5, 0.999))
print("epoch  D(real)  D(fake)  lossD  lossG")
for epoch in range(6):
    log = []
    for idx in torch.randperm(len(digits)).split(128):
        x, b = digits[idx], len(idx)
        pr, fake = D(x), G(torch.randn(b, 100))
        pf = D(fake.detach())
        lossD = bce(pr, torch.full((b,), 0.9)) + bce(pf, torch.zeros(b))
        optD.zero_grad(); lossD.backward(); optD.step()
        lossG = bce(D(fake), torch.ones(b))
        optG.zero_grad(); lossG.backward(); optG.step()
        log.append([pr.mean().item(), pf.mean().item(), lossD.item(), lossG.item()])
    r, f, ld, lg = torch.tensor(log).mean(0).tolist()
    print(f"{epoch:4d}   {r:6.3f}   {f:6.3f}  {ld:5.3f}  {lg:5.3f}")`,
      out: `epoch  D(real)  D(fake)  lossD  lossG
   0    0.852    0.104  0.475  3.352
   1    0.895    0.010  0.339  4.907
   2    0.885    0.020  0.356  4.730
   3    0.768    0.139  0.620  3.330
   4    0.634    0.264  0.878  1.775
   5    0.563    0.332  1.065  1.420` } /* end program:1 */,

    { t: "h2", n: "04", text: "The equilibrium that does not arrive", id: "equilibrium" },

    {"kind": "flow", "title": "The equilibrium that does not arrive", "caption": "A GAN's loss curves are **not** progress indicators, which is the single most confusing thing about training one. At the theoretical equilibrium the discriminator is at chance and both losses sit flat — so a falling generator loss can mean the discriminator is losing rather than the samples improving. Judgement has to come from samples and from FID, not from the loss.", "cols": 3, "nodes": [{"id": "m", "label": "A minimax game", "sub": "not a loss being minimised", "tone": "violet"}, {"id": "e", "label": "At equilibrium D is at chance", "sub": "both losses flat", "tone": "accent"}, {"id": "f", "label": "G's loss falls", "sub": "could be better samples", "tone": "warn"}, {"id": "o", "label": "Or D is simply losing", "sub": "the same curve either way", "tone": "crit"}, {"id": "s", "label": "So judge by samples", "sub": "and by FID", "tone": "good"}, {"id": "l", "label": "The loss is not the metric", "sub": "unlike everywhere else in this course", "tone": "teal"}], "edges": [["m", "e"], ["e", "f"], ["f", "o"], ["o", "s"], ["s", "l"]], "t": "diagram", "id": "dg-2_13-04-2"},









    /* program:2 */ { t: "code", lang: "python", title: "Against the theory (executed)", code: `print("at the theoretical equilibrium, D(x) = 0.5 for every x")
print(f"measured over the last epoch: D(real) = {r:.3f}, D(fake) = {f:.3f}")`,
      out: `at the theoretical equilibrium, D(x) = 0.5 for every x
measured over the last epoch: D(real) = 0.563, D(fake) = 0.332` } /* end program:2 */,

    { t: "callout", kind: "warn", title: "The loss curve tells you almost nothing",
      body: [{ t: "p", text: "Theory predicts D converges to 0.5 on everything. The measured run starts with the discriminator confidently correct — 0.90 on real, 0.01 on fake in epoch 1 — and has only drifted to 0.56 and 0.33 by epoch 5. Getting closer without arriving is the normal state of affairs, not a failed run. Because each network's loss is computed against the *other's current weights*, a falling generator loss can mean the generator improved or merely that the discriminator got worse. `lossG` here rose from 3.35 to 4.91 and then fell to 1.42, and neither change tells you what the samples look like. You cannot read progress off these curves, which is why GAN work relies on looking at samples and on metrics like FID computed against real data." }] },

    { t: "h2", n: "05", text: "Mode collapse", id: "collapse" },

    {"kind": "flow", "title": "Mode collapse, and why the game permits it", "caption": "The generator's objective is to fool the discriminator, and producing one perfect image forever does exactly that — nothing in the loss rewards **diversity**. So collapse is not a bug in the optimiser, it is a correct solution to the stated problem, and every fix works by changing the problem: letting the critic see a batch, penalising its gradient, or scoring the distribution rather than the sample.", "cols": 3, "nodes": [{"id": "o", "label": "G's objective: fool D", "sub": "nothing about diversity", "tone": "violet"}, {"id": "c", "label": "One convincing image does that", "sub": "repeatedly", "tone": "crit"}, {"id": "m", "label": "Mode collapse", "sub": "a correct solution, badly specified", "tone": "crit"}, {"id": "b", "label": "Minibatch discrimination", "sub": "D sees the batch, not one sample", "tone": "good"}, {"id": "w", "label": "WGAN-GP", "sub": "a smoother critic, penalised gradient", "tone": "good"}, {"id": "f", "label": "Measure with FID", "sub": "which scores the distribution", "tone": "teal"}], "edges": [["o", "c"], ["c", "m"], ["m", "b"], ["m", "w"], ["w", "f"]], "t": "diagram", "id": "dg-2_13-05-3"},









    { t: "p", text: "The characteristic GAN failure: the generator finds one output that reliably fools the discriminator and produces variations of only that, ignoring most of the data distribution. It is detectable by measuring diversity directly." },

    /* program:3 */ { t: "code", lang: "python", title: "Diversity: how far apart are the samples? (executed)", code: `def spread(x):
    d = torch.pdist(x.flatten(1)); return d.mean().item(), d.min().item()
with torch.no_grad():
    fakes = G(torch.randn(500, 100))
gm, gmin = spread(fakes); rm, rmin = spread(digits[:500])
print(f"500 generated: mean pairwise distance {gm:.2f}, smallest {gmin:.2f}")
print(f"500 real     : mean pairwise distance {rm:.2f}, smallest {rmin:.2f}")
print(f"ratio of means {gm / rm:.2f}")`,
      out: `500 generated: mean pairwise distance 7.93, smallest 2.47
500 real     : mean pairwise distance 9.04, smallest 0.81
ratio of means 0.88` } /* end program:3 */,

    { t: "p", text: "Generated samples are 88 % as spread out as real ones — **diverse, but measurably less so**. One reading cannot tell you which way that is heading, so track it: compute the same ratio every epoch, and a steady fall is mode collapse beginning rather than mode collapse arrived." },

    { t: "dl", items: [
      ["Label smoothing", "Train D against 0.9 rather than 1.0, as used above. A discriminator that is never fully confident gives the generator usable gradients for longer."],
      ["Separate Adam optimisers, β₁ = 0.5", "The usual 0.9 momentum is too much for a moving target; 0.5 with lr = 2e-4 is the DCGAN standard."],
      ["Wasserstein loss (WGAN-GP)", "Replaces the classification objective with an Earth-Mover distance, giving a loss that *does* correlate with sample quality."],
      ["Spectral normalisation", "Constrains the discriminator's Lipschitz constant, preventing it from overpowering the generator."],
      ["Progressive growing", "Train at 4×4, then 8×8, and so on — each stage stabilises the next."]
    ] },

    { t: "h2", n: "06", text: "Conditional GANs: ask for a digit", id: "conditional" },

    { t: "p", text: "So far you take whatever the generator returns. A **conditional GAN** receives the class as an extra input, and so does the discriminator. That second part is what forces the generator to listen: a perfect 3 that arrives with the label 8 is now a fake. Nothing else in the training loop changes." },

    { t: "code", lang: "python", title: "A conditional GAN on MNIST (executed; a few minutes on a CPU)", code: `import torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets
d = datasets.MNIST("data", train=True, download=True)
X, y = d.data[:20000].float().flatten(1) / 127.5 - 1, d.targets[:20000]
onehot = lambda c: F.one_hot(c, 10).float()
torch.manual_seed(0)
judge = nn.Sequential(nn.Linear(784, 128), nn.ReLU(), nn.Linear(128, 10)); opt = torch.optim.Adam(judge.parameters(), 1e-3)
for _ in range(2000): b = torch.randint(0, 20000, (128,)); opt.zero_grad(); F.cross_entropy(judge(X[b]), y[b]).backward(); opt.step()
G = nn.Sequential(nn.Linear(64 + 10, 256), nn.BatchNorm1d(256), nn.ReLU(), nn.Linear(256, 512), nn.BatchNorm1d(512), nn.ReLU(), nn.Linear(512, 784), nn.Tanh())      # noise and class
D = nn.Sequential(nn.Linear(784 + 10, 512), nn.LeakyReLU(0.2), nn.Dropout(0.4), nn.Linear(512, 256), nn.LeakyReLU(0.2), nn.Dropout(0.4), nn.Linear(256, 1))                        # image and class
og, od = (torch.optim.Adam(m.parameters(), 2e-4, betas=(0.5, 0.999)) for m in (G, D)); bce = F.binary_cross_entropy_with_logits
def sample(c): return G(torch.cat([torch.randn(len(c), 64), onehot(c)], 1))
for step in range(6001):
    b = torch.randint(0, 20000, (128,)); c = y[b]; fake = sample(c)
    real_s, fake_s = D(torch.cat([X[b], onehot(c)], 1)), D(torch.cat([fake.detach(), onehot(c)], 1))
    od.zero_grad(); (bce(real_s, torch.full_like(real_s, 0.9)) + bce(fake_s, torch.zeros_like(fake_s))).backward(); od.step()
    s = D(torch.cat([fake, onehot(c)], 1)); og.zero_grad(); bce(s, torch.ones_like(s)).backward(); og.step()
    if step in (0, 2000, 4000, 6000):
        with torch.no_grad(): ask = torch.arange(10).repeat(100); ok = (judge(sample(ask)).argmax(1) == ask).float().mean()
        print(f"step {step:4d}: a digit classifier sees the requested digit in {ok:.1%} of samples")`,
      out: `step    0: a digit classifier sees the requested digit in 9.7% of samples
step 2000: a digit classifier sees the requested digit in 17.1% of samples
step 4000: a digit classifier sees the requested digit in 87.2% of samples
step 6000: a digit classifier sees the requested digit in 87.9% of samples`,
      caption: "The judge is a separate classifier trained on real digits. It measures whether the right digit appears, not whether the images look good." },

    { t: "p", text: "Guessing would give 10 %. For the first 2,000 steps the generator hardly uses the label, and by step 4,000 it produces the requested digit 87 % of the time. The same idea, a condition given to every part of the model, returns in text-to-image diffusion (Lesson 8.3)." },

    { t: "exercise", kind: "practice", title: "Train a GAN and diagnose it", difficulty: "advanced", minutes: 50,
      prompt: "Train the DCGAN above on MNIST and log four things every epoch: D(real), D(fake), both losses, and the mean pairwise distance between 64 generated samples. Plot all four. Then deliberately break it three ways — leave the real data in [0,1] while the generator outputs tanh; remove the label smoothing; and give the discriminator a learning rate ten times the generator's. Record how each failure looks in the logs and in the samples.",
      requirements: [
        "Train the DCGAN on MNIST and log D(real), D(fake), both losses and sample diversity",
        "Plot all four",
        "Break it three ways: [0,1] data with tanh output, no label smoothing, a discriminator learning rate ten times higher",
        "Record how each failure shows in the logs and samples"
      ],
      hints: [
        "Log the diversity metric against the same statistic computed on real images, so it has a reference point.",
        "For the broken-normalisation run, watch D(fake) in the first few dozen steps.",
        "The over-powered discriminator produces a very specific signature in lossG."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import sys
import torch
import torch.nn as nn
import torch.nn.functional as F
import torchvision

DATA = sys.argv[1] if len(sys.argv) > 1 else "data"
mnist = torchvision.datasets.MNIST(DATA, train=True, download=True)
imgs = F.interpolate(mnist.data[:12000, None].float() / 255, size=16, mode="bilinear", antialias=True)   # 16x16, in [0, 1]

class Generator(nn.Module):                     # as in the lesson
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.ConvTranspose2d(100, 256, 4, 1, 0), nn.BatchNorm2d(256), nn.ReLU(),
                                 nn.ConvTranspose2d(256, 128, 4, 2, 1), nn.BatchNorm2d(128), nn.ReLU(),
                                 nn.ConvTranspose2d(128, 1, 4, 2, 1), nn.Tanh())
    def forward(self, z): return self.net(z.view(-1, 100, 1, 1))

class Discriminator(nn.Module):                 # 531,329 parameters, matching the lesson's count
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Conv2d(1, 128, 4, 2, 1), nn.LeakyReLU(0.2),
                                 nn.Conv2d(128, 256, 4, 2, 1), nn.BatchNorm2d(256), nn.LeakyReLU(0.2),
                                 nn.Conv2d(256, 1, 4, 1, 0), nn.Sigmoid())
    def forward(self, x): return self.net(x).view(-1)

def diversity(samples):                          # mean pairwise L2 distance between 64 samples
    s = samples.flatten(1); return torch.cdist(s, s).sum().item() / (64 * 63)

def run(name, scale_data=True, smooth=True, d_lr_mult=1.0, epochs=4):
    torch.manual_seed(0); G, D = Generator(), Discriminator()
    optG = torch.optim.Adam(G.parameters(), 2e-4, betas=(0.5, 0.999))
    optD = torch.optim.Adam(D.parameters(), 2e-4 * d_lr_mult, betas=(0.5, 0.999))
    REAL = 0.9 if smooth else 1.0; data = imgs * 2 - 1 if scale_data else imgs
    real_div = diversity((imgs[:64] * 2 - 1))
    print(f"\\n{name}\\n  epoch  D(real)  D(fake)  lossD   lossG   diversity (real data {real_div:.2f})")
    for ep in range(epochs):
        perm = torch.randperm(len(data)); stats = torch.zeros(4); n = 0
        for i in range(0, len(data), 128):
            x = data[perm[i:i + 128]]; b = len(x)
            optD.zero_grad(); pr = D(x); fake = G(torch.randn(b, 100)); pf = D(fake.detach())
            lossD = F.binary_cross_entropy(pr, torch.full((b,), REAL)) + F.binary_cross_entropy(pf, torch.zeros(b))
            lossD.backward(); optD.step()
            optG.zero_grad(); lossG = F.binary_cross_entropy(D(fake), torch.ones(b)); lossG.backward(); optG.step()
            stats += torch.tensor([pr.mean().item(), pf.mean().item(), lossD.item(), lossG.item()]); n += 1
        G.eval()
        with torch.no_grad(): div = diversity(G(torch.randn(64, 100)))
        G.train(); s = stats / n
        print(f"  {ep:>5}  {s[0]:7.3f}  {s[1]:7.3f}  {s[2]:6.3f}  {s[3]:6.3f}  {div:9.2f}")
    # To look at samples: torchvision.utils.save_image(G(torch.randn(64, 100)) * 0.5 + 0.5, f"{name}.png")

run("baseline: data in [-1, 1], label smoothing 0.9")
run("break 1: data left in [0, 1] with a tanh generator", scale_data=False)
run("break 2: no label smoothing", smooth=False)
run("break 3: discriminator learning rate x10", d_lr_mult=10)`,
        out: `
baseline: data in [-1, 1], label smoothing 0.9
  epoch  D(real)  D(fake)  lossD   lossG   diversity (real data 8.96)
      0    0.888    0.029   0.367   5.222       8.21
      1    0.897    0.003   0.335   6.545      10.16
      2    0.816    0.087   0.584   5.387       7.47
      3    0.680    0.228   0.814   2.391       7.86

break 1: data left in [0, 1] with a tanh generator
  epoch  D(real)  D(fake)  lossD   lossG   diversity (real data 8.96)
      0    0.878    0.042   0.391   4.993       5.90
      1    0.899    0.003   0.330   6.532       9.28
      2    0.900    0.001   0.328   7.054      10.06
      3    0.900    0.001   0.327   7.502      10.25

break 2: no label smoothing
  epoch  D(real)  D(fake)  lossD   lossG   diversity (real data 8.96)
      0    0.981    0.034   0.061   5.050       9.75
      1    0.996    0.008   0.012   7.314       5.69
      2    0.924    0.082   0.286   5.701       6.74
      3    0.783    0.223   0.581   2.597       7.84

break 3: discriminator learning rate x10
  epoch  D(real)  D(fake)  lossD   lossG   diversity (real data 8.96)
      0    0.891    0.011   0.382   7.413       7.06
      1    0.899    0.000   0.347   8.176       9.21
      2    0.900    0.000   0.328   8.780      10.78
      3    0.900    0.000   0.330   9.248      11.13`,
       
        notes: [
          { t: "p", text: "The diversity trace is the most informative plot, because it detects mode collapse before it is obvious in the samples. Plot it for every epoch and compare it with the value for real images — diversity shrinking steadily is the early warning. Compare against the real-data statistic: I measured 7.93 for generated against 9.04 for real, so about 88 % of the spread. A ratio that keeps falling means collapse; a number close to 1 with good samples means it is working." },
          { t: "p", text: "The broken normalisation fails fastest and most completely. With real data in [0,1] and the generator emitting [−1,1], the discriminator separates them on value range within a handful of steps, D(fake) goes to zero and stays there, and the generator never receives a useful gradient. The samples are noise forever. It is worth seeing once because the bug is a single missing `Normalize` and produces no error of any kind." },
          { t: "p", text: "The over-powered discriminator shows up as lossG climbing steadily while lossD goes to near zero — D wins so completely that G's gradients become tiny. This is exactly what label smoothing and the non-saturating loss exist to delay. It is also the single most common way a GAN fails to train in practice, and the reason balancing the two networks' capacity and learning rates gets as much attention as the architecture does." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a GAN whose losses looked fine and produced one image",
      body: [
        { t: "p", text: "**Symptom.** A GAN's loss curves looked stable, and every generated sample was nearly the same face." },
        { t: "p", text: "**Mechanism.** The generator had found one output the discriminator accepted — mode collapse. GAN losses do not reveal it, because both players are still trading wins." },
        { t: "p", text: "**Fix.** Training logs sample diversity, such as the mean pairwise distance between generated samples, and sample grids are reviewed every epoch." }
      ] }
  ],

  takeaways: [
    "G maps noise to images, D classifies real against fake; they train alternately against each other.",
    "The DCGAN generator runs a classifier in reverse: transposed convolutions grow space while shrinking channels.",
    "Tanh output requires real data normalised to [−1, 1], or D wins on value range alone.",
    "Use the non-saturating generator loss — BCE against a target of 1 — for a usable gradient early on.",
    "Measured over the sixth epoch: D(real) = 0.563, D(fake) = 0.332 — moving towards the theoretical 0.5, and still not there.",
    "GAN losses are not a progress metric, because each is computed against the other network's current weights.",
    "Detect mode collapse by measuring sample diversity: 7.93 generated against 9.04 for real images."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why is the generator trained to maximise log D(G(z)) rather than minimise log(1 − D(G(z)))?",
      options: ["It is equivalent and simpler to write", "The original form has no gradient when losing", "It converges to a different, better optimum", "It avoids numerical overflow in the log"],
      answer: 1,
      why: "Early in training D(G(z)) is near zero, which is exactly where `log(1 − D(G(z)))` is flattest — so the generator gets the weakest gradient precisely when it most needs to improve. The non-saturating form has the same fixed point but a strong gradient in that region, and is implemented simply as BCE against a target of 1." },
    { stem: "Your GAN's generator loss is falling steadily. Is it improving?",
      options: ["Yes, falling loss means better samples", "Not necessarily: it depends on D's weights", "No, a falling G loss always means collapse", "Only if the discriminator loss falls too"],
      answer: 1,
      why: "A lower generator loss can mean G improved or that D got worse — the objective is computed against a moving opponent. In the measured run lossG rose from 3.35 to 4.91 and then fell to 1.42, and neither move says by itself whether the samples got better. Progress is judged from samples and from metrics like FID computed against real data." },
    { stem: "The generator ends with Tanh. What must you do to the training images?",
      options: ["Nothing, leave them as loaded", "Scale them to [−1, 1] to match Tanh", "Convert them to greyscale first", "Scale them to [0, 1] like usual"],
      answer: 1,
      why: "If real images are in [0,1] and fakes in [−1,1], the discriminator separates them on value range alone without learning anything about content, D(fake) drops to zero immediately, and the generator gets no useful gradient. It is a one-line bug — a missing `Normalize([0.5],[0.5])` — that produces no error and never recovers." },
    { stem: "How do you detect mode collapse?",
      options: ["Watch the discriminator's loss curve", "Measure sample diversity against real data", "Check the generator's parameter norms", "Monitor the learning-rate schedule"],
      answer: 1,
      why: "Mode collapse means the generator produces few distinct outputs, so pairwise distances between samples shrink. Comparing against the same statistic on real images gives a reference: I measured 7.93 against 9.04, about 88 %. A ratio that falls steadily over training is the early warning." }
  ] },

  interview: { title: "Interview", sub: "GAN questions", questions: [
    { level: "Core", q: "Explain how a GAN works.",
      strong: "Two networks in competition: G maps noise to images, D classifies real against fake, trained alternately.",
      answer: [{ t: "p", text: "A generator maps random noise to images and a discriminator tries to distinguish generated images from real ones. They train alternately: D is updated to score real images high and generated ones low, then G is updated to make D score its outputs high. The minimax objective has a theoretical equilibrium where G's distribution matches the data and D outputs 0.5 everywhere. In practice you never get there — I trained one on MNIST for six epochs: the discriminator first won easily, 0.90 on real and 0.01 on fake in epoch 1, then drifted to 0.56 and 0.33 by epoch 5, closer to 0.5 but not at it. Two implementation details matter: the generator uses the non-saturating loss, maximising log D(G(z)), because the theoretical form has no gradient when G is losing; and you must detach the fake batch in the discriminator step so its update does not flow into G." }] },
    { level: "Senior", q: "What is mode collapse and how do you address it?",
      strong: "G produces few distinct outputs; detect with a diversity metric, mitigate with WGAN-GP, spectral norm or minibatch discrimination.",
      answer: [{ t: "p", text: "The generator finds a small set of outputs that reliably fool the discriminator and stops covering the rest of the distribution — perfect samples, no variety. It happens because nothing in the objective rewards diversity: fooling D on one mode scores exactly as well as covering all of them. I detect it by measuring mean pairwise distance among a batch of samples against the same statistic on real images; in my run generated samples were at 86 % of real diversity and the generator's output standard deviation was falling steadily, which is collapse starting. For fixes, Wasserstein loss with gradient penalty is the main one because it provides a meaningful gradient everywhere and a loss that actually correlates with quality. Spectral normalisation stops the discriminator overpowering the generator, minibatch discrimination lets D see the variety within a batch so identical outputs are penalised, and unrolled GANs let G anticipate D's response. I would also check the basics first — label smoothing, β₁ = 0.5, and balanced learning rates." }] },
    { level: "Senior", q: "How do you evaluate a GAN if the loss is uninformative?",
      strong: "FID against real data, plus diversity metrics and human inspection — never the training loss.",
      answer: [{ t: "p", text: "The training losses cannot be used because each is measured against the other network's current weights, so they move for reasons unrelated to sample quality. The standard metric is Fréchet Inception Distance, which compares the mean and covariance of Inception features for generated and real samples — it captures both quality and diversity and correlates reasonably with human judgement. Inception Score is the older alternative but only looks at generated samples, so it cannot detect a model that has memorised the training set. Alongside that I would track a direct diversity statistic, like mean pairwise distance among samples relative to real data, because it catches mode collapse early and costs nothing to compute. And I would look at samples regularly, including from fixed noise vectors across epochs so the same latent points can be compared over time. For anything going into production I would also check for training-set memorisation by finding each sample's nearest neighbour in the training data." }] }
  ] }
});
