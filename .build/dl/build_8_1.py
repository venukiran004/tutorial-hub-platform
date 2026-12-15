"""Lesson 8.1 — Embeddings and Metric Learning."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
HAND = C.code("Three losses on small numbers (executed)", '''
import torch, torch.nn as nn, torch.nn.functional as F
a, p, n = torch.tensor([1.0, 0.0]), torch.tensor([0.8, 0.3]), torch.tensor([0.5, 0.9])    # anchor, positive, negative
dp, dn = (a - p).norm(), (a - n).norm()
print(f"distance to positive {dp:.3f}, to negative {dn:.3f}")

margin = 1.0
print(f"contrastive: same pair {0.5 * dp**2:.4f}, different pair {0.5 * F.relu(margin - dn)**2:.4f}")
print(f"triplet    : max(0, {dp:.3f} - {dn:.3f} + {margin}) = {F.relu(dp - dn + margin):.4f}",
      f"  torch: {nn.TripletMarginLoss(margin=margin)(a[None], p[None], n[None]):.4f}")

A, B = F.normalize(torch.stack([a, n]), dim=1), F.normalize(torch.stack([p, torch.tensor([0.3, 1.0])]), dim=1)
sim = A @ B.T                                                    # row i should match column i
for t in (1.0, 0.1):
    print(f"InfoNCE, temperature {t}: loss {F.cross_entropy(sim / t, torch.arange(2)):.4f}   row 0 as probabilities {[round(v, 3) for v in (sim / t).softmax(1)[0].tolist()]}")
''')
DATA = C.code("Train on eight digits, hold two classes out completely (executed)", '''
from torchvision import datasets
def load(train, n):
    d = datasets.MNIST("data", train=train, download=True)
    return d.data[:n, None].float() / 255, d.targets[:n]
X, y = load(True, 12000); Xt, yt = load(False, 4000)
seen, unseen = y < 8, yt >= 8
Xs, ys = X[seen], y[seen]
print(f"training: {len(Xs):,} images of digits 0-7.  Never shown: digits 8 and 9 ({int(unseen.sum())} test images)")
''')
NET = C.code("An embedding network trained with InfoNCE on labelled pairs (executed)", '''
class Embedder(nn.Module):
    def __init__(self, dim=32):
        super().__init__()
        self.net = nn.Sequential(nn.Conv2d(1, 16, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
                                 nn.Conv2d(16, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Flatten(), nn.Linear(32 * 49, dim))
    def forward(self, x):
        return F.normalize(self.net(x), dim=1)                   # length 1, so a dot product is a cosine

by_class = [torch.where(ys == c)[0] for c in range(8)]
def pairs(k):
    """k pairs per class: two different images of the same digit."""
    idx = torch.stack([ix[torch.randperm(len(ix))[:2 * k]] for ix in by_class])      # (8, 2k)
    return idx[:, :k].reshape(-1), idx[:, k:].reshape(-1), torch.arange(8).repeat_interleave(k)

def info_nce(za, zb, labels, t=0.1):
    """Supervised version: every same-class column counts as a match."""
    logp = (za @ zb.T / t).log_softmax(1)
    match = (labels[:, None] == labels[None]).float()
    return -(logp * match).sum(1).div(match.sum(1)).mean()

torch.manual_seed(0)
model = Embedder(); opt = torch.optim.Adam(model.parameters(), lr=1e-3)
for step in range(601):
    i, j, lab = pairs(8)
    loss = info_nce(model(Xs[i]), model(Xs[j]), lab)
    opt.zero_grad(); loss.backward(); opt.step()
    if step % 200 == 0: print(f"step {step:3d}: loss {loss.item():.3f}   (best possible with 8 matches per row: {torch.log(torch.tensor(8.0)):.3f})")
''')
RET = C.code("Search: is the nearest neighbour the same digit? (executed)", '''
def recall_at_1(z, labels):
    s = z @ z.T; s.fill_diagonal_(-9)                            # do not match an image with itself
    return (labels[s.argmax(1)] == labels).float().mean().item()
torch.manual_seed(0); fresh = Embedder()
with torch.no_grad():
    for name, f in (("raw pixels", lambda x: F.normalize(x.flatten(1), dim=1)), ("untrained network", fresh), ("trained embedding", model)):
        z = f(Xt); print(f"{name:18s} digits 0-7: {recall_at_1(z[~unseen], yt[~unseen]):.1%}   unseen 8 and 9: {recall_at_1(z[unseen], yt[unseen]):.1%}")
''')
FEW = C.code("Classify digits it was never trained on, from five examples each (executed)", '''
@torch.no_grad()
def few_shot(f, shots, trials=200):
    z8, z9 = f(Xt[yt == 8]), f(Xt[yt == 9]); acc = []
    g = torch.Generator().manual_seed(0)
    for _ in range(trials):
        a, b = torch.randperm(len(z8), generator=g), torch.randperm(len(z9), generator=g)
        protos = torch.stack([z8[a[:shots]].mean(0), z9[b[:shots]].mean(0)])             # one average per class
        qa, qb = z8[a[shots:]] @ protos.T, z9[b[shots:]] @ protos.T
        acc.append(((qa[:, 0] > qa[:, 1]).float().mean() + (qb[:, 1] > qb[:, 0]).float().mean()).item() / 2)
    return sum(acc) / trials
pixels = lambda x: F.normalize(x.flatten(1), dim=1)
for k in (1, 5, 20):
    print(f"{k:2d} examples per class: pixels {few_shot(pixels, k):.1%}   embedding {few_shot(model, k):.1%}")
''')
VER = C.code("Verification: are these two images the same class? (executed)", '''
g = torch.Generator().manual_seed(0)
with torch.no_grad(): z = model(Xt)
i, j = torch.randint(0, len(z), (20000,), generator=g), torch.randint(0, len(z), (20000,), generator=g)
s, same = (z[i] * z[j]).sum(1), yt[i] == yt[j]
for th in (0.3, 0.5, 0.7, 0.9):
    print(f"accept above {th}: true matches accepted {(s[same] > th).float().mean():6.1%}   false matches accepted {(s[~same] > th).float().mean():6.2%}")
''')
MINE = C.code("Most random triplets teach nothing (executed)", '''
torch.manual_seed(0)
m = Embedder(); opt = torch.optim.Adam(m.parameters(), lr=1e-3)
trip = nn.TripletMarginLoss(margin=0.2, reduction="none")
for step in range(301):
    i, j, lab = pairs(8)
    k = torch.stack([torch.where(lab != c)[0][torch.randint(0, 56, ())] for c in lab])
    za, zp = m(Xs[i]), m(Xs[j]); l = trip(za, zp, zp[k])
    if step % 100 == 0: print(f"step {step:3d}: {(l > 0).float().mean():.0%} of random triplets still give a gradient")
    opt.zero_grad(); l.mean().backward(); opt.step()
''')
C.data("two", '''
torch.manual_seed(1)
m2 = nn.Sequential(nn.Conv2d(1, 16, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Conv2d(16, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Flatten(), nn.Linear(32 * 49, 2))
o = torch.optim.Adam(m2.parameters(), lr=1e-3); sel = torch.cat([torch.where(yt == c)[0][:30] for c in (0, 1, 4, 7)]); out = []
use = [torch.where(ys == c)[0] for c in (0, 1, 4, 7)]
def snap(step):
    with torch.no_grad():
        z = m2(Xt[sel]); d = torch.cdist(z, z); l = yt[sel]; same = l[:, None] == l[None]; off = ~torch.eye(len(l), dtype=torch.bool)
        out.append({"step": step, "z": [[round(a, 3), round(b, 3)] for a, b in z.tolist()], "lab": l.tolist(), "same": d[same & off].mean().item(), "diff": d[~same].mean().item()})
for step in range(601):
    if step in (0, 30, 100, 600): snap(step)
    idx = torch.stack([ix[torch.randint(0, len(ix), (16,))] for ix in use]).reshape(-1); lab = torch.arange(4).repeat_interleave(16)
    z = m2(Xs[idx]); d = torch.cdist(z, z); same = lab[:, None] == lab[None]; off = ~torch.eye(64, dtype=torch.bool)
    loss = d[same & off].pow(2).mean() + F.relu(2.0 - d[~same]).pow(2).mean()
    o.zero_grad(); loss.backward(); o.step()
print(json.dumps(out))
''')
SOL = C.solution("solution.py", '''
def train_at(t, steps=300):
    torch.manual_seed(0); m = Embedder(); opt = torch.optim.Adam(m.parameters(), lr=1e-3)
    for _ in range(steps):
        i, j, lab = pairs(8); loss = info_nce(m(Xs[i]), m(Xs[j]), lab, t)
        opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad(): z = m(Xt)
    s = z @ z.T; same = yt[:, None] == yt[None]; off = ~torch.eye(len(z), dtype=torch.bool)
    return recall_at_1(z[~unseen], yt[~unseen]), recall_at_1(z[unseen], yt[unseen]), s[same & off].mean().item(), s[~same].mean().item()
print("temperature  recall seen  recall unseen  mean cosine same / different")
for t in (0.02, 0.1, 0.5, 2.0):
    a, b, c, d = train_at(t); print(f"{t:11}  {a:11.1%}  {b:13.1%}  {c:.2f} / {d:.2f}")
''', ["Judge the settings by recall, not by the loss: losses at different temperatures are on different scales.",
      "The cosine gap between same and different pairs changes with temperature, so a threshold chosen for one model cannot be reused for another."])
C.run()
tones = {0: "accent", 1: "crit", 4: "good", 7: "violet"}
fr = []
for f in C["two"]:
    note = {0: "**Untrained.** The network already maps images to points, but the digits overlap.",
            30: "**After 30 steps.** Same-digit pairs are pulled together; different digits are pushed until they are 2 apart.",
            100: "**After 100 steps.** Four groups are forming.",
            600: "**After 600 steps.** Distance now means something: near is the same digit, far is a different one. These are test images the network never trained on."}[f["step"]]
    fr.append({"label": f"step {f['step']}", "points": [{"x": x, "y": y, "tone": tones[l], "r": 3.4} for (x, y), l in zip(f["z"], f["lab"])],
               "vars": f"mean distance: same digit {f['same']:.2f}, different digits {f['diff']:.2f}", "note": note + " Colours: 0 blue, 1 red, 4 green, 7 violet."})
allp = [p for f in C["two"] for p in f["z"]]
xs, ys = [p[0] for p in allp], [p[1] for p in allp]
trace = PLOT("A two-number embedding being learned", "Thirty test images each of the digits 0, 1, 4 and 7. Each is mapped to a point with two coordinates, so we can draw it.", fr,
             xlim=[round(min(xs) - 0.3, 1), round(max(xs) + 0.3, 1)], ylim=[round(min(ys) - 0.3, 1), round(max(ys) + 0.3, 1)], xlabel="first number", ylabel="second number", hint="Four steps")

blocks = [
    H2("01", "idea", "Distance that means something"),
    P("An **embedding** is a short list of numbers that stands for an image, a word or a user. It is useful when distance matches meaning: similar things land close together. Ordinary classifiers learn an embedding by accident, in the layer before the output. **Metric learning** trains for it directly."),
    P("Why bother? A classifier has a fixed list of classes. An embedding has none, so you can add a new person, product or document without retraining: embed it, store it, and compare."),
    DIAGRAM("flow", "Two images, one network", "This is a siamese network: the same weights are used on both sides. Only the comparison is new.", cols=4,
            nodes=[N("a", "Image A", "(1, 28, 28)", "violet"), N("f", "Encoder f", "shared weights", "accent"), N("za", "f(A)", "32 numbers, length 1", "good"), N("s", "Similarity", "dot product", "teal"), N("b", "Image B", "(1, 28, 28)", "violet"), N("g", "Encoder f", "the same weights", "accent"), N("zb", "f(B)", "32 numbers, length 1", "good")],
            edges=[["a", "f"], ["f", "za"], ["za", "s"], ["b", "g"], ["g", "zb"], ["zb", "s"]]),
    H2("02", "losses", "Three losses, one idea"),
    P("All three pull matching pairs together and push others apart. They differ in how many examples they look at together."),
    MATH("L_{\\text{contrastive}} = \\begin{cases} \\tfrac12 d^2 & \\text{same class} \\\\ \\tfrac12 \\max(0,\\, m-d)^2 & \\text{different class}\\end{cases}", "Pairs. d is the distance and m the margin: different items further apart than m are left alone."),
    MATH("L_{\\text{triplet}} = \\max(0,\; d(a,p) - d(a,n) + m)", "Triplets. The anchor must be closer to the positive than to the negative, by at least m."),
    MATH("L_{\\text{InfoNCE}} = -\\log \\frac{e^{\\,\\mathrm{sim}(a,p)/\\tau}}{\\sum_{k} e^{\\,\\mathrm{sim}(a,k)/\\tau}}", "One positive against a whole batch of negatives. This is cross-entropy where the classes are the other items in the batch. τ is the temperature."),
    HAND, trace,
    H2("03", "train", "Train it, then test on classes it never saw"),
    DATA, NET,
    P("The loss cannot reach zero here. Each row has eight correct columns, and the best the model can do is share the probability among them, which costs ln 8 ≈ 2.079."),
    RET, FEW,
    P("Read this honestly. On the eight trained digits the embedding is the best searcher. On the two **unseen** digits, raw pixels win at plain search. Training on digits 0 to 7 taught the network to ignore whatever did not help separate those eight, and some of what it threw away separates an 8 from a 9."),
    P("With very few examples the order flips. At one example per class the embedding is clearly ahead, because its distances are less disturbed by slant and stroke width. At twenty examples, averaging has smoothed that out and pixels are ahead again. **An embedding carries over to new classes only as far as its training classes resemble them.** Eight classes are very few; production encoders train on thousands, or on millions of image–text pairs, for exactly this reason."),
    H2("04", "verify", "Choosing a threshold"),
    VER,
    P("Verification (\"is this the same person?\") needs a threshold, and the threshold is a business decision: every point you gain in accepted true matches costs false ones. Choose it on validation data, at the false-accept rate you can live with."),
    H2("05", "mining", "Negatives decide how much you learn"),
    MINE,
    P("Once the model is decent, most random triplets already satisfy the margin and give zero gradient. Two remedies: pick **hard negatives**, the wrong items closest to the anchor, or use a loss like InfoNCE that compares with a whole batch at once."),
    TABLE(["Loss", "Compares", "Good for", "Watch out for"], [
        ["Contrastive", "Pairs", "Verification with a distance cut-off", "Choosing the margin"],
        ["Triplet", "Anchor, positive, negative", "Ranking", "Needs mining, or most triplets are useless"],
        ["InfoNCE", "One positive, a batch of negatives", "Retrieval, CLIP, self-supervised learning", "Wants large batches; sensitive to temperature"]]),
    CALLOUT("trap", "False negatives in the batch", "InfoNCE treats every other item in the batch as wrong. If the batch holds two images of the same product, you are teaching the model to push them apart. Remove duplicates from batches, or use labels as the program above does."),
    CALLOUT("insight", "The same idea at scale", "CLIP trains an image encoder and a text encoder with InfoNCE on image–caption pairs, where the caption that belongs to an image is the positive. Sentence-embedding models and recommender systems with separate user and item encoders use the same recipe. Once trained, the stored embeddings go into a vector index and search is a nearest-neighbour lookup."),
    EX("What does temperature do?", "advanced", 35, [
        "Train the embedder for 300 steps at temperatures 0.02, 0.1, 0.5 and 2.0. For each, report recall@1 on seen and unseen digits, and the average cosine for same-class and different-class pairs."],
       ["Same seed and steps for every temperature", "Report recall on seen and unseen classes", "Say why the loss values cannot be compared"],
       "Dividing by a small temperature magnifies differences, so the hardest negatives dominate the gradient.", SOL),
    CALLOUT("scenario", "A shop adds 300 products a week", "A classifier for product photos has to be retrained whenever the catalogue changes, and it is always behind. The team replaces it with an embedding model: each new product needs three photos, one average vector and one database insert. The encoder is retrained every quarter. A weekly check on 200 labelled photos tells them when recall on new products starts to fall."),
]
L = lesson("8.1",
    lede="**Teach a network what \"similar\" means, and you can search, verify and recognise new things without retraining.** How well that works depends on what it trained on, and this lesson measures the limit. This is the idea behind face unlock, image search, recommendation and CLIP.",
    objectives=["Explain what an embedding is and why distance matters", "Compute contrastive, triplet and InfoNCE losses by hand", "Train an encoder and measure recall@1", "Recognise unseen classes from a few examples", "Choose a verification threshold from its error rates"],
    prerequisites=["2.5", "3.13"], blocks=blocks,
    takeaways=["Metric learning trains the embedding directly instead of through a fixed list of classes.", "Contrastive loss uses pairs, triplet loss uses triples, InfoNCE uses a whole batch of negatives.", "InfoNCE is cross-entropy over the batch; temperature sets how much the hardest negatives count.", "New classes can be added by storing examples, without retraining.", "Test on classes held out from training: here the embedding beat raw pixels with one or five examples per class and lost with twenty.", "Random triplets stop helping early, so mine hard negatives or use large batches."],
    quiz=[Q("A triplet has d(a, p) = 0.4, d(a, n) = 0.9 and margin 0.2. What is the loss?", ["0.0", "0.3", "0.5", "0.7"], 0, "0.4 − 0.9 + 0.2 = −0.3, and the loss is clipped at zero. The negative is already far enough away, so this triplet gives no gradient."),
          Q("Why can an embedding model recognise a class it never trained on?", ["It stores a copy of every possible class internally", "It compares against stored examples of the class", "It retrains its last layer when a class appears", "It was trained on a larger number of classes"], 1, "Nothing in the encoder depends on a list of classes. You embed a few examples of the new class, store them, and match new items to the nearest."),
          Q("In InfoNCE, what plays the role of the wrong classes?", ["Randomly generated noise vectors", "The other items in the same batch", "A fixed list of classes from the dataset", "The weights of the output layer"], 1, "Each anchor must pick its own partner out of the batch. That is why larger batches give a harder and more informative task."),
          Q("You lower the temperature from 0.5 to 0.05. What changes in training?", ["All negatives are weighted the same", "The closest negatives dominate training", "The embeddings get more dimensions", "The positive pairs no longer affect the loss"], 1, "Dividing similarities by a small number magnifies their differences before the softmax, so nearly all of the weight lands on the negatives most similar to the anchor.")],
    interview=[IQ("Junior", "What is a siamese network?", "Explains weight sharing and the comparison at the end.", "It is one network applied to two inputs with the same weights, followed by a comparison of the two outputs, usually a distance or a cosine similarity. Sharing weights means both inputs land in the same space. It is used for verification, for example whether two signatures match.", "**Likely follow-up:** *Why not train a classifier on the pair?* A pair classifier has to run for every comparison. With embeddings you compute each item once, store it, and compare millions cheaply."),
               IQ("Mid", "Your triplet loss drops quickly to almost zero but retrieval is poor. Why?", "Identifies easy triplets and proposes mining.", "Most random triplets are easy: the negative is already further away than the margin, so the loss and its gradient are zero. The average looks good while the hard cases are never learned. I would log the share of triplets with non-zero loss, mine hard or semi-hard negatives within the batch, or switch to InfoNCE. And I would track recall@k rather than the loss.", "**Likely follow-up:** *What is semi-hard?* A negative further away than the positive but still within the margin. The very hardest negatives are often label errors and can collapse training."),
               IQ("Senior", "Design visual search for a marketplace with 50 million items.", "Covers encoder, index, evaluation, updates and re-ranking.", "Start from a pretrained image-text encoder and fine-tune it with InfoNCE on pairs from user behaviour, such as a query photo and the item bought. Embed every item offline and put the vectors in an approximate nearest-neighbour index. A query embeds once, retrieves a few hundred candidates, and a heavier model re-ranks them using price and availability. I measure recall@k offline on held-out sellers and conversions online. The main operational issue is versions: a new encoder makes old vectors meaningless, so I rebuild the whole index and switch both together.", "**Likely follow-up:** *How do you handle near-duplicates in training?* Deduplicate by hash or by a first-pass embedding, otherwise they become false negatives.")])
emit(L, "courses/dl/lessons/08_generative/8.1.js", "Embeddings and Metric Learning")
