from mk import *
p = Patch("6.6")
for t in ("Pairwise similarity among", "fetch_k=20, selecting 5", "MMR against the baseline", "Varying the candidate pool"): p.rec(t, REC)
p.code("Greedy selection", "Greedy selection (executed)", '''
from ragkit import BY_ID, NATURAL, PUBLIC, Meaning, ids, make_store, score
store, e = make_store(), Meaning()
vec = {d.id: e.embed_query(d.page_content) for d in PUBLIC}
def dot(a, b): return sum(x * y for x, y in zip(a, b))
def mmr(q, fetch=20, k=4, lam=.5):
    qv = e.embed_query(q); rest, chosen = ids(store.similarity_search(q, k=fetch)), []
    while rest and len(chosen) < k:
        best = max(rest, key=lambda i: lam * dot(qv, vec[i]) - (1 - lam) * max((dot(vec[i], vec[j]) for j in chosen), default=0))
        chosen.append(best); rest.remove(best)
    return chosen
q = "I ordered the wrong thing and want to stop it"
for lam in (1.0, .7, .5, .0): print(f"lambda {lam}: {mmr(q, lam=lam)}")
print("the library:", ids(store.max_marginal_relevance_search(q, k=4, fetch_k=20, lambda_mult=.5)) == mmr(q))
''', "Greedy and quadratic in the number of chosen documents — fine over 20, not over a corpus. The store has it built in.")
p.prog("Varying the candidate pool", "fetch_k at work, and the price in recall (executed)", '''
for fetch in (4, 8, 25): print(f"fetch {fetch:2}: {mmr(q, fetch=fetch)}")
for lam in (1.0, .7, .5, .3): print(f"lambda {lam}: recall@4, MRR", score(lambda x: mmr(x, lam=lam), NATURAL, 4))
''', "At `fetch=4` the same four documents come back in another order. The metrics only show the price of diversity. Its benefit is not in these labels.")
p.code("And the retriever that attacks", "Search small, return large (executed)", '''
from langchain_classic.retrievers import ParentDocumentRetriever                  # pip install langchain-classic
from langchain_classic.storage import InMemoryStore
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
page = Document(" ".join(BY_ID[i].page_content for i in ("bill-cancel-sub", "bill-cancel-trial", "bill-cancel-order", "bill-refund")), metadata={"id": "page-cancelling"})
parents = ParentDocumentRetriever(vectorstore=make_store([]), docstore=InMemoryStore(), child_splitter=RecursiveCharacterTextSplitter(chunk_size=90, chunk_overlap=0))
parents.add_documents([page, *[BY_ID[i] for i in ("auth-reset", "ops-backup", "api-limits")]])
small = parents.vectorstore.similarity_search("quit the trial", k=3); large = parents.invoke("quit the trial")
print("children:", [(d.metadata["id"], len(d.page_content)) for d in small]); print("returned:", [(d.metadata["id"], len(d.page_content)) for d in large])
''', "Search small for precision, return large for context. Several children of one page give the page once.")
p.sol("solution.py", '''
# measure diversity itself, since recall cannot see it
from itertools import combinations
def sameness(found): return max((dot(vec[a], vec[b]) for a, b in combinations(found, 2)), default=0)
def topics(found): return len({i.rsplit("-", 1)[0] if "cancel" in i else i for i in found})         # all cancel documents are one topic
print("lambda  recall@4  most similar pair  topics")
for lam in (1.0, .9, .8, .7, .5, .3):
    lists = [mmr(x, lam=lam) for x, _ in NATURAL]
    print(f"{lam:6}  {score(lambda x: mmr(x, lam=lam), NATURAL, 4)[0]:8.3f}  {sum(map(sameness, lists)) / len(lists):17.2f}  {sum(map(topics, lists)) / len(lists):6.2f}")

def choose(allowed_loss=.02):
    base = score(lambda x: mmr(x, lam=1.0), NATURAL, 4)[0]
    ok = [l for l in (1.0, .9, .8, .7, .5, .3) if score(lambda x: mmr(x, lam=l), NATURAL, 4)[0] >= base - allowed_loss]
    return min(ok)
print("smallest lambda without a loss of recall:", choose())
''', ["Two new numbers show what MMR is for: the most similar pair and the number of topics.", "Recall is the limit and not the goal here. Take the most diversity that costs no recall.", "More topics are useful only if the question needs several sources. For a question with one answer they are noise."],
      body=["Recall and MRR cannot see diversity. Define two numbers that can, measure them for six values of lambda, and write a rule that chooses lambda without a loss of recall."],
      requirements=["At least two measures of diversity", "Recall in the same table", "A rule for the choice"], hint="The largest similarity between two chosen documents shows duplicates.")
p.save()
