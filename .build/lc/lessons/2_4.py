from mk import *
p = Patch("2.4")
p.code("The original is gone", "The original is gone (executed)", '''
from operator import itemgetter
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda, RunnableParallel, RunnablePassthrough
from fake import FakeChatModel
naive = ChatPromptTemplate.from_template("Summarise: {text}") | FakeChatModel(["a summary"]) | StrOutputParser()
print(repr(naive.invoke({"text": "long doc"})))
''', "A dict went in; a string came out. The document is no longer available.")
p.code("Compute and keep", "Compute and keep (executed)", '''
print(RunnableParallel(summary=naive, original=RunnablePassthrough()).invoke({"text": "long doc"}))
''', "One branch computes, the other forwards. Both are available downstream.")
p.code("Enriching a dict", "Enriching a dict (executed)", '''
words = RunnablePassthrough.assign(word_count=lambda x: len(x["text"].split()))
print(words.invoke({"text": "a b c"}))
''', "The original key survived. That is the whole difference from a plain fan-out.")
p.code("Assigns chain, and later", "Assigns chain, and later ones see earlier keys (executed)", '''
print((words | RunnablePassthrough.assign(is_long=lambda x: x["word_count"] > 2)).invoke({"text": "a b c d"}))
''', "The second assign read `word_count`, which the first one added.")
p.code("A builtin, coerced", "A builtin, coerced (executed)", '''
pipeline = {"text": itemgetter("doc"), "n": itemgetter("doc") | RunnableLambda(len)} | RunnablePassthrough()
print(pipeline.invoke({"doc": "hello", "other": 1}))
''', "`itemgetter` is from the standard library; the pipe coerces it like any function.")
p.sol("solution.py", '''
# an answer with sources: nothing that the caller needs is eaten on the way
DOCS = [{"id": "refunds#2", "text": "Refunds take 5 days."}, {"id": "shipping#1", "text": "Shipping is free."}]
def retrieve(x): return [d for d in DOCS if any(w.strip("?") in d["text"].lower() for w in x["question"].lower().split() if len(w) > 4)]

answer = (RunnablePassthrough.assign(context=lambda x: "\\n".join(d["text"] for d in x["docs"]))
          | ChatPromptTemplate.from_template("{context}\\n\\nQ: {question}") | FakeChatModel(["Five days."]) | StrOutputParser())
rag = (RunnablePassthrough.assign(docs=retrieve)
       | RunnablePassthrough.assign(answer=answer)
       | RunnablePassthrough.assign(sources=lambda x: [d["id"] for d in x["docs"]])
       | RunnableLambda(lambda x: {k: x[k] for k in ("answer", "sources", "user")}))
print(rag.invoke({"question": "How long do refunds take?", "user": "ann"}))
try: (answer | itemgetter("sources")).invoke({"question": "x", "docs": DOCS})
except TypeError as e: print("TypeError:", str(e)[:40], "- a string has no keys")
''', ["Each `assign` adds one key. `user` is never mentioned before the last step and still arrives there.", "`answer` is a whole chain as the value of one key. It may eat its input, because `assign` kept a copy.", "The last step picks what the caller may see. Without it the full documents would leave your service."],
      body=["Build a chain that returns the answer **and** the ids of its sources, and passes a key through that no step knows about. The full texts of the documents must not be in the result."],
      requirements=["Only `assign`, no hand-made copies", "The sources come from the same documents as the answer", "An unknown key survives", "The result has exactly three keys"], hint="The complete answer chain can be the value of a key in `assign`.")
p.save()
