EC.receiveLesson({
  id: "8.4",
  lede: "8.2 established that the schema is the only contract between nodes, so every key is effectively public. The consequence is concrete: a graph with a single schema returns the retry count, the debug timings and **8 KB of raw API response** to its caller, and an underscore prefix is a convention the runtime knows nothing about. `StateGraph` takes separate `input_schema` and `output_schema`, which fixes it — and the input schema turns out to be a **filter rather than a validator**: passing an internal key is accepted and ignored, not rejected. That distinction matters for the contract, because a client coded against an internal key then fails silently.",
  objectives: [
    "Show what a single-schema graph exposes to its caller",
    "Apply the three-schema pattern and verify the filtering",
    "Determine whether the input schema validates or filters",
    "Name the three things the split actually buys",
    "Decide when the extra schemas are worth their cost"
  ],
  prerequisites: ["8.2"],
  blocks: [
    { t: "h2", n: "01", id: "leak", text: "What a single schema exposes", sub: "Everything" },
    {
      kind: "matrix",
      title: "Every key is effectively public",
      caption: "8.2 established that the schema is the only contract, so a single-schema graph returns its internals to the caller — measured: the retry count, the debug timings and **8 KB of raw API response**. Three schemas fix it, and the split is a design statement.",
      cols: ["single schema", "input/output/private"],
      rows: ["the answer", "retry_count", "debug_timings", "8 KB raw API response"],
      cells: [
        [{ text: "returned", tone: "good" }, { text: "returned", tone: "good" }],
        [{ text: "returned", tone: "crit" }, { text: "private", tone: "good" }],
        [{ text: "returned", tone: "crit" }, { text: "private", tone: "good" }],
        [{ text: "RETURNED", tone: "crit" }, { text: "private", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-8_4-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Five keys, one schema (executed)",
      code: `from typing import TypedDict
from langgraph.graph import END, START, StateGraph

class Leaky(TypedDict):
    question: str
    answer: str
    _raw_api_response: str
    _retry_count: int
    _debug_timings: list[str]

def work(state):
    return {
        "answer": "42",
        "_raw_api_response": "{...8 KB of JSON...}",
        "_retry_count": 2,
        "_debug_timings": ["fetch: 12ms"],
    }

g = StateGraph(Leaky)
g.add_node("work", work)
g.add_edge(START, "work")
g.add_edge("work", END)
for key, value in g.compile().invoke({"question": "what is it"}).items():
    print(f"{key:20} {value!r}")`,
      out: `question             'what is it'
answer               '42'
_raw_api_response    '{...8 KB of JSON...}'
_retry_count         2
_debug_timings       ['fetch: 12ms']`,
      caption: "The underscore prefix is a Python convention the runtime does not read."
    },
    {
      t: "p",
      text: "The caller receives the retry count, the debug timings and 8 KB of raw upstream response. Nothing is malfunctioning — the state is the return value, and every key in the schema is part of the state."
    },
    { t: "h2", n: "02", id: "three", text: "The three-schema pattern", sub: "And what each one does" },
    {
      kind: "flow",
      title: "One graph, three schemas, and the internal one is the real state",
      caption: "`StateGraph(Internal, input_schema=In, output_schema=OutS)` — **the internal schema is what nodes see, and the other two are the boundary.** A caller passes `{question}` and receives `{answer}`, and never sees `raw` or `retries` at all. Which is the mechanism behind all three of §03's benefits: the narrowing is not documentation, it is what the runtime enforces at the edges of the graph.",
      cols: 4,
      nodes: [
        { id: "i", label: "In: question", sub: "what the caller passes", tone: "accent" },
        {
          id: "n",
          label: "Internal: question, answer, raw, retries",
          sub: "what nodes see",
          tone: "violet"
        },
        { id: "o", label: "Out: answer", sub: "what the caller receives", tone: "accent" },
        { id: "e", label: "Enforced at the edges", sub: "not documented", tone: "good" }
      ],
      edges: [["i", "n"], ["n", "o"], ["o", "e"]],
      t: "diagram",
      id: "dg-8_4-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Separate input, internal and output (executed)",
      code: `class Question(TypedDict):
    question: str

class Answer(TypedDict):
    answer: str

class Internal(TypedDict):
    question: str
    answer: str
    raw: str
    retries: int

def fetch(state: Question) -> dict:  # sees only the question
    print("  fetch sees", sorted(state))
    return {"raw": "{...}", "retries": 2}

def extract(state: Internal) -> dict:
    return {"answer": "42"}

g = StateGraph(Internal, input_schema=Question, output_schema=Answer)
g.add_node("fetch", fetch)
g.add_node("extract", extract)
g.add_edge(START, "fetch")
g.add_edge("fetch", "extract")
g.add_edge("extract", END)
app = g.compile()
print(app.invoke({"question": "what is it"}))
print(app.invoke({"question": "what is it", "retries": 99}))`,
      out: `  fetch sees ['question']
{'answer': '42'}
  fetch sees ['question']
{'answer': '42'}`,
      caption: "The internal keys exist during the run and are filtered out of the result. The caller's `retries` is ignored."
    },
    {
      t: "p",
      text: "Look at `fetch`. Its parameter is annotated with `Question`, and LangGraph reads that annotation: the node **receives only those keys**. So a node can have its own small view of the state. You can also pass it as `add_node(..., input_schema=Question)`."
    },
    {
      t: "code",
      lang: "python",
      title: "A private key between two nodes (executed)",
      code: `class Private(TypedDict):
    token: str  # in no public schema

def login(state: Question) -> Private:
    return {"token": "s3cret"}

def call_api(state: Private) -> dict:
    return {"answer": f"used a token of {len(state['token'])} characters"}

g = StateGraph(Internal, input_schema=Question, output_schema=Answer)
g.add_node("login", login)
g.add_node("call_api", call_api)
g.add_edge(START, "login")
g.add_edge("login", "call_api")

from langgraph.checkpoint.memory import InMemorySaver

app2 = g.compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "1"}}
print("result:    ", app2.invoke({"question": "q"}, cfg))
print("checkpoint:", app2.get_state(cfg).values)
saved = next(iter(app2.checkpointer.list(cfg))).checkpoint["channel_values"]
print("in storage:", "token" in saved)`,
      out: `result:     {'answer': 'used a token of 6 characters'}
checkpoint: {'question': 'q', 'answer': 'used a token of 6 characters', 'token': 's3cret'}
in storage: True`,
      caption: "Hidden from the caller, and still written to the checkpoint storage. Private is not the same as secret: keep credentials out of the state."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The input schema filters, it does not validate",
      body: [
        {
          t: "p",
          text: "Passing an internal key as input is **accepted and ignored**, not rejected. So `input_schema` decides which keys reach the graph and says nothing about the others."
        },
        {
          t: "p",
          text: "Which matters for the contract: a caller who passes `retries` gets no error and no effect, so a client coded against an internal key fails **silently** rather than loudly. If you want rejection, that is Pydantic's job (8.2) — and it is a different decision from filtering, worth making explicitly."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "buys",
      text: "What the split buys",
      sub: "Three things, and none of them is neatness"
    },
    {
      kind: "layers",
      title: "Three things the split buys, and only one is about tidiness",
      caption: "**A contract**: the caller cannot depend on an internal key because they never see it, so renaming `raw` is not a breaking change — with one schema, **every internal field is part of your public API by accident.** **A smaller checkpoint**: 9.x persists the state on *every superstep*, so an 8 KB raw response is **8 KB written per step, forever** — and note the output schema does not help here, only keeping it out of `Internal` does. **A boundary**: the leaky version returns the raw upstream response to the caller, which is how internal error details reach a client.",
      items: [
        {
          label: "A contract",
          sub: "renaming an internal key stops being a breaking change",
          tone: "good"
        },
        {
          label: "A smaller checkpoint",
          sub: "8 KB in the state is 8 KB per superstep, forever",
          tone: "crit"
        },
        { label: "A boundary", sub: "upstream error details stop reaching the client", tone: "crit" }
      ],
      t: "diagram",
      id: "dg-8_4-03-2"
    },
    {
      t: "dl",
      items: [
        [
          "a contract",
          "The caller cannot depend on an internal key because they never see it — so renaming `raw` is not a breaking change. With one schema, every internal field is part of your public API by accident."
        ],
        [
          "a smaller checkpoint",
          "9.x persists the state on **every superstep**, so an 8 KB raw response in the schema is 8 KB written per step, forever. The output schema does not help here — only keeping it out of the internal schema does."
        ],
        [
          "a boundary",
          "The leaky version returns the raw upstream response to the caller, which is how internal error details and upstream identifiers reach a client. That is 5.5's filter argument applied to state rather than to documents."
        ]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The second one is the expensive one",
      body: [
        {
          t: "p",
          text: "The output schema controls what the caller sees. It does **not** reduce what gets persisted — the internal schema is what the checkpointer writes, on every superstep."
        },
        {
          t: "p",
          text: "So a large blob in the internal state is a per-step serialisation cost even with a tidy output schema, and the fix is different: keep the blob out of the state entirely — write it to storage and keep a reference — rather than hiding it from the caller."
        }
      ]
    },
    { t: "h2", n: "04", id: "cost", text: "The honest cost", sub: "And a proportionate rule" },
    {
      kind: "flow",
      title: "The honest cost: three places to change, and nothing checks they agree",
      caption: "**Three schemas for one graph is more code, and the keys have to be kept consistent by hand.** Promoting an internal key to public is **a change in two places, and nothing checks that the three agree** — so the failure mode is an output schema that declares a key the internal one no longer has, which is a silent empty field rather than an error. Worth paying when the graph has callers you do not control, and ceremony when it does not.",
      cols: 3,
      nodes: [
        { id: "t", label: "Three schemas", sub: "for one graph", tone: "accent" },
        { id: "p", label: "Promoting a key: two edits", sub: "and nothing links them", tone: "warn" },
        { id: "m", label: "A mismatch is not an error", sub: "it is a silent empty field", tone: "crit" },
        { id: "w", label: "Worth it across a boundary", sub: "callers you do not control", tone: "good" },
        { id: "c", label: "Ceremony inside one", sub: "the same rule as 8.1", tone: "teal" }
      ],
      edges: [["t", "p"], ["p", "m"], ["m", "w"], ["w", "c"]],
      t: "diagram",
      id: "dg-8_4-04-3"
    },
    {
      t: "p",
      text: "Three schemas for one graph is more code, and the keys have to be kept consistent across them by hand — promoting an internal key to public is a change in two places, and nothing checks that the three agree."
    },
    {
      t: "callout",
      kind: "good",
      title: "The trigger is an audience, not a line count",
      body: [
        {
          t: "p",
          text: "One schema while the graph is internal and small. Split input and output the moment the graph is called by code you do not own, persisted, or exposed over a network."
        },
        {
          t: "p",
          text: "That ordering matters because the cost of splitting late is low — adding an output schema does not change any node — whereas the cost of *not* splitting is that callers have already coded against your internal keys, and now you cannot rename them. The asymmetry argues for splitting at the first external caller rather than waiting for the state to get messy."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Give a graph a public surface",
      difficulty: "advanced",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Give a graph a public surface. (a) Write a contract test that fails when the input or output keys change. (b) Put a function in front of the graph that **rejects** unknown keys instead of ignoring them."
        }
      ],
      requirements: [
        "The test reads the schemas from the compiled graph",
        "An internal key in the request gives a clear error",
        "Say what the output schema does not help with"
      ],
      hint: "A compiled graph can describe itself: `app.get_input_jsonschema()`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a contract test: the public surface may change only on purpose
def surface(app):
    return {
        "input": sorted(app.get_input_jsonschema()["properties"]),
        "output": sorted(app.get_output_jsonschema()["properties"]),
    }

print(surface(app))
assert surface(app) == {"input": ["question"], "output": ["answer"]}

# and an entry point that rejects what the graph would silently ignore
from pydantic import BaseModel, ConfigDict, ValidationError

class Request(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str

def ask(data: dict) -> dict:
    return app.invoke(Request(**data).model_dump())

print(ask({"question": "what is it"}))
try:
    ask({"question": "q", "retries": 99})
except ValidationError as e:
    print("rejected:", e.errors()[0]["loc"], e.errors()[0]["msg"])`,
        out: `{'input': ['question'], 'output': ['answer']}
  fetch sees ['question']
{'answer': '42'}
rejected: ('retries',) Extra inputs are not permitted`,
        notes: [
          {
            t: "p",
            text: "`get_input_jsonschema()` and `get_output_jsonschema()` describe what callers see. A test on them turns an accidental change of the interface into a failing build."
          },
          {
            t: "p",
            text: "The input schema is a filter. If unknown keys should be an error, validate in front of the graph, as `ask` does."
          },
          {
            t: "p",
            text: "The output schema hides keys from the caller. It does not make the checkpoints smaller."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the field that could not be renamed",
      body: [
        {
          t: "p",
          text: "A graph is exposed through an internal HTTP endpoint that returns the whole state. Six months later the team wants to rename `raw` to `provider_response` and restructure it. Three downstream services are reading it."
        },
        {
          t: "p",
          text: "Those services were never given an interface — they were given the state, so every internal field became part of the API by default. The rename is now a coordinated change across four codebases for what was supposed to be an implementation detail."
        },
        {
          t: "p",
          text: "An output schema at the point the endpoint was created would have prevented it entirely, and it costs nothing: no node changes, one extra class. The generalisable rule is that the moment a graph has a caller you do not own, it needs a declared output — and a state object is not an interface, it is everything you happened to need while computing."
        }
      ]
    }
  ],
  takeaways: [
    "**A single schema returns everything to the caller** — retry counts, debug timings, raw upstream responses.",
    "**An underscore prefix is a convention the runtime does not read.**",
    "**`StateGraph(Internal, input_schema=In, output_schema=Out)`** gives the graph a public surface.",
    "**`output_schema` filters the result**; internal keys still exist during the run.",
    "**`input_schema` filters rather than validates** — an internal key is accepted and ignored.",
    "**So a client coded against an internal key fails silently**, with no error and no effect.",
    "**Rejection is Pydantic's job** (8.2) and is a separate decision from filtering.",
    "**The split buys a contract**: renaming an internal key stops being a breaking change.",
    "**It buys a boundary**: the raw upstream response stops reaching the caller (5.5, applied to state).",
    "**The output schema does NOT reduce what is persisted** — the internal schema is what gets checkpointed.",
    "**A large blob needs keeping out of the state entirely**, with a reference in its place.",
    "**The cost is three schemas kept consistent by hand**, with nothing checking that they agree.",
    "**Split at the first external caller, not at a line count** — splitting late is cheap, not splitting is not.",
    "**A state object is not an interface** — it is everything you needed while computing."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A caller passes an internal key that is not in the graph's input_schema. What happens?",
        options: [
          "A ValidationError is raised at invoke",
          "It is accepted and silently ignored",
          "It is merged into the state anyway",
          "compile() would have rejected the graph"
        ],
        answer: 1,
        why: "The input schema decides which keys reach the graph and says nothing about the others, so the extra key produces no error and no effect. That is a meaningful contract difference: a client coded against an internal key fails silently rather than loudly. If rejection is wanted, a Pydantic schema provides it, and that is a separate decision from filtering."
      },
      {
        stem: "Why does an output schema not solve the checkpoint size problem?",
        options: [
          "Checkpointers ignore schemas entirely",
          "The internal schema is what gets persisted",
          "Output schemas apply before serialisation",
          "Checkpoints store only the final state"
        ],
        answer: 1,
        why: "Persistence writes the working state each superstep, so an 8 KB blob in the internal schema costs 8 KB per step however tidy the returned result is. The fix is different in kind: keep the blob out of the state altogether, writing it to storage and holding a reference. Confusing the two leads to a tidy API with an expensive checkpoint."
      },
      {
        stem: "What is the strongest argument for splitting schemas early?",
        options: [
          "It reduces the total amount of code written",
          "Splitting later means callers already use internals",
          "The runtime performs better with small schemas",
          "Internal keys cannot be added after compiling"
        ],
        answer: 1,
        why: "Adding an output schema later requires one extra class and no node changes, so the migration itself is easy. What is not easy is the situation it leaves if you wait: downstream consumers reading the whole state have made every internal field part of your API, and renaming one becomes a coordinated change across several codebases. The asymmetry argues for splitting at the first external caller."
      },
      {
        stem: "Why does prefixing internal keys with an underscore not protect them?",
        options: [
          "The runtime strips underscores from key names",
          "The runtime ignores the convention; it is in state",
          "Underscored keys cannot be given reducers",
          "It works, but only with Pydantic schemas"
        ],
        answer: 1,
        why: "The convention signals intent to human readers and to some linters; nothing in LangGraph treats an underscored key differently. Since the state is the return value and every schema key is part of the state, an underscored field is returned to the caller exactly like any other. Enforcement requires a declared output schema."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Schema boundaries",
    questions: [
      {
        level: "core",
        q: "How do you keep internal state out of a graph's public interface?",
        strong: "A strong answer uses declared schemas and knows what each one does.",
        answer: [
          {
            t: "p",
            text: "With separate input and output schemas, passed to StateGraph alongside the internal one. The internal keys exist during the run and the output schema filters the result down to what the caller should see."
          },
          {
            t: "p",
            text: "The thing not to rely on is naming conventions. I have seen underscore-prefixed keys used for this, and the runtime does not read underscores — the key is in the schema, so it is in the state, so it is returned. I measured a single-schema graph handing its caller the retry count, debug timings and about 8 KB of raw upstream response."
          },
          {
            t: "p",
            text: "One detail worth knowing: the input schema filters rather than validates. Passing an internal key is accepted and ignored, not rejected. So a client coded against an internal field gets no error and no effect, which is a silent failure rather than a loud one. If I wanted rejection I would use a Pydantic schema, and I would treat that as a separate decision."
          },
          {
            t: "p",
            text: "I would do the split at the first caller I do not own, rather than at some size threshold. Adding an output schema later costs one class and changes no nodes; not having one means downstream services have already coded against internal fields."
          }
        ]
      },
      {
        level: "advanced",
        q: "What does a schema split actually buy, beyond tidiness?",
        strong: "A strong answer names three things and what the split does not fix.",
        answer: [
          { t: "p", text: "Three things, and one thing it notably does not fix." },
          {
            t: "p",
            text: "First, a contract. If callers never see an internal key they cannot depend on it, so renaming or restructuring it stops being a breaking change. Without that, every field you happened to need while computing is part of your API by accident — I have seen a rename of one internal field become a coordinated change across four codebases."
          },
          {
            t: "p",
            text: "Second, a security boundary. The leaky version returns the raw upstream response to the caller, which is how internal error details, stack traces and upstream identifiers reach a client. It is the same argument as filtering documents before retrieval rather than asking the model not to mention them — structural rather than a request."
          },
          {
            t: "p",
            text: "Third, checkpoint size — but only partly, and this is the one people get wrong. Persistence writes the working state on every superstep, and that is the internal schema, not the output schema. So a large blob costs you per step however tidy the returned result is."
          },
          {
            t: "p",
            text: "The fix for that is different in kind: keep the blob out of the state entirely, write it to storage and hold a reference. Hiding it from the caller does nothing for the serialisation cost, and conflating the two gets you a clean API with an expensive graph."
          }
        ]
      },
      {
        level: "core",
        q: "What would you put in a graph's state, and what would you keep out?",
        strong: "A strong answer thinks about per-superstep serialisation.",
        answer: [
          {
            t: "p",
            text: "In: what nodes need to pass to each other, and what a resumed run would need to continue. Out: anything large, and anything a node could recompute or fetch."
          },
          {
            t: "p",
            text: "The reason to be strict is persistence. A checkpointer writes the working state on every superstep, so an 8 KB raw API response in the schema is 8 KB serialised per step, for the life of the thread. A multi-turn conversation with a few of those is a surprisingly large row."
          },
          {
            t: "p",
            text: "So for anything big — a raw provider response, a document's full text, an image — I would write it to storage and keep a reference in the state. The node that needs it fetches it; the node that does not pays nothing."
          },
          {
            t: "p",
            text: "The distinction worth being clear about is that an output schema does not help with this. It controls what the caller sees, not what gets persisted — the internal schema is what the checkpointer writes. I have seen those conflated, giving a clean API over an expensive graph."
          },
          {
            t: "p",
            text: "Debug material is the other thing I would keep out, or at least out of the internal schema. Timings and retry counts are tempting to thread through state and they are per-step serialisation cost for something a trace already records better."
          }
        ]
      }
    ]
  }
});
