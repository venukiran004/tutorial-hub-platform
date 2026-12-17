from mk import *
p = Patch("6.8")
p.rec("Four stages", REC)
p.prog("Four stages", "The pipeline as functions, and the ablation (executed)", '''
from rank_bm25 import BM25Okapi
from ragkit import BY_ID, EXACT, NATURAL, PUBLIC, Meaning, PairScore, ids, make_store, score, words
store, e, pair, bm = make_store(), Meaning(), PairScore(), BM25Okapi([words(d.page_content) for d in PUBLIC])
vec = {d.id: e.embed_query(d.page_content) for d in PUBLIC}
def dot(a, b): return sum(x * y for x, y in zip(a, b))

def dense(q, _, k=20): return ids(store.similarity_search(q, k=k))
def hybrid(q, _, k=20):
    s = bm.get_scores(words(q)); kw = [PUBLIC[i].id for i in sorted(range(len(s)), key=lambda i: -s[i])[:k] if s[i] > 0]; total = {}
    for ranked in (dense(q, _), kw):
        for place, i in enumerate(ranked, 1): total[i] = total.get(i, 0) + 1 / (60 + place)
    return sorted(total, key=lambda i: -total[i])[:k]
def diversify(q, found, k=8, lam=.7):
    qv, rest, out = e.embed_query(q), list(found), []
    while rest and len(out) < k:
        b = max(rest, key=lambda i: lam * dot(qv, vec[i]) - (1 - lam) * max((dot(vec[i], vec[j]) for j in out), default=0)); out.append(b); rest.remove(b)
    return out
def rerank(q, found):
    s = pair.score([(q, BY_ID[i].page_content) for i in found]); return [i for _, i in sorted(zip(s, found), key=lambda x: -x[0])]
def pipe(*stages):
    def run(q):
        found = None
        for s in stages: found = s(q, found)
        return found[:5]
    return run
for stages in ((dense,), (hybrid,), (dense, rerank), (hybrid, rerank), (hybrid, diversify, rerank), (dense, diversify, rerank)):
    pair.pairs = 0; a, b = score(pipe(*stages), NATURAL), score(pipe(*stages), EXACT)
    print(f"{' + '.join(s.__name__ for s in stages):28} ordinary {a}   exact {b}   pairs {pair.pairs / 22:.0f}")
''', "Each pair is recall@5 and MRR. Every stage is a function with the same signature, so a configuration is a tuple. Compare the last column: a cheap stage in front makes the expensive one cheaper. Here it also costs something: diversify removed one exact term before the second stage could see it.")
p.sol("solution.py", '''
# which stage earns its place? leave each one out, and look at single questions too
CASES = NATURAL + EXACT
def rr(f, q, good): return next((1 / i for i, x in enumerate(f(q), 1) if x in good), 0)
full = (hybrid, diversify, rerank)
variants = {"nothing": full, "hybrid": (dense, diversify, rerank), "diversify": (hybrid, rerank), "rerank": (hybrid, diversify)}
base = {q: rr(pipe(*full), q, g) for q, g in CASES}
print(f"{'left out':17} MRR    better  worse  pairs")
for name, stages in variants.items():
    pair.pairs = 0; now = {q: rr(pipe(*stages), q, g) for q, g in CASES}
    print(f"{name:17} {sum(now.values()) / len(now):.3f}  {sum(now[q] > base[q] for q in now):6}  {sum(now[q] < base[q] for q in now):5}  {pair.pairs / len(CASES):5.0f}")

def keep(name, allowed=.01):
    now = sum(rr(pipe(*variants[name]), q, g) for q, g in CASES) / len(CASES); return sum(base.values()) / len(base) - now > allowed
print({name: "stage earns its place" if keep(name) else "can go" for name in variants if name != "nothing"})
''', ["Leaving one stage out of the full pipeline answers the practical question: what would I lose?", "The result holds for this pipeline only. After a stage has gone, the others must be measured again.", "With 22 questions one question moves the average by almost 0.05. Read the columns “better” and “worse” before you decide."],
      body=["Leave each stage out of the full pipeline, one at a time. Report MRR, the number of questions that got better and worse, and the cost. Then write a rule that says which stage can go."],
      requirements=["One stage less in each variant", "Single questions, not only the average", "Cost in pairs", "A rule with a limit"], hint="A configuration is a tuple of functions.")
p.save()
