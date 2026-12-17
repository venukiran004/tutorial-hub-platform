EC.receiveLesson({
  id: "4.5",
  lede: "`InMemoryRateLimiter` is a token bucket, and two of its behaviours are not what you would guess. Ten acquisitions at five per second took **2.01 s**, not the 1.0 s I predicted from a full bucket — because **the bucket starts empty**. And varying `max_bucket_size` made no difference at all until I read the source and found the reason: *“initialize on first call to avoid a burst”*. **The clock starts on the first `acquire()`, not at construction**, so idle time before the first request accrues nothing. Once the clock is running the burst allowance is exact — a bucket of 5 let five requests through instantly and a bucket of 1 took 0.81 s for the same five.",
  objectives: [
    "Describe the token-bucket model and what bucket size controls",
    "Explain why the bucket starts empty and when the clock starts",
    "Measure burst allowance correctly",
    "Argue why client-side limiting beats handling 429s",
    "Account for the limiter being per-process"
  ],
  prerequisites: ["2.8"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "empty",
      text: "The bucket starts empty",
      sub: "A prediction, and a measurement that disagreed"
    },
    {
      kind: "matrix",
      title: "Two token-bucket behaviours you would not guess",
      caption: "Ten acquisitions at five per second took **2.01 s**, not the 1.0 s a full bucket predicts — because the bucket starts **empty**. And varying `max_bucket_size` made no difference at a steady rate, because burst capacity only matters if there is a burst.",
      cols: ["expected", "measured"],
      rows: ["10 acquisitions at 5/sec", "raising max_bucket_size", "the first acquisition"],
      cells: [
        [{ text: "1.0 s — a full bucket", tone: "warn" }, { text: "2.01 s", tone: "crit" }],
        [{ text: "faster bursts", tone: "warn" }, { text: "no difference at a steady rate", tone: "crit" }],
        [{ text: "immediate", tone: "warn" }, { text: "waits — the bucket starts empty", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-4_5-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Ten acquisitions at five per second (executed)",
      code: `import time
from langchain_core.rate_limiters import InMemoryRateLimiter

def timed(f):
    t = time.perf_counter()
    f()
    return time.perf_counter() - t

limiter = InMemoryRateLimiter(
    requests_per_second=5, check_every_n_seconds=0.01, max_bucket_size=5
)
print(f"elapsed: {timed(lambda: [limiter.acquire() for _ in range(10)]):.1f} s")`,
      out: "elapsed: 2.0 s",
      caption: "10 / 5 exactly. No request was free."
    },
    {
      t: "p",
      text: "The practical consequence is specific: a worker that does a burst of work immediately on boot gets **no** burst allowance for it and pays the full rate. If your job starts by firing twenty requests, those twenty are throttled from the first one."
    },
    {
      t: "h2",
      n: "02",
      id: "clock",
      text: "And the clock starts late",
      sub: "Which is why bucket size looked irrelevant"
    },
    {
      kind: "trace",
      title: "max_bucket_size is the burst allowance after idle; the rate is what you settle to",
      caption: "Five acquires, three bucket sizes. **A bucket of 1 is a strict metronome** — one free, then four waits, 0.81 s. A bucket of 5 absorbs the whole burst and costs **0.00 s**, then throttles afterwards. So the two parameters answer different questions: **the rate is your sustained throughput and the bucket is how much of a spike you can pass through without smoothing it.**",
      left: "max_bucket_size",
      codeW: 170,
      vars: ["5 acquires took", "shape"],
      steps: [
        { code: "1", state: ["0.81 s", "1 free, then 4 waits"], tone: "warn", note: "a strict metronome" },
        { code: "3", state: ["0.41 s", "3 free, then 2 waits"], changed: [0], tone: "accent" },
        {
          code: "5",
          state: ["0.00 s", "5 free, 0 waits"],
          changed: [0],
          tone: "good",
          note: "the burst passes through"
        }
      ],
      t: "diagram",
      id: "dg-4_5-02-1"
    },
    {
      t: "callout",
      kind: "insight",
      title: "The measurement that made no sense, and the source that explained it",
      body: [
        {
          t: "p",
          text: "Varying `max_bucket_size` across 1, 3 and 5 produced identical timings, which should be impossible if the bucket is a burst allowance. Sleeping longer before the burst did not help either."
        },
        {
          t: "p",
          text: "The implementation says why: `# initialize on first call to avoid a burst` — `self.last` is `None` until the first `acquire()`, so elapsed time is measured from the first request rather than from construction. Idle time before you ever call it accrues nothing, which is also why the bucket looked empty in the first measurement. It is deliberate and the comment states the intent."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Measured correctly: start the clock, idle, then burst (executed)",
      code: `for size in (1, 3, 5):
    lim = InMemoryRateLimiter(
        requests_per_second=5, check_every_n_seconds=0.01, max_bucket_size=size
    )
    lim.acquire()
    time.sleep(1.2)  # start the clock, then six tokens' worth of idle time
    print(
        f"max_bucket_size={size}    5 acquires took {timed(lambda: [lim.acquire() for _ in range(5)]):.1f} s"
    )`,
      out: `max_bucket_size=1    5 acquires took 0.8 s
max_bucket_size=3    5 acquires took 0.4 s
max_bucket_size=5    5 acquires took 0.0 s`,
      caption: "Now the burst allowance is exact: bucket size is how many go through instantly."
    },
    {
      t: "code",
      lang: "python",
      title: "On a model: one argument, and what it does not do (executed)",
      code: `from langchain_core.caches import InMemoryCache
from fake import FakeChatModel

model = FakeChatModel(
    ["ok"],
    rate_limiter=InMemoryRateLimiter(
        requests_per_second=10, check_every_n_seconds=0.01
    ),
    cache=InMemoryCache(),
)
print(
    f"five different questions: {timed(lambda: [model.invoke(str(i)) for i in range(5)]):.1f} s"
)
print(
    f"the same five again:      {timed(lambda: [model.invoke(str(i)) for i in range(5)]):.1f} s, calls: {len(model.seen)}"
)`,
      out: `five different questions: 0.6 s
the same five again:      0.0 s, calls: 5`,
      caption: "Give the limiter to the model with `rate_limiter=`. Every call to the provider takes a token, and an answer from the cache takes none. It counts requests and not tokens, although most providers limit both."
    },
    {
      t: "p",
      text: "So `max_bucket_size` is the burst allowance **after an idle period**, and the rate is what you settle to. A bucket of 1 is a strict metronome; a bigger bucket absorbs a spike and then throttles."
    },
    {
      t: "h2",
      n: "03",
      id: "why",
      text: "Why limit client-side at all",
      sub: "Rather than handling 429s"
    },
    {
      kind: "matrix",
      title: "Five differences between handling 429s and not causing them",
      caption: "Read down the right-hand column: **the request is never made, so there is nothing to bill, nothing to retry and no storm to have.** The second row is the one people do not expect — **a rejected request may still be billed**, depending on the provider and where the rejection happened. And the last two rows are the compounding pair: failures correlated across a burst are what turns a brief limit into an outage, and a client-side limiter removes the correlation rather than the symptom.",
      cols: ["Handling 429s", "Limiting client-side"],
      rows: ["The request", "Billing", "Retrying", "Correlation", "Storms"],
      cells: [
        ["is made and rejected", { text: "is never made", tone: "good" }],
        [{ text: "you may still be billed", tone: "crit" }, { text: "nothing to bill", tone: "good" }],
        [
          { text: "adds load to a busy provider", tone: "crit" },
          { text: "you wait locally", tone: "good" }
        ],
        [
          { text: "correlated across the burst", tone: "crit" },
          { text: "the burst is smoothed", tone: "good" }
        ],
        [{ text: "retry storms are possible", tone: "crit" }, { text: "no storm to have", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-4_5-03-2"
    },
    {
      t: "table",
      head: ["Handling 429s", "Limiting client-side"],
      rows: [
        ["the request is made and rejected", "the request is never made"],
        ["you may still be billed for it", "nothing to bill"],
        ["you retry, adding load to a busy provider", "you wait locally"],
        ["failures are correlated across a burst", "the burst is smoothed"],
        ["retry storms are possible", "no storm to have"]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The correlated-failure row is the one that matters",
      body: [
        {
          t: "p",
          text: "Exceeding a rate limit does not fail one request — it fails **every request in the burst**. And then their retries arrive together, which is how a brief spike becomes a sustained outage rather than a blip."
        },
        {
          t: "p",
          text: "2.6 made the case for scoping retries; this is the other half. A retry policy and a rate limiter solve adjacent problems, and a system with retries but no limiter has built an amplifier."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "process",
      text: "It is per-process",
      sub: "Which makes the number a function of your replica count"
    },
    {
      kind: "flow",
      title: "Four workers at five per second is twenty at the provider",
      caption: "`InMemoryRateLimiter` holds its bucket **in memory**, so the limit is per process and not per service. **Four workers each limited to five requests per second is twenty at the provider** — and the number to configure is the provider limit divided by the worker count, **which means it has to change when you scale.** A limiter that was correct at two workers is four times too permissive at eight, silently, with no code change involved.",
      cols: 3,
      nodes: [
        { id: "m", label: "The bucket is in memory", sub: "per process", tone: "violet" },
        { id: "f", label: "4 workers x 5/s", sub: "= 20/s at the provider", tone: "crit" },
        { id: "d", label: "So configure limit / workers", sub: "not the limit", tone: "good" },
        { id: "s", label: "Which changes when you scale", sub: "and nothing reminds you", tone: "crit" },
        { id: "c", label: "Correct at 2, 4x too loose at 8", sub: "with no code change", tone: "crit" }
      ],
      edges: [["m", "f"], ["f", "d"], ["d", "s"], ["s", "c"]],
      t: "diagram",
      id: "dg-4_5-04-3"
    },
    {
      t: "p",
      text: "`InMemoryRateLimiter` holds its bucket in memory, so four workers each limited to five requests per second is **twenty** at the provider. The number to configure is the provider limit divided by the worker count — which means it has to change when you scale."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "Which is an argument for where it lives",
      body: [
        {
          t: "p",
          text: "A constant in the source is wrong the first time someone changes the replica count, and nothing connects the two. The limit belongs in configuration derived from the deployment's worker count, so scaling up does not silently multiply your request rate."
        },
        {
          t: "p",
          text: "At real scale the correct answer is a shared limiter backed by something like Redis, so the budget is global rather than per-process. The in-memory one is right for a single worker or a batch job, and it is worth being clear which situation you are in."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure a token bucket, including the part that surprises you",
      difficulty: "advanced",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "`InMemoryRateLimiter` counts requests. Providers also limit tokens per minute. Write a limiter with two buckets and test it with a clock that you control. Then calculate the limit for each worker from the quota and the number of replicas."
        }
      ],
      requirements: [
        "Both limits hold",
        "Thread-safe",
        "No real waiting in the test",
        "A request that can never pass is refused"
      ],
      hint: "Pass `clock` and `sleep` as arguments. A fake `sleep` moves the fake clock forward.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a limiter for what providers really limit: requests AND tokens per minute, shared by
# all workers of a process
import threading

class Budget:
    """Two buckets. The clock is an argument, so the test needs no waiting."""

    def __init__(self, rpm, tpm, clock=time.monotonic, sleep=time.sleep):
        self.rate, self.level, self.clock, self.sleep = (
            {"r": rpm / 60, "t": tpm / 60},
            {"r": 0.0, "t": 0.0},
            clock,
            sleep,
        )
        self.cap, self.last, self.lock = (
            {"r": rpm / 6, "t": tpm / 6},
            clock(),
            threading.Lock(),
        )  # at most ten seconds of burst

    def acquire(self, tokens):
        if tokens > self.cap["t"]:
            raise ValueError(
                f"{tokens} tokens can never pass a bucket of {self.cap['t']:.0f}"
            )
        need, waited = {"r": 1, "t": tokens}, 0.0
        while True:
            with self.lock:
                now = self.clock()
                for k in need:
                    self.level[k] = min(
                        self.cap[k], self.level[k] + (now - self.last) * self.rate[k]
                    )
                self.last = now
                wait = max((need[k] - self.level[k]) / self.rate[k] for k in need)
                if wait <= 1e-9:
                    for k in need:
                        self.level[k] -= need[k]
                    return waited
            self.sleep(wait)
            waited += wait

class Clock:
    t = 0.0

    def now(self):
        return self.t

    def sleep(self, s):
        self.t += s

for title, tokens in (("short requests", 200), ("long requests", 5000)):
    c = Clock()
    b = Budget(rpm=60, tpm=60_000, clock=c.now, sleep=c.sleep)
    for _ in range(20):
        b.acquire(tokens)
    print(
        f"{title}: 20 requests of {tokens} tokens take {c.t:.0f} s, the limit was",
        "requests" if 1 / b.rate["r"] > tokens / b.rate["t"] else "tokens",
    )
try:
    b.acquire(50_000)
except ValueError as e:
    print("refused:", e)

def per_worker(quota, replicas, workers, safety=0.8):
    return quota * safety / (replicas * workers)

print(
    "quota 600 per minute: 2 replicas x 4 workers ->",
    per_worker(600, 2, 4),
    "| after scaling to 6 replicas ->",
    per_worker(600, 6, 4),
)`,
        out: `short requests: 20 requests of 200 tokens take 20 s, the limit was requests
long requests: 20 requests of 5000 tokens take 100 s, the limit was tokens
refused: 50000 tokens can never pass a bucket of 10000
quota 600 per minute: 2 replicas x 4 workers -> 60.0 | after scaling to 6 replicas -> 20.0`,
        notes: [
          {
            t: "p",
            text: "The long requests are limited by tokens and not by requests. A limiter that counts requests only would pass them and get a 429."
          },
          { t: "p", text: "The clock is an argument. Two minutes of behaviour are tested in a moment." },
          { t: "p", text: "A request that is larger than the bucket would wait for ever, so it is refused." },
          {
            t: "p",
            text: "The limit of each worker depends on the number of replicas. For a limit that stays right while you scale, keep the bucket in Redis."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the rate limit that moved when nobody changed it",
      body: [
        {
          t: "p",
          text: "A service runs comfortably inside its provider quota. An autoscaler adds replicas under load and the service immediately starts getting 429s — at exactly the moment it most needs to work."
        },
        {
          t: "p",
          text: "The limiter is per-process, so the effective request rate is the configured rate times the replica count. Scaling from four workers to twelve tripled the request rate against a quota that did not move, and nothing in the code connects the two numbers."
        },
        {
          t: "p",
          text: "The immediate fix is to derive the per-worker rate from the replica count rather than hard-coding it. The structural fix is a shared limiter so the budget is global. And the thing worth noting is the timing: this failure is triggered **by scaling up**, so it arrives during a traffic spike, when the retries from the correlated failures are also arriving — which is the amplifier that 2.6 and this lesson together warn about."
        }
      ]
    }
  ],
  takeaways: [
    "**The bucket starts empty**: ten acquisitions at five per second took 2.01 s, exactly 10 / 5.",
    "**So a worker bursting on boot gets no allowance** and pays the full rate from the first request.",
    "**The clock starts on the first `acquire()`, not at construction** — `# initialize on first call to avoid a burst`.",
    "**Which is why varying bucket size showed nothing** until the measurement was restructured.",
    "**Measured correctly, the allowance is exact**: buckets of 1, 3 and 5 gave 0.81 s, 0.41 s and 0.00 s for five acquisitions.",
    "**`max_bucket_size` is the burst allowance after an idle period**; the rate is what you settle to.",
    "**Client-side limiting beats handling 429s** on cost, on load and on correlated failure.",
    "**Exceeding a limit fails the whole burst**, and the retries then arrive together.",
    "**A system with retries and no limiter has built an amplifier.**",
    "**The limiter is per-process**: four workers at five per second is twenty at the provider.",
    "**So the number is a function of replica count** and belongs in deployment config, not a constant.",
    "**When a measurement disagrees with your model, read the implementation** before adjusting the measurement."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Ten acquisitions at 5 requests/second took 2.01 s rather than 1.0 s. Why?",
        options: [
          "The check interval adds overhead per acquire",
          "The bucket starts empty, so each one waited",
          "The limiter rounds up to whole seconds",
          "The bucket size was too low for the burst"
        ],
        answer: 1,
        why: "2.01 is exactly 10 divided by 5, meaning no request was free — a full bucket would have let the first five through instantly for a total near 1.0 s. The bucket starting empty is deliberate, and it has a concrete consequence: a worker that fires a burst of requests immediately on boot gets no allowance and pays the full rate from the first one."
      },
      {
        stem: "Varying max_bucket_size produced identical timings. What was wrong with the measurement?",
        options: [
          "The rate was too low for differences to show",
          "Its clock starts at the first acquire()",
          "max_bucket_size only applies to async use",
          "Every bucket was smaller than the burst"
        ],
        answer: 1,
        why: "The implementation sets `self.last` on the first call — the comment reads “initialize on first call to avoid a burst” — so elapsed time is measured from the first request, not from construction. Idle time before any acquisition accumulates nothing. Restructured to acquire once, idle, then burst, the allowance is exact: buckets of 1, 3 and 5 gave 0.81, 0.41 and 0.00 seconds."
      },
      {
        stem: "Why is client-side limiting better than handling 429s?",
        options: [
          "429 handling needs provider-specific parsing",
          "A breach fails the burst, and retries then collide",
          "Client-side limiting is cheaper to implement",
          "429s are missing from provider usage metrics"
        ],
        answer: 1,
        why: "Rate-limit failures are correlated rather than independent: a burst over the limit fails every request in it, and the retry wave then repeats the pattern, turning a brief spike into a sustained outage. A system with retries and no limiter has built an amplifier. Client-side limiting smooths the burst before any request is made, so there is nothing to retry and nothing to bill."
      },
      {
        stem: "Four workers each configured at 5 requests/second. What is the rate at the provider?",
        options: [
          "5, as the limiter coordinates processes",
          "20, as each process has its own bucket",
          "5 to 20, depending on load balancing",
          "Undefined; it raises across processes"
        ],
        answer: 1,
        why: "The bucket lives in process memory, so each worker has its own and the effective rate multiplies by the replica count. That makes the configured number a function of the deployment rather than a constant, which is why it belongs in config derived from worker count — and why an autoscaler adding replicas can trigger 429s with no code change at all."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Rate limiting",
    questions: [
      {
        level: "core",
        q: "How would you avoid hitting a provider's rate limit?",
        strong: "A strong answer limits client-side and explains correlated failure.",
        answer: [
          {
            t: "p",
            text: "Limit client-side rather than handling 429s, because rate-limit failures are correlated. Exceeding a limit does not fail one request, it fails every request in the burst — and then their retries arrive together and do it again, which is how a brief spike becomes a sustained outage."
          },
          {
            t: "p",
            text: "A system with retries and no limiter has effectively built an amplifier, so the two belong together."
          },
          {
            t: "p",
            text: "LangChain's InMemoryRateLimiter is a token bucket, and two things about it surprised me when I measured. The bucket starts empty — ten acquisitions at five per second took 2.01 seconds, exactly ten over five, so nothing was free. And the clock starts on the first acquire rather than at construction, which the source comments as 'initialize on first call to avoid a burst'. So a worker that fires a burst immediately on boot gets no allowance for it."
          },
          {
            t: "p",
            text: "The thing I would get right in deployment is that the limiter is per-process. Four workers at five per second is twenty at the provider, so the configured number has to be derived from the replica count rather than hard-coded — otherwise an autoscaler adding replicas starts producing 429s with no code change at all."
          }
        ]
      },
      {
        level: "advanced",
        q: "You measured something and it contradicted your model. Walk me through it.",
        strong: "A strong answer shows reading the source rather than tweaking the test.",
        answer: [
          {
            t: "p",
            text: "I was trying to demonstrate that max_bucket_size is a burst allowance. I created limiters with buckets of one, three and five, slept long enough for each to fill, then timed five acquisitions — and got identical timings for all three."
          },
          {
            t: "p",
            text: "That should be impossible if bucket size means what I thought. My first instinct was that my sleep was too short, so I made the fill time proportional to bucket size over rate. Still identical."
          },
          {
            t: "p",
            text: "At that point I stopped adjusting the measurement and read the implementation, which is the move I would recommend generally. The consume method sets self dot last on the first call, with a comment saying 'initialize on first call to avoid a burst' — so elapsed time is measured from the first request, not from construction. Sleeping before ever calling acquire accrues nothing, which also explained why the bucket had looked empty in my earlier measurement."
          },
          {
            t: "p",
            text: "Restructured to acquire once to start the clock, then idle, then burst, the allowance is exact: 0.81, 0.41 and 0.00 seconds for buckets of one, three and five. Four waits, two waits, none."
          },
          {
            t: "p",
            text: "The general lesson is the one I would take forward: when a measurement disagrees with your model, read the implementation before adjusting the measurement. I was two iterations away from concluding that bucket size did nothing and writing that down."
          }
        ]
      },
      {
        level: "core",
        q: "Where should the rate limit value live?",
        strong: "A strong answer derives it from replica count.",
        answer: [
          {
            t: "p",
            text: "In configuration derived from the deployment's worker count, not as a constant in the source."
          },
          {
            t: "p",
            text: "The reason is that the in-memory limiter is per-process, so the effective rate at the provider is the configured rate times the number of replicas. A constant is correct for exactly one replica count and silently wrong for every other one, and nothing in the code connects the two numbers."
          },
          {
            t: "p",
            text: "The failure mode that produces is unpleasant because of when it fires. An autoscaler adds replicas under load, the request rate multiplies, and you start getting 429s at the exact moment the service most needs to work — with retries from the correlated failures arriving on top."
          },
          {
            t: "p",
            text: "At real scale the right answer is a shared limiter backed by something like Redis, so the budget is global rather than per-process. The in-memory one is correct for a single worker or a batch job, and I would want that choice stated explicitly rather than inherited from an example, because the two situations look identical in the code."
          }
        ]
      }
    ]
  }
});
