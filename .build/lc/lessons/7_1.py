from mk import *
p = Patch("7.1")
for t in ("Top-1 cosine, answerable", "There is no row with zero", "AUC — the probability", "Scoring each query against"): p.rec(t, REC)
p.prog("AUC — the probability", "The sweep and both signals, without a model (executed)", '''
from ragkit import NATURAL, UNANSWERABLE, ids, make_store
store = make_store()
def signals(q): (_, a), (_, b) = store.similarity_search_with_score(q, k=2); return {"top": a, "gap": a - b}
yes, no = [signals(q) for q, _ in NATURAL], [signals(q) for q in UNANSWERABLE]
def auc(key): return sum((y[key] > n[key]) + .5 * (y[key] == n[key]) for y in yes for n in no) / (len(yes) * len(no))
for key in ("top", "gap"): print(f"{key}: answerable from {min(y[key] for y in yes):.2f}, unanswerable up to {max(n[key] for n in no):.2f}, AUC {auc(key):.3f}")
print("limit  wrongly refused  wrongly answered")
for t in (.3, .5, .65, .8, .92): print(f"{t:5}  {sum(y['top'] < t for y in yes):15}  {sum(n['top'] >= t for n in no):16}")
''', "The same shape: no limit gives zero in both columns. “Can I pay in Bitcoin” is a question about paying, so it looks answerable.")
p.sol("solution.py", '''
# choose the limit from the price of the two errors, and add a second check that reads the question
from ragkit import PUBLIC, words
def cost(t, refuse, wrong): return refuse * sum(y["top"] < t for y in yes) + wrong * sum(n["top"] >= t for n in no)
grid = [i / 100 for i in range(0, 101)]
for title, refuse, wrong in (("a refusal is as bad as a wrong answer", 1, 1), ("medical advice: wrong is 20 times worse", 1, 20), ("support: wrong is 3 times worse", 1, 3)):
    best = min(grid, key=lambda t: cost(t, refuse, wrong)); print(f"{title:42} limit {best:.2f}  refused {sum(y['top'] < best for y in yes)}/14  wrong {sum(n['top'] >= best for n in no)}/5")

known = {w for d in PUBLIC for w in words(d.page_content)} | {w for q, _ in NATURAL[::2] for w in words(q)}      # the words of the texts and of half of the questions
def unknown_name(question):                                                     # a name in capitals that occurs nowhere
    return [w for w in question.split()[1:] if w[:1].isupper() and len(w) > 1 and w.lower().strip("?.,") not in known]
def guard(q, t=.5):
    if unknown_name(q): return f"no: {unknown_name(q)[0]} is not in the documentation"
    s = signals(q)["top"]
    return "yes" if s >= t else f"no: best score {s:.2f}"
print("answerable and accepted:", sum(guard(q) == "yes" for q, _ in NATURAL), "of 14")
for q in UNANSWERABLE: print(f"  {q:38} {guard(q)}")
''', ["There is no best limit without the price of the errors. The price is a decision of the product and not of the program.", "The second check reads the question. It catches Salesforce and Bitcoin, where the similarity cannot help.", "One question still passes. The next line of defence is the prompt, and after it the check of the source (7.4)."],
      body=["Choose the limit for three products with different prices for the two errors. Then add a second check that does not use similarity, and show which questions still pass."],
      requirements=["A cost for each error", "Three products, three limits", "A second signal of another kind", "The questions that still pass"], hint="Minimise `price_refused * refused + price_wrong * wrong` over a grid.")
p.save()
