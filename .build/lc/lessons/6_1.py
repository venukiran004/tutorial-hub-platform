from mk import *
p = Patch("6.1")
p.rec("Measured on this machine", REC)
p.rec("Extrapolating the per-document", "Calculated from the recorded times above.")
p.rec("One query, scored against", REC); p.rec("Two questions the corpus answers", REC)
p.prog("Extrapolating the per-document", "Count the work instead of the seconds (executed)", '''
from langchain_core.embeddings import Embeddings
from ragkit import BY_ID, PUBLIC, Meaning, PairScore, Store, ids
class Counted(Embeddings):
    def __init__(self): self.inner, self.n = Meaning(), 0
    def embed_query(self, t): self.n += 1; return self.inner.embed_query(t)
    def embed_documents(self, ts): self.n += len(ts); return self.inner.embed_documents(ts)

emb, pair = Counted(), PairScore()
store = Store.from_documents(PUBLIC, emb); once = emb.n; emb.n = 0
questions = ["refund", "password", "backup", "Retry-After"]
for q in questions:
    found = ids(store.similarity_search(q, k=10)); pair.score([(q, BY_ID[i].page_content) for i in found])
print("model runs before the first question:", once)
print("model runs per question: embedding", emb.n / len(questions), "| pairs", pair.pairs / len(questions))
print("a million documents: embedding still", 1, "| pairs without a first stage: 1,000,000")
''', "The number of model runs does not depend on the machine. The embedding model runs once per question, whatever the size of the corpus. The pair model runs once per candidate.")
p.prog("Two questions the corpus answers", "Compare scores inside one question only (executed)", '''
for q in ("how do I make retrying a write safe", "how long before I get signed out"):
    s = sorted(zip(pair.score([(q, d.page_content) for d in PUBLIC]), ids(PUBLIC)), reverse=True)
    print(f"{q}\\n   first {s[0][0]:.2f} {s[0][1]}, second {s[1][0]:.2f} {s[1][1]}")
''', "The first place is worth 1.50 for one question and 0.20 for the other. One limit cannot serve both, because the scale belongs to the question.")
p.sol("solution.py", '''
# decide how many pairs you can afford, from a time budget and three measured numbers
def plan(budget_ms, embed_ms, pair_ms, search_ms=1, batch=1, overhead_ms=5):
    left = budget_ms - embed_ms - search_ms
    batches = int(left // (overhead_ms + pair_ms * batch)) if left > 0 else 0
    return batches * batch
print("budget  on a CPU (68 ms per pair)  on a GPU (batch of 32, 0.4 ms per pair)")
for budget in (150, 300, 800, 1500): print(f"{budget:6}  {plan(budget, 104, 68):26}  {plan(budget, 8, .4, batch=32):26}")

def naive(total_dense, total_rerank): return total_rerank / total_dense
query, vector, per_pair = 104.5, 19970.9 / 1e7, 3036.8 / 41                      # the recorded numbers of this lesson, in ms
print(f"whole question, 20 pairs against a search of 41: {naive(query + 41 * vector, query + 20 * per_pair):.0f}x")
print(f"per document scored: {per_pair / vector:,.0f}x")
for n in (41, 10_000, 1_000_000): print(f"{n:>9,} documents: search {query + n * vector:10,.0f} ms, pairs for all {n * per_pair / 1000 / 3600:8.2f} h")
''', ["The first factor depends on the corpus size and on the fixed time for the question. Only the second one can be scaled.", "Batching matters as much as the hardware: a call for each pair wastes the overhead.", "Put in your own three numbers. The ones here were recorded on one CPU."],
      body=["From a time budget and three measured times, calculate how many candidates a pair model may score. Then show why the factor for a whole question misleads and the factor per document does not."],
      requirements=["Fixed cost and cost per document are separate", "A table for several budgets", "The effect of batching"], hint="Take the fixed time off the budget first.")
p.save()
