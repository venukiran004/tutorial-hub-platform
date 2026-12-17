from mk import *
p = Patch("1.6")
p.run("The shape")
p.code("Three filters, no text touched", "Three filters, no text touched (executed)", '''
docs = [Document("Quarterly revenue rose 12 percent.", metadata={"team": "finance", "year": 2026, "public": False}),
        Document("The API gateway now supports mTLS.", metadata={"team": "platform", "year": 2026, "public": True}),
        Document("Revenue guidance for the year was raised.", metadata={"team": "finance", "year": 2025, "public": True})]
for name, keep in (("team == platform", lambda m: m["team"] == "platform"), ("year == 2026", lambda m: m["year"] == 2026), ("public only", lambda m: m["public"])):
    print(f"{name:17}", [x.page_content for x in docs if keep(x.metadata)])
''', "The third filter removed a document marked `public: False`.")
p.code("The interface", "The interface (executed)", '''
from langchain_core.embeddings import DeterministicFakeEmbedding, Embeddings
emb = DeterministicFakeEmbedding(size=8)                      # vectors from a hash: the right shape, no meaning
print(isinstance(emb, Embeddings), [len(v) for v in emb.embed_documents(["a", "b"])], len(emb.embed_query("a")))
''', "Two methods, because some models genuinely do different things in each.")
p.code("A retriever in six lines", "A retriever in six lines (executed)", '''
from langchain_core.retrievers import BaseRetriever
from langchain_core.runnables import Runnable, RunnableLambda

class KeywordRetriever(BaseRetriever):
    """The smallest honest retriever: substring match."""
    docs: list[Document]
    k: int = 2
    def _get_relevant_documents(self, query, *, run_manager):
        return [d for d in self.docs if query.lower() in d.page_content.lower()][:self.k]

r = KeywordRetriever(docs=docs)
print([d.page_content for d in r.invoke("revenue")])
print("is a Runnable:", isinstance(r, Runnable), "| in a pipe:", (r | RunnableLambda(len)).invoke("revenue"))
''', "Query in, list of Documents out. One method, and the base class makes it a Runnable.")
p.code("What a tool carries", "What a tool carries (executed)", '''
from langchain_core.tools import tool
@tool
def lookup_order(order_id: str) -> str:
    """Look up an order by its id. Use for questions about a specific order."""
    return f"order {order_id}: shipped"
print(lookup_order.name, "|", lookup_order.description, "|", lookup_order.args)
print(lookup_order.invoke({"order_id": "A-1"}))
''', "The docstring became the description, and the description is what the model reads.")
p.code("Counting chain events", "Counting chain events (executed)", '''
from langchain_core.callbacks import BaseCallbackHandler
class Counter(BaseCallbackHandler):
    starts = ends = 0
    def on_chain_start(self, *args, **kw): self.starts += 1
    def on_chain_end(self, *args, **kw): self.ends += 1
c = Counter()
chain = RunnableLambda(lambda x: x + 1) | RunnableLambda(lambda x: x * 10)
print(chain.invoke(1, config={"callbacks": [c]}), "| starts", c.starts, "ends", c.ends)
''', "Two steps written, three chain events. The sequence is itself a chain.")
p.sol("solution.py", '''
# all five objects in one chain, with the access rule in the retriever and not in the prompt
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough
from fake import FakeChatModel

class PublicOnly(BaseRetriever):
    inner: BaseRetriever
    user: str
    def _get_relevant_documents(self, query, *, run_manager):
        found = self.inner.invoke(query, config={"callbacks": run_manager.get_child()})
        return [d for d in found if d.metadata["public"] or self.user == "employee"]

class Log(BaseCallbackHandler):
    def on_retriever_end(self, documents, **kw): print("  retriever returned", len(documents))

model = FakeChatModel(["Revenue guidance was raised."])
def build(user):
    return {"context": PublicOnly(inner=r, user=user) | (lambda ds: "\\n".join(d.page_content for d in ds)), "question": RunnablePassthrough()} | ChatPromptTemplate.from_template("{context}\\n\\n{question}") | model | StrOutputParser()
for user in ("guest", "employee"):
    print(user); build(user).invoke("revenue", config={"callbacks": [Log()]})
    print("  the model saw the internal number:", "12 percent" in model.seen[-1][0].content)
''', ["The document that a guest may not see never reaches the model. No prompt can give it away.", "The inner retriever passes the callbacks on, so both appear in a trace, as parent and child.", "Document, retriever, prompt, model and parser are joined by the pipe only."],
      body=["Connect a document store, a retriever, a prompt, a model and a parser. Wrap the retriever in a second one that removes internal documents for guests. Prove with the messages that the model received that nothing internal got through."],
      requirements=["The rule is in code, not in the prompt", "The wrapper works with every retriever", "A callback shows how many documents come back", "The proof uses the model's input, not its answer"], hint="`model.seen[-1]` holds the messages of the last call.")
p.save()
