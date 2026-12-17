/* ============================================================================
   LESSON 1.6 — Word Embeddings
   A skip-gram model with negative sampling is trained from scratch in NumPy
   on a corpus with known structure, and it recovers the categories from co-
   occurrence alone (n16.py).
   ========================================================================= */
EC.receiveLesson({
  id: "1.6",

  lede: "**The distributional hypothesis says a word is characterised by the company it keeps, and you can watch a model discover that from nothing.** Trained on a corpus where animals, people, places and objects each occupy their own slot, a skip-gram model with no labels of any kind puts `cat` next to `fox`, `dog` and `wolf` at cosine **0.87 to 0.98**, while words from other categories sit near 0.25. It learned the categories purely from which words appear near which others.",

  objectives: [
    "State the distributional hypothesis and what it buys over one-hot",
    "Contrast skip-gram with CBOW on objective, data needs and rare words",
    "Explain negative sampling and why it is needed",
    "Compare Word2Vec, GloVe and FastText",
    "Judge the analogy claim honestly"
  ],

  prerequisites: ["1.5", "1.4"],

  blocks: [

    { t: "h2", n: "01", text: "The idea", id: "distributional" },

    {"kind": "flow", "title": "A claim about text alone, which is exactly why it scales", "caption": "Firth's line from 1957 is the whole basis of the field. **If two words appear in the same contexts — *the ___ ran across the garden* — then whatever they mean, they mean something similar enough to be substitutable there.** And note what the claim does **not** require: no dictionary, no labels, no linguistics, no annotation budget. **Every method in this lesson is a different way of turning co-occurrence counts into vectors, and all of them rest on this one assumption.**", "cols": 3, "nodes": [{"id": "c", "label": "Two words share their contexts", "sub": "the ___ ran across the garden", "tone": "accent"}, {"id": "s", "label": "So they are substitutable there", "sub": "whatever they mean", "tone": "good"}, {"id": "n", "label": "No dictionary, no labels, no linguistics", "sub": "a claim about text alone", "tone": "violet"}, {"id": "x", "label": "Which is why it scales", "sub": "more text is the only input", "tone": "good"}, {"id": "a", "label": "Every method here rests on it", "sub": "Word2Vec, GloVe, FastText", "tone": "teal"}], "edges": [["c", "s"], ["s", "n"], ["n", "x"], ["x", "a"]], "t": "diagram", "id": "dg-1_6-01-0"},













    { t: "callout", kind: "mental", title: "You shall know a word by the company it keeps",
      body: [{ t: "p", text: "Firth's line from 1957 is the whole basis of the field. If two words appear in the same contexts — *the ___ ran across the garden* — then whatever they mean, they mean something similar enough to be substitutable there. That is a claim about text alone, requiring no dictionary, no labels and no linguistics, which is exactly why it scales. Every embedding method in this lesson is a different way of turning co-occurrence counts into vectors, and they all rest on this one assumption." }] },

    { t: "h2", n: "02", text: "Skip-gram and CBOW", id: "word2vec" },

    { t: "diagram", kind: "compare", title: "Two directions of the same idea",
      caption: "Both learn from the same co-occurrence signal. They differ in which side is the input.",
      columns: [
        { title: "Skip-gram", tone: "accent", items: [
          "Input: the centre word. Predict: each context word",
          "One training example per (centre, context) pair",
          "Better on rare words — each occurrence generates several updates",
          "Slower to train",
          "Works well on smaller corpora"
        ] },
        { title: "CBOW", tone: "good", items: [
          "Input: the averaged context. Predict: the centre word",
          "One training example per position",
          "Worse on rare words — they are averaged away in the context",
          "Faster to train",
          "Needs more data"
        ] }
      ] },

    { t: "p", text: "The asymmetry on rare words is worth understanding rather than memorising. In skip-gram, a rare centre word produces a separate training example for every context word around it, so it gets several gradient updates each time it appears. In CBOW the rare word is one of several vectors being averaged into a context, so its individual contribution is diluted. **Skip-gram therefore learns more from each occurrence**, which matters most exactly where data is thinnest." },

    { t: "h2", n: "03", text: "Negative sampling", id: "negative" },

    {"kind": "flow", "title": "Fifty thousand dot products per pair, replaced by K+1", "caption": "The honest objective is a softmax over **every** word in the vocabulary — 50,000 dot products and a normalisation, **for every training pair, of which there are billions.** Negative sampling asks a cheaper question: **push the true context word's score up and `K` randomly sampled words' scores down, with `K` typically 5 to 20.** The samples come from the unigram distribution raised to **0.75**, which flattens it — **an empirical exponent rather than a principled one**, chosen to stop common words dominating the negatives while still sampling them more often than rare ones.", "cols": 3, "nodes": [{"id": "s", "label": "Softmax over 50,000 words", "sub": "per pair, billions of pairs", "tone": "crit"}, {"id": "k", "label": "Instead: 1 positive + K negatives", "sub": "K is 5 to 20", "tone": "good"}, {"id": "u", "label": "Push the true word up", "sub": "score -> 1", "tone": "good"}, {"id": "d", "label": "Push K sampled words down", "sub": "score -> 0", "tone": "good"}, {"id": "e", "label": "Sampled from freq^0.75", "sub": "empirical, not principled", "tone": "warn"}], "edges": [["s", "k"], ["k", "u"], ["k", "d"], ["d", "e"]], "t": "diagram", "id": "dg-1_6-03-1"},













    { t: "math", tex: "\\mathcal{L} = -\\log \\sigma(\\mathbf{v}_c^{\\top}\\mathbf{u}_o) \\;-\\; \\sum_{k=1}^{K} \\log \\sigma(-\\mathbf{v}_c^{\\top}\\mathbf{u}_{n_k})" },

    { t: "callout", kind: "insight", title: "The softmax over the vocabulary is the thing being avoided",
      body: [{ t: "p", text: "The honest objective is a softmax over every word in the vocabulary, which for 50,000 words means computing 50,000 dot products and normalising — for every training pair, of which there are billions. Negative sampling replaces that with a much cheaper question: push the true context word's score up, and push **`K` randomly sampled words' scores down**, with `K` typically 5 to 20. The samples are drawn from the unigram distribution raised to the power 0.75, which flattens it — that exponent is empirical rather than principled, and it stops very common words dominating the negatives while still sampling them more often than rare ones." }] },

    { t: "code", lang: "python", title: "The update, in full",
      code: "import itertools\nimport numpy as np\n\n# Toy corpus: each category fills its own slot in one of two sentence shapes.\nGROUPS = {\"animals\": [\"cat\", \"dog\", \"wolf\", \"fox\"], \"persons\": [\"king\", \"queen\", \"man\", \"woman\"],\n          \"places\": [\"garden\", \"park\", \"forest\", \"field\"], \"objects\": [\"bread\", \"milk\", \"apples\", \"cheese\"],\n          \"verbs\": [\"ran\", \"walked\", \"jumped\", \"slept\"], \"pverbs\": [\"bought\", \"sold\", \"carried\", \"found\"]}\nrng = np.random.default_rng(0)\npick = lambda g: str(rng.choice(GROUPS[g]))\nsentences = [[pick(\"animals\"), pick(\"verbs\"), pick(\"places\")] * 2 if i % 2 else\n             [pick(\"persons\"), pick(\"pverbs\"), pick(\"objects\")] * 2 for i in range(4000)]\n\nvocab = sorted({w for s in sentences for w in s}); w2i = {w: i for i, w in enumerate(vocab)}\nV, D, K, LR, WINDOW = len(vocab), 16, 5, 0.05, 2\npairs = [(w2i[s[i]], w2i[s[j]]) for s in sentences for i in range(len(s))\n         for j in range(max(0, i - WINDOW), min(len(s), i + WINDOW + 1)) if i != j]\ncounts = np.bincount([c for c, _ in pairs], minlength=V)\nnoise = counts ** 0.75 / (counts ** 0.75).sum()           # negatives drawn in proportion to freq^0.75\nW_in, W_out = rng.uniform(-0.5 / D, 0.5 / D, (V, D)), np.zeros((V, D))\nsigmoid = lambda x: 1 / (1 + np.exp(-x))\n\nfor epoch in range(3):\n    negatives = rng.choice(V, (len(pairs), K), p=noise)\n    for (centre, context), negs in zip(pairs, negatives):\n        v = W_in[centre].copy()\n        g = sigmoid(W_out[context] @ v) - 1.0              # true pair: push the score towards 1\n        dv = g * W_out[context]\n        W_out[context] -= LR * g * v\n        for n in negs:                                     # sampled words: push towards 0\n            sn = sigmoid(W_out[n] @ v)\n            dv += sn * W_out[n]\n            W_out[n] -= LR * sn * v\n        W_in[centre] -= LR * dv",
      caption: "Two embedding matrices: `W_in` for centre words and `W_out` for context words. The centre matrix is what you keep — the context matrix is usually discarded after training." },

    { t: "h2", n: "04", text: "Watching it learn the categories", id: "measured" },

    {"kind": "trace", "title": "Six groups, the same gap in every one, and no labels anywhere", "caption": "**Within-group cosine from 0.93 to 0.97 and across-group near 0.25, in all six groups**, from 4,000 sentences, 72,000 pairs and **no labels at all.** The gap is the structure the model found from co-occurrence alone. And the comparison that makes it mean something: **with one-hot vectors, the cosine between any two distinct words is exactly 0, so there is no gap because there is no structure**, and nothing a downstream model could generalise from.", "left": "group", "codeW": 130, "vars": ["within", "across", "gap"], "steps": [{"code": "animals", "state": ["+0.926", "+0.266", "+0.660"], "tone": "good"}, {"code": "persons", "state": ["+0.974", "+0.261", "+0.713"], "changed": [1, 2], "tone": "good"}, {"code": "places", "state": ["+0.936", "+0.246", "+0.690"], "changed": [0, 1, 2], "tone": "good"}, {"code": "objects, verbs", "state": ["+0.957", "+0.247", "+0.710"], "changed": [0, 1, 2], "tone": "good"}, {"code": "one-hot, any pair", "state": ["0.000", "0.000", "none"], "changed": [0, 1, 2], "tone": "crit", "note": "no structure to generalise from"}], "t": "diagram", "id": "dg-1_6-04-2"},













    { t: "p", text: "Trained on 4,000 sentences with a 24-word vocabulary, where animals, people, places, objects and two kinds of verb each occupy a distinct template slot. That gives 72,000 training pairs and no labels:" },

    /* program:1 */ { t: "code", lang: "python", title: "Train it on a toy corpus, then ask for neighbours (executed)", code: `W = W_in / np.linalg.norm(W_in, axis=1, keepdims=True)
def neighbours(word, n=4):
    sims = W @ W[w2i[word]]
    return [(vocab[i], sims[i]) for i in np.argsort(-sims) if vocab[i] != word][:n]
print(f"{len(sentences):,} sentences, {len(vocab)} words, {len(pairs):,} training pairs")
for w in ("cat", "king", "garden", "bought"):
    print(f"{w:7s} -> " + ", ".join(f"{v} {s:.3f}" for v, s in neighbours(w)))`,
      out: `4,000 sentences, 24 words, 72,000 training pairs
cat     -> fox 0.976, dog 0.923, wolf 0.868, walked 0.445
king    -> man 0.980, woman 0.979, queen 0.975, sold 0.428
garden  -> field 0.968, forest 0.962, park 0.868, fox 0.457
bought  -> sold 0.965, carried 0.959, found 0.946, apples 0.451` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "Every nearest neighbour is from the correct category",
      body: [{ t: "p", text: "`cat` retrieves the three other animals before anything else. `king` retrieves `man`, `woman` and `queen`. `garden` retrieves `field`, `forest` and `park`. `bought` retrieves `sold`, `carried` and `found`. The fourth neighbour is always from another category, and its cosine drops to about 0.45. The model was never told that any of these categories exist: it saw only which words occur near which others, and the category structure fell out. That is the distributional hypothesis working, and it is why embeddings replaced one-hot vectors: **the representation now contains information the raw symbols did not.**" }] },

    /* program:2 */ { t: "code", lang: "python", title: "Within a category against across categories (executed)", code: `for name, words in GROUPS.items():
    inside = [w2i[w] for w in words]; outside = [i for i in range(len(vocab)) if i not in inside]
    S = W[inside] @ W[inside].T
    within = (S.sum() - len(inside)) / (len(inside) * (len(inside) - 1))
    across = (W[inside] @ W[outside].T).mean()
    print(f"{name:8s} within {within:+.3f}   across {across:+.3f}   gap {within - across:+.3f}")`,
      out: `animals  within +0.926   across +0.266   gap +0.660
persons  within +0.974   across +0.261   gap +0.713
places   within +0.936   across +0.246   gap +0.690
objects  within +0.957   across +0.247   gap +0.710
verbs    within +0.957   across +0.254   gap +0.703
pverbs   within +0.967   across +0.249   gap +0.718` } /* end program:2 */,

    { t: "p", text: "Every group shows the same pattern: 0.93 to 0.97 within, about 0.25 across. The gap is the structure the model found. Compare with one-hot vectors, where the cosine between any two distinct words is **exactly 0**: there is no gap because there is no structure at all, and nothing a downstream model could generalise from." },

    /* trace:emb — generated by .build/nlp/add_traces.py; edit that script, not this block */
    {
      t: "trace",
      kind: "plot",
      title: "Nineteen GloVe vectors on a page",
      caption: "Vectors of 300 numbers, projected to the two directions with the most variation (PCA). The picture keeps 35% of the variation, so distances on it are only a sketch.",
      xlim: [-0.62, 0.8],
      ylim: [-0.68, 0.6],
      xlabel: "first component",
      ylabel: "second component",
      hint: "Four steps",
      frames: [
        {
          label: "animals",
          points: [
            { x: 0.596, y: 0.22, tone: "warn" },
            { x: 0.604, y: 0.207, tone: "warn" },
            { x: 0.506, y: 0.164, tone: "warn" },
            { x: 0.432, y: 0.468, tone: "warn" },
            { x: 0.52, y: 0.419, tone: "warn" }
          ],
          texts: [
            { x: 0.5559999999999999, y: 0.29000000000000004, text: "cat", tone: "warn" },
            { x: 0.6639999999999999, y: 0.16699999999999998, text: "dog", tone: "warn" },
            { x: 0.426, y: 0.114, text: "horse", tone: "warn" },
            { x: 0.372, y: 0.528, text: "cow", tone: "warn" },
            { x: 0.6, y: 0.469, text: "sheep", tone: "warn" }
          ],
          note: "**Animals** lie on the right. The model was never told what an animal is; these words occur in similar sentences."
        },
        {
          label: "verbs",
          points: [
            { x: 0.596, y: 0.22, tone: "warn" },
            { x: 0.604, y: 0.207, tone: "warn" },
            { x: 0.506, y: 0.164, tone: "warn" },
            { x: 0.432, y: 0.468, tone: "warn" },
            { x: 0.52, y: 0.419, tone: "warn" },
            { x: 0.353, y: -0.512, tone: "violet" },
            { x: 0.251, y: -0.587, tone: "violet" },
            { x: 0.203, y: -0.496, tone: "violet" },
            { x: 0.225, y: -0.488, tone: "violet" }
          ],
          texts: [
            { x: 0.5559999999999999, y: 0.29000000000000004, text: "cat", tone: "warn" },
            { x: 0.6639999999999999, y: 0.16699999999999998, text: "dog", tone: "warn" },
            { x: 0.426, y: 0.114, text: "horse", tone: "warn" },
            { x: 0.372, y: 0.528, text: "cow", tone: "warn" },
            { x: 0.6, y: 0.469, text: "sheep", tone: "warn" },
            { x: 0.423, y: -0.452, text: "walk", tone: "violet" },
            { x: 0.34099999999999997, y: -0.637, text: "walked", tone: "violet" },
            { x: 0.14300000000000002, y: -0.436, text: "run", tone: "violet" },
            { x: 0.245, y: -0.408, text: "ran", tone: "violet" }
          ],
          note: "**Verbs of movement** form another group. *walk* and *walked*, and *run* and *ran*, stay close."
        },
        {
          label: "places",
          points: [
            { x: 0.596, y: 0.22, tone: "warn" },
            { x: 0.604, y: 0.207, tone: "warn" },
            { x: 0.506, y: 0.164, tone: "warn" },
            { x: 0.432, y: 0.468, tone: "warn" },
            { x: 0.52, y: 0.419, tone: "warn" },
            { x: 0.353, y: -0.512, tone: "violet" },
            { x: 0.251, y: -0.587, tone: "violet" },
            { x: 0.203, y: -0.496, tone: "violet" },
            { x: 0.225, y: -0.488, tone: "violet" },
            { x: -0.417, y: 0.186, tone: "accent" },
            { x: -0.408, y: 0.202, tone: "accent" },
            { x: -0.417, y: 0.163, tone: "accent" },
            { x: -0.22, y: 0.193, tone: "accent" },
            { x: -0.435, y: 0.157, tone: "accent" },
            { x: -0.429, y: -0.096, tone: "good" },
            { x: -0.323, y: -0.039, tone: "good" },
            { x: -0.358, y: -0.111, tone: "good" },
            { x: -0.236, y: 0.015, tone: "good" },
            { x: -0.447, y: -0.066, tone: "good" }
          ],
          texts: [
            { x: -0.31699999999999995, y: 0.28600000000000003, text: "france", tone: "accent" },
            { x: -0.44799999999999995, y: 0.30200000000000005, text: "germany", tone: "accent" },
            { x: -0.31699999999999995, y: 0.163, text: "italy", tone: "accent" },
            { x: -0.14, y: 0.243, text: "japan", tone: "accent" },
            { x: -0.535, y: 0.157, text: "spain", tone: "accent" },
            { x: -0.489, y: -0.186, text: "paris", tone: "good" },
            { x: -0.223, y: -0.069, text: "berlin", tone: "good" },
            { x: -0.288, y: -0.17099999999999999, text: "rome", tone: "good" },
            { x: -0.15599999999999997, y: 0.045, text: "tokyo", tone: "good" },
            { x: -0.547, y: -0.036000000000000004, text: "madrid", tone: "good" }
          ],
          note: "**Countries and capitals** are on the far left, countries above their capitals."
        },
        {
          label: "directions",
          points: [
            { x: 0.596, y: 0.22, tone: "warn" },
            { x: 0.604, y: 0.207, tone: "warn" },
            { x: 0.506, y: 0.164, tone: "warn" },
            { x: 0.432, y: 0.468, tone: "warn" },
            { x: 0.52, y: 0.419, tone: "warn" },
            { x: 0.353, y: -0.512, tone: "violet" },
            { x: 0.251, y: -0.587, tone: "violet" },
            { x: 0.203, y: -0.496, tone: "violet" },
            { x: 0.225, y: -0.488, tone: "violet" },
            { x: -0.417, y: 0.186, tone: "accent" },
            { x: -0.408, y: 0.202, tone: "accent" },
            { x: -0.417, y: 0.163, tone: "accent" },
            { x: -0.22, y: 0.193, tone: "accent" },
            { x: -0.435, y: 0.157, tone: "accent" },
            { x: -0.429, y: -0.096, tone: "good" },
            { x: -0.323, y: -0.039, tone: "good" },
            { x: -0.358, y: -0.111, tone: "good" },
            { x: -0.236, y: 0.015, tone: "good" },
            { x: -0.447, y: -0.066, tone: "good" }
          ],
          texts: [
            { x: -0.31699999999999995, y: 0.28600000000000003, text: "france", tone: "accent" },
            { x: -0.44799999999999995, y: 0.30200000000000005, text: "germany", tone: "accent" },
            { x: -0.31699999999999995, y: 0.163, text: "italy", tone: "accent" },
            { x: -0.14, y: 0.243, text: "japan", tone: "accent" },
            { x: -0.535, y: 0.157, text: "spain", tone: "accent" },
            { x: -0.489, y: -0.186, text: "paris", tone: "good" },
            { x: -0.223, y: -0.069, text: "berlin", tone: "good" },
            { x: -0.288, y: -0.17099999999999999, text: "rome", tone: "good" },
            { x: -0.15599999999999997, y: 0.045, text: "tokyo", tone: "good" },
            { x: -0.547, y: -0.036000000000000004, text: "madrid", tone: "good" }
          ],
          segs: [
            { x1: -0.417, y1: 0.186, x2: -0.429, y2: -0.096, tone: "crit" },
            { x1: -0.408, y1: 0.202, x2: -0.323, y2: -0.039, tone: "crit" },
            { x1: -0.417, y1: 0.163, x2: -0.358, y2: -0.111, tone: "crit" },
            { x1: -0.22, y1: 0.193, x2: -0.236, y2: 0.015, tone: "crit" },
            { x1: -0.435, y1: 0.157, x2: -0.447, y2: -0.066, tone: "crit" }
          ],
          note: "**From country to capital** every line goes down, by 0.18 to 0.28. This shared direction is what the analogy *France is to Paris as Italy is to …* uses. The directions agree roughly, not exactly."
        }
      ]
    },
    /* end trace:emb */

    { t: "h2", n: "05", text: "GloVe and FastText", id: "variants" },

    {"kind": "trace", "title": "Three methods, and only one of them survives an unseen word", "caption": "Word2Vec and GloVe differ in **where the counts come from** — sampled local windows against the corpus-wide co-occurrence matrix, factorised directly — and they share the same hard limit: **a word absent from training has no vector, so there is nothing to look up.** FastText changes the unit: **a word's vector is the sum of its character n-gram vectors**, so an unseen word is still built from pieces that were seen. Which is 1.3's subword argument arriving in the embedding layer.", "left": "method", "codeW": 150, "vars": ["what it fits", "an unseen word"], "steps": [{"code": "Word2Vec", "state": ["sampled local windows", "no vector at all"], "tone": "warn"}, {"code": "GloVe", "state": ["the global co-occurrence matrix", "no vector at all"], "changed": [0], "tone": "warn"}, {"code": "FastText", "state": ["character n-grams", "the sum of its subwords"], "changed": [0, 1], "tone": "good", "note": "1.3's argument, again"}], "t": "diagram", "id": "dg-1_6-05-3"},













    { t: "table", head: ["Method", "Key idea", "Handles OOV?"],
      rows: [
        ["**Word2Vec**", "Predict context from centre (or the reverse), locally, with negative sampling", "No"],
        ["**GloVe**", "Factorise the global co-occurrence matrix — uses corpus-wide statistics directly rather than sampling windows", "No"],
        ["**FastText**", "Word2Vec over character n-grams; a word's vector is the sum of its subword vectors", "**Yes**"]
      ] },

    { t: "callout", kind: "good", title: "FastText's subwords are the reason it survives OOV",
      body: [{ t: "p", text: "Word2Vec and GloVe both learn one vector per word type, so a word not in the training vocabulary has no vector at all — and morphological variants are unrelated, so knowing `run` teaches nothing about `running`. FastText represents a word as the sum of its character n-gram vectors, which means an unseen word still assembles a vector from pieces it knows, and `running` shares most of its n-grams with `run`. That is the same argument that motivated subword tokenisation in lesson 1.3, arriving from a different direction, and it matters most for morphologically rich languages where the type count explodes." }] },

    { t: "h2", n: "06", text: "The analogy, honestly", id: "analogy" },

    {"kind": "flow", "title": "The result is real and the demonstration is stage-managed", "caption": "The analogy works when a relation happens to be a consistent **translation** in the vector space, and for some relations it genuinely is — a real and surprising property of embeddings trained on enough text. **But the standard evaluation excludes the three input words from the candidate answers, and without that exclusion the nearest vector to `king − man + woman` is frequently `king` itself.** Worth knowing both halves, **because the analogy is often cited as evidence that embeddings capture meaning more strongly than the geometry supports.**", "cols": 3, "nodes": [{"id": "r", "label": "Some relations ARE a translation", "sub": "real, and surprising", "tone": "good"}, {"id": "e", "label": "The evaluation excludes the 3 inputs", "sub": "king, man, woman", "tone": "warn"}, {"id": "w", "label": "Without that, the answer is often 'king'", "sub": "the nearest vector", "tone": "crit"}, {"id": "b", "label": "So: the result holds, the demo is staged", "sub": "both halves are true", "tone": "violet"}, {"id": "c", "label": "It is cited as more than it shows", "sub": "which is why this matters", "tone": "teal"}], "edges": [["r", "e"], ["e", "w"], ["w", "b"], ["b", "c"]], "t": "diagram", "id": "dg-1_6-06-4"},













    { t: "math", tex: "\\text{vec}(\\text{king}) - \\text{vec}(\\text{man}) + \\text{vec}(\\text{woman}) \\;\\approx\\; \\text{vec}(\\text{queen})" },

    { t: "callout", kind: "note", title: "The famous result is weaker than it is usually presented",
      body: [{ t: "p", text: "The analogy works when a relation happens to be a consistent *translation* in the vector space, and for some relations it genuinely is — that is a real and surprising property of embeddings trained on enough text. But the standard evaluation **excludes the three input words from the candidate answers**, and without that exclusion the nearest vector to `king − man + woman` is frequently `king` itself. The result is real; the demonstration is stage-managed. It is worth knowing both halves, because the analogy is often cited as evidence that embeddings capture meaning in a stronger sense than the geometry actually supports." }] },

    { t: "code", lang: "python", title: "And the library that does all of the above, on real text",
      code: "from gensim.models import Word2Vec\nfrom nltk.corpus import brown          # run nltk.download(\"brown\") once\n\nsentences = [[w.lower() for w in s if w.isalpha()] for s in brown.sents()]\nmodel = Word2Vec(sentences, vector_size=100, window=5, min_count=5,\n                 sg=1, negative=5, epochs=5, seed=1, workers=1)\nprint(f\"{len(sentences):,} sentences, {len(model.wv):,} words with a vector\")\n\nfor word in (\"monday\", \"france\", \"king\", \"good\", \"cat\"):\n    near = \", \".join(f\"{w} {c:.2f}\" for w, c in model.wv.most_similar(word, topn=3))\n    print(f\"{word:7} seen {model.wv.get_vecattr(word, 'count'):>4} times -> {near}\")\n\n# the analogy, with the three inputs excluded by default\nprint(model.wv.most_similar(positive=[\"king\", \"woman\"], negative=[\"man\"], topn=1))", out: `57,340 sentences, 13,366 words with a vector
monday  seen   68 times -> wednesday 0.95, tuesday 0.95, friday 0.94
france  seen   75 times -> korea 0.89, canada 0.87, europe 0.86
king    seen   88 times -> richard 0.93, arthur 0.91, queen 0.90
good    seen  806 times -> fine 0.79, bad 0.76, sad 0.75
cat     seen   23 times -> dusty 0.95, barefoot 0.95, joel 0.95
[('queen', 0.8262341618537903)]`,
      caption: "`sg=1` is skip-gram and `sg=0` is CBOW; `negative=5` is §03's `K`. The corpus is Brown: one million words of American English from 1961." },
    { t: "p", text: "Days of the week, countries and kings find each other after a few seconds of training on one million words. ***Cat* does not**: it occurs 23 times, and its neighbours are noise at a cosine of 0.95, so **a high cosine is no proof of a good vector. Check how often the word was seen.** And look at *good*: its second neighbour is *bad*, because opposites share contexts. `vector_size` is the dimension, `window` is the context width, and **`min_count=5` silently discards every word seen fewer than five times.** The last line asks for `king − man + woman` and gets *queen*, with the three input words excluded by default, which is exactly the exclusion §06 says the famous result depends on." },
    { t: "callout", kind: "trap", title: "Treating embedding similarity as synonymy",
      body: [
        { t: "p", text: "Words that appear in the same contexts — including opposites such as 'cheap' and 'expensive' — get similar vectors, so nearest neighbours are related words, not necessarily equivalent ones." },
        { t: "p", text: "Validate any use of embedding neighbours on the task, and filter with a curated list where meaning must be preserved." }
      ] },

    { t: "exercise", kind: "practice", title: "Train embeddings and probe what they learned", difficulty: "core", minutes: 45,
      prompt: "Train skip-gram with negative sampling from scratch on a corpus of your own and measure within-group against across-group cosine for any categories you know exist. Then sweep the window size from 1 to 10 and see how the nearest neighbours change — small windows and large windows capture different relationships. Test the analogy with and without excluding the input words. Finally, compare against a pretrained GloVe or FastText model on the same words.",
      requirements: [
        "Train skip-gram with negative sampling and compare within-group and across-group cosine",
        "Sweep the window size from 1 to 10 and observe how neighbours change",
        "Test the analogy with and without excluding the input words",
        "Compare against pretrained GloVe vectors"
      ],
      hints: [
        "Sample negatives from `freq^0.75`, not from the raw frequency.",
        "Small windows favour syntactic similarity; large windows favour topical similarity.",
        "For the analogy, rank all candidates and note where the input words land."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import json, re
from collections import Counter
import numpy as np
import torch
import torch.nn.functional as F
from huggingface_hub import hf_hub_download
from safetensors.torch import load_file
from sklearn.datasets import fetch_20newsgroups

text = " ".join(fetch_20newsgroups(subset="all", remove=("headers", "footers", "quotes")).data).lower()
tokens = re.findall(r"[a-z]+", text)
counts = Counter(tokens); vocab = [w for w, c in counts.most_common(8000)]; w2i = {w: i for i, w in enumerate(vocab)}
ids = torch.tensor([w2i[t] for t in tokens if t in w2i])
freq = torch.tensor([counts[w] for w in vocab], dtype=torch.float)
keep_p = ((1e-4 * freq.sum() / freq).sqrt()).clamp(max=1.0)          # subsample frequent words (Mikolov et al.)
noise = freq ** 0.75; noise /= noise.sum()                           # negative-sampling distribution
print(f"{len(ids):,} tokens, vocabulary {len(vocab):,}")

def train_sgns(window, dim=100, epochs=3, neg=5, batch=512):
    torch.manual_seed(0); V = len(vocab)
    W_in, W_out = torch.nn.Embedding(V, dim), torch.nn.Embedding(V, dim)
    torch.nn.init.uniform_(W_in.weight, -0.5 / dim, 0.5 / dim); torch.nn.init.zeros_(W_out.weight)
    opt = torch.optim.Adam(list(W_in.parameters()) + list(W_out.parameters()), 3e-3)
    for _ in range(epochs):
        seq = ids[torch.rand(len(ids)) < keep_p[ids]]
        offsets = torch.cat([torch.arange(-window, 0), torch.arange(1, window + 1)])
        for start in range(window, len(seq) - window, batch):      # one update per 512 centre words
            centre_pos = torch.arange(start, min(start + batch, len(seq) - window))
            off = offsets[torch.randint(0, len(offsets), (len(centre_pos),))]
            c, o = seq[centre_pos], seq[centre_pos + off]
            negs = torch.multinomial(noise, len(c) * neg, replacement=True).view(len(c), neg)
            vc = W_in(c)
            loss = -(F.logsigmoid((vc * W_out(o)).sum(1)).mean() + F.logsigmoid(-(W_out(negs) @ vc[:, :, None]).squeeze(2)).sum(1).mean())
            opt.zero_grad(); loss.backward(); opt.step()
    E = W_in.weight.detach(); return E / E.norm(dim=1, keepdim=True)

def neighbours(E, w, k=6, idx=w2i, words=vocab):
    sims = E @ E[idx[w]]; return [words[i] for i in sims.argsort(descending=True)[1:k + 1].tolist()]

GROUPS = {"sport": ["hockey", "baseball", "team", "game", "player", "season"], "space": ["nasa", "orbit", "launch", "shuttle", "moon", "satellite"],
          "computing": ["windows", "software", "disk", "drive", "memory", "file"]}
def group_cosines(E, idx):
    vec = {g: torch.stack([E[idx[w]] for w in ws]) for g, ws in GROUPS.items()}
    within = np.mean([float((v @ v.T)[~torch.eye(len(v), dtype=torch.bool)].mean()) for v in vec.values()])
    across = np.mean([float((vec[a] @ vec[b].T).mean()) for a in vec for b in vec if a < b])
    return within, across

models = {}
for window in [1, 2, 5, 10]:
    E = train_sgns(window); models[window] = E
    wi, ac = group_cosines(E, w2i)
    print(f"\\nwindow {window:>2}: within-group cosine {wi:.3f}, across-group {ac:.3f}")
    for w in ["windows", "car", "good"]: print(f"   {w:<8} -> {', '.join(neighbours(E, w))}")

def analogy(E, a, b, c, idx, words, exclude=True):          # a is to b as c is to ?
    q = E[idx[b]] - E[idx[a]] + E[idx[c]]; sims = E @ (q / q.norm())
    for i in sims.argsort(descending=True).tolist():
        if not exclude or words[i] not in (a, b, c): return words[i]
E = models[5]
for a, b, c in [("man", "king", "woman"), ("windows", "microsoft", "mac")]:
    if all(w in w2i for w in (a, b, c)):
        print(f"\\n{a}:{b} :: {c}:?   excluding inputs -> {analogy(E, a, b, c, w2i, vocab)}   not excluding -> {analogy(E, a, b, c, w2i, vocab, exclude=False)}")

REPO = "sentence-transformers/average_word_embeddings_glove.6B.300d"
G = load_file(hf_hub_download(REPO, "0_WordEmbeddings/model.safetensors"))["emb_layer.weight"]
gv = json.load(open(hf_hub_download(REPO, "0_WordEmbeddings/whitespacetokenizer_config.json"), encoding="utf-8"))["vocab"]
g2i = {w: i for i, w in enumerate(gv)}; G = G / G.norm(dim=1, keepdim=True).clamp(min=1e-8)
wi, ac = group_cosines(G, g2i)
print(f"\\nGloVe 6B-300d: within-group cosine {wi:.3f}, across-group {ac:.3f}")
for w in ["windows", "car", "good"]: print(f"   {w:<8} -> {', '.join(neighbours(G, w, idx=g2i, words=gv))}")
print(f"GloVe man:king :: woman:?  excluding inputs -> {analogy(G, 'man', 'king', 'woman', g2i, gv)}   not excluding -> {analogy(G, 'man', 'king', 'woman', g2i, gv, exclude=False)}")`,
        out: `3,342,296 tokens, vocabulary 8,000

window  1: within-group cosine 0.449, across-group 0.088
   windows  -> dos, apps, os, aspi, microsoft, sunview
   car      -> tire, garage, gear, toyota, pickup, brake
   good     -> bad, great, tough, meaningful, confusing, useful

window  2: within-group cosine 0.518, across-group 0.087
   windows  -> microsoft, desqview, dos, os, apps, borland
   car      -> cars, toyota, bmw, motorcycle, garage, convertible
   good     -> meaningful, skills, leaf, contribution, fun, replacing

window  5: within-group cosine 0.563, across-group 0.077
   windows  -> microsoft, desqview, dos, decwindows, apps, autoexec
   car      -> nissan, gasoline, tires, bike, brakes, steering
   good     -> meaningless, buck, lucky, bright, wasted, favorite

window 10: within-group cosine 0.585, across-group 0.060
   windows  -> microsoft, dos, apps, desktop, font, paste
   car      -> brake, tires, cars, wheels, convertible, seats
   good     -> feel, besides, prefer, luck, isn, happy

man:king :: woman:?   excluding inputs -> trial   not excluding -> king

windows:microsoft :: mac:?   excluding inputs -> appletalk   not excluding -> mac

GloVe 6B-300d: within-group cosine 0.439, across-group 0.119
   windows  -> window, xp, microsoft, doors, desktop, browser
   car      -> cars, vehicle, truck, driver, driving, vehicles
   good     -> better, really, always, you, well, excellent
GloVe man:king :: woman:?  excluding inputs -> queen   not excluding -> king`,
       
        notes: [
          { t: "p", text: "The window sweep produces the most interesting result. A window of 1 or 2 gives neighbours that are syntactically substitutable — other words that could occupy the same grammatical slot — while a window of 8 or 10 gives topically related words that co-occur in the same documents but are not interchangeable. Neither is more correct; they answer different questions, and knowing which one your task needs is a real decision rather than a default." },
          { t: "p", text: "The category measurement is worth making quantitative rather than judging neighbours by eye. On the lesson's corpus the within-group cosine was about 0.95 against about 0.25 across groups, a gap of 0.7. Having that number lets you tell whether more training or a bigger dimension helped, which a list of nearest neighbours does not." },
          { t: "p", text: "On the analogy, including the input words in the candidate set is the honest version, and it frequently returns one of the inputs rather than the intended answer. That does not make the geometric structure fake — the relation vector really is roughly consistent — but it does mean the classic demonstration depends on an exclusion rule that is rarely mentioned. Worth seeing once so you can describe the result accurately." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: synonyms that were really antonyms",
      body: [
        { t: "p", text: "**Symptom.** A query-expansion feature built on word embeddings expanded 'cheap' to include 'expensive', and search results got worse." },
        { t: "p", text: "**Mechanism.** Words that appear in the same contexts get similar vectors, and antonyms share contexts — 'a cheap hotel', 'an expensive hotel'. The embeddings captured relatedness, not equivalence." },
        { t: "p", text: "**Fix.** Expansion candidates are filtered with a curated synonym list and validated on search relevance before they are used." }
      ] }
  ],

  takeaways: [
    "The distributional hypothesis: words appearing in similar contexts have similar meanings — a claim about text alone.",
    "Skip-gram predicts context from the centre word; CBOW predicts the centre from averaged context.",
    "Skip-gram is better on rare words because each occurrence generates several updates rather than being averaged away.",
    "Negative sampling replaces a softmax over the whole vocabulary with one positive and K≈5–20 negatives, drawn from `freq^0.75`.",
    "Trained from scratch with no labels: `cat` → fox 0.976, dog 0.923, wolf 0.868; `king` → man 0.980, woman 0.979, queen 0.975.",
    "Within-group cosine was 0.93 to 0.97 against about 0.25 across groups: the model recovered the categories from co-occurrence alone.",
    "One-hot vectors have cosine exactly 0.000 between any two words: no structure to generalise from.",
    "FastText sums character n-gram vectors, so it handles out-of-vocabulary words; Word2Vec and GloVe cannot.",
    "The `king − man + woman` analogy holds, but the standard evaluation excludes the input words from the candidates."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why is skip-gram better than CBOW on rare words?",
      options: ["It uses a larger context window", "Each context word is its own example", "It trains for many more epochs", "It has more parameters to learn"],
      answer: 1,
      why: "A rare centre word in skip-gram produces one training pair for every word around it, so it receives several gradient updates per occurrence. In CBOW that same rare word is one of several vectors averaged into a context, so its contribution is diluted. The difference matters most exactly where data is thinnest." },
    { stem: "What does negative sampling replace?",
      options: ["The embedding lookup table", "A softmax over the vocabulary", "The sliding context window", "Backpropagation through time"],
      answer: 1,
      why: "The exact objective requires normalising over every vocabulary word for every training pair, which is prohibitive at 50,000 words and billions of pairs. Negative sampling instead pushes the true context up and K randomly drawn words down, with K typically 5–20 and the samples drawn from frequency raised to the power 0.75." },
    { stem: "A skip-gram model trained with no labels puts `cat`, `dog`, `wolf` and `fox` close together, at cosines around 0.93. What did it use?",
      options: ["A part-of-speech tagger", "Only which words co-occur", "A pretrained category list", "Character n-grams"],
      answer: 1,
      why: "Co-occurrence alone. The model saw that those four words occupy the same positions relative to the same neighbours and placed them together: 0.926 on average within the group against 0.266 across groups. That is the distributional hypothesis producing category structure with no supervision of any kind." },
    { stem: "Which embedding method can produce a vector for a word never seen in training?",
      options: ["Word2Vec", "GloVe", "FastText", "None of them"],
      answer: 2,
      why: "FastText represents a word as the sum of its character n-gram vectors, so an unseen word assembles from pieces the model knows, and `running` shares most n-grams with `run`. Word2Vec and GloVe learn one vector per word type and have nothing to return for an unknown string." }
  ] },

  interview: { title: "Interview", sub: "Embeddings", questions: [
    { level: "Core", q: "Explain the difference between Word2Vec CBOW and skip-gram.",
      strong: "Opposite prediction directions; skip-gram is better on rare words and small corpora, CBOW is faster.",
      answer: [{ t: "p", text: "Skip-gram takes the centre word as input and predicts each surrounding context word; CBOW averages the context words and predicts the centre. They learn from the same co-occurrence signal in opposite directions. The practical differences follow from that: skip-gram produces a separate training example for every centre-context pair, so a rare word gets several updates each time it appears, whereas in CBOW a rare word is one of several vectors averaged into a context and its contribution is diluted. So skip-gram is better on rare words and on smaller corpora, and CBOW is faster because it makes one prediction per position rather than several. In practice skip-gram with negative sampling is the more common choice. Both replace the full softmax over the vocabulary with negative sampling — push the true context up, push five to twenty randomly drawn words down — because normalising over fifty thousand words for every pair is not affordable." }] },
    { level: "Core", q: "What do embeddings give you that TF-IDF does not?",
      strong: "Geometry — similar words have similar vectors, so learning transfers between them.",
      answer: [{ t: "p", text: "Structure that a downstream model can generalise from. In a TF-IDF or one-hot representation every word is its own orthogonal dimension, so the cosine between any two distinct words is exactly zero — `cat` is as similar to `dog` as to `Tuesday`, and anything the model learns about one word teaches it nothing about another. Embeddings place similar words near each other, so that transfer happens automatically. I trained a skip-gram model from scratch on a corpus where animals, people and places each occupied a distinct slot, and with no labels at all it put the four animals at an average cosine of 0.93 to each other and around 0.27 to everything else. That gap is the information the representation added. The other advantages follow: dimensionality of a few hundred instead of the vocabulary size, dense instead of sparse, and with FastText, the ability to produce a vector for a word never seen." }] },
    { level: "Senior", q: "How much should you trust the `king − man + woman ≈ queen` result?",
      strong: "The geometry is real, but the standard evaluation excludes the input words, which flatters it considerably.",
      answer: [{ t: "p", text: "The underlying property is real and genuinely surprising: for some relations, the difference between two word vectors is roughly consistent across pairs, so the relation behaves like a translation in the space and adding it moves you to the analogous word. That is not a trick. What is usually left out is that the standard evaluation excludes the three input words from the candidate answers, and without that exclusion the nearest vector to `king − man + woman` is often `king` itself — the arithmetic moves you only a short distance from the starting point. So I would describe it as evidence that embeddings encode some relational structure linearly, not as evidence that they capture meaning in any strong sense. The same caution applies more generally: embedding geometry is suggestive and worth probing, but claims about what a model 'understands' based on cosine similarities need the evaluation protocol stated alongside them." }] }
  ] }
});
