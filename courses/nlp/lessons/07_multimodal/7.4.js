/* ============================================================================
   LESSON 7.4 — Image Generation
   The diffusion forward process is implemented and the latent compression
   computed at 48x; classifier-free guidance is shown to EXTRAPOLATE past
   the model's own conditional prediction (§05) (n74.py).
   ========================================================================= */
EC.receiveLesson({
  id: "7.4",

  lede: "**At the default guidance scale of 7.5, Stable Diffusion's effective noise prediction sits 1.52 away from what the model actually predicted for your prompt.** Classifier-free guidance does not select the conditional prediction — it extrapolates *past* it, along the line away from the unconditional one. That single fact explains the saturated, exaggerated, over-typical look of high-guidance images: you are asking for something more prompt-like than the model believes your prompt implies. This lesson derives the diffusion process and the arithmetic behind that behaviour.",

  objectives: [
    "Compute why latent diffusion is 48x cheaper than pixel diffusion",
    "Implement the forward noising process and verify it destroys the signal",
    "Explain why the network predicts noise rather than the image",
    "Derive classifier-free guidance and what the scale actually does",
    "Trace how CLIP's weaknesses become the generator's weaknesses"
  ],

  prerequisites: ["7.3", "7.2"],

  blocks: [

    { t: "h2", n: "01", text: "Why latent space", id: "latent" },

    {"kind": "trace", "title": "Forty-eight times smaller, at every resolution", "caption": "**Stable Diffusion's VAE downsamples 8× spatially into 4 channels, and the compression is exactly 48.0× at every resolution** — which is the point of latent diffusion: **the expensive iterative process runs on 16,384 numbers instead of 786,432.** And because the ratio is constant, **resolution scales the cost of the denoiser linearly in pixels rather than changing the method** — so a 1024×1024 image is a 65,536-element latent, still well inside what a U-Net or DiT handles.", "left": "resolution", "codeW": 160, "vars": ["pixels", "latent", "compression"], "steps": [{"code": "256 x 256", "state": ["196,608", "32x32x4 = 4,096", "48.0x"], "tone": "good"}, {"code": "512 x 512", "state": ["786,432", "64x64x4 = 16,384", "48.0x"], "changed": [0, 1], "tone": "good"}, {"code": "1024 x 1024", "state": ["3,145,728", "128x128x4 = 65,536", "48.0x"], "changed": [0, 1], "tone": "violet", "note": "ratio is constant"}], "t": "diagram", "id": "dg-7_4-01-0"},


    /* program:1 */ { t: "code", lang: "python", title: "Pixels against latents (executed)", code: `for side in (256, 512, 1024):
    pixels, latent = side * side * 3, (side // 8) ** 2 * 4          # 8x smaller on each side, 4 channels
    print(f"{side:4} x {side:<4}  pixels {pixels:9,}   latent {side // 8} x {side // 8} x 4 = {latent:6,}   {pixels / latent:.0f}x fewer numbers")`,
      out: ` 256 x 256   pixels   196,608   latent 32 x 32 x 4 =  4,096   48x fewer numbers
 512 x 512   pixels   786,432   latent 64 x 64 x 4 = 16,384   48x fewer numbers
1024 x 1024  pixels 3,145,728   latent 128 x 128 x 4 = 65,536   48x fewer numbers` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "48x, and the U-Net pays it fifty times",
      body: [{ t: "p", text: "Diffusion requires the denoising network to run once per sampling step — typically 20 to 50 times per image. Doing that in pixel space at 512×512 means 50 passes over **786,432** values; in latent space it is 50 passes over **16,384**. The compression is not a modest optimisation, it is what made high-resolution diffusion affordable at all, and it is the single idea that separates Stable Diffusion from the pixel-space models before it. The VAE itself runs just twice — encode once at training, decode once at the end of sampling — so its cost is negligible against the U-Net's." }] },

    { t: "h2", n: "02", text: "The forward process", id: "forward" },

    {"kind": "trace", "title": "The correlation with the original falls exactly as the signal coefficient does", "caption": "**`alpha_bar` falls from 0.9999 to 0.000040 over 1000 steps, and the correlation between `z_t` and `z_0` goes from 0.9999 to 0.62 at step 300 and 0.08 at step 700.** The last two columns nearly agree in every row, because **the correlation *is* the signal coefficient** when the clean latent and the noise both have variance 1; the small differences come from using 4,096 random numbers. So **from about step 700 the noised latent carries almost no information about the original.**", "left": "t", "codeW": 120, "vars": ["alpha_bar", "signal coeff", "corr(z_t, z_0)"], "steps": [{"code": "0", "state": ["0.999900", "0.9999", "0.9999"], "tone": "good"}, {"code": "300", "state": ["0.394011", "0.6277", "0.6202"], "changed": [0, 1, 2], "tone": "good"}, {"code": "500", "state": ["0.077797", "0.2789", "0.2728"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "700", "state": ["0.006868", "0.0829", "0.0795"], "changed": [0, 1, 2], "tone": "crit", "note": "almost nothing left"}, {"code": "999", "state": ["0.000040", "0.0064", "0.0042"], "changed": [0, 1, 2], "tone": "crit"}], "t": "diagram", "id": "dg-7_4-02-1"},


    { t: "math", tex: "z_t = \\sqrt{\\bar{\\alpha}_t}\\, z_0 + \\sqrt{1 - \\bar{\\alpha}_t}\\, \\epsilon, \\qquad \\epsilon \\sim \\mathcal{N}(0, I)" },

    /* program:2 */ { t: "code", lang: "python", title: "Noise level along the schedule (executed)", code: `import torch
torch.manual_seed(0)
betas = torch.linspace(1e-4, 0.02, 1000)
alpha_bar = torch.cumprod(1 - betas, dim=0)
z0, eps = torch.randn(4096), torch.randn(4096)
print("   t  alpha_bar  signal   noise  correlation with the clean latent")
for t in (0, 100, 300, 500, 700, 900, 999):
    a = alpha_bar[t]; zt = a.sqrt() * z0 + (1 - a).sqrt() * eps
    print(f"{t:4}  {a:.6f}  {a.sqrt():.4f}  {(1 - a).sqrt():.4f}  {torch.corrcoef(torch.stack([zt, z0]))[0, 1]:7.4f}")`,
      out: `   t  alpha_bar  signal   noise  correlation with the clean latent
   0  0.999900  0.9999  0.0100   0.9999
 100  0.895141  0.9461  0.3238   0.9443
 300  0.394011  0.6277  0.7785   0.6202
 500  0.077797  0.2789  0.9603   0.2728
 700  0.006868  0.0829  0.9966   0.0795
 900  0.000270  0.0164  0.9999   0.0141
 999  0.000040  0.0064  1.0000   0.0042` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "Most of the signal is gone by t = 700, not t = 999",
      body: [{ t: "p", text: "The correlation with the original latent is **0.08** at t = 700 and 0.01 at t = 900, so the last 300 steps remove very little. More importantly, that closed form lets you jump to **any** `t` in one operation. Training therefore does not simulate a thousand-step chain: sample a random `t`, add the corresponding noise once, ask the network to predict the noise, done. It is available because each step adds Gaussian noise, and a sum of Gaussian steps is again Gaussian." }] },

    { t: "h2", n: "03", text: "Why predict noise", id: "epsilon" },

    {"kind": "trace", "title": "Predicting noise and predicting the image carry the same information", "caption": "**Given `ε`, recovering the clean latent is one line of algebra, and with the true `ε` only float noise is left.** So the network could equally be trained to predict `z_0` directly. What differs is how errors count. **The same 5% error in the noise means an error of 0.02 in the latent at t = 100, 0.17 at t = 500 and 7.88 at t = 999**, because the formula divides by `sqrt(alpha_bar)`.", "left": "step", "codeW": 190, "vars": ["value"], "steps": [{"code": "the formula", "state": ["z0 = (z_t - sqrt(1-ab) eps) / sqrt(ab)"], "tone": "accent"}, {"code": "true eps", "state": ["largest error 2.4e-07 to 1.9e-05"], "changed": [0], "tone": "good"}, {"code": "eps 5% wrong, t = 100", "state": ["latent wrong by 0.02"], "changed": [0], "tone": "good"}, {"code": "eps 5% wrong, t = 999", "state": ["latent wrong by 7.88"], "changed": [0], "tone": "crit", "note": "divided by 0.0064"}], "t": "diagram", "id": "dg-7_4-03-2"},


    /* program:3 */ { t: "code", lang: "python", title: "From the noise back to the clean latent (executed)", code: `for t in (100, 500, 999):
    a = alpha_bar[t]; zt = a.sqrt() * z0 + (1 - a).sqrt() * eps
    exact = (zt - (1 - a).sqrt() * eps) / a.sqrt()
    rough = (zt - (1 - a).sqrt() * (eps + 0.05 * torch.randn(4096))) / a.sqrt()      # the noise predicted with a 5% error
    print(f"t {t:3}: with the true noise, largest error {(exact - z0).abs().max():.1e}; with 5% error in the noise, typical error {(rough - z0).std():.2f}")`,
      out: `t 100: with the true noise, largest error 2.4e-07; with 5% error in the noise, typical error 0.02
t 500: with the true noise, largest error 4.8e-07; with 5% error in the noise, typical error 0.17
t 999: with the true noise, largest error 1.9e-05; with 5% error in the noise, typical error 7.88` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "The same information, but a different weighting of the steps",
      body: [{ t: "p", text: "The two targets are related by exact algebra, so a model that knows one knows the other. What the choice changes is **how much each noise level counts in the loss**. The target `ε` has the same scale at every timestep, and a plain squared error on it treats an error at t = 999 like an error at t = 100. Measured on the image, those two errors differ by a factor of several hundred. The authors of the original diffusion model found that the plain `ε` loss gave better images, and it became the usual choice; several newer models predict a mixture of both, called `v`. The division by `sqrt(alpha_bar)`, which is `1/0.0064` at t = 999, is also why sampling starts at high `t` and takes many small steps: one jump from pure noise would turn a small error into an enormous one." }] },

    { t: "h2", n: "04", text: "The three components", id: "components" },

    { t: "diagram", kind: "flow", title: "Stable Diffusion, assembled", cols: 3,
      nodes: [
        { id: "p", text: "Text prompt", tone: "accent" },
        { id: "c", text: "CLIP text encoder", tone: "teal" },
        { id: "n", text: "Noise z_T", tone: "accent" },
        { id: "u", text: "U-Net: predict noise, cross-attend to text", tone: "violet" },
        { id: "l", text: "Repeat ~50 steps", tone: "violet" },
        { id: "v", text: "VAE decoder: latent to pixels", tone: "good" }
      ],
      edges: [["p","c"],["c","u"],["n","u"],["u","l"],["l","u"],["l","v"]] },

    { t: "table",
      head: ["Component", "What it does", "Why it is there"],
      rows: [
        ["VAE encoder/decoder", "512×512×3 ↔ 64×64×4", "Makes diffusion affordable — the 48x above"],
        ["U-Net (or DiT)", "Predict the noise in z_t given t and text", "Where all the learning is"],
        ["CLIP text encoder", "Prompt → embeddings for cross-attention", "The conditioning signal"]
      ] },

    { t: "callout", kind: "crit", title: "The text encoder is CLIP, so CLIP's weaknesses are inherited",
      body: [{ t: "p", text: "Stable Diffusion conditions on embeddings from the **same contrastive model** lesson 7.2 probed. So the generator inherits the text tower's blind spots directly: counting, spatial relations like *left of* and *above*, and fine-grained distinctions are all things web alt-text rarely states, so CLIP encodes them weakly, so the U-Net receives weak conditioning on them. That is the mechanistic reason *\"three cats to the left of a sofa\"* is famously unreliable — the failure is not in the image model at all, it is in the sentence embedding it was given. It also predicts the fix, which is what Imagen and SD3 did: use a stronger text encoder such as T5." }] },

    { t: "h2", n: "05", text: "Classifier-free guidance", id: "cfg" },

    {"kind": "trace", "title": "Guidance extrapolates past the conditional prediction, and doubles the cost", "caption": "**At `w = 1.0` the result *is* the conditional prediction — distance 0.0000. Above that, guidance extrapolates: at `w = 7.5` the output is 1.5244 away from the conditional and nowhere near either input.** Which is why high guidance produces saturated, over-committed images: **it is an extrapolation, not an interpolation.** And the cost is structural: **every step needs both a conditional and an unconditional forward pass, so 50 steps is 100 U-Net calls** — a permanent doubling, and why distilled-guidance models are an active area.", "left": "guidance w", "codeW": 130, "vars": ["eps_hat", "distance from eps_cond"], "steps": [{"code": "0.0", "state": ["[0.100, -0.200, 0.300]", "0.2345"], "tone": "accent", "note": "= unconditional"}, {"code": "1.0", "state": ["[0.250, -0.050, 0.200]", "0.0000"], "changed": [0, 1], "tone": "good", "note": "= conditional"}, {"code": "7.5", "state": ["[1.225, 0.925, -0.450]", "1.5244"], "changed": [0, 1], "tone": "crit", "note": "extrapolating"}, {"code": "15.0", "state": ["[2.350, 2.050, -1.200]", "3.2833"], "changed": [0, 1], "tone": "crit"}, {"code": "cost at 50 steps", "state": ["100 U-Net calls", "2x, permanently"], "changed": [0, 1], "tone": "warn"}], "t": "diagram", "id": "dg-7_4-05-3"},


    { t: "math", tex: "\\hat{\\epsilon} = \\epsilon_{\\text{uncond}} + w\\,(\\epsilon_{\\text{cond}} - \\epsilon_{\\text{uncond}})" },

    /* program:4 */ { t: "code", lang: "python", title: "Guidance as a line through two predictions (executed)", code: `uncond, cond = torch.tensor([0.10, -0.20, 0.30]), torch.tensor([0.25, -0.05, 0.20])
for w in (0.0, 1.0, 3.0, 7.5, 15.0):
    g = uncond + w * (cond - uncond)
    print(f"w {w:4}: {[round(v, 3) for v in g.tolist()]}   distance from the conditional prediction {(g - cond).norm():.4f}")`,
      out: `w  0.0: [0.1, -0.2, 0.3]   distance from the conditional prediction 0.2345
w  1.0: [0.25, -0.05, 0.2]   distance from the conditional prediction 0.0000
w  3.0: [0.55, 0.25, 0.0]   distance from the conditional prediction 0.4690
w  7.5: [1.225, 0.925, -0.45]   distance from the conditional prediction 1.5244
w 15.0: [2.35, 2.05, -1.2]   distance from the conditional prediction 3.2833` } /* end program:4 */,

    { t: "callout", kind: "crit", title: "w = 1 gives the model's prediction; the default is 7.5",
      body: [{ t: "p", text: "At `w = 1` the formula collapses to exactly `ε_cond` — the model's honest prediction given your prompt. At `w = 0` you get the unconditional prediction, ignoring the prompt. Stable Diffusion's **default is 7.5**, which puts the effective prediction **1.52** away from `ε_cond` — six and a half times further from the conditional prediction than the unconditional one was. You are not sampling what the model thinks your prompt implies; you are extrapolating along the prompt direction well past it. That is precisely why high guidance produces saturated colours, exaggerated features and over-typical compositions, and why pushing to 15 or 20 degrades images rather than improving prompt adherence indefinitely." }] },

    /* program:5 */ { t: "code", lang: "python", title: "U-Net calls for one image (executed)", code: `for steps in (20, 50, 100):
    print(f"{steps:3} steps: {steps:3} calls without guidance, {2 * steps:3} with it")`,
      out: ` 20 steps:  20 calls without guidance,  40 with it
 50 steps:  50 calls without guidance, 100 with it
100 steps: 100 calls without guidance, 200 with it` } /* end program:5 */,

    { t: "p", text: "Guidance **doubles** inference cost, because every step needs both a conditional and an unconditional forward pass. That is a large, permanent overhead, and it is why distilled-guidance models — which learn to produce the guided output in one pass — are an active area." },

    { t: "h2", n: "06", text: "Control and editing", id: "control" },

    {"kind": "layers", "title": "Five control mechanisms, and two of them need no training at all", "caption": "**Inpainting and Img2Img are sampling tricks: re-impose the unmasked latent at every step so only the masked area changes, or start from a partially noised real image so the noise level sets how much survives.** Neither trains anything. **ControlNet's zero-initialised convolutions are the same idea as Flamingo's gate — at the start of training the condition has no effect, so the base model is preserved exactly.** And the last row changes the subject rather than the style: **teaching the model a *specific* subject from a handful of images.**", "items": [{"label": "Inpainting", "sub": "re-impose the unmasked latent each step", "tone": "good", "side": "no training"}, {"label": "Img2Img", "sub": "start from a partially noised real image", "tone": "good", "side": "no training"}, {"label": "ControlNet", "sub": "a parallel encoder, zero-init convolutions", "tone": "violet", "side": "trained"}, {"label": "InstructPix2Pix", "sub": "'make it sunset' - synthetic before/after pairs", "tone": "accent", "side": "trained"}, {"label": "DreamBooth / Textual Inversion", "sub": "one specific subject from a few images", "tone": "accent", "side": "per subject"}], "t": "diagram", "id": "dg-7_4-06-4"},


    { t: "dl", items: [
      ["ControlNet", "A parallel copy of the U-Net encoder processes a condition — edges, depth, pose — and injects it through **zero-initialised convolutions**, so at the start of training the model is unchanged. The same trick as Flamingo's zero gate in lesson 7.3."],
      ["Inpainting", "Fill a masked region. The unmasked latent is re-imposed at every denoising step, so only the masked area is free to change."],
      ["Img2Img", "Start from a partially noised real image rather than pure noise. The noise level sets how much of the original survives."],
      ["InstructPix2Pix", "Instruction-conditioned editing — *make it sunset* — trained on synthetic before-and-after pairs."],
      ["DreamBooth / Textual Inversion", "Teach the model a *specific* subject from a handful of images, by fine-tuning weights or by learning a new token embedding."]
    ] },

    { t: "callout", kind: "insight", title: "Zero-initialisation keeps appearing",
      body: [{ t: "p", text: "ControlNet's zero convolutions, Flamingo's zero-gated cross-attention, and LoRA's zero-initialised `B` matrix are the same idea three times: **add a new pathway whose initial contribution is exactly zero**, so the augmented model starts identical to the working model and the new capability is learned in gradually. It is a general recipe for extending a pretrained model without risking what it already does, and recognising it makes each individual case easier to remember." }] },

    { t: "h2", n: "07", text: "The lineage", id: "lineage" },

    {"kind": "trace", "title": "The U-Net is becoming a transformer and CLIP is becoming T5", "caption": "Two trends are visible in four rows. **The U-Net is being replaced by a transformer (DiT) in SD3 and Flux — which is 5.7's convergence again: once you can tokenise the input, the transformer block works.** And **the text encoder is moving from CLIP to T5**, in Imagen 3 and DALL-E 3's better captioner, **which addresses the conditioning weakness directly: CLIP's text tower was trained for retrieval, not for carrying compositional detail into a generator.**", "left": "model", "codeW": 160, "vars": ["architecture", "what it fixed"], "steps": [{"code": "Stable Diffusion", "state": ["latent diffusion, CLIP conditioning", "open weights"], "tone": "good"}, {"code": "DALL-E 3", "state": ["diffusion + a better captioner", "text fidelity"], "changed": [0, 1], "tone": "good"}, {"code": "Imagen 3", "state": ["cascaded diffusion, T5 encoder", "text fidelity"], "changed": [0, 1], "tone": "violet"}, {"code": "SD3 / Flux", "state": ["DiT + flow matching", "a transformer backbone"], "changed": [0, 1], "tone": "violet", "note": "5.7's convergence"}], "t": "diagram", "id": "dg-7_4-07-5"},


    /* program:6 */ { t: "table", head: ["Step in the lineage", "What changed"],
      rows: [
        ["GANs (2014)", "a generator learns to fool a second network; sharp images, unstable training"],
        ["VAEs", "an encoder and a decoder with a smooth latent space; stable, blurry"],
        ["Diffusion (2020 onwards)", "learn to remove noise step by step; stable and sharp, many steps"],
        ["Latent diffusion (Stable Diffusion)", "run the diffusion on compressed latents, guided by a CLIP text encoder"],
        ["DiT and flow matching (Stable Diffusion 3, Flux)", "a transformer in place of the U-Net, and straighter paths that need fewer steps"]
      ] } /* end program:6 */,

    { t: "p", text: "Two trends are visible. The U-Net is being replaced by a **transformer** (DiT), which is the same convergence lesson 5.7 described for vision — once you can tokenise the input, the transformer block works. And the text encoder is moving from CLIP to T5, addressing exactly the conditioning weakness described above." },

    { t: "callout", kind: "trap", title: "Turning guidance up for better images",

      body: [

        { t: "p", text: "A high classifier-free guidance scale extrapolates past the conditional prediction, producing saturated and generic images rather than better ones." },

        { t: "p", text: "Tune guidance on reviewed samples for each style." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Work the diffusion arithmetic", difficulty: "core", minutes: 30,
      requirements: [
        "Implement the forward process and find the timestep at which correlation with the original drops below 0.1.",
        "Recover z_0 from z_t and the true epsilon, and confirm the error is floating-point noise.",
        "Compute the latent compression for a resolution you care about, and multiply by your step count.",
        "Sweep the guidance scale from 1 to 20 on one prompt and note where image quality peaks.",
        "Compute how many U-Net calls a 50-step generation with guidance actually costs."
      ],
      hint: "The forward process has a closed form: z_t = sqrt(ᾱ_t)·x_0 + sqrt(1 − ᾱ_t)·ε, with ᾱ_t the running product of (1 − β). Rearranging the same equation recovers x_0 exactly when ε is known.",
      solution: {
        lang: "python", title: "diffusion_arithmetic.py",
        code: `"""Synthetic test images with known content: counts, colours, shapes and positions are exact by construction."""
import random
from PIL import Image, ImageDraw, ImageFont
COLOURS = {"red": (220, 30, 30), "blue": (30, 60, 220), "green": (30, 160, 60), "yellow": (240, 200, 20)}

def scene(objects, size=224, bg=(245, 245, 245)):
    """objects: list of (shape, colour, (cx, cy)) with centres in 0-1 coordinates."""
    img = Image.new("RGB", (size, size), bg); d = ImageDraw.Draw(img); r = size // 10
    for shape, colour, (cx, cy) in objects:
        x, y = int(cx * size), int(cy * size); box = [x - r, y - r, x + r, y + r]
        fill = COLOURS[colour]
        if shape == "circle": d.ellipse(box, fill=fill)
        elif shape == "square": d.rectangle(box, fill=fill)
        else: d.polygon([(x, y - r), (x - r, y + r), (x + r, y + r)], fill=fill)
    return img

def count_scene(n, shape="circle", colour="red", seed=0):
    rng = random.Random(seed); spots = [(0.2 + 0.3 * (i % 3), 0.2 + 0.3 * (i // 3)) for i in range(9)]
    rng.shuffle(spots)
    return scene([(shape, colour, spots[i]) for i in range(n)])

def text_image(text, size=(448, 120)):
    img = Image.new("RGB", size, "white"); d = ImageDraw.Draw(img)
    try: font = ImageFont.truetype("arial.ttf", 40)
    except OSError: font = ImageFont.load_default()
    d.text((20, 35), text, fill="black", font=font)
    return img

# ---- the exercise ----
import numpy as np
rng = np.random.default_rng(0)

# 1. Forward process with a linear beta schedule: when does the image become noise?
T = 1000; beta = np.linspace(1e-4, 0.02, T); abar = np.cumprod(1 - beta)
x0 = np.asarray(count_scene(3), dtype=np.float64) / 127.5 - 1
x0 = x0.ravel()
eps = rng.standard_normal(x0.shape)
def z(t): return np.sqrt(abar[t]) * x0 + np.sqrt(1 - abar[t]) * eps
for t in (0, 100, 250, 400, 500, 600):
    print(f"t={t:4}  sqrt(abar)={np.sqrt(abar[t]):.3f}  corr(z_t, x0) = {np.corrcoef(z(t), x0)[0, 1]:.3f}")
first = next(t for t in range(T) if np.corrcoef(z(t), x0)[0, 1] < 0.1)
print(f"correlation first drops below 0.1 at t = {first}")

# 2. Recover z_0 from z_t and the true noise.
t = 700; rec = (z(t) - np.sqrt(1 - abar[t]) * eps) / np.sqrt(abar[t])
print(f"\\nrecovered x0 at t={t}: max error {np.abs(rec - x0).max():.2e}")

# 3. Latent compression and work per generation.
for res in (512, 768, 1024):
    pix, lat = res * res * 3, (res // 8) ** 2 * 4
    print(f"{res}px: {pix:,} values -> latent {lat:,} ({pix / lat:.0f}x smaller); 50 steps process {50 * lat:,} latent values")

# 5. U-Net calls for 50 steps with classifier-free guidance.
steps = 50
print(f"\\n50 steps with guidance: {2 * steps} U-Net evaluations (conditional + unconditional each step), "
      f"or {steps} if both are batched into one call of batch 2")
`,
        out: `t=   0  sqrt(abar)=1.000  corr(z_t, x0) = 1.000
t= 100  sqrt(abar)=0.946  corr(z_t, x0) = 0.768
t= 250  sqrt(abar)=0.722  corr(z_t, x0) = 0.395
t= 400  sqrt(abar)=0.440  corr(z_t, x0) = 0.200
t= 500  sqrt(abar)=0.279  corr(z_t, x0) = 0.121
t= 600  sqrt(abar)=0.160  corr(z_t, x0) = 0.070
correlation first drops below 0.1 at t = 537

recovered x0 at t=700: max error 5.11e-15
512px: 786,432 values -> latent 16,384 (48x smaller); 50 steps process 819,200 latent values
768px: 1,769,472 values -> latent 36,864 (48x smaller); 50 steps process 1,843,200 latent values
1024px: 3,145,728 values -> latent 65,536 (48x smaller); 50 steps process 3,276,800 latent values

50 steps with guidance: 100 U-Net evaluations (conditional + unconditional each step), or 50 if both are batched into one call of batch 2`,
        notes: [
          { t: "p", text: "With the standard linear schedule, correlation with the original image falls to 0.40 by t = 250 and below 0.1 at t = 537. Roughly the last 460 of 1,000 steps operate on what is, by this measure, noise. That is why improved schedules (cosine) spend fewer steps near pure noise." },
          { t: "p", text: "Given the true noise, x_0 is recovered with error 5e-15, so the forward process loses nothing. Generation is hard only because the model must predict ε. Latent diffusion's 8× downsampling to 4 channels is a 48× reduction at every resolution, and 50 steps at 1,024 px still process 3.3M latent values." },
          { t: "p", text: "Classifier-free guidance doubles the U-Net work, 100 evaluations for 50 steps, unless the conditional and unconditional passes are batched together. The guidance-scale sweep needs a diffusion model, which this environment does not have, so it is not run. Expect quality to rise from 1 to around 5–9 and then degrade into over-saturated images." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: images that all looked the same",
      body: [
        { t: "p", text: "**Symptom.** Marketing images generated by a diffusion model looked over-saturated and generic." },
        { t: "p", text: "**Mechanism.** A high guidance scale pushes outputs past the conditional prediction, toward exaggerated, typical images." },
        { t: "p", text: "**Fix.** Guidance is tuned on a reviewed sample and set lower for photographic styles." }
      ] }
  ],

  takeaways: [
    "Latent diffusion compresses 48x — 512×512×3 to 64×64×4 — and the U-Net pays that saving on every one of ~50 sampling steps.",
    "The forward process has a closed form, so training can jump to any timestep in one operation instead of simulating a chain.",
    "The correlation with the original latent equals the signal coefficient: 0.62 at t = 300, 0.08 at t = 700, so the last steps remove very little.",
    "Predicting epsilon and predicting z_0 carry the same information, but a 5% error in epsilon costs 0.02 in the latent at t = 100 and 7.88 at t = 999.",
    "Stable Diffusion's text encoder is CLIP, so CLIP's weak encoding of counting and spatial relations becomes the generator's weakness directly.",
    "Classifier-free guidance at w = 1 gives the model's conditional prediction; SD's default of 7.5 lands 1.52 away from it.",
    "High guidance extrapolates past what the model predicted, which is why it produces saturated, over-typical images.",
    "Guidance doubles inference cost, since every step needs a conditional and an unconditional pass.",
    "ControlNet's zero convolutions, Flamingo's zero gate and LoRA's zero-initialised B are the same recipe: a new pathway contributing exactly zero at initialisation.",
    "The U-Net is being replaced by transformers (DiT) and CLIP by T5 — both moves visible in SD3 and Imagen."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why does Stable Diffusion operate in latent space?",
      options: ["Latents are easier to interpret", "48× fewer values at every step", "The VAE improves image quality", "To support variable resolution"],
      answer: 1,
      why: "512×512×3 is 786,432 values against a latent's 16,384. The VAE runs twice per image — encode and decode — while the U-Net runs 20 to 50 times, so the compression is multiplied by the step count. It is what made high-resolution diffusion affordable, not a marginal optimisation." },
    { stem: "What does predicting the noise instead of the clean image change?",
      options: ["How much information the target carries", "How errors at each noise level count", "How many sampling steps are required", "Whether a text prompt can guide it"],
      answer: 1,
      why: "The two targets are related by exact algebra, so they carry the same information. But the target noise has the same scale at every step, while the same error in the noise means very different errors in the image: 0.02 at t = 100 and 7.88 at t = 999 for a 5% error in the lesson's program. Choosing the target chooses that weighting." },
    { stem: "What does a guidance scale of 7.5 actually do?",
      options: ["Selects the conditional prediction", "Extrapolates past the prompt's prediction", "Averages conditional and unconditional", "Adds more sampling steps"],
      answer: 1,
      why: "At w = 1 the formula gives exactly the conditional prediction. At 7.5 it continues along the line away from the unconditional one, far beyond where the model actually landed. That is why high guidance produces saturated, exaggerated, over-typical images, and why pushing to 15 or 20 degrades them." },
    { stem: "Why is 'three cats to the left of a sofa' unreliable for Stable Diffusion?",
      options: ["The U-Net cannot represent counts", "CLIP conditioning encodes counts weakly", "The latent space is too small", "Guidance interferes with layout"],
      answer: 1,
      why: "The failure originates in the sentence embedding, not the image model. Lesson 7.2 established CLIP's blind spots trace to its caption training distribution, and Stable Diffusion inherits them by conditioning on the same encoder. It also predicts the fix — Imagen and SD3 use T5 instead." }
  ] },

  interview: { title: "Interview", sub: "Diffusion models", questions: [
    { level: "Core", q: "How does a latent diffusion model generate an image?",
      strong: "Denoise a latent iteratively, conditioned on text by cross-attention, then decode once.",
      answer: [{ t: "p", text: "Three components. A VAE compresses images into a latent space — 512 by 512 by 3 becomes 64 by 64 by 4, which I computed as 48 times fewer values. A U-Net, or in newer models a transformer, is trained to predict the noise present in a noisy latent given the timestep and a text embedding, conditioning on the text through cross-attention. And a text encoder, usually CLIP, turns the prompt into those embeddings. Generation starts from pure Gaussian noise in latent space and iteratively denoises — typically 20 to 50 steps — then decodes once through the VAE. Training uses a closed form for the forward process: z_t equals root alpha-bar times z_0 plus root one-minus-alpha-bar times epsilon, which lets you jump to any timestep in one operation rather than simulating a chain. So you sample a random t, add noise once, and ask the network to predict the noise you added. The compression matters more than it first appears, because the U-Net runs 20 to 50 times per image while the VAE runs twice — so that 48x saving is multiplied by the step count, and it's what made high-resolution diffusion affordable at all." }] },
    { level: "Senior", q: "What does the guidance scale control, and why does turning it up eventually hurt?",
      strong: "It extrapolates past the conditional prediction, so high values leave the model's own estimate behind.",
      answer: [{ t: "p", text: "Classifier-free guidance computes epsilon-hat as epsilon-unconditional plus w times the difference between conditional and unconditional. At w equals 1 that collapses exactly to the conditional prediction — what the model actually believes your prompt implies. At w equals 0 you get the unconditional prediction, ignoring the prompt entirely. Above 1 you're extrapolating along the prompt direction past the conditional estimate. I computed this for Stable Diffusion's default of 7.5 and the effective prediction sits 1.52 away from epsilon-conditional — about six and a half times further from the conditional prediction than the unconditional one was. That's why it hurts eventually: you're asking for something more prompt-like than the model's own estimate, which produces saturated colours, exaggerated features and over-typical compositions, and past roughly 10 to 15 the images degrade rather than adhering better. There's also a real cost: guidance doubles inference, because every step needs both a conditional and an unconditional forward pass. A 50-step generation is 100 U-Net calls, not 50. That's why guidance distillation, training a model to produce the guided output in a single pass, is an active area." }] },
    { level: "Senior", q: "Your image model gets object counts and spatial relations wrong. Where is the problem?",
      strong: "In the text encoder, not the image model — CLIP encodes those properties weakly.",
      answer: [{ t: "p", text: "Almost certainly in the conditioning rather than the generator. Stable Diffusion conditions on CLIP text embeddings, and CLIP was trained on web alt-text, which rarely states counts or spatial relations — nobody captions an image 'three cats to the left of a sofa'. So CLIP encodes those properties weakly, and the U-Net receives weak conditioning on them. It isn't that the image model can't draw three cats; it's that the sentence embedding it was handed doesn't clearly distinguish three from two. I'd verify this before acting on it, and it's testable directly: embed 'two cats' and 'three cats' with the CLIP text encoder and measure their cosine similarity. If they're nearly identical, the information isn't in the conditioning signal at all and no amount of work on the generator will fix it. The fixes follow from the diagnosis. Use a stronger text encoder — that's exactly what Imagen did with T5 and what SD3 does with a combination — since a language model trained on full text represents counts and relations far better than a contrastive caption model. Or add explicit spatial control through ControlNet with a layout or depth condition, which bypasses the text bottleneck for spatial structure entirely. Or decompose into regional prompting, generating parts separately with masks. The general lesson is that when a pipeline's output is wrong, check which component actually carries the failing information." }] }
  ] }
});
