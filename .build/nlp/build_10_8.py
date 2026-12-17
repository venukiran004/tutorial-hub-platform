"""Lesson 10.8 — Project: A Production NLP Service."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden("""
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import logging; logging.getLogger("httpx").setLevel(logging.ERROR)
""")
LOAD = C.code("data.py: 77 intents, and messages that fit none of them (executed)", '''
import hashlib, json, pathlib, re, tempfile, time, numpy as np, torch
from datasets import load_dataset
bank = load_dataset("mteb/banking77"); oos = load_dataset("DeepPavlov/clinc_oos", "plus"); X, yl, Xt, ytl = list(bank["train"]["text"]), bank["train"]["label_text"], list(bank["test"]["text"]), bank["test"]["label_text"]
names = sorted(set(yl)); ix = {n: i for i, n in enumerate(names)}; y, yt = np.array([ix[n] for n in yl]), np.array([ix[n] for n in ytl]); c = np.bincount(y); print(f"{len(X):,} training and {len(Xt):,} test messages, {len(names)} intents, {c.min()} to {c.max()} examples each")
money = re.compile(r"bank|card|account|transfer|balance|pay|money|credit|transaction|atm|bill|pin|exchange|rate|check|cash|fee|charge|fraud", re.I)
out = [t for t in dict.fromkeys(oos["test"]["text"]) if not money.search(t)]; rng = np.random.default_rng(0); out = [out[i] for i in rng.permutation(len(out))[:1000]]; p = rng.permutation(len(X)); tr, va = p[1000:], p[:1000]; print("outside the scope:", out[:3]); print("inside the scope :", Xt[:2])
''')
PII = C.code("privacy.py: remove personal details before anything is stored (executed)", '''
RULES = [("EMAIL", re.compile(r"[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+")), ("CARD", re.compile(r"\\b\\d(?:[ -]?\\d){12,18}\\b")), ("PHONE", re.compile(r"(?<!\\w)\\+?\\d[\\d ()-]{7,}\\d\\b"))]
def luhn(s): d = [int(c) for c in s if c.isdigit()][::-1]; return sum(d[0::2] + [sum(divmod(2 * v, 10)) for v in d[1::2]]) % 10 == 0
def redact(t):
    for n, rx in RULES: t = rx.sub(lambda m: m.group() if n == "CARD" and not luhn(m.group()) else f"<{n}>", t)
    return t
for a, b in (("card 4111 1111 1111 1111 was charged", "card <CARD> was charged"), ("mail me at jo.b@site.org", "mail me at <EMAIL>"), ("call +44 20 7946 0958 now", "call <PHONE> now"), ("order 1234 for $50", "order 1234 for $50")): assert redact(a) == b, redact(a)
print("4 privacy tests pass;", redact("I am Jo, jo.b@site.org, card 4111-1111-1111-1111"))
''')
TRAIN = C.code("train.py: baseline first, then an encoder (executed; your times will differ)", '''
from sentence_transformers import SentenceTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.pipeline import make_pipeline
Xa = np.array([redact(t) for t in X], object); t0 = time.time(); base = make_pipeline(TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True), LogisticRegression(C=30, max_iter=2000)).fit(Xa[tr], y[tr]); t1 = time.time()
enc = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2"); emb = lambda t: enc.encode([redact(s) for s in t], normalize_embeddings=True, batch_size=64); Etr, Eva, Ete, Eout = emb(Xa[tr]), emb(Xa[va]), emb(Xt), emb(out); head = LogisticRegression(C=30, max_iter=2000).fit(Etr, y[tr]); t2 = time.time()
PB, PE = base.predict_proba(Xt), head.predict_proba(Ete)
for n, p, s in (("TF-IDF + logistic", PB, t1 - t0), ("MiniLM + logistic", PE, t2 - t1)): print(f"{n:20} accuracy {accuracy_score(yt, p.argmax(1)):.3f}  macro F1 {f1_score(yt, p.argmax(1), average='macro'):.3f}  top-3 {np.mean([t in r for t, r in zip(yt, np.argsort(-p, 1)[:, :3])]):.3f}  {s:.0f} s")
bad = [(names[a], names[b]) for a, b in zip(yt, PE.argmax(1)) if a != b]; from collections import Counter; print("most common confusions:", Counter(bad).most_common(3))
''')
OOS = C.code("scope.py: knowing when not to answer (executed)", '''
from sklearn.metrics import roc_auc_score
near = lambda E: np.sort(E @ Etr.T, 1)[:, -5:].mean(1); sig = {"highest probability": (PE.max(1), head.predict_proba(Eout).max(1), head.predict_proba(Eva).max(1)), "similarity to training": (near(Ete), near(Eout), near(Eva))}
for n, (a, b, v) in sig.items(): cut = np.quantile(v, .05); print(f"{n:24} AUC {roc_auc_score(np.r_[np.ones(len(a)), np.zeros(len(b))], np.r_[a, b]):.3f}   cut {cut:.2f}: keeps {np.mean(a > cut):.1%} of real requests, stops {np.mean(b <= cut):.1%} of the others")
for t in ("what is the weather today", "my card has not arrived", "sing me a song about cards"): e = emb([t]); p = head.predict_proba(e)[0]; print(f"{t:30} {names[p.argmax()]:26} probability {p.max():.2f}  similarity {near(e)[0]:.2f}")
CUT = {"sim": float(np.quantile(near(Eva), .05)), "prob": .5}; print(CUT)
''')
APP = C.code("service.py: the whole path of a request (executed)", '''
from fastapi import FastAPI, Header
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field
VERSION = "router-1.0.0"; LOG = []; app = FastAPI()
class Msg(BaseModel): text: str = Field(min_length=1, max_length=2000)
def route(text):
    e = emb([text]); p = head.predict_proba(e)[0]; s = float(near(e)[0]); o = np.argsort(-p)[:3]
    action = "answer" if s >= CUT["sim"] and p[o[0]] >= CUT["prob"] else "ask" if s >= CUT["sim"] else "person"
    return {"action": action, "intent": names[o[0]] if action == "answer" else None, "choices": [names[i] for i in o] if action == "ask" else [], "score": round(float(p[o[0]]), 3), "similarity": round(s, 3), "version": VERSION}
@app.post("/route")
def post(m: Msg, x_request_id: str = Header(default="none")):
    t0 = time.perf_counter(); r = route(m.text); LOG.append({"id": x_request_id, "text": redact(m.text), **r, "ms": round(1000 * (time.perf_counter() - t0), 1)}); return r
client = TestClient(app)
for t in ("My card still hasn't arrived, it has been two weeks. Reach me at jo.b@site.org", "there is a charge I do not recognise on the statement", "what should i cook tonight"): r = client.post("/route", json={"text": t}).json(); print(r["action"], "|", r["intent"] or r["choices"], "|", r["score"], r["similarity"])
print("stored text:", LOG[0]["text"]); print("status for an empty message:", client.post("/route", json={"text": ""}).status_code)
''')
GATE = C.code("test_model.py: what must hold before a release (executed)", '''
pe = PE.argmax(1); act = (near(Ete) >= CUT["sim"]) & (PE.max(1) >= CUT["prob"]); per = np.array([np.mean(pe[yt == k] == k) for k in range(len(names))])
pairs = [("I lost my card", "i lost my card!!"), ("how do i change my pin", "How can I change my PIN?"), ("top up failed", "my top-up failed")]
lat = []
for t in Xt[:150]: t0 = time.perf_counter(); route(t); lat.append(1000 * (time.perf_counter() - t0))
gates = {"macro F1 at least 0.85": f1_score(yt, pe, average="macro") >= .85, "beats the baseline": accuracy_score(yt, pe) > accuracy_score(yt, PB.argmax(1)), "answers sent are 95% right": np.mean(pe[act] == yt[act]) >= .95, "stops 80% of messages out of scope": np.mean(near(Eout) < CUT["sim"]) >= .8, "no intent below 50% recall": per.min() >= .5, "small changes keep the answer": all(route(a)["choices"][:1] == route(b)["choices"][:1] and route(a)["intent"] == route(b)["intent"] for a, b in pairs), "P95 under 100 ms": np.percentile(lat, 95) < 100}
for k, v in gates.items(): print("pass" if v else "FAIL", k)
print(f"answered {act.mean():.1%} of messages, {np.mean(pe[act] == yt[act]):.3f} right; weakest intent {names[per.argmin()]} ({per.min():.2f}); P95 {np.percentile(lat, 95):.0f} ms")
''')
MON = C.code("monitor.py: a week with a new product (executed)", '''
new = ["how do i link the crypto wallet", "my crypto purchase is pending", "where can i see my bitcoin balance", "the wallet app will not open", "can i move coins to another wallet", "what are the fees for buying ethereum"]
def day(share, n=400): return [new[rng.integers(len(new))] if rng.random() < share else Xt[rng.integers(len(Xt))] for _ in range(n)]
ref = near(Ete); edges = np.r_[-np.inf, np.quantile(ref, np.linspace(0, 1, 9)[1:-1]), np.inf]; days = []
def psi(a, b): p, q = (np.histogram(v, edges)[0] / len(v) + 1e-4 for v in (a, b)); return float(((p - q) * np.log(p / q)).sum())
for d, s in enumerate((0, 0, 0, .05, .15, .3, .3), 1): v = near(emb(day(s))); days.append((d, float(np.mean(v < CUT["sim"])), psi(ref, v))); print(f"day {d}: below the similarity cut {days[-1][1]:5.1%}   PSI {days[-1][2]:.2f}   {'ALERT' if days[-1][2] > .2 else ''}")
from sklearn.cluster import KMeans
m = [t for t in day(.3, 600) if near(emb([t]))[0] < CUT["sim"]]; km = KMeans(4, random_state=0, n_init=10).fit(emb(m)); print(f"{len(m)} of 600 messages went to a person; grouped by meaning:")
for k in np.argsort(-np.bincount(km.labels_)): g = [m[i] for i in np.where(km.labels_ == k)[0]]; print(f"  {len(g):3d}  {[t[:60] for t, _ in Counter(g).most_common(3)]}")
''')
C.data("d", "print(json.dumps({'days': days, 'hist': [np.histogram(v, np.linspace(0, 1, 26))[0].tolist() for v in (near(Ete), near(Eout))]}))")
SOL = C.solution("solution.py", '''
labelled = new[:4] + ["open a crypto wallet", "sell my bitcoin", "crypto transfer missing", "is the coin wallet secure"]; held = new[4:] + ["buying coins costs too much", "wallet shows the wrong bitcoin amount"]
more = ["what does it cost to buy bitcoin", "why are crypto fees so high", "is there a charge for selling coins", "ethereum purchase fee", "how much do you take when i trade crypto", "my coins are worth less than shown", "the bitcoin total in my wallet looks wrong", "crypto balance not updated",
        "wallet app crashes", "cannot log in to the crypto wallet", "can i buy dogecoin here", "send bitcoin to a friend", "where is my ethereum", "what is the minimum crypto purchase", "how safe are my coins", "stop my recurring bitcoin purchase"]
old = PE.argmax(1); print(f"{len(labelled)} examples of the new intent against a mean of {len(tr) / len(names):.0f} for the others")
for label, extra, rep in (("8 examples", [], 1), ("8 examples, each counted 15 times", [], 15), ("24 varied examples, each counted 5 times", more, 5)):
    lab = labelled + extra; E2 = np.r_[Etr, emb(lab)]; y2 = np.r_[y[tr], [len(names)] * len(lab)]
    h2 = LogisticRegression(C=30, max_iter=2000).fit(E2, y2, sample_weight=np.where(y2 == len(names), rep, 1)); p = h2.predict_proba(emb(held)); newp = h2.predict_proba(Ete).argmax(1)
    print(f"{label}: new intent found in {np.sum(p.argmax(1) == len(names))} of {len(held)} held-out messages, its probabilities {[round(float(v), 2) for v in p[:, -1]]}")
    print(f"   shadow run on {len(yt):,} old messages: accuracy {np.mean(old == yt):.4f} -> {np.mean(newp == yt):.4f}, {np.sum(old != newp)} answers changed, {np.sum((newp == yt) & (old != yt))} better and {np.sum((newp != yt) & (old == yt))} worse")
''', ["Eight examples do nothing: the old intents have 117 on average, and none of the four held-out messages is recognised. Counting each example 15 times finds one, because the model now believes those eight sentences more strongly and still knows no others. Variety helps: with 24 examples that also mention fees and wrong balances, all four are found. Be careful with that 4 of 4, since the person who wrote the extra examples had seen the held-out messages. Real examples from the log are better.", "The shadow run shows the price: 9 of 3,076 old answers change, none for the better and five for the worse, so accuracy moves from 0.9288 to 0.9272. That is small and probably worth it. Read the five, then decide. Without the comparison nobody would have known."])
C.run()


K = C["d"]
hist = lambda v, tone, lab: S([[round((i + .5) / 25, 2), round(100 * c / sum(v), 1)] for i, c in enumerate(v)], tone, label=lab, width=2.6, area=True)
hin, hout = hist(K["hist"][0], "good", "real requests"), hist(K["hist"][1], "warn", "out of scope")
cut = [{"x": .73, "tone": "accent"}]
p1 = PLOT("Knowing when not to answer", "For each message: the mean similarity to its five nearest training messages. Share of messages in steps of 0.04.", [
    {"label": "real requests", "series": [hin], "note": "**Bank customers** write messages close to something in the training data: most lie between 0.7 and 0.95."},
    {"label": "both", "series": [hin, hout], "note": "**Messages about other things** lie around 0.3. The two groups hardly touch, so similarity separates them with an AUC of 0.999. These messages are far from banking; questions about a *different* bank product would be harder."},
    {"label": "cut-off", "series": [hin, hout], "vlines": cut, "note": "**The cut-off**, 0.73, was set so that 5% of validation messages fall below it. On the test set it stops 99.8% of the foreign messages and also 7% of the real ones, which go to a person."}],
    xlim=[0, 1], ylim=[0, 28], xlabel="similarity to training", ylabel="% of messages", hint="Three steps")
below, psi_ = [[d, round(100 * a, 1)] for d, a, _ in K["days"]], [[d, round(100 * b, 1)] for d, _, b in K["days"]]
p2 = PLOT("The week", "The new product starts on day 4. No label arrives during the week.", [
    {"label": "days 1–3", "series": [S(below[:3], "accent", label="below the cut, %", width=3, dots=True)], "note": "**Normal days.** About 7% of messages fall below the cut-off. You need this number, because without it 13% means nothing."},
    {"label": "day 4", "series": [S(below[:4], "accent", label="below the cut, %", width=3, dots=True)], "note": "**Day 4:** one message in twenty is about the new product. The share below the cut nearly doubles to 13.5%. PSI is 0.05 and raises no alarm."},
    {"label": "days 6–7", "series": [S(below, "accent", label="below the cut, %", width=3, dots=True), S(psi_, "violet", label="PSI × 100", width=2.6, dots=True)], "hlines": [{"y": 20, "tone": "warn", "label": "PSI alarm at 0.2"}], "note": "**Day 6:** PSI crosses 0.2 and the alarm comes, two days after the simple share had moved. Watch both, and set the limit for the share from your own normal days."}],
    xlim=[.7, 7.3], ylim=[0, 40], xlabel="day", ylabel="%, or PSI × 100", hint="Three steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("Customers of a bank write messages, and each must reach the right one of 77 intents. The service may **answer**, **ask** the customer to choose among three intents, or pass the message to a **person**. It must not store card numbers, must not answer questions it does not know, and must show when the world changes."),
    DIAGRAM("flow", "The path of a message", "Two checks decide what happens. Everything stored has been cleaned first.", cols=5,
            nodes=[N("m", "message", "1 to 2,000 characters"), N("r", "redact", "email, card, phone", tone="warn"), N("e", "embed and classify", "77 probabilities", tone="accent"), N("s", "check", "similar enough? sure enough?", tone="accent"), N("a", "answer, ask, person", "and a log entry", tone="good")], edges=[["m", "r"], ["r", "e"], ["e", "s"], ["s", "a"]]),
    LOAD, H2("02", "privacy", "Privacy comes first"), PII,
    P("Redaction runs **before** training, logging and the model, so one function protects all three. The card rule also checks the **Luhn** digit, the checksum that every card number satisfies; an order number of 16 digits usually fails it and stays readable."),
    P("Look at the last line of output: the name *Jo* is still there. Patterns find things with a fixed form. Names and addresses need a named-entity model, and that misses some too. Say so in your privacy documents."),
    H2("03", "train", "Baseline, then encoder"), TRAIN,
    P("The baseline gets 0.891 and the encoder 0.929, so more than a third of the errors disappear. The common confusions, such as *card arrival* and *card delivery estimate*, are pairs that a person would also mix up. Asking the customer is better there than guessing, and the right intent is among the first three in 98.5% of cases."),
    H2("04", "scope", "Knowing when not to answer"),
    P("A classifier always names one of its 77 intents, even for a question about cooking. Compare two warning signs: the **highest probability**, and the **similarity** to the nearest training messages."), OOS, p1,
    P("Similarity is much better: at the same loss of real requests it stops 99.8% of the foreign messages, against 72.8%. The probability compares intents with each other, and one of them always looks best."),
    H2("05", "service", "The service"), APP,
    P("The second message shows why *ask* exists: three intents about unknown charges are all plausible. The third has a high probability of 0.766 for a cooking question, and only the similarity of 0.382 stops it."),
    H2("06", "gates", "Tests before a release"), GATE,
    P("Accuracy is one of seven gates. Each of the others stands for something that has gone wrong in real systems: an intent that fails alone, an answer that changes with a capital letter, a slow release. If a gate fails, the release stops and a person decides."),
    H2("07", "monitor", "A week in operation"), MON, p2,
    P("The alarm says **that** something changed. Grouping the messages that went to a person says **what**: each of the four groups is led by messages about crypto, and a person sees that in a minute. The last step, labelling and retraining, is the exercise."),
    CALLOUT("trap", "Accuracy in the dashboard stays perfect", "On days 4 to 7 the accuracy on the test set is still 0.929, because the test set does not contain the new product. An offline number cannot show a change in the world. Watch the inputs, and label a small random sample every week."),
    EX("Add an intent safely", "advanced", 45, [
        "(a) Add the intent *crypto wallet* with 8 examples and test it on 4 other messages. (b) Try to repair it. (c) Run the new model in the shadow of the old one on all 3,076 test messages."],
       ["Compare repeated examples with varied ones", "Count old answers that became better and worse", "Say whether you would release it"],
       "`sample_weight` in scikit-learn counts an example several times. It adds weight, not information.", SOL),
    CALLOUT("scenario", "The silent retraining", "A team retrains its router every night. One morning a third of *lost card* messages go to the marketing queue: somebody had uploaded a file with shifted labels. They now store the data version with each model, run the seven gates, shadow the old model for a day, and can go back with one command."),
]
L = lesson("10.8",
    lede="**On day 4 a new product appears, and the model's accuracy report still says 0.929.** Build a message router that removes personal details, knows when not to answer, must pass tests before release, and notices the change.",
    objectives=["Remove personal details before storing anything", "Reject messages outside the known intents", "Design a service that can answer, ask or pass on", "Write release tests that go beyond accuracy", "Detect and explain a change without labels"],
    prerequisites=["9.4", "9.5"], blocks=blocks,
    takeaways=["Redact before training, logging and prediction.", "Patterns find cards and emails. They do not find names.", "Similarity to training data catches foreign messages better than probability.", "Give the service three actions: answer, ask, pass on.", "A release needs several tests, and any of them can stop it.", "Learn the normal values of a monitor before you set an alarm.", "Group the unanswered messages to see what is new.", "New intents need varied examples. Repeating a few does not help.", "Compare old and new model on the same messages before switching."],
    quiz=[Q("The highest probability for a cooking question is 0.766. Why?", ["The model was trained on questions about food and drink", "The probabilities only compare the known intents", "The redaction step removed the important words", "The similarity cut-off had been set too low"], 1, "The 77 probabilities add up to 1. One intent always gets the largest share, even if none of them fits."),
          Q("Why is the similarity cut-off set on validation messages?", ["They are the only messages with known intents", "They contain examples from outside the scope", "They show which values are normal for real requests", "They were written by the employees who run the service"], 2, "The cut-off is the value that 95% of real requests exceed. No foreign message is needed to set it."),
          Q("Offline accuracy stays at 0.929 while more customers complain. What is the first suspicion?", ["The input has changed and the test set has not", "The model's weights have changed by themselves", "The customers are using the wrong channel for this", "The accuracy was computed on the training data"], 0, "A fixed test set describes the past. New products, new words and new customers show up in the traffic only."),
          Q("What does a shadow run tell you?", ["How fast the new model would be under full load", "Whether the customers like the new answers better", "Which of the old training examples had the wrong labels", "Which answers would change if you switched"], 3, "Both models see the same messages and only the old one answers. The differences can be read before anybody is affected.")],
    interview=[IQ("Beginner", "What should an NLP service log, and what not?", "Useful fields, and privacy.", "A request id, the model version, the decision, the scores and the time. The text only after personal details are removed, and only as long as it is needed.", "**Likely follow-up:** *Why the model version?* To find out which model made a decision and to compare versions. **Misconception:** that redaction with patterns makes text anonymous."),
               IQ("Intermediate", "How do you handle inputs that belong to no class?", "More than a probability cut-off.", "I measure the distance to known training examples and set a cut-off on validation data. I can also add a class for other topics, with examples from real traffic. I report two numbers: the share of real requests kept, and the share of foreign ones stopped.", "**Likely follow-up:** *Why not only the probability?* It compares classes with each other and can be high far away from all of them."),
               IQ("Advanced", "Which tests must pass before you release a new model?", "Absolute, relative, behavioural and operational tests.", "Minimum quality overall and per class, not worse than the current model, stable under small changes of spelling, correct on a list of known hard cases, safe on foreign input, and within the time limit. Then a shadow run and a small share of the traffic before all of it.", "**Likely follow-up:** *What if one class gets worse and the average better?* Then the owner of that class decides; the report must show it."),
               IQ("Expert", "Design the process from a drift alarm to a fixed model.", "Roles, timing, safeguards, feedback.", "The alarm opens a task with grouped examples of what is new. A person names the group and decides: new intent, new wording, or noise. We label a varied sample, retrain, pass the tests, shadow, and release in steps with a way back. Until then the service sends these messages to people, so nothing wrong is said. Afterwards the new examples join the test set.", "**Likely follow-up:** *How long may that take?* It depends on volume and harm. The fallback to people buys the time.")])
emit(L, "courses/nlp/lessons/10_projects/10.8.js", "Project: A Production NLP Service")
