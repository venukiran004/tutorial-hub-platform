EC.receiveLesson({
  id: "10.7",
  lede: "The dict form — a node reading `config[\"configurable\"].get(\"model\")` — still works, and `config_schema` is now **deprecated in LangGraph V1.0** in favour of `context_schema`. The V1 form is better in three specific ways: the context is its own `invoke(state, context={...})` argument rather than buried alongside `thread_id`, the node reads **typed attributes** off `runtime.context`, and the defaults live once on a dataclass instead of being repeated at every `.get()` call site. And there are **three** cases, not two: omitting `context` entirely leaves `runtime.context` as **`None`**, so a node reading an attribute raises `AttributeError` rather than quietly getting defaults — which, for once in this course, is the loud failure.",
  objectives: [
    "Read per-invocation configuration from a node",
    "Use context_schema and a typed Runtime instead of the deprecated config_schema",
    "Say what else Runtime exposes",
    "Draw the line between context and state",
    "Explain what happens when context is omitted"
  ],
  prerequisites: ["8.4", "9.6"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "old",
      text: "The dict form",
      sub: "Works, and config_schema is deprecated"
    },
    {
      kind: "matrix",
      title: "config_schema is deprecated; context_schema is better in three ways",
      caption: "The dict form — a node reading `config[“configurable”].get(“model”)` — still works. The typed form fails **loudly** instead: a missing field raises an `AttributeError` at the access rather than returning `None` and flowing onward.",
      cols: ["the dict form", "Runtime[Ctx]"],
      rows: ["a missing field", "discoverability", "type checking"],
      cells: [
        [
          { text: "returns None, flows on", tone: "crit" },
          { text: "AttributeError at the access", tone: "good" }
        ],
        [
          { text: "read every node to find out", tone: "warn" },
          { text: "one dataclass declares it", tone: "good" }
        ],
        [{ text: "none", tone: "warn" }, { text: "static", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-10_7-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "A node taking a RunnableConfig (executed)",
      code: `import operator, warnings
from dataclasses import dataclass
from typing import Annotated, Literal, TypedDict
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph
from langgraph.runtime import Runtime
from pydantic import BaseModel, ConfigDict

class S(TypedDict):
    out: Annotated[list[str], operator.add]

def one(node, schema=None, saver=None):
    return (
        StateGraph(S, context_schema=schema)
        .add_node("n", node)
        .add_edge(START, "n")
        .compile(checkpointer=saver)
    )

def old_node(state, config: RunnableConfig):
    c = config["configurable"]
    return {"out": [f"model={c.get('model', 'default')}"]}

for c in ({}, {"model": "fast"}, {"modle": "careful"}):
    print(c, one(old_node).invoke({"out": []}, {"configurable": c})["out"])

with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    StateGraph(S, config_schema=dict)
print(w[0].category.__name__)`,
      out: `{} ['model=default']
{'model': 'fast'} ['model=fast']
{'modle': 'careful'} ['model=default']
LangGraphDeprecatedSinceV10`,
      caption: "The third call misspells the key and gets the default, without a word. Declaring the keys with `config_schema=` is deprecated."
    },
    {
      t: "p",
      text: "Declaring the dials with `config_schema=` used to be the fix, and in this version that emits `LangGraphDeprecatedSinceV10: config_schema is deprecated … Please use context_schema instead. Deprecated in LangGraph V1.0 to be removed in V2.0.`"
    },
    { t: "h2", n: "02", id: "new", text: "The V1 form", sub: "A typed context and a Runtime" },
    {
      kind: "flow",
      title: "The third change is the one that fixes a real bug",
      caption: "Its own argument and typed attributes are both readability. **The defaults living once on the dataclass is the quiet win: with the dict form, a default spelled differently in two nodes is two behaviours and no error** — one node's `.get(\"tone\", \"brief\")` against another's `.get(\"tone\", \"neutral\")` is a bug that nothing reports and that no test catches unless it asserts on tone in both nodes.",
      cols: 3,
      nodes: [
        { id: "a", label: "Its own invoke() argument", sub: "not inside the config dict", tone: "good" },
        { id: "t", label: "Typed attributes: c.model", sub: "not c.get('model')", tone: "good" },
        { id: "d", label: "Defaults live once, on the dataclass", sub: "the quiet win", tone: "violet" },
        { id: "b", label: "The dict form repeats them per call site", sub: "every .get()", tone: "warn" },
        {
          id: "f",
          label: "Two spellings = two behaviours, no error",
          sub: "and no test catches it",
          tone: "crit"
        }
      ],
      edges: [["a", "t"], ["t", "d"], ["d", "b"], ["b", "f"]],
      t: "diagram",
      id: "dg-10_7-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A dataclass and runtime.context (executed)",
      code: `@dataclass
class Ctx:
    model: str = "default"
    tone: str = "neutral"

def node(state, runtime: Runtime[Ctx]):
    c = runtime.context
    return {"out": [f"model={c.model} tone={c.tone}"]}

app = one(node, Ctx)
print(app.invoke({"out": []}, context={})["out"])
print(app.invoke({"out": []}, context={"model": "fast"})["out"])
print(app.invoke({"out": []}, context=Ctx(tone="brief"))["out"])`,
      out: `['model=default tone=neutral']
['model=fast tone=neutral']
['model=default tone=brief']`,
      caption: "`invoke(state, context={…})` — its own argument."
    },
    {
      t: "callout",
      kind: "good",
      title: "Three things changed and all three matter",
      body: [
        {
          t: "p",
          text: "**One.** The context is passed as its own argument rather than buried inside a config dict alongside `thread_id` and callbacks — so your dials and the framework's plumbing are no longer the same namespace."
        },
        { t: "p", text: "**Two.** The node reads typed attributes, `c.model`, not `c.get(\"model\")`." },
        {
          t: "p",
          text: "**Three.** The defaults live on the dataclass, in one place, instead of being repeated at every call site. That third one is the quiet win: with the dict form, a default spelled differently in two nodes is two behaviours and no error."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "runtime",
      text: "Runtime is the accessor for everything ambient",
      sub: "Not just context"
    },
    {
      kind: "layers",
      title: "Four ambient things, previously reached for by different means",
      caption: "The store was a closure or a global, the stream writer was passed in, and the previous return had no equivalent. **Runtime unifies them into one accessor — which also makes the node testable with a constructed `Runtime` rather than a fully wired graph**, because a node that asks the runtime for its store has no hidden dependency to stand up.",
      items: [
        { label: "runtime.context", sub: "the typed per-invocation dials", tone: "violet", side: "typed" },
        { label: "runtime.store", sub: "long-term memory (9.6)", tone: "good", side: "was a global" },
        {
          label: "runtime.stream_writer",
          sub: "custom stream output (10.3)",
          tone: "good",
          side: "was passed in"
        },
        { label: "runtime.previous", sub: "the previous return (10.8)", tone: "accent", side: "new" },
        {
          label: "So: one accessor, no hidden deps",
          sub: "construct a Runtime and test the node",
          tone: "teal",
          side: "testable"
        }
      ],
      t: "diagram",
      id: "dg-10_7-03-2"
    },
    {
      t: "dl",
      items: [
        ["`runtime.context`", "the typed per-invocation configuration"],
        ["`runtime.store`", "the long-term memory store (9.6)"],
        ["`runtime.stream_writer`", "custom stream output (10.3)"],
        ["`runtime.previous`", "the previous return, for the functional API (10.8)"]
      ]
    },
    {
      t: "p",
      text: "So a node that needs the store no longer takes it as a closure or a global — it asks the runtime. Which makes the node testable with a constructed `Runtime` rather than needing a fully wired graph, and it unifies three things earlier modules reached for by different means."
    },
    { t: "h2", n: "04", id: "line", text: "Context against state", sub: "The line" },
    {
      kind: "flow",
      title: "One question decides it, and 9.4 agrees with the answer",
      caption: "**\"Would a node ever want to change this?\"** — yes means state, no means context. The cost points the same way: **state is stored with every thread, and by some savers in every checkpoint (9.4), so a feature flag kept there is written again and again for no reason.** Secrets belong in neither; a per-request object ends up in logs and traces.",
      cols: 3,
      nodes: [
        { id: "q", label: "Would a node ever change this?", sub: "the whole test", tone: "violet" },
        { id: "y", label: "Yes: it is state", sub: "nodes read and write it", tone: "accent" },
        { id: "n", label: "No: it is context", sub: "the caller sets it", tone: "good" },
        {
          id: "c",
          label: "9.4: state is written to storage",
          sub: "a flag, written forever",
          tone: "warn"
        },
        { id: "s", label: "Secrets: neither", sub: "they end up in logs and traces", tone: "crit" }
      ],
      edges: [["q", "y"], ["q", "n"], ["y", "c"], ["n", "s"]],
      t: "diagram",
      id: "dg-10_7-04-3"
    },
    {
      t: "table",
      head: ["context", "state"],
      rows: [
        ["the **caller** sets it", "**nodes** write it"],
        ["nodes read it, never write it", "nodes read and write"],
        ["not persisted in checkpoints", "persisted every superstep (9.4)"],
        ["not part of the data flow", "**is** the data flow"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Would a node ever want to change this?",
      body: [
        {
          t: "p",
          text: "If yes it is state. If it is a dial the caller sets and nobody inside touches — a model name, a user id, a feature flag — it is context."
        },
        {
          t: "p",
          text: "The cost points the same way: state is stored with every thread (9.4). A feature flag kept there is written for no reason, and an old thread keeps the old value after you changed it."
        }
      ]
    },
    {
      t: "p",
      text: "What belongs in context: which model and temperature, the user and tenant ids for 9.6's namespace, feature flags, a request id for tracing. What does not: anything a node computes, anything that should persist across turns, and secrets — which belong in the process environment rather than a per-request object that ends up in logs and traces."
    },
    { t: "h2", n: "05", id: "omitted", text: "Three cases, not two", sub: "And the failure is loud" },
    {
      kind: "trace",
      title: "Omitted is not the same as empty, and the difference is an exception",
      caption: "Three cases rather than two. **Omitting `context` leaves `runtime.context` as `None`, so a node reading an attribute raises rather than quietly getting defaults** — which, for once in this course, is the loud failure. It matters because context is **per-invocation**: a caller that sets it at the start of a conversation and omits it afterwards gets an error from turn two, not silently different behaviour.",
      left: "how it was passed",
      codeW: 200,
      vars: ["runtime.context"],
      steps: [
        { code: "omitted entirely", state: ["None  (NoneType)"], tone: "crit" },
        { code: "context={}", state: ["Ctx('<default>', '<default>')"], changed: [0], tone: "good" },
        { code: "context={'model':'x'}", state: ["Ctx('x', '<default>')"], changed: [0], tone: "good" },
        {
          code: "then reading c.model",
          state: ["AttributeError on case 1"],
          changed: [0],
          tone: "violet",
          note: "loud, not silent"
        }
      ],
      t: "diagram",
      id: "dg-10_7-05-4"
    },
    {
      t: "code",
      lang: "python",
      title: "Omitted, empty, and populated (executed)",
      code: `def probe_node(state, runtime: Runtime[Ctx]):
    return {"out": [repr(runtime.context)]}

probe = one(probe_node, Ctx)
print("omitted:  ", probe.invoke({"out": []})["out"])
print("empty:    ", probe.invoke({"out": []}, context={})["out"])
print("populated:", probe.invoke({"out": []}, context={"model": "x"})["out"])`,
      out: `omitted:   ['None']
empty:     ["Ctx(model='default', tone='neutral')"]
populated: ["Ctx(model='x', tone='neutral')"]`,
      caption: "Omitting it is **not** the same as passing an empty dict."
    },
    {
      t: "code",
      lang: "python",
      title: "So a node reading an attribute (executed)",
      code: `chat, t = one(node, Ctx, InMemorySaver()), {"configurable": {"thread_id": "1"}}
print("turn 1:", chat.invoke({"out": []}, t, context={"model": "fast"})["out"])
try:
    chat.invoke({"out": []}, t)  # turn 2 on the same thread, context forgotten
except AttributeError as e:
    print("turn 2:", e)`,
      out: `turn 1: ['model=fast tone=neutral']
turn 2: 'NoneType' object has no attribute 'model'`,
      caption: "Loud, not silent. The context is not part of the thread."
    },
    {
      t: "callout",
      kind: "good",
      title: "Which is the opposite of most of this course's failures",
      body: [
        {
          t: "p",
          text: "Context is per-invocation, so a conversational graph must be passed its context on **every** call. A caller that sets it once at the start of a conversation and omits it later gets an error rather than silently different behaviour from turn two onward."
        },
        {
          t: "p",
          text: "Contrast 9.4's `thread_id` with no checkpointer, which is accepted and ignored, and 8.2's dropped key. Here the framework refuses — and 9.7 drew the same line: refuse when there is no sensible degraded behaviour."
        }
      ]
    },
    {
      t: "p",
      text: "If a node must tolerate a missing context, `c = runtime.context or Ctx()` makes the default explicit at the one place that reads it. And if context is **required**, letting it raise is correct — the error names the attribute, which is enough to find the caller. Either way: a setting that should survive a turn belongs in the state, and one that should survive the conversation belongs in the store (9.6)."
    },
    {
      t: "h2",
      n: "06",
      id: "filters",
      text: "A wrong name is refused, a wrong value only with Pydantic",
      sub: "8.4's pattern again"
    },
    {
      kind: "flow",
      title: "What the schema checks depends on its type",
      caption: "A **dataclass** refuses a name it does not know, because its constructor does, but it accepts any value. A **Pydantic model** checks the values, and ignores unknown names unless you set `extra=\"forbid\"`. A **TypedDict** checks nothing. So for context that comes from outside, use a Pydantic model with `extra=\"forbid\"`.",
      cols: 3,
      nodes: [
        { id: "u", label: "A misspelled context key", sub: "passed by the caller", tone: "accent" },
        { id: "a", label: "A dataclass refuses it", sub: "8.4's pattern again", tone: "warn" },
        { id: "m", label: "So a misspelled key gets the default", sub: "with no error", tone: "crit" },
        { id: "v", label: "The value is at the read site", sub: "types and discoverability", tone: "good" },
        {
          id: "e",
          label: "Enforcement is a separate decision",
          sub: "Pydantic, or check in the caller",
          tone: "good"
        }
      ],
      edges: [["u", "a"], ["a", "m"], ["m", "v"], ["v", "e"]],
      t: "diagram",
      id: "dg-10_7-06-5"
    },
    {
      t: "code",
      lang: "python",
      title: "Wrong names and wrong values, three schemas (executed)",
      code: `class Loose(TypedDict, total=False):
    model: str

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model: Literal["fast", "careful"] = "fast"

def show(state, runtime: Runtime):
    return {"out": [str(runtime.context)]}

for schema in (Loose, Ctx, Strict):
    for context in ({"modle": "careful"}, {"model": "carefull"}):
        try:
            result = (
                "accepted "
                + one(show, schema).invoke({"out": []}, context=context)["out"][0]
            )
        except Exception as e:
            result = "REFUSED  " + type(e).__name__
        print(f"{schema.__name__:7} {context!s:22} {result}")`,
      out: `Loose   {'modle': 'careful'}   accepted {'modle': 'careful'}
Loose   {'model': 'carefull'}  accepted {'model': 'carefull'}
Ctx     {'modle': 'careful'}   REFUSED  TypeError
Ctx     {'model': 'carefull'}  accepted Ctx(model='carefull', tone='neutral')
Strict  {'modle': 'careful'}   REFUSED  ValidationError
Strict  {'model': 'carefull'}  REFUSED  ValidationError`,
      caption: "Only the Pydantic model with `extra=\"forbid\"` finds both mistakes."
    },
    {
      t: "p",
      text: "So like 8.4's input schema, the declaration documents and shapes rather than rejects. The value is discoverability and types at the read site, not enforcement at the boundary — and if you want enforcement, that is a Pydantic context schema or a check in the caller."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Reading config with a dictionary lookup and a silent default",
      body: [
        {
          t: "p",
          text: "`config[\"configurable\"].get(\"model\", \"default\")` returns the default when a caller misspells the key, so a request for the careful model silently runs on the cheap one. Nothing fails; quality drops for that caller."
        },
        {
          t: "p",
          text: "Use a typed `context_schema` so the field is declared once with its default and a misspelt key is visible, and log which model actually ran on each request."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Configure a graph at runtime",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Write a node for a service with several customers. Tenant, user and model come in as **context**, preferences from the store. A missing tenant, an unknown key and an unknown model must be refused."
        }
      ],
      requirements: [
        "A Pydantic context with `extra='forbid'`",
        "The store namespace contains tenant and user",
        "No context at all gives a clear error",
        "Say why the model name is context and not state"
      ],
      hint: "A field without a default is required. `runtime.context` is `None` if the caller passed nothing.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a multi-tenant node: everything ambient comes from the runtime, and nothing has a
# silent default
from langgraph.store.memory import InMemoryStore

class Request(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    tenant: str  # required: no default
    user: str
    model: Literal["fast", "careful"] = "fast"

def reply(state, runtime: Runtime[Request]):
    c = runtime.context
    if c is None:
        raise ValueError("this graph needs a context: Request(tenant=..., user=...)")
    pref = runtime.store.get((c.tenant, c.user), "tone")
    return {
        "out": [
            f"{c.tenant}/{c.user} model={c.model} tone={pref.value['v'] if pref else 'neutral'}"
        ]
    }

store = InMemoryStore()
store.put(("acme", "ann"), "tone", {"v": "brief"})
app = (
    StateGraph(S, context_schema=Request)
    .add_node("reply", reply)
    .add_edge(START, "reply")
    .compile(store=store)
)

for context in (
    Request(tenant="acme", user="ann", model="careful"),
    {"tenant": "other", "user": "ann"},
    {"user": "ann"},
    None,
):
    try:
        print(app.invoke({"out": []}, context=context)["out"][0])
    except ValueError as e:  # a pydantic ValidationError is a ValueError
        print("refused:", str(e).splitlines()[0])`,
        out: `acme/ann model=careful tone=brief
other/ann model=fast tone=neutral
refused: 1 validation error for Request
refused: this graph needs a context: Request(tenant=..., user=...)`,
        notes: [
          {
            t: "p",
            text: "The dict form with `.get()` returns the default for a misspelled key. The typed form raises."
          },
          {
            t: "p",
            text: "`runtime` also carries `store`, `stream_writer`, `previous` and `execution_info`."
          },
          {
            t: "p",
            text: "Same user name, other tenant: no preference, because the namespace contains both."
          },
          {
            t: "p",
            text: "Required fields have no default. A missing tenant must never become somebody's data."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the model choice that reverted on turn two",
      body: [
        {
          t: "p",
          text: "A chat application lets a user pick a model. The choice is passed as context on the first request of a conversation and the handler does not pass it again on subsequent turns. With the older dict-based form, every turn after the first silently used the default model — cheaper, different, and nobody noticed for weeks."
        },
        {
          t: "p",
          text: "Context is per-invocation and is not part of the checkpointed state, so there is nothing for it to persist into. With the dict form and `.get()` defaults the fallback is silent by construction, which is why this survived."
        },
        {
          t: "p",
          text: "The typed form turns it into an immediate `AttributeError` on turn two, which is the better failure. And the real fix is to decide where the setting lives: a per-conversation choice belongs in the state so it is checkpointed with the thread, or in the store keyed by user if it should outlive the conversation. Context is for what the caller decides **per call**, and a setting the user chose once is not that."
        }
      ]
    }
  ],
  takeaways: [
    "**`config_schema` is deprecated in V1.0** in favour of `context_schema`.",
    "**The dict form still works**: a node taking a `RunnableConfig` reads `config[\"configurable\"]`.",
    "**The V1 form passes context as its own `invoke` argument**, separate from `thread_id` and callbacks.",
    "**The node reads typed attributes** off `runtime.context`, not `.get()` with inline defaults.",
    "**And the defaults live once on the dataclass** — a default spelled two ways is two behaviours, silently.",
    "**`Runtime` also exposes `store`, `stream_writer` and `previous`** — one accessor for everything ambient.",
    "**So a node asks the runtime for the store** rather than taking a closure or a global.",
    "**Context is what the caller sets; state is what nodes write.**",
    "**Only state is persisted**: a flag in the state is stored with every thread, and old threads keep the old value.",
    "**Three cases, not two**: omitted gives `None`, `context={}` gives the dataclass defaults.",
    "**So a node reading an attribute raises `AttributeError` when the caller forgets.**",
    "**Which is loud** — the opposite of 9.4's ignored `thread_id` and 8.2's dropped key.",
    "**`runtime.context or Ctx()`** makes a tolerated default explicit at the read site.",
    "**A dataclass context rejects unknown names; a Pydantic context with `extra='forbid'` also rejects wrong values.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What is the difference between omitting context and passing context={}?",
        options: [
          "Nothing; both produce the dataclass defaults",
          "Omitting gives None; {} builds the defaults",
          "Omitting raises at invoke; {} is accepted",
          "context={} is rejected as an empty schema"
        ],
        answer: 1,
        why: "There are three cases rather than two, and the distinction matters because a node reading runtime.context.model raises AttributeError on NoneType when the caller forgets entirely. That is loud rather than silent, which is unusual for this class of mistake and makes it the better of the two failure modes available."
      },
      {
        stem: "Why is the typed context form better than config['configurable'] beyond style?",
        options: [
          "It validates values at the boundary",
          "Defaults live once, so nodes cannot diverge",
          "It is persisted in every checkpoint",
          "It lets nodes write back to the context"
        ],
        answer: 1,
        why: "With .get('model', '<default>') repeated at each call site, two nodes can disagree about the default with no error anywhere. A dataclass puts the default in one place. The other two gains are that context becomes its own invoke argument rather than sharing a namespace with thread_id and callbacks, and that reads are typed attribute access."
      },
      {
        stem: "A user picks a model on turn one and it reverts to the default from turn two onward. Why?",
        options: [
          "The checkpointer does not persist configurable values",
          "Context is per call, not state, so pass it each time",
          "The context schema filtered the key out",
          "The store namespace was configured wrongly"
        ],
        answer: 1,
        why: "There is nothing for context to persist into — it is not state and the checkpointer records state. With the dict form and .get() defaults the reversion is silent; with typed context it raises. The real fix is to put a per-conversation choice in the state so it is checkpointed, or in the store keyed by user if it should outlive the conversation."
      },
      {
        stem: "What else does Runtime give a node besides the context?",
        options: [
          "The checkpointer and the compiled graph",
          "The store, stream writer and previous return",
          "The current node's name and retry count",
          "The full config dict and the thread_id"
        ],
        answer: 1,
        why: "Runtime unifies several things earlier lessons reached for by other means: the long-term memory store, the writer used for custom streaming, and the previous return value used by the functional API. The practical benefit is that a node needing the store asks for it rather than closing over a global, which makes the node testable with a constructed Runtime."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Runtime configuration",
    questions: [
      {
        level: "core",
        q: "How do you pass per-request configuration into a graph?",
        strong: "A strong answer uses the V1 context API and knows config_schema is deprecated.",
        answer: [
          {
            t: "p",
            text: "A dataclass as the context schema, and nodes taking a Runtime parameter and reading typed attributes off runtime.context."
          },
          {
            t: "p",
            text: "The older form — a node taking a RunnableConfig and reading config['configurable'] with .get() and inline defaults — still works, and config_schema for declaring those keys is deprecated in LangGraph V1.0, to be removed in V2.0."
          },
          {
            t: "p",
            text: "The new form is better in three concrete ways. The context is its own invoke argument rather than sharing a dict with thread_id and callbacks. Reads are typed attribute access. And the defaults live once on the dataclass instead of being repeated at every call site — which is the quiet one, because a default spelled differently in two nodes is two behaviours and no error."
          },
          {
            t: "p",
            text: "Runtime also exposes the store, the stream writer and the previous return value, so a node that needs long-term memory asks the runtime for it rather than closing over a global. That makes the node testable with a constructed Runtime."
          }
        ]
      },
      {
        level: "advanced",
        q: "What belongs in context rather than state, and what goes wrong?",
        strong: "A strong answer gives the test and the non-persistence trap.",
        answer: [
          {
            t: "p",
            text: "The test I use is: would a node ever want to change this? If yes it is state. If it is a dial the caller sets and nobody inside touches — a model name, a user id, a feature flag, a request id — it is context."
          },
          {
            t: "p",
            text: "There is a storage argument pointing the same way. State is persisted with every thread, so a feature flag kept there is written for no reason, and old threads keep the old value after it was changed."
          },
          {
            t: "p",
            text: "What goes wrong is that context is per-invocation and is not persisted. So a conversational graph must be passed its context on every call, and a handler that sets it once at the start of a conversation silently falls back from turn two onward — I have seen a user's model choice revert that way and go unnoticed for weeks, because .get() defaults make the fallback invisible."
          },
          {
            t: "p",
            text: "The typed form actually helps here, and it is one of the few loud failures in this area: omitting context entirely leaves runtime.context as None, so a node reading an attribute raises AttributeError rather than quietly using a default. That is the opposite of a thread_id with no checkpointer, which is accepted and ignored."
          },
          {
            t: "p",
            text: "And the real fix is placement rather than defensiveness: a per-conversation setting belongs in the state so it is checkpointed with the thread, and one that should outlive the conversation belongs in the store keyed by user."
          }
        ]
      },
      {
        level: "core",
        q: "How would you make one graph serve several tenants with different settings?",
        strong: "A strong answer splits the settings by lifetime.",
        answer: [
          {
            t: "p",
            text: "By splitting the settings according to how long each one should live, because they do not all belong in the same place."
          },
          {
            t: "p",
            text: "Per-request dials go in the context: which model, the tenant id, the user id, feature flags. Those are things the caller knows and no node should change, and the typed context schema makes them discoverable instead of a dict everyone has to read the source to understand."
          },
          {
            t: "p",
            text: "Per-conversation settings go in the state, because context is not persisted. A choice made on turn one and not re-sent on turn two is simply absent — and with the typed form that is at least a loud AttributeError rather than a silent fallback to a default."
          },
          {
            t: "p",
            text: "Per-tenant configuration that outlives conversations goes in the store, keyed by a namespace that starts with the tenant — which also gives per-tenant deletion as a prefix operation rather than a scan."
          },
          {
            t: "p",
            text: "The thing I would be strict about is deriving the tenant id server-side from the authenticated session and never from the request body, for exactly the reason the thread_id has to be derived that way: it is the only boundary, and nothing validates it."
          },
          {
            t: "p",
            text: "And I would keep secrets out of all three. They belong in the process environment, not in a per-request object that ends up in logs and traces."
          }
        ]
      }
    ]
  }
});
