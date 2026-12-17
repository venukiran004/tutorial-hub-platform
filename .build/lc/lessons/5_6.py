from mk import *
p = Patch("5.6")
for t in ("The whole interface", "A retriever in a pipe"): p.rec(t, REC)
p.prog("The whole interface", "One method (executed)", '''
from ragkit import DOCS, PUBLIC, Meaning, ids, make_store
store = make_store()
retriever = store.as_retriever(search_kwargs={"k": 3})
for d in retriever.invoke("how do I make retrying a write safe"): print(f"{d.id:18} {d.page_content[:60]}")
''', "A string goes in; documents come out. Nothing about vectors appears in the signature.")
p.prog("A retriever in a pipe", "The same in a pipe (executed)", '''
def format_docs(docs): return "\\n\\n".join(f"[{d.metadata['id']}] {d.page_content}" for d in docs)
print((store.as_retriever(search_kwargs={"k": 1}) | format_docs).invoke("how many calls can I make"))
print("as a batch:", [len(x) for x in retriever.batch(["refund", "password"])])
''', "A plain function after `|` becomes a step of the chain.")
p.code("as_retriever, and the three", "as_retriever, and the three things it configures (executed)", '''
q = "stop my plan renewing"
for title, r in (("top 4", store.as_retriever(search_kwargs={"k": 4})),
                 ("threshold .5", store.as_retriever(search_type="similarity_score_threshold", search_kwargs={"k": 4, "score_threshold": .5})),
                 ("mmr", store.as_retriever(search_type="mmr", search_kwargs={"k": 4, "fetch_k": 20, "lambda_mult": .5}))):
    print(f"{title:13}", ids(r.invoke(q)))
print("no answer    ", store.as_retriever(search_type="similarity_score_threshold", search_kwargs={"k": 4, "score_threshold": .5}).invoke("who sells shoes"))
''', "One line each, and the middle one changes the output **contract**: it can return fewer documents, or none. `InMemoryVectorStore` does not support the threshold by itself; `make_store` in `ragkit` adds the missing method.")
p.prog("as_retriever, and the three", "What changes per request goes into the call (executed)", '''
from langchain_core.runnables import ConfigurableField
flexible = make_store(DOCS).as_retriever(search_kwargs={"k": 3}).configurable_fields(search_kwargs=ConfigurableField(id="search"))
for who, allow in (("ann", lambda d: d.metadata["public"]), ("pia", lambda d: True)):
    print(who, ids(flexible.invoke("salary bands", config={"configurable": {"search": {"k": 2, "filter": allow}}})))
''', "One store for all users. The filter and `k` travel with the call.")
p.sol("solution.py", '''
# a retriever of your own: subclass BaseRetriever, and it has invoke, batch, async and callbacks
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.retrievers import BaseRetriever
from langchain_core.documents import Document
from ragkit import words

class KeywordFirst(BaseRetriever):
    """Looks for an exact rare term first and asks the vector store for the rest."""
    docs: list
    fallback: BaseRetriever
    k: int = 3
    def _get_relevant_documents(self, query, *, run_manager):
        asked = [w for w in words(query) if sum(w in words(d.page_content) for d in self.docs) in (1, 2)]
        exact = [d for d in self.docs if any(w in words(d.page_content) for w in asked)]
        rest = [d for d in self.fallback.invoke(query, config={"callbacks": run_manager.get_child()}) if d.id not in {e.id for e in exact}]
        return [Document(d.page_content, id=d.id, metadata={**d.metadata, "found_by": how}) for how, ds in (("word", exact), ("meaning", rest)) for d in ds][:self.k]

class Log(BaseCallbackHandler):
    def on_retriever_end(self, documents, **kw): print("   event: retriever returned", len(documents))
mine = KeywordFirst(docs=PUBLIC, fallback=make_store().as_retriever(search_kwargs={"k": 5}))
for q in ("Retry-After", "I forgot my password"):
    print(q); out = mine.invoke(q, config={"callbacks": [Log()]}); print("  ", [(d.id, d.metadata["found_by"]) for d in out])
''', ["You write one method. `invoke`, `batch`, `ainvoke` and the events come from the base class.", "`run_manager.get_child()` puts the inner retriever under the outer one in a trace (4.2).", "`found_by` in the metadata costs nothing and answers the first question of every debugging session.", "The documents are copied before the metadata is changed, so that the store stays as it was."],
      body=["Write a `BaseRetriever` of your own: documents with a rare word of the question come first, the rest comes from a vector store. Each document says how it was found, and a callback sees both retrievers."],
      requirements=["Subclass of `BaseRetriever` with one method", "No document twice", "The way it was found is in the metadata", "Events of both retrievers"], hint="The method is `_get_relevant_documents(self, query, *, run_manager)`.")
p.save()
