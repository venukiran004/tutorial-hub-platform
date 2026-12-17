"""Lesson 10.6 — Project: Question Answering over a Document Collection."""
from mk import CALLOUT, Cells, DIAGRAM, DISCLOSE, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden("""
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import datasets; datasets.disable_progress_bars()
import logging; logging.getLogger("httpx").setLevel(logging.ERROR)
""")
LOAD = C.code("data.py: questions, some of them without an answer (executed)", '''
import collections, re, string, time, numpy as np, torch
from datasets import load_dataset
sq = load_dataset("rajpurkar/squad_v2", split="validation"); paras = list(dict.fromkeys(sq["context"])); where = {p: i for i, p in enumerate(paras)}; rng = np.random.default_rng(0)
has = np.array([len(a["text"]) > 0 for a in sq["answers"]]); pick = np.concatenate([rng.choice(np.where(has)[0], 200, replace=False), rng.choice(np.where(~has)[0], 200, replace=False)]); dev, test = rng.permutation(pick)[:200], None
test = np.array([i for i in pick if i not in set(dev)]); Q_ = {int(i): (sq[int(i)]["question"], sq[int(i)]["answers"]["text"], where[sq[int(i)]["context"]]) for i in pick}; print(f"{len(paras):,} paragraphs; {len(dev)} questions to tune on, {len(test)} to test on, half of all have no answer in the text")
for i in (int(pick[0]), int(pick[200])): print(Q_[i][0], "->", Q_[i][1][:1] or "no answer")
''')
MET = C.code("metrics.py: exact match and token F1 (executed)", '''
def norm(s): s = "".join(c for c in s.lower() if c not in string.punctuation); return " ".join(re.sub(r"\\b(a|an|the)\\b", " ", s).split())
def em_f1(pred, golds):
    if not golds: return float(pred == ""), float(pred == "")
    def f1(p, g): p, g = norm(p).split(), norm(g).split(); c = sum((collections.Counter(p) & collections.Counter(g)).values()); return 0.0 if c == 0 else 2 * c / (len(p) + len(g))
    return float(any(norm(pred) == norm(g) for g in golds)), max(f1(pred, g) for g in golds)
print(em_f1("the Norman dynasty", ["Norman dynasty"]), em_f1("in 1066", ["1066"]), em_f1("", []), em_f1("1066", []))
''')
RET = C.code("retrieve.py: find the paragraph (executed)", '''
from sentence_transformers import CrossEncoder, SentenceTransformer
from sklearn.feature_extraction.text import CountVectorizer
cv = CountVectorizer(); tf = cv.fit_transform(paras).astype(float).tocsr(); dl = np.asarray(tf.sum(1)).ravel(); df = np.asarray((tf > 0).sum(0)).ravel(); idf = np.log(1 + (len(paras) - df + .5) / (df + .5)); bm = tf.copy(); bm.data = tf.data * 2.2 / (tf.data + 1.2 * (.25 + .75 * np.repeat(dl, np.diff(tf.indptr)) / dl.mean())); bm = bm.multiply(idf).tocsr()
mini = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2"); E = mini.encode(paras, normalize_embeddings=True); rr = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")
def search(q, k=5, pool=30, rerank=True):
    a = np.asarray((cv.transform([q]).sign() @ bm.T).todense()).ravel(); b = E @ mini.encode(q, normalize_embeddings=True); r = lambda v: np.argsort(np.argsort(-v)); s = 1 / (60 + r(a)) + 1 / (60 + r(b)); top = np.argsort(-s)[:pool]
    if rerank: top = top[np.argsort(-rr.predict([(q, paras[i]) for i in top], batch_size=32))]
    return top[:k]
hits = {i: search(Q_[int(i)][0]) for i in map(int, pick)}; ans = [i for i in map(int, pick) if Q_[i][1]]
for k in (1, 3, 5): print(f"right paragraph in the first {k}: {np.mean([Q_[i][2] in hits[i][:k] for i in ans]):.3f}")
''')
READ = C.code("read.py: find the answer, or decline (executed; your times will differ)", '''
from transformers import AutoModelForQuestionAnswering, AutoTokenizer
name = "deepset/roberta-base-squad2"; tok = AutoTokenizer.from_pretrained(name); rd = AutoModelForQuestionAnswering.from_pretrained(name).eval()
@torch.no_grad()
def read(q, ctxs, longest=20):
    e = tok([q] * len(ctxs), ctxs, padding=True, truncation="only_second", max_length=384, stride=128, return_overflowing_tokens=True, return_offsets_mapping=True, return_tensors="pt"); src, off = e.pop("overflow_to_sample_mapping"), e.pop("offset_mapping"); o = rd(**e); res = []
    for r in range(len(src)):
        inside = torch.tensor([s == 1 for s in e.sequence_ids(r)]); s, t = o.start_logits[r].masked_fill(~inside, -1e4), o.end_logits[r].masked_fill(~inside, -1e4); m = s[:, None] + t[None]; m = m.masked_fill(~torch.triu(torch.ones_like(m, dtype=torch.bool)).tril(longest), -1e9)
        v = m.max(); a, b = divmod(int(m.argmax()), m.shape[1]); c = int(src[r]); null = (o.start_logits[r, 0] + o.end_logits[r, 0]).item(); res.append((v.item() - null, ctxs[c][off[r, a, 0]:off[r, b, 1]], c))
    return max(res)                                             # margin over "no answer", text, which passage
t0 = time.time(); gold_r = {i: read(Q_[i][0], [paras[Q_[i][2]]]) for i in map(int, pick)}; open_r = {k: {i: read(Q_[i][0], [paras[j] for j in hits[i][:k]]) for i in map(int, pick)} for k in (1, 3, 5)}; print(f"{(time.time() - t0) / 60:.1f} minutes")
def evaluate(R, ix, cut): v = np.array([em_f1(R[int(i)][1] if R[int(i)][0] > cut else "", Q_[int(i)][1]) for i in ix]); return v.mean(0)
def tune(R): cs = np.linspace(-12, 14, 105); return cs[np.argmax([evaluate(R, dev, c)[1] for c in cs])]
yes = [i for i in test if Q_[int(i)][1]]; no = [i for i in test if not Q_[int(i)][1]]
for n, R in (("given the right paragraph", gold_r), *((f"search, read {k}", open_r[k]) for k in (1, 3, 5))): c = tune(R); e, f = evaluate(R, test, c); print(f"{n:26} cut {c:5.2f}  exact {e:.3f}  F1 {f:.3f}   with an answer {evaluate(R, yes, c)[1]:.3f}   without {evaluate(R, no, c)[1]:.3f}")
print("always declining:", round(evaluate(gold_r, test, 1e9)[1], 3))
''')
ERR = C.code("errors.py: who is to blame? (executed)", '''
R, c = open_r[3], tune(open_r[3]); b = collections.Counter()
for i in map(int, test):
    m, t, _ = R[i]; g = Q_[i][1]; t = t if m > c else ""
    if not g: b["correctly declined" if not t else "answered a question that has no answer"] += 1
    elif em_f1(t, g)[1] >= .5: b["right"] += 1
    elif Q_[i][2] not in hits[i][:3]: b["search missed the paragraph"] += 1
    else: b["declined although the text had it" if not t else "read the wrong span"] += 1
for k, v in b.most_common(): print(f"{v:4d}  {k}")
def answer(q): h = search(q, 3); m, t, j = read(q, [paras[x] for x in h]); return (t if m > c else "I could not find this in the documents."), round(m, 1), paras[h[j]][:70] + "..."
for q in ("When did the Normans conquer England?", "What is the capital of Australia?", "Who designed the garden in Warsaw?"): print(q, "->", answer(q))
''')
C.data("cutc", "cs = np.linspace(-10, 14, 49); print(json.dumps({'yes': [[float(x), float(evaluate(R, yes, x)[1])] for x in cs], 'no': [[float(x), float(evaluate(R, no, x)[1])] for x in cs], 'all': [[float(x), float(evaluate(R, test, x)[1])] for x in cs], 'cut': float(c)}))")
SOL = C.solution("solution.py", '''
raw = {int(i): search(Q_[int(i)][0], 3, rerank=False) for i in test}; no_rr = {i: read(Q_[i][0], [paras[j] for j in h]) for i, h in raw.items()}
print(f"reranking off: right paragraph in the top 3 {np.mean([Q_[int(i)][2] in raw[int(i)] for i in yes]):.3f}, F1 {evaluate(no_rr, test, c)[1]:.3f}"); print(f"reranking on : right paragraph in the top 3 {np.mean([Q_[int(i)][2] in hits[int(i)][:3] for i in yes]):.3f}, F1 {evaluate(R, test, c)[1]:.3f}")
f = np.array([em_f1(R[int(i)][1] if R[int(i)][0] > c else "", Q_[int(i)][1])[1] for i in test]); bs = f[np.random.default_rng(0).integers(0, len(f), (4000, len(f)))].mean(1); print(f"F1 {f.mean():.3f}, 95% interval {np.quantile(bs, .025):.3f} to {np.quantile(bs, .975):.3f} with {len(f)} questions")
for q in ("when did the normans conquer england", "wen did the Normns conquer Englnd?", "Normans England conquest date"): print(q, "->", answer(q)[:2])
''', ["Reranking finds the right paragraph in the first three for 94.9% of the answerable questions, against 89.9% without it, and F1 rises from 0.795 to 0.824. But look at the interval: with 200 questions, 0.824 could be anything from 0.771 to 0.873. A 3-point gain inside such an interval needs either more questions or a paired test before you claim it.", "Word order and missing capitals do no harm. Spelling mistakes do: with *Normns* and *Englnd* the system finds nothing and declines. Declining is the safe failure, but real users type like this, so add a spelling step or character n-grams to the search and put such questions in the test set."])
C.run()

K = C["cutc"]
at = lambda k, x: min(K[k], key=lambda p: abs(p[0] - x))[1]
sy, sn, sa = S(K["yes"], "accent", label="has an answer", width=2.6), S(K["no"], "violet", label="has no answer", width=2.6), S(K["all"], "good", label="all", width=3)
plot = PLOT("Where to set the cut-off", "F1 on 200 test questions when the system answers only if the best span beats *no answer* by more than the cut-off. Reading the first three paragraphs.", [
    {"label": "answerable", "series": [sy], "note": f"**Questions with an answer.** Every step to the right makes the system decline more often, and it loses right answers: {at('yes', -8):.2f} at −8, {at('yes', 4):.2f} at 4, {at('yes', 8):.2f} at 8."},
    {"label": "unanswerable", "series": [sy, sn], "note": f"**Questions without an answer.** Here declining is right. At −8 the system invents an answer for most of them ({at('no', -8):.2f} right). At 4 it declines {at('no', 4):.0%}."},
    {"label": "together", "series": [sy, sn, sa], "vlines": [{"x": K["cut"], "tone": "warn", "label": f"cut-off {K['cut']:.2f}"}], "note": f"**The average of both** is flat between about 1 and 5. The cut-off {K['cut']:.2f} was chosen on other questions. If a wrong answer is worse than none, move right; if people check the source anyway, move left."}],
    xlim=[-10.3, 14.3], ylim=[0, 1.38], xlabel="cut-off", ylabel="F1", hint="Three steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("People ask questions about a collection of 1,204 paragraphs. The system must show the answer **copied from the text**, name the paragraph, and say *I could not find this* when the text has no answer. The data is SQuAD 2.0, in which many questions look answerable and are not."),
    TABLE(["File", "Job"], [["`data.py`", "200 questions for tuning, 200 for testing, half without an answer"], ["`metrics.py`", "exact match and token F1, with *no answer* as a valid reply"], ["`retrieve.py`", "BM25 and embeddings, fused and reranked"], ["`read.py`", "find the best span and compare it with *no answer*"], ["`errors.py`", "assign each error to the search or to the reader"]]),
    DIAGRAM("flow", "From question to answer", "Each arrow is a place to lose the answer, so each step is measured alone.", cols=5,
            nodes=[N("q", "question"), N("s", "search", "30 candidates"), N("r", "rerank", "best 3", tone="accent"), N("e", "read", "best span and its score", tone="accent"), N("a", "answer or decline", "compare with the cut-off", tone="good")], edges=[["q", "s"], ["s", "r"], ["r", "e"], ["e", "a"]]),
    LOAD, H2("02", "metrics", "Metrics"), MET,
    P("**Exact match** asks for the same text after removing case, punctuation and articles. **Token F1** gives credit for overlap, so *in 1066* against *1066* scores 0.67. For a question without an answer, only declining scores 1."),
    H2("03", "search", "Find the paragraph"), RET,
    P("The right paragraph is first for 90% of the questions and among the first five for 97.5%. This number is a ceiling: the reader cannot find an answer in a paragraph it never sees."),
    H2("04", "read", "Read, or decline"),
    MATH("\\text{margin} = \\max_{i \\le j \\le i + 20} (s_i + e_j) \;-\; (s_0 + e_0)", "s and e are the start and end scores of each token. Position 0 is the special first token, which stands for *no answer*. Answer only if the margin is above the cut-off."),
    READ,
    P("The reader is a RoBERTa model already fine-tuned on SQuAD 2.0's training part. With the right paragraph given, F1 is 0.845. With search in front of it, 0.82. So the search costs about two points, and the reader is the larger limit. Reading three paragraphs or five makes no clear difference."),
    P("Keep the last line in mind: a system that **always declines** scores 0.505, because half the questions have no answer. Report the two groups separately."),
    plot,
    CALLOUT("trap", "The share of unanswerable questions decides the result", "This test set is half unanswerable because SQuAD was built that way. The best cut-off depends on that share. Estimate the share in your own traffic first, and tune on questions with the same mix."),
    H2("05", "blame", "Who is to blame?"), ERR,
    P("Of 34 errors, 18 are questions the system declined although the text had the answer. Only five are lost in the search and five are wrong spans. So the next improvement is not a better search. It is a reader that is surer of itself, or a lower cut-off if your users can live with more wrong answers."),
    P("*What is the capital of Australia?* is declined although everyone knows the answer. That is correct: the documents do not say it. An extractive reader can only return text that is there, which makes it easy to check. A language model writes more fluent answers and may add facts from memory; that approach is covered in the GenAI course."),
    EX("Check the pipeline", "advanced", 40, [
        "(a) Turn the reranker off and measure the effect on search and on F1. (b) Give a 95% interval for F1. (c) Ask one question in lower case, with typing errors and as keywords."],
       ["Use the cut-off from the tuning questions", "Resample questions, not tokens", "Say whether 200 questions are enough for your claim"],
       "A bootstrap: draw 200 scores with replacement, average them, repeat 4,000 times, and take the 2.5% and 97.5% points.", SOL),
    CALLOUT("scenario", "The leave policy", "An HR assistant answers *how many days of leave do I get* with 30, taken from the policy for another country. The span is right for its paragraph, and the paragraph is wrong for the person. The team stores country and date with every paragraph, filters by the employee's country before searching, and shows the source title next to every answer."),
]
L = lesson("10.6",
    lede="**Half of the questions in this project have no answer, so a system that always says *not found* scores 0.505.** Build one that finds the paragraph, copies the answer, declines when it should, and tells you which part made each mistake.",
    objectives=["Score answers, including the answer *none*", "Combine keyword and embedding search with reranking", "Extract an answer span and its margin", "Choose a cut-off on separate questions", "Assign each error to search or reading"],
    prerequisites=["2.8", "9.4"], blocks=blocks,
    takeaways=["Measure search and reading separately.", "Recall of the right paragraph is the ceiling for the whole system.", "Compare the best span with the score for *no answer*.", "One cut-off trades missed answers against invented ones.", "The right cut-off depends on the share of unanswerable questions.", "Report answerable and unanswerable questions separately.", "An extractive answer can be checked against its source.", "Two hundred questions give an interval about ten points wide."],
    quiz=[Q("The right paragraph is in the first three for 95% of the questions. What does this mean for the reader?", ["It must be trained again on the 5% that were missed", "It can answer at most about 95% of them", "It will answer 95% of all questions correctly", "It should read only the first paragraph from now on"], 1, "If the paragraph is not there, no reader can copy the answer from it. The search sets the upper limit."),
          Q("What does the margin compare?", ["The first and the second paragraph of the search", "The lengths of the question and the answer", "The best span with the score for no answer", "The scores of two different reader models"], 2, "The special first token collects the score for *no answer*. The system replies only if a real span beats it by more than the cut-off."),
          Q("Most errors are questions declined although the text had the answer. What helps most?", ["A lower cut-off or a better reader", "A search that returns fifty paragraphs", "A metric that ignores articles and case", "More unanswerable questions in the test set"], 0, "The paragraph was found and the reader held back. Changes to the search do not touch these errors."),
          Q("Your F1 is 0.824 with an interval from 0.771 to 0.873. A change gives 0.840. What can you say?", ["The change is an improvement of exactly 1.6 points", "The change makes the system worse for most users", "The first measurement must have been wrong", "Nothing yet: test both on the same, larger set"], 3, "The difference is far smaller than the uncertainty. A paired comparison on more questions can decide it.")],
    interview=[IQ("Beginner", "What is extractive question answering?", "Says that the answer is a span and how it is found.", "The model gets a question and a text and returns a piece of the text. It gives each token a score for being the start and one for being the end, and the best valid pair is the answer.", "**Likely follow-up:** *What if there is no answer?* Models trained on SQuAD 2.0 learn a score for that case. **Misconception:** that the model writes the answer. It only points to it."),
               IQ("Intermediate", "How do you evaluate a question answering system?", "Metrics for parts and whole, with unanswerable questions.", "Exact match and token F1 for the answer, recall at k for the search, and separate results for questions with and without an answer. I also compare with a system that always declines.", "**Likely follow-up:** *Why can F1 be too harsh?* A correct answer in other words gets no credit. I check a sample by hand."),
               IQ("Advanced", "The system answers questions it should decline. What do you change?", "Cut-off, data and calibration, with the trade-off.", "First I raise the cut-off on tuning questions with a realistic mix, and state how many right answers that costs. Then I add hard unanswerable questions to the reader's training: questions that match a paragraph's topic but ask for something it does not say. I also check whether the search returns weak matches and set a minimum score there.", "**Likely follow-up:** *How do you choose the point?* From the cost of a wrong answer against the cost of no answer."),
               IQ("Expert", "When would you keep an extractive reader rather than use an LLM?", "Verifiability, cost, control, and where it loses.", "When each answer must be a quotation, as in legal or medical documents, when the volume is high, or when the data may not leave a small machine. It loses when the answer is spread over several paragraphs or needs a calculation. A mixed design is common: an LLM writes, and every claim is checked against a retrieved passage.", "**Likely follow-up:** *What stays the same in both designs?* The search, the test questions, the access rules and the need to decline.")])
emit(L, "courses/nlp/lessons/10_projects/10.6.js", "Project: Question Answering over a Document Collection")
