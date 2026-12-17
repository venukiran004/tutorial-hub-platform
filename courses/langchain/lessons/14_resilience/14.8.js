EC.receiveLesson({
  id: "14.8",
  lede: "A two-model-call agent run produced **9 spans** — 6 chain, 2 llm, 1 tool — nested three deep, collected from real LangChain callbacks. The tree is what makes a failure **locatable**: a flat log says a tool failed, and the tree says which agent turn called it with what. Then the attributes, none of which are there by default — and the one that silently corrupts your metrics is the **retry attempt number**, because 14.3 measured a node running three times inside one *successful* run, so without it p99 latency and cost per run are both wrong and a duplicate-call detector fires on retries that were working as configured. And the metric for a silent loop: **distinct `(tool, arguments)` pairs against the total** — a group-by, no labels, no model call.",
  objectives: [
    "Collect a real span tree from an agent run",
    "List the attributes that make a failed run diagnosable",
    "Identify the attribute that corrupts metrics when missing",
    "Build the metric that catches a loop that is succeeding",
    "Decide what to log at each level, and what not to"
  ],
  prerequisites: ["14.7", "14.3"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "tree",
      text: "The span tree an agent run produces",
      sub: "Measured, not described"
    },
    {
      kind: "tree",
      title: "The span tree a two-call agent run produces",
      caption: "Nine real spans, collected from LangChain callbacks, nested three deep. A flat log says a tool failed; the **tree** says which agent turn called it with what — and the conditional edge is its own span, so the routing decision is observable.",
      root: {
        label: "LangGraph",
        sub: "the run",
        tone: "accent",
        children: [
          {
            label: "agent",
            sub: "turn 1",
            tone: "good",
            children: [{ label: "model", sub: "llm", tone: "violet" }, { label: "route", sub: "→ tools", tone: "teal" }]
          },
          {
            label: "tools",
            sub: "ToolNode",
            tone: "warn",
            children: [{ label: "get_order", sub: "tool", tone: "violet" }]
          },
          {
            label: "agent",
            sub: "turn 2",
            tone: "good",
            children: [{ label: "model", sub: "llm", tone: "violet" }, { label: "route", sub: "→ END", tone: "teal" }]
          }
        ]
      },
      t: "diagram",
      id: "dg-14_8-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The spans of one run (executed)",
      code: `import json, time
from collections import Counter
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode
from fake import FakeChatModel, ask, call

@tool
def get_order(order_id: str) -> str:
    """Look up an order."""
    return "shipped"

class Spans(BaseCallbackHandler):
    def __init__(self):
        self.spans, self.open = [], {}

    def _start(self, kind, name, run_id, parent_run_id, metadata=None, **extra):
        self.open[run_id] = time.perf_counter()
        self.spans.append(
            {
                "id": run_id,
                "parent": parent_run_id,
                "kind": kind,
                "name": name,
                "meta": metadata or {},
                **extra,
            }
        )

    def on_chain_start(
        self,
        serialized,
        inputs,
        *,
        run_id,
        parent_run_id=None,
        metadata=None,
        name=None,
        **kw,
    ):
        self._start("chain", name, run_id, parent_run_id, metadata)

    def on_chat_model_start(
        self,
        serialized,
        messages,
        *,
        run_id,
        parent_run_id=None,
        metadata=None,
        name=None,
        **kw,
    ):
        self._start("llm", name, run_id, parent_run_id, metadata, prompt=messages[0])

    def on_tool_start(
        self,
        serialized,
        input_str,
        *,
        run_id,
        parent_run_id=None,
        metadata=None,
        name=None,
        inputs=None,
        **kw,
    ):
        self._start(
            "tool",
            name or serialized["name"],
            run_id,
            parent_run_id,
            metadata,
            args=inputs,
        )

    def on_llm_end(self, response, *, run_id, **kw):
        next(s for s in self.spans if s["id"] == run_id)["usage"] = (
            response.generations[0][0].message.usage_metadata
        )

    def tree(self, parent=None, depth=0):
        for s in self.spans:
            if s["parent"] == parent:
                yield "  " * depth + f"{s['kind']:5} {s['name'] or 'model'}"
                yield from self.tree(s["id"], depth + 1)

def build(script):
    model = FakeChatModel(script)
    g = StateGraph(MessagesState)
    g.add_node("agent", lambda s: {"messages": [model.invoke(s["messages"])]})
    g.add_node("tools", ToolNode([get_order]))
    g.add_edge(START, "agent")
    g.add_edge("tools", "agent")

    def route(s):
        return "tools" if s["messages"][-1].tool_calls else END

    g.add_conditional_edges("agent", route, ["tools", END])
    return g.compile()

spans = Spans()
build([ask(call("get_order", order_id="1")), "It is on its way."]).invoke(
    {"messages": [HumanMessage("Where is order 1?")]},
    {
        "callbacks": [spans],
        "configurable": {"thread_id": "t-7"},
        "metadata": {"release": "2026-12"},
    },
)
print(*spans.tree(), sep="\\n")
print("by kind:", Counter(s["kind"] for s in spans.spans).most_common())`,
      out: `chain LangGraph
  chain agent
    llm   model
    chain route
  chain tools
    tool  get_order
  chain agent
    llm   model
    chain route
by kind: [('chain', 6), ('llm', 2), ('tool', 1)]`,
      caption: "The tree comes from `run_id` and `parent_run_id`."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The tree is what makes a failure locatable",
      body: [
        {
          t: "p",
          text: "A flat log of these events tells you a tool failed. The **tree** tells you which agent turn called it, with what arguments, after which previous result — and that is the difference between a stack trace and a line number."
        },
        {
          t: "p",
          text: "Note also that the conditional edge appears as its own span. The routing decision is observable, which matters because a misrouted run and a badly-answered run look identical from the output."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "attrs",
      text: "The attributes that make it diagnosable",
      sub: "None are there by default"
    },
    {
      kind: "trace",
      title: "Seven attributes, none of them present by default",
      caption: "**The attempt number is the one that silently corrupts metrics: 14.3 measured a node running three times inside one successful run, so without it p99 latency and cost per run are both wrong — and a duplicate-call detector fires on retries that were working exactly as configured.** Which is a general shape: **the retries, fallbacks and degradations are all invisible successes, and they all distort the numbers you use to judge the system.**",
      left: "attribute",
      codeW: 170,
      vars: ["what its absence costs"],
      steps: [
        { code: "thread_id", state: ["a failure maps to no conversation"], tone: "good" },
        { code: "checkpoint_id", state: ["no resumable point (10.8)"], changed: [0], tone: "good" },
        { code: "node name", state: ["the span belongs nowhere"], changed: [0], tone: "good" },
        { code: "tool arguments", state: ["duplicates undetectable (12.8)"], changed: [0], tone: "warn" },
        { code: "token counts", state: ["13.1's cost not computable"], changed: [0], tone: "warn" },
        { code: "the finish reason", state: ["truncated looks complete"], changed: [0], tone: "warn" },
        {
          code: "the attempt number",
          state: ["3 attempts read as 3 runs"],
          changed: [0],
          tone: "crit",
          note: "corrupts p99 and cost"
        }
      ],
      t: "diagram",
      id: "dg-14_8-02-1"
    },
    {
      t: "dl",
      items: [
        ["`thread_id`", "So a failure maps to a conversation (14.6)."],
        ["`checkpoint_id`", "So it maps to a resumable point (10.8)."],
        ["**node name**", "Which graph node this span belongs to."],
        ["**tool arguments**", "The only way to spot a duplicate call (12.8)."],
        [
          "**token counts**",
          "Input and output, per call — 13.1's cumulative cost is not computable without them."
        ],
        ["**the finish reason**", "A truncated answer and a complete one look the same in the content."],
        ["**the retry attempt number**", "So three attempts do not read as three runs."]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The attempt number is the one that silently corrupts metrics",
      body: [
        {
          t: "p",
          text: "14.3 measured a node running **three times inside one successful run**. Without the attempt number, p99 latency and cost per run are both wrong — and a duplicate-call detector fires on retries that were working exactly as configured."
        },
        {
          t: "p",
          text: "So the most important attribute for data quality is the one about a mechanism that was functioning. That is a general shape worth noticing: the retries, the fallbacks and the degradations are all invisible successes, and they all distort the numbers you use to judge the system."
        },
        {
          t: "code",
          lang: "python",
          title: "The attributes that LangGraph adds (executed)",
          code: `llm = [s for s in spans.spans if s["kind"] == "llm"]
for s in llm:
    m = s["meta"]
    print(
        {
            k: m.get(k)
            for k in ("thread_id", "langgraph_node", "langgraph_step", "release")
        },
        "| tokens:",
        s["usage"]["input_tokens"],
        "in,",
        s["usage"]["output_tokens"],
        "out",
    )
print("tool arguments:", [s["args"] for s in spans.spans if s["kind"] == "tool"])`,
          out: `{'thread_id': 't-7', 'langgraph_node': 'agent', 'langgraph_step': 1, 'release': '2026-12'} | tokens: 5 in, 1 out
{'thread_id': 't-7', 'langgraph_node': 'agent', 'langgraph_step': 3, 'release': '2026-12'} | tokens: 7 in, 5 out
tool arguments: [{'order_id': '1'}]`,
          caption: "Thread, node and step are in the metadata of every span, and your own `metadata` is passed down. The **attempt number** is not among them. A node reads it from `runtime.execution_info.node_attempt`."
        },
        {
          t: "code",
          lang: "python",
          title: "The attempt number from inside a node (executed)",
          code: `from langgraph.runtime import Runtime
from langgraph.types import RetryPolicy

log = []

def flaky(s, runtime: Runtime):
    info = runtime.execution_info
    log.append(
        {"node": "flaky", "attempt": info.node_attempt, "thread": info.thread_id}
    )
    if info.node_attempt < 3:
        raise ConnectionError("503")
    return {}

StateGraph(MessagesState).add_node(
    "flaky",
    flaky,
    retry_policy=RetryPolicy(
        max_attempts=3, initial_interval=0.01, retry_on=ConnectionError
    ),
).add_edge(START, "flaky").compile().invoke(
    {"messages": []}, {"configurable": {"thread_id": "t-8"}}
)
for line in log:
    print(json.dumps(line))`,
          out: `{"node": "flaky", "attempt": 1, "thread": "t-8"}
{"node": "flaky", "attempt": 2, "thread": "t-8"}
{"node": "flaky", "attempt": 3, "thread": "t-8"}`,
          caption: "One successful run, three lines. Without `attempt` they look like a loop."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "loop",
      text: "The metric that catches a silent loop",
      sub: "Distinct pairs against the total"
    },
    {
      kind: "trace",
      title: "Six calls, two distinct pairs, and the run succeeded",
      caption: "**This run finished, answered, and never came near the recursion limit — which defaults to 10007 supersteps, so a loop making two calls a turn is nowhere close. The only signal is the repetition.** So: **count distinct `(tool, arguments)` pairs per run against the total. The ratio is near 1.0 for a healthy run and falls as a loop develops.** It needs no labels, no gold answer and no model call — **a group-by over the trace, which is why it is the first metric to add.**",
      left: "the trajectory",
      codeW: 200,
      vars: ["total calls", "distinct (tool, args)", "ratio"],
      steps: [
        { code: "get_order -> get_policy", state: ["2", "2", "1.00"], tone: "good" },
        { code: "-> get_order -> get_policy", state: ["4", "2", "0.50"], changed: [0, 2], tone: "warn" },
        {
          code: "-> get_order -> get_policy",
          state: ["6", "2", "0.33"],
          changed: [0, 2],
          tone: "crit",
          note: "4 repeat calls"
        },
        {
          code: "the recursion limit",
          state: ["10007", "-", "never reached"],
          changed: [0, 2],
          tone: "crit"
        }
      ],
      t: "diagram",
      id: "dg-14_8-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A trajectory from a run that SUCCEEDED (executed)",
      code: `pair = [("get_order", "1"), ("get_policy", "refund")]

def repeats(calls):
    return len(calls) - len(set(calls))

for name, calls in (("healthy", pair), ("looping", pair * 3)):
    print(
        f"{name}: {len(calls)} calls, {len(set(calls))} distinct, {repeats(calls)} repeats, ratio {len(set(calls)) / len(calls):.2f}"
    )`,
      out: `healthy: 2 calls, 2 distinct, 0 repeats, ratio 1.00
looping: 6 calls, 2 distinct, 4 repeats, ratio 0.33`,
      caption: "This run finished, answered, and never hit the recursion limit."
    },
    {
      t: "callout",
      kind: "warn",
      title: "And it had a long way to go before anything would stop it",
      body: [
        {
          t: "p",
          text: "The recursion limit defaults to **10007** supersteps, so a loop making two calls a turn is nowhere near it. The only signal is the **repetition**."
        },
        {
          t: "p",
          text: "So: count distinct `(tool, arguments)` pairs per run and compare against the total. The ratio is near 1.0 for a healthy run and falls as a loop develops. It needs no labels, no gold answer and no model call — it is a group-by over the trace, which is why it is the first metric to add (14.7)."
        },
        {
          t: "code",
          lang: "bash",
          title: "Send the same spans to LangSmith",
          code: `# .env (the key belongs into a secret store, not into the repository)
LANGSMITH_TRACING=true
LANGSMITH_API_KEY=...
LANGSMITH_PROJECT=support-agent-prod
LANGSMITH_TRACING_SAMPLING_RATE=0.1      # 10% of the runs
LANGSMITH_HIDE_INPUTS=true               # do not upload what users typed
LANGSMITH_HIDE_OUTPUTS=true`,
          caption: "No code changes: LangChain and LangGraph report by themselves when tracing is on. For your own functions use the decorator `@traceable`. Not executed here, because it needs an account."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "levels",
      text: "What to log at each level",
      sub: "And the one thing not to"
    },
    {
      kind: "layers",
      title: "Three levels, and one thing not to log at any of them",
      caption: "**Not the full prompt on every span: it is the single largest thing you could log, it grows quadratically with the conversation (13.1), and it contains whatever the user typed — so the storage cost and the privacy exposure both scale with exactly the sessions you most want to keep.** The working compromise: **a hash plus the token count always, and the full prompt only on failures or a sample. A reported failure is then almost always in the sample, and a working run costs a hash.**",
      items: [
        {
          label: "Per run",
          sub: "thread_id, question, answer, tokens, cost, time, outcome, turns",
          tone: "good",
          side: "one row"
        },
        {
          label: "Per turn",
          sub: "node, model, tokens in/out, latency, finish reason, attempt",
          tone: "good",
          side: "per call"
        },
        {
          label: "Per tool",
          sub: "name, arguments, result size, latency, error, retry count",
          tone: "good",
          side: "per call"
        },
        {
          label: "NOT the full prompt on every span",
          sub: "quadratic, and it is user input",
          tone: "crit",
          side: "hash it"
        },
        {
          label: "Full text on failures and a sample",
          sub: "so the reported failure is in it",
          tone: "violet",
          side: "sampled"
        }
      ],
      t: "diagram",
      id: "dg-14_8-04-3"
    },
    {
      t: "dl",
      items: [
        [
          "**per run**",
          "`thread_id`, the question, the final answer, total tokens, total cost, wall time, outcome (answered / degraded / dead-lettered), turn count."
        ],
        ["**per turn**", "Node, model, input and output tokens, latency, finish reason, attempt number."],
        ["**per tool**", "Name, arguments, result size, latency, error, retry count."]
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "Not the full prompt on every span",
      body: [
        {
          t: "p",
          text: "It is the single largest thing you could log, it grows **quadratically** with the conversation (13.1), and it contains whatever the user typed — so the storage cost and the privacy exposure both scale with exactly the sessions you most want to keep."
        },
        {
          t: "p",
          text: "Log a **hash** plus the token count always, and the full prompt only on failures or a sample. A reported failure is then almost always in the sample, and a working run costs a hash."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "oneq",
      text: "The one question this has to answer",
      sub: "Work backwards from it"
    },
    {
      kind: "flow",
      title: "Work backwards from one question",
      caption: "*“A user says it was wrong at 14:30 — what happened?”* **Answering needs the `thread_id` from their session, the run within it, the span tree, the tool arguments and results, and the prompt as it was actually sent. If any of those is missing, the answer is a guess** — **and the last one is usually what is missing**, for the good reason above. **Designing from that question rather than from a list of metrics is what stops you collecting five dashboards that cannot answer it.**",
      cols: 3,
      nodes: [
        { id: "t", label: "thread_id, then the run", sub: "from the user's session", tone: "good" },
        { id: "s", label: "The span tree", sub: "which turn called what", tone: "good" },
        { id: "a", label: "Tool arguments and results", sub: "with what, after what", tone: "good" },
        { id: "p", label: "The prompt as actually sent", sub: "usually the missing one", tone: "crit" },
        {
          id: "g",
          label: "Any one missing -> a guess",
          sub: "and five dashboards cannot help",
          tone: "violet"
        }
      ],
      edges: [["t", "s"], ["s", "a"], ["a", "p"], ["p", "g"]],
      t: "diagram",
      id: "dg-14_8-05-4"
    },
    { t: "p", text: "*“A user says it was wrong at 14:30 — what happened?”*" },
    {
      t: "p",
      text: "Answering it needs the `thread_id` from the user's session, the run within it, the span tree, the tool arguments and results, and the prompt **as it was actually sent**. If any of those is missing, the answer is a guess."
    },
    {
      t: "callout",
      kind: "mental",
      title: "And the last one is the one usually missing",
      body: [
        {
          t: "p",
          text: "For the good reason in the previous section. The compromise that works is the hash plus token count always, full text on a sample and on **every failure** — which is what makes the one question answerable without logging every prompt."
        },
        {
          t: "p",
          text: "Designing observability from that question rather than from a list of metrics is also what stops you collecting five dashboards that cannot answer it. Every attribute above is there because its absence turns that answer into a guess."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Instrument an agent run",
      difficulty: "core",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Write one structured log line per run: thread, release, turns, tokens, tools with arguments, repeats and a hash of the prompt. The user's own words must not appear. Raise an alert for a run that repeats its calls."
        }
      ],
      requirements: [
        "All values come from the spans",
        "Repeats are counted by tool **and** arguments",
        "No text from the user in the log",
        "An alert for a run that succeeded but looped"
      ],
      hint: "Collect the spans with a callback handler, then reduce them once at the end of the run.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# one log line per run that can answer "what happened at 14:30?", without the users'
# words
import hashlib

def summary(spans, question, answer):
    llm = [s for s in spans.spans if s["kind"] == "llm"]
    tools = [s for s in spans.spans if s["kind"] == "tool"]
    keys = [(t["name"], json.dumps(t["args"], sort_keys=True)) for t in tools]
    prompt = "".join(m.content for m in llm[-1]["prompt"])
    return {
        "thread": llm[0]["meta"]["thread_id"],
        "release": llm[0]["meta"]["release"],
        "turns": len(llm),
        "tokens_in": sum(s["usage"]["input_tokens"] for s in llm),
        "tokens_out": sum(s["usage"]["output_tokens"] for s in llm),
        "tools": [f"{n} {a}" for n, a in keys],
        "repeats": len(keys) - len(set(keys)),
        "prompt_hash": hashlib.sha256(prompt.encode()).hexdigest()[:12],
        "question_chars": len(question),
        "answered": bool(answer),
    }

def run(script, question, thread):
    spans = Spans()
    out = build(script).invoke(
        {"messages": [HumanMessage(question)]},
        {
            "callbacks": [spans],
            "configurable": {"thread_id": thread},
            "metadata": {"release": "2026-12"},
        },
    )
    return summary(spans, question, out["messages"][-1].content)

lines = [
    run(
        [ask(call("get_order", order_id="1")), "On its way."],
        "Where is order 1? My number is 555-0134",
        "t-1",
    ),
    run(
        [*[ask(call("get_order", order_id="2")) for _ in range(4)], "On its way."],
        "Where is order 2?",
        "t-2",
    ),
]
for l in lines:
    print(json.dumps(l))
print("alert:", [l["thread"] for l in lines if l["repeats"] >= 2])
assert "555-0134" not in json.dumps(lines)`,
        out: `{"thread": "t-1", "release": "2026-12", "turns": 2, "tokens_in": 22, "tokens_out": 4, "tools": ["get_order {\\"order_id\\": \\"1\\"}"], "repeats": 0, "prompt_hash": "725c53eaa69f", "question_chars": 39, "answered": true}
{"thread": "t-2", "release": "2026-12", "turns": 5, "tokens_in": 42, "tokens_out": 7, "tools": ["get_order {\\"order_id\\": \\"2\\"}", "get_order {\\"order_id\\": \\"2\\"}", "get_order {\\"order_id\\": \\"2\\"}", "get_order {\\"order_id\\": \\"2\\"}"], "repeats": 3, "prompt_hash": "6bb738ea37f5", "question_chars": 17, "answered": true}
alert: ['t-2']`,
        notes: [
          {
            t: "p",
            text: "One line per run is enough to find the run. Details come from the trace with the same thread id."
          },
          {
            t: "p",
            text: "The hash shows whether two prompts were equal, without storing them. Store the full text for failures and for a sample."
          },
          { t: "p", text: "The second run answered correctly and still raises an alert." },
          {
            t: "p",
            text: "Tool arguments can contain personal data too. Filter them with the same care as the prompt."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the p99 that was three retries",
      body: [
        {
          t: "p",
          text: "A team's p99 agent latency is four times the p50 and nobody can find the slow component. Traces of the slow runs show the same nodes as the fast ones, taking similar time each. A duplicate-call alert also fires constantly on runs that look correct."
        },
        {
          t: "p",
          text: "The spans carry no retry attempt number, so a node that ran three times inside one successful run appears as three identical spans with no indication they are the same step. That inflates the run's total latency and cost, and it is also what the duplicate-call detector is seeing — retries working exactly as configured, reported as redundant work."
        },
        {
          t: "p",
          text: "Adding the attempt number to every span separates the two populations immediately: runs with retries, and runs that are genuinely slow. It also makes the duplicate-call metric usable, by letting it exclude repeats that share a step and an attempt lineage. The general point is that retries, fallbacks and degradations are invisible successes, and every one of them distorts the numbers used to judge the system unless it is labelled as what it is."
        }
      ]
    }
  ],
  takeaways: [
    "**A two-model-call agent run produced 9 spans**, nested three deep.",
    "**The tree makes a failure locatable** where a flat log only says something failed.",
    "**The conditional edge is its own span**, so routing decisions are observable.",
    "**None of the diagnostic attributes are present by default.**",
    "**The retry attempt number is the one that corrupts metrics when missing** (14.3).",
    "**Because a node can run three times inside one successful run**, inflating latency and cost.",
    "**And firing a duplicate-call detector on retries that worked as configured.**",
    "**Retries, fallbacks and degradations are invisible successes** that all distort the numbers.",
    "**The loop metric is distinct (tool, args) pairs against the total**, near 1.0 when healthy.",
    "**No labels, no gold answer, no model call** — a group-by over the trace.",
    "**The recursion limit does not catch a semantic loop**: 10007 supersteps by default.",
    "**Log per run, per turn and per tool** — three levels with different fields.",
    "**Do not log the full prompt on every span**: largest, quadratic (13.1), and full of user input.",
    "**Work backwards from ‘a user says it was wrong at 14:30 — what happened?’**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Which missing span attribute silently corrupts latency and cost metrics?",
        options: [
          "The node's display name",
          "The retry attempt number",
          "The checkpoint's id",
          "The model's finish reason"
        ],
        answer: 1,
        why: "A retried node produces several spans for one logical step, so without the attempt number the run's total latency and cost are inflated and a duplicate-call detector fires on retries that were working as configured. The general shape is that retries, fallbacks and degradations are invisible successes, and each one distorts the numbers unless labelled."
      },
      {
        stem: "What metric detects an agent looping in a run that completed successfully?",
        options: [
          "Approaching the recursion limit",
          "Distinct (tool, args) pairs versus calls",
          "Wall time compared against the p50",
          "The number of spans in the trace"
        ],
        answer: 1,
        why: "A semantic loop advances the graph legitimately, so the structural limit — 10007 supersteps by default — is nowhere near being reached. The only signal is repetition, and the ratio of distinct pairs to total calls is near 1.0 for a healthy run and falls as a loop develops. It is a group-by over traces with no labels or model calls needed."
      },
      {
        stem: "Why should the full prompt not be logged on every span?",
        options: [
          "Providers forbid storing prompts in logs",
          "It is huge, grows fast and holds user data",
          "It cannot be serialised reliably",
          "It would break the span tree structure"
        ],
        answer: 1,
        why: "Each turn's prompt carries the whole history, so logging it everywhere stores the conversation once per turn. The practical compromise is a hash plus token count on every span, with the full text on a sample and on every failure — which keeps reported failures almost always inside the sample while a working run costs a hash."
      },
      {
        stem: "What does the span tree give you that a flat event log does not?",
        options: [
          "Lower storage cost than a flat event log",
          "Which turn called what, after which result",
          "Accurate token counts for every call",
          "Protection against losing spans in transit"
        ],
        answer: 1,
        why: "A flat log reports that a tool failed; the tree reports where in the run's structure it failed, which is the difference between a stack trace and a line number. It also records the conditional edge as its own span, making the routing decision observable — and a misrouted run looks identical to a badly-answered one from the output alone."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Observability",
    questions: [
      {
        level: "core",
        q: "What would you instrument on an agent?",
        strong: "A strong answer works backwards from a diagnostic question.",
        answer: [
          {
            t: "p",
            text: "I would work backwards from one question: a user says it was wrong at 14:30 — what happened? Everything I collect is there because its absence turns that answer into a guess."
          },
          {
            t: "p",
            text: "Answering it needs the thread id from their session, the run within it, the span tree, the tool arguments and results, and the prompt as it was actually sent. The span tree I have measured — a two-model-call run produces about nine spans nested three deep, and the tree is what makes a failure locatable rather than merely reported."
          },
          {
            t: "p",
            text: "The attributes that matter are not there by default: thread id, checkpoint id, node name, tool arguments, input and output token counts, the finish reason, and the retry attempt number."
          },
          {
            t: "p",
            text: "The attempt number is the one I would not skip, because its absence corrupts data quietly. A node can run three times inside one successful run, so without it the p99 latency and cost per run are both wrong, and a duplicate-call detector fires on retries that were working exactly as configured."
          },
          {
            t: "p",
            text: "What I would not log is the full prompt on every span. It is the largest thing available, it grows quadratically with the conversation, and it contains whatever the user typed — so cost and privacy exposure both scale with the sessions I most want to keep. A hash plus token count always, full text on a sample and on every failure."
          }
        ]
      },
      {
        level: "advanced",
        q: "How would you detect an agent that is looping but succeeding?",
        strong: "A strong answer rejects the recursion limit and gives the group-by.",
        answer: [
          {
            t: "p",
            text: "By counting distinct tool-and-arguments pairs per run and comparing against the total number of calls."
          },
          {
            t: "p",
            text: "The recursion limit is no help, which is the part worth being explicit about. A loop that is re-deriving the same next step is making legitimate progress by the graph's reckoning, and the default limit is 10007 supersteps — so a loop making two calls a turn has an extremely long way to go, and at roughly a cent a call that is over a hundred dollars of spend before anything stops it."
          },
          {
            t: "p",
            text: "I measured a trajectory with six calls over two distinct pairs. The run finished, answered, and nothing in it was an error. The only signal was the repetition."
          },
          {
            t: "p",
            text: "So the ratio of distinct pairs to total calls is near 1.0 for a healthy run and falls as a loop develops. It needs no labels, no gold answer and no model call — it is a group-by over traces I am already producing, which is why I would add it before any labelled evaluation exists."
          },
          {
            t: "p",
            text: "The one prerequisite is logging tool arguments, not just tool names. Without the arguments you cannot distinguish a legitimate second lookup of a different order from the same lookup repeated. And the attempt number has to be there too, or retries read as duplicates and the metric is unusable."
          }
        ]
      },
      {
        level: "advanced",
        q: "Would you use a hosted tracing product or build your own?",
        strong: "A strong answer takes the hosted tree and adds the attributes.",
        answer: [
          {
            t: "p",
            text: "Hosted for the span tree, and I would still have to add most of what makes it useful — so the real answer is both, with a clear division."
          },
          {
            t: "p",
            text: "What a hosted product gives you well is the tree itself: nesting, timing, and a UI for walking it. Building that is real work and it is not the interesting work — I collected a tree from callbacks to understand the shape, and a two-model-call run was nine spans nested three deep, which is already awkward to read in a terminal."
          },
          {
            t: "p",
            text: "What it does not give you is the attributes, because they are specific to how my graph is built. The thread id, the checkpoint id, the node name, the tool arguments, the finish reason, and the retry attempt number all have to be attached deliberately."
          },
          {
            t: "p",
            text: "The attempt number is the one I would check first in any setup, hosted or not, because its absence corrupts data quietly. A node can run three times inside one successful run, so without it p99 latency and cost per run are both wrong and a duplicate-call detector fires on retries that were working as configured."
          },
          {
            t: "p",
            text: "I would also want the derived metrics computed outside whatever the product offers — particularly distinct tool-and-arguments pairs against total calls, which is the only signal for a loop that is succeeding. That is a group-by, and it is better owned by me than by a dashboard I cannot change."
          },
          {
            t: "p",
            text: "And the prompt-logging policy I would set myself regardless: a hash and token count on every span, full text on a sample and on every failure. Hosted products will happily store every prompt, which grows quadratically with conversation length and contains whatever the user typed."
          }
        ]
      }
    ]
  }
});
