"""Lesson 8.2 — Autoencoders and Variational Autoencoders."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
AE = C.code("An autoencoder, and the linear model it has to beat (executed)", '''
import math, torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets
def load(train, n):
    d = datasets.MNIST("data", train=train, download=True)
    return d.data[:n].float().flatten(1) / 255, d.targets[:n]
(X, y), (Xt, yt) = load(True, 20000), load(False, 3000)

def train_ae(k, epochs=8):
    torch.manual_seed(0)
    enc = nn.Sequential(nn.Linear(784, 256), nn.ReLU(), nn.Linear(256, k))             # 784 -> k: the bottleneck
    dec = nn.Sequential(nn.Linear(k, 256), nn.ReLU(), nn.Linear(256, 784), nn.Sigmoid())
    opt = torch.optim.Adam([*enc.parameters(), *dec.parameters()], lr=1e-3)
    for _ in range(epochs):
        for b in torch.randperm(len(X)).split(128):
            loss = F.mse_loss(dec(enc(X[b])), X[b])                                    # the target is the input
            opt.zero_grad(); loss.backward(); opt.step()
    return enc, dec

mean = X.mean(0); V = torch.linalg.svd(X - mean, full_matrices=False)[2]               # PCA directions
print("code size   PCA error   autoencoder error")
with torch.no_grad(): print(f"{0:9d}   {F.mse_loss(mean.expand_as(Xt), Xt):.4f}      (always predicting the mean image)")
for k in (2, 8, 32):
    enc, dec = train_ae(k)
    with torch.no_grad():
        pca = (Xt - mean) @ V[:k].T @ V[:k] + mean
        print(f"{k:9d}   {F.mse_loss(pca, Xt):.4f}      {F.mse_loss(dec(enc(Xt)), Xt):.4f}")
''')
HOLES = C.code("The space between codes is empty (executed)", '''
enc, dec = train_ae(8)
with torch.no_grad():
    z = enc(X)
    print("code mean:", [round(v, 1) for v in z.mean(0).tolist()])
    print("code std :", [round(v, 1) for v in z.std(0).tolist()])

torch.manual_seed(0)
judge = nn.Sequential(nn.Linear(784, 256), nn.ReLU(), nn.Linear(256, 10))              # a digit classifier, to inspect samples
opt = torch.optim.Adam(judge.parameters(), lr=1e-3)
for _ in range(5):
    for b in torch.randperm(len(X)).split(128):
        opt.zero_grad(); F.cross_entropy(judge(X[b]), y[b]).backward(); opt.step()
@torch.no_grad()
def inspect(name, imgs):
    p = judge(imgs).softmax(1); counts = p.argmax(1).bincount(minlength=10) / len(p)
    spread = torch.pdist(imgs[:500]).mean()
    print(f"{name:24s} confident (over 90%): {(p.max(1).values > 0.9).float().mean():5.1%}   most common digit: {counts.max():5.1%}   variety: {spread:.2f}")
with torch.no_grad():
    print(f"the classifier is right on {(judge(Xt).argmax(1) == yt).float().mean():.1%} of real test digits")
    inspect("real test digits", Xt)
    inspect("rebuilt test digits", dec(enc(Xt)))
    torch.manual_seed(0); inspect("decoded N(0, 1) samples", dec(torch.randn(3000, 8)))
''')
KL = C.code("The KL term by hand and by PyTorch (executed)", '''
mu, logvar = torch.tensor([0.5, -1.0]), torch.tensor([0.0, math.log(0.25)])            # standard deviations 1 and 0.5
kl = 0.5 * (mu**2 + logvar.exp() - 1 - logvar)
q = torch.distributions.Normal(mu, (0.5 * logvar).exp())
print("by hand :", [round(v, 4) for v in kl.tolist()])
print("PyTorch :", [round(v, 4) for v in torch.distributions.kl_divergence(q, torch.distributions.Normal(0.0, 1.0)).tolist()])
print("at mu=0, sigma=1 the penalty is", 0.5 * (0 + 1 - 1 - 0))
''')
VAE = C.code("A VAE in thirty lines (executed)", '''
class VAE(nn.Module):
    def __init__(self, k=8):
        super().__init__()
        self.enc = nn.Sequential(nn.Linear(784, 256), nn.ReLU())
        self.mu, self.logvar = nn.Linear(256, k), nn.Linear(256, k)
        self.dec = nn.Sequential(nn.Linear(k, 256), nn.ReLU(), nn.Linear(256, 784))    # logits
    def encode(self, x):
        h = self.enc(x); return self.mu(h), self.logvar(h)
    def forward(self, x):
        mu, logvar = self.encode(x)
        z = mu + (0.5 * logvar).exp() * torch.randn_like(mu)                           # the reparameterisation trick
        return self.dec(z), mu, logvar

def parts(model, x):
    """Reconstruction error and KL, each summed over pixels or code and averaged over images."""
    out, mu, logvar = model(x)
    rec = F.binary_cross_entropy_with_logits(out, x, reduction="sum") / len(x)
    kl = 0.5 * (mu**2 + logvar.exp() - 1 - logvar).sum(1).mean()
    return rec, kl

def train_vae(beta=1.0, k=8, epochs=10):
    torch.manual_seed(0); m = VAE(k); opt = torch.optim.Adam(m.parameters(), lr=1e-3)
    for _ in range(epochs):
        for b in torch.randperm(len(X)).split(128):
            rec, kl = parts(m, X[b]); opt.zero_grad(); (rec + beta * kl).backward(); opt.step()
    return m
vae = train_vae()
with torch.no_grad(): rec, kl = parts(vae, Xt)
print(f"test: reconstruction {rec:.1f} nats, KL {kl:.1f} nats, total (negative ELBO) {rec + kl:.1f}")
''')
GEN = C.code("Now the prior can be sampled (executed)", '''
with torch.no_grad():
    mu, logvar = vae.encode(X)
    print("code mean:", [round(v, 2) for v in mu.mean(0).tolist()])
    print("code std :", [round(v, 2) for v in (mu.var(0) + logvar.exp().mean(0)).sqrt().tolist()])
    torch.manual_seed(0)
    inspect("decoded N(0, 1) samples", torch.sigmoid(vae.dec(torch.randn(3000, 8))))
''')
BETA = C.code("Turning the KL weight up and down (executed)", '''
for beta in (0.1, 1.0, 4.0, 20.0):
    m = train_vae(beta, epochs=6)
    with torch.no_grad():
        rec, kl = parts(m, Xt); torch.manual_seed(0); fake = torch.sigmoid(m.dec(torch.randn(3000, 8)))
    print(f"beta {beta:4.1f}: reconstruction {rec:6.1f}, KL {kl:4.1f}")
    inspect("   samples", fake)
''')
C.data("lat", '''
out = []; sel = torch.cat([torch.where(yt == c)[0][:40] for c in (0, 1, 4, 7)])
def rec2(step, m, kind):
    with torch.no_grad():
        mu = m.encode(Xt[sel])[0]; allz = m.encode(Xt)[0]
    out.append({"kind": kind, "z": [[round(a, 2), round(b, 2)] for a, b in mu.tolist()], "lab": yt[sel].tolist(), "std": [round(v, 2) for v in allz.std(0).tolist()]})
for beta in (0.0, 1.0):
    torch.manual_seed(0); m = VAE(2); o = torch.optim.Adam(m.parameters(), lr=1e-3)
    for _ in range(8):
        for b in torch.randperm(len(X)).split(128):
            mu, lv = m.encode(X[b]); zz = mu + (0.5 * lv).exp() * torch.randn_like(mu) if beta else mu
            r = F.binary_cross_entropy_with_logits(m.dec(zz), X[b], reduction="sum") / len(b); kl = 0.5 * (mu**2 + lv.exp() - 1 - lv).sum(1).mean()
            o.zero_grad(); (r + beta * kl).backward(); o.step()
    rec2(8, m, "ae" if beta == 0 else "vae")
print(json.dumps(out))
''')
SOL = C.solution("solution.py", '''
idx = [torch.where(yt == d)[0][0].item() for d in (1, 7)]
def path(encode, decode, steps=5):
    za, zb = encode(Xt[idx[:1]]), encode(Xt[idx[1:]])
    t = torch.linspace(0, 1, steps)[:, None]
    imgs = decode(za * (1 - t) + zb * t)
    return torch.cdist(imgs, X).min(1).values
with torch.no_grad():
    pix = path(lambda x: x, lambda z: z)
    a = path(enc, dec); v = path(lambda x: vae.encode(x)[0], lambda z: torch.sigmoid(vae.dec(z)))
print("distance to the nearest real digit along a path from a 1 to a 7")
for name, d in (("blend the pixels", pix), ("autoencoder code", a), ("VAE code", v)):
    print(f"{name:17s}", "  ".join(f"{x:.2f}" for x in d.tolist()))
''', ["Blending pixels gives two faint digits on top of each other. The middle of that path is further from any real digit than the ends.",
      "Moving through a learned code decodes to something digit-like all the way. Compare the middle columns, not the ends: the ends of the pixel path are real images, so they start closer."])
C.run()
tones = {0: "accent", 1: "crit", 4: "good", 7: "violet"}
fr = []
for f in C["lat"]:
    pts = [{"x": max(-11.5, min(11.5, x)), "y": max(-11.5, min(11.5, y)), "tone": tones[l], "r": 3} for (x, y), l in zip(f["z"], f["lab"])]
    circ = [[round(2 * __import__("math").cos(t / 40 * 6.2832), 3), round(2 * __import__("math").sin(t / 40 * 6.2832), 3)] for t in range(41)]
    note = ("**Plain autoencoder.** The codes spread wherever training left them. The dashed circle holds 86 % of a standard normal distribution: sample there and you mostly hit places the decoder was never trained on." if f["kind"] == "ae"
            else "**VAE, same size.** The KL term pulled the codes to the origin and filled the circle. Now a random point from a standard normal lands where the decoder has practice.")
    fr.append({"label": "autoencoder" if f["kind"] == "ae" else "VAE", "points": pts, "series": [S(circ, "warn", dash=True, label="2 std of N(0, 1)")], "vars": f"spread of the codes (std): {f['std'][0]} and {f['std'][1]}", "note": note + " Colours: 0 blue, 1 red, 4 green, 7 violet."})
trace = PLOT("Two-number codes: autoencoder against VAE", "Test digits encoded by two networks of the same shape. Points further out than 11.5 are drawn at the edge.", fr, xlim=[-12, 12], ylim=[-12, 12], xlabel="code 1", ylabel="code 2", hint="Two steps")

blocks = [
    H2("01", "ae", "Squeeze it, then rebuild it"),
    P("An **autoencoder** is trained to output its own input. That would be trivial, except that the middle of the network is narrow. An image of 784 pixels has to pass through, say, 32 numbers. To rebuild the image, those 32 numbers must capture what matters. No labels are needed."),
    DIAGRAM("flow", "The shapes through an autoencoder", "The narrow middle is called the bottleneck, and its values are the code.", cols=5,
            nodes=[N("x", "Input", "(N, 784)", "violet"), N("e", "Encoder", "784 → 256 → k", "accent"), N("z", "Code z", "(N, k)", "warn"), N("d", "Decoder", "k → 256 → 784", "accent"), N("o", "Reconstruction", "(N, 784)", "good")],
            edges=[["x", "e"], ["e", "z"], ["z", "d"], ["d", "o"]]),
    AE,
    P("PCA is the best possible *linear* version of this. The non-linear network does better at every size here, because digits do not lie on a flat sheet inside pixel space."),
    TABLE(["Use", "How"], [["Anomaly detection", "Train on normal data only; a large rebuild error means unusual (project 10.4)"], ["Denoising", "Feed a noisy input, ask for the clean one"], ["Compression and search", "Store the code instead of the input"], ["Generating new data", "Needs the next section"]]),
    H2("02", "holes", "Why you cannot sample from it"),
    HOLES,
    P("To generate a new digit you would pick a random code and decode it. Which code? Nothing forced the codes into a known region, so a random pick usually lands somewhere the decoder never saw. To inspect samples without looking at thousands of pictures, the program trains a small digit classifier as a judge. Rebuilt test digits mostly look like digits to it. Decoded random codes almost never do, and they all resemble each other: look at the variety column, the average distance between two samples."),
    H2("03", "vae", "The variational autoencoder"),
    P("A **VAE** makes two changes. The encoder outputs a small cloud, a mean μ and a standard deviation σ, instead of a point. And a penalty pulls every cloud toward the same standard normal distribution. The clouds overlap and fill the space, so a random point decodes to something sensible."),
    MATH("-\\mathrm{ELBO} = \\underbrace{\\mathbb{E}_{z\\sim q(z|x)}\\left[-\\log p(x|z)\\right]}_{\\text{rebuild the input}} + \\underbrace{\\mathrm{KL}\\left(q(z|x)\\,\\|\\,\\mathcal N(0, I)\\right)}_{\\text{stay near the standard normal}}", "ELBO stands for evidence lower bound. Training lowers its negative, which is an upper bound on −log p(x)."),
    MATH("\\mathrm{KL} = \\tfrac12 \\sum_j \\left(\\mu_j^2 + \\sigma_j^2 - 1 - \\log \\sigma_j^2\\right)", "For Gaussian clouds the penalty has this closed form. It is zero only when μ = 0 and σ = 1."),
    KL,
    P("One obstacle: you cannot take a gradient through a random draw. The **reparameterisation trick** moves the randomness outside. Write z = μ + σ·ε with ε drawn from N(0, 1). Now z is ordinary arithmetic in μ and σ, and gradients flow."),
    VAE, GEN,
    P("The codes are now centred near zero with a spread near one, so N(0, 1) samples hit trained territory. Far more samples convince the judge, they cover the ten digits evenly, and their variety is close to that of rebuilt digits. They are still well short of real ones."), trace,
    H2("04", "beta", "The balance between the two terms"),
    BETA,
    P("A small weight gives good reconstructions and poor samples. A large one gives a tidy space that carries little information. At β = 20 the KL is almost zero: the encoder nearly ignores its input, every image gets almost the same cloud, and the decoder outputs almost the same picture each time. That failure is **posterior collapse**."),
    CALLOUT("trap", "Averaging where you should be summing", "The two terms must be on the same scale. If the reconstruction loss is averaged over 784 pixels while the KL is summed, the KL is effectively multiplied by 784 and the model collapses. Sum both over their own dimensions and average only over the batch, as the code above does."),
    CALLOUT("insight", "Why VAE samples look blurry, and why they still matter", "When several sharp images are possible, the decoder's best single answer under a per-pixel loss is their average, which is a blur. GANs (2.13) and diffusion (8.3) are sharper. VAEs remain important because the code space is smooth and cheap to use: latent diffusion models, such as Stable Diffusion, run the diffusion inside an autoencoder's code space rather than on pixels."),
    EX("Walk from a 1 to a 7", "core", 30, [
        "Take one image of a 1 and one of a 7. Build five steps between them in three ways: by blending pixels, by blending autoencoder codes, and by blending VAE codes. For each image on each path, measure the distance to the nearest real digit."],
       ["Use the same two images for all three paths", "Encode with μ for the VAE, not a random sample", "Compare the middle of the paths"],
       "`za * (1 - t) + zb * t` with t of shape (5, 1) builds the whole path at once.", SOL),
    CALLOUT("scenario", "Synthetic records that were too real", "A hospital trains a VAE to share synthetic patient records. Samples look realistic, and a privacy review finds that some are almost identical to real patients with rare conditions. A generative model can memorise. The team adds a nearest-neighbour distance check like the one in the exercise above, rejects samples that fall too close to a training record, and stops describing the data as anonymous until a formal privacy method is in place."),
]
L = lesson("8.2",
    lede="**An autoencoder learns a compact code for your data without labels. A variational autoencoder also makes that code safe to sample from.** The first gives you compression and anomaly detection; the second is your first generative model with a clear probability story.",
    objectives=["Build an autoencoder and compare it with PCA", "Show why a plain autoencoder cannot generate", "Compute the VAE's KL term by hand", "Explain the reparameterisation trick", "Balance reconstruction against KL and spot collapse"],
    prerequisites=["0.4", "8.1"], blocks=blocks,
    takeaways=["An autoencoder rebuilds its input through a narrow code, with no labels.", "At the same code size it rebuilt MNIST better than PCA, the best linear method.", "Plain codes land anywhere, so random samples decode badly.", "A VAE encodes to a cloud and pulls every cloud toward N(0, 1).", "z = μ + σ·ε lets gradients pass through a random draw.", "Too much weight on the KL makes the decoder ignore the code: posterior collapse.", "Sum each loss term over its own dimensions before combining them."],
    quiz=[Q("What forces an autoencoder to learn something useful?", ["The labels supplied with each image", "The code being smaller than the input", "The sigmoid at the end of the decoder", "The random noise added to the weights"], 1, "With a wide enough middle it could simply copy its input. The bottleneck makes it keep only what is needed to rebuild the data."),
          Q("For μ = 0 and σ = 1, what is the KL penalty?", ["Zero", "One half", "One", "Infinite"], 0, "½(0 + 1 − 1 − log 1) = 0. The encoder's output already equals the standard normal, so there is nothing to penalise."),
          Q("Why write z = μ + σ·ε instead of sampling z directly?", ["It makes the samples less random", "It lets gradients reach μ and σ", "It saves memory in the encoder", "It removes the need for a KL term"], 1, "Sampling has no useful derivative. Moving the randomness into ε leaves z as simple arithmetic in μ and σ, which autograd can differentiate."),
          Q("During VAE training the KL falls to almost zero and every sample looks the same. What happened?", ["The learning rate was far too small", "Posterior collapse: the code is ignored", "The decoder has overfitted the training set", "The KL term had too little weight"], 1, "A KL of zero means the encoder outputs the same standard normal for every input, so the code carries no information. Lower the KL weight or raise it slowly from zero.")],
    interview=[IQ("Junior", "What is the difference between an autoencoder and PCA?", "Mentions linearity and the shared goal.", "Both compress data to a few numbers and rebuild it. PCA is limited to linear projections and has an exact solution. An autoencoder can be non-linear, so it can follow curved structure and reach a lower error at the same size, but it needs training and tuning. A linear autoencoder trained with squared error finds the same subspace as PCA.", "**Likely follow-up:** *When would you still use PCA?* Often: small data, a need for speed, or when I want components I can explain. It is also the baseline any autoencoder must beat."),
               IQ("Mid", "Explain the two terms of the VAE loss.", "Links each term to a behaviour and names the trade-off.", "The reconstruction term asks the decoder to rebuild the input from a sampled code, which pushes information into the code. The KL term pulls each encoded distribution toward a standard normal, which keeps the space filled so that I can sample from it. They pull against each other. Too little KL gives a space full of holes, too much gives posterior collapse, where the code carries nothing.", "**Likely follow-up:** *How do you deal with collapse?* Raise the KL weight gradually from zero, allow a few free nats per dimension, or weaken the decoder so it needs the code."),
               IQ("Senior", "VAE, GAN or diffusion: how do you choose?", "Compares quality, coverage, speed and training stability.", "VAEs train stably, give a smooth code space and a bound on the likelihood, and sample in one pass, but the samples are blurry. GANs sample in one pass and are sharp, but training is unstable and they can miss part of the data. Diffusion gives the best quality and coverage with stable training, at the price of many network calls per sample. For representation or anomaly work I choose a VAE, for fast sampling in a narrow domain a GAN, and for general image quality diffusion, usually inside an autoencoder's code space.", "**Likely follow-up:** *How would you evaluate them?* FID or a similar distance for quality and coverage together, precision and recall to separate the two, nearest-neighbour checks for memorisation, and human review on the real task.")])
emit(L, "courses/dl/lessons/08_generative/8.2.js", "Autoencoders and Variational Autoencoders")
