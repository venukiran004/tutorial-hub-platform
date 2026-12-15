"""Lesson 8.4 — Vision Transformers and Self-Supervised Learning."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
PATCH = C.code("An image becomes a sequence (executed)", '''
import math, torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets, models

img = torch.randn(2, 3, 224, 224)
p = 16
cut = img.unfold(2, p, p).unfold(3, p, p)                        # (2, 3, 14, 14, 16, 16)
tokens = cut.permute(0, 2, 3, 1, 4, 5).reshape(2, 14 * 14, 3 * p * p)
print("image", tuple(img.shape), "->", tuple(tokens.shape), ": 196 patches of 768 numbers")

embed = nn.Conv2d(3, 192, kernel_size=p, stride=p)               # cut and project in one layer
print("conv with stride 16:", tuple(embed(img).shape), "-> flatten ->", tuple(embed(img).flatten(2).transpose(1, 2).shape))
linear = nn.Linear(768, 192)
with torch.no_grad():
    linear.weight.copy_(embed.weight.flatten(1)); linear.bias.copy_(embed.bias)
print(f"identical to a linear layer on each patch: {torch.allclose(linear(tokens), embed(img).flatten(2).transpose(1, 2), atol=1e-4)}")
''')
VIT = C.code("A small Vision Transformer (executed)", '''
class ViT(nn.Module):
    def __init__(self, size=28, patch=4, chans=1, dim=64, depth=3, heads=4, classes=10):
        super().__init__()
        n = (size // patch) ** 2
        self.embed = nn.Conv2d(chans, dim, patch, patch)
        self.cls = nn.Parameter(torch.zeros(1, 1, dim))          # one extra token that gathers the answer
        self.pos = nn.Parameter(torch.randn(1, n + 1, dim) * 0.02)      # learned positions
        layer = nn.TransformerEncoderLayer(dim, heads, 4 * dim, dropout=0.0, activation="gelu", batch_first=True, norm_first=True)
        self.blocks, self.norm = nn.TransformerEncoder(layer, depth, enable_nested_tensor=False), nn.LayerNorm(dim)
        self.head = nn.Linear(dim, classes)
    def features(self, x):
        x = self.embed(x).flatten(2).transpose(1, 2)             # (N, 49, 64)
        x = torch.cat([self.cls.expand(len(x), -1, -1), x], 1) + self.pos      # (N, 50, 64)
        return self.norm(self.blocks(x))[:, 0]                   # the cls token only: (N, 64)
    def forward(self, x): return self.head(self.features(x))

count = lambda m: sum(q.numel() for q in m.parameters())
print("small ViT:", tuple(ViT()(torch.zeros(2, 1, 28, 28)).shape), f"{count(ViT()):,} parameters")
for name in ("vit_b_16", "resnet50"): print(f"torchvision {name:9s} {count(getattr(models, name)(weights=None)):>11,} parameters")
''')
COST = C.code("Patch size sets the bill (executed)", '''
for size, p in ((224, 32), (224, 16), (224, 8), (384, 16)):
    n = (size // p) ** 2 + 1
    print(f"image {size}, patch {p:2d}: {n:4d} tokens, attention table {n * n:>7,} entries per head")
''')
CMP = C.code("ViT against a CNN of similar size, as the data grows (executed; several minutes on a CPU)", '''
def load(train, n):
    d = datasets.FashionMNIST("data", train=train, download=True)
    return (d.data[:n, None].float() / 255 - 0.286) / 0.353, d.targets[:n]
(X, y), (Xt, yt) = load(True, 20000), load(False, 3000)
def cnn():
    return nn.Sequential(nn.Conv2d(1, 32, 3, padding=1), nn.BatchNorm2d(32), nn.ReLU(), nn.MaxPool2d(2),
                         nn.Conv2d(32, 64, 3, padding=1), nn.BatchNorm2d(64), nn.ReLU(), nn.MaxPool2d(2),
                         nn.Conv2d(64, 128, 3, padding=1), nn.BatchNorm2d(128), nn.ReLU(), nn.AdaptiveAvgPool2d(1), nn.Flatten(), nn.Linear(128, 10))
def fit(make, n, steps=900, lr=1e-3):
    torch.manual_seed(0); m = make(); opt = torch.optim.AdamW(m.parameters(), lr=lr, weight_decay=0.05)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, lr, total_steps=steps)
    for _ in range(steps):
        b = torch.randint(0, n, (64,)); opt.zero_grad(); F.cross_entropy(m(X[b]), y[b]).backward(); opt.step(); sched.step()
    m.eval()
    with torch.no_grad(): return m, (m(Xt).argmax(1) == yt).float().mean().item()
print(f"parameters: ViT {count(ViT()):,}, CNN {count(cnn()):,}")
for n in (500, 5000, 20000):
    print(f"{n:6,} images: ViT {fit(ViT, n)[1]:.1%}   CNN {fit(cnn, n)[1]:.1%}")
''')
AUG = C.code("Self-supervised: two views of the same image should agree (executed)", '''
def view(x, smallest=0.7):
    # a random crop, left-right flip, brightness and noise, for a whole batch at once
    n = len(x); size = smallest + (1 - smallest) * torch.rand(n); theta = torch.zeros(n, 2, 3)
    theta[:, 0, 0], theta[:, 1, 1] = size * torch.where(torch.rand(n) < 0.5, -1.0, 1.0), size
    theta[:, :, 2] = (torch.rand(n, 2) * 2 - 1) * (1 - size)[:, None]
    x = F.grid_sample(x, F.affine_grid(theta, x.shape, align_corners=False), align_corners=False, padding_mode="border")
    return (x + 0.81) * (0.6 + 0.8 * torch.rand(n, 1, 1, 1)) - 0.81 + 0.2 * torch.randn_like(x)      # black is -0.81 after scaling

def simclr(za, zb, t=0.2):
    # each view must find its partner among the other 2N - 1 items; no labels anywhere
    z = F.normalize(torch.cat([za, zb]), dim=1); n = len(za)
    s = z @ z.T / t; s.fill_diagonal_(float("-inf"))
    return F.cross_entropy(s, torch.cat([torch.arange(n, 2 * n), torch.arange(n)]))

def make_encoder():
    layers, c = [], 1
    for w in (32, 64, 128): layers += [nn.Conv2d(c, w, 3, 2, 1), nn.BatchNorm2d(w), nn.ReLU()]; c = w
    return nn.Sequential(*layers, nn.Flatten(), nn.Linear(128 * 16, 128))
torch.manual_seed(0)
encoder, project = make_encoder(), nn.Sequential(nn.ReLU(), nn.Linear(128, 64))       # project is thrown away after pretraining
opt = torch.optim.AdamW([*encoder.parameters(), *project.parameters()], lr=1e-3)
for step in range(1501):
    b = torch.randint(0, 20000, (256,)); loss = simclr(project(encoder(view(X[b]))), project(encoder(view(X[b]))))
    opt.zero_grad(); loss.backward(); opt.step()
    if step % 500 == 0: print(f"step {step:4d}: loss {loss.item():.2f}   (guessing: {math.log(511):.2f})")
''')
PROBE = C.code("What the pretraining is worth with few labels (executed)", '''
import copy
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
torch.manual_seed(0); blank = make_encoder()
def probe(m, n):
    m.eval()
    with torch.no_grad(): a, b = m(X[:n]).numpy(), m(Xt).numpy()
    sc = StandardScaler().fit(a); return LogisticRegression(max_iter=2000, alpha=10).fit(sc.transform(a), y[:n]).score(sc.transform(b), yt)
def finetune(m, n):
    m = nn.Sequential(copy.deepcopy(m), nn.ReLU(), nn.Linear(128, 10)); torch.manual_seed(0); opt = torch.optim.AdamW(m.parameters(), lr=1e-3); m.train()
    for _ in range(300): b = torch.randint(0, n, (64,)); opt.zero_grad(); F.cross_entropy(m(X[b]), y[b]).backward(); opt.step()
    m.eval()
    with torch.no_grad(): return (m(Xt).argmax(1) == yt).float().mean().item()
print("          frozen, linear model on top     all layers trained on the labels")
print("labels    random start   pretrained       random start   pretrained")
for n in (50, 200, 1000):
    print(f"{n:6d}    {probe(blank, n):12.1%}   {probe(encoder, n):10.1%}       {finetune(blank, n):12.1%}   {finetune(encoder, n):10.1%}")
pixels = LogisticRegression(max_iter=2000, alpha=10).fit(X[:50].flatten(1).numpy(), y[:50]).score(Xt.flatten(1).numpy(), yt)
print(f"raw pixels, linear model, 50 labels: {pixels:.1%}")
''')
SOL = C.solution("solution.py", '''
class NoPos(ViT):
    def features(self, x):
        x = self.embed(x).flatten(2).transpose(1, 2)
        return self.norm(self.blocks(torch.cat([self.cls.expand(len(x), -1, -1), x], 1)))[:, 0]
perm = torch.randperm(49, generator=torch.Generator().manual_seed(0))
def shuffle_patches(x):
    q = F.unfold(x, 4, stride=4)[:, :, perm]                     # (N, 16, 49), patches reordered the same way everywhere
    return F.fold(q, 28, 4, stride=4)
for name, make in (("with positions", ViT), ("without positions", NoPos)):
    m, acc = fit(make, 5000, steps=600)
    with torch.no_grad():
        shuffled = (m(shuffle_patches(Xt)).argmax(1) == yt).float().mean().item()
        moved = (m(Xt[:200]) - m(shuffle_patches(Xt[:200]))).abs().max().item()
    print(f"{name:18s} accuracy {acc:.1%}   patches shuffled at test time {shuffled:.1%}   largest change in a logit {moved:.1e}")
''', ["Without position embeddings the model gives the same answer whatever the order of the patches: attention treats its input as a set.",
      "It can still score well, because which patches are present already says a lot about a piece of clothing. Position adds where they are."])
C.run()
trace = GRID("From pixels to tokens, on a 4 × 4 image", "Patch size 2. A real ViT does the same with 16 × 16 patches.", [
    {"label": "the image", "cells": [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]], "note": "**A 4 × 4 image with one channel.** Sixteen numbers with a layout."},
    {"label": "cut", "cells": [["A", "A", "B", "B"], ["A", "A", "B", "B"], ["C", "C", "D", "D"], ["C", "C", "D", "D"]], "note": "**Cut it into 2 × 2 patches.** Four patches, A to D. They do not overlap."},
    {"label": "flatten", "cells": [[1, 2, 5, 6], [3, 4, 7, 8], [9, 10, 13, 14], [11, 12, 15, 16]], "rowLabels": ["A", "B", "C", "D"], "note": "**Flatten each patch.** Shape (4, 4): four tokens of four numbers. This is now the same kind of input as a sentence of four words."},
    {"label": "project and add", "cells": [["E·A + pos 1"], ["E·B + pos 2"], ["E·C + pos 3"], ["E·D + pos 4"]], "rowLabels": ["token 1", "token 2", "token 3", "token 4"], "note": "**Multiply each by the same matrix E and add a position vector.** Without the position, the model could not tell the top-left patch from the bottom-right one. Then comes the transformer encoder from 4.4, unchanged."}], hint="Four steps")

blocks = [
    H2("01", "patches", "An image is a sentence of patches"),
    P("A transformer takes a sequence of vectors (Module 4). To use it on images, cut the image into squares, flatten each square, and treat the squares as words. That is the whole idea of the **Vision Transformer** (ViT). No convolutions over neighbouring pixels, no pooling."),
    trace, PATCH, VIT,
    DIAGRAM("flow", "The shapes through the small ViT", "28 × 28 images, patch size 4, width 64.", cols=5,
            nodes=[N("a", "Image", "(N, 1, 28, 28)", "violet"), N("b", "Patch embedding", "(N, 49, 64)", "accent"), N("c", "+ cls, + position", "(N, 50, 64)", "accent"), N("d", "3 encoder blocks", "(N, 50, 64)", "good"), N("e", "cls → linear", "(N, 10)", "teal")],
            edges=[["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"]]),
    COST,
    P("Halving the patch size gives four times the tokens and about sixteen times the attention table. That is why large images need windowed attention (Swin) or larger patches."),
    H2("02", "compare", "ViT against CNN"),
    P("A CNN is built on two assumptions: nearby pixels belong together, and a pattern means the same wherever it is. A ViT has to learn both from data. Here the two compete on Fashion-MNIST with the same number of training steps. The ViT even has about 60 % more parameters:"),
    CMP,
    P("The CNN wins at every size here. With small datasets, use a CNN or a pretrained model. The original ViT paper found that vision transformers overtook comparable ResNets only when pretrained on very large datasets, of tens to hundreds of millions of images. In practice you rarely train a ViT from scratch: you fine-tune one that someone has already pretrained, exactly as in Lesson 2.5."),
    H2("03", "ssl", "Learning without labels"),
    P("Labels are expensive and images are free. **Self-supervised learning** makes up a task whose answer is in the data itself."),
    TABLE(["Family", "The made-up task", "Examples"], [
        ["Contrastive", "Two altered copies of one image must match each other and no other image", "SimCLR, MoCo, CLIP (image with caption)"],
        ["Self-distillation", "A student must match a slow-moving copy of itself on another view; no negatives", "BYOL, DINO"],
        ["Masked prediction", "Hide most of the patches and reconstruct them", "MAE for images, BERT for text"],
        ["Next-token prediction", "Predict what comes next", "GPT-style language models"]]),
    MATH("L_i = -\\log \\frac{\\exp(\\mathrm{sim}(z_i, z_{j(i)})/\\tau)}{\\sum_{k \\ne i} \\exp(\\mathrm{sim}(z_i, z_k)/\\tau)}", "The SimCLR loss: InfoNCE from Lesson 8.1, where j(i) is the other view of the same image and every other item in the batch is a negative."),
    AUG, PROBE,
    P("The encoder saw 20,000 images and not one label. Compare each 'pretrained' column with the same network from a random start. Pretraining helps in all six comparisons, by 1 to 5 points, and the best use is to fine-tune every layer. The fine-tuning gain shrinks as labels grow: 4.7 points with 50 labels, 1.8 with 1,000."),
    P("Keep the size of the effect in proportion. This is a tiny encoder trained for minutes on small, simple images, and with 50 labels a linear model on the *raw pixels* scores 66.2 %, ahead of the frozen pretrained features. Published gains are far larger because the encoders, the images and the training runs are. An earlier version of this experiment, with another encoder and fewer alterations to the images, showed no gain at all. Always include the random-start baseline, or you will not notice."),
    CALLOUT("trap", "Augmentations decide what the model ignores", "The contrastive task says that two views are the same thing, so the model learns to ignore whatever the augmentation changes. Use colour changes and it ignores colour, which ruins a flower classifier. Use flips and it ignores left and right, which is dangerous for medical scans. Choose augmentations that keep *your* meaning."),
    CALLOUT("insight", "Why this matters more than any one architecture", "Pretrain on large unlabelled data, then adapt with few labels: that recipe is behind modern language models, CLIP and most vision backbones. The architecture changes every few years and the recipe has stayed."),
    EX("Does position matter?", "advanced", 35, [
        "Remove the position embeddings from the small ViT and train both versions on 5,000 images. Then shuffle the patches of every test image in the same way, and test both. Explain the result."],
       ["Train both with the same seed and steps", "Report accuracy on normal and shuffled test images", "Show that the model without positions gives unchanged logits"],
       "`F.unfold` cuts an image into patches and `F.fold` puts them back.", SOL),
    CALLOUT("scenario", "Two million scans, four hundred labels", "A factory stores two million unlabelled images of welds, and an expert has time to label 400. Training on the 400 gives an unreliable model. The team pretrains on the unlabelled images with augmentations an inspector would also ignore, small shifts and brightness but not scale, because size decides whether a crack matters. Then it fits a small classifier on the 400 labels and tests on a production line that contributed no images to either step."),
]
L = lesson("8.4",
    lede="**Cut an image into patches and a transformer can read it like a sentence. Hide part of the data and a network can teach itself.** These two ideas lead to the pretrained models you will actually use at work.",
    objectives=["Turn an image into a sequence of patch tokens", "Build a small Vision Transformer in PyTorch", "Explain when a CNN beats a ViT", "Pretrain an encoder without labels using SimCLR", "Measure pretraining with a linear probe"],
    prerequisites=["4.4", "8.1"], blocks=blocks,
    takeaways=["A ViT is a standard transformer encoder fed with image patches.", "Patch embedding is one strided convolution, identical to a linear layer on each patch.", "Smaller patches mean more tokens, and attention grows with their square.", "Trained from scratch on small data, the CNN won at every size tested, with fewer parameters.", "Self-supervised learning builds its target from the data itself.", "The choice of augmentations decides what the features ignore.", "Judge pretraining against a random start and raw inputs, at a realistic number of labels."],
    quiz=[Q("A 224 × 224 image with 16 × 16 patches gives how many patch tokens?", ["14", "196", "224", "768"], 1, "224 / 16 = 14 patches per side, and 14 × 14 = 196. 768 is the number of values in each patch: 16 × 16 × 3."),
          Q("Why does a ViT usually need more data than a CNN?", ["It has many more layers than any CNN", "It must learn locality from examples", "It cannot use data augmentation", "Its loss function is harder to compute"], 1, "Convolutions assume from the start that neighbouring pixels are related and patterns can move. A ViT has no such assumption and has to discover it."),
          Q("In SimCLR, what are the negatives for an image?", ["Images with a different class label", "All other images in the batch", "Randomly generated noise images", "The same image at a lower resolution"], 1, "There are no labels, so every other image counts as different. Some really show the same kind of object, which adds noise that large batches average out."),
          Q("What is a linear probe?", ["A linear model trained on frozen features", "A test of the learning rate on one batch", "A single linear layer added to every block", "A plot of the loss along a straight line"], 0, "The encoder is frozen and only a linear classifier on top is trained. Its accuracy says how much useful structure the features already hold.")],
    interview=[IQ("Junior", "How does a Vision Transformer process an image?", "Patches, projection, position, encoder, classification.", "It cuts the image into fixed squares, flattens each one, and projects it to the model's width with one shared linear layer. It adds position embeddings, usually puts a learnable class token in front, and runs a normal transformer encoder. The class token's output, or the average over patches, goes to a linear classifier.", "**Likely follow-up:** *What happens with a larger image at test time?* There are more patches than positions, so the position embeddings are interpolated to the new grid."),
               IQ("Mid", "CNN or ViT for 5,000 labelled images?", "Goes for pretraining first, then compares.", "I would not train either from scratch. I would take a pretrained model and fine-tune it, and test both a ConvNet and a ViT, since the pretraining data matters more than the architecture at this size. If I had to start from scratch, a CNN: it already assumes locality, and in my own comparison on Fashion-MNIST it won at every size up to 20,000 images.", "**Likely follow-up:** *What if the domain is unusual, like ultrasound?* I would look for a model pretrained on similar images, or pretrain without labels on my own unlabelled scans and then fine-tune."),
               IQ("Senior", "How would you plan self-supervised pretraining for a company with lots of unlabelled images?", "Defines evaluation first, then method, augmentations, cost and a stop rule.", "First I build the evaluation: two or three real downstream tasks, with linear-probe and fine-tuning scores at realistic label counts, against the best public pretrained model. That baseline often wins and ends the project cheaply. If there is a gap, I continue pretraining from the public weights rather than from zero, with augmentations checked by domain experts. I watch for feature collapse, probe every few thousand steps, and stop when downstream scores flatten. I also check for leakage, for example the same customer in pretraining and test data.", "**Likely follow-up:** *How do you detect collapse?* Look at the standard deviation of each feature across a batch, and at how many dimensions carry variance. If they shrink toward zero or one, the features have collapsed.")])
emit(L, "courses/dl/lessons/08_generative/8.4.js", "Vision Transformers and Self-Supervised Learning")
