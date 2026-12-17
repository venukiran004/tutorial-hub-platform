from mk import *
p = Patch("2.8")
p.code("ainvoke, abatch, gather", "ainvoke, abatch, gather (executed)", '''
import asyncio, time
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda
from fake import FakeChatModel
class Slow(FakeChatModel):
    async def _agenerate(self, *a, **kw): await asyncio.sleep(.1); return self._generate(*a, **kw)
chain = ChatPromptTemplate.from_template("{q}") | Slow(["answer"]) | StrOutputParser()
qs = [{"q": c} for c in "abcdef"]
async def timed(title, f):
    start = time.perf_counter(); await f(); print(f"{title:22} {time.perf_counter() - start:.1f} s")

async def main():
    await timed("ainvoke, one input", lambda: chain.ainvoke(qs[0]))
    await timed("abatch, six inputs", lambda: chain.abatch(qs))
    async def gathered(): await asyncio.gather(*[chain.ainvoke(q) for q in qs])
    await timed("gather, six inputs", gathered)
asyncio.run(main())
''', "Six calls in the time of one. Both concurrent forms are equivalent on speed.")
p.code("Async and serial", "Async and serial (executed)", '''
async def loop():
    for q in qs[:4]: await chain.ainvoke(q)                   # waits for each one
async def compare():
    await timed("await in a loop", loop)
    await timed("abatch", lambda: chain.abatch(qs[:4]))
asyncio.run(compare())
''', "Both are async code. Only one of them is concurrent.")
p.code("Six 100 ms calls at four", "Six 100 ms calls at four limits (executed)", '''
async def limits():
    for n in (1, 2, 3, 6): await timed(f"max_concurrency={n}", lambda: chain.abatch(qs, config={"max_concurrency": n}))
asyncio.run(limits())
''', "Each timing is the wave count times the per-call latency.")
p.prog("Six 100 ms calls at four", "Blocking code and cancellation (executed)", '''
async def ticker(ticks):                                      # everything else that the server does meanwhile
    while True: ticks.append(1); await asyncio.sleep(.01)
async def during(f):
    ticks = []; t = asyncio.create_task(ticker(ticks)); await asyncio.sleep(0); await f(); t.cancel(); return len(ticks)
async def blocking(): time.sleep(.1)
async def in_thread(): await asyncio.to_thread(time.sleep, .1)
async def main():
    print("time.sleep in async code, other work ran", await during(blocking), "time(s)")
    print("the same in a thread, other work went on:", await during(in_thread) > 3)
    try:
        async with asyncio.timeout(.03): await chain.ainvoke(qs[0])
    except TimeoutError: print("cancelled after 0.03 s instead of 0.1 s")
asyncio.run(main())
''', "One blocking call stops **all** users of the process. The last line is a gain of async: a call that waits can be cancelled.")
p.sol("solution.py", '''
# work through many items: limited, with results as they finish, and without losing good ones
broken = {3, 7}
async def work(i):
    await asyncio.sleep(.02)
    if i in broken: raise ConnectionError(f"item {i}")
    return i * 10
flaky = RunnableLambda(work)

async def process(items, limit=5):
    done, failed = {}, {}
    async for i, r in flaky.abatch_as_completed(items, config={"max_concurrency": limit}, return_exceptions=True):
        (failed if isinstance(r, Exception) else done)[items[i]] = r
    return done, failed

async def main():
    try: await flaky.abatch(list(range(12)))
    except ConnectionError as e: print("plain abatch: one error ends all:", e)
    done, failed = await process(list(range(12)))
    print(len(done), "done, failed:", sorted(failed))
    broken.clear()
    again, left = await process(sorted(failed)); print("second round:", again, "left:", len(left))
asyncio.run(main())
''', ["`return_exceptions=True` keeps the good results. Without it one error ends the whole batch.", "`abatch_as_completed` yields the index with each result, so you can save results early.", "The second round contains only the failed items.", "The limit comes from your provider's quota and not from a benchmark."],
      body=["Process twelve items with a limit. Two of them fail the first time. Keep all good results, report the failed items, and repeat only those."],
      requirements=["At most five calls at once", "Results arrive as they finish", "Failures do not lose other results", "The second round has only two items"], hint="`abatch_as_completed(..., return_exceptions=True)` yields `(index, result)`.")
p.save()
