from mk import *
p = Patch("5.5")
for t in ("An exact index", "One query, with and without"): p.rec(t, REC)
p.code("The same two jobs", "The same two jobs through the stock store API (executed)", '''
from langchain_core.vectorstores import InMemoryVectorStore
from ragkit import DOCS, Meaning, ids
store = InMemoryVectorStore(Meaning())
store.add_documents(DOCS)                                        # 28 documents, three of them restricted
q = "what are the engineering salary bands"
print("no filter    :", ids(store.similarity_search(q, k=3)))
print("public only  :", ids(store.similarity_search(q, k=3, filter=lambda d: d.metadata["public"])))
print("with scores  :", [(d.id, round(s, 2)) for d, s in store.similarity_search_with_score(q, k=2)])
store.delete(["int-salary"]); print("after delete :", ids(store.similarity_search(q, k=1)))
''', "`similarity_search` hides the index; `filter=` is the job this lesson is about. The in-memory store takes a function; Chroma, pgvector and most others take a dict such as `{\"public\": True}`.")
p.prog("The same two jobs", "Filter after the search, and what is lost (executed)", '''
internal = "internal engineering outage review"
def after(q, k=3): return [d.id for d in store.similarity_search(q, k=k) if d.metadata["public"]]
def before(q, k=3): return ids(store.similarity_search(q, k=k, filter=lambda d: d.metadata["public"]))
store.add_documents(DOCS)
print("filter after the search :", after(internal)); print("filter in the search    :", before(internal))
''', "The first version returns fewer than three documents, and the missing ones were the best matches.")
p.sol("solution.py", '''
# a retriever that cannot forget the filter: the user is a required argument, and unknown means no access
from dataclasses import dataclass
@dataclass(frozen=True)
class User: name: str; teams: frozenset = frozenset()

class SafeSearch:
    def __init__(self, store): self._store = store                          # private: nobody else gets the store
    @staticmethod
    def allowed(user, meta):
        return meta.get("public") is True or meta.get("team") in user.teams  # a missing field means no
    def __call__(self, question, *, user, k=5):
        if user is None: raise PermissionError("no user, no search")
        return self._store.similarity_search(question, k=k, filter=lambda d: self.allowed(user, d.metadata))

search = SafeSearch(store)
ann, pia = User("ann"), User("pia", frozenset({"people"}))
print("ann:", ids(search(q, user=ann, k=2))); print("pia:", ids(search(q, user=pia, k=2)))
try: search(q, user=None)
except PermissionError as e: print("refused:", e)

from langchain_core.documents import Document
store.add_documents([Document("Engineering salary bands, draft without metadata", id="draft", metadata={"id": "draft"})])
questions = [d.page_content for d in DOCS] + ["salary", "internal", "outage", ""]
leaks = [(x, d.id) for x in questions for d in search(x, user=ann, k=28) if d.metadata.get("public") is not True]
print("questions tried:", len(questions), "| leaks:", leaks)
''', ["The store is private and the user is a required argument, so a forgotten filter is a `TypeError` and not a leak.", "`is True` and `.get` make a document without metadata invisible. Think what `!= False` would do here.", "The test asks for **all** documents with many questions and looks for a single forbidden one."],
      body=["Wrap the store so that no caller can forget the permission filter. A document without the field must stay hidden. Prove it with a test that asks many questions and looks for one forbidden document."],
      requirements=["The user is a required argument", "Missing metadata means no access", "Internal documents for the right team only", "A test over many questions"], hint="Write the rule as “allowed if”, never as “forbidden if”.")
p.save()
