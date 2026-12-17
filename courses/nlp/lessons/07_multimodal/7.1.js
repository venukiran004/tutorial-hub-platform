/* ============================================================================
   LESSON 7.1 — Multimodal Fundamentals
   The four fusion strategies, placed against the models built in Module 5,
   with CLIP run as the late-fusion case (n71.py).
   ========================================================================= */
EC.receiveLesson({
  id: "7.1",

  lede: "**Every multimodal architecture is answering one question: where do the modalities meet?** Concatenate the raw inputs and there is one encoder. Encode separately and combine only at the decision, and the modalities never interact at all — which is what makes CLIP a retrieval model. Let one attend to the other and you get rich interaction at a cost per layer. Compress through learned queries and the cost stops depending on input size. This lesson places those four choices and shows what each one gives up.",

  objectives: [
    "Name the modalities and what each is tokenised into",
    "Distinguish early, late, cross-attention and bottleneck fusion",
    "Explain why the fusion point determines what a model can be used for",
    "Place CLIP, LLaVA and Flamingo on that spectrum",
    "State the core difficulty of multimodal learning"
  ],

  prerequisites: ["6.7", "5.9"],

  blocks: [

    { t: "h2", n: "01", text: "What makes it hard", id: "hard" },

    {"kind": "trace", "title": "Six modalities, and the hard part is in none of these columns", "caption": "**The difficulty is not processing each one — module 5 showed a transformer handles images by tokenising patches** — it is **aligning representations so that a vector derived from pixels and a vector derived from words can be meaningfully compared.** Read the third column: every modality has a working tokenisation, **so the input problem is solved and the comparison problem is what §05 is about.**", "left": "modality", "codeW": 140, "vars": ["what it is", "tokenised as"], "steps": [{"code": "text", "state": ["natural language", "subword ids"], "tone": "good"}, {"code": "image", "state": ["pixels", "patches, usually 16x16"], "changed": [0, 1], "tone": "good"}, {"code": "audio", "state": ["waveforms", "spectrogram frames"], "changed": [0, 1], "tone": "good"}, {"code": "video", "state": ["frame sequences", "spatio-temporal patches"], "changed": [0, 1], "tone": "good"}, {"code": "point cloud / tabular", "state": ["3D coords / rows", "points or voxels / columns"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-7_1-01-0"},


    { t: "p", text: "A multimodal model understands or generates across several data types. The difficulty is not processing each one — Module 5 showed a transformer handles images by simply tokenising patches — it is **aligning representations** so that a vector derived from pixels and a vector derived from words can be meaningfully compared." },

    { t: "table",
      head: ["Modality", "What it actually is", "Tokenised as", "Example models"],
      rows: [
        ["Text", "Natural language", "Subword ids", "GPT, BERT, LLaMA"],
        ["Image", "Pixels", "Patches, usually 16×16", "ViT, ResNet, CLIP"],
        ["Audio", "Waveforms", "Spectrogram frames", "Whisper, AudioLM"],
        ["Video", "Frame sequences", "Spatio-temporal patches", "VideoMAE, InternVideo"],
        ["Point cloud", "3D coordinates", "Points or voxels", "PointNet, Point-E"],
        ["Tabular", "Structured rows", "Column embeddings", "TabTransformer"]
      ] },

    { t: "callout", kind: "insight", title: "The architecture barely changes — the tokenisation does",
      body: [{ t: "p", text: "Lesson 5.7 established this for vision and it generalises: a transformer consumes a sequence of `d_model` vectors and does not care where they came from. So adding a modality is a **tokenisation** problem, not an architecture problem. Audio becomes spectrogram frames, video becomes spatio-temporal patches, and the encoder blocks are unchanged. What is genuinely new in multimodal work is not the encoder — it is deciding where the modalities meet, and how to train them to agree." }] },

    { t: "h2", n: "02", text: "Four places to fuse", id: "fusion" },

    { t: "table",
      head: ["Strategy", "How", "Advantage", "Cost"],
      rows: [
        ["Early", "Concatenate raw inputs, one shared encoder", "Simple; interaction from layer 1", "Misses modality-specific structure; one tokenisation for very different data"],
        ["Late", "Separate encoders, combine at the decision", "Modality-specific features preserved; embeddings are independent", "No cross-modal interaction at all"],
        ["Cross-attention", "One modality attends to the other", "Rich interaction; used by most VLMs", "Real compute in every layer"],
        ["Bottleneck", "Compress via learned queries (Q-Former, Perceiver)", "Cost independent of input size", "Information lost in the bottleneck"]
      ] },

    { t: "diagram", kind: "compare", title: "The two that dominate",
      columns: [
        { title: "Late fusion — CLIP", tone: "teal", items: [
          "Two towers, no interaction",
          "Each embedding depends only on its own input",
          "Embed a corpus once, search with a dot product",
          "Cannot reason about a specific pair",
          "Used for retrieval and zero-shot classification"
        ] },
        { title: "Cross-attention — Flamingo, BLIP's decoder", tone: "violet", items: [
          "Modalities attend to each other",
          "Representation depends on the pair",
          "Must re-encode for every query",
          "Can answer questions about an image",
          "Used for VQA, captioning and chat"
        ] }
      ] },

    { t: "callout", kind: "crit", title: "The fusion point determines what the model can be used for",
      body: [{ t: "p", text: "This is the consequence that matters and it is easy to miss. In **late fusion** each embedding depends only on its own input, so you can embed ten million images offline and later match any text query against them with a dot product — which lesson 5.9 identified as exactly why CLIP is a retrieval model. In **cross-attention fusion** the representation depends on the *pair*, so answering one query would require re-encoding every candidate against it. That is not a tuning difference; it is a structural one. Choosing a fusion strategy is choosing which tasks the model can perform at all." }] },

    { t: "h2", n: "03", text: "Where the models sit", id: "placing" },

    {"kind": "trace", "title": "LLaVA has no cross-attention module and gets cross-attention anyway", "caption": "**It projects patches into the LLM's embedding space so they become ordinary tokens — and because self-attention then runs over text and visual tokens together, the *effect* is cross-modal attention in every layer.** So it is early fusion that has the effect of cross-attention without a cross-attention module, which is why the architecture diagram is so much simpler than Flamingo's. The fusion point is the real axis: **CLIP has zero interaction, the bridges interact everywhere, and the bottlenecks interact through a fixed number of slots.**", "left": "model", "codeW": 140, "vars": ["fusion", "how"], "steps": [{"code": "CLIP", "state": ["late", "two towers, zero interaction"], "tone": "accent"}, {"code": "LLaVA", "state": ["cross-attention, implicitly", "visual tokens join self-attention"], "changed": [0, 1], "tone": "violet"}, {"code": "Flamingo", "state": ["cross-attention, explicitly", "gated layers, frozen towers"], "changed": [0, 1], "tone": "good"}, {"code": "Q-Former", "state": ["bottleneck", "32 learned queries"], "changed": [0, 1], "tone": "good"}, {"code": "Perceiver", "state": ["bottleneck", "a fixed latent array, any input"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-7_1-03-1"},


    /* program:1 */ { t: "table", head: ["Model", "Where the modalities meet", "How"],
      rows: [
        ["CLIP", "late fusion", "two separate encoders; only the final vectors are compared"],
        ["LLaVA", "early fusion, inside the language model", "projected image patches become tokens and share its self-attention"],
        ["Flamingo", "cross-attention", "gated cross-attention layers inserted into a frozen language model"],
        ["BLIP-2 (Q-Former)", "bottleneck", "32 learned queries read the image and pass on a short sequence"],
        ["Perceiver", "bottleneck", "a fixed number of latent vectors reads an input of any size"]
      ] } /* end program:1 */,

    { t: "p", text: "LLaVA is worth a second look. It has no explicit cross-attention module — it projects patches into the LLM's embedding space so they become ordinary tokens. But because self-attention then runs over text and visual tokens together, the *effect* is cross-modal attention in every layer. By where the streams meet this is early fusion, since they share every layer of the language model. In effect it does the job of cross-attention with no extra module, which is why lesson 5.9 called it the approach that composes with everything." },

    { t: "h2", n: "04", text: "Bottleneck fusion", id: "bottleneck" },

    {"kind": "flow", "title": "Thirty-two vectors, whatever the resolution", "caption": "5.9 computed the problem this solves: **a 1024-pixel image at patch 14 is 5,329 visual tokens, 130% of a 4k context.** BLIP-2's Q-Former uses **32 learned query vectors that cross-attend to the image features and output 32 tokens, regardless of resolution**; Flamingo's Perceiver Resampler does it with 64. **The image cost becomes a constant rather than a function of resolution, which is what makes multi-image and video input feasible at all.** The trade is explicit: **whatever those 32 vectors miss is gone — and small text in a document is exactly what a fixed-size summary loses.**", "cols": 3, "nodes": [{"id": "p", "label": "5,329 tokens at 1024 pixels", "sub": "130% of a 4k context (5.9)", "tone": "crit"}, {"id": "q", "label": "32 learned queries cross-attend", "sub": "BLIP-2's Q-Former", "tone": "good"}, {"id": "o", "label": "Output: 32 tokens, any resolution", "sub": "Flamingo uses 64", "tone": "violet"}, {"id": "c", "label": "So image cost is a constant", "sub": "which enables video", "tone": "good"}, {"id": "l", "label": "And whatever they miss is gone", "sub": "small text, distant objects", "tone": "crit"}], "edges": [["p", "q"], ["q", "o"], ["o", "c"], ["c", "l"]], "t": "diagram", "id": "dg-7_1-04-2"},


    { t: "callout", kind: "insight", title: "A fixed number of queries decouples cost from resolution",
      body: [{ t: "p", text: "Lesson 5.9 computed the problem this solves: a 1024-pixel image at patch 14 is **5,329 visual tokens**, 130% of a 4k context. BLIP-2's Q-Former uses **32 learned query vectors** that cross-attend to the image features and output 32 tokens — regardless of resolution. Flamingo's Perceiver Resampler does the same with 64. The image cost becomes a constant rather than a function of resolution, which is what makes multi-image and video input feasible at all. The trade is explicit and unavoidable: whatever those 32 vectors fail to capture is gone, and fine detail — small text in a document, a distant object — is exactly what a fixed-size summary tends to lose." }] },

    { t: "h2", n: "05", text: "The alignment problem", id: "alignment" },

    {"kind": "trace", "title": "Three ways to align, and they differ by a factor of three hundred in what you train", "caption": "**Contrastive alignment trains both encoders and needs enormous paired data — 400M pairs for CLIP. Projection alignment freezes a good vision encoder and a good LLM and trains a small bridge: about 21M parameters against a 7B model.** Joint training updates everything on interleaved data and is what the largest native-multimodal models do. **So the question is not which is best but what you have: paired data, two good frozen models, or a training budget.**", "left": "strategy", "codeW": 160, "vars": ["what trains", "what it needs", "example"], "steps": [{"code": "contrastive", "state": ["both encoders", "400M paired examples", "CLIP"], "tone": "accent"}, {"code": "projection", "state": ["~21M of bridge", "two good frozen models", "LLaVA"], "changed": [0, 1, 2], "tone": "violet"}, {"code": "joint", "state": ["everything", "the largest budget", "native multimodal"], "changed": [0, 1, 2], "tone": "warn"}], "t": "diagram", "id": "dg-7_1-05-3"},


    { t: "p", text: "Whichever fusion point you choose, something has to make a picture of a dog and the word *dog* land near each other. There are essentially three ways, and they map onto the fusion strategies." },

    { t: "dl", items: [
      ["Contrastive alignment", "Train both encoders so matching pairs are close and mismatched pairs far apart. This is CLIP, and lesson 7.2 works the loss. Requires enormous paired data — 400M pairs — and very large batches."],
      ["Projection alignment", "Freeze a good vision encoder, freeze a good LLM, and train a small projection between them. This is LLaVA, and the projection is about 21M parameters against a 7B model."],
      ["Joint training", "Train everything together on interleaved multimodal data. Most expensive, and what the largest native-multimodal models do."]
    ] },

    { t: "callout", kind: "tradeoff", title: "Why the projection approach dominates now",
      body: [{ t: "p", text: "Contrastive alignment needs hundreds of millions of paired examples and batch sizes in the tens of thousands, which very few organisations can run. The projection approach needs neither: it inherits a vision encoder someone else trained contrastively and an LLM someone else trained on text, and learns only the small map between them. It is the same dynamic as LoRA in lesson 5.6 — freeze the expensive parts, train the connector — and it is why open vision-language models proliferated so quickly after LLaVA showed it worked." }] },

    { t: "callout", kind: "trap", title: "Choosing a dual-encoder for a reasoning task",

      body: [

        { t: "p", text: "Dual encoders such as CLIP never let the modalities interact, so they can retrieve and classify but cannot answer questions that need reasoning about an image." },

        { t: "p", text: "Use a model with cross-modal interaction for question answering and captioning." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Classify the architectures", difficulty: "core", minutes: 30,
      requirements: [
        "For three multimodal models you have used, identify where the modalities meet and what that permits.",
        "Work out whether a model you want to use could serve large-scale retrieval, from its fusion strategy alone.",
        "Compute the visual token count for your resolution, and decide whether a bottleneck is necessary.",
        "Find a task that late fusion structurally cannot do, and explain why.",
        "Compare the training data requirements of contrastive against projection alignment for your own domain."
      ],
      hint: "Decide retrieval suitability from one question: can each item be embedded once, without the query? If the image and the text must pass through the model together, every query costs one forward pass per candidate.",
      solution: {
        lang: "python", title: "classify_architectures.py",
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
import os
import torch
from transformers import CLIPModel, CLIPProcessor

# 1-2. Where the modalities meet, and whether that permits retrieval at scale.
models = [("CLIP", "late fusion: two encoders, one dot product", "yes: embed the corpus once, index it"),
          ("BLIP captioner", "cross-attention: text decoder reads image features", "no: every (query, image) pair needs a forward pass"),
          ("LLaVA-style VLM", "bridge: image tokens projected into the LLM's input", "no: generative, one pass per image and question")]
for name, fusion, retrieval in models: print(f"{name:16} {fusion:52} index at scale? {retrieval}")

# 3. Visual tokens per image, and whether a bottleneck is needed for a 4K-token budget.
for name, res, patch in (("ViT-B/32 224px", 224, 32), ("ViT-L/14 336px", 336, 14), ("ViT-L/14 672px", 672, 14)):
    n = (res // patch) ** 2
    print(f"{name:15} {n:5} visual tokens; with 8 images in a 4,096-token context: {8 * n / 4096:.0%} of the window"
          + ("  -> bottleneck (e.g. 64 learned queries) needed" if 8 * n > 2048 else ""))

# 4. A task late fusion cannot do: relational composition. The two captions use the same words.
clip = CLIPModel.from_pretrained("openai/clip-vit-base-patch32").eval(); proc = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
img = scene([("square", "red", (0.25, 0.5)), ("circle", "blue", (0.75, 0.5))])
caps = ["a red square to the left of a blue circle", "a red square to the right of a blue circle",
        "a blue square to the left of a red circle"]
with torch.no_grad(): p = clip(**proc(text=caps, images=img, return_tensors="pt", padding=True)).logits_per_image.softmax(-1)[0]
print()
for c, v in zip(caps, p): print(f"  P = {v:.3f}  {c}")
print("CLIP prefers the correct relation" if p[0] > max(p[1], p[2]) else "CLIP does not separate the relation from its mirror image")
`,
        out: `CLIP             late fusion: two encoders, one dot product           index at scale? yes: embed the corpus once, index it
BLIP captioner   cross-attention: text decoder reads image features   index at scale? no: every (query, image) pair needs a forward pass
LLaVA-style VLM  bridge: image tokens projected into the LLM's input  index at scale? no: generative, one pass per image and question
ViT-B/32 224px     49 visual tokens; with 8 images in a 4,096-token context: 10% of the window
ViT-L/14 336px    576 visual tokens; with 8 images in a 4,096-token context: 112% of the window  -> bottleneck (e.g. 64 learned queries) needed
ViT-L/14 672px   2304 visual tokens; with 8 images in a 4,096-token context: 450% of the window  -> bottleneck (e.g. 64 learned queries) needed

  P = 0.437  a red square to the left of a blue circle
  P = 0.327  a red square to the right of a blue circle
  P = 0.236  a blue square to the left of a red circle
CLIP prefers the correct relation`,
        notes: [
          { t: "p", text: "Only the late-fusion model can serve large-scale retrieval, because its two encoders never meet until a dot product. BLIP's text decoder cross-attends to the image, and a LLaVA-style model puts image tokens inside the LLM's input. Both need a forward pass per (query, image) pair, which is fine for reranking a shortlist and impossible for searching millions of images." },
          { t: "p", text: "Visual token counts decide whether a bottleneck is needed. At 224 px with 32-pixel patches an image costs 49 tokens. At 336 px with 14-pixel patches it costs 576, so eight images overflow a 4,096-token window. That is the regime where learned-query bottlenecks (a Q-Former with 32–64 queries) or token pooling become necessary." },
          { t: "p", text: "The relational probe went better than the lesson predicts. CLIP put 0.44 on the correct 'left of' caption against 0.33 for its mirror image, so it is not blind to the relation on this clean image. The preference is weak, though, and lesson 7.8's probe suite shows it flipping with a small change of wording. Late fusion compresses the whole image into one vector before seeing the question, so fine relations are fragile rather than absent. Steps 1 and 5 ask about your own models and data; the table shows the reasoning to apply." },
          { t: "p", text: "The images are drawn with PIL so their content is known exactly: counts, colours and positions are ground truth, which makes failures unambiguous. Synthetic flat shapes are easier than photographs in some ways and harder in others, so repeat the probes on your own images." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: using CLIP to answer questions about images",
      body: [
        { t: "p", text: "**Symptom.** A team built a visual question-answering feature on CLIP and found it could not answer anything but category questions." },
        { t: "p", text: "**Mechanism.** CLIP encodes images and text separately and compares them; the modalities never interact, so it cannot reason about an image given a question." },
        { t: "p", text: "**Fix.** Question answering uses a vision-language model with cross-modal interaction, and CLIP is kept for retrieval and zero-shot classification." }
      ] }
  ],

  takeaways: [
    "The hard part of multimodal is aligning representations, not processing each modality — tokenisation is the only architectural change.",
    "Four fusion points: early (shared encoder), late (separate encoders), cross-attention, and bottleneck (learned queries).",
    "The fusion point determines what the model can do: late fusion enables offline corpus embedding and dot-product retrieval; cross-attention makes representations pair-dependent and forbids it.",
    "CLIP is late fusion with zero interaction between towers; LLaVA is early fusion with the effect of cross-attention and no cross-attention module, by putting visual tokens in the LLM's own self-attention stream.",
    "Bottleneck fusion — Q-Former's 32 queries, Perceiver's 64 — decouples image cost from resolution, which is what makes multi-image and video feasible.",
    "The bottleneck's cost is explicit: whatever the fixed queries miss is gone, and fine detail is what a fixed-size summary loses first.",
    "Three alignment methods: contrastive (400M pairs, huge batches), projection (~21M trainable parameters), and joint training.",
    "Projection alignment dominates because it inherits both pretrained towers and trains only the connector — the same logic as LoRA."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why does the fusion point determine what a model can be used for?",
      options: ["It changes the parameter count", "Late fusion embeds inputs independently", "It affects training speed only", "It decides which modalities fit"],
      answer: 1,
      why: "CLIP can embed ten million images once and match any query with a dot product, because its towers never interact. A cross-attention model would have to re-encode every candidate against every query. That is structural, not a matter of tuning — choosing a fusion strategy chooses which tasks are possible." },
    { stem: "What does bottleneck fusion solve?",
      options: ["Training instability", "Cost growing with resolution", "Imbalance between modalities", "The need for paired data"],
      answer: 1,
      why: "A 1024-pixel image at patch 14 is 5,329 tokens, 130% of a 4k context. Q-Former's 32 queries and Perceiver's 64 make that a constant. The cost is that whatever those fixed vectors fail to capture is lost, and fine detail — small text, distant objects — is what a fixed-size summary loses first." },
    { stem: "How does LLaVA achieve cross-modal interaction without a cross-attention module?",
      options: ["Early fusion on raw pixels", "Patches become ordinary LLM tokens", "Fine-tuning the vision encoder", "A Q-Former between the towers"],
      answer: 1,
      why: "The LLM consumes a sequence of d_model vectors and cannot tell where they came from. Putting visual tokens in the same sequence means self-attention provides the cross-modal interaction in every layer, with no architectural change — which is why the approach composes with every serving optimisation and every new base model." },
    { stem: "Why has projection alignment largely displaced contrastive alignment for new models?",
      options: ["It gives better representations than contrastive", "Reuse both towers; train a small connector", "It requires no paired data of any kind", "It is far more interpretable to inspect"],
      answer: 1,
      why: "Contrastive pretraining needs hundreds of millions of pairs and batch sizes in the tens of thousands — very few organisations can run that. Projection alignment trains about 21M parameters between a frozen vision encoder and a frozen LLM. It is the LoRA logic: freeze the expensive parts, train the connector." }
  ] },

  interview: { title: "Interview", sub: "Multimodal design", questions: [
    { level: "Core", q: "What are the ways to combine two modalities in one model?",
      strong: "Early, late, cross-attention and bottleneck — and the choice decides what the model can do.",
      answer: [{ t: "p", text: "Four broad options. Early fusion concatenates raw inputs into one shared encoder — simple, gives interaction from the first layer, but forces one tokenisation onto very different data. Late fusion runs separate encoders and combines only at the decision, which preserves modality-specific structure but means the modalities never interact. Cross-attention fusion lets one modality attend to the other, which is rich but costs compute in every layer. Bottleneck fusion compresses through a fixed set of learned queries — Q-Former's 32, Perceiver's 64 — so the cost stops depending on input size. The point I'd emphasise is that this choice determines what the model can be used for, not just how well it works. CLIP's two towers never interact, which means each embedding depends only on its own input, which means you can embed ten million images offline and match any query with a dot product. A cross-attention model structurally cannot do that, because its representation depends on the pair, so one query would require re-encoding the whole corpus. So I'd pick the fusion strategy from the task first: retrieval needs late fusion, visual question answering needs cross-attention, and anything with high-resolution or multi-image input probably needs a bottleneck." }] },
    { level: "Senior", q: "You need to add a new modality to an existing LLM. How do you approach it?",
      strong: "Tokenise it into the LLM's embedding space and train only the projection — the LLaVA pattern.",
      answer: [{ t: "p", text: "The key realisation is that a transformer decoder consumes a sequence of d_model vectors and has no way to know their origin, so adding a modality is a tokenisation problem rather than an architecture problem. Concretely, the LLaVA pattern: take a good pretrained encoder for the new modality, project its output into the LLM's embedding dimension with a small MLP, and concatenate those vectors with the text tokens. The LLM is entirely unmodified, so it inherits every serving optimisation and you can swap in a better base model later by retraining only the projection. That projection is around 21 million parameters for 1024 to 4096, against a 7B model — a rounding error, and often the only thing trained. I'd freeze both towers initially and train just the connector on paired data, then consider unfreezing the LLM with a low learning rate if quality demands it, watching carefully for degradation of its text ability, which is a real risk and is exactly what Flamingo's zero-initialised gate was designed to avoid. The thing I'd size first is token cost. Lesson arithmetic: a 1024-pixel image at patch 14 is 5,329 tokens, more than a 4k context window. If my modality produces long sequences I'd need a bottleneck resampler rather than a straight projection, accepting that fine detail gets lost in the compression." }] },
    { level: "Senior", q: "Why is aligning modalities hard when encoding each one is straightforward?",
      strong: "Nothing makes a pixel-derived and a word-derived vector comparable unless training forces it.",
      answer: [{ t: "p", text: "Because encoding is a within-modality problem with abundant supervision, and alignment is a cross-modality problem with much less. A vision encoder learns good image representations from images alone; a language model learns good text representations from text alone. Neither has any reason to place a picture of a dog near the word 'dog' — those live in two unrelated spaces with no shared coordinate system. Something has to force the correspondence, and the options all cost. Contrastive training works and is what CLIP did, but it needs roughly 400 million paired examples and batch sizes in the tens of thousands, because the loss is an N-way classification per example and the batch is where the negatives come from — at batch 32,768 every positive competes against 32,767 negatives. Very few organisations can run that. Projection alignment is much cheaper but inherits whatever alignment quality the frozen encoders already had. Joint training is the most capable and the most expensive. There's also a data problem underneath all of them: paired data is far scarcer than unpaired data in either modality, and it's biased toward what people happen to caption on the web — which is why CLIP is excellent at recognising photographed objects and much weaker at reading text in images or counting."}] }
  ] }
});
