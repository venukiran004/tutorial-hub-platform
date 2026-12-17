from mk import *
p = Patch("2.3")
p.code("Three branches on the same input", "Three branches on the same input (executed)", '''
import time
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda, RunnableParallel, RunnablePassthrough
from fake import FakeChatModel
class Slow(FakeChatModel):
    seconds: float = .1
    def _generate(self, *a, **kw): time.sleep(self.seconds); return super()._generate(*a, **kw)
def branch(answer, seconds=.1): return ChatPromptTemplate.from_template("{text}") | Slow([answer], seconds=seconds) | StrOutputParser()
def timed(f): start = time.perf_counter(); r = f(); return r, time.perf_counter() - start

parts = {"summary": branch("a short summary"), "sentiment": branch("positive"), "topic": branch("technology")}
out, wide = timed(lambda: RunnableParallel(parts).invoke({"text": "some input"}))
_, row = timed(lambda: [p.invoke({"text": "some input"}) for p in parts.values()])
print(out); print(f"together {wide:.2f} s, one after another {row:.2f} s")
''', "A thread pool, not bookkeeping.")
p.code("Two fast branches and one slow", "Two fast branches and one slow one (executed)", '''
_, t = timed(lambda: RunnableParallel(a=branch("x"), b=branch("y"), c=branch("z", .3)).invoke({"text": "t"}))
print(f"0.1 + 0.1 + 0.3 seconds of work took {t:.2f} s")
''', "The fast branches are entirely hidden behind the slow one.")
p.code("Two ways to write the same thing", "Two ways to write the same thing (executed)", '''
upper, size = RunnableLambda(str.upper), RunnableLambda(len)
a = RunnableParallel(a=upper, b=size) | RunnablePassthrough()
b = {"a": upper, "b": size} | RunnablePassthrough()
print(a.invoke("hey"), b.invoke("hey"), type(b.steps[0]).__name__)
''', "The second form is overwhelmingly more common in real code.")
p.sol("solution.py", '''
# a fan-out that survives a failing branch, with a time limit for the slow one
import asyncio
def optional(r, default, seconds=.15):                       # a branch that always returns
    async def run(x):
        try: return await asyncio.wait_for(r.ainvoke(x), seconds)
        except (TimeoutError, ConnectionError) as e: return {"missing": type(e).__name__, "value": default}
    return RunnableLambda(run)
def broken(_): raise ConnectionError("toxicity service is down")
async def slow(_): await asyncio.sleep(1); return "sports"

strict = RunnableParallel(summary=branch("a summary", .05), toxicity=RunnableLambda(broken))
try: strict.invoke({"text": "t"})
except ConnectionError as e: print("strict:", e, "- and the finished summary is gone")

soft = RunnableParallel(summary=branch("a summary", .05), toxicity=optional(RunnableLambda(broken), "unknown"), topic=optional(RunnableLambda(slow), "unknown"))
async def main():
    start = time.perf_counter(); out = await soft.ainvoke({"text": "t"})
    for k, v in out.items(): print(f"{k:9} {v}")
    print("as slow as the limit, not as the slowest branch:", time.perf_counter() - start < .5)
asyncio.run(main())
''', ["One failing branch ends a plain fan-out, and the results of the others are lost.", "The wrapper returns a value that says what is missing. The caller can decide.", "With a time limit the slow branch costs 0.15 seconds and not a whole second.", "Only wrap optional branches. If the summary fails, the request should fail."],
      body=["Make a fan-out with one required and two optional branches. One optional branch fails and one is much too slow. The request must still return the summary in time, and say what is missing."],
      requirements=["The plain version fails, show it", "Optional branches return a marker", "A time limit per branch", "The required branch is not wrapped"], hint="`asyncio.wait_for` stops waiting. Catch `TimeoutError` inside the branch.")
p.save()
