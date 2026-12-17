/* ============================================================================
   LESSON 3.6 — Contextual Embeddings and ELMo
   The static-versus-contextual claim is measured layer by layer inside
   BERT, where layer 0 IS the static table (n36.py).
   ========================================================================= */
EC.receiveLesson({
  id: "3.6",

  lede: "**Take 45 ambiguous words from a corpus where people have labelled the meaning of each use, and ask whether a word's nearest neighbour has the same meaning. With the vectors that enter BERT (layer 0) the answer is right 32.6% of the time, which is chance. At layer 9 it is right 68.4% of the time.** Layer 0 is a static embedding table: one vector per word piece, looked up, plus a position. It gives the river bank and the financial bank the same word vector, exactly as Word2Vec does. Everything above it is context being mixed in. This lesson runs that measurement through all thirteen layers, so you can see where a static representation becomes a contextual one.",

  objectives: [
    "State precisely what static embeddings cannot represent, and measure it",
    "Describe ELMo's architecture and the layer-weighting idea it introduced",
    "Trace sense separation through BERT's layers and find where it peaks",
    "Explain why layer 0 behaves as a static embedding",
    "Choose a layer to extract features from, and justify it"
  ],

  prerequisites: ["3.3", "1.6"],

  blocks: [

    { t: "h2", n: "01", text: "The problem, stated exactly", id: "problem" },

    {"kind": "flow", "title": "One row per word type, which no amount of training data fixes", "caption": "**A static embedding is a lookup table: Word2Vec, GloVe and fastText all produce one row per word type — so a word with several meanings gets one vector, which must be some average of its senses, and no downstream model can recover the distinction because the information was never there.** And 3.2 made the scale concrete from WordNet: **`bank` has 18 senses and `run` has 57. Those are not edge cases — polysemy is the normal condition of frequent words.**", "cols": 3, "nodes": [{"id": "t", "label": "One row per word TYPE", "sub": "the design decision", "tone": "accent"}, {"id": "a", "label": "So one vector averages every sense", "sub": "bank: 18 of them", "tone": "crit"}, {"id": "l", "label": "The information is not lost - never present", "sub": "nothing downstream can recover it", "tone": "crit"}, {"id": "d", "label": "And more data does not help", "sub": "it sharpens the average", "tone": "crit"}, {"id": "p", "label": "Polysemy is normal for frequent words", "sub": "run: 57 senses", "tone": "violet"}], "edges": [["t", "a"], ["a", "l"], ["l", "d"], ["d", "p"]], "t": "diagram", "id": "dg-3_6-01-0"},










    { t: "p", text: "A static embedding is a lookup table: one row per word type. Word2Vec, GloVe and fastText all produce one. That design decision has a consequence that no amount of training data fixes — a word with several meanings gets one vector, which must be some average of its senses, and no downstream model can recover the distinction because the information was destroyed at the input." },

    { t: "p", text: "Lesson 3.2 made the scale of this concrete from WordNet: *bank* has 18 senses and *run* has 57. Those are not edge cases; polysemy is the normal condition of frequent words." },

    { t: "h2", n: "02", text: "The measurement", id: "measurement" },

    {"kind": "trace", "title": "Four uses of bank, compared at the top of BERT", "caption": "Four sentences, two meanings of `bank`, BERT's final layer, with the word in the same position each time. **Pairs with the same meaning score 0.83 and 0.81; pairs with different meanings score 0.59 and 0.52.** Even the same-meaning pairs are below 1.0, because the contexts still differ. **A static embedding returns 1.0000 for every row by construction**: it cannot represent the question.", "left": "pair", "codeW": 170, "vars": ["BERT layer 12 cosine", "static embedding"], "steps": [{"code": "finance / finance", "state": ["0.8327"], "tone": "good"}, {"code": "river / river", "state": ["0.8133"], "changed": [0], "tone": "good"}, {"code": "finance / river", "state": ["0.5882"], "changed": [0], "tone": "violet"}, {"code": "finance / river", "state": ["0.5227"], "changed": [0], "tone": "violet"}, {"code": "any pair, static embedding", "state": ["1.0000"], "changed": [0], "tone": "crit", "note": "by construction"}], "t": "diagram", "id": "dg-3_6-02-1"},










    { t: "p", text: "Four sentences: two using *bank* financially, two using it geographically. Extract the contextual vector for the token `bank` in each and compare same-sense pairs against cross-sense pairs." },

    { t: "code", lang: "python", title: "extracting a token's vector at a chosen layer", code:
"from transformers import AutoTokenizer, AutoModel\nimport torch\n\ntok = AutoTokenizer.from_pretrained(\"bert-base-uncased\")\nmod = AutoModel.from_pretrained(\"bert-base-uncased\",\n                                output_hidden_states=True).eval()\n\ndef vec(sentence, word, layer=-1):\n    enc = tok(sentence, return_tensors=\"pt\")\n    ids = enc[\"input_ids\"][0]\n    pos = (ids == tok.convert_tokens_to_ids(word)).nonzero()[0].item()\n    with torch.no_grad():\n        out = mod(**enc)\n    return out.hidden_states[layer][0, pos]",
      caption: "`output_hidden_states=True` returns all 13 tensors — the embedding output plus one per transformer layer. `hidden_states[0]` is the embedding layer." },

    /* program:after:extracting a token's vector at a chosen layer */ { t: "code", lang: "python", title: "Four sentences with bank in the same position (executed)", code: `finance = ["The bank raised its interest rates again.", "The bank approved my loan application."]
river = ["The bank was muddy after the flood.", "The bank was covered in tall reeds."]
def cos(a, b, layer=-1, w1="bank", w2="bank"):
    return torch.cosine_similarity(vec(a, w1, layer), vec(b, w2, layer), dim=0).item()
print(f"finance / finance  {cos(*finance):.4f}")
print(f"river   / river    {cos(*river):.4f}")
for f, r in zip(finance, river): print(f"finance / river    {cos(f, r):.4f}")`,
      out: `finance / finance  0.8327
river   / river    0.8133
finance / river    0.5882
finance / river    0.5227` } /* end program:after:extracting a token's vector at a chosen layer */,

    { t: "callout", kind: "insight", title: "Read the gap, not the absolute numbers",
      body: [{ t: "p", text: "Same-meaning pairs score 0.81 to 0.83 here and different-meaning pairs 0.52 to 0.59. Do not read 0.59 as \"59% similar\": BERT's vectors all point in broadly similar directions, so even unrelated words score well above zero. What carries information is the **gap** between the two groups. A static embedding cannot produce any gap, because it emits the same vector every time." }] },

    { t: "h2", n: "03", text: "Layer by layer", id: "layers" },

    {"kind": "trace", "title": "Nearest neighbours find the right meaning from layer 5 upwards", "caption": "**At layer 0 the nearest neighbour has the same meaning 32.6% of the time, against 34.2% by chance: nothing has read the context yet.** One layer of attention lifts that to 53.4%. Accuracy then climbs to about 68% at layers 7 to 9 and stays within two points up to the top. The cosine gap tells a similar story and is largest at layer 8. So the upper half of the network separates meanings best, and the exact layer matters less than avoiding the bottom few.", "left": "layer", "codeW": 120, "vars": ["cosine gap", "nearest neighbour correct"], "steps": [{"code": "0 (embeddings)", "state": ["-0.0005", "32.6%"], "tone": "crit", "note": "chance is 34.2%"}, {"code": "1", "state": ["+0.0130", "53.4%"], "changed": [0, 1]}, {"code": "4", "state": ["+0.0651", "61.4%"], "changed": [0, 1]}, {"code": "8", "state": ["+0.0868", "68.1%"], "changed": [0, 1], "tone": "good", "note": "largest gap"}, {"code": "12 (final)", "state": ["+0.0758", "66.7%"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-3_6-03-2"},










    /* program:1 */ { t: "code", lang: "python", title: "Which layer separates senses best? 45 words from SemCor (executed)", code: `import random
from collections import defaultdict
from nltk.corpus import semcor
uses = defaultdict(list)                                     # (word, sense) -> sentences, labelled by hand
for sent in semcor.tagged_sents(tag="sem")[:12000]:
    words = [w for chunk in sent for w in (chunk.leaves() if hasattr(chunk, "leaves") else chunk)]
    if not 6 <= len(words) <= 40: continue
    for chunk in sent:
        if hasattr(chunk, "label") and hasattr(chunk.label(), "synset") and len(chunk.leaves()) == 1:
            w = chunk.leaves()[0].lower()
            if words.count(w) == 1 and len(tok.tokenize(w)) == 1: uses[w, chunk.label().synset().name()].append(" ".join(words))
senses = defaultdict(list)
for (w, s), sents in sorted(uses.items()):
    if len(sents) >= 6: senses[w].append(random.Random(0).sample(sents, 6))
senses = {w: g for w, g in senses.items() if len(g) >= 2 and w.isalpha()}
words = sorted(senses)[:45]
def all_layers(sentence, w):
    enc = tok(sentence, return_tensors="pt", truncation=True); at = enc["input_ids"][0].tolist().index(tok.convert_tokens_to_ids(w))
    with torch.no_grad(): return torch.stack([h[0, at] for h in mod(**enc).hidden_states])
right, gap, n = torch.zeros(13), torch.zeros(13), 0
for w in words:
    X = torch.stack([all_layers(s, w) for g in senses[w] for s in g]); y = torch.tensor([i for i, g in enumerate(senses[w]) for _ in g])
    X = torch.nn.functional.normalize(X, dim=-1); S = torch.einsum("ald,bld->lab", X, X)
    eye = torch.eye(len(y), dtype=torch.bool); same = (y[:, None] == y) & ~eye
    gap += S[:, same].mean(1) - S[:, y[:, None] != y].mean(1)
    right += (y[S.masked_fill(eye, -9).argmax(-1)] == y).sum(1); n += len(y)
print(f"{len(words)} words, {sum(len(g) for g in (senses[w] for w in words))} senses, {n} sentences; for example", ", ".join(words[:8]))
chance = sum(6 * len(senses[w]) * 5 / (6 * len(senses[w]) - 1) for w in words) / n
print(f"layer   cosine gap   nearest neighbour has the same sense   (chance {chance:.1%})")
for l in range(13): print(f"{l:5d} {gap[l] / len(words):+12.4f} {right[l] / n:12.1%}")`,
      out: `45 words, 118 senses, 708 sentences; for example act, activity, added, age, aid, air, all, alone
layer   cosine gap   nearest neighbour has the same sense   (chance 34.2%)
    0      -0.0005        32.6%
    1      +0.0130        53.4%
    2      +0.0303        56.8%
    3      +0.0477        59.5%
    4      +0.0651        61.4%
    5      +0.0764        65.5%
    6      +0.0842        66.2%
    7      +0.0864        68.2%
    8      +0.0868        68.1%
    9      +0.0859        68.4%
   10      +0.0833        67.1%
   11      +0.0739        67.2%
   12      +0.0758        66.7%` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "Layer 0 is a static embedding, and it scores at chance",
      body: [{ t: "p", text: "At layer 0 the gap between same-meaning and different-meaning pairs is **−0.0005**, and the nearest neighbour is no better than a guess. That follows from the architecture: layer 0 is the embedding table plus positional and segment embeddings, with no attention applied. A word contributes the same vector to every sentence, so any variation comes from where it sits. Word2Vec and GloVe are always in this state. All the discrimination in the table was produced by attention in the layers above." }] },

    { t: "p", text: "You can check this on one word. In the next program `light` is the second word of both sentences, so even the positional embedding matches and the layer-0 cosine is exactly **1.0000**. `bank` sits at different positions in its two sentences and scores 0.9496: the difference is the positional embedding and nothing else." },

    { t: "h2", n: "04", text: "The same pattern, five words", id: "polysemy" },

    {"kind": "trace", "title": "Five words, all entering indistinguishable and leaving separated", "caption": "The pattern holds for every word tested: **layer 0 between 0.94 and 1.00, layer 12 between 0.43 and 0.54.** `light` and `spring` are the clean cases: **they start at exactly 1.0000 because they occupy the same position in both sentences, and end at 0.43 and 0.49.** The input vector was identical, so the layers of attention reading the surrounding words produced the whole difference.", "left": "word", "codeW": 130, "vars": ["layer 0", "layer 12", "moved by"], "steps": [{"code": "light", "state": ["1.0000", "0.4302"], "tone": "accent", "note": "same position"}, {"code": "spring", "state": ["1.0000", "0.4861"], "changed": [0, 1], "note": "same position"}, {"code": "bank", "state": ["0.9496", "0.4428"], "changed": [0, 1]}, {"code": "bat", "state": ["0.9575", "0.5148"], "changed": [0, 1]}, {"code": "plant", "state": ["0.9435", "0.5427"], "changed": [0, 1]}], "t": "diagram", "id": "dg-3_6-04-3"},










    /* program:2 */ { t: "code", lang: "python", title: "Five ambiguous words, first layer and last (executed)", code: `tests = {"bank": ("The bank raised its interest rates again.", "We sat on the bank of the river."),
         "bat": ("The bat flew out of the cave at night.", "He swung the bat and missed the ball."),
         "plant": ("The plant needs water and sunlight.", "Workers at the plant went on strike."),
         "light": ("The light in this room is dim.", "The light suitcase was easy to carry."),
         "spring": ("The spring in the mattress is broken.", "The spring brings rain and flowers.")}
for word, (a, b) in tests.items():
    print(f"{word:7s} layer 0 {cos(a, b, 0, word, word):.4f}   layer 12 {cos(a, b, -1, word, word):.4f}")`,
      out: `bank    layer 0 0.9496   layer 12 0.4428
bat     layer 0 0.9575   layer 12 0.5148
plant   layer 0 0.9435   layer 12 0.5427
light   layer 0 1.0000   layer 12 0.4302
spring  layer 0 1.0000   layer 12 0.4861` } /* end program:2 */,

    { t: "p", text: "Every word enters the model with its meanings indistinguishable and leaves with them separated. `light` starts at exactly 1.0000 and ends at 0.4302. The only thing that happened in between is twelve layers of attention reading the surrounding words." },

    { t: "h2", n: "05", text: "ELMo", id: "elmo" },

    { t: "p", text: "ELMo, in 2018, was the first model to make this work at scale, and it did so before transformers took over. It is worth understanding because its central insight survived the architecture that implemented it." },

    { t: "diagram", kind: "flow", title: "ELMo: character CNN, then two LSTMs, then a learned mixture", cols: 3,
      nodes: [
        { id: "c", text: "Character CNN over the raw word", tone: "teal" },
        { id: "f", text: "Forward LSTM: left-to-right context", tone: "accent" },
        { id: "b", text: "Backward LSTM: right-to-left context", tone: "accent" },
        { id: "s", text: "Stack all layer outputs", tone: "violet" },
        { id: "w", text: "Task-specific weighted sum", tone: "violet" },
        { id: "o", text: "One contextual vector per token", tone: "good" }
      ],
      edges: [["c","f"],["c","b"],["f","s"],["b","s"],["s","w"],["w","o"]] },

    { t: "dl", items: [
      ["Character CNN", "Builds the word representation from characters, so a word never seen in training still gets a sensible vector. No out-of-vocabulary problem at all."],
      ["Two separate LSTMs", "One reads left to right, one right to left, and the outputs are concatenated. They are independent — this is not a jointly bidirectional model, which is the gap BERT's masked objective later closed."],
      ["Layer 0 — character CNN", "Morphology and word shape: prefixes, suffixes, capitalisation."],
      ["Layer 1 — first LSTM", "Syntax. Probing studies find POS and constituency information concentrated here."],
      ["Layer 2 — second LSTM", "Semantics, including word-sense disambiguation."],
      ["Task-specific weights", "The downstream task learns a scalar weight per layer and takes a weighted sum, so a POS tagger can lean on layer 1 while a sense task leans on layer 2."]
    ] },

    { t: "callout", kind: "insight", title: "The layer-weighting idea is the part that lasted",
      body: [{ t: "p", text: "ELMo's architecture was superseded within a year. Its finding was not: **different depths encode different linguistic levels, and the right depth depends on the task.** The measurement above shows a mild version of it in BERT, a completely different architecture: word meaning is separated best in layers 7 to 9, slightly better than at the top. ELMo's answer, to learn a weighted mixture instead of picking one layer, is still a good one." }] },

    { t: "h2", n: "06", text: "Syntax against semantics through the depth", id: "probing" },

    {"kind": "trace", "title": "The semantic contrast separates and the syntactic one comes back together", "caption": "Two probes through the depth: **the same meaning in two grammatical roles, against two different meanings.** At layer 0 both pairs score 0.9496, because only the position differs. By layer 4 the different-meaning pair has fallen to 0.48, while the pair that shares a meaning stays at about 0.71 all the way up. **The model separates meanings much more than roles.** This is one word and three sentences, so treat it as an illustration; the SemCor table above is the measurement.", "left": "layer", "codeW": 130, "vars": ["same sense, different role", "different sense"], "steps": [{"code": "0", "state": ["0.9496", "0.9496"], "tone": "crit", "note": "position only"}, {"code": "4", "state": ["0.7083", "0.4818"], "changed": [0, 1]}, {"code": "8", "state": ["0.7149", "0.4013"], "changed": [0, 1], "tone": "good"}, {"code": "12", "state": ["0.7082", "0.4428"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-3_6-06-4"},










    { t: "p", text: "A second probe, separating two kinds of difference. The syntactic contrast uses *bank* in the same sense in two different grammatical roles; the semantic contrast uses the two different senses." },

    /* program:3 */ { t: "code", lang: "python", title: "A change of role against a change of sense (executed)", code: `subject, obj, other = "The bank raised its interest rates again.", "My brother robbed the bank downtown.", "We sat on the bank of the river."
for layer in (0, 4, 8, 12):
    print(f"layer {layer:2d}   same sense, other role {cos(subject, obj, layer):.4f}   other sense {cos(subject, other, layer):.4f}")`,
      out: `layer  0   same sense, other role 0.9496   other sense 0.9496
layer  4   same sense, other role 0.7083   other sense 0.4818
layer  8   same sense, other role 0.7149   other sense 0.4013
layer 12   same sense, other role 0.7082   other sense 0.4428` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "Sense diverges; grammatical role does not",
      body: [{ t: "p", text: "At layer 0 the two contrasts are identical: `bank` is the second word of the first sentence and a later word of the other two, and nothing else differs. Through the depth they separate: the different-meaning pair falls to between 0.40 and 0.48, while the same-meaning pair stays near 0.71 despite the changed grammatical role. The representation tracks which meaning is in play and is less sensitive to the word's role in the sentence." }] },

    { t: "h2", n: "07", text: "Which layer to use", id: "which" },

    {"kind": "layers", "title": "Five cases, and the first one removes the question", "caption": "**If you can afford to fine-tune the whole model, the question does not arise, because gradients update every layer, and that is the preference.** For frozen features the measurement above gives a starting point: **upper-middle layers, roughly 6 to 10, where word meaning was separated best**, and probing studies usually find syntax a little lower. Then sweep the layers on your own task.", "items": [{"label": "Fine-tuning the whole model", "sub": "gradients update every layer - prefer this", "tone": "violet", "side": "no choice"}, {"label": "Frozen, semantic task", "sub": "upper-middle layers, roughly 6-10", "tone": "good", "side": "peak at 4"}, {"label": "Frozen, syntactic task", "sub": "lower-middle, roughly 2-6", "tone": "good", "side": "below"}, {"label": "Sentence embeddings", "sub": "NOT the final layer alone - use sentence-transformers", "tone": "crit", "side": "trained for it"}, {"label": "Unsure", "sub": "concatenate, or learn a weighted sum", "tone": "teal", "side": "ELMo"}], "t": "diagram", "id": "dg-3_6-07-5"},










    { t: "table",
      head: ["Use", "Layer", "Reason"],
      rows: [
        ["Fine-tuning the whole model", "Not applicable", "Gradients update every layer; the question does not arise. Prefer this whenever you can afford it."],
        ["Frozen features, semantic task", "Upper-middle layers, roughly 6–10", "Nearest neighbours matched the meaning best at layers 7 to 9 here, and layers 5 to 12 were all within three points."],
        ["Frozen features, syntactic task", "Lower-middle, roughly 2–6", "Probing work consistently finds syntax concentrated below semantics."],
        ["Sentence embeddings", "Not the final layer alone", "Mean-pooling the final layer is a weak sentence encoder; use a model trained for it, like sentence-transformers."],
        ["Unsure", "Concatenate or learn a weighted sum", "ELMo's original answer, and still the safe default."]
      ] },

    { t: "callout", kind: "trap", title: "The last layer is the most specialised, not the most general",
      body: [{ t: "p", text: "The reflex is to take `last_hidden_state` because it is what `AutoModel` returns first. But the top layer has been shaped most by the pretraining objective (for BERT, predicting masked tokens), and that is rarely your objective. For word meaning the loss was small here, 66.7% at layer 12 against 68.4% at layer 9; on other tasks it can be larger. If you are extracting frozen features, run the encoder once, try several layers and measure." }] },

    { t: "h2", n: "08", text: "Static, ELMo, transformer", id: "comparison" },

    { t: "diagram", kind: "compare", title: "Three generations",
      columns: [
        { title: "Static (Word2Vec)", tone: "warn", items: [
          "One vector per word type",
          "Nearest neighbour has the right meaning: chance level",
          "OOV words have no vector",
          "A lookup table, no compute",
          "Trained on co-occurrence",
          "Still fine when senses do not matter"
        ] },
        { title: "ELMo (2018)", tone: "teal", items: [
          "One vector per token",
          "Character CNN: no OOV",
          "Two independent LSTMs",
          "Sequential, cannot parallelise",
          "Feature extractor, frozen",
          "Introduced learned layer mixing"
        ] },
        { title: "Transformer (BERT)", tone: "good", items: [
          "One vector per token",
          "Subword vocabulary: no OOV",
          "Jointly bidirectional attention",
          "Parallel across the sequence",
          "Fine-tuned end to end",
          "Sense separation peaks mid-stack"
        ] }
      ] },

    { t: "p", text: "The line from ELMo to BERT is short. ELMo proved contextual representations were worth the compute and that depth stratifies linguistic information. BERT replaced the LSTMs with attention — which removed the sequential bottleneck and made genuine bidirectionality possible via the masked objective — and changed the usage pattern from frozen features to fine-tuning. The lesson that carried over is the one measured here: context has to enter the representation, and where it enters determines what the representation is good for." },

    { t: "code", lang: "python", title: "Historical: ELMo through AllenNLP (archived, not run here)",
      code: `from allennlp.modules.elmo import Elmo, batch_to_ids

options = "elmo_2x4096_512_2048cnn_2xhighway_options.json"
weights = "elmo_2x4096_512_2048cnn_2xhighway_weights.hdf5"

# num_output_representations is how many independently weighted mixtures of the
# three internal layers you want -- one per downstream task that will consume them.
elmo = Elmo(options, weights, num_output_representations=1, dropout=0.0)

# THE INPUT IS CHARACTERS, not a vocabulary. batch_to_ids turns tokens into
# character ids, which is why ELMo has no unknown-word problem at all:
sentences = [["The", "bank", "raised", "rates"], ["We", "sat", "on", "the", "bank"]]
ids = batch_to_ids(sentences)                   # (batch, max_len, max_chars)

out = elmo(ids)
out["elmo_representations"][0].shape            # (2, 5, 1024)
# the two "bank" vectors differ -- which is the entire point of the lesson

# THE LEARNED MIXTURE is the part people forget: the task-specific weights over
# layer 0 (character CNN), 1 and 2 (the two biLSTM layers) are TRAINED with the
# downstream model. Syntactic tasks learn to weight the lower layer; semantic
# ones the upper. Freezing them to a uniform average loses most of the gain.`,
      caption: "**The input is characters rather than a vocabulary, which is why ELMo has no unknown-word problem** — a token it has never seen still gets a representation built from its characters. And the three internal layers are not averaged: the mixture weights are learned with the downstream task, so a parser learns to weight the lower, syntactic layer and a classifier the upper, semantic one." },
    { t: "p", text: "**This is also where the architecture shows its age.** The two biLSTM directions are trained separately and concatenated, so no layer ever sees both sides of a word at once — which is precisely the limitation BERT's masked objective removed, and the reason the field moved within a year. ELMo is worth knowing as the step that proved contextual representations work, not as something to deploy." },

    { t: "exercise", kind: "Challenge", title: "Run the probe yourself", difficulty: "stretch", minutes: 50,
      requirements: [
        "Reproduce the layer sweep on a polysemous word from your own domain and find where separation peaks.",
        "Confirm layer 0 is static: extract the same word from two sentences where it sits at the same index and check the cosine is exactly 1.0000.",
        "Cluster the contextual vectors of a frequent polysemous word across 200 sentences and see whether the clusters match WordNet senses.",
        "Extract frozen features from layers 4, 8 and 12 for a downstream classifier and compare accuracy. Note which wins.",
        "Compare BERT's sense separation against a static GloVe baseline on the same sentence pairs, and confirm GloVe's separation is identically zero."
      ],
      hint: "Find the word's position with `input_ids.index(tokenizer.convert_tokens_to_ids(word))`, and request `output_hidden_states=True` so you get all 13 layers (the embedding output plus 12 transformer layers).",
      solution: {
        lang: "python", title: "layer_probe.py",
        code: `import os
import numpy as np, torch
from sklearn.cluster import KMeans
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from transformers import AutoTokenizer, AutoModel
tok = AutoTokenizer.from_pretrained("bert-base-uncased")
bert = AutoModel.from_pretrained("bert-base-uncased", output_hidden_states=True).eval()

def vecs(sent, word):
    enc = tok(sent, return_tensors="pt")
    i = enc["input_ids"][0].tolist().index(tok.convert_tokens_to_ids(word))
    with torch.no_grad(): hs = bert(**enc).hidden_states
    return [h[0, i] for h in hs]
cos = lambda a, b: torch.nn.functional.cosine_similarity(a, b, 0).item()

# 1. Layer sweep for a domain word: "cell" (battery against biology).
A = ["the battery cell overheated during charging", "each cell in the pack stores energy"]
B = ["the cell divided under the microscope", "a red blood cell carries oxygen"]
va, vb = [vecs(s, "cell") for s in A], [vecs(s, "cell") for s in B]
print("layer  same-sense  cross-sense  separation")
for L in range(13):
    same = (cos(va[0][L], va[1][L]) + cos(vb[0][L], vb[1][L])) / 2
    cross = np.mean([cos(x[L], z[L]) for x in va for z in vb])
    print(f"{L:5}  {same:10.4f}  {cross:11.4f}  {same - cross:+10.4f}")

# 2. Layer 0 is static: the same word at the same index in two sentences.
a0 = vecs("the cell is charged", "cell")[0]; b0 = vecs("the cell is dividing", "cell")[0]
print(f"\\nlayer 0, same index, different meaning: cosine {cos(a0, b0):.6f}")

# 3. Cluster contextual vectors of "bank" and compare with the sense labels.
money = ["she paid the cheque into the bank", "the bank raised its interest rate", "he works at a bank downtown",
         "the bank approved our loan", "my bank charges a monthly fee", "the central bank cut rates"]
river = ["we sat on the river bank", "the bank of the stream was muddy", "fish hid near the bank",
         "the canoe drifted toward the bank", "grass covered the steep bank", "the flood overflowed the bank"]
gold = np.array([0] * 6 + [1] * 6)
for L in (0, 8):
    V = np.stack([vecs(s, "bank")[L].numpy() for s in money + river])
    km = KMeans(2, n_init=10, random_state=0).fit_predict(V)
    print(f"k-means on layer-{L} 'bank' vectors matches the senses on {max((km == gold).mean(), (km != gold).mean()):.0%} of 12")

# 4. Frozen, mean-pooled features from layers 4, 8 and 12 for a sentiment classifier.
pos = ["great value and fast delivery", "i love this phone", "excellent battery life", "works perfectly every time",
       "the staff were friendly", "a brilliant purchase", "really happy with it", "clear sound and solid build"]
neg = ["it stopped working in a week", "terrible customer service", "the screen cracked immediately", "not worth the money",
       "slow and unreliable", "the battery dies by noon", "i want my money back", "poorly made and flimsy"]
def pooled(s, L):
    with torch.no_grad(): return bert(**tok(s, return_tensors="pt")).hidden_states[L][0].mean(0).numpy()
yy = np.array([1] * 8 + [0] * 8)
print()
for L in (4, 8, 12):
    F = np.stack([pooled(s, L) for s in pos + neg])
    acc = cross_val_score(LogisticRegression(max_iter=2000), F, yy, cv=4).mean()
    print(f"layer {L:2} frozen features: 4-fold accuracy {acc:.2f}")
`,
        out: `layer  same-sense  cross-sense  separation
    0      0.9625       0.9740     -0.0115
    1      0.8077       0.7982     +0.0095
    2      0.7697       0.7450     +0.0247
    3      0.7487       0.7207     +0.0279
    4      0.7225       0.7097     +0.0128
    5      0.7064       0.6990     +0.0074
    6      0.6948       0.6923     +0.0025
    7      0.6829       0.6907     -0.0078
    8      0.6635       0.6651     -0.0016
    9      0.6139       0.6229     -0.0090
   10      0.6279       0.6152     +0.0127
   11      0.6655       0.6562     +0.0093
   12      0.5726       0.5676     +0.0050

layer 0, same index, different meaning: cosine 1.000000
k-means on layer-0 'bank' vectors matches the senses on 75% of 12
k-means on layer-8 'bank' vectors matches the senses on 92% of 12

layer  4 frozen features: 4-fold accuracy 0.69
layer  8 frozen features: 4-fold accuracy 0.81
layer 12 frozen features: 4-fold accuracy 0.62`,
        notes: [
          { t: "p", text: "The domain word separated far less than 'bank' does in the lesson. For 'cell' in batteries against biology, separation peaked at +0.028 at layer 3 and hovered around zero elsewhere. A clean curve on one word does not transfer to yours. Measure your own polysemous terms before you rely on a layer for sense disambiguation." },
          { t: "p", text: "Placed at the same index, layer 0 gave cosine 1.000000 for 'cell' in two sentences with different meanings, so it is a static lookup plus position. That also explains why k-means on layer-0 'bank' vectors still matched the senses 75% of the time: river sentences put 'bank' near the end, so position alone leaks the label. Layer 8 reached 92%." },
          { t: "p", text: "Frozen layer-8 features gave the best sentiment accuracy (0.81), ahead of layer 4 (0.69) and layer 12 (0.62). With 16 sentences these numbers are noisy, but the shape matches the lesson: the last layer is specialised for the pre-training objective, and a middle layer is often the better general feature. GloVe vectors are not available offline here. The same-index layer-0 result is the static baseline the exercise asks for: a static table separates nothing." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: features taken from the wrong layer",
      body: [
        { t: "p", text: "**Symptom.** A word-sense classifier built on BERT features performed poorly despite strong published results for the same task." },
        { t: "p", text: "**Mechanism.** Features came from the embedding layer, which is a static lookup. Contextual information appears only in the layers above." },
        { t: "p", text: "**Fix.** Features come from middle layers chosen by a probe on validation data, and the probe is rerun when the base model changes." }
      ] }
  ],

  takeaways: [
    "Layer 0 of BERT is a static embedding table: over 45 ambiguous words, its nearest neighbours matched the labelled meaning at chance level (32.6% against 34.2%).",
    "Layer-0 vectors differ across sentences only because of positional embeddings — when a word sits at the same index, the cosine is exactly 1.0000.",
    "Word meaning was separated best at layers 7 to 9 (68% nearest-neighbour accuracy) and slightly less well at layer 12 (66.7%); avoid the bottom layers, and sweep the rest.",
    "Five polysemous words all started near-identical at layer 0 and ended separated at layer 12.",
    "In one example, a change of meaning moved `bank` far more (0.40 to 0.48) than a change of grammatical role (about 0.71): the model tracks meaning more than position in the sentence.",
    "BERT's final-layer cosines are compressed by anisotropy; read the gap between conditions, not the absolute value.",
    "ELMo's architecture — character CNN, two independent LSTMs — was superseded, but its finding that depth stratifies linguistic information was not.",
    "For frozen features, try several layers and measure; for anything else, fine-tune the whole model."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why do BERT's layer-0 vectors find the right word meaning only at chance level?",
      options: ["A measurement error", "Layer 0 has no context yet", "The sentences were too similar", "BERT cannot disambiguate it"],
      answer: 1,
      why: "Nothing at layer 0 has read the surrounding words yet. A word's vector is the same lookup in every sentence, plus a position, so the nearest neighbour is the use in the most similar position and not the one with the same meaning. That is what a static embedding is." },
    { stem: "Sense separation peaked at layer 4 and fell to layer 12. What does that imply?",
      options: ["Deeper layers are simply broken", "Top layers fit the pretraining task", "Layer 4 is always the best layer", "The model is overfitting its data"],
      answer: 1,
      why: "Over 45 words, accuracy rose to about 68% at layers 7 to 9 and was 66.7% at layer 12. The top layer is shaped most by masked-token prediction, which needs slightly different information. The loss is small here and depends on the task, so sweep the layers and measure." },
    { stem: "Why should you read the gap between conditions rather than the absolute cosine at BERT's final layer?",
      options: ["Cosine is undefined there", "Anisotropy compresses all cosines", "The vectors are not normalised", "Only the gap is computable"],
      answer: 1,
      why: "BERT's vectors share a large common direction, so cosines between almost any two of them are well above zero and their absolute size means little. The signal is that same-meaning pairs consistently score above different-meaning pairs, a gap a static embedding cannot produce at all." },
    { stem: "What was ELMo's lasting contribution?",
      options: ["Its character-level CNN encoder", "Depths hold different levels; mix them", "Bidirectional LSTM language models", "Subword tokenisation of the input"],
      answer: 1,
      why: "Its architecture was superseded within a year, but the layer-stratification finding held — and reproduces in BERT, a completely different architecture, where sense separation peaks mid-stack rather than at the top. Learning a weighted sum over layers rather than picking one is still the right default." }
  ] },

  interview: { title: "Interview", sub: "Contextual representations", questions: [
    { level: "Core", q: "What is the difference between static and contextual embeddings?",
      strong: "Static gives one vector per word type and cannot represent sense; contextual gives one per token occurrence.",
      answer: [{ t: "p", text: "A static embedding such as Word2Vec or GloVe is a lookup table with one row per word, so every occurrence of a word gets the same vector whatever the context. A contextual embedding produces a vector per occurrence, computed from the surrounding words. The consequence is measurable. I took 45 ambiguous words from SemCor, where people have labelled the meaning of each use, and checked whether each use's nearest neighbour had the same meaning. With BERT's layer 0, which is the embedding table before any attention, the answer was right 32.6% of the time, which is chance. At layer 9 it was 68.4%. A static embedding stays in that layer-0 state: it has one vector for `bank`, a word WordNet lists with 18 senses, so it must encode some average of them, and nothing downstream can recover the distinction. Contextual embeddings are not just more accurate; they can represent something static ones cannot." }] },
    { level: "Senior", q: "You are extracting frozen features from BERT. Which layer do you use?",
      strong: "Not the last one by default — sweep and measure, because sense separation peaks mid-stack.",
      answer: [{ t: "p", text: "Not `last_hidden_state` just because it is what the model returns first. The top layer has been shaped most by the pretraining objective, masked-token prediction for BERT, and that is rarely the downstream objective. When I measured word meaning across all thirteen layers, layers 7 to 9 were best at about 68% and the last layer was slightly lower at 66.7%, while the bottom layers were much worse. So for a semantic task I would start in the upper middle; for syntactic tasks, probing studies usually find the useful information a bit lower. But the real answer is to sweep and measure on the actual task, because it is cheap: run the encoder once with `output_hidden_states=True` and train a light classifier per layer. If I don't want to pick, I would concatenate a few layers or learn a scalar weight per layer, which is what ELMo did in 2018. And if fine-tuning the whole encoder is affordable, that usually beats frozen features from any layer." }] },
    { level: "Senior", q: "Why did BERT replace ELMo so quickly?",
      strong: "Parallelism and genuine bidirectionality, plus the shift from frozen features to fine-tuning.",
      answer: [{ t: "p", text: "Three things, and they compound. First, parallelism: ELMo's LSTMs are sequential along the time axis, so training time scales with sequence length and you can't use the hardware efficiently. Attention has no such dependency, so the whole sequence processes at once — which is what made it practical to train much larger models on much more text, and scale was where most of the gain came from. Second, genuine bidirectionality: ELMo runs a left-to-right LSTM and a right-to-left LSTM independently and concatenates them, so no single representation ever sees both directions jointly. BERT's masked language modelling objective lets every layer attend in both directions at once, which is a strictly richer conditioning. Third, the usage pattern changed. ELMo was designed as a frozen feature extractor you bolted onto a task-specific architecture; BERT established fine-tuning the entire encoder with a small head, which works better and removed the need to design task architectures at all. What survived from ELMo is the layer-stratification insight — that different depths carry different linguistic levels and the right depth depends on the task. That reproduces in BERT despite the completely different architecture: I measured sense separation peaking at layer 4 and falling by layer 12." }] }
  ] }
});
