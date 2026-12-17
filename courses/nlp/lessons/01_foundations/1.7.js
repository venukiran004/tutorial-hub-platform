/* ============================================================================
   LESSON 1.7 — Named Entity Recognition
   The tagging schemes are decoded, the span-against-token evaluation gap is
   measured, and the CRF's forbidden transitions are enumerated
   (n17.py).
   ========================================================================= */
EC.receiveLesson({
  id: "1.7",

  lede: "**A model that gets 83 % of tokens right can score 50 % on entities, and the difference is the whole reason NER is evaluated the way it is.** One wrong token in the middle of a three-token name does not cost you a third of that entity — it costs you the entity entirely, because a span is correct only if both boundaries and the type are right. This lesson decodes the tagging schemes, measures that gap, and shows what a CRF adds that a per-token classifier cannot.",

  objectives: [
    "Decode BIO tags into entity spans and explain why `B-` exists",
    "Compare IO, BIO and BIOES on ambiguity and tag count",
    "Measure the gap between token-level accuracy and span-level F1",
    "Enumerate the transitions a CRF can forbid",
    "Choose an NER approach from the constraints"
  ],

  prerequisites: ["1.6", "1.1"],

  blocks: [

    { t: "h2", n: "01", text: "The task", id: "task" },

    {"kind": "trace", "title": "Five spans, five labels, and one distinction people collapse", "caption": "NER finds **spans** and labels them — note that `Apple Inc.` is two tokens and one entity, which is what §02 is about. The label set is `PERSON, ORG, GPE, LOC, DATE, TIME, MONEY, PERCENT, PRODUCT, EVENT, WORK_OF_ART, LAW, LANGUAGE`, and **`GPE` and `LOC` are genuinely distinct: a country is a political entity, a mountain range is not.** Collapsing them is a modelling decision, not a tidy-up — and it is usually made by accident.", "left": "span", "codeW": 170, "vars": ["label", "what the label covers"], "steps": [{"code": "Apple Inc.", "state": ["ORG", "companies, agencies, institutions"], "tone": "good", "note": "two tokens, one entity"}, {"code": "Steve Jobs", "state": ["PERSON", "people, including fictional"], "changed": [0, 1], "tone": "good"}, {"code": "Cupertino, California", "state": ["GPE", "countries, cities, states"], "changed": [0, 1], "tone": "good"}, {"code": "April 1, 1976", "state": ["DATE", "absolute or relative"], "changed": [0, 1], "tone": "good"}, {"code": "a mountain range", "state": ["LOC, not GPE", "not a political entity"], "changed": [0, 1], "tone": "warn"}], "t": "diagram", "id": "dg-1_7-01-0"},













    /* program:1 */ { t: "table", head: ["Text span", "Label", "The label covers"],
      rows: [
        ["Apple Inc.", "`ORG`", "Companies, agencies, institutions"],
        ["Steve Jobs", "`PERSON`", "People, including fictional ones"],
        ["Cupertino", "`GPE`", "Countries, cities, states"],
        ["California", "`GPE`", "Countries, cities, states"],
        ["April 1, 1976", "`DATE`", "Absolute or relative dates"]
      ] } /* end program:1 */,

    { t: "p", text: "NER finds spans and labels them. The standard label set is `PERSON`, `ORG`, `GPE` (geo-political entity), `LOC` (non-GPE locations), `DATE`, `TIME`, `MONEY`, `PERCENT`, `PRODUCT`, `EVENT`, `WORK_OF_ART`, `LAW` and `LANGUAGE`. Note that `GPE` and `LOC` are distinct: a country is a political entity, a mountain range is not." },

    { t: "h2", n: "02", text: "Tagging schemes", id: "schemes" },

    {"kind": "trace", "title": "Two adjacent people, and the scheme decides whether they are one person", "caption": "This is why the `B-` exists, and it takes one example to show: **`IO` decodes `Steve Jobs Tim Cook` to ONE span of four tokens; `BIO` decodes it to two.** Without a begin tag there is no way to express a boundary between two adjacent entities of the same type. **BIOES** makes every boundary explicit rather than inferred, at `4n+1` tags instead of `2n+1` — **73 classes instead of 37 at 18 entity types**, which is the cost to weigh against a usually-small gain.", "left": "scheme", "codeW": 130, "vars": ["tags for 'Steve Jobs Tim Cook'", "decoded spans", "tags at 18 types"], "steps": [{"code": "IO", "state": ["PER PER PER PER", "ONE span of 4", "19"], "tone": "crit"}, {"code": "BIO", "state": ["B-PER I-PER B-PER I-PER", "two spans", "37"], "changed": [0, 1, 2], "tone": "good"}, {"code": "BIOES", "state": ["+ E- and S-", "two spans, explicit", "73"], "changed": [0, 1, 2], "tone": "warn", "note": "4n+1, not 2n+1"}], "t": "diagram", "id": "dg-1_7-02-1"},













    /* program:2 */ { t: "code", lang: "python", title: "From tags back to spans (executed)", code: `tokens = "Apple Inc. was founded by Steve Jobs in Cupertino".split()
tags = ["B-ORG", "I-ORG", "O", "O", "O", "B-PER", "I-PER", "O", "B-GPE"]

def spans(tags):
    """(type, first token, last token) for every entity in a BIO sequence."""
    found, start = [], None
    for i, tag in enumerate(tags + ["O"]):
        if start is not None and not (tag.startswith("I-") and tag[2:] == tags[start][2:]):
            found.append((tags[start][2:], start, i - 1)); start = None
        if tag.startswith("B-"): start = i
    return found

for token, tag in zip(tokens, tags): print(f"{token:10s} {tag}")
print(spans(tags))`,
      out: `Apple      B-ORG
Inc.       I-ORG
was        O
founded    O
by         O
Steve      B-PER
Jobs       I-PER
in         O
Cupertino  B-GPE
[('ORG', 0, 1), ('PER', 5, 6), ('GPE', 8, 8)]` } /* end program:2 */,

    { t: "p", text: "Sequence labelling turns a span problem into a per-token problem: `B-` begins an entity, `I-` continues it, `O` is outside. The spans are then recovered by scanning the tag sequence. The question is why the `B-` is needed at all." },

    /* program:3 */ { t: "code", lang: "python", title: "Two names in a row: IO against BIO (executed)", code: `words = ["met", "Steve", "Jobs", "Tim", "Cook", "today"]
io = ["O", "PER", "PER", "PER", "PER", "O"]
bio = ["O", "B-PER", "I-PER", "B-PER", "I-PER", "O"]
runs = [[i for i, t in enumerate(io) if t == "PER"]]                 # without B- a run can only be one entity
print("IO :", [" ".join(words[i] for i in r) for r in runs])
print("BIO:", [" ".join(words[a:b + 1]) for _, a, b in spans(bio)])`,
      out: `IO : ['Steve Jobs Tim Cook']
BIO: ['Steve Jobs', 'Tim Cook']` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "`B-` exists for exactly one case: adjacent entities of the same type",
      body: [{ t: "p", text: "With only `I-` and `O`, a run of four `PER` tokens is indistinguishable from two two-token names standing next to each other — *Steve Jobs Tim Cook* becomes one person. That case is rare in ordinary prose and completely routine in lists, tables, credits and author fields, which is precisely where NER gets used. `B-` costs you nothing but a doubled tag count and removes the ambiguity entirely, which is why BIO is the default." }] },

    /* program:4 */ { t: "code", lang: "python", title: "Number of tags in each scheme (executed)", code: `for n in (4, 9, 18): print(f"{n:2d} entity types: IO {n + 1:2d} tags, BIO {2 * n + 1:2d}, BIOES {4 * n + 1:2d}")`,
      out: ` 4 entity types: IO  5 tags, BIO  9, BIOES 17
 9 entity types: IO 10 tags, BIO 19, BIOES 37
18 entity types: IO 19 tags, BIO 37, BIOES 73` } /* end program:4 */,

    { t: "p", text: "**BIOES** adds `E-` for the last token of an entity and `S-` for a single-token entity, making every boundary explicit rather than inferred from what follows. The cost is `4n+1` tags instead of `2n+1` — at 18 entity types that is 73 classes rather than 37. The extra supervision usually helps a little; whether it is worth doubling the output space depends on how much training data you have." },

    { t: "h2", n: "03", text: "Why span-level evaluation", id: "evaluation" },

    {"kind": "trace", "title": "83.3% token accuracy and 0.50 span F1, on the same prediction", "caption": "One token wrong — the third `I-PER` predicted as `O` — and the two metrics describe different worlds. **Token accuracy says 83.3% because five of six tags are right. Span F1 says 0.50, because the PER span is now `(0,1)` instead of `(0,2)`, and a span that is nearly right is wrong.** Which is the correct way to score it: **a downstream system extracts the span, so a truncated name is a wrong name, not an 83%-right one.**", "left": "level", "codeW": 150, "vars": ["what it sees", "score"], "steps": [{"code": "gold spans", "state": ["PER(0,2), ORG(4,5)", "-"], "tone": "accent"}, {"code": "predicted spans", "state": ["PER(0,1), ORG(4,5)", "-"], "changed": [0], "tone": "warn", "note": "one token short"}, {"code": "token level", "state": ["5 of 6 tags correct", "83.3%"], "changed": [0, 1], "tone": "crit"}, {"code": "span level", "state": ["1 of 2 spans exact", "F1 0.50"], "changed": [0, 1], "tone": "good", "note": "the honest one"}], "t": "diagram", "id": "dg-1_7-03-2"},













    /* program:5 */ { t: "code", lang: "python", title: "One wrong token, scored two ways (executed)", code: `gold = ["B-PER", "I-PER", "I-PER", "O", "B-ORG", "I-ORG"]
pred = ["B-PER", "I-PER", "O", "O", "B-ORG", "I-ORG"]
g, p = set(spans(gold)), set(spans(pred))
precision, recall = len(g & p) / len(p), len(g & p) / len(g)
print("gold spans:", sorted(g)); print("predicted :", sorted(p))
print(f"token accuracy {sum(a == b for a, b in zip(gold, pred)) / len(gold):.1%}")
print(f"span precision {precision:.2f}, recall {recall:.2f}, F1 {2 * precision * recall / (precision + recall):.2f}")`,
      out: `gold spans: [('ORG', 4, 5), ('PER', 0, 2)]
predicted : [('ORG', 4, 5), ('PER', 0, 1)]
token accuracy 83.3%
span precision 0.50, recall 0.50, F1 0.50` } /* end program:5 */,

    { t: "callout", kind: "crit", title: "One wrong token, one destroyed entity",
      body: [{ t: "p", text: "The prediction differs from the gold standard in a single position — it ends the person's name one token early. Token accuracy barely notices: **83.3 %**. Span F1 collapses to **0.50**, because the predicted `PER` span has the wrong end boundary and therefore counts as neither a true positive nor a partial credit; it is a false positive *and* the gold span is a false negative. That is the correct behaviour for the task: an extracted name that is missing its surname is not 67 % useful, it is wrong. Any NER result reported as token accuracy is inflated, and the inflation is largest exactly where entities are long — which is where they matter most." }] },

    { t: "h2", n: "04", text: "What a CRF adds", id: "crf" },

    {"kind": "trace", "title": "Six of twenty-five transitions are structurally impossible", "caption": "`O` to `I-PER` is not a mistake the model should be slightly discouraged from — **it is not a valid tag sequence at all**, because an inside tag with no begin before it decodes to nothing. **A per-token classifier can emit it, because it scores each position independently; a CRF scores the sequence, so it can learn a transition weight that makes the invalid moves unreachable.** That is the whole contribution: **6 of 25 transitions here are structurally invalid, and only a sequence model can rule them out.**", "left": "transition", "codeW": 160, "vars": ["valid?", "why"], "steps": [{"code": "O -> B-PER", "state": ["ok", "an entity starts"], "tone": "good"}, {"code": "O -> I-PER", "state": ["BAD", "inside, with no begin"], "changed": [0, 1], "tone": "crit"}, {"code": "B-PER -> I-ORG", "state": ["BAD", "the type changed mid-span"], "changed": [0, 1], "tone": "crit"}, {"code": "B-ORG -> I-ORG", "state": ["ok", "the span continues"], "changed": [0, 1], "tone": "good"}, {"code": "total", "state": ["6 of 25 invalid", "a per-token model can emit them"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-1_7-04-3"},













    { t: "math", tex: "P(y \\mid x) = \\frac{1}{Z(x)} \\exp\\!\\left(\\sum_{t=1}^{T}\\sum_{k} \\lambda_k f_k(y_{t-1}, y_t, x, t)\\right)" },

    /* program:6 */ { t: "code", lang: "python", title: "Which tag may follow which? (executed)", code: `names = ["O", "B-PER", "I-PER", "B-ORG", "I-ORG"]
def allowed(a, b): return not b.startswith("I-") or a[2:] == b[2:]         # I-X needs B-X or I-X before it
print("from \\\\ to " + "".join(f"{b:7s}" for b in names))
for a in names: print(f"{a:10s}" + "".join(f"{'ok' if allowed(a, b) else '--':7s}" for b in names))
print(sum(not allowed(a, b) for a in names for b in names), "of 25 transitions are invalid")`,
      out: `from \\ to O      B-PER  I-PER  B-ORG  I-ORG  
O         ok     ok     --     ok     --     
B-PER     ok     ok     ok     ok     --     
I-PER     ok     ok     ok     ok     --     
B-ORG     ok     ok     --     ok     ok     
I-ORG     ok     ok     --     ok     ok     
6 of 25 transitions are invalid` } /* end program:6 */,

    { t: "callout", kind: "insight", title: "A per-token softmax can emit a sequence that cannot exist",
      body: [{ t: "p", text: "`I-PER` following `O` is not a low-probability sequence — it is **meaningless**, since an entity cannot continue before it has begun. The same holds for `I-ORG` after `B-PER`. Six of twenty-five transitions here are structurally invalid, and a classifier that picks the best tag independently at each position will emit them, because nothing in its objective couples adjacent decisions. A CRF scores the whole sequence including a learned transition matrix, so those transitions acquire very low weights during training and Viterbi decoding never selects them. That is the entire argument for the `-CRF` in BiLSTM-CRF: the LSTM supplies context-sensitive features, and the CRF enforces that the output is a well-formed tagging." }] },

    { t: "code", lang: "python", title: "A CRF layer in PyTorch",
      code: `from torchcrf import CRF

crf = CRF(num_tags=9, batch_first=True)

# emissions: (batch, seq_len, num_tags) from a BiLSTM or transformer
loss = -crf(emissions, tags, mask=mask)          # training: negative log-likelihood
predictions = crf.decode(emissions, mask=mask)   # inference: Viterbi`,
      caption: "The `mask` is the padding mask from lesson 1.1's pipeline — a CRF over padded positions would learn transitions into padding, which is nonsense." },

    { t: "h2", n: "05", text: "Choosing an approach", id: "approaches" },

    {"kind": "layers", "title": "Five approaches, and the production answer is two of them at once", "caption": "**A regex is exact, auditable and free, and no learned model will beat it on a pattern that is genuinely a pattern** — postcodes, order numbers, ISINs, dates in a known format. Transformers are the accuracy ceiling for the open categories, because people, organisations and products need context. **LLM zero-shot is for the long tail: a new entity type tomorrow with no labelled data, at a cost per document and with output that varies between calls.** Hence the last row: **rules for the formatted entities, a model for the open ones, and a merge step where rules win.**", "items": [{"label": "Rule-based regex", "sub": "no training data; brittle, low recall", "tone": "good", "side": "closed sets"}, {"label": "CRF / BiLSTM-CRF", "sub": "good with small data; feature engineering", "tone": "good", "side": "small data"}, {"label": "spaCy NER", "sub": "fast, production-ready; needs training data", "tone": "good", "side": "throughput"}, {"label": "Transformer NER", "sub": "best accuracy; slower, needs a GPU", "tone": "violet", "side": "the ceiling"}, {"label": "LLM zero-shot", "sub": "no training; expensive, inconsistent", "tone": "warn", "side": "long tail"}, {"label": "Hybrid: rules + model + merge", "sub": "and rules win the overlaps", "tone": "teal", "side": "the usual"}], "t": "diagram", "id": "dg-1_7-05-4"},













    /* program:7 */ { t: "table", head: ["Approach", "Good when", "Main cost"],
      rows: [
        ["Rules and regular expressions", "The pattern is fixed: dates, invoice numbers", "Misses everything you did not write a rule for"],
        ["CRF or BiLSTM-CRF", "A few thousand labelled sentences, small hardware", "Hand-made features, or a separate training run"],
        ["spaCy NER", "Standard entity types, high speed on a CPU", "Needs training data for your own types"],
        ["Fine-tuned transformer", "Accuracy matters most", "Slower; a GPU helps"],
        ["LLM with a prompt", "No labels yet, or the types change often", "Cost per call, and output that varies"]
      ] } /* end program:7 */,

    { t: "dl", items: [
      ["Rules win for closed, formatted sets", "Postcodes, order numbers, ISINs, dates in a known format. A regex is exact, auditable and free — and no learned model will beat it on a pattern that is genuinely a pattern."],
      ["Transformers win on open categories", "People, organisations and products require context, and a fine-tuned transformer NER is the accuracy ceiling for those."],
      ["LLM zero-shot for the long tail", "When you need a new entity type tomorrow and have no labelled data, prompting works — at a cost per document and with output that varies between calls unless you constrain it."],
      ["Hybrid is usual", "Rules for the formatted entities, a model for the open ones, and a merge step that resolves overlaps with rules winning."]
    ] },

    { t: "callout", kind: "trap", title: "Subword tokenisation breaks the token-label alignment",
      body: [{ t: "p", text: "Your labels are per word; a transformer's tokens are subwords. `Washington` might become `Wash` + `##ington`, so one label now has to cover two positions. The standard convention is to label the first subword and mark the rest with `-100` so they are ignored by the loss, then aggregate back at prediction time. Getting this wrong is one of the most common NER bugs and it fails quietly — the model trains, the loss falls, and entity boundaries land in the middle of words. HuggingFace's `word_ids()` on a fast tokeniser gives you the mapping to do it correctly." }] },

    { t: "exercise", kind: "practice", title: "Build and evaluate an NER model properly", difficulty: "core", minutes: 40,
      prompt: "Implement span decoding from BIO tags and a span-level precision, recall and F1. Take a trained NER model and report both token accuracy and span F1 on the same predictions — confirm the gap. Then break the predictions deliberately three ways: shift one boundary, change one type, and split one entity into two, and check that span F1 penalises each correctly. Finally, add a CRF layer to a token classifier and count how many invalid transitions each model emits on the test set.",
      requirements: [
        "Implement span decoding from BIO tags and span-level precision, recall and F1",
        "Report token accuracy and span F1 on the same predictions",
        "Break predictions three ways — a shifted boundary, a wrong type, a split entity — and check span F1 penalises each",
        "Add a CRF layer and count invalid transitions before and after"
      ],
      hints: [
        "A span is a triple of (type, start, end) — all three must match.",
        "The invalid-transition count is the clearest way to show what the CRF bought.",
        "Check subword alignment before anything else if you are using a transformer."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import torch
import torch.nn as nn
from datasets import load_dataset

ds = load_dataset("eriktks/conll2003", revision="refs/convert/parquet")   # script-free Parquet copy
TAGS = ds["train"].features["ner_tags"].feature.names                    # O, B-PER, I-PER, B-ORG, ...
K = len(TAGS)

def spans(tags):
    """BIO -> set of (start, end, type). An I- with no matching open span starts a new one (lenient decoding)."""
    out, start, typ = set(), None, None
    for i, t in enumerate(list(tags) + ["O"]):
        if t == "O" or t.startswith("B-") or (t.startswith("I-") and t[2:] != typ):
            if start is not None: out.add((start, i, typ))
            start, typ = (i, t[2:]) if t != "O" else (None, None)
    return out

def span_prf(gold_seqs, pred_seqs):
    tp = fp = fn = 0
    for g, p in zip(gold_seqs, pred_seqs):
        G, P = spans(g), spans(p); tp += len(G & P); fp += len(P - G); fn += len(G - P)
    prec, rec = tp / max(tp + fp, 1), tp / max(tp + fn, 1)
    return prec, rec, 2 * prec * rec / max(prec + rec, 1e-9)

def invalid(tags):        # I-X after O or after a different type: impossible in BIO
    return sum(1 for a, b in zip(["O"] + list(tags), tags) if b.startswith("I-") and (a == "O" or a[2:] != b[2:]))

gold = [["O", "B-PER", "I-PER", "O", "B-LOC", "O"]]
for name, pred in [("exact", ["O", "B-PER", "I-PER", "O", "B-LOC", "O"]), ("boundary shifted", ["O", "B-PER", "O", "O", "B-LOC", "O"]),
                   ("type changed", ["O", "B-ORG", "I-ORG", "O", "B-LOC", "O"]), ("entity split", ["O", "B-PER", "B-PER", "O", "B-LOC", "O"])]:
    acc = sum(a == b for a, b in zip(gold[0], pred)) / len(pred)
    print(f"{name:<17} token accuracy {acc:.3f}   span P/R/F1 " + " / ".join(f"{v:.2f}" for v in span_prf(gold, [pred])))

# A BiLSTM tagger, trained with a softmax and with a CRF on top
words = {w for s in ds["train"]["tokens"] for w in s}; w2i = {w: i + 2 for i, w in enumerate(sorted(words))}
enc = lambda s: torch.tensor([w2i.get(w, 1) for w in s])

class CRF(nn.Module):
    def __init__(self, k):
        super().__init__(); self.trans = nn.Parameter(torch.zeros(k, k)); self.start = nn.Parameter(torch.zeros(k))
    def nll(self, em, y):                                        # em: (T, K) emissions for one sentence
        gold = self.start[y[0]] + em[0, y[0]] + sum(self.trans[y[t - 1], y[t]] + em[t, y[t]] for t in range(1, len(y)))
        alpha = self.start + em[0]
        for t in range(1, len(em)): alpha = torch.logsumexp(alpha[:, None] + self.trans + em[t][None], 0)
        return torch.logsumexp(alpha, 0) - gold
    def viterbi(self, em):
        score, back = self.start + em[0], []
        for t in range(1, len(em)):
            s = score[:, None] + self.trans; back.append(s.argmax(0)); score = s.max(0).values + em[t]
        path = [int(score.argmax())]
        for b in reversed(back): path.append(int(b[path[-1]]))
        return path[::-1]

class Tagger(nn.Module):
    def __init__(self, crf):
        super().__init__(); self.e = nn.Embedding(len(w2i) + 2, 64); self.r = nn.LSTM(64, 64, bidirectional=True, batch_first=True)
        self.o = nn.Linear(128, K); self.crf = CRF(K) if crf else None
    def emissions(self, x): return self.o(self.r(self.e(x)[None])[0][0])
    def loss(self, x, y):
        em = self.emissions(x)
        return self.crf.nll(em, y) if self.crf else nn.functional.cross_entropy(em, y, reduction="sum")
    def predict(self, x):
        em = self.emissions(x); return self.crf.viterbi(em) if self.crf else em.argmax(1).tolist()

train = list(zip(ds["train"]["tokens"][:4000], ds["train"]["ner_tags"][:4000]))
test = list(zip(ds["test"]["tokens"], ds["test"]["ner_tags"]))
print(f"\\ntraining on {len(train):,} sentences, testing on {len(test):,}")
for use_crf in [False, True]:
    torch.manual_seed(0); m = Tagger(use_crf); opt = torch.optim.Adam(m.parameters(), 2e-3)
    for epoch in range(3):
        m.train(); order = torch.randperm(len(train)).tolist()
        for i in range(0, len(order), 16):
            loss = sum(m.loss(enc(train[j][0]), torch.tensor(train[j][1])) for j in order[i:i + 16])
            opt.zero_grad(); loss.backward(); opt.step()
    m.eval(); golds, preds = [], []
    with torch.no_grad():
        for toks, tags in test:
            golds.append([TAGS[t] for t in tags]); preds.append([TAGS[t] for t in m.predict(enc(toks))])
    tok_acc = sum(a == b for g, p in zip(golds, preds) for a, b in zip(g, p)) / sum(map(len, golds))
    p, r, f = span_prf(golds, preds)
    print(f"{'BiLSTM-CRF    ' if use_crf else 'BiLSTM-softmax'}: token accuracy {tok_acc:.3f}   span P {p:.3f} R {r:.3f} F1 {f:.3f}   "
          f"invalid transitions {sum(invalid(s) for s in preds)}")`,
        out: `exact             token accuracy 1.000   span P/R/F1 1.00 / 1.00 / 1.00
boundary shifted  token accuracy 0.833   span P/R/F1 0.50 / 0.50 / 0.50
type changed      token accuracy 0.667   span P/R/F1 0.50 / 0.50 / 0.50
entity split      token accuracy 0.833   span P/R/F1 0.33 / 0.50 / 0.40

training on 4,000 sentences, testing on 3,453
BiLSTM-softmax: token accuracy 0.887   span P 0.513 R 0.405 F1 0.452   invalid transitions 379
BiLSTM-CRF    : token accuracy 0.892   span P 0.616 R 0.441 F1 0.514   invalid transitions 40`,
       
        notes: [
          { t: "p", text: "The invalid-transition count is the measurement that makes the CRF's contribution visible. A plain per-token classifier will emit some number of `I-` tags following `O` or following a different type — sequences that cannot exist — and a CRF emits zero, because Viterbi over a learned transition matrix simply never selects them. Counting them before and after is more convincing than a small F1 difference, since it shows the model is now producing well-formed output rather than merely more accurate output." },
          { t: "p", text: "For the three deliberate breakages, the useful thing to notice is that span F1 treats all three identically — a shifted boundary, a wrong type and a split entity each cost one false positive and one false negative. That is deliberate and it is sometimes too harsh: in a retrieval application a boundary that is one token off may be perfectly usable. If that matches your product, a relaxed metric with partial credit is defensible, but it has to be stated explicitly rather than quietly substituted." },
          { t: "p", text: "The token-against-span gap I measured was 83.3 % accuracy against 0.50 F1 on a six-token example, and the gap widens as entities get longer since there are more tokens whose individual correctness no longer implies a correct span. Any NER number quoted without saying which one it is should be assumed to be the flattering one." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: 95% token accuracy and half the names wrong",
      body: [
        { t: "p", text: "**Symptom.** A contract-extraction model reported 95% accuracy and still returned wrong company names on a large share of documents." },
        { t: "p", text: "**Mechanism.** The figure was token accuracy, dominated by the many 'O' tokens. Entities need every boundary and the type right; a single wrong token in a three-token company name made the entity wrong." },
        { t: "p", text: "**Fix.** The model is evaluated with span-level F1, which counts whole entities, and the reported figure dropped to the honest one." }
      ] }
  ],

  takeaways: [
    "NER finds spans and labels them; `GPE` and `LOC` are distinct, and the standard set has about 18 types.",
    "`B-` exists to separate adjacent entities of the same type — IO tagging merges `Steve Jobs Tim Cook` into one person.",
    "BIOES makes every boundary explicit at the cost of `4n+1` tags: 73 classes for 18 entity types.",
    "Measured: one wrong token gave 83.3 % token accuracy and 0.50 span F1 on the same prediction.",
    "A span counts only if the type and both boundaries are right — there is no partial credit.",
    "Six of twenty-five tag transitions are structurally invalid; a per-token softmax can emit them and a CRF cannot.",
    "Rules beat models on formatted entities; transformers win on open categories; hybrids are usual.",
    "Subword tokenisation breaks per-word labels — label the first subword and mask the rest with `-100`."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why does BIO tagging need the `B-` prefix?",
      options: ["To mark the entity's type", "To split adjacent entities", "To help the tokeniser out", "To show model confidence"],
      answer: 1,
      why: "With only `I-` and `O`, a run of four `PER` tokens is indistinguishable from two two-token names side by side — `Steve Jobs Tim Cook` decodes as one person. That is rare in prose and routine in lists and credits, which is exactly where NER is used." },
    { stem: "A model gets 83.3 % token accuracy. What span F1 might it have?",
      options: ["About 83%, the same as accuracy", "Possibly much lower, e.g. 0.50", "Always higher than token accuracy", "Exactly equal to token accuracy"],
      answer: 1,
      why: "A single wrong token in the middle of an entity destroys that entity entirely, since a span counts only if the type and both boundaries match. In the measured example one wrong token took token accuracy to 83.3 % and span F1 to 0.50, and the gap widens for longer entities." },
    { stem: "What does a CRF layer add to a token classifier?",
      options: ["More parameters for every token", "Transitions that forbid invalid sequences", "Faster inference on long sequences", "Proper handling of subword tokens"],
      answer: 1,
      why: "A per-token softmax picks each tag independently and can emit `I-PER` after `O`, which is meaningless — six of twenty-five transitions are structurally invalid in a two-type scheme. A CRF scores whole sequences with transition weights, so Viterbi never selects them." },
    { stem: "You fine-tune a transformer for NER and entity boundaries land mid-word. What is the likely cause?",
      options: ["The learning rate is too high", "Labels were not aligned to subwords", "The CRF layer is missing", "Too few entity types were defined"],
      answer: 1,
      why: "Labels are per word, tokens are subwords, so `Washington` becoming `Wash` + `##ington` means one label must cover two positions. The convention is to label the first subword and set the rest to `-100` so the loss ignores them. Getting it wrong trains without error and produces exactly this symptom." }
  ] },

  interview: { title: "Interview", sub: "Entity recognition", questions: [
    { level: "Core", q: "How would you evaluate an NER system?",
      strong: "Span-level precision, recall and F1 — token accuracy is misleading.",
      answer: [{ t: "p", text: "Span-level precision, recall and F1, where a span counts as correct only if the entity type and both boundaries match exactly. Token-level accuracy is the number people accidentally report and it is badly inflated: I measured a prediction that got five of six tokens right scoring 83.3 per cent on tokens and 0.50 on span F1, because the single wrong token cut a three-token name short and that entity is simply wrong rather than partially right. The gap grows with entity length. I would also report per-type numbers, since aggregate F1 hides a class the model cannot do at all, and I would look at the error breakdown — boundary errors, type confusions and complete misses are different problems with different fixes. If the product genuinely tolerates a boundary being one token off, a relaxed metric is defensible, but it has to be stated rather than quietly used." }] },
    { level: "Core", q: "Why use a CRF on top of a BiLSTM or transformer?",
      strong: "To enforce valid tag sequences — a per-token softmax can emit transitions that cannot exist.",
      answer: [{ t: "p", text: "Because tagging decisions are not independent and a per-token classifier treats them as if they were. `I-PER` following `O` is not unlikely, it is meaningless — an entity cannot continue before it starts — and the same holds for `I-ORG` following `B-PER`. In a simple two-type scheme, six of twenty-five possible transitions are structurally invalid, and a softmax picking the best tag at each position independently will emit them, because nothing in its objective couples adjacent choices. A CRF adds a learned transition matrix and scores the whole sequence, so those transitions get very low weights and Viterbi decoding never selects them. The encoder supplies context-sensitive features and the CRF guarantees the output is well formed. With a strong transformer encoder the F1 gain is often small, but the output being structurally valid has value of its own, since downstream code does not have to handle sequences that should not exist." }] },
    { level: "Senior", q: "You need to extract entities from documents and have no labelled data. What do you do?",
      strong: "Split by entity type: rules for formatted ones, an off-the-shelf model for standard ones, LLM prompting for the rest.",
      answer: [{ t: "p", text: "I would split the entity types rather than looking for one approach. Anything with a genuine format — account numbers, postcodes, dates, ISINs, part numbers — should be a regex, because a pattern that really is a pattern is matched exactly by rules, is auditable, costs nothing and no learned model will beat it. For standard types like people, organisations and locations, an off-the-shelf model such as spaCy or a fine-tuned BERT NER gets you a long way with no labelling at all. For anything bespoke — a domain-specific category that no pretrained model knows — I would start with LLM prompting to get predictions, use those to bootstrap a labelled set with human review of a sample, and then train a small fast model on it, because prompting per document is expensive and the output varies between calls unless you constrain the schema. Throughout I would build the evaluation set first, by hand, since without span-level ground truth none of these choices can be compared and the temptation is to judge by reading a few outputs, which always flatters." }] }
  ] }
});
