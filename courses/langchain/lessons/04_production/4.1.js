EC.receiveLesson({
  id: "4.1",
  lede: "A callback handler is the only in-process way to see inside a run, and the first thing it teaches is that **event counts are not call counts**. A three-step chain fires `on_chain_start` three times, because the sequence is a chain and so is each non-model step — the event that corresponds to money is `on_llm_start`. Fifty lines of handler gives you every prompt as it was actually sent, the time each model call took, the text that came back, and tool and retriever activity. What it cannot give you is why the model chose what it chose, and nothing can.",
  objectives: [
    "Implement a handler that records calls, timings and sizes",
    "Distinguish chain events from model events and say which one is money",
    "List what a callback can and cannot observe",
    "Attach a handler per call rather than globally",
    "Recognise that 4.2, 4.4 and 4.8 are all built on this interface"
  ],
  prerequisites: ["1.6", "2.9"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "handler",
      text: "A handler that records a run",
      sub: "Fifty lines, and it is the basis of everything else"
    },
    {
      kind: "flow",
      title: "A handler captures the one piece of evidence 1.2 argued for",
      caption: "The `prompts` argument of `on_llm_start` is **the resolved prompt as it was actually sent** — which is the evidence 1.2 argued is the only thing that tells you what a chain really did. Templates, partials and placeholders are all gone by that point; what arrives is the flat message list. A handler is how you capture it in production, where you cannot put a `print` between two steps of a pipe.",
      cols: 3,
      nodes: [
        { id: "c", label: "The chain runs", sub: "templates, partials, placeholders", tone: "accent" },
        {
          id: "r",
          label: "on_llm_start receives prompts",
          sub: "the resolved message list",
          tone: "violet"
        },
        { id: "e", label: "The only real evidence", sub: "1.2's argument", tone: "good" },
        {
          id: "p",
          label: "And you cannot print inside a pipe",
          sub: "which is why a handler exists",
          tone: "teal"
        }
      ],
      edges: [["c", "r"], ["r", "e"], ["e", "p"]],
      t: "diagram",
      id: "dg-4_1-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Recording calls, sizes and timings (executed)",
      code: `import time
from collections import Counter
from langchain_core.callbacks import (
    BaseCallbackHandler,
    UsageMetadataCallbackHandler,
    get_usage_metadata_callback,
)
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel

class Recorder(BaseCallbackHandler):
    def __init__(self):
        self.events, self.chars_in, self.chars_out, self.t0, self.took = (
            Counter(),
            0,
            0,
            {},
            [],
        )

    def on_chain_start(self, serialized, inputs, *, run_id, **kw):
        self.events["chain"] += 1

    def on_llm_start(self, serialized, prompts, *, run_id, **kw):
        self.events["llm"] += 1
        self.chars_in += sum(map(len, prompts))
        self.t0[run_id] = time.perf_counter()

    def on_llm_end(self, response, *, run_id, **kw):
        self.took.append(time.perf_counter() - self.t0.pop(run_id))
        self.chars_out += len(response.generations[0][0].text)

prompt = ChatPromptTemplate.from_messages(
    [("system", "Answer in one line"), ("human", "{q}")]
)
chain = prompt | FakeChatModel(["a fixed answer"]) | StrOutputParser()
rec = Recorder()
chain.invoke({"q": "explain"}, config={"callbacks": [rec]})
print("llm calls :", rec.events["llm"])
print("chars in  :", rec.chars_in)
print("chars out :", rec.chars_out)
print("chain starts:", rec.events["chain"], "for", len(chain.steps), "steps")`,
      out: `llm calls : 1
chars in  : 41
chars out : 14
chain starts: 3 for 3 steps`,
      caption: "`run_id` is what pairs a start with its end — concurrent calls interleave."
    },
    {
      t: "p",
      text: "The `prompts` argument is the resolved prompt as it was actually sent, which is the evidence 1.2 argued is the only thing that tells you what a chain really did. A handler is how you capture it in production."
    },
    {
      t: "h2",
      n: "02",
      id: "counts",
      text: "Event counts are not call counts",
      sub: "Three chain starts for a three-step chain"
    },
    {
      kind: "tree",
      title: "Event counts are not call counts",
      caption: "A three-step chain fires `on_chain_start` **three** times, because the sequence is a chain and so is each non-model step. So an event count is a statement about the structure of your chain, not about how much work was done — which is the first thing a handler teaches.",
      root: {
        label: "RunnableSequence",
        sub: "on_chain_start #1",
        tone: "accent",
        children: [
          { label: "prompt", sub: "on_chain_start #2", tone: "good" },
          { label: "model", sub: "on_chat_model_start", tone: "violet" },
          { label: "parser", sub: "on_chain_start #3", tone: "good" }
        ]
      },
      t: "diagram",
      id: "dg-4_1-02-0"
    },
    {
      t: "callout",
      kind: "trap",
      title: "The sequence is a chain, and so is each step",
      body: [
        {
          t: "p",
          text: "1.6 found a two-step chain emitting three `on_chain_start` events. The same nesting applies here: a prompt-model-parser chain fires chain events for the sequence and for the non-model steps, and exactly one `on_llm_start`."
        },
        {
          t: "p",
          text: "So if you are counting model calls — for cost, for rate limiting, for an alert — count `on_llm_start`. Counting chain events gives you a number that tracks chain *structure* rather than provider usage, and it changes when someone refactors a chain into sub-chains without changing what it does."
        }
      ]
    },
    { t: "h2", n: "03", id: "visible", text: "What is visible", sub: "And the one thing that is not" },
    {
      kind: "matrix",
      title: "Seven things a callback sees, one it sees conditionally, one nothing can",
      caption: "The token row is the one that shapes 4.4: **a callback sees characters for free and tokens only if the provider returns them — and only after the call.** Which is useless for control, so 4.4 counts locally instead. And the last row is worth stating rather than leaving implied: **no instrumentation anywhere answers why the model chose what it chose**, so every lesson in this module is about observing behaviour rather than explaining it.",
      cols: ["Visible", "Via"],
      rows: [
        "Every call, exact prompt",
        "Time per model call",
        "The returned text",
        "Tool calls and results",
        "Retriever queries and hits",
        "Which step was slowest",
        "Provider token counts",
        "Why the model chose it"
      ],
      cells: [
        [{ text: "yes", tone: "good" }, "on_llm_start"],
        [{ text: "yes", tone: "good" }, "the start/end pair"],
        [{ text: "yes", tone: "good" }, "on_llm_end"],
        [{ text: "yes", tone: "good" }, "on_tool_start / on_tool_end"],
        [{ text: "yes", tone: "good" }, "on_retriever_*"],
        [{ text: "yes", tone: "good" }, "nesting plus timings"],
        [{ text: "only if reported, and only after", tone: "warn" }, "usage_metadata"],
        [{ text: "no", tone: "crit" }, { text: "nothing can", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-4_1-03-2"
    },
    {
      t: "table",
      head: ["", "Visible", "Via"],
      rows: [
        ["every model call, with its exact prompt", "yes", "`on_llm_start`"],
        ["time spent in each model call", "yes", "the start/end pair"],
        ["the text the model returned", "yes", "`on_llm_end`"],
        ["tool calls and their results", "yes", "`on_tool_start` / `on_tool_end`"],
        ["retriever queries and hits", "yes", "`on_retriever_*`"],
        ["which chain step was slowest", "yes", "nesting plus timings"],
        ["provider-side token counts", "only if the provider reports them", "`usage_metadata`"],
        ["why the model chose what it chose", "**no**", "nothing can"]
      ]
    },
    {
      t: "p",
      text: "The token-count row is worth noting: a callback sees characters for free and tokens only if the provider returns them. 4.4 counts tokens locally for exactly this reason — you need the number *before* you send, and the provider's number arrives after."
    },
    {
      t: "h2",
      n: "04",
      id: "scope",
      text: "Per call, not globally",
      sub: "Which is 2.9's config rule again"
    },
    {
      kind: "flow",
      title: "Per-invocation, which is correct and is also the bug people write",
      caption: "Handlers go in `config={\"callbacks\": [...]}`, so **they are per-invocation.** That is the right design — two concurrent requests should be recorded separately. It is also exactly where the mistake lives: **a handler that accumulates state across invocations is a bug that only appears under load**, because a single-request test cannot distinguish a per-call counter from a shared one.",
      cols: 3,
      nodes: [
        { id: "c", label: "callbacks go in config", sub: "per invocation", tone: "violet" },
        { id: "r", label: "Two requests, two records", sub: "which is correct", tone: "good" },
        { id: "s", label: "A handler with shared state", sub: "accumulating across calls", tone: "crit" },
        {
          id: "t",
          label: "Passes every single-request test",
          sub: "indistinguishable from correct",
          tone: "crit"
        },
        { id: "l", label: "And is wrong only under load", sub: "which is when you find it", tone: "crit" }
      ],
      edges: [["c", "r"], ["c", "s"], ["s", "t"], ["t", "l"]],
      t: "diagram",
      id: "dg-4_1-04-3"
    },
    {
      t: "p",
      text: "Handlers go in `config={\"callbacks\": [...]}`, which means they are per-invocation. That is correct: two concurrent requests should be recorded separately, and a handler accumulating state across both is a bug that only appears under load."
    },
    {
      t: "callout",
      kind: "good",
      title: "A handler is request-scoped state",
      body: [
        {
          t: "p",
          text: "Build a fresh `Recorder` per request. A module-level handler shared between concurrent invocations interleaves their events, and the `run_id` pairing will still match starts to ends correctly while every aggregate — total calls, total characters — is the sum across requests that happened to overlap."
        },
        {
          t: "p",
          text: "That bug is invisible in testing, where requests are sequential, and produces inflated per-request metrics in production. Same shape as the session-id mistake in 3.6."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Two usage collectors, and why the scope differs (executed)",
      code: `from langchain_core.messages import AIMessage

def priced(name):
    return FakeChatModel([AIMessage("ok", response_metadata={"model_name": name})])

handler = UsageMetadataCallbackHandler()  # you pass it on: only these calls
priced("small-model").invoke("refund policy?", config={"callbacks": [handler]})
print("handler:", {k: v["total_tokens"] for k, v in handler.usage_metadata.items()})

with get_usage_metadata_callback() as cb:  # everything inside the block
    for name in ("small-model", "large-model", "large-model"):
        priced(name).invoke("refund policy?")
print("block:  ", {k: v["total_tokens"] for k, v in cb.usage_metadata.items()})`,
      out: `handler: {'small-model': 5}
block:   {'small-model': 5, 'large-model': 10}`,
      caption: "A context manager against a handler. Both count per model and work with every provider that reports usage. `get_openai_callback` from `langchain_community` is the older version, and it knows OpenAI only."
    },
    {
      t: "p",
      text: "The context manager collects whatever runs inside the `with` block, which is convenient, and awkward the moment two requests share the block. The handler travels with the call. Both read `usage_metadata` and the model name from the response, so they count nothing if a provider sends neither. Neither of them knows prices: keep a price table in your own code (4.4)."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build a recorder",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Write a recorder that keeps one row per model call: characters, tokens, time, and the error if there was one. Run five requests at the same time, one of which fails. Then use one recorder for all five and explain what is lost."
        }
      ],
      requirements: [
        "Start and end are paired by `run_id`",
        "Failed calls are recorded too",
        "One recorder for each request",
        "Show the problem of a shared recorder"
      ],
      hint: "`on_llm_error` has the same `run_id` as `on_llm_start`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a recorder that stays correct under concurrency, with an error path, and one shared
# recorder that does not
import asyncio

class RunLog(BaseCallbackHandler):
    def __init__(self, rid):
        self.rid, self.open, self.rows = rid, {}, []

    def on_llm_start(self, s, prompts, *, run_id, **kw):
        self.open[run_id] = (time.perf_counter(), sum(map(len, prompts)))

    def on_llm_end(self, response, *, run_id, **kw):
        t, n = self.open.pop(run_id)
        g = response.generations[0][0]
        self.rows.append(
            {
                "ok": True,
                "in": n,
                "out": len(g.text),
                "tokens": g.message.usage_metadata["total_tokens"],
                "ms": (time.perf_counter() - t) * 1000,
            }
        )

    def on_llm_error(self, error, *, run_id, **kw):
        t, n = self.open.pop(run_id)
        self.rows.append({"ok": False, "in": n, "error": type(error).__name__})

async def request(i, log):
    model = FakeChatModel([ConnectionError("503")] if i == 3 else ["word " * (i + 1)])
    try:
        await (prompt | model).ainvoke({"q": "x" * i}, config={"callbacks": [log]})
    except ConnectionError:
        pass
    return log

async def main():
    logs = await asyncio.gather(*(request(i, RunLog(f"r{i}")) for i in range(5)))
    for l in logs:
        print(l.rid, {k: v for k, v in l.rows[0].items() if k != "ms"})
    shared = RunLog("shared")
    await asyncio.gather(*(request(i, shared) for i in range(5)))
    print(
        "one recorder for all:",
        len(shared.rows),
        "rows, and nothing says which request a row belongs to",
    )
    print("calls left open:", sum(len(l.open) for l in logs))

asyncio.run(main())`,
        out: `r0 {'ok': True, 'in': 34, 'out': 5, 'tokens': 7}
r1 {'ok': True, 'in': 35, 'out': 10, 'tokens': 8}
r2 {'ok': True, 'in': 36, 'out': 15, 'tokens': 10}
r3 {'ok': False, 'in': 37, 'error': 'ConnectionError'}
r4 {'ok': True, 'in': 38, 'out': 25, 'tokens': 13}
one recorder for all: 5 rows, and nothing says which request a row belongs to
calls left open: 0`,
        notes: [
          {
            t: "p",
            text: "One recorder for each request. It is state of the request, like a database session."
          },
          {
            t: "p",
            text: "`on_llm_error` closes the call. Without it a failed call stays open, and the number of calls is wrong."
          },
          {
            t: "p",
            text: "Characters come from the prompt and need nobody else. Tokens come from the provider."
          },
          {
            t: "p",
            text: "Never let a recorder raise an exception in production. LangChain logs the error and continues, unless `raise_error = True`."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the metric that doubled after a refactor",
      body: [
        {
          t: "p",
          text: "A team tracks “chain invocations per request” from a callback handler. After a refactor that extracts two named sub-chains for readability, the metric doubles. Nothing about the behaviour changed, no extra model call is made, and the bill is flat."
        },
        {
          t: "p",
          text: "The metric was counting `on_chain_start`, which tracks structure. 2.2 showed that naming a sub-chain is structurally free in terms of flattening, but each named piece is still a chain that emits events — so a readability change moved a number that was being read as usage."
        },
        {
          t: "p",
          text: "The fix is to count `on_llm_start` for anything cost-related and keep chain events for tracing only. The general principle is worth stating: **a metric derived from framework internals will track the framework's structure**, so it has to be chosen to correspond to the thing you actually care about — provider calls, tokens, tool executions — rather than to whatever is easiest to count."
        }
      ]
    }
  ],
  takeaways: [
    "**A callback handler is the only in-process way to see inside a run**, and 4.2, 4.4 and 4.8 are all built on it.",
    "**Event counts are not call counts**: a three-step chain fires three `on_chain_start` events and one `on_llm_start`.",
    "**Count `on_llm_start` for anything cost-related** — chain events track structure, not usage.",
    "**The `prompts` argument is the resolved prompt as sent**, which is the only evidence of what a chain did.",
    "**`run_id` pairs starts with ends**, which is what keeps timings correct when calls interleave.",
    "**Characters are free; provider token counts arrive only if reported**, and only after the call.",
    "**A handler can see prompts, timings, responses, tool calls and retriever hits.**",
    "**It cannot see why the model chose what it chose**, and nothing can.",
    "**Handlers go in config, so they are per-invocation** — 2.9's rule again.",
    "**Build a fresh handler per request**; a shared one sums across overlapping requests and is invisible in sequential tests.",
    "**A metric derived from framework internals tracks the framework's structure**, so choose the event that corresponds to what you care about."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A prompt-model-parser chain fires `on_chain_start` three times. Why?",
        options: [
          "Retries are being recorded as separate starts",
          "The sequence is a chain and so is each non-model step",
          "The handler is registered three times",
          "Each message in the prompt starts its own chain"
        ],
        answer: 1,
        why: "The same nesting 1.6 found: a RunnableSequence counts as a chain and so does each step within it that is not a model. Exactly one `on_llm_start` fires. That is why cost-related counting has to use the model event — a chain-event count tracks chain structure and will change if someone extracts a named sub-chain for readability without altering behaviour."
      },
      {
        stem: "Why does a callback handler need `run_id`?",
        options: [
          "To deduplicate events caused by retries",
          "To pair each start with its end when interleaved",
          "To identify which tenant made the request",
          "To correlate the handler with a trace backend"
        ],
        answer: 1,
        why: "Timing a model call means subtracting a start from an end, and with concurrent calls the events arrive interleaved — so without pairing by run_id a handler would attribute one call's duration to another. It is the same identity problem as the tool_call_id in 3.2: an unambiguous key is what makes request and response matchable in a stream of events."
      },
      {
        stem: "What can a callback handler not tell you?",
        options: [
          "The exact prompt that was sent",
          "Why the model chose the output it did",
          "How long each model call took",
          "Which tools were called and with what arguments"
        ],
        answer: 1,
        why: "Everything observable about the run is available — resolved prompts, timings, responses, tool calls and arguments, retriever queries and hits. The model's reasoning is not observable by any mechanism, which is worth being explicit about because it bounds what observability can do: you can see what happened and never why, which is why evaluation exists as a separate discipline."
      },
      {
        stem: "Why build a fresh handler per request rather than one at module level?",
        options: [
          "Handlers are not thread-safe and will raise",
          "A shared one mixes totals across requests",
          "Module-level handlers are ignored entirely",
          "Per-request handlers run noticeably faster"
        ],
        answer: 1,
        why: "Pairing by run_id still works, so nothing crashes and no timing is wrong — but every aggregate (total calls, total characters) becomes the sum across whatever requests happened to overlap. Tests run sequentially so the bug never appears there, and production produces inflated per-request metrics. Same shape as putting a session id in the input rather than config."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Callbacks",
    questions: [
      {
        level: "core",
        q: "How do you instrument a LangChain application?",
        strong: "A strong answer starts with the callback interface and names the right event.",
        answer: [
          {
            t: "p",
            text: "A callback handler, passed per invocation in config. It is the only in-process way to see inside a run, and everything else — tracing, cost accounting, test assertions — is built on it."
          },
          {
            t: "p",
            text: "The thing I would get right first is which event to count. A three-step chain fires three on_chain_start events, because the sequence is a chain and so is each non-model step, and exactly one on_llm_start. So anything cost-related counts model events. Chain events track structure, and they will move if someone extracts a named sub-chain for readability."
          },
          {
            t: "p",
            text: "For timings, pair start and end by run_id. That matters as soon as calls interleave — without the pairing you would attribute one concurrent call's duration to another."
          },
          {
            t: "p",
            text: "And I would build a fresh handler per request rather than one at module level. A shared handler still pairs run_ids correctly, so nothing crashes, but every aggregate becomes the sum across overlapping requests. That is invisible in sequential tests and wrong in production."
          }
        ]
      },
      {
        level: "advanced",
        q: "A chain-invocation metric doubled after a pure refactor. Explain.",
        strong: "A strong answer identifies the metric as structural.",
        answer: [
          {
            t: "p",
            text: "The metric was counting chain events, which track the shape of the chain rather than what it did. Extracting two named sub-chains adds two more things that emit chain start and end, so the count moves while the behaviour, the model calls and the bill are all unchanged."
          },
          {
            t: "p",
            text: "The fix is to count on_llm_start for anything cost- or usage-related and keep chain events for tracing, where the nesting is the point."
          },
          {
            t: "p",
            text: "The general principle is the part I would emphasise: a metric derived from framework internals will track the framework's structure. So the event has to be chosen to correspond to the thing you actually care about — provider calls, tokens, tool executions — rather than to whatever was easiest to hook."
          },
          {
            t: "p",
            text: "It is also a good argument for alerting on things with external meaning. Provider calls and spend are checkable against a bill; chain invocations are checkable against nothing, so a drift in them is unfalsifiable from outside the system."
          }
        ]
      },
      {
        level: "core",
        q: "What are the limits of callback-based observability?",
        strong: "A strong answer separates observable from unobservable.",
        answer: [
          {
            t: "p",
            text: "You can see everything the run did and nothing about why. Resolved prompts, per-call timings, the returned text, tool calls with their arguments and results, retriever queries and hits, and which step was slowest from the nesting."
          },
          {
            t: "p",
            text: "What you cannot see is the model's reasoning. No mechanism provides that, so observability bounds out at what happened — which is exactly why evaluation is a separate discipline rather than a dashboard."
          },
          {
            t: "p",
            text: "There is one partial limit worth knowing: token counts. A callback gets characters for free, and provider-side token counts only if the provider reports them, and only after the call. If you need the number before sending — to enforce a budget or decide how many retrieved chunks fit — you have to count locally."
          },
          {
            t: "p",
            text: "And there is a failure the callback genuinely cannot catch, which I think is worth saying in the same breath: an agent that answers without calling a tool and claims it did. Nothing went wrong, so nothing is recorded as wrong. The only signal is the absence of a tool event, which means you have to be measuring calls per run rather than waiting for an error."
          }
        ]
      }
    ]
  }
});
