/* ============================================================================
   LESSON 3.8 — Natural Language Inference and Text Augmentation
   roberta-large-mnli is run as a task, as a faithfulness checker, and as a
   validator for augmented data — where it caught two of three corrupted
   sentences (n38.py).
   ========================================================================= */
EC.receiveLesson({
  id: "3.8",

  lede: "**Naive synonym replacement turned `The service at this restaurant was excellent` into `The divine service at this restaurant was fantabulous`.** WordNet lists *divine service*, a church service, as a synonym of *service*, and nothing in the method knows the difference. It turned *product* into *Cartesian product*. An entailment model then checked all nine new sentences against their originals: it rejected both mathematical products, and it let the divine service through at 0.878. This lesson covers entailment as a task, as a hallucination detector, and as the filter that makes augmentation much safer, though not perfectly safe.",

  objectives: [
    "Define entailment, contradiction and neutral, and run an NLI model",
    "Use NLI to check a summary's faithfulness against its source",
    "Explain why zero-shot classification is NLI in disguise",
    "Apply the standard augmentation methods and predict which break which labels",
    "Validate augmented data automatically instead of trusting it"
  ],

  prerequisites: ["3.7", "3.4"],

  blocks: [

    { t: "h2", n: "01", text: "The task", id: "task" },

    {"kind": "trace", "title": "Three classes, and the third is the one that matters in practice", "caption": "**Entailment is not “consistent with” — it is *forced by*. Contradiction is active incompatibility. And neutral is the class that matters most in practice: consistent with the premise but not supported by it.** The measured row makes it concrete: *“The man is a professional musician”* given *“A man is playing a guitar on stage”* is **NEUTRAL at 0.997** — plausible, unsupported, and exactly the kind of sentence a summariser invents. **MNLI's genre diversity is why MNLI-trained models transfer better than SNLI's image captions.**", "left": "premise -> hypothesis", "codeW": 200, "vars": ["class", "confidence"], "steps": [{"code": "guitar on stage -> performing music", "state": ["ENTAILMENT", "0.990"], "tone": "good", "note": "forced by it"}, {"code": "guitar on stage -> sleeping at home", "state": ["CONTRADICTION", "0.999"], "changed": [0, 1], "tone": "good"}, {"code": "guitar on stage -> a professional musician", "state": ["NEUTRAL", "0.997"], "changed": [0, 1], "tone": "violet", "note": "plausible, unsupported"}, {"code": "record profits -> lost money", "state": ["CONTRADICTION", "0.999"], "changed": [0, 1], "tone": "good"}, {"code": "two dogs in a field -> animals outdoors", "state": ["ENTAILMENT", "0.978"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-3_8-01-0"},










    { t: "p", text: "Natural language inference takes a premise and a hypothesis and classifies their relationship into three classes. The three-way distinction is the whole point — two of them are not simply \"true\" and \"false\"." },

    { t: "dl", items: [
      ["Entailment", "The hypothesis must be true given the premise. Not merely consistent with it — forced by it."],
      ["Contradiction", "The hypothesis cannot be true given the premise. Actively incompatible."],
      ["Neutral", "The hypothesis may or may not be true. Consistent with the premise but not supported by it — this is the class that matters most in practice."],
      ["Datasets", "SNLI (570k pairs, image captions) and MultiNLI (433k, multiple genres). MNLI's genre diversity is why MNLI-trained models transfer better."]
    ] },

    { t: "code", lang: "python", title: "running NLI", code:
"import torch\nfrom transformers import AutoTokenizer, AutoModelForSequenceClassification\n\nname = \"roberta-large-mnli\"\ntok = AutoTokenizer.from_pretrained(name)\nmod = AutoModelForSequenceClassification.from_pretrained(name).eval()\n\ndef nli(premise, hypothesis):\n    enc = tok(premise, hypothesis, return_tensors=\"pt\", truncation=True)\n    with torch.no_grad():\n        probs = torch.softmax(mod(**enc).logits, -1)[0]\n    return {mod.config.id2label[i]: probs[i].item()\n            for i in range(len(probs))}",
      caption: "The premise and hypothesis go in as a sentence *pair* — this is where `token_type_ids` earns its keep, marking which segment is which." },

    /* program:after:running NLI */ { t: "code", lang: "python", title: "Five premise and hypothesis pairs (executed)", code: `def verdict(premise, hypothesis):
    label, p = max(nli(premise, hypothesis).items(), key=lambda kv: kv[1])
    return f"{label:13s} {p:.3f}"
for p, h in (("A man is playing a guitar on stage.", "A man is performing music."), ("A man is playing a guitar on stage.", "A man is sleeping at home."),
             ("A man is playing a guitar on stage.", "The man is a professional musician."),
             ("The company reported record profits.", "The company lost money."), ("Two dogs are running in a field.", "Animals are outdoors.")):
    print(f"{p:38s}{h:38s}{verdict(p, h)}")`,
      out: `A man is playing a guitar on stage.   A man is performing music.            ENTAILMENT    0.990
A man is playing a guitar on stage.   A man is sleeping at home.            CONTRADICTION 0.999
A man is playing a guitar on stage.   The man is a professional musician.   NEUTRAL       0.997
The company reported record profits.  The company lost money.               CONTRADICTION 0.999
Two dogs are running in a field.      Animals are outdoors.                 ENTAILMENT    0.978` } /* end program:after:running NLI */,

    { t: "callout", kind: "insight", title: "Neutral is the useful class",
      body: [{ t: "p", text: "*The man is a professional musician* is perfectly plausible given someone playing guitar on stage — and it does not follow. The model scored it NEUTRAL at **0.997**, cleanly separated from the entailment at 0.990 and the contradiction at 0.999. That distinction between *not contradicted* and *supported* is exactly what a binary true/false classifier cannot express, and it is the reason NLI is useful as a tool. Most hallucinations are not contradictions; they are plausible additions nothing in the source supports." }] },

    { t: "h2", n: "02", text: "NLI as a faithfulness checker", id: "faithfulness" },

    {"kind": "trace", "title": "The wall 2.6 and 3.4 both hit, and the metric that gets over it", "caption": "**ROUGE and BERTScore cannot see a hallucinated fact. NLI can** — treat the source as the premise and each generated sentence as a hypothesis. Three faithful sentences come back ENTAILMENT at 0.977–0.993, a reversed figure comes back **CONTRADICTION at 0.989**, and an invented forecast comes back **NEUTRAL** — which is the right verdict for an unsupported claim rather than a false one. **The production shape is a pipeline stage: split, check each sentence, route anything not entailed to a human or drop it — one forward pass per sentence, cheap next to the generation.**", "left": "candidate sentence", "codeW": 210, "vars": ["expected", "NLI verdict"], "steps": [{"code": "'Revenue rose to 4.2 million in Q1.'", "state": ["faithful", "ENTAILMENT 0.993"], "tone": "good"}, {"code": "'Revenue grew year over year.'", "state": ["faithful", "ENTAILMENT 0.990"], "changed": [1], "tone": "good"}, {"code": "'Growth was driven by enterprise customers.'", "state": ["faithful", "ENTAILMENT 0.977"], "changed": [1], "tone": "good"}, {"code": "'Revenue fell to 4.2 million.'", "state": ["contradicted", "CONTRADICTION 0.989"], "changed": [0, 1], "tone": "crit"}, {"code": "'The company expects 6 million next quarter.'", "state": ["unsupported", "NEUTRAL"], "changed": [0, 1], "tone": "warn", "note": "not false - invented"}], "t": "diagram", "id": "dg-3_8-02-1"},










    { t: "p", text: "Lessons 2.6 and 3.4 both ended at the same wall: ROUGE and BERTScore cannot see a hallucinated fact. NLI can. Treat the source document as the premise and each generated sentence as a hypothesis." },

    /* program:1 */ { t: "code", lang: "python", title: "Checking a summary sentence by sentence (executed)", code: `source = ("The company reported revenue of 4.2 million dollars in the first quarter, up from 3.1 million in the same quarter "
          "last year. The chief executive said the growth came from enterprise customers.")
for claim in ("Revenue rose to 4.2 million dollars in Q1.", "Revenue grew year over year.", "Growth was driven by enterprise customers.",
              "Revenue fell to 4.2 million dollars.", "The company expects 6 million next quarter."):
    print(f"{claim:46s}{verdict(source, claim)}")`,
      out: `Revenue rose to 4.2 million dollars in Q1.    ENTAILMENT    0.993
Revenue grew year over year.                  ENTAILMENT    0.990
Growth was driven by enterprise customers.    ENTAILMENT    0.977
Revenue fell to 4.2 million dollars.          CONTRADICTION 0.989
The company expects 6 million next quarter.   NEUTRAL       0.997` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "Five for five, and the two failure types separate",
      body: [{ t: "p", text: "The three faithful sentences came back ENTAILMENT at 0.977 and above. The contradicted sentence — revenue *fell* rather than rose — came back CONTRADICTION at 0.989. And the fabricated forward-looking claim came back NEUTRAL at 0.997, which is the right answer: the source neither supports nor denies a forecast. That three-way split is operationally useful. **Contradiction is an urgent bug**; **neutral is a hallucination**; only entailment is safe to ship unreviewed. A ROUGE score cannot distinguish any of these, which is precisely the gap lesson 3.4 left open." }] },

    { t: "p", text: "The production shape of this is a pipeline stage: split the generated text into sentences, run each against the source, and route anything not entailed to a human or drop it. It costs one forward pass per sentence, which is cheap next to the generation itself." },

    { t: "h2", n: "03", text: "Zero-shot classification is NLI", id: "zeroshot" },

    {"kind": "flow", "title": "There is no zero-shot model — there is an NLI model and a template", "caption": "**`facebook/bart-large-mnli` is an NLI model. The zero-shot pipeline loops over candidate labels, builds a hypothesis from a template, and normalises the entailment probabilities** — that is the entire mechanism, written out. Which tells you how to improve it, and it is not the model: **the hypothesis template is a prompt.** *“This example is about travel”* scores 0.9438, and a template matching how your labels are actually phrased will score differently on the same text.", "cols": 3, "nodes": [{"id": "l", "label": "Each label -> a hypothesis", "sub": "'This example is about {label}'", "tone": "violet"}, {"id": "n", "label": "An NLI model scores entailment", "sub": "bart-large-mnli", "tone": "good"}, {"id": "s", "label": "Normalise across the labels", "sub": "travel 0.9438, sports 0.0205", "tone": "good"}, {"id": "t", "label": "So the template is a prompt", "sub": "and the tunable part", "tone": "violet"}, {"id": "m", "label": "Not the model", "sub": "which is where people tune first", "tone": "teal"}], "edges": [["l", "n"], ["n", "s"], ["s", "t"], ["t", "m"]], "t": "diagram", "id": "dg-3_8-03-2"},










    /* program:2 */ { t: "code", lang: "python", title: "Zero-shot classification, written out (executed)", code: `for topic in ("travel", "sports", "cooking"):
    h = f"This example is about {topic}."
    print(f"{h:34s}entailment {nli('I want to book a flight to Paris', h)['ENTAILMENT']:.4f}")`,
      out: `This example is about travel.     entailment 0.9438
This example is about sports.     entailment 0.0205
This example is about cooking.    entailment 0.0033` } /* end program:2 */,

    { t: "p", text: "This is the zero-shot pipeline from lesson 3.3, written out. There is no separate zero-shot model — `facebook/bart-large-mnli` is an NLI model, and the pipeline loops over candidate labels, builds a hypothesis from a template, and normalises the entailment probabilities. Knowing that tells you how to improve it: the hypothesis template is a prompt you can tune. *This example is about travel* works less well for some label sets than *This text describes a travel-related request*, and trying a few templates is the cheapest accuracy gain available." },

    { t: "h2", n: "04", text: "Text augmentation", id: "augmentation" },

    {"kind": "trace", "title": "Synonym replacement produced \"The divine service at this restaurant\"", "caption": "**The premise is that a label-preserving transformation produces a valid new example, and the whole difficulty is whether it actually does.** Here is what WordNet synonym replacement produced: **`service` became `divine service`, `product` became `Cartesian product`, and `minute` became `min`.** The first four methods in the table are easy in a way that hides the problem: other senses of a word leak in, and the output is training data the model then learns from.", "left": "original", "codeW": 210, "vars": ["augmented", "what leaked"], "steps": [{"code": "every minute", "state": ["'every min'", "an odd register"]}, {"code": "The service", "state": ["'The divine service'", "a church service"], "changed": [0, 1], "tone": "crit"}, {"code": "this product", "state": ["'this Cartesian product'", "a term from mathematics"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-3_8-04-3"},










    { t: "p", text: "Augmentation generates additional training examples from existing ones. The premise is that a transformation preserving the label produces a valid new example — and the whole difficulty is in whether it actually does." },

    { t: "table",
      head: ["Method", "What it does", "Risk"],
      rows: [
        ["Synonym replacement", "Swap words for WordNet synonyms", "High. Senses and proper nouns leak in, as below."],
        ["Random insertion", "Insert a synonym of a random word at a random position", "Moderate. Produces ungrammatical text the model then learns from."],
        ["Random swap", "Exchange two words' positions", "High for anything order-sensitive; destroys NER offsets outright."],
        ["Random deletion", "Drop words with probability p", "Catastrophic if you delete the word carrying the label."],
        ["Back-translation", "Translate out and back to paraphrase", "Low, and the highest quality — but see lesson 2.7 on idioms."],
        ["Contextual insertion", "Use a masked LM to fill new positions", "Low. Fluent and in-distribution, at the cost of a forward pass."]
      ] },

    { t: "p", text: "The first four are EDA — Easy Data Augmentation — and they are easy in exactly the way that hides the problem. Here is what synonym replacement actually produced:" },

    /* program:3 */ { t: "code", lang: "python", title: "Synonym replacement with no checks (executed)", code: `import random
from nltk import pos_tag, word_tokenize
from nltk.corpus import wordnet, stopwords
stop = set(stopwords.words("english"))
def synonym_replace(sentence, n=2, seed=0):
    rng = random.Random(seed); words = word_tokenize(sentence)
    spots = [i for i, w in enumerate(words) if w.lower() not in stop and wordnet.synsets(w)]
    for i in rng.sample(spots, min(n, len(spots))):
        options = sorted({l.name().replace("_", " ") for s in wordnet.synsets(words[i]) for l in s.lemmas()} - {words[i]})
        if options: words[i] = rng.choice(options)
    return " ".join(words)
originals = ["The movie was absolutely terrible and I hated every minute", "The service at this restaurant was excellent",
             "I would not recommend this product to anyone"]
augmented = [(s, synonym_replace(s, seed=k)) for s in originals for k in (1, 2, 3)]
for s, a in augmented: print(a)`,
      out: `The movie was dead terrible and I hated every minute
The flick was absolutely terrible and I hated every min
The movie was utterly terrible and I hated every minute
The divine service at this restaurant was fantabulous
The Service at this restaurant was first-class
The help at this restaurant was splendid
I would not commend this Cartesian product to anyone
I would not advocate this mathematical product to anyone
I would not commend this production to anyone` } /* end program:3 */,

    { t: "callout", kind: "crit", title: "WordNet does not know which sense you meant",
      body: [{ t: "p", text: "*service* became **divine service**, a church service, and *product* became **Cartesian product**, a term from set theory. This is the same polysemy that lessons 1.6 and 3.6 measured, arriving as a data-corruption bug: WordNet lists 18 senses for *bank*, and a synonym-replacement routine picks among all of them with no idea which is in play. Feed these into training with the original labels and you teach the model that church services carry restaurant sentiment." }] },

    { t: "h2", n: "05", text: "Validating augmentation with NLI", id: "validating" },

    { t: "p", text: "The fix is not a better synonym heuristic. It is to stop trusting the transformation and check it — the original entails the augmentation, or the augmentation is discarded." },

    /* program:4 */ { t: "code", lang: "python", title: "Keep only what the original entails (executed)", code: `kept = 0
for s, a in augmented:
    v = verdict(s, a); keep = v.startswith("ENTAILMENT"); kept += keep
    print(f"{'keep   ' if keep else 'discard'} {v}  {a}")
print(f"{kept} of {len(augmented)} kept")`,
      out: `keep    ENTAILMENT    0.990  The movie was dead terrible and I hated every minute
keep    ENTAILMENT    0.989  The flick was absolutely terrible and I hated every min
keep    ENTAILMENT    0.989  The movie was utterly terrible and I hated every minute
keep    ENTAILMENT    0.878  The divine service at this restaurant was fantabulous
keep    ENTAILMENT    0.981  The Service at this restaurant was first-class
keep    ENTAILMENT    0.979  The help at this restaurant was splendid
discard NEUTRAL       0.996  I would not commend this Cartesian product to anyone
discard NEUTRAL       0.997  I would not advocate this mathematical product to anyone
keep    ENTAILMENT    0.973  I would not commend this production to anyone
7 of 9 kept` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "The filter caught two of three corruptions",
      body: [{ t: "p", text: "Seven of nine sentences were kept. Both mathematical products were rejected as NEUTRAL at above 0.99. But *The divine service at this restaurant was fantabulous* was accepted, at 0.878, because the model read it as an odd way to praise the service. It is also the lowest score among the kept sentences, so a threshold of 0.95 would have removed it. The pipeline becomes: generate liberally, filter on entailment with a threshold, and read a sample. You get fewer examples than you generated and far fewer bad ones, at the cost of one forward pass per candidate." }] },

    { t: "diagram", kind: "flow", title: "Augment, then verify", cols: 3,
      nodes: [
        { id: "o", text: "Original labelled example", tone: "accent" },
        { id: "g", text: "Generate candidates liberally", tone: "violet" },
        { id: "n", text: "NLI: does the original entail it?", tone: "violet" },
        { id: "k", text: "Entailed: keep with the original label", tone: "good" },
        { id: "d", text: "Neutral or contradiction: discard", tone: "crit" },
        { id: "t", text: "Train on originals plus survivors", tone: "good" }
      ],
      edges: [["o","g"],["g","n"],["n","k"],["n","d"],["k","t"],["o","t"]] },

    { t: "h2", n: "06", text: "Which augmentation for which task", id: "which" },

    {"kind": "trace", "title": "Five tasks, and what is unsafe is decided by where the label lives", "caption": "The rule behind every row: **ask what the label is attached to.** Topic is carried redundantly across many words, so deletion is fine. **Sentiment often rests on one word — delete *terrible* and the label is now wrong.** NER's label **is** the span offsets, so any reordering invalidates every annotation. **And for NLI the label is the relation between two sentences, so changing the hypothesis changes the label by definition.** QA is the same shape: the answer is a span with character offsets into the context.", "left": "task", "codeW": 150, "vars": ["safe", "unsafe", "because the label is"], "steps": [{"code": "Topic classification", "state": ["deletion, synonym, back-translation", "-", "spread over many words"], "tone": "good"}, {"code": "Sentiment", "state": ["back-translation, contextual insertion", "deletion, naive synonym", "often one word"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "NER", "state": ["entity substitution from a gazetteer", "swap, deletion, synonym", "the span offsets"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "NLI / paraphrase", "state": ["back-translation on the premise", "anything on the hypothesis", "the relation itself"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "QA", "state": ["paraphrasing the question", "anything touching the context", "offsets into the context"], "changed": [0, 1, 2], "tone": "crit"}], "t": "diagram", "id": "dg-3_8-06-4"},










    { t: "table",
      head: ["Task", "Safe", "Unsafe", "Why"],
      rows: [
        ["Topic classification", "Deletion, synonym, back-translation", "—", "Topic is carried redundantly across many words; losing one rarely changes it."],
        ["Sentiment", "Back-translation, contextual insertion", "Deletion, naive synonym", "The label often rests on one word. Delete *terrible* and the label is now wrong."],
        ["NER", "Entity substitution from a gazetteer", "Swap, deletion, synonym", "Span offsets are part of the label; any reordering invalidates every annotation."],
        ["NLI and paraphrase", "Back-translation on the premise", "Anything on the hypothesis", "The label *is* the relation between the two sentences; changing one changes it."],
        ["QA", "Paraphrasing the question", "Anything touching the context", "The answer is a span with character offsets into the context."]
      ] },

    { t: "callout", kind: "tradeoff", title: "Augmentation is a small-data technique",
      body: [{ t: "p", text: "The honest framing: EDA-style augmentation gives meaningful gains at a few hundred examples per class and approximately nothing at tens of thousands, where the model has already seen the variation you are synthesising. Before reaching for it, check whether you have a data *quantity* problem at all — if the failures are concentrated in one class or one input type, targeted collection beats augmentation decisively. And if you do augment, hold the validation and test sets **pristine**: augmenting them inflates your metrics and measures your transformation rather than your model." }] },

    { t: "code", lang: "python", title: "Augmentation at three levels: characters, words, the whole sentence",
      code: "import random, torch\nfrom transformers import AutoTokenizer, AutoModelForMaskedLM, MarianMTModel, MarianTokenizer\n\ntext = \"The delivery arrived two days late and the box was damaged.\"\n\n# CHARACTER LEVEL: swap a letter for a neighbour on the keyboard. The label is safe,\n# and it suits input that people type.\nNEAR = {\"a\": \"qs\", \"e\": \"wr\", \"i\": \"uo\", \"o\": \"ip\", \"r\": \"et\", \"t\": \"ry\", \"s\": \"ad\", \"d\": \"sf\", \"l\": \"k\", \"n\": \"bm\"}\ndef typos(s, p=0.15, seed=4):\n    rng = random.Random(seed)\n    return \"\".join(rng.choice(NEAR[c]) if c in NEAR and rng.random() < p else c for c in s)\n\n# WORD LEVEL: hide one word and let a masked language model fill it. Fluent, but it\n# chooses words that fit the sentence, not words that keep its meaning.\nmlm_tok, mlm = AutoTokenizer.from_pretrained(\"bert-base-uncased\"), AutoModelForMaskedLM.from_pretrained(\"bert-base-uncased\").eval()\ndef fill(s, word, k=3):\n    enc = mlm_tok(s.replace(word, \"[MASK]\"), return_tensors=\"pt\")\n    with torch.no_grad(): logits = mlm(**enc).logits[enc[\"input_ids\"] == mlm_tok.mask_token_id][0]\n    return [mlm_tok.decode([i]).strip() for i in logits.topk(k).indices]\n\n# SENTENCE LEVEL: translate to French and back. The whole sentence is rewritten by\n# models trained to preserve meaning.\ndef translate(s, pair):\n    t, m = MarianTokenizer.from_pretrained(f\"Helsinki-NLP/opus-mt-{pair}\"), MarianMTModel.from_pretrained(f\"Helsinki-NLP/opus-mt-{pair}\").eval()\n    return t.decode(m.generate(**t(s, return_tensors=\"pt\"))[0], skip_special_tokens=True)\n\nprint(\"typos           \", typos(text))\nprint(\"masked 'late'   \", fill(text, \"late\"))\nprint(\"masked 'damaged'\", fill(text, \"damaged\"))\nprint(\"back-translated \", translate(translate(text, \"en-fr\"), \"fr-en\"))", out: `typos            The fekivery arrives twp days late snd the bpx wss damaged.
masked 'late'    ['later', 'earlier', 'after']
masked 'damaged' ['empty', 'opened', 'sold']
back-translated  Delivery arrived two days late and the box was damaged.`,
      caption: "**Character-level augmentation is label-safe and word-level is not** — a WordNet synonym substituted into \u201carrived two days late\u201d can soften the very word the sentiment label depends on, and the augmented row keeps the original label regardless. Back-translation is the safest of the word-level family because it rewrites the whole sentence under a meaning-preserving objective instead of swapping individual tokens." },
    { t: "p", text: "**Two rules make augmentation safe rather than merely plausible: augment the training split only, and inspect a sample before trusting the pipeline.** Augmenting before the split puts near-duplicates of the same sentence on both sides of it, which inflates the validation score exactly as a duplicate row would — and reading twenty augmented examples takes a minute and catches the inverted labels no metric will show you." },

    { t: "callout", kind: "trap", title: "Augmenting with unchecked synonym replacement",

      body: [

        { t: "p", text: "WordNet synonyms include unrelated senses, so augmented sentences can change meaning and still carry the original label, adding noise to training." },

        { t: "p", text: "Keep augmented sentences only when an NLI model judges them entailed by the original." }

      ] },


    { t: "disclose", summary: "docs.py: the six passages this exercise's solution reads", tag: "data", body: [{ t: "code", lang: "python", title: "docs.py", code: `DOCS = [
    "The city council approved a new budget on Tuesday. The plan raises spending on public transport by 12 percent. "
    "Bus routes in the northern districts will run every ten minutes at peak times. Two council members voted against the plan. "
    "They said the money should go to road repairs first. The new timetable starts in September.",
    "Researchers at the university tested a battery that charges in six minutes. The cell uses a silicon anode instead of graphite. "
    "After 800 cycles it kept 91 percent of its capacity. The team warned that manufacturing costs remain high. "
    "Several carmakers have asked for samples. Commercial production is not expected before 2028.",
    "Our support team received 4,200 tickets in June, up from 3,100 in May. Most of the increase came from password reset requests after the login change. "
    "Average first response time rose to nine hours. Two new agents start next week. "
    "We will also add a self-service reset link to the help page. The goal is to bring response time under four hours by August.",
    "Heavy rain in April delayed planting across the region. Farmers said the wheat crop could be a fifth smaller than last year. "
    "Maize was planted later and has suffered less. Grain prices rose by eight percent in two weeks. "
    "The farming union has asked the government for emergency loans. A decision is expected before the end of the month.",
    "The city museum reopened on Saturday after a two-year renovation. Visitors can now see the restored ceiling of the main hall, painted in 1874. "
    "A new gallery displays textiles from West Africa. Entry is free on the first Sunday of every month. "
    "The museum expects 300,000 visitors this year. The cafe will open in the spring.",
    "The software update fixes a memory leak in the export module. Large reports no longer crash the application after an hour of use. "
    "The update also adds a dark mode. Support for the old file format ends in December. "
    "Users should back up their projects before they install it. The next release is planned for March.",
]` }] },

    { t: "exercise", kind: "Challenge", title: "Build a verified augmentation pipeline", difficulty: "stretch", minutes: 50,
      requirements: [
        "Run synonym replacement over 100 of your own sentences and count how many survive an entailment filter.",
        "Inspect twenty discarded ones and classify why each failed — wrong sense, proper noun, broken grammar.",
        "Compare back-translation against synonym replacement on survival rate and on downstream accuracy.",
        "Use NLI to check a summarisation model's output, and report the fraction of sentences that are entailed, neutral and contradicted.",
        "Train with 10x augmentation at 200, 2,000 and 20,000 examples per class. Plot the gain and find where it vanishes."
      ],
      hint: "Use the entailment probability in both directions, original → augmented and augmented → original, and keep the minimum. A one-way check passes augmentations that add or lose information.",
      solution: {
        lang: "python", title: "verified_augmentation.py",
        code: `import os, random, re, collections
import torch
from nltk.corpus import wordnet as wn
from nltk import pos_tag, word_tokenize
from transformers import AutoTokenizer, AutoModelForSequenceClassification, MarianMTModel, MarianTokenizer
from docs import DOCS                 # the six passages above, saved as docs.py
random.seed(0)

nli_tok = AutoTokenizer.from_pretrained("roberta-large-mnli")
nli = AutoModelForSequenceClassification.from_pretrained("roberta-large-mnli").eval()
LABELS = ["contradiction", "neutral", "entailment"]
def nli_label(premise, hyp):
    with torch.no_grad():
        p = nli(**nli_tok(premise, hyp, return_tensors="pt", truncation=True)).logits.softmax(-1)[0]
    return LABELS[int(p.argmax())], float(p.max())

sents = [s for d in DOCS for s in re.split(r"(?<=\\.)\\s+", d)][:30]

# 1-2. Synonym replacement, filtered by bidirectional entailment, with reasons for failures.
def synonym_swap(s):
    toks = word_tokenize(s); tagged = pos_tag(toks)
    idx = [i for i, (w, p) in enumerate(tagged) if p[:2] in ("NN", "JJ", "VB") and len(w) > 3]
    if not idx: return s, None
    i = random.choice(idx)
    syns = [l.name().replace("_", " ") for ss in wn.synsets(toks[i]) for l in ss.lemmas() if l.name().lower() != toks[i].lower()]
    if not syns: return s, None
    new = random.choice(syns); toks[i] = new
    return " ".join(toks).replace(" .", ".").replace(" ,", ","), new

def entail_p(premise, hyp):
    with torch.no_grad():
        return float(nli(**nli_tok(premise, hyp, return_tensors="pt", truncation=True)).logits.softmax(-1)[0, 2])

rows = []
for s in sents:
    a, new = synonym_swap(s)
    if new is not None: rows.append((min(entail_p(s, a), entail_p(a, s)), new, a))
argmax_kept = sum(p > 0.5 for p, _, _ in rows)
strict_kept = sum(p >= 0.9 for p, _, _ in rows)
print(f"synonym replacement, {len(rows)} sentences: {argmax_kept} pass with entailment > 0.5, {strict_kept} with >= 0.9 both ways")
for p, new, a in sorted(rows)[:6]: print(f"  {p:.3f} ({new!r}): {a}")

# 3. Back-translation survival on the same sentences.
def load(n): return MarianTokenizer.from_pretrained(n), MarianMTModel.from_pretrained(n).eval()
(et, em), (ft, fm) = load("Helsinki-NLP/opus-mt-en-fr"), load("Helsinki-NLP/opus-mt-fr-en")
def tr(t, m, xs):
    with torch.no_grad(): return t.batch_decode(m.generate(**t(xs, return_tensors="pt", padding=True)), skip_special_tokens=True)
bt = tr(ft, fm, tr(et, em, sents))
ok = sum(min(entail_p(s, b), entail_p(b, s)) >= 0.9 for s, b in zip(sents, bt))
changed = sum(s != b for s, b in zip(sents, bt))
print(f"\\nback-translation: {ok}/{len(sents)} survive at >= 0.9 both ways; {changed} of them actually changed the text")

# 4. NLI as a faithfulness check on summary sentences.
source = DOCS[5]
summary = ["The update fixes a memory leak in the export module.", "Dark mode is added in this release.",
           "Support for the old file format ends in January.", "The update makes exports twice as fast."]
counts = collections.Counter()
for h in summary:
    lab, p = nli_label(source, h); counts[lab] += 1
    print(f"  {lab:13} {p:.3f}  {h}")
print("summary sentences by label:", dict(counts))
`,
        out: `synonym replacement, 28 sentences: 26 pass with entailment > 0.5, 21 with >= 0.9 both ways
  0.023 ('black lead'): The cell uses a silicon anode instead of black lead.
  0.488 ('grand'): The goal is to bring response time under four hours by grand.
  0.700 ('calendar month'): A decision is expected before the end of the calendar month.
  0.733 ('raise'): The raise union has asked the government for emergency loans.
  0.785 ('biennial'): The city museum reopened on Saturday after a biennial renovation.
  0.815 ('liberal'): Entry is liberal on the first Sunday of every month.

back-translation: 27/30 survive at >= 0.9 both ways; 22 of them actually changed the text
  entailment    0.994  The update fixes a memory leak in the export module.
  entailment    0.993  Dark mode is added in this release.
  contradiction 0.994  Support for the old file format ends in January.
  neutral       0.996  The update makes exports twice as fast.
summary sentences by label: {'entailment': 2, 'contradiction': 1, 'neutral': 1}`,
        notes: [
          { t: "p", text: "Filtering at 0.5 is too weak. 'The raise union has asked the government for emergency loans' passed with 0.733, because *farming* and *raise* share a WordNet entry. The weak filter kept 26 of 28 sentences. Requiring 0.9 in both directions kept 21, and the lowest scores are mostly the broken ones: wrong sense ('silicon anode instead of black lead'), wrong word class ('by grand')." },
          { t: "p", text: "No threshold separates the two kinds cleanly. 'The end of the calendar month' is a fine paraphrase and scored only 0.700, below the broken 'raise union'. Sample and read the survivors as well as the rejects." },
          { t: "p", text: "Back-translation changed 22 of 30 sentences and 27 survived the strict filter. That is a better survival rate than WordNet synonyms, because the translation model chooses words in context. As a faithfulness check, NLI separated all four summary sentences correctly: two entailed, a wrong date as contradiction, and an invented speed claim as neutral. The 10x augmentation scaling experiment needs a training set and several fine-tuning runs, so it is not run here." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: augmented training data that taught nonsense",
      body: [
        { t: "p", text: "**Symptom.** Adding synonym-augmented reviews to training lowered the sentiment model's accuracy." },
        { t: "p", text: "**Mechanism.** WordNet synonym replacement produced sentences such as 'The divine service at this restaurant was fantabulous'. Many augmented examples no longer meant what their labels said." },
        { t: "p", text: "**Fix.** Augmented sentences are kept only if an NLI model judges them to be entailed by the original, and the model is evaluated with and without augmentation." }
      ] }
  ],

  takeaways: [
    "NLI classifies a premise-hypothesis pair as entailment, contradiction or neutral; neutral is the class that makes it useful.",
    "As a faithfulness checker it got five of five: faithful sentences ENTAILMENT at 0.977+, a contradicted one CONTRADICTION 0.989, a fabricated forecast NEUTRAL 0.997.",
    "Contradiction is an urgent bug, neutral is a hallucination, entailment is safe — a distinction ROUGE and BERTScore cannot make at all.",
    "Zero-shot classification is an NLI model looped over label templates; the template is a tunable prompt.",
    "Naive synonym replacement produced 'divine service' for 'service' and 'Cartesian product' for 'product': WordNet lists every sense of a word, and the method cannot tell them apart.",
    "An NLI filter rejected two of the three corrupted sentences and accepted one at 0.878; use a threshold near 0.95 and still read a sample.",
    "Generate liberally, then filter on entailment: fewer valid examples beat more examples of unknown quality.",
    "Deletion destroys sentiment labels, swapping destroys NER offsets, and augmentation stops helping once you have tens of thousands of examples per class.",
    "Never augment the validation or test set."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why is 'neutral' the most useful NLI class in practice?",
      options: ["It is the most common class in practice", "Most hallucinations are unsupported additions", "It is the easiest of the classes to predict", "It indicates that the model has low confidence"],
      answer: 1,
      why: "A fabricated forecast — 'The company expects 6 million next quarter' — scored NEUTRAL at 0.997 against a source that says nothing about forecasts. It is not contradicted, and it is not supported. A binary true/false classifier collapses that into 'not false', which is exactly the wrong answer for a faithfulness check." },
    { stem: "How does NLI catch what ROUGE and BERTScore cannot?",
      options: ["It is simply more accurate than both", "It checks support, not textual overlap", "It runs a much larger model underneath", "It does not; the three are equivalent"],
      answer: 1,
      why: "Overlap metrics score similarity of form. A hallucinated sentence built from words present in the source scores well on both. NLI asks a different question — does the premise force the hypothesis — so it separated a contradicted sentence (0.989) from a fabricated one (0.997 neutral) from three faithful ones (0.977+)." },
    { stem: "Why did synonym replacement produce 'divine service' in a restaurant review?",
      options: ["A bug in NLTK's synonym lookup code", "A proper-noun synset; the sense is unknown", "The sentence was tokenised incorrectly", "The random seed happened to be unlucky"],
      answer: 1,
      why: "It is the polysemy problem from lessons 1.6 and 3.6 arriving as data corruption. WordNet lists every sense of a word, and a replacement routine samples among them blindly. 'product' became 'Cartesian product' the same way. Training on these with the original labels teaches the model falsehoods." },
    { stem: "What is the right way to use augmentation you cannot fully trust?",
      options: ["Use a smaller replacement probability", "Generate freely, then keep only entailed text", "Augment the test set too, for consistency", "Use back-translation and nothing else"],
      answer: 1,
      why: "The filter rejected both 'mathematical product' sentences and would have rejected the 'divine service' one with a threshold of 0.95. One forward pass per candidate costs little next to training on poisoned data, and fewer verified examples beat more of unknown quality. The test set is never augmented." }
  ] },

  interview: { title: "Interview", sub: "NLI and data augmentation", questions: [
    { level: "Core", q: "What is natural language inference and what would you use it for?",
      strong: "Three-way premise-hypothesis classification; in practice its main value is as a faithfulness checker and zero-shot classifier.",
      answer: [{ t: "p", text: "It classifies a premise-hypothesis pair as entailment, contradiction or neutral. As a benchmark it's a measure of language understanding, but what makes it valuable in production is that it's a reusable *tool*. The main use I'd reach for is hallucination detection: treat the source document as the premise and each generated sentence as the hypothesis, and anything not entailed gets flagged. I ran this on a summarisation case and it got five of five — three faithful sentences at 0.977 entailment and above, a sentence saying revenue fell when it rose as contradiction at 0.989, and a fabricated forward-looking claim as neutral at 0.997. That three-way split is operationally useful in a way a binary check isn't: contradiction is an urgent bug, neutral is a hallucination, and only entailment is safe unreviewed. It's also what closes the gap that ROUGE and BERTScore leave — both are blind to hallucination because they measure overlap of form. The second use is zero-shot classification, which is literally an NLI model looped over hypothesis templates. And the third is validating augmented training data." }] },
    { level: "Core", q: "When does text augmentation help, and when does it hurt?",
      strong: "Helps at a few hundred examples per class; hurts whenever the transformation silently changes the label.",
      answer: [{ t: "p", text: "It helps when you are genuinely short of data, a few hundred examples per class, and the gains fade by tens of thousands, where the model has already seen the variation you are synthesising. It hurts whenever the transformation changes the label without telling you, and that is more common than people assume. I ran WordNet synonym replacement on three sentences, three times each, and a third of the results were corrupted: 'service' in a restaurant review became 'divine service', and 'product' became 'Cartesian product'. WordNet lists every sense, and the method has no idea which one is in play. Train on those with the original sentiment labels and you are teaching falsehoods. The task matters too: random deletion is usually fine for topic classification, where the signal is spread across many words, and catastrophic for sentiment, where deleting one word like 'terrible' changes the label. Word swapping destroys NER because span offsets are part of the annotation. So my approach is: check whether it is a data-quantity problem first, because targeted collection beats augmentation when failures are concentrated; prefer back-translation; filter the results with an entailment model and read a sample, because the filter misses some; and never augment the validation or test set." }] },
    { level: "Senior", q: "How would you build a hallucination detector for a summarisation system?",
      strong: "Sentence-level NLI against the source, with the three classes routed differently.",
      answer: [{ t: "p", text: "Split the generated summary into sentences and run each one as a hypothesis against the source document as premise, using an MNLI-trained model — MNLI rather than SNLI because the genre diversity transfers better to real documents. Then route by class rather than thresholding a single score, because the three classes mean different things operationally. Contradiction is the urgent case: the summary asserts something the source denies, and that's a bug worth alerting on. Neutral is the common hallucination — a plausible claim the source simply doesn't support, like a forward-looking statement in a report about past results — and those get flagged for review or dropped. Only entailment ships unreviewed. In my measurements that separation was clean: faithful sentences at 0.977 and above, a contradiction at 0.989, a fabricated forecast at 0.997 neutral. There are two practical complications. First, long sources exceed the model's context, so you need to retrieve the relevant passage per claim rather than passing the whole document — which makes this a retrieval problem too, and a retrieval miss looks exactly like a hallucination. Second, the entailment threshold is a product decision, same as the abstention threshold in QA: it trades false alarms against missed hallucinations, and the right point depends on whether a reviewer is in the loop. I'd also report the entailment rate as a headline metric alongside ROUGE, because it measures the thing ROUGE structurally cannot." }] }
  ] }
});
