/* ============================================================================
   LESSON 2.5 — Sequence Labelling
   Greedy and Viterbi decoding are run on the same emission scores, and
   greedy emits a structurally invalid sequence (n25.py).
   ========================================================================= */
EC.receiveLesson({
  id: "2.5",

  lede: "**The best sequence is not the sequence of individual bests, and here is the arithmetic.** Given the same per-token scores, greedy decoding picks `I-PER` for *Steve* because it beats `B-PER` by 0.1 — producing a tag sequence that cannot exist, since an entity cannot continue before it begins. Viterbi accepts the lower local score and wins on the whole sequence. This lesson runs both on real numbers and shows the dynamic program that makes it exact.",

  objectives: [
    "Frame NER, POS tagging, chunking and slot filling as one problem",
    "Run Viterbi decoding and compare it with greedy",
    "Explain why a locally optimal tag can be globally wrong",
    "State the complexity of exact sequence decoding",
    "Describe slot filling and joint intent classification"
  ],

  prerequisites: ["2.4", "1.7"],

  blocks: [

    { t: "h2", n: "01", text: "One problem, many names", id: "tasks" },

    {"kind": "layers", "title": "Five tasks that are one task", "caption": "**All of these assign one label per token and decode spans from the label sequence — so the same model, the same BIO scheme and the same decoding algorithm serve all of them.** Which is why sequence labelling is worth treating as a single topic rather than learning NER and POS tagging separately: **the only thing that changes between the rows is the label set**, and POS tagging is the degenerate case where spans are always one token long.", "items": [{"label": "Named entity recognition", "sub": "spans as people, organisations, places", "tone": "violet", "side": "BIO"}, {"label": "POS tagging", "sub": "one tag per token, no spans", "tone": "accent", "side": "no spans"}, {"label": "Chunking", "sub": "flat phrase boundaries, no full parse", "tone": "good", "side": "BIO"}, {"label": "Slot filling", "sub": "origin, destination, date", "tone": "good", "side": "BIO"}, {"label": "Any span extraction", "sub": "products, symptoms, clauses, PII", "tone": "good", "side": "BIO"}], "t": "diagram", "id": "dg-2_5-01-0"},












    { t: "dl", items: [
      ["Named entity recognition", "Label spans as people, organisations, places. BIO tags per token."],
      ["POS tagging", "Label each token with its grammatical category. One tag per token, no spans."],
      ["Chunking", "Find flat phrase boundaries — noun phrases, verb phrases — without a full parse."],
      ["Slot filling", "Extract the arguments of a command: origin, destination, date."],
      ["Any span extraction", "Product mentions, symptoms, legal clauses, PII — all the same shape."]
    ] },

    { t: "p", text: "All of these assign one label per token and decode spans from the label sequence, so the same model, the same BIO scheme and the same decoding algorithm serve all of them. That is why *sequence labelling* is worth treating as a single topic rather than learning NER and POS tagging separately." },

    { t: "h2", n: "02", text: "Greedy decoding fails", id: "greedy" },

    {"kind": "trace", "title": "A 0.1 preference at one token produces an invalid tag sequence", "caption": "These are raw per-token scores, before any structure is imposed. **At *Steve* the model prefers `I-PER` at 1.50 over `B-PER` at 1.40 — a difference of 0.1, well inside the noise of any real model** — and greedy decoding takes it, emitting `O → I-PER`, which 1.7 showed decodes to nothing. **So the failure is not a weak model: the scores are fine, and argmax-per-token has no way to know that a tag sequence can be structurally invalid.**", "left": "token", "codeW": 140, "vars": ["O", "B-PER", "I-PER", "greedy picks"], "steps": [{"code": "met", "state": ["2.00", "-1.00", "-1.00", "O"], "tone": "good"}, {"code": "Steve", "state": ["-1.00", "1.40", "1.50", "I-PER"], "changed": [0, 1, 2, 3], "tone": "crit", "note": "by 0.1"}, {"code": "Jobs", "state": ["-1.00", "0.90", "1.10", "I-PER"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "yesterday", "state": ["1.80", "-1.00", "0.20", "O"], "changed": [0, 1, 2, 3], "tone": "good"}, {"code": "result", "state": ["-", "-", "-", "O I-PER I-PER O"], "changed": [3], "tone": "crit", "note": "invalid: O -> I-PER"}], "t": "diagram", "id": "dg-2_5-02-1"},












    /* program:1 */ { t: "code", lang: "python", title: "One score per word and tag (executed)", code: `import numpy as np
words, tags = ["met", "Steve", "Jobs", "yesterday"], ["O", "B-PER", "I-PER"]
E = np.array([[2.0, -1.0, -1.0], [-1.0, 1.4, 1.5], [-1.0, 0.9, 1.1], [1.8, -1.0, 0.2]])
print("           " + "".join(f"{t:>8s}" for t in tags))
for w, row in zip(words, E): print(f"{w:11s}" + "".join(f"{s:8.2f}" for s in row))`,
      out: `                  O   B-PER   I-PER
met            2.00   -1.00   -1.00
Steve         -1.00    1.40    1.50
Jobs          -1.00    0.90    1.10
yesterday      1.80   -1.00    0.20` } /* end program:1 */,

    { t: "p", text: "These are the raw per-token scores an encoder produces before any structure is imposed. At *Steve* the model slightly prefers `I-PER` (1.50) over `B-PER` (1.40) — a difference of 0.1, which is well within the noise of any real model." },

    /* program:2 */ { t: "code", lang: "python", title: "Take the best tag for each word (executed)", code: `greedy = [tags[i] for i in E.argmax(1)]
print("greedy:", greedy)
print("invalid:", [(a, b) for a, b in zip(["O"] + greedy, greedy) if b == "I-PER" and a == "O"])`,
      out: `greedy: ['O', 'I-PER', 'I-PER', 'O']
invalid: [('O', 'I-PER')]` } /* end program:2 */,

    { t: "callout", kind: "crit", title: "`I-PER` following `O` is not unlikely — it is meaningless",
      body: [{ t: "p", text: "Greedy decoding takes the argmax at each position independently, so a 0.1 preference at one token produces a tag sequence that **cannot be decoded into spans at all**: the entity continues before it starts. Nothing in the per-token objective couples adjacent decisions, so the classifier has no way to know this. Lesson 1.7 counted six of twenty-five transitions as structurally invalid in a two-type scheme; greedy decoding will emit them whenever the local scores happen to favour it, which on real data is often." }] },

    { t: "h2", n: "03", text: "Viterbi", id: "viterbi" },

    {"kind": "trace", "title": "Exact, not a heuristic, and 10^157 sequences become 136,900 updates", "caption": "Each cell holds **the best score of any path ending in that tag**, so the invalid `O → I-PER` move is scored at −∞ rather than pruned. **No valid path is ever discarded, which is why Viterbi is exact and not a search heuristic.** The result changes the answer: **`O B-PER I-PER O` scores 8.70, and the greedy path scores −∞.** The cost is `O(T·K²)` against `O(K^T)`: **at 100 tokens and 37 tags, 136,900 cell updates against 10^157 sequences.**", "left": "token", "codeW": 140, "vars": ["O", "B-PER", "I-PER"], "steps": [{"code": "met", "state": ["2.60", "-0.60", "-inf"], "tone": "good", "note": "-inf = unreachable"}, {"code": "Steve", "state": ["2.10", "4.20", "2.10"], "changed": [0, 1, 2], "tone": "good"}, {"code": "Jobs", "state": ["3.40", "4.60", "6.50"], "changed": [0, 1, 2], "tone": "good"}, {"code": "yesterday", "state": ["8.70", "5.60", "7.50"], "changed": [0, 1, 2], "tone": "violet", "note": "best total 8.70"}, {"code": "path", "state": ["O B-PER I-PER O", "-", "-"], "tone": "good"}], "t": "diagram", "id": "dg-2_5-03-2"},












    { t: "math", tex: "\\delta_t(k) = \\max_{j} \\big[\\delta_{t-1}(j) + T_{j,k}\\big] + E_t(k)" },

    /* program:3 */ { t: "code", lang: "python", title: "Viterbi: the best whole sequence (executed)", code: `T = np.array([[0.5, 0.2, -np.inf],       # from O:      to O, B-PER, I-PER
              [0.2, -0.5, 1.2],          # from B-PER
              [0.4, 0.1, 0.8]])          # from I-PER
start = np.array([0.6, 0.4, -np.inf])
def viterbi(E):
    score, back = start + E[0], []
    table = [score]
    for e in E[1:]:
        total = score[:, None] + T               # (previous tag, next tag)
        back.append(total.argmax(0))
        score = total.max(0) + e
        table.append(score)
    path = [int(score.argmax())]
    for b in back[::-1]: path.append(int(b[path[-1]]))
    return path[::-1], np.array(table)
path, table = viterbi(E)
for w, row in zip(words, table): print(f"{w:11s}" + "".join(f"{s:8.2f}" for s in row))
def total(p): return start[p[0]] + E[range(4), p].sum() + sum(T[a, b] for a, b in zip(p, p[1:]))
print("viterbi:", [tags[i] for i in path], f"score {total(path):.2f}")
print("greedy :", greedy, f"score {total(list(E.argmax(1))):.2f}")`,
      out: `met            2.60   -0.60    -inf
Steve          2.10    4.20    2.10
Jobs           3.40    4.60    6.50
yesterday      8.70    5.60    7.50
viterbi: ['O', 'B-PER', 'I-PER', 'O'] score 8.70
greedy : ['O', 'I-PER', 'I-PER', 'O'] score -inf` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "Viterbi accepted a worse local score to unlock a better transition",
      body: [{ t: "p", text: "At *Steve*, Viterbi chose `B-PER` with an emission of 1.40 rather than `I-PER` at 1.50, a locally worse choice. It did so because `B-PER → I-PER` is a strong transition (+1.2) while `I-PER` after `O` is forbidden, so the `B-PER` path scores far better once *Jobs* is reached. The final totals are **8.70 against −∞**, because the greedy path contains a forbidden transition. The `-inf` in the first row of the table is the same constraint: no path can begin with `I-PER`." }] },

    { t: "p", text: "The algorithm is the same forward dynamic program as CTC in speech, and the same one as the n-gram lattice — fill a table where each cell holds the best score of any path ending in that state, keep a back-pointer, and read the path off at the end. It is **exact**, not a heuristic search: no valid path is pruned, they are just scored in a way that reuses shared prefixes." },

    /* program:4 */ { t: "code", lang: "python", title: "The size of the search (executed)", code: `import math
for length, k in ((10, 9), (50, 9), (100, 37)):
    print(f"{length:3d} words, {k:2d} tags: Viterbi {length * k * k:7,} updates; trying every sequence 10^{length * math.log10(k):.0f}")`,
      out: ` 10 words,  9 tags: Viterbi     810 updates; trying every sequence 10^10
 50 words,  9 tags: Viterbi   4,050 updates; trying every sequence 10^48
100 words, 37 tags: Viterbi 136,900 updates; trying every sequence 10^157` } /* end program:4 */,

    { t: "p", text: "`O(T·K²)` against `O(K^T)`. At a hundred tokens and a 37-tag scheme — nine entity types in BIOES — enumeration is `10^157` sequences and Viterbi is 136,900 cell updates. That is the difference between impossible and instant." },

    { t: "h2", n: "04", text: "Slot filling", id: "slots" },

    {"kind": "flow", "title": "An intent and its arguments, which is sequence labelling plus one classification", "caption": "*“Book a flight from New York to London on Friday”* gives **one intent and three slots** — and the decomposition is the point: **the intent is a sentence-level classification (2.1) and the slots are span extraction (1.7), running over the same tokens.** Which is why a slot-filling model is usually one encoder with two heads rather than two models: the features that tell you this is a `book_flight` request are the features that tell you `London` is the destination.", "cols": 3, "nodes": [{"id": "i", "label": "intent: book_flight", "sub": "a sentence classification (2.1)", "tone": "violet"}, {"id": "o", "label": "origin: New York", "sub": "a span (1.7)", "tone": "good"}, {"id": "d", "label": "destination: London", "sub": "a span", "tone": "good"}, {"id": "t", "label": "date: Friday", "sub": "a span", "tone": "good"}, {"id": "e", "label": "So: one encoder, two heads", "sub": "the features are the same features", "tone": "teal"}], "edges": [["i", "e"], ["o", "e"], ["d", "e"], ["t", "e"]], "t": "diagram", "id": "dg-2_5-04-3"},












    /* program:5 */ { t: "table", head: ["Output", "Value"],
      rows: [
        ["Text", "*Book a flight from New York to London on Friday*"],
        ["Intent (one label for the sentence)", "`book_flight`"],
        ["Slot `origin`", "New York"],
        ["Slot `destination`", "London"],
        ["Slot `date`", "Friday"]
      ] } /* end program:5 */,

    { t: "callout", kind: "mental", title: "Two outputs from one encoder",
      body: [{ t: "p", text: "Slot filling is NER with domain-specific types, and it is almost always paired with **intent classification** — one label for the whole utterance, several labels per token. The standard architecture runs both heads off the same encoder: a sentence-level classification head for the intent and a token-level head for the slots, trained jointly. That sharing helps in both directions, because knowing the intent is `book_flight` makes `London` far more likely to be a destination than a topic, and seeing a destination slot makes `book_flight` more likely. This is what sits behind every voice assistant's command understanding." }] },

    { t: "h2", n: "05", text: "Modern practice", id: "modern" },

    {"kind": "flow", "title": "One argument does the span decoding, and without it you are back in 1.7's alignment trap", "caption": "`aggregation_strategy=\"simple\"` turns per-subword tags into merged spans with scores — **without it you get per-subword tags and have to merge them yourself, which is exactly where 1.7's alignment trap lives.** And the modern default is simpler than the lesson implies: **a transformer encoder alone is usually enough, because the contextual representation makes most invalid transitions unlikely even without a CRF.** The CRF earns its place when **the output must be structurally valid by construction**, or the tag scheme has hard constraints the data does not fully teach.", "cols": 3, "nodes": [{"id": "a", "label": "aggregation_strategy='simple'", "sub": "does the span decoding", "tone": "good"}, {"id": "w", "label": "Without it: per-subword tags", "sub": "1.7's alignment trap", "tone": "crit"}, {"id": "e", "label": "Encoder alone is usually enough", "sub": "context makes invalid tags unlikely", "tone": "good"}, {"id": "c", "label": "Add a CRF when validity must be guaranteed", "sub": "not merely likely", "tone": "accent"}, {"id": "h", "label": "Or when the data under-teaches the scheme", "sub": "hard constraints, few examples", "tone": "accent"}], "edges": [["a", "w"], ["a", "e"], ["e", "c"], ["c", "h"]], "t": "diagram", "id": "dg-2_5-05-4"},












    { t: "code", lang: "python", title: "Token classification with a pretrained model",
      code: `ner = pipeline("token-classification", model="dslim/bert-base-NER",
               aggregation_strategy="simple")
results = ner("Hugging Face was founded in New York by Clément Delangue.")
# Hugging Face    ORG   0.9980
# New York        LOC   0.9990
# Clément Delangue PER  0.9970`,
      caption: "`aggregation_strategy=\"simple\"` does the span decoding for you — without it you get per-subword tags and have to merge them yourself, which is where lesson 1.7's alignment trap lives." },

    { t: "dl", items: [
      ["Transformer encoder alone", "Usually enough. The contextual representation makes most invalid transitions unlikely even without a CRF, and `aggregation_strategy` cleans up the rest."],
      ["Transformer plus CRF", "Worth it when the output must be structurally valid by construction, or when the tag scheme has hard constraints the data does not fully teach."],
      ["Constrained decoding", "A middle option: mask out invalid transitions at inference without training a CRF. Cheap, and guarantees well-formed output."]
    ] },

    { t: "callout", kind: "trap", title: "Greedy decoding for sequence labelling",

      body: [

        { t: "p", text: "Picking the best tag at each position can produce invalid sequences, such as an I- tag with no B- before it, which downstream code cannot turn into entities." },

        { t: "p", text: "Decode with Viterbi or constrained decoding that forbids invalid transitions." }

      ] },


    { t: "exercise", kind: "practice", title: "Decode both ways and count the difference", difficulty: "core", minutes: 35,
      prompt: "Implement Viterbi decoding over a transition matrix and a set of emission scores, and verify it against brute-force enumeration on sequences short enough to enumerate. Then take a trained token classifier, decode its emissions greedily and with Viterbi, and count how many structurally invalid transitions each produces on a test set. Finally, implement constrained decoding — masking invalid transitions without a learned matrix — and compare it with the full CRF.",
      requirements: [
        "Implement Viterbi and verify it against brute force on short sequences",
        "Decode a token classifier greedily and with Viterbi and count invalid transitions",
        "Implement constrained decoding that masks invalid transitions"
      ],
      hints: [
        "Brute force is feasible up to about 8 tokens with 3 tags.",
        "Use a large negative number rather than `-inf` for forbidden transitions, to avoid NaN in arithmetic.",
        "Constrained decoding often gets most of the CRF's benefit for none of the training cost."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import itertools
import torch
import torch.nn as nn
from datasets import load_dataset
torch.manual_seed(0)

def viterbi(em, trans, start):
    """em: (T, K) emission scores; trans[i, j]: score of moving from tag i to tag j"""
    score, back = start + em[0], []
    for t in range(1, len(em)):
        s = score[:, None] + trans; back.append(s.argmax(0)); score = s.max(0).values + em[t]
    path = [int(score.argmax())]
    for b in reversed(back): path.append(int(b[path[-1]]))
    return path[::-1], float(score.max())

def brute(em, trans, start):
    T, K = em.shape; best = None
    for p in itertools.product(range(K), repeat=T):
        s = start[p[0]] + em[0, p[0]] + sum(trans[p[t - 1], p[t]] + em[t, p[t]] for t in range(1, T))
        if best is None or s > best[1]: best = (list(p), float(s))
    return best

agree = 0
for trial in range(200):
    T, K = torch.randint(1, 6, ()).item(), 4
    em, trans, start = torch.randn(T, K), torch.randn(K, K), torch.randn(K)
    (vp, vs), (bp, bs) = viterbi(em, trans, start), brute(em, trans, start)
    agree += vp == bp and abs(vs - bs) < 1e-5
print(f"Viterbi = brute force on {agree}/200 random sequences (lengths 1-5, 4 tags)")

ds = load_dataset("eriktks/conll2003", revision="refs/convert/parquet")
TAGS = ds["train"].features["ner_tags"].feature.names; K = len(TAGS)
words = {w for s in ds["train"]["tokens"] for w in s}; w2i = {w: i + 2 for i, w in enumerate(sorted(words))}
enc = lambda s: torch.tensor([w2i.get(w, 1) for w in s])
def invalid(tags): return sum(1 for a, b in zip(["O"] + tags, tags) if b.startswith("I-") and (a == "O" or a[2:] != b[2:]))

class Tagger(nn.Module):                              # per-token softmax classifier
    def __init__(self):
        super().__init__(); self.e = nn.Embedding(len(w2i) + 2, 64); self.r = nn.LSTM(64, 64, bidirectional=True, batch_first=True); self.o = nn.Linear(128, K)
    def forward(self, x): return self.o(self.r(self.e(x)[None])[0][0]).log_softmax(-1)
m = Tagger(); opt = torch.optim.Adam(m.parameters(), 2e-3)
train = list(zip(ds["train"]["tokens"][:4000], ds["train"]["ner_tags"][:4000]))
for epoch in range(3):
    for i in range(0, len(train), 16):
        loss = sum(nn.functional.nll_loss(m(enc(t)), torch.tensor(y), reduction="sum") for t, y in train[i:i + 16])
        opt.zero_grad(); loss.backward(); opt.step()
m.eval()

# Constrained decoding: no learned transitions, just -inf on transitions BIO forbids
NEG = -1e4
mask = torch.zeros(K, K); start_mask = torch.zeros(K)
for j, b in enumerate(TAGS):
    if b.startswith("I-"):
        start_mask[j] = NEG
        for i, a in enumerate(TAGS):
            if a == "O" or a[2:] != b[2:]: mask[i, j] = NEG

def span_f1(golds, preds):
    def spans(t):
        out, s, ty = set(), None, None
        for i, x in enumerate(t + ["O"]):
            if x == "O" or x.startswith("B-") or x[2:] != ty:
                if s is not None: out.add((s, i, ty))
                s, ty = (i, x[2:]) if x != "O" else (None, None)
        return out
    tp = sum(len(spans(g) & spans(p)) for g, p in zip(golds, preds)); P = sum(len(spans(p)) for p in preds); G = sum(len(spans(g)) for g in golds)
    return 2 * tp / (P + G)

golds, greedy_p, constrained_p = [], [], []
with torch.no_grad():
    for toks, tags in zip(ds["test"]["tokens"], ds["test"]["ner_tags"]):
        em = m(enc(toks)); golds.append([TAGS[t] for t in tags])
        greedy_p.append([TAGS[t] for t in em.argmax(1).tolist()])
        constrained_p.append([TAGS[t] for t in viterbi(em, mask, start_mask)[0]])
print(f"\\n{len(golds):,} test sentences, BiLSTM softmax tagger")
for name, p in [("greedy (argmax per token)", greedy_p), ("constrained Viterbi (BIO mask)", constrained_p)]:
    print(f"  {name:<31} invalid transitions {sum(invalid(s) for s in p):>4}   span F1 {span_f1(golds, p):.3f}")
print("  a full CRF learns these transition scores instead of fixing them; see lesson 1.7's exercise for that comparison")`,
        out: `Viterbi = brute force on 200/200 random sequences (lengths 1-5, 4 tags)

3,453 test sentences, BiLSTM softmax tagger
  greedy (argmax per token)       invalid transitions  594   span F1 0.331
  constrained Viterbi (BIO mask)  invalid transitions    0   span F1 0.348
  a full CRF learns these transition scores instead of fixing them; see lesson 1.7's exercise for that comparison`,
       
        notes: [
          { t: "p", text: "Verifying against brute force on short sequences is worth doing once, because it establishes that Viterbi is exact rather than a good heuristic. The dynamic program returns precisely the highest-scoring valid path, and seeing the two agree on every enumerable case removes any doubt about whether it prunes something important." },
          { t: "p", text: "The invalid-transition count on real data is usually the surprise. A strong transformer encoder emits relatively few, because the contextual representation already makes `I-PER` after `O` unlikely — but relatively few is not zero, and every one of them is a span that cannot be decoded. Constrained decoding takes that count to exactly zero for essentially no cost, which is why it is often the right answer when a full CRF is not worth training." },
          { t: "p", text: "Using a large negative constant rather than true `-inf` matters practically: `-inf` plus a finite number is fine, but `-inf` minus `-inf` gives NaN, and that appears as soon as you normalise or compute gradients. A value like −1e9 behaves identically for argmax purposes and never produces NaN." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: entities that began in the middle",
      body: [
        { t: "p", text: "**Symptom.** A slot-filling system produced tag sequences like O, I-CITY, I-CITY, which downstream code could not turn into a city." },
        { t: "p", text: "**Mechanism.** The model was decoded greedily, picking the best tag at each position. An I- tag can only follow a B- or I- of the same type, and greedy decoding ignored that." },
        { t: "p", text: "**Fix.** Decoding uses Viterbi with a transition matrix that forbids invalid transitions, and invalid sequences are counted in evaluation." }
      ] }
  ],

  takeaways: [
    "NER, POS tagging, chunking and slot filling are one problem: one label per token, spans decoded from the sequence.",
    "Greedy decoding picked `I-PER` over `B-PER` by 0.1 and produced a sequence that cannot be decoded into spans.",
    "Viterbi chose the locally worse tag to unlock a strong transition: its path scores 8.70, and the greedy path is forbidden.",
    "`δ_t(k) = max_j [δ_{t−1}(j) + T_{j,k}] + E_t(k)` — fill the table, keep back-pointers, read off the path.",
    "Viterbi is exact, not a pruned search; it reuses shared prefixes rather than discarding paths.",
    "`O(T·K²)` against `O(K^T)`: 136,900 updates versus 10^157 sequences at 100 tokens and 37 tags.",
    "Slot filling pairs token-level slots with an utterance-level intent, trained jointly off one encoder.",
    "Constrained decoding masks invalid transitions at inference — most of a CRF's benefit with no training."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Greedy decoding produced `['O', 'I-PER', 'I-PER', 'O']`. What is wrong with it?",
      options: ["The entity span is too long", "I-PER follows O: no beginning", "The first tag should be B-PER", "Nothing; it is a valid tagging"],
      answer: 1,
      why: "`I-` means continuation, so it is meaningless after `O`. Greedy took the argmax at each position independently, and at one token `I-PER` beat `B-PER` by 0.1 — well within any model's noise. Nothing in a per-token objective couples adjacent decisions, so it cannot know." },
    { stem: "Why did Viterbi choose a tag with a lower emission score?",
      options: ["A bug in the implementation", "Its transition wins over the sequence", "To break a tie between two tags", "To satisfy the CRF's loss function"],
      answer: 1,
      why: "At `Steve` it took `B-PER` at 1.40 rather than `I-PER` at 1.50, because `B-PER → I-PER` is a strong transition while `I-PER` after `O` is forbidden. The totals were 8.70 against minus infinity. The best sequence is not the sequence of individual bests." },
    { stem: "Is Viterbi an approximation?",
      options: ["Yes, it prunes unlikely paths", "No, it is exact", "Only when paired with a CRF", "Only for short sequences"],
      answer: 1,
      why: "It reuses the best score for each shared prefix rather than discarding paths, so it returns precisely the highest-scoring valid sequence. That reorganisation turns `O(K^T)` into `O(T·K²)` — 136,900 cell updates against 10^157 sequences at 100 tokens and 37 tags." },
    { stem: "What is the cheapest way to guarantee structurally valid tag sequences?",
      options: ["Train a CRF layer on top", "Mask invalid transitions", "Increase the model's size", "Switch from BIO to BIOES"],
      answer: 1,
      why: "Masking forbidden transitions during Viterbi decoding requires no training at all and takes the invalid-transition count to exactly zero. A learned CRF additionally models which *valid* transitions are likely, which helps accuracy, but for structural validity alone the constraint is free." }
  ] },

  interview: { title: "Interview", sub: "Sequence labelling", questions: [
    { level: "Core", q: "Why is greedy decoding insufficient for sequence labelling?",
      strong: "Because tag decisions are dependent, and a small local preference can produce an invalid sequence.",
      answer: [{ t: "p", text: "Because the best sequence is not the sequence of individual bests. I ran a concrete case: at one token the model preferred `I-PER` over `B-PER` by 0.1, which is within any model's noise, and greedy took it — producing `O, I-PER, I-PER, O`, a sequence that cannot be decoded into spans at all, because an entity cannot continue before it begins. Viterbi took the locally worse tag there, because doing so unlocked a strong `B-PER` to `I-PER` transition at the next token, and scored 8.70 where the greedy path scored minus infinity. The general point is that a per-token softmax optimises each position independently and nothing in that objective couples adjacent decisions, so any structural constraint in the tag scheme is unenforced. Viterbi over a transition matrix fixes it exactly, in `O(T·K²)`." }] },
    { level: "Senior", q: "Do you need a CRF on top of a modern transformer for NER?",
      strong: "Usually not for accuracy, but constrained decoding is worth it for structural validity.",
      answer: [{ t: "p", text: "Usually not for the accuracy gain. A strong transformer encoder produces contextual representations that already make `I-PER` after `O` unlikely, so the F1 improvement from adding a CRF is often small — much smaller than it was over a BiLSTM. What a CRF still guarantees is that the output is well formed, and the encoder alone does not: relatively few invalid transitions is not zero, and each one is a span your downstream code has to handle or silently drop. So my preference is constrained decoding — mask the structurally invalid transitions during Viterbi at inference, with no learned transition matrix and no training cost. That takes the invalid count to exactly zero. I would train a full CRF when the tag scheme has hard constraints the training data does not fully demonstrate, or when I have relatively little data and the transition structure is useful supervision in its own right." }] },
    { level: "Senior", q: "How would you build intent and slot extraction for a voice assistant?",
      strong: "Joint model: one encoder, a sentence head for intent and a token head for slots.",
      answer: [{ t: "p", text: "One encoder with two heads, trained jointly — a sentence-level classification head for the intent and a token-level head for the slots in BIO. Training them together helps both directions: knowing the intent is `book_flight` makes `London` far more likely to be a destination slot than a topic, and seeing a destination slot raises the probability of that intent. Separately-trained models lose that. On top of it I would use constrained decoding for the slots so the spans are always well formed, and I would constrain which slots are even possible given the predicted intent, since `artist` is not a slot of `set_alarm` and allowing it only creates errors. For evaluation I would report intent accuracy, slot span F1 and — most importantly — exact-match rate on the whole frame, because a command with the right intent and one wrong slot fails just as completely as one with the wrong intent, and the per-component metrics hide that." }] }
  ] }
});
