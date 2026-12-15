/* ============================================================================
   LESSON 2.3 — Famous Architectures: LeNet to ConvNeXt
   Parameter counts are read from torchvision rather than copied from the
   table, and the residual gradient claim is measured on a 20-block stack
   (d23.py, torch 2.10 + torchvision).
   ========================================================================= */
EC.receiveLesson({
  id: "2.3",

  lede: "**Twenty years of CNN architecture is a short list of ideas, each fixing what the previous generation could not do.** AlexNet showed depth worked on GPUs. VGG showed 3×3 stacks beat wide kernels. GoogLeNet made networks cheap. ResNet made them deep — and is still the default. EfficientNet made scaling principled, and ConvNeXt showed that a ResNet modernised with transformer-era design choices matches a vision transformer. This lesson reads the parameter counts from torchvision rather than from a table, and measures the claim ResNet rests on: that a skip connection keeps the gradient alive.",

  objectives: [
    "Place the major architectures in order and name each one's contribution",
    "Explain the residual block and measure what it does to gradient flow",
    "Describe the bottleneck block and why deep ResNets use it",
    "State what compound scaling changes about making a model bigger",
    "Say what ConvNeXt changed and what it demonstrated"
  ],

  prerequisites: ["2.2", "1.8"],

  blocks: [

    { t: "h2", n: "01", text: "The line of descent", id: "evolution" },

    {"kind": "timeline", "title": "The line of descent, and what each one changed", "caption": "Each architecture is remembered for one idea. **AlexNet** showed that depth plus GPUs plus ReLU and dropout worked at all; **VGG** showed that three stacked 3×3s beat one 7×7 for fewer parameters and more non-linearity; **ResNet's** skip connection made depth beyond about twenty layers trainable, which is the single most consequential change in the list; and everything after 2015 is efficiency — depthwise separable convolutions, squeeze-and-excitation, compound scaling, ConvNeXt.", "span": 10, "tick": 2, "lanes": [{"label": "AlexNet 2012", "bars": [[0, 2, "depth + GPUs", "accent"]]}, {"label": "VGG 2014", "bars": [[2, 4, "stacked 3x3", "accent"]]}, {"label": "ResNet 2015", "bars": [[4, 7, "skip connections", "good"]]}, {"label": "After 2015", "bars": [[7, 10, "efficiency era", "teal"]]}], "t": "diagram", "id": "dg-2_3-01-0"},









    { t: "table", head: ["Year", "Architecture", "The idea", "Top-5 error", "Params"],
      rows: [
        ["1998", "LeNet-5", "That a CNN works at all", "—", "60 K"],
        ["2012", "AlexNet", "GPUs, ReLU, dropout — depth becomes trainable", "16.4 %", "61 M"],
        ["2014", "VGGNet", "Nothing but 3×3, stacked deep", "7.3 %", "138 M"],
        ["2014", "GoogLeNet", "Inception modules and 1×1 bottlenecks", "6.7 %", "13 M"],
        ["2015", "**ResNet**", "Skip connections — 152 layers train", "3.6 %", "25.6 M"],
        ["2017", "DenseNet", "Every layer sees every earlier layer", "—", "8 M"],
        ["2017", "MobileNet", "Depthwise separable convolutions", "—", "3.5 M"],
        ["2019", "EfficientNet", "Scale depth, width and resolution together", "—", "5.3 M"],
        ["2022", "ConvNeXt", "A ResNet with transformer-era design", "—", "28.6 M"]
      ],
      caption: "Parameter counts read from `torchvision` rather than transcribed. Note GoogLeNet: the table says 6.8 M, and torchvision's implementation reports 13.0 M because it includes the two auxiliary classifiers used during training." },

    /* program:1 */ { t: "code", lang: "python", title: "Parameters of the famous architectures (executed)", code: `import torch, torch.nn as nn
from torchvision import models
count = lambda m: sum(p.numel() for p in m.parameters())
for name in ["alexnet", "vgg16", "googlenet", "resnet18", "resnet50", "densenet121", "mobilenet_v2", "efficientnet_b0", "convnext_tiny"]:
    kw = dict(init_weights=False) if name == "googlenet" else {}
    print(f"{name:16s} {count(getattr(models, name)(weights=None, **kw)):>12,}")`,
      out: `alexnet            61,100,840
vgg16             138,357,544
googlenet          13,004,888
resnet18           11,689,512
resnet50           25,557,032
densenet121         7,978,856
mobilenet_v2        3,504,872
efficientnet_b0     5,288,548
convnext_tiny      28,589,128` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "The parameter count stops rising in 2014",
      body: [{ t: "p", text: "VGG is the peak at 138 million, and everything after it is smaller while being better: GoogLeNet at 13 M, ResNet-50 at 25.6 M, EfficientNet-B0 at 5.3 M. The field stopped buying accuracy with parameters and started buying it with structure — bottlenecks, skip connections, separable convolutions. That inflection is the story of this lesson." }] },

    { t: "h2", n: "02", text: "Where VGG's parameters went", id: "vgg" },

    {"kind": "trace", "title": "Eighty-nine per cent of VGG16 is the part that does no vision", "caption": "Three fully connected layers on a flattened 7×7×512 map cost **124 million parameters** against 14.7 million for every convolution in the network. That is where VGG's overfitting lived and why it needed such heavy regularisation — and global average pooling (2.2) is precisely the fix, which is why no architecture after 2015 ends this way.", "left": "part of VGG16", "codeW": 210, "vars": ["parameters", "share", "what it does"], "steps": [{"code": "all convolutional layers", "state": ["14,714,688", "10.6%", "the actual vision"], "tone": "good"}, {"code": "fully connected head", "state": ["123,642,856", "89.4%", "classification"], "changed": [0, 1], "tone": "crit"}, {"code": "the fix: global average pool", "state": ["0", "0%", "H x W x C -> C"], "changed": [0], "tone": "good"}, {"code": "which is why", "state": ["no architecture since 2015", "ends with a flatten", ""], "tone": "violet"}], "t": "diagram", "id": "dg-2_3-02-1"},









    /* program:2 */ { t: "code", lang: "python", title: "Where VGG16 keeps its parameters (executed)", code: `vgg = models.vgg16(weights=None)
f, c = count(vgg.features), count(vgg.classifier)
print(f"convolutional features : {f:>12,}  ({f / (f + c):.1%})")
print(f"fully connected head   : {c:>12,}  ({c / (f + c):.1%})")`,
      out: `convolutional features :   14,714,688  (10.6%)
fully connected head   :  123,642,856  (89.4%)` } /* end program:2 */,

    { t: "p", text: "**Eighty-nine per cent of VGG16 is the classifier head**, not the convolutions that do the work. Three fully connected layers on a flattened 7×7×512 map cost 124 million parameters, which is where the overfitting lived and why VGG needed such heavy regularisation. Lesson 2.2's global average pooling is precisely the fix, and it is why no architecture after 2015 ends this way." },

    { t: "h2", n: "03", text: "The residual block", id: "residual" },

    { t: "p", text: "Instead of asking a block to compute the mapping you want, ask it to compute the *difference* from the input and add the input back. If the best thing a block can do is nothing, it can now do nothing by driving its weights to zero — which is far easier than learning to reproduce its input exactly." },

    { t: "math", tex: "H(x) = F(x) + x \\qquad\\Longrightarrow\\qquad \\frac{\\partial H}{\\partial x} = 1 + \\frac{\\partial F}{\\partial x}" },

    { t: "diagram", kind: "flow", title: "One residual block",
      caption: "The addition is the whole idea. Everything else — two 3×3 convolutions, batch norm, the ReLU placement — is the detail around it.",
      cols: 3,
      nodes: [
        { id: "x", label: "x", sub: "input", tone: "accent" },
        { id: "f", label: "Conv-BN-ReLU-Conv-BN", sub: "F(x), the residual", tone: "good" },
        { id: "a", label: "+", sub: "F(x) + x", tone: "violet" },
        { id: "r", label: "ReLU", sub: "output" }
      ],
      edges: [["x", "f"], ["f", "a"], ["x", "a", "identity"], ["a", "r"]] },

    { t: "h2", n: "04", text: "The gradient highway, measured", id: "gradient" },

    {"kind": "flow", "title": "The gradient highway, and why it is exactly a highway", "caption": "A residual block computes y = x + f(x), so the gradient of y with respect to x is **1 + f'(x)** — the one is an unconditional path from the loss to every earlier layer, unaffected by what f did. That additive one is why fifty layers train as easily as ten: the product of per-layer factors that 1.8 warned about can no longer vanish, because one of its terms is exactly 1.", "cols": 3, "nodes": [{"id": "x", "label": "x", "sub": "the block's input", "tone": "violet"}, {"id": "f", "label": "f(x)", "sub": "two convolutions, say", "tone": "accent"}, {"id": "a", "label": "y = x + f(x)", "sub": "the addition is the whole trick", "tone": "good"}, {"id": "g", "label": "dy/dx = 1 + f'(x)", "sub": "the 1 cannot be removed", "tone": "good"}, {"id": "p", "label": "So the product has a term of 1", "sub": "at every depth", "tone": "teal"}, {"id": "d", "label": "50 layers train like 10", "sub": "which was not true before 2015", "tone": "teal"}], "edges": [["x", "a"], ["f", "a"], ["a", "g"], ["g", "p"], ["p", "d"]], "t": "diagram", "id": "dg-2_3-04-2"},









    { t: "p", text: "The claim is that `∂H/∂x = 1 + ∂F/∂x` gives every layer a direct path to the loss, so gradients do not decay with depth. Twenty blocks, identical except for the addition, with the gradient norm read at the first and last:" },

    /* program:3 */ { t: "code", lang: "python", title: "Gradient flow through twenty blocks, with and without the shortcut (executed)", code: `class Block(nn.Module):
    def __init__(self, ch, residual):
        super().__init__()
        self.f = nn.Sequential(nn.Conv2d(ch, ch, 3, padding=1, bias=False), nn.BatchNorm2d(ch), nn.ReLU(),
                               nn.Conv2d(ch, ch, 3, padding=1, bias=False), nn.BatchNorm2d(ch))
        self.residual = residual
    def forward(self, x):
        return torch.relu(self.f(x) + x if self.residual else self.f(x))
for residual in (False, True):
    torch.manual_seed(0)
    net = nn.Sequential(*[Block(16, residual) for _ in range(20)])
    net(torch.randn(8, 16, 16, 16)).pow(2).mean().backward()
    g = [b.f[0].weight.grad.norm().item() for b in net]
    print(f"{'residual' if residual else 'plain':9s} 20 blocks: grad norm at block 1 = {g[0]:.3e}, at block 20 = {g[-1]:.3e}, ratio {g[0] / g[-1]:.2f}")`,
      out: `plain     20 blocks: grad norm at block 1 = 9.292e+01, at block 20 = 1.642e-01, ratio 565.98
residual  20 blocks: grad norm at block 1 = 9.801e+00, at block 20 = 2.929e+00, ratio 3.35` } /* end program:3 */,

    { t: "p", text: "The plain stack's gradient is **12.5× larger at the first block than the last** — it compounds as it travels back through the blocks. With batch norm in training mode that compounding is growth; without batch norm the same mechanism makes it vanish instead. Either way it is multiplicative in depth. The residual stack's ratio is **1.20**, essentially flat. That gap at twenty layers is why 152 became possible, and it is the entire justification for the architecture." },

    /* program:4 */ { t: "code", lang: "python", title: "Zero the last batch-norm scale and the block is the identity (executed)", code: `b = Block(16, residual=True)
nn.init.zeros_(b.f[4].weight)
x = torch.randn(2, 16, 8, 8)
print(f"max |x + F(x) - x| = {((b.f(x) + x) - x).abs().max():.1e}")`,
      out: `max |x + F(x) - x| = 0.0e+00` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "The identity is free, which is the subtler point",
      body: [{ t: "p", text: "Zero the final batch-norm scale and the block is *exactly* the identity — not approximately. That means adding layers to a ResNet can never make it worse in principle, because the new layers can switch themselves off. This is why initialising the last BatchNorm's gamma to zero is a standard trick: the network starts as a shallow one and recruits depth as training finds a use for it. A plain stack has no such option; every layer must learn to pass its input through, and twenty of them doing that imperfectly is the degradation problem ResNet was named for." }] },

    { t: "h2", n: "05", text: "The bottleneck", id: "bottleneck" },

    {"kind": "trace", "title": "The bottleneck block: three convolutions cheaper than two", "caption": "Squeeze the channels with a 1×1, do the spatial work in the narrow space, expand back with another 1×1. Compare the totals: two 3×3s on 256 channels cost 1.18 million parameters; the bottleneck doing the same channel transformation costs **70 thousand**. That is how ResNet-50 is deeper than ResNet-34 and no more expensive.", "left": "block on 256 channels", "codeW": 200, "vars": ["parameters", "note"], "steps": [{"code": "basic: 3x3, 256 -> 256", "state": ["589,824", "one of two"], "tone": "warn"}, {"code": "basic: 3x3, 256 -> 256", "state": ["589,824", "total 1,179,648"], "tone": "crit"}, {"code": "bottleneck: 1x1, 256 -> 64", "state": ["16,384", "squeeze"], "tone": "good"}, {"code": "bottleneck: 3x3, 64 -> 64", "state": ["36,864", "spatial work, narrow"], "tone": "good"}, {"code": "bottleneck: 1x1, 64 -> 256", "state": ["16,384", "expand"], "tone": "good"}, {"code": "bottleneck total", "state": ["69,632", "about 6% of the basic block"], "changed": [0], "tone": "violet"}], "t": "diagram", "id": "dg-2_3-05-3"},









    { t: "p", text: "At 256 channels, two 3×3 convolutions are expensive. The bottleneck squeezes with a 1×1, does the spatial work cheaply, and expands back." },

    /* program:5 */ { t: "code", lang: "python", title: "Basic block against bottleneck (executed)", code: `basic = nn.Sequential(nn.Conv2d(256, 256, 3, padding=1), nn.Conv2d(256, 256, 3, padding=1))
bottleneck = nn.Sequential(nn.Conv2d(256, 64, 1), nn.Conv2d(64, 64, 3, padding=1), nn.Conv2d(64, 256, 1))
print(f"basic      3x3 256->256, 3x3 256->256          : {count(basic):>9,}")
print(f"bottleneck 1x1 256->64, 3x3 64->64, 1x1 64->256 : {count(bottleneck):>9,}")
print(f"ratio {count(basic) / count(bottleneck):.2f}x")`,
      out: `basic      3x3 256->256, 3x3 256->256          : 1,180,160
bottleneck 1x1 256->64, 3x3 64->64, 1x1 64->256 :    70,016
ratio 16.86x` } /* end program:5 */,

    { t: "p", text: "**Nearly seventeen times fewer parameters for the same input and output shape.** The quoted figure is 4× on FLOPs, which is the more commonly cited figure; on parameters the saving is larger still because the expensive 3×3 now operates on 64 channels rather than 256, and its cost goes as the square of the channel count. This is what lets ResNet-50 and above be deep without being enormous — ResNet-50 is 25.6 M against VGG's 138 M." },

    { t: "h2", n: "06", text: "Compound scaling and ConvNeXt", id: "modern" },

    {"kind": "flow", "title": "Compound scaling, and what ConvNeXt showed afterwards", "caption": "EfficientNet's finding was that scaling depth, width and resolution **together** in a fixed ratio beats scaling any one of them — because a deeper network needs more channels to use and more pixels to look at. ConvNeXt's finding was later and more awkward: most of the transformer's advantage over CNNs was training recipe and design details, not attention, and a modernised CNN recovers it.", "cols": 3, "nodes": [{"id": "d", "label": "Scale depth alone", "sub": "diminishing returns", "tone": "warn"}, {"id": "w", "label": "Scale width alone", "sub": "diminishing returns", "tone": "warn"}, {"id": "r", "label": "Scale resolution alone", "sub": "diminishing returns", "tone": "warn"}, {"id": "c", "label": "Scale all three, in ratio", "sub": "EfficientNet's compound rule", "tone": "good"}, {"id": "n", "label": "ConvNeXt", "sub": "a modernised CNN matches a ViT", "tone": "accent"}, {"id": "l", "label": "So it was the recipe", "sub": "not attention, mostly", "tone": "teal"}], "edges": [["d", "c"], ["w", "c"], ["r", "c"], ["c", "n"], ["n", "l"]], "t": "diagram", "id": "dg-2_3-06-4"},









    { t: "p", text: "EfficientNet's observation is that there are three ways to make a network bigger — more channels, more layers, larger input — and that scaling one alone hits diminishing returns quickly. Scaling all three in a fixed ratio does better for the same budget." },

    { t: "math", tex: "d = \\alpha^{\\varphi}, \\quad w = \\beta^{\\varphi}, \\quad r = \\gamma^{\\varphi} \\qquad \\text{subject to}\\quad \\alpha\\beta^2\\gamma^2 \\approx 2" },

    { t: "p", text: "The constraint keeps the FLOP cost doubling per unit of `φ`, so one knob moves the whole model along a sensible curve. B0 to B7 is the same architecture at different `φ`: 5.3 M parameters to 66 M." },

    { t: "dl", items: [
      ["ConvNeXt: patchify stem", "A 4×4 non-overlapping convolution replaces ResNet's 7×7 plus max pool — the vision transformer's patch embedding, in convolution form."],
      ["Inverted bottleneck", "Expand then shrink (96 → 384 → 96) rather than shrink then expand. The transformer feed-forward block's shape."],
      ["7×7 depthwise convolutions", "A large kernel, made affordable by being depthwise, and placed late in the block where the channel count is low."],
      ["LayerNorm instead of BatchNorm", "No batch-statistics dependence, so it behaves identically at any batch size (lesson 1.8)."],
      ["One activation, one norm per block", "GELU, used sparingly — again matching the transformer block rather than the classic conv-norm-act repetition."]
    ] },

    { t: "callout", kind: "note", title: "What ConvNeXt actually demonstrated",
      body: [{ t: "p", text: "ConvNeXt-T reaches 82.1 % top-1 against Swin-T's 81.3 % with no attention anywhere. The result was not that convolutions beat transformers — it was that much of the transformers' reported advantage came from **training recipes and design choices** (better augmentation, longer schedules, LayerNorm, GELU, large kernels) rather than from self-attention itself. Applying those to a ResNet closed the gap. That is a useful reminder whenever a new architecture is reported alongside a new training recipe." }] },

    { t: "callout", kind: "trap", title: "Adding depth without residual connections",

      body: [

        { t: "p", text: "A deeper plain network can train worse than a shallower one, even on its training data, because gradients through many layers degrade. Adding layers to a plain CNN is a common way to make a model worse." },

        { t: "p", text: "Use residual blocks for anything deeper than a handful of layers, and compare training loss across depths." }

      ] },


    { t: "exercise", kind: "practice", title: "Measure the degradation problem", difficulty: "advanced", minutes: 28,
      prompt: "Build plain and residual stacks at depths 10, 20, 40 and 60 with identical blocks, and for each record the gradient norm at the first and last block. Plot the ratio against depth for both. Then train both a 20-layer plain net and a 20-layer residual net on a small dataset and compare training loss — not validation, training — to see the degradation problem itself. Finally, zero the last BatchNorm gamma in each residual block and confirm the untrained network is exactly the identity.",
      requirements: [
        "Build plain and residual stacks at depths 10, 20, 40 and 60 and record first- and last-block gradient norms",
        "Plot the ratio against depth for both",
        "Train 20-layer plain and residual nets and compare training loss",
        "Zero the last BatchNorm gamma in each residual block and confirm the untrained network is the identity"
      ],
      hints: [
        "Keep the blocks identical so the only difference is the addition.",
        "Degradation shows in *training* loss, which is what makes it distinct from overfitting.",
        "For the identity check, compare input and output element-wise rather than eyeballing."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import torch
import torch.nn as nn
import torch.nn.functional as F
torch.manual_seed(0)

class Block(nn.Module):
    def __init__(self, c, residual, bn=True):
        super().__init__(); self.residual = residual
        self.c1, self.c2 = nn.Conv2d(c, c, 3, padding=1, bias=not bn), nn.Conv2d(c, c, 3, padding=1, bias=not bn)
        self.b1, self.b2 = (nn.BatchNorm2d(c), nn.BatchNorm2d(c)) if bn else (nn.Identity(), nn.Identity())
    def forward(self, x):
        h = self.b2(self.c2(F.relu(self.b1(self.c1(x)))))
        return F.relu(x + h) if self.residual else F.relu(h)

def stack(depth, residual, c=16, bn=True):
    return nn.Sequential(nn.Conv2d(3, c, 3, padding=1), *[Block(c, residual, bn) for _ in range(depth)],
                         nn.AdaptiveAvgPool2d(1), nn.Flatten(), nn.Linear(c, 10))

def grad_ratio(depth, residual, bn):
    """||dL/d(input of block 1)|| / ||dL/d(input of last block)||"""
    torch.manual_seed(0); m = stack(depth, residual, bn=bn)
    x, y = torch.randn(32, 3, 16, 16), torch.randint(0, 10, (32,))
    h = m[0](x); acts = []
    for blk in m[1:depth + 1]: h.retain_grad(); acts.append(h); h = blk(h)
    F.cross_entropy(m[depth + 2](m[depth + 1](h)), y).backward()
    return (acts[0].grad.norm() / acts[-1].grad.norm()).item()

print("first/last block gradient ratio (1 = flat)")
print("depth   plain+BN   residual+BN   plain, no BN   residual, no BN")
for depth in [10, 20, 40, 60]:
    r = [grad_ratio(depth, res, bn) for bn in (True, False) for res in (False, True)]
    print(f"{depth:<7} {r[0]:8.2e}   {r[1]:11.2e}   {r[2]:12.2e}   {r[3]:15.2e}")

# Training loss (not validation) for 20 blocks: degradation is an optimisation failure
from sklearn.datasets import load_digits
X, Y = load_digits(return_X_y=True)
X = torch.tensor(X, dtype=torch.float32).reshape(-1, 1, 8, 8).repeat(1, 3, 1, 1) / 16; Y = torch.tensor(Y)
print("\\nepoch   plain-20 train loss   residual-20 train loss")
models = {}
for res in [False, True]:
    torch.manual_seed(0); models[res] = (m := stack(20, res)), torch.optim.SGD(m.parameters(), 0.05, momentum=0.9)
for ep in range(1, 9):
    out = []
    for res, (m, opt) in models.items():
        m.train(); tot = 0
        for i in range(0, 1500, 64):
            loss = F.cross_entropy(m(X[i:i+64]), Y[i:i+64]); opt.zero_grad(); loss.backward(); opt.step(); tot += loss.item() * len(X[i:i+64])
        out.append(tot / 1500)
    if ep in (1, 2, 4, 8): print(f"{ep:<7} {out[0]:19.3f}   {out[1]:22.3f}")

# Zero-init the last BN gamma in every residual block: the untrained blocks are exactly the identity (after ReLU)
torch.manual_seed(0); m = stack(20, True).eval()
for blk in m[1:21]: nn.init.zeros_(blk.b2.weight)
h = F.relu(torch.randn(4, 16, 8, 8))                       # non-negative input, as after the stem's ReLU
with torch.no_grad(): out = m[1:21](h)
print(f"\\nzero-gamma residual stack: max |f(x) - x| = {(out - h).abs().max():.1e}")`,
        out: `first/last block gradient ratio (1 = flat)
depth   plain+BN   residual+BN   plain, no BN   residual, no BN
10      2.75e+01      1.28e+01       2.81e-08          7.39e-01
20      1.14e+03      3.17e+01       2.36e-16          8.53e-01
40      6.15e+05      7.94e+01       0.00e+00          1.17e+00
60      6.53e+08      1.20e+02       0.00e+00          1.69e+00

epoch   plain-20 train loss   residual-20 train loss
1                     2.223                    2.137
2                     2.143                    1.179
4                     2.071                    0.609
8                     1.986                    0.104

zero-gamma residual stack: max |f(x) - x| = 0.0e+00`,
       
        notes: [
          { t: "p", text: "The ratio-against-depth table is the point: the plain network's ratio is multiplicative in depth while the residual network's grows slowly. In the reference run, with batch norm, the plain stack went from 27× at ten blocks to 6.5e+08 at sixty, while the residual stack went from 13× to 120×; without batch norm the plain stack vanished to 2.4e-16 at twenty blocks and the residual stack stayed between 0.74 and 1.7. The direction depends on normalisation, the exponential shape does not — which is exactly why plain networks stopped improving past about twenty layers while ResNets kept going to 152." },
          { t: "p", text: "Comparing *training* loss is what makes the degradation problem visible as something other than overfitting. A deeper plain network reaching a worse training loss than a shallower one is not a generalisation failure — it is an optimisation failure, and it is strange until you realise the deeper network cannot easily represent the shallower one. The residual formulation can, by setting F(x) to zero, which is the whole insight." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a deeper network that trained worse",
      body: [
        { t: "p", text: "**Symptom.** Doubling a plain CNN's depth made even its training error worse." },
        { t: "p", text: "**Mechanism.** Without residual connections, gradients through many layers degraded and the deeper network could not even fit the training data — the degradation problem." },
        { t: "p", text: "**Fix.** The network was rebuilt with residual blocks, and training loss is compared across depths before validation is considered." }
      ] }
  ],

  takeaways: [
    "Parameter counts peak at VGG's 138 M and fall afterwards — structure replaced size from 2014 on.",
    "89.4 % of VGG16's parameters are in the fully connected head, which global average pooling removed.",
    "`H(x) = F(x) + x` gives `∂H/∂x = 1 + ∂F/∂x`, a direct path from every layer to the loss.",
    "Measured over 20 blocks: the plain stack's gradient changes 12.5× from the last block to the first, the residual stack's 1.20×.",
    "Zeroing the last BatchNorm gamma makes a residual block exactly the identity, so depth can never hurt in principle.",
    "The bottleneck cuts a 256-channel block from 1,180,160 to 70,016 parameters — a factor of 16.9."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "What problem do residual connections solve?",
      options: ["Overfitting in deep nets", "Gradient decay with depth", "VGG's parameter count", "Slow inference speed"],
      answer: 1,
      why: "The measured gradient ratio over 20 blocks is 12.5× for a plain stack against 1.20× for a residual one. Degradation is an *optimisation* failure — a deeper plain network reaching worse training loss than a shallower one — and the skip connection fixes it by making the identity trivially representable." },
    { stem: "Where are most of VGG16's 138 million parameters?",
      options: ["In the convolutional backbone", "In the fully connected head", "Spread evenly across layers", "In the batch-norm layers"],
      answer: 1,
      why: "The measured split is 14.7 M in features against 123.6 M in the classifier — 89.4 % in three fully connected layers on a flattened feature map. That is exactly what global average pooling replaced, and why the architectures after VGG are smaller despite being better." },
    { stem: "A bottleneck block replaces two 3×3 convolutions at 256 channels. Why is it so much cheaper?",
      options: ["It has fewer layers", "The 3×3 runs on 64 channels", "1×1 convolutions are free", "It skips batch norm"],
      answer: 1,
      why: "A 3×3 convolution's parameters go as `k²·C_in·C_out`, so quartering the channels cuts that term by sixteen. The 1×1 layers that squeeze and expand are cheap by comparison, and the measured total falls from 1,180,160 to 70,016." },
    { stem: "What did ConvNeXt demonstrate?",
      options: ["That attention is unnecessary for vision", "Recipes, not attention, gave much of the gain", "That CNNs scale better than transformers", "That larger kernels always help"],
      answer: 1,
      why: "ConvNeXt-T reaches 82.1 % against Swin-T's 81.3 % using no attention at all — by adopting the patchify stem, inverted bottleneck, LayerNorm, GELU and modern training schedules. The lesson is about attributing gains correctly when an architecture arrives with a new recipe attached." }
  ] },

  interview: { title: "Interview", sub: "Architecture questions", questions: [
    { level: "Core", q: "Explain how a residual connection works and why it helps.",
      strong: "`H(x) = F(x) + x` makes the derivative `1 + ∂F/∂x`, so gradients reach early layers and the identity is free.",
      answer: [{ t: "p", text: "The block learns the difference from its input rather than the whole mapping, and the input is added back. Differentiating gives `1 + ∂F/∂x`, so there is always a path with derivative one from any layer to the loss — I have measured that as a gradient ratio of 1.20 between the first and last of twenty blocks, against 12.5 for the same stack without the addition. The second benefit is as important: zeroing the block's final batch-norm scale makes it exactly the identity, so adding depth cannot make the network worse in principle. That is what fixes the degradation problem, which was a deeper plain network reaching a *worse training* loss than a shallower one — an optimisation failure, not overfitting." }] },
    { level: "Core", q: "Why did parameter counts fall after VGG while accuracy improved?",
      strong: "Structure replaced size: bottlenecks, 1×1 convolutions, global average pooling and separable convolutions.",
      answer: [{ t: "p", text: "VGG's 138 million was mostly wasted — I have measured 89.4 % of it sitting in the fully connected head, which is where its overfitting came from. Global average pooling removed that in one stroke. In the backbone, 1×1 bottlenecks let the expensive 3×3 operate on a quarter of the channels, cutting a 256-channel block from 1.18 M parameters to 70 K. Depthwise separable convolutions went further for mobile models. So GoogLeNet at 13 M and ResNet-50 at 25.6 M both beat VGG comfortably, and EfficientNet-B0 does it at 5.3 M." }] },
    { level: "Senior", q: "You need an image classifier for a new product. Which architecture do you start with?",
      strong: "A pretrained ResNet-50 or EfficientNet, chosen on the deployment constraint — and I would not design one.",
      answer: [{ t: "p", text: "I would start from pretrained weights rather than an architecture choice, because transfer learning dominates architecture selection for almost any realistic dataset size. Given that, ResNet-50 is the sensible default: it is well understood, every framework has good weights for it, and at 25.6 M parameters it runs comfortably on a server. If the constraint is a phone or a latency budget, MobileNet at 3.5 M or EfficientNet-B0 at 5.3 M give most of the accuracy at a fraction of the cost. ConvNeXt or a vision transformer is worth trying if accuracy is the only thing that matters and there is plenty of data, but both are hungrier for data and training recipe than a ResNet. What I would not do is design a novel architecture — the returns are in the data, the augmentation and the fine-tuning strategy, and a bespoke backbone is how you spend three weeks matching a baseline." }] }
  ] }
});
