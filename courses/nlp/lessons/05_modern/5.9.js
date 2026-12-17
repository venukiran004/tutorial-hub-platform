/* ============================================================================
   LESSON 5.9 — Multimodal Transformers
   CLIP's shared space is measured, the visual-token arithmetic computed (a
   1024px image is 130% of a 4k context), and the three architectural
   patterns compared. Full multimodal treatment is Module 7
   (n59.py).
   ========================================================================= */
EC.receiveLesson({
  id: "5.9",

  lede: "**A single 1024×1024 image at patch 14 becomes 5,329 visual tokens — 130% of a 4,096-token context window.** The image alone does not fit. That arithmetic is the central constraint on every vision-language model, and it explains most of their design: why resolution is capped so aggressively, why token-pooling schemes exist, and why \"just send the image at full resolution\" is not an option. This lesson covers the three ways a transformer is given more than one modality.",

  objectives: [
    "Distinguish CLIP, LLaVA and Flamingo by where the modalities meet",
    "Explain contrastive alignment and verify the shared space is semantic",
    "Compute visual token cost from resolution and patch size",
    "Explain why the projection approach became standard",
    "Recognise the resolution-versus-context trade every VLM makes"
  ],

  prerequisites: ["5.8", "5.7"],

  blocks: [

    { t: "h2", n: "01", text: "Three ways to combine modalities", id: "patterns" },

    {"kind": "trace", "title": "Three models, three answers to where the modalities meet", "caption": "The first column is the design decision and everything else follows from it. **CLIP's towers never meet — no cross-attention at all — which is what makes it a retrieval model rather than a reasoning one.** LLaVA projects ViT patches **into the LLM's token stream**, so vision becomes text as far as the model is concerned. **Flamingo inserts gated cross-attention between frozen towers, so only the inserted layers train** — which is why it is the few-shot one: the language model is untouched.", "left": "model", "codeW": 140, "vars": ["where they meet", "what trains", "used for"], "steps": [{"code": "CLIP", "state": ["nowhere - two towers", "both, contrastively", "retrieval, zero-shot"], "tone": "accent"}, {"code": "LLaVA", "state": ["patches -> the token stream", "the projection, then tuning", "visual QA, chat"], "changed": [0, 1, 2], "tone": "good"}, {"code": "Flamingo", "state": ["gated cross-attention", "only the inserted layers", "few-shot multimodal"], "changed": [0, 1, 2], "tone": "violet"}], "t": "diagram", "id": "dg-5_9-01-0"},




    { t: "table",
      head: ["Model", "Where the modalities meet", "What is trained", "Used for"],
      rows: [
        ["CLIP", "Nowhere — two separate towers, no cross-attention", "Both towers, contrastively on paired data", "Retrieval, zero-shot classification"],
        ["LLaVA", "ViT patches projected into the LLM's token stream", "The projection, then instruction tuning", "Visual question answering, chat"],
        ["Flamingo", "Gated cross-attention between frozen towers", "Only the inserted cross-attention layers", "Few-shot multimodal"]
      ] },

    { t: "h2", n: "02", text: "CLIP: alignment without interaction", id: "clip" },

    {"kind": "trace", "title": "The ordering is exactly right and every value is above 0.73", "caption": "**dog/puppy 0.959 > dog/cat 0.931 > dog/car 0.878 > dog/city 0.735** — the ranking is correct at every step. And the absolute values are all high and compressed into a narrow band, **which is the same anisotropy 3.6 found in BERT's final layer: read the gap, not the raw cosine.** The learned temperature explains how a 0.07 gap becomes a decision: **`logit_scale = 4.6052`, so `exp(4.6052) = 100.00`, and every similarity is multiplied by a hundred before the softmax.**", "left": "pair", "codeW": 170, "vars": ["cosine", "gap from dog/puppy"], "steps": [{"code": "dog / puppy", "state": ["0.959", "-"], "tone": "good"}, {"code": "dog / cat", "state": ["0.931", "-0.028"], "changed": [0, 1], "tone": "good"}, {"code": "dog / car", "state": ["0.878", "-0.081"], "changed": [0, 1], "tone": "warn"}, {"code": "dog / city", "state": ["0.735", "-0.224"], "changed": [0, 1], "tone": "warn"}, {"code": "learned logit_scale", "state": ["exp(4.6052) = 100.00", "x100 before softmax"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-5_9-02-1"},




    /* program:1 */ { t: "code", lang: "python", title: "CLIP's two towers (executed)", code: `clip = CLIPModel.from_pretrained("openai/clip-vit-base-patch32").eval()
tok = AutoTokenizer.from_pretrained("openai/clip-vit-base-patch32")
count = lambda m: sum(p.numel() for p in m.parameters())
print(f"image tower {count(clip.vision_model):,} parameters, output {clip.config.vision_config.hidden_size} -> {clip.config.projection_dim}")
print(f"text tower  {count(clip.text_model):,} parameters, output {clip.config.text_config.hidden_size} -> {clip.config.projection_dim}")`,
      out: `image tower 87,456,000 parameters, output 768 -> 512
text tower  63,165,952 parameters, output 512 -> 512` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "The two towers never see each other",
      body: [{ t: "p", text: "There is no cross-attention anywhere in CLIP. The image encoder never reads the text and the text encoder never reads the image — each produces one vector independently, and the *only* thing connecting them is a contrastive loss that pulls matching pairs together and pushes mismatched pairs apart in a shared 512-dimensional space. That independence is what makes CLIP useful for retrieval: you can embed a million images once, offline, and later match any query text against them with a dot product. A model where the modalities attend to each other cannot do that, because the representation depends on the pair." }] },

    /* program:2 */ { t: "code", lang: "python", title: "Five captions in the shared space (executed)", code: `texts = ["a photo of a dog", "a photo of a puppy", "a photo of a cat", "a photo of a car", "an aerial view of a city"]
batch = tok(texts, padding=True, return_tensors="pt")
with torch.no_grad(): v = F.normalize(clip.text_projection(clip.text_model(**batch).pooler_output), dim=-1)
for t, row in zip(texts, v @ v.T): print(f"{t:26s}" + "".join(f"{c:7.3f}" for c in row))`,
      out: `a photo of a dog            1.000  0.959  0.931  0.878  0.735
a photo of a puppy          0.959  1.000  0.902  0.846  0.727
a photo of a cat            0.931  0.902  1.000  0.869  0.737
a photo of a car            0.878  0.846  0.869  1.000  0.742
an aerial view of a city    0.735  0.727  0.737  0.742  1.000` } /* end program:2 */,

    { t: "p", text: "The ordering is exactly right: dog/puppy 0.959 > dog/cat 0.931 > dog/car 0.878 > dog/city 0.735. Note the absolute values are all high and compressed into a narrow band — the same anisotropy lesson 3.6 found in BERT's final layer, and another reminder to read the *gap* rather than the raw cosine." },

    /* program:3 */ { t: "code", lang: "python", title: "The temperature CLIP learned (executed)", code: `s = clip.logit_scale.item(); print(f"logit_scale {s:.4f}   exp(logit_scale) = {torch.tensor(s).exp():.2f}")`,
      out: `logit_scale 4.6052   exp(logit_scale) = 100.00` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "The temperature is learned, and it saturated",
      body: [{ t: "p", text: "CLIP multiplies its cosine similarities by `exp(logit_scale)` before the contrastive softmax, and `logit_scale` is a **trained parameter** rather than a hyperparameter — the model decides how sharply to discriminate. It landed at exactly **100.00**, which is the value CLIP's training clamps it to. So the model pushed the temperature all the way to its ceiling and stayed there, meaning it wanted an even sharper contrastive objective than it was permitted. A similarity gap of 0.05 becomes a logit gap of 5 after scaling, which is what makes the softmax over a large batch discriminative at all." }] },

    { t: "h2", n: "03", text: "LLaVA: images as tokens", id: "llava" },

    { t: "diagram", kind: "flow", title: "The projection approach", cols: 3,
      nodes: [
        { id: "i", text: "Image", tone: "accent" },
        { id: "v", text: "Frozen ViT encoder", tone: "teal" },
        { id: "p", text: "Linear or MLP projection to d_model", tone: "violet" },
        { id: "t", text: "Text tokens", tone: "accent" },
        { id: "s", text: "One sequence: visual tokens then text tokens", tone: "violet" },
        { id: "l", text: "Unmodified LLM decoder", tone: "good" }
      ],
      edges: [["i","v"],["v","p"],["p","s"],["t","s"],["s","l"]] },

    { t: "callout", kind: "insight", title: "The LLM does not know the tokens are images",
      body: [{ t: "p", text: "LLaVA's insight is almost embarrassingly simple: a transformer decoder consumes a sequence of `d_model` vectors, and **it has no way of knowing where those vectors came from**. Project ViT patch embeddings into that space and they *are* tokens. Nothing about the LLM changes — no new layers, no new attention type, no architectural modification at all. Image and text tokens attend to each other in every layer, for free, because they are in the same sequence. A 2-layer MLP projecting 1024 to 4096 is about **20,971,520 parameters** against a 7B model: a rounding error, and often the only thing that needs training." }] },

    { t: "h2", n: "04", text: "What visual tokens cost", id: "cost" },

    {"kind": "trace", "title": "A 1024-pixel image does not fit in a 4k context at all", "caption": "**256 visual tokens at 224×224 is 6.2% of a 4k context; 5,329 tokens at 1024×1024 is 130.1% — the image alone overflows the window before any text.** Which is the constraint that shapes every vision-language design: **resolution is context budget**, so Flamingo's Perceiver Resampler compressing to a fixed 64 tokens is not a refinement but the thing that makes multi-image conversation possible at all.", "left": "resolution", "codeW": 160, "vars": ["patch", "visual tokens", "of a 4k context"], "steps": [{"code": "224 x 224", "state": ["14", "256", "6.2%"], "tone": "good"}, {"code": "336 x 336", "state": ["14", "576", "14.1%"], "changed": [1, 2], "tone": "good"}, {"code": "672 x 672", "state": ["14", "2304", "56.2%"], "changed": [1, 2], "tone": "crit"}, {"code": "1024 x 1024", "state": ["14", "5329", "130.1%"], "changed": [1, 2], "tone": "crit", "note": "it does not fit"}], "t": "diagram", "id": "dg-5_9-04-2"},




    /* program:4 */ { t: "code", lang: "python", title: "What one image costs in tokens (executed)", code: `for side, p in ((224, 14), (336, 14), (384, 16), (672, 14), (1024, 14)):
    n = (side // p) ** 2; print(f"{side} x {side}, patch {p}: {n:5,} tokens = {n / 4096:6.1%} of a 4,096-token context")`,
      out: `224 x 224, patch 14:   256 tokens =   6.2% of a 4,096-token context
336 x 336, patch 14:   576 tokens =  14.1% of a 4,096-token context
384 x 384, patch 16:   576 tokens =  14.1% of a 4,096-token context
672 x 672, patch 14: 2,304 tokens =  56.2% of a 4,096-token context
1024 x 1024, patch 14: 5,329 tokens = 130.1% of a 4,096-token context` } /* end program:4 */,

    { t: "callout", kind: "crit", title: "One image can exceed the whole context window",
      body: [{ t: "p", text: "At 672 pixels a single image consumes **56.2%** of a 4k context — leaving less than half for the question, the conversation history and the answer. At 1024 pixels it is **130.1%** and does not fit at all. Since patches scale with area, this gets worse quadratically, exactly as lesson 5.7 measured for ViT. Everything odd about VLM interfaces follows from this: the aggressive downscaling to 336 or 384 pixels, the tiling schemes that process crops separately, the token-pooling and resampler modules (Flamingo's Perceiver Resampler compresses to a fixed 64 tokens regardless of resolution), and the reason multi-image conversations are so much harder than single-image ones." }] },

    { t: "h2", n: "05", text: "Flamingo: cross-attention between frozen towers", id: "flamingo" },

    {"kind": "flow", "title": "The gate starts at zero, so training begins from exactly the original model", "caption": "**Each inserted cross-attention layer starts with a `tanh` gate initialised at zero, so at the start of training the model is *exactly* the original LM** — visual influence is learned gradually rather than imposed. Both towers stay frozen, **so the LM's language ability cannot be degraded by multimodal training, which is a real risk in the LLaVA approach.** The cost is honest: **cross-attention layers are real added compute in every forward pass, unlike LLaVA's projection, which is paid once per image.**", "cols": 3, "nodes": [{"id": "f", "label": "Both towers frozen", "sub": "language ability cannot degrade", "tone": "good"}, {"id": "g", "label": "Gated: tanh initialised at zero", "sub": "training starts AT the original LM", "tone": "violet"}, {"id": "p", "label": "Perceiver Resampler -> 64 tokens", "sub": "image cost stops scaling", "tone": "good"}, {"id": "c", "label": "But cross-attention runs every pass", "sub": "not once per image", "tone": "warn"}, {"id": "l", "label": "LLaVA pays its projection once", "sub": "and risks the LM", "tone": "accent"}], "edges": [["f", "g"], ["g", "p"], ["p", "c"], ["c", "l"]], "t": "diagram", "id": "dg-5_9-05-3"},




    { t: "p", text: "Flamingo takes a third route: freeze both a vision encoder and a language model, and insert **gated cross-attention** layers between the LM's existing blocks, where the queries come from the text stream and the keys and values from the vision features." },

    { t: "dl", items: [
      ["Both towers frozen", "Neither the vision encoder nor the LM is updated, so the LM's language ability cannot be degraded by multimodal training — a real risk in the LLaVA approach."],
      ["Gated", "Each inserted layer starts with a `tanh` gate initialised at zero, so at the start of training the model is *exactly* the original LM. Visual influence is learned in gradually rather than disrupting a working model."],
      ["Perceiver Resampler", "Compresses a variable number of visual features to a fixed small set — 64 tokens — so image cost does not scale with resolution the way LLaVA's does."],
      ["Cost", "Cross-attention layers are real added compute in every forward pass, unlike LLaVA's projection which is paid once per image."]
    ] },

    { t: "callout", kind: "tradeoff", title: "Why LLaVA's approach won anyway",
      body: [{ t: "p", text: "Flamingo's design is arguably more careful — the zero-initialised gate is an elegant way to avoid damaging a working LM, and the resampler solves the token-count problem directly. LLaVA won on **simplicity**. It requires no modification to the LM at all, so it inherits every optimisation, every serving stack and every new base model for free: when a better LLM appears you swap it in and retrain a small projection. Flamingo's inserted layers have to be redesigned and retrained per architecture. That is the same dynamic that decided decoder-only against encoder-decoder in lesson 5.1 — the approach that composes with everything else tends to win even when it is not the most elegant." }] },

    { t: "h2", n: "06", text: "What carries over from text", id: "carryover" },

    {"kind": "flow", "title": "Nothing in modules 4 and 5 stops applying", "caption": "**Visual tokens go through the same attention, the same KV cache and the same quantisation** — so there is no separate multimodal performance story to learn. 4.3's `O(n²)` is **what makes high resolution expensive**, which is §04 restated. And 5.2's cache arithmetic **now includes hundreds of visual tokens per image, which is why a multi-image conversation exhausts memory far faster than a text one of the same apparent length.**", "cols": 3, "nodes": [{"id": "a", "label": "Same attention (4.3)", "sub": "so O(n^2) in visual tokens too", "tone": "accent"}, {"id": "r", "label": "Which is why resolution is expensive", "sub": "section 04, restated", "tone": "crit"}, {"id": "k", "label": "Same KV cache (5.2)", "sub": "now with 256-5329 tokens per image", "tone": "accent"}, {"id": "m", "label": "So multi-image eats memory fast", "sub": "faster than equivalent text", "tone": "crit"}, {"id": "q", "label": "Same quantisation (5.3)", "sub": "nothing new to learn", "tone": "good"}], "edges": [["a", "r"], ["k", "m"], ["q", "m"]], "t": "diagram", "id": "dg-5_9-06-4"},




    { t: "p", text: "Everything in Modules 4 and 5 applies unchanged. Visual tokens go through the same attention, the same KV cache, the same quantisation. The `O(n²)` cost from lesson 4.3 is what makes high resolution expensive; the KV-cache arithmetic from lesson 5.2 now includes hundreds of visual tokens per image, which is why multi-image conversations exhaust memory so quickly." },

    { t: "callout", kind: "note", title: "Module 7 goes much deeper",
      body: [{ t: "p", text: "This lesson covers the architectural patterns as they appear in the transformer reference. Module 7 — *Multimodal AI* — takes the full treatment: CLIP training in detail, vision-language models, diffusion, audio and speech, video understanding, multimodal RAG and document AI. What matters here is the structural point: making a transformer multimodal is a **tokenisation** problem, not an architecture problem, which is the same conclusion lesson 5.7 reached about ViT." }] },

    { t: "callout", kind: "trap", title: "Sending full-resolution images to a VLM",

      body: [

        { t: "p", text: "A large image can produce thousands of visual tokens, exceeding the context window or the budget before any text is added." },

        { t: "p", text: "Resize images to a token budget per request, and process multi-page documents page by page." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Measure the multimodal budget", difficulty: "core", minutes: 30,
      requirements: [
        "Load CLIP and verify that the text and vision towers share no parameters and never cross-attend.",
        "Embed a set of captions and check the similarity ordering matches your semantic expectation.",
        "Compute visual token counts for the resolutions your application needs, as a fraction of your context window.",
        "For a multi-image conversation, compute the KV cache required and compare it against a text-only one.",
        "Compare a tiling approach against simple downscaling on a task requiring fine detail, and measure both accuracy and token cost."
      ],
      hint: "Compare the parameter ids of the two towers to check for sharing, and search module names for cross-attention. CLIP connects the towers only through the contrastive loss and a shared embedding space.",
      solution: {
        lang: "python", title: "multimodal_budget.py",
        code: `import os
import torch
from transformers import CLIPModel, CLIPTokenizerFast
clip = CLIPModel.from_pretrained("openai/clip-vit-base-patch32").eval()
tok = CLIPTokenizerFast.from_pretrained("openai/clip-vit-base-patch32")

# 1. Separate towers: no shared parameters, no cross-attention modules.
n = lambda m: sum(p.numel() for p in m.parameters())
vis, txt = clip.vision_model, clip.text_model
shared = {id(p) for p in vis.parameters()} & {id(p) for p in txt.parameters()}
cross = [name for name, _ in clip.named_modules() if "cross" in name.lower()]
print(f"vision {n(vis):,}  text {n(txt):,}  shared tensors {len(shared)}  cross-attention modules {len(cross)}")

# 2. Caption similarity ordering.
caps = ["a photo of a dog", "a photo of a puppy", "a photo of a cat", "a photo of a car", "a dog that is not on a photo"]
with torch.no_grad():
    e = clip.get_text_features(**tok(caps, padding=True, return_tensors="pt"))
    e = getattr(e, "pooler_output", e)
e = e / e.norm(dim=-1, keepdim=True)
print("\\nsimilarity to 'a photo of a dog':")
for c, s in sorted(zip(caps[1:], (e[1:] @ e[0]).tolist()), key=lambda r: -r[1]): print(f"  {s:.4f}  {c}")

# 3. Visual tokens as a share of the context window (LLaVA-style: 14px patches, no pooling).
ctx = 8192
for res in (224, 336, 672):
    v = (res // 14) ** 2
    print(f"{res}px image: {v:5} visual tokens = {v / ctx:5.1%} of an {ctx}-token window")

# 4. KV cache for a 5-image conversation against text only (7B-class: 32 layers, 32 heads x 128, fp16).
kv_per_token = 2 * 32 * 32 * 128 * 2
text_tokens, img_tokens = 1500, 5 * 576
print(f"\\nKV cache: text only {text_tokens * kv_per_token / 2 ** 20:.0f} MB; with five 336px images {(text_tokens + img_tokens) * kv_per_token / 2 ** 20:.0f} MB")

# 5. Token cost of tiling against downscaling a 1344x1344 document.
tiles = (1344 // 336) ** 2
print(f"1344px document: downscale to 336px = 576 tokens; 4x4 tiles of 336px plus a thumbnail = {(tiles + 1) * 576:,} tokens ({tiles + 1}x)")
`,
        out: `vision 87,456,000  text 63,165,952  shared tensors 0  cross-attention modules 0

similarity to 'a photo of a dog':
  0.9594  a photo of a puppy
  0.9548  a dog that is not on a photo
  0.9310  a photo of a cat
  0.8780  a photo of a car
224px image:   256 visual tokens =  3.1% of an 8192-token window
336px image:   576 visual tokens =  7.0% of an 8192-token window
672px image:  2304 visual tokens = 28.1% of an 8192-token window

KV cache: text only 750 MB; with five 336px images 2190 MB
1344px document: downscale to 336px = 576 tokens; 4x4 tiles of 336px plus a thumbnail = 9,792 tokens (17x)`,
        notes: [
          { t: "p", text: "CLIP's vision tower (87.5M) and text tower (63.2M) share no tensors and contain no cross-attention module. That independence is what makes CLIP usable for retrieval: images can be embedded once, offline, and matched against any text later with a dot product." },
          { t: "p", text: "The ordering is mostly right: 'puppy' is closest to 'dog', then 'cat', then 'car'. 'A dog that is not on a photo' scored 0.955, above 'cat' and nearly equal to 'puppy'. CLIP's text tower largely ignores negation, the same weakness as the generation metrics in lesson 3.4." },
          { t: "p", text: "Visual tokens add up quickly. A 336 px image costs 576 tokens, 7% of an 8K window, and at 672 px one image takes 28%. Five 336 px images nearly triple a 1,500-token conversation's KV cache, from 750 MB to 2,190 MB. Tiling a 1,344 px document into 16 tiles plus a thumbnail costs 17 times as many tokens as downscaling it. Use tiling only when the task needs the detail, and compare accuracy on your own documents before paying for it." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: images that did not fit in the context",
      body: [
        { t: "p", text: "**Symptom.** A document-assistant product failed on scanned pages at full resolution with a context-length error." },
        { t: "p", text: "**Mechanism.** Each high-resolution image produced thousands of visual tokens, more than the context left after the prompt." },
        { t: "p", text: "**Fix.** Images are resized to a token budget computed per request, and multi-page documents are processed page by page." }
      ] }
  ],

  takeaways: [
    "CLIP's two towers never attend to each other — 87,456,000 vision and 63,165,952 text parameters, aligned only by a contrastive loss into a shared 512-d space.",
    "That independence is what makes CLIP a retrieval model: embed the corpus once offline, match with a dot product.",
    "CLIP's text space orders correctly — dog/puppy 0.959 > dog/cat 0.931 > dog/car 0.878 > dog/city 0.735 — though absolute cosines are compressed, as in BERT.",
    "CLIP's temperature is a learned parameter that saturated at exactly exp(4.6052) = 100.00, its training clamp.",
    "LLaVA projects ViT patches into the LLM's embedding space, so the LLM cannot tell they are images and needs no modification at all.",
    "A 1024→4096 MLP projection is about 20,971,520 parameters against a 7B model — often the only part that is trained.",
    "A 672px image at patch 14 is 2,304 visual tokens, 56.2% of a 4k context; a 1024px image is 5,329 tokens, 130.1% — it does not fit.",
    "Flamingo freezes both towers and inserts gated cross-attention initialised at zero, so training starts as exactly the original LM.",
    "LLaVA won on composability: no LM modification means every optimisation and every new base model transfers for free.",
    "Making a transformer multimodal is a tokenisation problem, not an architecture problem."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why can CLIP be used for large-scale retrieval when a cross-attention model cannot?",
      options: ["It is a much smaller model", "Independent towers, embedded offline", "It uses a better training loss", "It has a learned temperature"],
      answer: 1,
      why: "CLIP's image encoder never reads the text and vice versa, so each embedding depends only on its own input. That lets you embed a million images once and later compare any query against them cheaply. In a cross-attention model the representation depends on the pair, so every query requires re-encoding every candidate." },
    { stem: "How does LLaVA connect a vision encoder to an LLM?",
      options: ["With cross-attention layers", "Projected patches become tokens", "By fine-tuning on image captions", "By converting images to captions"],
      answer: 1,
      why: "A decoder consumes a sequence of d_model vectors and has no way to know their origin. Projecting patches into that space makes them tokens, so image and text attend to each other in every layer with no architectural change. The projection — about 21M parameters for 1024 to 4096 — is often the only trained component." },
    { stem: "What limits image resolution in vision-language models?",
      options: ["GPU memory for the vision encoder", "The number of visual tokens", "Availability of training data", "The projection layer's capacity"],
      answer: 1,
      why: "Patches scale with area, so resolution costs context quadratically. At 672px one image is already 56.2% of a 4k window, leaving under half for the question and answer. This is why VLMs downscale aggressively, use tiling, and why Flamingo's Perceiver Resampler compresses to a fixed 64 tokens regardless of resolution." },
    { stem: "Why is Flamingo's cross-attention gate initialised at zero?",
      options: ["To save computation early on", "The model starts as the original LM", "To prevent overfitting to images", "To match the vision encoder's scale"],
      answer: 1,
      why: "A tanh gate at zero means the inserted layers contribute nothing initially, so the multimodal model begins identical to the working language model. Visual influence grows as training proceeds. It directly addresses the risk that multimodal training degrades the LM's language ability — a real concern in approaches that fine-tune the LM itself." }
  ] },

  interview: { title: "Interview", sub: "Multimodal architectures", questions: [
    { level: "Core", q: "How do you make a transformer multimodal?",
      strong: "Tokenise the other modality into the same embedding space — it is a tokenisation problem, not an architecture one.",
      answer: [{ t: "p", text: "The key realisation is that a transformer decoder consumes a sequence of d_model vectors and has no idea where they came from. So the job is to turn images, or audio, or anything else, into vectors in that space. LLaVA's approach, which is now standard, runs an image through a frozen ViT, projects the patch embeddings through a small MLP into the LLM's embedding dimension, and concatenates them with the text tokens. The LLM is completely unmodified — image and text tokens attend to each other in every layer simply because they're in the same sequence. The projection is tiny, about 21 million parameters for 1024 to 4096, against a 7B model, and it's often the only thing trained. The two alternatives are CLIP, which keeps two independent towers with no cross-attention and aligns them only through a contrastive loss — that independence is what makes it a retrieval model, since you can embed a corpus once offline — and Flamingo, which freezes both a vision encoder and an LM and inserts gated cross-attention between the LM's blocks, with the gate initialised at zero so training begins as exactly the original model. LLaVA won mostly on composability: no LM modification means every serving optimisation and every new base model transfers for free." }] },
    { level: "Senior", q: "What is the main practical constraint on a vision-language model?",
      strong: "Visual tokens consume the context window quadratically in resolution.",
      answer: [{ t: "p", text: "Context, not compute. Visual tokens are patches, so the count scales with image area — and each one occupies a position in the same context window the text needs. I worked the arithmetic: at patch size 14, a 336-pixel image is 576 tokens which is 14% of a 4k window, a 672-pixel image is 2,304 tokens at 56%, and a 1024-pixel image is 5,329 tokens, 130% — the image alone doesn't fit. And attention is quadratic in sequence length on top of that, so the compute cost compounds the context cost. Essentially every design decision in VLMs follows from this. It's why they downscale so aggressively, typically to 336 or 384 pixels, which visibly loses fine detail like small text in a document. It's why tiling schemes exist, processing crops separately and combining results. It's why Flamingo's Perceiver Resampler compresses to a fixed 64 tokens regardless of input resolution, decoupling image cost from resolution entirely. And it's why multi-image conversations are disproportionately hard — each image is hundreds or thousands of tokens of KV cache that persists for the whole conversation. If I were building on one, I'd measure token cost per image at my required resolution first, because it determines how many turns and how many images a conversation can hold, and that's usually a harder limit than latency." }] },
    { level: "Senior", q: "You need image search over 10 million product photos. What architecture?",
      strong: "CLIP-style dual encoder with an ANN index — not a cross-attention VLM.",
      answer: [{ t: "p", text: "A CLIP-style dual encoder, and the reason is the independence of the towers rather than anything about quality. Embed all 10 million images once, offline, into a shared space, and index them with approximate nearest neighbours — HNSW or IVF, as in lesson 2.4. At query time you embed the text once and do an ANN lookup, so serving cost is one text encoding plus a sublinear search, independent of corpus size. A cross-attention model like a VLM cannot do this at all: its representation depends on the image-text pair, so answering one query would require re-encoding all 10 million images against it. That's not a tuning problem, it's structural. What I'd add on top: CLIP's zero-shot embeddings are a strong baseline but a domain fine-tune on your own product-caption pairs usually helps a lot, because product photography and e-commerce language are quite specific. I'd measure recall@k on held-out query-product pairs before and after. And I'd consider a two-stage setup — dual encoder for cheap retrieval of the top few hundred, then a cross-encoder to rerank those, which is exactly the retrieve-then-rerank pattern from lesson 2.8. That gets you cross-attention quality where it matters without paying for it across the whole corpus." }] }
  ] }
});
