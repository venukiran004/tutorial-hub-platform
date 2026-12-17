from mk import *
p = Patch("1.8")
p.sub("29 packages", "33 packages")
p.sub("`langgraph` 34", "`langgraph` 38")
p.sub("and 34 in", "and 38 in")
p.sub("is 29 things", "is 33 things")
p.sub("`langgraph` to 34", "`langgraph` to 38")
p.sub("langgraph to 34", "langgraph to 38")
p.sub("34 packages", "38 packages")
p.sub("1.4.7", "1.9.5")
p.sub("1.2.5", "1.3.4")
p.code("Install closure", "Install closure (executed)", '''
from importlib.metadata import PackageNotFoundError, distribution, version
from packaging.requirements import Requirement

def closure(name, seen=None):
    seen = set() if seen is None else seen
    for line in distribution(name).requires or []:
        r = Requirement(line)
        if r.marker and not r.marker.evaluate({"extra": ""}): continue        # optional parts do not count
        if r.name.lower() not in seen:
            try: distribution(r.name)
            except PackageNotFoundError: continue
            seen.add(r.name.lower()); closure(r.name, seen)
    return seen
for name in ("langchain-core", "langgraph", "langchain"): print(f"{name:15} {version(name):7} {len(closure(name))} packages")
''', "Resolved from installed metadata, excluding optional extras. The number grows slowly: an earlier release of the same year had 29 and 34. Run it in your own environment.")
p.norun("Without a framework", "Without a framework", '''
def answer(question):
    resp = client.chat.completions.create(
        model=MODEL,
        messages=[{"role": "system", "content": "You are terse."},
                  {"role": "user",   "content": question}])
    return resp.choices[0].message.content.strip()
''', "Six lines, one concept, and the traceback goes straight through your own code.")
p.code("With one", "With one (executed)", '''
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel
model = FakeChatModel(["42."])
chain = ChatPromptTemplate.from_messages([("system", "You are terse."), ("human", "{question}")]) | model | StrOutputParser()
def answer(q): return chain.invoke({"question": q})
print(answer("What is 6 times 7?"))
''', "Three lines, and three concepts a reader has to know first.")
p.sol("solution.py", '''
# the same four requirements, by hand and with the protocol
import time
from langchain_core.messages import HumanMessage

class RawClient:                                              # stands in for a provider SDK
    def __init__(self, failures): self.left = failures
    def complete(self, text):
        if self.left: self.left -= 1; raise ConnectionError("503")
        return f"answer to {text}"

def by_hand(primary, backup, text, tries=3):                  # retry and fallback, and still no streaming, batching or tracing
    for client in (primary, backup):
        for n in range(tries):
            try: return client.complete(text)
            except ConnectionError: time.sleep(.001 * 2 ** n)
    raise ConnectionError("both are down")
print("by hand:      ", by_hand(RawClient(99), RawClient(1), "q"))

down, up = FakeChatModel([ConnectionError("503")]), FakeChatModel(["answer to q"])
def retry(m): return m.with_retry(stop_after_attempt=3, retry_if_exception_type=(ConnectionError,), exponential_jitter_params={"initial": .001, "max": .01})
robust = retry(down).with_fallbacks([retry(up)]) | StrOutputParser()
print("with protocol:", robust.invoke("q"), "| batch:", robust.batch(["a", "b"]), "| stream:", len(list(robust.stream("q"))), "chunks")

def need_framework(requirements, limit=3): return "use it" if len(requirements) >= limit else "call the SDK"
for r in (["one call"], ["retry", "fallback", "streaming", "tracing"]): print(need_framework(r), r)
''', ["By hand, two requirements need eight lines. Each new one touches the same function.", "With the protocol the fifth and the sixth requirement are already there: `batch` and `stream`.", "The limit of three is a rule of thumb. Write down your own number **before** the discussion."],
      body=["Build retry and fallback twice: by hand around a plain client, and with the protocol. Then ask both versions for batching and streaming. Decide with a rule when the dependency is worth it."],
      requirements=["Both versions survive a dead primary", "Batch and stream with the second version", "A rule with a number", "Measured package counts, not guessed ones"], hint="`with_retry` and `with_fallbacks` return a Runnable, so every other method still works.")
p.save()
