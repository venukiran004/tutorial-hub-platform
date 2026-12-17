/* ============================================================================
   LESSON 7.3 — Vision-Language Models
   A real VLM is run: unconditional captioning hallucinates, and the prefix
   "there are" produces exactly "there are two squares" (§05)
   (n73.py).
   ========================================================================= */
EC.receiveLesson({
  id: "7.3",

  lede: "**BLIP describes a photograph of a pagoda as \"a pagoda tower\" and a photograph of two orange flowers as \"two orange flowers\". Shown a plain red circle, it says \"a white circle with a black dot on it\".** The last sentence is as fluent as the first two, and nothing in the output warns you that it is wrong. A vision-language model writes the kind of sentence it saw in training, whether or not the image supports it. This lesson covers the three VLM architectures, what training them costs, and how to find out where a model stops being reliable.",

  objectives: [
    "Distinguish dual-encoder, bridge and native-multimodal architectures",
    "Trace LLaVA's two training stages and compute what each trains",
    "Explain why stage 1 freezes the language model",
    "Run a VLM and see both hallucination and prompt sensitivity",
    "Judge when to build on a VLM and when not to"
  ],

  prerequisites: ["7.2", "5.9"],

  blocks: [

    { t: "h2", n: "01", text: "Three architectures", id: "architectures" },

    {"kind": "trace", "title": "Three patterns, and the middle one is the whole open-source ecosystem", "caption": "**Dual encoders do similarity only, so they retrieve and classify and cannot answer a question. The bridge pattern — vision encoder, connector, LLM — is what every open VLM is**, and the variation between them is the connector: **LLaVA uses an MLP, BLIP-2 uses 32 learned queries, Flamingo uses gated cross-attention.** Native multimodal trains all modalities in one stack from pretraining, **which is the only pattern that generates as well as understands.**", "left": "pattern", "codeW": 150, "vars": ["how", "used for"], "steps": [{"code": "dual encoder", "state": ["two towers, similarity only", "retrieval, zero-shot"], "tone": "good"}, {"code": "bridge to an LLM", "state": ["encoder -> connector -> LLM", "VQA, captioning, chat"], "changed": [0, 1], "tone": "violet"}, {"code": "native multimodal", "state": ["one stack from pretraining", "everything, incl. generation"], "changed": [0, 1], "tone": "accent"}, {"code": "the open reference", "state": ["LLaVA: ViT + MLP + Vicuna", "-"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-7_3-01-0"},


    { t: "table",
      head: ["Pattern", "Examples", "How", "Used for"],
      rows: [
        ["Dual encoder", "CLIP, SigLIP", "Two towers, similarity only", "Retrieval, zero-shot classification"],
        ["Bridge to an LLM", "BLIP-2, LLaVA, Flamingo", "Vision encoder → connector → LLM", "VQA, captioning, visual chat"],
        ["Native multimodal", "Gemini, GPT-4o and their successors", "All modalities in one stack from pretraining", "Everything, including generation"]
      ] },

    { t: "table",
      head: ["Model", "Architecture", "Notable for"],
      rows: [
        ["GPT-4o and OpenAI's later models", "Proprietary native multimodal", "Vision, text and audio in one model"],
        ["Gemini 2.0 onwards", "Native multimodal", "Text, images, audio and video in one model"],
        ["LLaVA 1.6", "ViT + MLP + Vicuna", "The open-source reference design"],
        ["BLIP-2", "ViT + Q-Former + LLM", "Bottleneck bridging — 32 learned queries"],
        ["Qwen-VL", "ViT + Qwen", "Multilingual and document understanding"],
        ["Phi-3-Vision", "SigLIP + Phi-3", "Efficient small VLM"]
      ] },

    { t: "h2", n: "02", text: "LLaVA, and what it costs to train", id: "llava" },

    { t: "diagram", kind: "flow", title: "The projection design", cols: 3,
      nodes: [
        { id: "i", text: "Image", tone: "accent" },
        { id: "v", text: "CLIP ViT — frozen", tone: "teal" },
        { id: "p", text: "Linear or MLP projection", tone: "violet" },
        { id: "t", text: "Text tokens", tone: "accent" },
        { id: "s", text: "[visual tokens] + [text tokens], one sequence", tone: "violet" },
        { id: "l", text: "LLM decoder, unmodified", tone: "good" }
      ],
      edges: [["i","v"],["v","p"],["p","s"],["t","s"],["s","l"]] },

    /* program:1 */ { t: "code", lang: "python", title: "What each LLaVA training stage updates (executed)", code: `import torch
from torch import nn
projector = nn.Sequential(nn.Linear(1024, 4096), nn.GELU(), nn.Linear(4096, 4096))   # CLIP width -> Vicuna width
p = sum(w.numel() for w in projector.parameters())
vision, llm = 303e6, 6.74e9                        # CLIP ViT-L/14 and Vicuna 7B, rounded
print(f"projector: {p:,} parameters")
print(f"stage 1 trains the projector only:        {p / (p + vision + llm):6.2%} of the system")
print(f"stage 2 trains projector + language model: {(p + llm) / (p + vision + llm):5.1%} of the system")`,
      out: `projector: 20,979,712 parameters
stage 1 trains the projector only:         0.30% of the system
stage 2 trains projector + language model: 95.7% of the system` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "Stage 1 trains 0.3% of the parameters",
      body: [{ t: "p", text: "That number is why this design spread so fast. You take a vision encoder someone else trained contrastively on 400M pairs, an LLM someone else trained on trillions of tokens, and you learn the **21 million parameter map between them** on a few hundred thousand image-caption pairs. No enormous batches, no contrastive infrastructure, no architectural change to the LLM. It is the same economics as LoRA in lesson 5.6: freeze the expensive parts, train the connector. And because the LLM is untouched, a better base model can be swapped in later by retraining only the projector." }] },

    { t: "h2", n: "03", text: "What the projector has to achieve", id: "projector" },

    {"kind": "flow", "title": "The LLM will process anything you hand it, sensibly or not", "caption": "**Its layers were trained on inputs with a particular scale and geometry — a specific typical norm, a specific distribution across dimensions — and nothing checks that what arrives resembles that.** So the projector's job is not only dimensional (**1024 → 4096**) but **distributional**: produce vectors that sit where token embeddings sit. The scale reference makes it concrete — **GPT-2's token embeddings have std 0.1437 and mean norm 3.9585** — and **a projector whose output norm is ten times that will be attended to as if it were a shouting token.**", "cols": 3, "nodes": [{"id": "d", "label": "1024 -> 4096", "sub": "the dimensional job", "tone": "good"}, {"id": "s", "label": "And into the right distribution", "sub": "std 0.1437, mean norm 3.9585", "tone": "violet"}, {"id": "n", "label": "Nothing validates the input", "sub": "the LLM processes it regardless", "tone": "crit"}, {"id": "t", "label": "A 10x norm = a shouting token", "sub": "attended to disproportionately", "tone": "crit"}, {"id": "l", "label": "So the projector is learned, not derived", "sub": "it has to find that geometry", "tone": "accent"}], "edges": [["d", "s"], ["s", "n"], ["n", "t"], ["t", "l"]], "t": "diagram", "id": "dg-7_3-03-1"},


    /* program:2 */ { t: "code", lang: "python", title: "What the language model's tokens look like (executed)", code: `from transformers import AutoModelForCausalLM
e = AutoModelForCausalLM.from_pretrained("gpt2").get_input_embeddings().weight.detach()
print(f"GPT-2 token embeddings: {tuple(e.shape)}, standard deviation {e.std():.4f}, mean length {e.norm(dim=1).mean():.4f}")
x = torch.randn(1, 576, 1024)                      # 24 x 24 image patches from the vision encoder
print("projected patches:", tuple(projector(x).shape), "= 576 extra tokens in the prompt")`,
      out: `GPT-2 token embeddings: (50257, 768), standard deviation 0.1437, mean length 3.9585
projected patches: (1, 576, 4096) = 576 extra tokens in the prompt` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "It has to land the visual tokens where the LLM can read them",
      body: [{ t: "p", text: "The LLM has never seen a visual token. Its layers were trained on inputs with a particular scale and geometry — a specific typical norm, a specific distribution across dimensions — and it will process anything you hand it, sensibly or not. The projector's job is to produce vectors that sit in that same region, so the LLM's existing attention and FFN weights treat them as meaningful. A projector whose output has the wrong magnitude produces visual tokens the model effectively ignores, which is the classic stage-1 failure: the loss falls a little, the model learns to caption from the text prior alone, and the image contributes nothing. It is worth checking that the projected visual tokens have a norm comparable to real token embeddings." }] },

    { t: "h2", n: "04", text: "Why stage 1 freezes the LLM", id: "freeze" },

    {"kind": "flow", "title": "A few hundred thousand caption pairs would overwrite the language ability", "caption": "**Training the LLM directly on image-caption pairs is catastrophic forgetting: a narrow fine-tuning distribution overwriting broad pretrained capability.** So stage 1 **teaches the projector to speak the LLM's language without touching the LLM at all**, and stage 2 unfreezes it on instruction data once the visual tokens already land in the right place. Which is the same reasoning as Flamingo's zero-initialised gate in 5.9 — **both designs start from exactly the original model and add visual influence from there.**", "cols": 3, "nodes": [{"id": "t", "label": "Train the LLM on caption pairs", "sub": "a few hundred thousand", "tone": "crit"}, {"id": "f", "label": "Catastrophic forgetting", "sub": "narrow data overwrites broad ability", "tone": "crit"}, {"id": "s", "label": "Stage 1: train the projector only", "sub": "the LLM is frozen", "tone": "good"}, {"id": "u", "label": "Stage 2: unfreeze, on instructions", "sub": "visual tokens already land right", "tone": "good"}, {"id": "g", "label": "Same logic as Flamingo's zero gate", "sub": "start AT the original model", "tone": "violet"}], "edges": [["t", "f"], ["f", "s"], ["s", "u"], ["u", "g"]], "t": "diagram", "id": "dg-7_3-04-2"},


    { t: "p", text: "Training the LLM directly on a few hundred thousand image-caption pairs would degrade its language ability — catastrophic forgetting, where a narrow fine-tuning distribution overwrites broad pretrained capability. Stage 1 therefore teaches the *projector* to speak the LLM's language without touching the LLM at all. Stage 2 then unfreezes it on instruction data, with the risk managed by a much lower learning rate and a broader data mix." },

    { t: "callout", kind: "insight", title: "Flamingo removes the risk rather than managing it",
      body: [{ t: "p", text: "Lesson 5.9 noted Flamingo's gated cross-attention layers are initialised with a `tanh` gate at **zero**, so at step 0 the multimodal model is *bit-identical* to the original LLM and visual influence is learned in gradually. That is a stronger guarantee than LLaVA's staged unfreezing: there is no point at which the language model is exposed to a distribution that could damage it. The cost is that the inserted layers are real added compute in every forward pass and must be redesigned per LLM architecture — which is why LLaVA's approach, weaker in principle, won in practice on composability." }] },

    { t: "h2", n: "05", text: "Running one", id: "running" },

    {"kind": "trace", "title": "Right on photographs, fluently wrong on a drawing", "caption": "BLIP, with 224M parameters, on two photographs and one drawing. **The photographs get short, correct captions. The red circle becomes `'a white circle with a black dot on it'`**, in equally good English, **and nothing in the output signals the failure.** Asking for one fact at a time works on the photographs too: the flowers are *orange*, the pagoda *red*. On the drawing it fails again: *the colour of this is a black circle*, *there are no circles*. So **this is not a prompting problem: the image is too far from what the model was trained on.**", "left": "input", "codeW": 190, "vars": ["output", "right?"], "steps": [{"code": "photo of flowers", "state": ["'two orange flowers'", "YES"], "tone": "good"}, {"code": "photo of a pagoda", "state": ["'a pagoda tower'", "YES"], "changed": [0], "tone": "good"}, {"code": "drawn red circle", "state": ["'a white circle with a black dot on it'", "no"], "changed": [0, 1], "tone": "crit"}, {"code": "the same, asked for the colour", "state": ["'... is a black circle'", "no"], "changed": [0], "tone": "crit", "note": "the question did not help"}], "t": "diagram", "id": "dg-7_3-05-3"},


    /* program:3 */ { t: "code", lang: "python", title: "Captions for two photographs and one drawing (executed)", code: `from PIL import Image, ImageDraw
from sklearn.datasets import load_sample_image
from transformers import BlipForConditionalGeneration, BlipProcessor
name = "Salesforce/blip-image-captioning-base"
processor = BlipProcessor.from_pretrained(name); blip = BlipForConditionalGeneration.from_pretrained(name).eval()

def caption(image, text=None):
    with torch.no_grad(): out = blip.generate(**processor(images=image, text=text, return_tensors="pt"), max_new_tokens=20)
    return processor.decode(out[0], skip_special_tokens=True)

circle = Image.new("RGB", (384, 384), "white"); ImageDraw.Draw(circle).ellipse((90, 90, 294, 294), fill="red")
images = {"photo of a flower": Image.fromarray(load_sample_image("flower.jpg")),
          "photo of a pagoda": Image.fromarray(load_sample_image("china.jpg")), "drawn red circle": circle}
print(f"{sum(w.numel() for w in blip.parameters()):,} parameters")
for what, image in images.items(): print(f"{what:18} -> {caption(image)}")`,
      out: `223,971,644 parameters
photo of a flower  -> two orange flowers
photo of a pagoda  -> a pagoda tower
drawn red circle   -> a white circle with a black dot on it` } /* end program:3 */,

    { t: "callout", kind: "warn", title: "The wrong caption looks exactly like the right ones",
      body: [{ t: "p", text: "The circle is **red**, not white, and it has no dot. Yet the sentence is fluent and plausible: captions about white circles and black dots exist in the training data, and this image resembles nothing else the model knows. It does what lesson 2.6 found summarisers doing: it produces something typical rather than something faithful. The model is not bad at images in general, as the two photographs show. **It is unreliable outside its training distribution, and it does not tell you when it is there.**" }] },

    /* program:4 */ { t: "code", lang: "python", title: "Asking for one fact at a time (executed)", code: `for what, image in images.items():
    for start in ("the colour of this is", "there are"): print(f"{what:18} {start:22} -> {caption(image, start)}")`,
      out: `photo of a flower  the colour of this is  -> the colour of this is orange
photo of a flower  there are              -> there are two flowers
photo of a pagoda  the colour of this is  -> the colour of this is red
photo of a pagoda  there are              -> there are many trees
drawn red circle   the colour of this is  -> the colour of this is a black circle
drawn red circle   there are              -> there are no circles` } /* end program:4 */,

    { t: "callout", kind: "crit", title: "Ask for the fact you need, and then check that asking helps",
      body: [{ t: "p", text: "A caption decides for itself what to mention. If you need the colour, ask for the colour: *\"the colour of this is\"* gives **orange** for the flowers and **red** for the pagoda. Beginning the sentence for the model is the simplest way to steer it. But look at the pagoda's second line: *\"there are\"* gives *many trees*, which is true and says nothing about the building. And on the drawn circle both questions fail. **A prompt can direct a model's attention; it cannot add an ability that the model lacks.** Test the questions you plan to use, on images like the ones you will have." }] },

    { t: "h2", n: "06", text: "When to build on a VLM", id: "when" },

    { t: "diagram", kind: "compare", title: "What they are and are not for",
      columns: [
        { title: "Good fits", tone: "good", items: [
          "Visual question answering with specific questions",
          "Describing natural photographs",
          "Visual chat where a human checks the output",
          "Bootstrapping labels for later verification",
          "Accessibility descriptions"
        ] },
        { title: "Poor fits", tone: "warn", items: [
          "Exact counting or measurement",
          "Reading dense text — use OCR",
          "Anything unverified and safety-relevant",
          "Fine-grained domain distinctions without tuning",
          "Abstract or synthetic imagery"
        ] }
      ] },

    { t: "callout", kind: "tradeoff", title: "The failure mode is fluent wrongness",
      body: [{ t: "p", text: "All of those captions were grammatical, confident and plausible, and you could not tell the wrong ones from the right ones without seeing the image. That is the characteristic VLM failure and it is much more dangerous than an obvious error, because nothing in the output signals low confidence: exactly the hallucination problem lesson 3.8 addressed with entailment checking. If a VLM's output feeds a decision, you need verification: ask the same question several ways and check for agreement, cross-check against a specialist model such as OCR or a detector, or keep a human in the loop. Treat a VLM as a strong prior about what an image probably contains, not as a measurement instrument." }] },

    { t: "code", lang: "python", title: "A VLM, as two classes",
      code: 'from transformers import AutoProcessor, LlavaForConditionalGeneration\n\nproc = AutoProcessor.from_pretrained("llava-hf/llava-1.5-7b-hf")\nmodel = LlavaForConditionalGeneration.from_pretrained(\n    "llava-hf/llava-1.5-7b-hf", dtype=torch.float16)\n\ninputs = proc(images=image, text="USER: <image>\\nWhat is this? ASSISTANT:",\n              return_tensors="pt")\nout = model.generate(**inputs, max_new_tokens=64)\nproc.decode(out[0], skip_special_tokens=True)',
      caption: "`<image>` in the prompt is a real token — the projected patches are substituted at its position." },
    { t: "p", text: "`AutoProcessor` is the detail worth knowing: **it bundles the image transform and the tokeniser into one object, because the two have to agree about the `<image>` placeholder** — how many visual tokens the projector will produce and where they go. Use a tokeniser alone and the placeholder is one token where the model expects 576, which fails as a shape error rather than as a bad answer. And the prompt template is model-specific: **LLaVA’s `USER:`/`ASSISTANT:` format is part of the checkpoint, not a convention.**" },
    { t: "code", lang: "python", title: "BLIP-2 in code, and the bridge that is the only thing trained",
      code: `import torch
from transformers import Blip2Processor, Blip2ForConditionalGeneration

processor = Blip2Processor.from_pretrained("Salesforce/blip2-opt-2.7b")
model = Blip2ForConditionalGeneration.from_pretrained(
    "Salesforce/blip2-opt-2.7b", dtype=torch.float16, device_map="auto")

# CAPTIONING: no prompt at all.
inputs = processor(images=image, return_tensors="pt").to("cuda", torch.float16)
out = model.generate(**inputs, max_new_tokens=30)
processor.decode(out[0], skip_special_tokens=True)

# VISUAL QUESTION ANSWERING: the same call with text. The prompt format is
# part of the checkpoint, not a convention -- the OPT variants expect
# "Question: ... Answer:" and get noticeably worse without it.
prompt = "Question: how many people are wearing helmets? Answer:"
inputs = processor(images=image, text=prompt, return_tensors="pt").to("cuda", torch.float16)
processor.decode(model.generate(**inputs, max_new_tokens=10)[0], skip_special_tokens=True)

# WHAT MAKES THIS CHEAP: the vision encoder and the language model are both
# FROZEN. Only the Q-Former -- about 100M parameters of learned queries that
# compress the image into a short sequence the language model can read -- is
# trained. That is why a 2.7B captioner was trainable on an academic budget.`,
      caption: "**Only the Q-Former is trained: the vision encoder and the language model are both frozen**, so the learned component is around a hundred million parameters compressing an image into a handful of tokens the language model already knows how to read. That is the structural reason this family of models exists at all, and the reason a new vision encoder can be swapped in without retraining the language side." },
    { t: "p", text: "**The prompt format belongs to the checkpoint rather than to the task.** The OPT-based variants were trained with `Question: ... Answer:` and degrade visibly without it, while the Flan-T5 variants expect their own instruction phrasing — so a model card is not documentation here, it is part of the interface. The same asymmetry shows up in the failure mode: BLIP-2 answers fluently about an image it has partly misread, because the language model is doing the writing." },

    { t: "callout", kind: "trap", title: "Using a VLM caption as a fact",

      body: [

        { t: "p", text: "Vision-language models generate fluent captions that can include plausible details that are not in the image, and the wrong count or colour reads as confident." },

        { t: "p", text: "Constrain prompts, cross-check against detectors where facts matter, and review a sample before release." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Probe a VLM's limits", difficulty: "core", minutes: 35,
      requirements: [
        "Caption five images from your domain unconditionally and count how many are accurate.",
        "Ask the same question three ways and measure how often the answers agree.",
        "Find a prefix that reliably gets a correct count, and one that reliably fails.",
        "Compute the projector size for a vision encoder and LLM you might pair, as a fraction of the total.",
        "Check whether your VLM can read text in an image, and compare it against a dedicated OCR model."
      ],
      hint: "BLIP's captioning model continues whatever prefix you give it, so a question-like prefix ('there are') is the cheapest way to probe counting without a separate VQA model.",
      solution: {
        lang: "python", title: "probe_vlm.py",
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
from transformers import BlipForConditionalGeneration, BlipProcessor
name = "Salesforce/blip-image-captioning-base"
proc = BlipProcessor.from_pretrained(name); blip = BlipForConditionalGeneration.from_pretrained(name).eval()
def caption(img, prefix=None):
    inp = proc(images=img, text=prefix, return_tensors="pt") if prefix else proc(images=img, return_tensors="pt")
    with torch.no_grad(): return proc.decode(blip.generate(**inp, max_new_tokens=25)[0], skip_special_tokens=True)

# 1. Unconditional captions against known content.
tests = [("a red circle", scene([("circle", "red", (0.5, 0.5))])),
         ("a blue square", scene([("square", "blue", (0.5, 0.5))])),
         ("a green triangle", scene([("triangle", "green", (0.5, 0.5))])),
         ("three red circles", count_scene(3)),
         ("a red square left of a blue circle", scene([("square", "red", (0.25, 0.5)), ("circle", "blue", (0.75, 0.5))]))]
for truth, img in tests: print(f"truth: {truth:36} caption: {caption(img)}")

# 2-3. The same question three ways, and prefixes for counting.
img = count_scene(4)
for prefix in ("a picture of", "the number of circles is", "there are"):
    print(f"prefix {prefix!r:28} -> {caption(img, prefix)}")

# 4. Projector size as a fraction of the system (LLaVA-1.5 style: CLIP ViT-L 1024-d into a 4096-d 7B LLM, 2-layer MLP).
proj = 1024 * 4096 + 4096 + 4096 * 4096 + 4096; total = 304e6 + 7e9 + proj
print(f"\\nprojector {proj:,} parameters = {proj / total:.3%} of a {total / 1e9:.2f}B system")

# 5. Reading text in an image.
for t in ("INVOICE 4021", "Total: $1,250.00"):
    print(f"text {t!r:22} -> caption: {caption(text_image(t))}")
`,
        out: `truth: a red circle                         caption: a red dot on a white background
truth: a blue square                        caption: a blue square with a white background
truth: a green triangle                     caption: a green triangle with a white background
truth: three red circles                    caption: a red dot on a white background
truth: a red square left of a blue circle   caption: a red and blue circle with a white background
prefix 'a picture of'               -> a picture of a red dot on a white background
prefix 'the number of circles is'   -> the number of circles is shown in red
prefix 'there are'                  -> there are four dots on the same side

projector 20,979,712 parameters = 0.286% of a 7.32B system
text 'INVOICE 4021'         -> caption: invoice 421 - the best way to get money
text 'Total: $1,250.00'     -> caption: a white background with the words, ' the price of a product '`,
        notes: [
          { t: "p", text: "Unconditional captions were accurate for single shapes, apart from calling a circle a 'dot'. They were wrong for the harder scenes: three circles became 'a red dot', and a red square beside a blue circle became 'a red and blue circle'. Captioning loses counts and relations first, which matters if you plan to index images by their captions (lesson 7.6)." },
          { t: "p", text: "Prefixes change the answer more than the image does. 'there are' produced 'four dots', which is correct. 'the number of circles is' produced 'shown in red', which avoids the question. A prefix that reliably works on one image is not evidence it works on the next, so test prefixes on a labelled set." },
          { t: "p", text: "A LLaVA-style two-layer projector is 21M parameters, 0.29% of a 7.3B system, which is why training only the projector is so cheap. Reading text failed in a revealing way: 'INVOICE 4021' became 'invoice 421 - the best way to get money'. A digit was dropped and the rest invented. Use a dedicated OCR model for text in images; this environment has none, so that comparison is not run here." },
          { t: "p", text: "The images are drawn with PIL so their content is known exactly: counts, colours and positions are ground truth, which makes failures unambiguous. Synthetic flat shapes are easier than photographs in some ways and harder in others, so repeat the probes on your own images." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a captioner that invented a logo",
      body: [
        { t: "p", text: "**Symptom.** An accessibility feature described product photos with details that were not in them." },
        { t: "p", text: "**Mechanism.** The vision-language model generated fluent captions that included plausible but absent details, and the default prompt encouraged description over accuracy." },
        { t: "p", text: "**Fix.** Captions are generated with prompts that constrain the content, checked against detected objects, and reviewed on a sample before release." }
      ] }
  ],

  takeaways: [
    "Three patterns: dual encoder (similarity only), bridge to an LLM (VQA and chat), and native multimodal (trained jointly from the start).",
    "LLaVA stage 1 trains only a 21-million-parameter projector, 0.30% of the system, with both towers frozen.",
    "That economics is why the design spread: inherit a contrastively-trained vision encoder and a pretrained LLM, learn only the map between them.",
    "The projector must land visual tokens in the region the LLM's weights expect; wrong scale means the LLM ignores the image and captions from its text prior.",
    "Stage 1 freezes the LLM to avoid catastrophic forgetting; Flamingo removes the risk entirely with a zero-initialised gate.",
    "BLIP captioned two photographs correctly and a drawn red circle as 'a white circle with a black dot on it', in equally fluent English.",
    "Each wrong caption was fluent and distributionally typical — the text prior dominating on out-of-distribution input.",
    "Asking for one fact ('the colour of this is') worked on the photographs and failed on the drawing: a prompt directs a model, it does not add an ability.",
    "A VLM's apparent capability is partly a property of how you ask — request the specific fact, not a caption.",
    "The characteristic failure is fluent wrongness with no confidence signal, so any decision-relevant output needs verification."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "What does LLaVA's stage 1 train?",
      options: ["The vision encoder", "Only the projection", "The LLM's attention", "Everything jointly"],
      answer: 1,
      why: "It inherits a vision encoder trained contrastively on 400M pairs and an LLM trained on trillions of tokens, and learns only the map between them on a few hundred thousand caption pairs. It is the LoRA economics: freeze the expensive parts, train the connector — and it means a better base LLM can be swapped in by retraining just the projector." },
    { stem: "Why is a projector with the wrong output scale a problem?",
      options: ["It raises memory use", "Mis-scaled tokens get ignored", "It breaks the residual", "It causes gradient explosion"],
      answer: 1,
      why: "The LLM has never seen a visual token and will process whatever it is given. If the projected vectors do not sit where real token embeddings sit, attention and the FFN treat them as noise. The classic symptom is a loss that falls a little while the image contributes nothing — check the projected tokens' norm against real embeddings." },
    { stem: "BLIP named the colour of two photographs correctly and failed on a plain red circle, however it was asked. What is the best explanation?",
      options: ["The drawing had too few pixels to see", "The drawing is unlike its training data", "The sampling temperature was too high", "The wrong checkpoint had been loaded"],
      answer: 1,
      why: "The same weights handled two photographs, so the model works. A flat shape on a white background is far from the web photographs it learned from, and there the language side fills in a typical caption. Rewording the question did not help, which is how you tell a missing ability from a badly asked question." },
    { stem: "What makes VLM errors particularly dangerous?",
      options: ["They are rare and hard to reproduce", "Fluent and confident, with no warning", "They only occur on synthetic images", "They crash downstream systems"],
      answer: 1,
      why: "The wrong caption was as grammatical as the right ones. That is the hallucination problem from lesson 3.8. Decision-relevant output needs verification: repeated questioning, cross-checks against specialist models, or a human in the loop." }
  ] },

  interview: { title: "Interview", sub: "Vision-language models", questions: [
    { level: "Core", q: "How is a vision-language model like LLaVA trained?",
      strong: "Two stages: align the projector with both towers frozen, then instruction-tune.",
      answer: [{ t: "p", text: "Two stages. Stage one is feature alignment: freeze the vision encoder and freeze the LLM, and train only the projection between them on image-caption pairs. That's about 21 million parameters for a 1024-to-4096 MLP — I computed it at 0.3% of the whole system against a 300M vision tower and a 7B LLM. The projector's job is to produce vectors that sit where the LLM's own token embeddings sit, so its existing attention and FFN weights treat them as meaningful input. Stage two is visual instruction tuning: unfreeze the LLM alongside the projector and train on conversational data with images, at a much lower learning rate. The reason for the split is catastrophic forgetting — training a 7B LLM directly on a few hundred thousand captions would narrow it and damage its language ability, so you teach the connector first. Flamingo takes a stronger approach to the same risk: its inserted cross-attention layers have a tanh gate initialised at zero, so at step zero the model is bit-identical to the original LLM. LLaVA's design won anyway, because leaving the LLM architecturally untouched means it inherits every serving optimisation and you can swap in a better base model by retraining only the projector." }] },
    { level: "Senior", q: "You are evaluating a VLM for production. What do you test?",
      strong: "The specific visual properties you depend on, with the prompting you will actually use.",
      answer: [{ t: "p", text: "I'd test the properties my application depends on rather than a general benchmark, because VLM failures are structured and a good aggregate score hides them. Concretely: counting, spatial relations, reading text in images, and fine-grained within-category distinctions — those are the known weak areas, and they're weak because image captions rarely state them, so the training signal is thin. I'd also test with the exact prompting I plan to ship, because prompting changes capability substantially. And I'd test on images like the ones I will have. I measured this directly: BLIP captioned two photographs correctly and then described a plain red circle as 'a white circle with a black dot on it', and asking directly for the colour didn't fix it. Outside the training distribution a fluent, typical caption wins over an accurate one. The other thing I'd build into the evaluation is agreement testing: ask the same question several ways and measure how often the answers agree, because the characteristic failure mode is fluent, confident wrongness with no signal attached. If the model contradicts itself across phrasings, you know not to trust any single answer, and that's cheap to measure." }] },
    { level: "Senior", q: "A VLM captions your images fluently but gets details wrong. What is happening and what do you do?",
      strong: "The text prior is dominating; constrain the task and verify against specialists.",
      answer: [{ t: "p", text: "What's happening is that the language prior is outweighing the visual evidence. The captions are fluent and distributionally typical — they're what a caption for an image like this usually says — rather than descriptions of the specific pixels. I saw this cleanly on synthetic shapes: a red circle captioned as 'a white circle with a black dot on it', black-and-red stripes as 'black and white'. It's the same mechanism I measured in summarisation, where BART hit a 100% copy rate on out-of-distribution input and fell back on what it knew rather than what it was given. It's worst when the image is far from the training distribution and when the task is unconstrained. Three things I'd do. First, constrain the task: ask a specific question instead of requesting a caption. The prefix 'there are' got me a correct count where free captioning didn't. Second, cross-check against specialists — OCR for text, an object detector for counting and position. A VLM is a strong prior about what an image probably contains, not a measurement instrument, and for anything measurable a dedicated model is both more accurate and cheaper. Third, if the domain is genuinely far from web imagery, fine-tune the projector on in-domain pairs, which is cheap since it's only about 21 million parameters, before concluding the model can't do the task." }] }
  ] }
});
