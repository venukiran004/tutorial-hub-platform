from mk import *
p = Patch("7.2")
for t in ("The eight genuine failures", "All eight fixed", "Rewrites made without seeing", "Union of five variants"): p.rec(t, REC)
p.prog("Union of five variants", "A union, and a fusion, of the same variants (executed)", '''
from ragkit import ids, make_store
store = make_store()
def dense(q, k=5): return ids(store.similarity_search(q, k=k))
def place(found, good): return found.index(good) + 1 if good in found else None
question, good = "the robot keeps emailing me", "api-webhooks"
variants = ["stop the mails", "turn off automatic messages", "too many notification events", "disable webhook notification", "the bot writes to me all the time"]
for v in [question, *variants]: print(f"{v:36} place {place(dense(v), good)}")
union = list(dict.fromkeys(i for v in variants for i in dense(v)))
points = {}
for v in variants:
    for n, i in enumerate(dense(v), 1): points[i] = points.get(i, 0) + 1 / (n + 1)
print("union:", len(union), "documents, place", place(union, good), "| fused: place", place(sorted(points, key=lambda i: -points[i]), good))
''', "The user's words find nothing. The variant that uses the word of the documentation does.")
p.code("The three transformations as stock", "The transformations as stock retrievers (executed)", '''
from langchain_classic.retrievers.multi_query import MultiQueryRetriever          # pip install langchain-classic
from langchain_core.documents import Document
from pydantic import BaseModel
from fake import FakeChatModel
from ragkit import Store, Meaning

rewriter = FakeChatModel(["\\n".join(variants[:4])])                                # a real model would write these lines
multi = MultiQueryRetriever.from_llm(retriever=store.as_retriever(search_kwargs={"k": 3}), llm=rewriter)
found = ids(multi.invoke(question)); print("multi-query:", len(found), "documents,", good in found, "| model calls", len(rewriter.seen))

class Search(BaseModel):                                                           # a filter and a question, as structured output
    """Search the policies."""
    query: str
    year: int | None = None
policies = Store.from_documents([Document(f"A refund is paid within {d} days.", id=str(y), metadata={"year": y}) for y, d in ((2023, 30), (2024, 14), (2025, 10))], Meaning())
def self_query(wanted: Search): return [d.id for d in policies.similarity_search(wanted.query, k=3, filter=lambda d: wanted.year in (None, d.metadata["year"]))]
print("“refund policy from 2024” as text only:", self_query(Search(query="refund policy from 2024")), "| with a filter:", self_query(Search(query="refund policy", year=2024)))
''', "`MultiQueryRetriever` is §04 as one line. For filters, let the model fill a small schema (1.5) and build the filter in your own code. `SelfQueryRetriever` does the same with a query language of its own, and it needs a translator for each store.")
p.sol("solution.py", '''
# search first, rewrite only after a failure, and count what it costs
from ragkit import NATURAL
VAGUE = [("the robot keeps emailing me", {"api-webhooks"}, "disable webhook notification"), ("I want out", {"bill-cancel-sub"}, "cancel my subscription"), ("am I safe if the building burns", {"ops-backup"}, "backup in another region")]
REWRITE = {q: r for q, _, r in VAGUE}
def best(q): return store.similarity_search_with_score(q, k=1)[0][1]
def build(when, model):
    def search(q):
        if when == "always" or (when == "on failure" and best(q) < .6):
            new = model.invoke(q).content
            if best(new) > best(q): return dense(new)                              # keep the better of the two
        return dense(q)
    return search
cases = [(q, g) for q, g in NATURAL] + [(q, g) for q, g, _ in VAGUE]
print(f"{'rewrite':11} right at place 1  model calls for {len(cases)} questions")
for when in ("never", "always", "on failure"):
    model = FakeChatModel([lambda m: REWRITE.get(m[-1].content, m[-1].content)]); f = build(when, model)
    print(f"{when:11} {sum(f(q)[0] in g for q, g in cases):16}  {len(model.seen):11}")
''', ["The rewrites stand in a table, and they were written by somebody who knew the documents. Real rewrites will be worse. The saving in model calls is the result to look at.", "The better of the two searches wins, so a bad rewrite cannot replace a good result.", "The limit for “failure” is the problem of 7.1 again: a confident wrong result is never rewritten."],
      body=["Rewrite a question only if the first search looks bad, and keep the better of the two results. Compare “never”, “always” and “on failure”: how many questions are right, and how many model calls are needed?"],
      requirements=["No call for a question that works", "A bad rewrite must do no harm", "Both columns in one table"], hint="Use the best score as the sign of a failure, with the caution of 7.1.")
p.save()
