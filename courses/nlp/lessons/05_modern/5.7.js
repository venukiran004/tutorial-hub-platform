/* ============================================================================
   LESSON 5.7 — Vision Transformers
   The patch arithmetic is verified, a real ViT-Base is run (86,389,248
   params, 197 tokens), and its embeddings turn out to be 0.9% of the model
   against a language model's 31.0% (n57.py).
   ========================================================================= */
EC.receiveLesson({
  id: "5.7",

  lede: "**ViT's embeddings are 0.9% of its parameters. GPT-2 small's token embedding alone is 31.0%.** A language model must store a vector for every word in a 50,000-token vocabulary; a vision transformer projects arbitrary pixel patches with one small matrix and is done. That difference is the clearest sign of what actually changes when you point a transformer at images — the architecture is nearly identical, and everything around the input is not. This lesson works through the conversion and what it costs.",

  objectives: [
    "Convert an image into a token sequence and verify the patch arithmetic",
    "Explain why the patch projection is implemented as a strided convolution",
    "Quantify how resolution drives attention cost",
    "State the inductive biases ViT discards and what it pays for them",
    "Describe how Swin restores locality and what that buys"
  ],

  prerequisites: ["5.6", "4.3"],

  blocks: [

    { t: "h2", n: "01", text: "An image as a sequence", id: "patches" },

    { t: "diagram", kind: "flow", title: "224x224 pixels to 197 tokens", cols: 3,
      nodes: [
        { id: "i", text: "Image 224 x 224 x 3", tone: "accent" },
        { id: "p", text: "Split into 16x16 patches", tone: "accent" },
        { id: "f", text: "14 x 14 = 196 patches, each 768 values", tone: "teal" },
        { id: "l", text: "Linear projection to d_model", tone: "teal" },
        { id: "c", text: "Prepend [CLS], add positional embeddings", tone: "violet" },
        { id: "e", text: "197 tokens into a standard encoder", tone: "good" }
      ],
      edges: [["i","p"],["p","f"],["f","l"],["l","c"],["c","e"]] },

    /* program:1 */ { t: "code", lang: "python", title: "Patches per image (executed)", code: `for side, p in ((224, 16), (224, 32), (384, 16), (448, 16)):
    print(f"{side} x {side}, patch {p}: {side // p} x {side // p} = {(side // p) ** 2:3d} patches of {p * p * 3:,} numbers")`,
      out: `224 x 224, patch 16: 14 x 14 = 196 patches of 768 numbers
224 x 224, patch 32: 7 x 7 =  49 patches of 3,072 numbers
384 x 384, patch 16: 24 x 24 = 576 patches of 768 numbers
448 x 448, patch 16: 28 x 28 = 784 patches of 768 numbers` } /* end program:1 */,

    { t: "callout", kind: "note", title: "768 = 768 is a coincidence, not a constraint",
      body: [{ t: "p", text: "A 16×16×3 patch flattens to exactly 768 values, and ViT-Base's `d_model` is also 768 — which makes the patch projection square and invites the assumption that it must be. It need not be. ViT-Large uses `d_model = 1024` with the same 16×16 patches, so the projection is 768 → 1024. The patch size and the model width are independent choices; they coincide here in the most-quoted configuration." }] },

    { t: "h2", n: "02", text: "A real ViT", id: "real" },

    {"kind": "trace", "title": "A Conv2d with stride equal to its kernel is the entire vision-specific part", "caption": "**`Conv2d(768, 3, 16, 16)` with kernel (16,16) and stride (16,16) does not slide — it tiles**, so it is a per-patch linear projection written as a convolution. That one line is how pixels become tokens, and **everything after it is a text transformer.** The shapes say the rest: **(1, 3, 224, 224) in, (1, 197, 768) out — 196 patches plus one `[CLS]`** — and the positional table is **(1, 197, 768)**, learned and one-dimensional over a flattened 2-D grid.", "left": "component", "codeW": 170, "vars": ["value", "note"], "steps": [{"code": "patch embedding", "state": ["Conv2d, kernel 16, stride 16", "tiles, does not slide"], "tone": "violet"}, {"code": "input", "state": ["(1, 3, 224, 224)", "pixels"], "changed": [0, 1], "tone": "accent"}, {"code": "last_hidden_state", "state": ["(1, 197, 768)", "196 patches + [CLS]"], "changed": [0, 1], "tone": "good"}, {"code": "position embeddings", "state": ["(1, 197, 768)", "learned, 1-D over a 2-D grid"], "changed": [0, 1], "tone": "warn"}, {"code": "total", "state": ["86,389,248", "and the rest is a text encoder"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-5_7-02-0"},





    /* program:2 */ { t: "code", lang: "python", title: "ViT-Base, taken apart (executed)", code: `import torch
from transformers import ViTConfig, ViTModel
torch.manual_seed(0)
vit = ViTModel(ViTConfig()).eval(); c = vit.config                  # the configuration of google/vit-base-patch16-224, untrained
conv = vit.embeddings.patch_embeddings.projection
print(f"hidden {c.hidden_size}, layers {c.num_hidden_layers}, heads {c.num_attention_heads}, {sum(p.numel() for p in vit.parameters()):,} parameters")
print(f"patch embedding: Conv2d, {conv.in_channels} -> {conv.out_channels}, kernel {conv.kernel_size}, stride {conv.stride}")
x = torch.randn(1, 3, 224, 224)
with torch.no_grad(): out = vit(x).last_hidden_state
print(f"image {tuple(x.shape)} -> {tuple(out.shape)}: 196 patches and one [CLS]")
patches = x.unfold(2, 16, 16).unfold(3, 16, 16).permute(0, 2, 3, 1, 4, 5).reshape(1, 196, 768)
linear = patches @ conv.weight.reshape(768, 768).T + conv.bias
print("cutting patches and multiplying by one matrix gives the same:", torch.allclose(linear, conv(x).flatten(2).transpose(1, 2), atol=1e-5))`,
      out: `hidden 768, layers 12, heads 12, 86,389,248 parameters
patch embedding: Conv2d, 3 -> 768, kernel (16, 16), stride (16, 16)
image (1, 3, 224, 224) -> (1, 197, 768): 196 patches and one [CLS]
cutting patches and multiplying by one matrix gives the same: True` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "The patch projection is a convolution with kernel = stride",
      body: [{ t: "p", text: "The paper describes flattening each patch and applying a linear layer. The implementation is a `Conv2d` with **kernel size equal to stride equal to the patch size** — and those are the same operation. A convolution whose stride matches its kernel visits each patch exactly once with no overlap, and applying the same weight matrix to each non-overlapping block *is* the per-patch linear projection. Writing it as a conv gets you the split and the projection in one optimised call instead of a reshape followed by a matmul. This is worth recognising because it is how every ViT implementation you will read does it, and it looks like a convolutional layer until you notice the stride." }] },

    { t: "h2", n: "03", text: "Where the parameters are", id: "params" },

    {"kind": "trace", "title": "Embeddings are 0.9% of ViT and 31.0% of GPT-2 small", "caption": "**The MLP dominates, exactly as in any transformer — 2,359,296 per `fc1` and per `fc2`, twelve times over.** The interesting number is the comparison: **ViT's entire embedding apparatus is 742,656 parameters, 0.9% of the model, against GPT-2 small's token embedding alone at 31.0%.** The reason is structural: **a vocabulary needs one row per token type and patches need none at all** — so ViT spends nothing on an input table and everything on the encoder.", "left": "component", "codeW": 190, "vars": ["parameters", "share"], "steps": [{"code": "layers.N.mlp.fc1 / fc2 (each)", "state": ["2,359,296", "the largest tensors"], "tone": "violet"}, {"code": "all embeddings in ViT-Base", "state": ["742,656", "0.9%"], "changed": [0, 1], "tone": "good"}, {"code": "GPT-2 small token embedding", "state": ["38,597,376", "31.0%"], "changed": [0, 1], "tone": "crit"}, {"code": "why", "state": ["patches need no vocabulary", "one row per token type"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-5_7-03-1"},





    /* program:3 */ { t: "code", lang: "python", title: "Where the parameters are (executed)", code: `total = sum(p.numel() for p in vit.parameters())
group = {"embeddings": 0, "attention": 0, "feed-forward": 0, "other": 0}
for n, p in vit.named_parameters():
    group["embeddings" if n.startswith("embeddings") else "attention" if any(k in n for k in ("attention", "q_proj", "k_proj", "v_proj", "o_proj")) else "feed-forward" if any(k in n for k in ("mlp", "intermediate", "output")) else "other"] += p.numel()
for name, n in group.items(): print(f"{name:13s} {n:>11,}   {n / total:6.1%}")
print(f"GPT-2 small's token table: {50257 * 768:,} of 124,439,808 = {50257 * 768 / 124439808:.1%}")`,
      out: `embeddings        742,656     0.9%
attention      28,348,416    32.8%
feed-forward   56,669,184    65.6%
other             628,992     0.7%
GPT-2 small's token table: 38,597,376 of 124,439,808 = 31.0%` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "No vocabulary means no embedding table",
      body: [{ t: "p", text: "A language model needs one learned vector per token type — 50,257 × 768 = 38.6M parameters for GPT-2 small, nearly a third of the model. A vision transformer has **no vocabulary at all**: a patch is an arbitrary array of pixel values, projected by one shared 768 × 768 matrix regardless of content. The entire embedding cost is that matrix plus 197 positional vectors plus the `[CLS]` token — 742,656 parameters. So ViT-Base at 86.4M is *almost all transformer*, where GPT-2 at 124.4M is a third lookup table. It also means there is no tokenisation step, no out-of-vocabulary problem, and none of the cross-lingual cost lesson 4.8 measured." }] },

    { t: "h2", n: "04", text: "Resolution is expensive", id: "resolution" },

    {"kind": "trace", "title": "Four times the resolution is 254 times the attention entries", "caption": "**224×224 gives 197 tokens and 38,809 attention entries per head per layer; 896×896 gives 3,137 tokens and 9,840,769.** Which is 4.3's quadratic term arriving as a product decision rather than a sequence-length one: **in vision you choose the sequence length by choosing the resolution and the patch size, so a “better image” is a quadratically more expensive forward pass** — and it is why high-resolution ViTs use windowed or hierarchical attention instead.", "left": "image", "codeW": 140, "vars": ["patches", "tokens", "attention entries"], "steps": [{"code": "224 x 224", "state": ["196", "197", "38,809"], "tone": "good"}, {"code": "384 x 384", "state": ["576", "577", "332,929"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "448 x 448", "state": ["784", "785", "616,225"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "896 x 896", "state": ["3136", "3137", "9,840,769"], "changed": [0, 1, 2], "tone": "crit", "note": "254x"}], "t": "diagram", "id": "dg-5_7-04-2"},





    /* program:4 */ { t: "code", lang: "python", title: "Resolution against attention (executed)", code: `for side in (224, 384, 448, 896):
    n = (side // 16) ** 2 + 1
    print(f"{side} x {side}: {n:5,} tokens, {n * n:>10,} attention entries per head and layer, {n * n / 197 ** 2:6.1f}x")`,
      out: `224 x 224:   197 tokens,     38,809 attention entries per head and layer,    1.0x
384 x 384:   577 tokens,    332,929 attention entries per head and layer,    8.6x
448 x 448:   785 tokens,    616,225 attention entries per head and layer,   15.9x
896 x 896: 3,137 tokens,  9,840,769 attention entries per head and layer,  253.6x` } /* end program:4 */,

    { t: "callout", kind: "crit", title: "Doubling the image side multiplies attention by sixteen",
      body: [{ t: "p", text: "Patches scale with **area**, so doubling the side quadruples the sequence length — and attention is quadratic in sequence length, so the cost goes up by 16. From 224 to 896 pixels is 4x the side, 16x the tokens, and **254x** the attention entries. This is the central practical problem with ViT: images have far more natural resolution than text has tokens, and the obvious way to use it is the most expensive thing you can do to a transformer. Larger patches reduce the count but throw away detail, which is the trade every ViT configuration is making." }] },

    { t: "h2", n: "05", text: "What ViT gives up", id: "bias" },

    {"kind": "trace", "title": "Three priors given up, and the crossover where that becomes a gain", "caption": "**Locality: a 3×3 convolution can only see neighbours, while ViT's layer-1 attention is unconstrained over all 38,809 pairs — nothing tells it adjacent patches are related. Translation equivariance: one kernel slides everywhere, so a feature found in one place is found in all; ViT must learn that per position. Hierarchy: a CNN's receptive field grows with depth, while every ViT layer is global from the start.** And the trade shows up as a data threshold: **ResNet wins at 1.3M images, equal at 14M, ViT wins clearly at 300M.**", "left": "prior", "codeW": 180, "vars": ["what a CNN gets free", "what ViT must learn"], "steps": [{"code": "locality", "state": ["a 3x3 kernel sees neighbours", "all 38,809 pairs, unconstrained"], "tone": "crit"}, {"code": "translation equivariance", "state": ["one kernel slides everywhere", "separately, per position"], "changed": [0, 1], "tone": "crit"}, {"code": "hierarchy", "state": ["receptive field grows with depth", "global from layer 1"], "changed": [0, 1], "tone": "crit"}, {"code": "1.3M images", "state": ["ResNet wins", "-"], "changed": [0, 1], "tone": "warn"}, {"code": "300M images", "state": ["-", "ViT wins clearly"], "changed": [0, 1], "tone": "violet", "note": "the priors become limits"}], "t": "diagram", "id": "dg-5_7-05-3"},





    { t: "dl", items: [
      ["Locality", "A 3×3 convolution can only see neighbouring pixels. ViT's layer-1 attention is unconstrained over all 38,809 token pairs — nothing tells it that adjacent patches are related."],
      ["Translation equivariance", "The same convolutional kernel slides across every position, so a feature detected at one place is detected everywhere. ViT must learn this separately for each position."],
      ["Hierarchy", "A CNN's receptive field grows with depth, building edges into textures into objects. Every ViT layer has a global receptive field from the start."],
      ["What it gains", "None of those priors are imposed, so with enough data the model can learn better ones — including relationships a fixed convolutional structure cannot express."]
    ] },

    /* program:5 */ { t: "table", head: ["Pretraining data", "Images", "Outcome reported in the ViT paper"],
      rows: [
        ["ImageNet-1k", "1.3 million", "ResNets ahead"],
        ["ImageNet-21k", "14 million", "About equal"],
        ["JFT-300M", "300 million", "ViT ahead"]
      ] } /* end program:5 */,

    { t: "callout", kind: "tradeoff", title: "Inductive bias is worth a lot of data, until it isn't",
      body: [{ t: "p", text: "That table is the entire ViT result, and it generalises well beyond vision. A hard-coded prior like convolution is a substitute for data: it tells the model something true about images that it would otherwise have to learn. When data is scarce that is a decisive advantage, and ResNets win. As data grows the model can learn those regularities itself — and also learn ones the prior forbids — so the advantage inverts. At 300M images ViT wins clearly. The practical reading for anyone not sitting on 300M labelled images is that you should almost certainly start from a **pretrained** ViT, which imports someone else's data advantage, rather than training one from scratch." }] },

    { t: "h2", n: "06", text: "Swin: locality, restored", id: "swin" },

    /* program:6 */ { t: "code", lang: "python", title: "Windows of 7 x 7 patches (executed)", code: `for side in (224, 448, 896):
    n = (side // 16) ** 2
    print(f"{side} x {side}: {n:5,} patches   all pairs {n * n:>9,}   inside 7 x 7 windows {n * 49:>7,}   {n / 49:.0f}x fewer")`,
      out: `224 x 224:   196 patches   all pairs    38,416   inside 7 x 7 windows   9,604   4x fewer
448 x 448:   784 patches   all pairs   614,656   inside 7 x 7 windows  38,416   16x fewer
896 x 896: 3,136 patches   all pairs 9,834,496   inside 7 x 7 windows 153,664   64x fewer` } /* end program:6 */,

    { t: "diagram", kind: "compare", title: "Two ways to attend over patches",
      columns: [
        { title: "ViT: global attention", tone: "violet", items: [
          "Every patch attends to every patch",
          "O(n squared) in patch count",
          "Global receptive field at layer 1",
          "No spatial prior at all",
          "Needs very large pretraining data",
          "Strong for classification"
        ] },
        { title: "Swin: shifted windows", tone: "good", items: [
          "Attention within 7x7 local windows",
          "O(n) in patch count",
          "Receptive field grows with depth",
          "Locality and hierarchy restored",
          "Trains well on ImageNet-scale data",
          "Backbone for detection and segmentation"
        ] }
      ] },

    { t: "callout", kind: "insight", title: "The shift is what makes local attention work",
      body: [{ t: "p", text: "Pure window attention has an obvious flaw: information never crosses a window boundary, so two patches in adjacent windows can never interact no matter how deep the network goes. Swin's fix is to **offset the window grid by half a window between consecutive layers**, so a boundary in one layer sits in the middle of a window in the next. Information propagates across the whole image within a few layers while every individual attention computation stays local. That single idea is what made a hierarchical, linear-cost vision transformer practical, and it is why Swin rather than ViT became the standard backbone for detection and segmentation, where high resolution is not optional." }] },

    { t: "h2", n: "07", text: "What transferred, and what did not", id: "transfer" },

    {"kind": "trace", "title": "Everything vision-specific lives in the first ten lines", "caption": "**The encoder is the same encoder — same multi-head attention, same Pre-LN blocks, same FFN at 4× width, same `[CLS]` pooling as BERT** — and the rows that differ are all about how the input becomes tokens. Which is the striking claim of ViT, and it is checkable: **two rows say “identical”.** The one row with a real asymmetry is positional encoding: **ViT uses a learned 1-D table over a flattened 2-D grid**, so the model is not told which patches are vertically adjacent.", "left": "component", "codeW": 150, "vars": ["language transformer", "vision transformer"], "steps": [{"code": "tokenisation", "state": ["subword vocabulary, 30k-128k", "fixed pixel patches, no vocabulary"], "tone": "crit"}, {"code": "embedding cost", "state": ["31.0% of GPT-2 small", "0.9% of ViT-Base"], "changed": [0, 1], "tone": "crit"}, {"code": "sequence length", "state": ["set by the text", "set by resolution and patch size"], "changed": [0, 1], "tone": "warn"}, {"code": "positional encoding", "state": ["learned or RoPE, 1-D", "learned 1-D over a 2-D grid"], "changed": [0, 1], "tone": "warn"}, {"code": "encoder blocks / pooling", "state": ["identical", "identical"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-5_7-07-4"},





    { t: "p", text: "The striking thing about ViT is how little had to change. The encoder is the same encoder — same multi-head attention, same Pre-LN blocks, same FFN at 4x width, same `[CLS]` pooling as BERT. Everything specific to vision lives in the first ten lines: how pixels become tokens." },

    { t: "table",
      head: ["Component", "Language transformer", "Vision transformer"],
      rows: [
        ["Tokenisation", "Subword vocabulary, 30k–128k entries", "Fixed-size pixel patches, no vocabulary"],
        ["Embedding cost", "31.0% of GPT-2 small", "0.9% of ViT-Base"],
        ["Sequence length", "Set by text length", "Set by resolution and patch size, fixed per config"],
        ["Positional encoding", "Learned or RoPE, 1-D", "Learned, 1-D over a flattened 2-D grid"],
        ["Encoder blocks", "Identical", "Identical"],
        ["Pooling", "[CLS] or mean", "[CLS]"]
      ] },

    { t: "callout", kind: "note", title: "The positional encoding is a small scandal",
      body: [{ t: "p", text: "ViT flattens a 14×14 grid into a 196-length sequence and applies **1-D** learned positional embeddings — the model is told patch 13 comes before patch 14, but nothing tells it that patch 14 sits directly below patch 0. It has to infer two-dimensional structure from the data. That it works at all is evidence for how much a transformer can learn from scale, and it is exactly the kind of thing later architectures fixed: 2-D positional encodings and relative position biases, which Swin uses, do measurably better." }] },

    { t: "callout", kind: "trap", title: "Raising resolution without counting patches",

      body: [

        { t: "p", text: "Doubling image resolution quadruples the number of patches, and attention cost grows with the square of that, so latency rises far more than expected." },

        { t: "p", text: "Choose resolution from measured latency, and use hierarchical or windowed attention for high-resolution inputs." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Take a ViT apart", difficulty: "core", minutes: 40,
      requirements: [
        "Load a ViT and confirm the patch embedding is a Conv2d with kernel equal to stride.",
        "Compute the token count and attention entries for three resolutions you might deploy at.",
        "Extract attention maps from layer 1 and layer 12 and check whether early layers learned locality.",
        "Compare a ViT and a ResNet of similar parameter count fine-tuned on a few thousand images, and note which wins.",
        "Interpolate a ViT's positional embeddings to a larger resolution and measure what it costs in accuracy."
      ],
      hint: "Measure locality as the attention-weighted distance between patches: build a 196 × 196 matrix of grid distances once, multiply it by each head's attention map, and average over query patches.",
      solution: {
        lang: "python", title: "vit_apart.py",
        code: `import os
import numpy as np, torch
from transformers import ViTForImageClassification
vit = ViTForImageClassification.from_pretrained("google/vit-base-patch16-224", attn_implementation="eager").eval()

# 1. The patch embedding is a convolution with kernel == stride.
conv = vit.vit.embeddings.patch_embeddings.projection
print(f"patch embedding: {conv.__class__.__name__} kernel {conv.kernel_size} stride {conv.stride} -> {conv.out_channels} channels")

# 2. Tokens and attention entries per head at deployment resolutions.
for res in (224, 384, 512):
    n = (res // 16) ** 2 + 1
    print(f"{res}px: {n:5} tokens, {n * n:>10,} attention entries per head per layer")

# 3. A synthetic image: smooth gradients plus a bright square. Normalise as ViT expects (mean 0.5, std 0.5).
y, x = np.mgrid[0:224, 0:224] / 223.0
img = np.stack([x, y, 0.5 * (x + y)]); img[:, 80:144, 80:144] = 1.0
pix = torch.tensor((img - 0.5) / 0.5, dtype=torch.float32)[None]
with torch.no_grad(): out = vit(pixel_values=pix, output_attentions=True)
grid = np.array([(i // 14, i % 14) for i in range(196)])
dist = np.abs(grid[:, None] - grid[None]).sum(-1)                         # Manhattan distance between patches
for layer in (0, 11):
    A = out.attentions[layer][0, :, 1:, 1:].numpy()                        # drop [CLS]
    mean_d = (A * dist).sum(-1).mean(-1)                                    # attention-weighted distance per head
    print(f"layer {layer + 1:2}: mean attended distance per head (patches) min {mean_d.min():.2f} median {np.median(mean_d):.2f} max {mean_d.max():.2f}")

# 5. Interpolated position embeddings at 384px: does the prediction survive?
big = torch.nn.functional.interpolate(pix, size=384, mode="bilinear", align_corners=False)
with torch.no_grad():
    p224 = out.logits.softmax(-1)[0]; p384 = vit(pixel_values=big, interpolate_pos_encoding=True).logits.softmax(-1)[0]
lab = vit.config.id2label
print(f"\\n224px top-1: {lab[int(p224.argmax())]!r} ({p224.max():.3f}); 384px with interpolated positions: {lab[int(p384.argmax())]!r} ({p384.max():.3f})")
print(f"top-5 overlap between the two: {len(set(p224.topk(5).indices.tolist()) & set(p384.topk(5).indices.tolist()))} of 5")
`,
        out: `patch embedding: Conv2d kernel (16, 16) stride (16, 16) -> 768 channels
224px:   197 tokens,     38,809 attention entries per head per layer
384px:   577 tokens,    332,929 attention entries per head per layer
512px:  1025 tokens,  1,050,625 attention entries per head per layer
layer  1: mean attended distance per head (patches) min 0.30 median 3.46 max 6.77
layer 12: mean attended distance per head (patches) min 8.16 median 8.89 max 9.61

224px top-1: 'lighter, light, igniter, ignitor' (0.033); 384px with interpolated positions: 'beaker' (0.031)
top-5 overlap between the two: 0 of 5`,
        notes: [
          { t: "p", text: "The patch embedding is a `Conv2d` with a 16×16 kernel and stride 16, so non-overlapping patches are flattened and projected in one operation. Token count grows with the square of resolution (197 at 224 px, 1,025 at 512 px), and attention entries with its fourth power: 38,809 against 1,050,625 per head per layer." },
          { t: "p", text: "Layer 1 learned locality without any convolutional prior. Its most local head attends on average 0.3 patches away, and the median head 3.5. By layer 12 every head attends 8–10 patches away, close to the image-wide average. Early layers behave like small convolutions; late layers mix globally." },
          { t: "p", text: "Running the 384 px version with interpolated position embeddings changed the top prediction and kept none of the top-5 classes. The input here is a synthetic gradient with no real class, so the confidences are low (about 0.03). That is exactly the regime where the shift is most visible. Measure accuracy on labelled images at both resolutions before deploying at a size the model was not trained on. A ViT-against-ResNet fine-tuning comparison needs a labelled image set and training runs, and is not executed here." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a ViT that slowed to a crawl at high resolution",
      body: [
        { t: "p", text: "**Symptom.** An inspection model became too slow for the line after its input resolution was doubled." },
        { t: "p", text: "**Mechanism.** Doubling resolution quadruples the number of patches, and attention cost grows with the square of that." },
        { t: "p", text: "**Fix.** Resolution is chosen from measured latency, and a hierarchical model with local attention was used where fine detail mattered." }
      ] }
  ],

  takeaways: [
    "A 224×224 image at 16×16 patches gives 14×14 = 196 patches of 768 values each, plus [CLS] = 197 tokens.",
    "16*16*3 = 768 equalling ViT-Base's d_model is a coincidence — ViT-Large uses the same patches with d_model 1024.",
    "The patch projection is implemented as a Conv2d with kernel = stride = patch size, which is exactly the per-patch linear projection in one optimised call.",
    "ViT-Base is 86,389,248 parameters and its embeddings are just 0.9% of them, against 31.0% for GPT-2 small's token table.",
    "There is no vocabulary, so no tokenisation, no out-of-vocabulary problem, and none of the cross-lingual token cost.",
    "Patches scale with area and attention with the square of tokens, so doubling the image side multiplies attention entries by 16.",
    "ViT discards locality, translation equivariance and hierarchy — a CNN's three priors — and must learn them from data.",
    "ResNets win at 1.3M images, the two are equal at 14M, and ViT wins clearly at 300M: inductive bias is a substitute for data.",
    "Swin's local windows cut attention pairs by 4x at 224px and 64x at 896px, and the half-window shift between layers is what lets information cross window boundaries.",
    "ViT uses 1-D positional embeddings over a flattened 2-D grid — the model is never told which patches are vertically adjacent."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why are ViT's embeddings only 0.9% of its parameters when GPT-2's are 31%?",
      options: ["ViT uses a smaller d_model", "No vocabulary: one shared projection", "ViT shares embeddings across layers", "ViT has no positional embeddings"],
      answer: 1,
      why: "GPT-2 stores 50,257 × 768 = 38.6M parameters, one vector per token type. ViT's entire embedding cost is one 768 × 768 projection plus 197 positional vectors and a [CLS] token — 742,656 parameters. A patch is arbitrary pixel values, so there is nothing to look up." },
    { stem: "Why is the patch embedding implemented as a Conv2d?",
      options: ["To add a convolutional inductive bias", "Kernel = stride is a per-patch projection", "To reduce the number of parameters", "For backward compatibility with CNNs"],
      answer: 1,
      why: "Kernel size 16 with stride 16 means no overlap and one visit per patch, so the operation is identical to flattening each patch and multiplying by a shared matrix. Writing it as a conv fuses the split and the projection into one optimised call. It looks like a convolutional layer until you notice the stride equals the kernel." },
    { stem: "Going from 224×224 to 448×448, how does attention cost change?",
      options: ["It doubles", "About 16×", "It stays the same", "It grows 4×"],
      answer: 1,
      why: "196 patches become 784, and attention entries go from 38,809 to 616,225. That compounding is why high-resolution ViT is hard: images have far more natural resolution than text has tokens, and using it is the most expensive thing you can do to a transformer." },
    { stem: "Why did ResNets beat ViT on ImageNet-1k but lose on JFT-300M?",
      options: ["ViT is badly optimised for small data", "Convolutional bias substitutes for data", "ResNets have more parameters", "ImageNet-1k has label noise"],
      answer: 1,
      why: "Locality, translation equivariance and hierarchy are true facts about images that a CNN gets for free and a ViT must learn. At 1.3M images that head start wins; at 14M they are equal; at 300M the ViT learns those regularities and others the convolutional prior forbids. For anyone without 300M images, the practical answer is to start from a pretrained ViT." }
  ] },

  interview: { title: "Interview", sub: "Transformers beyond text", questions: [
    { level: "Core", q: "How does a Vision Transformer work?",
      strong: "Split the image into patches, project each to d_model, add [CLS] and positions, run a standard encoder.",
      answer: [{ t: "p", text: "You cut the image into fixed-size non-overlapping patches — 16 by 16 for the standard configuration — flatten each one and project it linearly to d_model. For a 224 by 224 image that gives a 14 by 14 grid, so 196 patches, each 16 times 16 times 3 equals 768 values. Prepend a [CLS] token, add positional embeddings, and you have 197 tokens going into a completely standard transformer encoder, with the [CLS] output feeding a classification head. The striking thing is how little changes: the encoder is the same multi-head attention, the same Pre-LN blocks, the same 4x FFN as BERT. Everything vision-specific is in how pixels become tokens. One implementation detail worth knowing is that the patch projection is written as a Conv2d with kernel size equal to stride equal to the patch size — that's not adding convolutional bias, it's literally the same arithmetic as flattening and multiplying, done in one optimised call. And a nice structural contrast: ViT's embeddings are 0.9% of its parameters where GPT-2's token table is 31.0%, because there's no vocabulary to store." }] },
    { level: "Senior", q: "When would you use a ViT rather than a CNN?",
      strong: "When you can start from large-scale pretraining; otherwise a CNN's inductive bias wins.",
      answer: [{ t: "p", text: "The deciding factor is data, and specifically whether you can import someone else's. The ViT paper's own results are the cleanest statement of it: pretrained on ImageNet-1k at 1.3 million images a ResNet wins, at ImageNet-21k's 14 million they're roughly equal, and at JFT-300M the ViT wins clearly. The reason is that a convolution hard-codes three true facts about images — locality, translation equivariance and hierarchy — and those are a substitute for data. When data is scarce that head start is decisive. With enough data the model learns those regularities itself, plus relationships the convolutional structure forbids, and the advantage inverts. So in practice, if I'm fine-tuning from a large-scale pretrained checkpoint I'd use a ViT, because I'm importing the data advantage. If I'm training from scratch on a few thousand domain images, I'd use a CNN or a hybrid. And for detection or segmentation I'd reach for Swin rather than plain ViT, because those need high resolution and ViT's cost is quadratic in patches — I computed it at 896 by 896, where ViT needs 9.8 million attention pairs against Swin's 153,664, a 64x difference. Swin gets that by attending within local windows and shifting the window grid by half a window between layers so information still crosses boundaries." }] },
    { level: "Senior", q: "What does ViT tell you about transformers in general?",
      strong: "The architecture is domain-agnostic; what changes is tokenisation, and inductive bias trades against data.",
      answer: [{ t: "p", text: "Two things, and both generalise well beyond vision. First, the transformer block is genuinely domain-agnostic. ViT changed essentially nothing about the encoder — same attention, same Pre-LN residual blocks, same FFN ratio, same [CLS] pooling. All the domain knowledge went into the first ten lines, deciding how raw input becomes a sequence of vectors. That's why the same recipe went on to work for audio, video, protein sequences and time series: if you can define a sensible tokenisation, you can use a transformer. It also means the interesting design work in a new domain is the tokenisation, not the architecture. Second, and more broadly useful, ViT is the cleanest available demonstration that inductive bias and data are substitutes. A convolution encodes true priors about images; encoding them saves you the data you'd need to learn them, and costs you the ability to learn anything they exclude. Below a data threshold the prior wins, above it the flexibility does, and the ViT paper mapped that crossover explicitly. That framing is worth carrying into any architecture decision — when someone proposes a structurally simpler, more general model, the right question isn't whether it's better but at what data scale it becomes better, and whether you'll be operating above or below that point." }] }
  ] }
});
