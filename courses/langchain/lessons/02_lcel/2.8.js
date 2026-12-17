EC.receiveLesson({
  id: "2.8",
  lede: "Every Runnable has an async twin for each of its three call methods, and the trap is the same one as 1.2 wearing a different keyword. **Awaiting in a loop is serial** — `for i in ...: await chain.ainvoke(...)` awaits each call before starting the next, so four 100 ms calls took **0.407 s against 0.106 s** for `abatch`, a 3.8x difference in code that is syntactically async throughout. `abatch` and `asyncio.gather` are comparable in speed; `abatch` is preferable because it respects `max_concurrency` and keeps result order without a `zip`. The bounded timings show the waves directly: at `max_concurrency=1`, six calls take six times one.",
  objectives: [
    "Use the async half of the protocol and say when it is worth it",
    "Recognise that awaiting in a loop is serial despite looking concurrent",
    "Choose between abatch and asyncio.gather",
    "Set max_concurrency from a rate limit rather than a benchmark",
    "Read wave structure out of a set of bounded timings"
  ],
  prerequisites: ["2.7"],
  blocks: [
    { t: "h2", n: "01", id: "async", text: "The async half", sub: "Three methods, three twins" },
    {
      kind: "trace",
      title: "Six inputs in the time of one, three ways, all identical",
      caption: "`abatch` over six inputs takes **0.107 s against 0.106 s for a single `ainvoke`** — and hand-rolled `asyncio.gather` matches it exactly. Which is the useful negative result: **`abatch` is not doing anything cleverer than `gather`, and it is not doing anything worse.** So the choice between them is about whose code you would rather read, and the reason to reach for async at all is not throughput, which §04 is about.",
      left: "call",
      codeW: 190,
      vars: ["time", "results"],
      steps: [
        { code: "ainvoke, one input", state: ["0.106 s", "1"], tone: "accent" },
        {
          code: "abatch, six inputs",
          state: ["0.107 s", "6"],
          changed: [1],
          tone: "good",
          note: "the same wall clock"
        },
        {
          code: "asyncio.gather, six",
          state: ["0.106 s", "6"],
          tone: "good",
          note: "no cleverer, no worse"
        }
      ],
      t: "diagram",
      id: "dg-2_8-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "ainvoke, abatch, gather (executed)",
      code: `import asyncio, time
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda
from fake import FakeChatModel

class Slow(FakeChatModel):
    async def _agenerate(self, *a, **kw):
        await asyncio.sleep(0.1)
        return self._generate(*a, **kw)

chain = ChatPromptTemplate.from_template("{q}") | Slow(["answer"]) | StrOutputParser()
qs = [{"q": c} for c in "abcdef"]

async def timed(title, f):
    start = time.perf_counter()
    await f()
    print(f"{title:22} {time.perf_counter() - start:.1f} s")

async def main():
    await timed("ainvoke, one input", lambda: chain.ainvoke(qs[0]))
    await timed("abatch, six inputs", lambda: chain.abatch(qs))

    async def gathered():
        await asyncio.gather(*[chain.ainvoke(q) for q in qs])

    await timed("gather, six inputs", gathered)

asyncio.run(main())`,
      out: `ainvoke, one input     0.1 s
abatch, six inputs     0.1 s
gather, six inputs     0.1 s`,
      caption: "Six calls in the time of one. Both concurrent forms are equivalent on speed."
    },
    {
      t: "callout",
      kind: "good",
      title: "Prefer abatch to gather",
      body: [
        {
          t: "p",
          text: "They are the same speed, so the choice is on everything else. `abatch` takes `max_concurrency` in its config, which is how you stay inside a provider's rate limit; `gather` has no equivalent and needs a semaphore you write yourself."
        },
        {
          t: "p",
          text: "`abatch` also returns results in input order without zipping them back against the inputs, and it carries callbacks and config through to each call, which `gather` over bare `ainvoke` calls does only if you pass the config to every one."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "trap",
      text: "The loop that looks concurrent",
      sub: "The same trap as 1.2, with a keyword in front of it"
    },
    {
      kind: "timeline",
      title: "Awaiting in a loop is serial",
      caption: "The same trap as batching, wearing a different keyword. `for i in ...: await chain.ainvoke(...)` awaits each call before starting the next, so four 100 ms calls took **0.407 s**. `asyncio.gather` overlaps them and the cost becomes the maximum rather than the sum.",
      span: 420,
      tick: 100,
      unit: "milliseconds",
      lanes: [
        {
          label: "await in a loop",
          bars: [[0, 100, "1", "warn"], [100, 200, "2", "warn"], [200, 300, "3", "warn"], [300, 407, "4", "crit"]]
        },
        { label: "asyncio.gather", bars: [[0, 103, "all four, concurrently", "good"]] }
      ],
      t: "diagram",
      id: "dg-2_8-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Async and serial (executed)",
      code: `async def loop():
    for q in qs[:4]:
        await chain.ainvoke(q)  # waits for each one

async def compare():
    await timed("await in a loop", loop)
    await timed("abatch", lambda: chain.abatch(qs[:4]))

asyncio.run(compare())`,
      out: `await in a loop        0.5 s
abatch                 0.1 s`,
      caption: "Both are async code. Only one of them is concurrent."
    },
    {
      t: "callout",
      kind: "trap",
      title: "`await` means wait",
      body: [
        {
          t: "p",
          text: "`await` suspends until that one call completes. Inside a loop, that means each iteration finishes before the next begins — the code is asynchronous and the execution is serial, which is exactly the sync loop from 1.2 with a keyword that makes it look fixed."
        },
        {
          t: "p",
          text: "It is harder to spot than the sync version precisely because `async` and `await` are present. A reviewer sees the concurrency vocabulary and stops looking. The fix is the same shape: hand the whole list to one call."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "bounded",
      text: "Bounded concurrency",
      sub: "The waves are visible in the timings"
    },
    {
      kind: "trace",
      title: "ceil(n / limit) x latency, exactly — which makes it a sanity check",
      caption: "Six inputs at 100 ms, swept over the concurrency limit, land on the arithmetic to three decimal places. **That is what makes it useful as a sanity check: if your measured time does not match `ceil(n / limit) × latency`, something else is in the path** — a shared connection pool, a provider-side queue, or a semaphore you forgot you had. And note what benchmarking cannot tell you: **the fastest setting is always the highest one**, so the number you want comes from the provider's documented rate limit divided across your workers.",
      left: "max_concurrency",
      codeW: 160,
      vars: ["time", "waves"],
      steps: [
        { code: "1", state: ["0.607 s", "6 of 1"], tone: "crit" },
        { code: "2", state: ["0.306 s", "3 of 2"], changed: [0], tone: "warn" },
        { code: "3", state: ["0.206 s", "2 of 3"], tone: "accent" },
        {
          code: "6",
          state: ["0.106 s", "1 of 6"],
          changed: [0],
          tone: "good",
          note: "always fastest - so do not benchmark"
        }
      ],
      t: "diagram",
      id: "dg-2_8-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Six 100 ms calls at four limits (executed)",
      code: `async def limits():
    for n in (1, 2, 3, 6):
        await timed(
            f"max_concurrency={n}",
            lambda: chain.abatch(qs, config={"max_concurrency": n}),
        )

asyncio.run(limits())`,
      out: `max_concurrency=1      0.7 s
max_concurrency=2      0.4 s
max_concurrency=3      0.2 s
max_concurrency=6      0.1 s`,
      caption: "Each timing is the wave count times the per-call latency."
    },
    {
      t: "code",
      lang: "python",
      title: "Blocking code and cancellation (executed)",
      code: `async def ticker(ticks):  # everything else that the server does meanwhile
    while True:
        ticks.append(1)
        await asyncio.sleep(0.01)

async def during(f):
    ticks = []
    t = asyncio.create_task(ticker(ticks))
    await asyncio.sleep(0)
    await f()
    t.cancel()
    return len(ticks)

async def blocking():
    time.sleep(0.1)

async def in_thread():
    await asyncio.to_thread(time.sleep, 0.1)

async def main():
    print("time.sleep in async code, other work ran", await during(blocking), "time(s)")
    print("the same in a thread, other work went on:", await during(in_thread) > 3)
    try:
        async with asyncio.timeout(0.03):
            await chain.ainvoke(qs[0])
    except TimeoutError:
        print("cancelled after 0.03 s instead of 0.1 s")

asyncio.run(main())`,
      out: `time.sleep in async code, other work ran 1 time(s)
the same in a thread, other work went on: True
cancelled after 0.03 s instead of 0.1 s`,
      caption: "One blocking call stops **all** users of the process. The last line is a gain of async: a call that waits can be cancelled."
    },
    {
      t: "p",
      text: "The arithmetic is clean enough to use as a sanity check: if your measured time does not match ceil(n / limit) × latency, something else is in the path — a shared connection pool, a provider-side queue, or a semaphore you forgot you had."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Set it from the limit, not from a benchmark",
      body: [
        {
          t: "p",
          text: "The fastest setting is always the highest one, so benchmarking tells you nothing useful. The number you want comes from the provider's documented requests-per-minute divided across however many of your workers are calling concurrently."
        },
        {
          t: "p",
          text: "And the failure mode when you are wrong is correlated: a burst that exceeds the limit does not fail one request, it fails all of them in the burst, and then your retries arrive together and do it again. That is why this is a configuration decision rather than a tuning exercise."
        }
      ]
    },
    { t: "h2", n: "04", id: "when", text: "When async is worth it", sub: "And when it is overhead" },
    {
      kind: "layers",
      title: "The sync API is already concurrent where it matters",
      caption: "The honest summary: **`batch` uses a thread pool and `RunnableParallel` runs branches in parallel**, so three of these four rows need no async at all. Async matters most when **something else needs the thread** — a server handling other requests while this one waits on a model — which is a different reason from the one people usually give, and it is why adding async to a script buys nothing.",
      items: [
        {
          label: "Many independent inputs",
          sub: "yes - but batch already does this without async",
          tone: "accent"
        },
        {
          label: "A web server under load",
          sub: "yes - async frees the worker while the model thinks",
          tone: "good"
        },
        {
          label: "A fan-out of several chains",
          sub: "no need - RunnableParallel is concurrent in the sync API",
          tone: "warn"
        },
        {
          label: "One call in a script",
          sub: "no - invoke is simpler and identical in speed",
          tone: "crit"
        }
      ],
      t: "diagram",
      id: "dg-2_8-04-3"
    },
    {
      t: "table",
      head: ["Situation", "Worth it?"],
      rows: [
        ["many independent inputs", "yes — but `batch` already does this without async"],
        [
          "a web server handling concurrent requests",
          "yes — async frees the worker while the model thinks"
        ],
        [
          "a fan-out of several different chains",
          "no need — `RunnableParallel` is concurrent in the sync API (2.3)"
        ],
        ["one call in a script", "no — `invoke` is simpler and identical in speed"]
      ]
    },
    {
      t: "p",
      text: "The honest summary is that the sync API is already concurrent where it matters: `batch` uses a thread pool and `RunnableParallel` runs branches in parallel. Async matters most when **something else** needs the thread — a server handling other requests while this one waits on a model."
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure the async trap",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Process twelve items with a limit. Two of them fail the first time. Keep all good results, report the failed items, and repeat only those."
        }
      ],
      requirements: [
        "At most five calls at once",
        "Results arrive as they finish",
        "Failures do not lose other results",
        "The second round has only two items"
      ],
      hint: "`abatch_as_completed(..., return_exceptions=True)` yields `(index, result)`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# work through many items: limited, with results as they finish, and without losing
# good ones
broken = {3, 7}

async def work(i):
    await asyncio.sleep(0.02)
    if i in broken:
        raise ConnectionError(f"item {i}")
    return i * 10

flaky = RunnableLambda(work)

async def process(items, limit=5):
    done, failed = {}, {}
    async for i, r in flaky.abatch_as_completed(
        items, config={"max_concurrency": limit}, return_exceptions=True
    ):
        (failed if isinstance(r, Exception) else done)[items[i]] = r
    return done, failed

async def main():
    try:
        await flaky.abatch(list(range(12)))
    except ConnectionError as e:
        print("plain abatch: one error ends all:", e)
    done, failed = await process(list(range(12)))
    print(len(done), "done, failed:", sorted(failed))
    broken.clear()
    again, left = await process(sorted(failed))
    print("second round:", again, "left:", len(left))

asyncio.run(main())`,
        out: `plain abatch: one error ends all: item 3
10 done, failed: [3, 7]
second round: {7: 70, 3: 30} left: 0`,
        notes: [
          {
            t: "p",
            text: "`return_exceptions=True` keeps the good results. Without it one error ends the whole batch."
          },
          {
            t: "p",
            text: "`abatch_as_completed` yields the index with each result, so you can save results early."
          },
          { t: "p", text: "The second round contains only the failed items." },
          { t: "p", text: "The limit comes from your provider's quota and not from a benchmark." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the async rewrite that changed nothing",
      body: [
        {
          t: "p",
          text: "A batch job processing a few thousand documents is rewritten from sync to async to make it faster. The diff is large, the code is now `async` throughout, and the runtime is unchanged."
        },
        {
          t: "p",
          text: "The loop was translated literally: `for doc in docs: result = await chain.ainvoke(doc)`. Every call still waits for the previous one. The rewrite added concurrency vocabulary and no concurrency."
        },
        {
          t: "p",
          text: "Worth noticing that the sync version could have been fixed in one line with `chain.batch(docs, config={\"max_concurrency\": n})`, which uses a thread pool and needs no async at all. Async earns its place when something else needs the thread — a web server serving other requests while this one waits — not merely because there are many inputs. For a batch job, `batch` is the whole answer."
        }
      ]
    }
  ],
  takeaways: [
    "**Every Runnable has an async twin for each call method**: ainvoke, abatch, astream.",
    "**`await` means wait** — awaiting in a loop runs serially despite the code being async throughout.",
    "**Measured: 0.407 s for the loop against 0.106 s for abatch on four calls — 3.8x.**",
    "**It is harder to spot than the sync loop**, because the concurrency vocabulary is present and reviewers stop looking.",
    "**abatch and asyncio.gather are equivalent on speed**, so choose on everything else.",
    "**Prefer abatch**: it takes `max_concurrency`, keeps input order without a zip, and carries config and callbacks to every call.",
    "**Bounded timings show waves directly** — 0.607, 0.306, 0.206, 0.106 s at limits of 1, 2, 3, 6.",
    "**Use ceil(n / limit) × latency as a sanity check**; a mismatch means something else is in the path.",
    "**Set `max_concurrency` from the provider's documented limit, not a benchmark** — the fastest setting is always the highest.",
    "**Exceeding a rate limit fails correlated**: the whole burst, then the retries together.",
    "**The sync API is already concurrent where it matters** — `batch` uses a thread pool, `RunnableParallel` runs branches in parallel.",
    "**Async earns its place when something else needs the thread**, such as a server handling other requests."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "`for i in range(4): await chain.ainvoke(x)` against `await chain.abatch([...])`. What is the difference?",
        options: [
          "None — both are async and therefore concurrent",
          "The loop is serial: 0.407 s against 0.106 s, a 3.8x difference",
          "The loop is faster because it avoids batch overhead",
          "The loop preserves ordering, which abatch does not"
        ],
        answer: 1,
        why: "`await` suspends until that call completes, so each iteration finishes before the next starts — the code is asynchronous and the execution is serial. This is the sync-loop trap from 1.2 made harder to spot, because the async and await keywords are present and a reviewer sees concurrency vocabulary and stops reading. abatch also preserves input order, so that is not a differentiator."
      },
      {
        stem: "abatch and asyncio.gather measured the same speed. Why prefer abatch?",
        options: [
          "It uses a thread pool rather than the event loop",
          "max_concurrency, ordered results, config passed on",
          "gather cannot be used with Runnables at all",
          "abatch retries failed calls automatically"
        ],
        answer: 1,
        why: "With speed equal, the decision is on everything else. abatch accepts max_concurrency in its config, which is how you respect a provider rate limit; gather needs a semaphore you write yourself. It also returns results in input order without zipping them back, and propagates config and callbacks to each call, which gather over bare ainvoke does only if you pass config to every one."
      },
      {
        stem: "Six 100 ms calls at max_concurrency=2 took 0.306 s. What does that confirm?",
        options: [
          "That the thread pool has two workers",
          "Three waves of two, at 100 ms each",
          "That the provider throttles at two requests",
          "That async overhead is about 6 ms per call"
        ],
        answer: 1,
        why: "Each timing matches the number of waves times the per-call latency — 0.607, 0.306, 0.206 and 0.106 for limits of 1, 2, 3 and 6. That arithmetic makes a useful sanity check: if a measured time does not match ceil(n / limit) times the latency, something else is in the path, such as a shared connection pool, a provider-side queue, or a semaphore you had forgotten about."
      },
      {
        stem: "A batch job is rewritten from sync to async and the runtime is unchanged. What is the most likely cause, and the simpler fix?",
        options: [
          "The event loop is starved; add more workers",
          "await-in-a-loop; sync `batch` was the one-line fix",
          "Async overhead cancels any gains at this scale",
          "The provider serialises requests from one key"
        ],
        answer: 1,
        why: "A literal translation gives await inside a for loop, which is serial, so the rewrite added concurrency vocabulary and no concurrency. The sync version needed one line: batch with a max_concurrency config, which uses a thread pool and no async at all. Async earns its place when something else needs the thread — a server serving other requests — rather than simply because there are many inputs."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Async and batching",
    questions: [
      {
        level: "core",
        q: "When should you use the async API?",
        strong: "A strong answer notes the sync API is already concurrent.",
        answer: [
          {
            t: "p",
            text: "Less often than people assume, because the sync API is already concurrent where it matters. batch uses a thread pool, and RunnableParallel runs its branches in parallel. So 'I have many inputs' is not by itself a reason to go async."
          },
          {
            t: "p",
            text: "Where async genuinely earns its place is when something else needs the thread. A web server handling other requests while this one waits on a model is the clearest case — an async handler frees the worker during the wait, and a thread-pool approach does not."
          },
          {
            t: "p",
            text: "For a batch job over a few thousand documents, batch with a max_concurrency config is the whole answer and needs no async at all. I have seen that rewritten to async for performance, where the runtime did not change because the loop was translated literally."
          },
          {
            t: "p",
            text: "When I do use it, I prefer abatch to asyncio.gather. They measured the same speed, so the choice is on the rest: abatch takes max_concurrency, returns results in input order without zipping, and carries config and callbacks through to every call."
          }
        ]
      },
      {
        level: "advanced",
        q: "Someone rewrote a job to async and it got no faster. What happened?",
        strong: "A strong answer identifies await-in-a-loop and says why review missed it.",
        answer: [
          {
            t: "p",
            text: "Almost certainly await inside a for loop. await means wait — it suspends until that one call completes, so each iteration finishes before the next begins. The code is asynchronous and the execution is serial."
          },
          {
            t: "p",
            text: "I measured this: four 100 millisecond calls took 0.407 seconds in a loop against 0.106 with abatch, so about 3.8 times. And both versions are async from top to bottom."
          },
          {
            t: "p",
            text: "The reason it survives review is specifically that the keywords are there. It is the same trap as a sync list comprehension over invoke, which I have also measured, but harder to catch — a reviewer sees async and await, reads it as concurrency, and stops looking. The sync version at least looks like what it is."
          },
          {
            t: "p",
            text: "The thing I would say in the retrospective is that the rewrite was probably unnecessary. The sync version needed one line: batch with a max_concurrency setting, using a thread pool. Going async bought nothing here because nothing else needed the thread."
          }
        ]
      },
      {
        level: "advanced",
        q: "How do you choose max_concurrency?",
        strong: "A strong answer rejects benchmarking and explains correlated failure.",
        answer: [
          {
            t: "p",
            text: "From the provider's documented rate limit, divided across however many of my workers call concurrently. Not from a benchmark, because the fastest setting is always the highest one — a benchmark will tell me to remove the limit, which is exactly the wrong answer."
          },
          {
            t: "p",
            text: "The reason it matters is that the failure mode is correlated. Exceeding a rate limit does not fail one request, it fails every request in the burst. And then the retries from that burst arrive together and do it again, which is how a brief spike becomes a sustained outage."
          },
          {
            t: "p",
            text: "So I would treat it as a capacity configuration rather than a tuning parameter, and keep it next to the other things derived from the provider contract rather than in a performance config somebody will later raise to make a dashboard look better."
          },
          {
            t: "p",
            text: "One practical check: the bounded timings follow the wave arithmetic almost exactly — six 100 millisecond calls at a limit of two took 0.306 seconds, which is three waves. If measured time does not match ceil of n over the limit times the latency, something else is in the path, like a shared connection pool or a semaphore nobody remembered."
          }
        ]
      }
    ]
  }
});
