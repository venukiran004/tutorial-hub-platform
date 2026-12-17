EC.receiveLesson({
  id: "12.8",
  lede: "Four failure modes, and the striking thing about all of them is that **no agent is broken**. The infinite handoff is a property of the pair (12.3). Context loss is a consequence of choosing a bounded payload. Duplicated work happens because neither agent knows the other acted. And the blame problem is the hardest: agent B's output was reasonable given what A passed it, and A's was reasonable given the question — so no single agent is wrong and the system is. **Five of the six guards are shared-state or trace concerns rather than agent concerns**, which is this module's summary: in a multi-agent system the bugs live in the gaps.",
  objectives: [
    "Name the four failure modes and the guard for each",
    "Show context loss as a payload choice rather than an accident",
    "Demonstrate the duplicated-work guard and where it fails",
    "Explain why the blame problem is the hardest",
    "State where the guards live and what that implies"
  ],
  prerequisites: ["12.3", "12.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "handoff",
      text: "Failure 1: the infinite handoff",
      sub: "A property of the pair"
    },
    {
      kind: "matrix",
      title: "Four failure modes, and no agent is broken",
      caption: "That is the striking thing about all of them. Each is a property of the **composition** — of a pair, of a payload choice, of there being no shared record — which is why the instrumentation belongs on the gaps rather than on the agents.",
      cols: ["whose fault", "what detects it"],
      rows: ["an infinite handoff", "context loss", "duplicated work", "nobody to blame"],
      cells: [
        [
          { text: "the PAIR (12.3)", tone: "crit" },
          { text: "a hop budget + the handoff graph", tone: "good" }
        ],
        [
          { text: "the payload choice", tone: "crit" },
          { text: "provenance as structure (12.7)", tone: "good" }
        ],
        [
          { text: "no shared record", tone: "crit" },
          { text: "same tool, same args, one run", tone: "good" }
        ],
        [
          { text: "the composition", tone: "crit" },
          { text: "per-agent scores on a labelled set", tone: "good" }
        ]
      ],
      t: "diagram",
      id: "dg-12_8-01-0"
    },
    {
      t: "p",
      text: "12.3 measured it: two agents each handing to the other, bounded only by the recursion limit — and **neither agent is broken**, since each correctly declines a request outside its area."
    },
    {
      t: "p",
      text: "**Guard**: a hop budget in the **shared** state, plus an escalation node. It has to be shared because no single agent can see the other's handoffs."
    },
    {
      t: "h2",
      n: "02",
      id: "context",
      text: "Failure 2: context loss at a boundary",
      sub: "Which is a choice"
    },
    {
      kind: "trace",
      title: "Neither is wrong; the failure is choosing one without noticing",
      caption: "**“I was charged twice” became “check duplicate charge” — a reasonable summary that loses the user's own words**, which may matter for tone, for quoting back to them, or for a detail the summariser judged irrelevant. Shared state keeps everything and pays for it; a payload is bounded and drops whatever the first agent did not think to include. **Guard: pass the conversation id with the payload, so the receiver can fetch rather than hope.**",
      left: "channel",
      codeW: 160,
      vars: ["what B received", "the original wording"],
      steps: [
        { code: "shared state", state: ["2 messages", "kept"], tone: "good", note: "and paid for" },
        {
          code: "a task payload",
          state: ["'check duplicate charge'", "gone"],
          changed: [0, 1],
          tone: "crit"
        },
        {
          code: "payload + conversation id",
          state: ["bounded, and fetchable", "retrievable"],
          changed: [0, 1],
          tone: "good"
        }
      ],
      t: "diagram",
      id: "dg-12_8-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Shared state against a task payload (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.types import Send

class S(MessagesState):
    payload: str
    work_done: Annotated[list[str], operator.add]
    trace: Annotated[list[str], operator.add]

def front(s):
    return {
        "messages": [AIMessage("transferring", name="front")],
        "payload": "check duplicate charge",
    }

def by_list(s):
    return {"trace": [f"shared list: {[m.content for m in s['messages']]}"]}

def by_task(s):
    return {"trace": [f"payload:     {s['payload']!r}"]}

start = {"messages": [HumanMessage("I was charged twice, on 3 May")]}
for receiver in (by_list, by_task):
    g = (
        StateGraph(S)
        .add_sequence([("front", front), ("billing", receiver)])
        .add_edge(START, "front")
    )
    print(g.compile().invoke(start)["trace"][0])`,
      out: `shared list: ['I was charged twice, on 3 May', 'transferring']
payload:     'check duplicate charge'`,
      caption: "Neither is wrong. But with the payload the date is gone."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The failure is choosing one without noticing",
      body: [
        {
          t: "p",
          text: "Shared state keeps everything and pays for it; a payload is bounded and drops whatever the first agent did not think to include. *“I was charged twice”* became *“check duplicate charge”*, which is a reasonable summary that loses the user's own words — and those words may matter for tone, for a quote back to them, or for a detail the summariser judged irrelevant."
        },
        {
          t: "p",
          text: "**Guard**: pass the conversation **id** with a task payload, so the receiving agent can fetch what it needs rather than hoping it was sent (12.7)."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "duplicate",
      text: "Failure 3: duplicated work",
      sub: "And where the guard fails"
    },
    {
      kind: "flow",
      title: "Check-then-act cannot work when the check and the act are the same step",
      caption: "The work-done key worked here — **searches performed: 1**, because the writer checked before acting. It only works **with shared state**: with a task payload each agent is blind to the others' work unless the payload says so. **And in a parallel fan-out it does not work at all, because 8.6's superstep means both workers read the same snapshot, so neither sees the other's claim.** So deduplication in a fan-out belongs in the **orchestrator, before the fan-out**.",
      cols: 3,
      nodes: [
        { id: "k", label: "A work-done key in shared state", sub: "searches performed: 1", tone: "good" },
        { id: "p", label: "With a task payload: blind", sub: "unless the payload says so", tone: "warn" },
        { id: "s", label: "In a fan-out: the same snapshot", sub: "8.6's superstep", tone: "crit" },
        {
          id: "n",
          label: "So neither worker sees the other's claim",
          sub: "check and act in one step",
          tone: "crit"
        },
        { id: "o", label: "Dedupe in the orchestrator", sub: "before the fan-out (12.5)", tone: "good" }
      ],
      edges: [["k", "p"], ["p", "s"], ["s", "n"], ["n", "o"]],
      t: "diagram",
      id: "dg-12_8-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A work-done key, in sequence and in parallel (executed)",
      code: `searches = []

def searching(name):
    def node(s):
        if "search" in s["work_done"]:
            return {"trace": [f"{name}: reusing the search"]}
        searches.append(name)
        return {"work_done": ["search"], "trace": [f"{name}: searched"]}

    return node

seq = (
    StateGraph(S)
    .add_sequence(
        [("researcher", searching("researcher")), ("writer", searching("writer"))]
    )
    .add_edge(START, "researcher")
)
print(
    "in sequence:", seq.compile().invoke(start)["trace"], "->", len(searches), "search"
)
searches.clear()
par = StateGraph(S)
for n in ("researcher", "writer"):
    par.add_node(n, searching(n))
    par.add_edge(START, n)
print(
    "in parallel:",
    par.compile().invoke(start)["trace"],
    "->",
    len(searches),
    "searches",
)`,
      out: `in sequence: ['researcher: searched', 'writer: reusing the search'] -> 1 search
in parallel: ['researcher: searched', 'writer: searched'] -> 2 searches`,
      caption: "In sequence the check works. In the same superstep both read the old state, and both search."
    },
    {
      t: "p",
      text: "**Guard**: a *what has been done* key in the shared state that agents check before acting. Which only works **with shared state** — with a task payload, each agent is blind to the others' work unless the payload says so."
    },
    {
      t: "callout",
      kind: "warn",
      title: "And in a parallel fan-out it does not work at all",
      body: [
        {
          t: "p",
          text: "8.6's superstep means both workers read the **same snapshot**, so neither sees the other's claim. A check-then-act pattern cannot work when the check and the act happen in the same step."
        },
        {
          t: "p",
          text: "So deduplication in a fan-out has to be in the **orchestrator**, before the fan-out — which is 12.5's point again: the decision needs a view only that node has."
        }
      ]
    },
    { t: "h2", n: "04", id: "blame", text: "Failure 4: the blame problem", sub: "The hardest one" },
    {
      kind: "flow",
      title: "No single agent is wrong, and there is no message to point at",
      caption: "Attribution via `name` is only half of it. **The harder version: B's output was reasonable given what A passed it, and A's output was reasonable given the question — so no agent is wrong and the system is.** The only thing that helps is **recording the handoffs with their reasons, so the chain of “why did you give it that” is reconstructable** — 8.8's argument for `Command` carrying the reason, and 5.7's auditability principle once more.",
      cols: 3,
      nodes: [
        {
          id: "a",
          label: "A was reasonable, given the question",
          sub: "review finds nothing",
          tone: "good"
        },
        {
          id: "b",
          label: "B was reasonable, given A's handoff",
          sub: "review finds nothing",
          tone: "good"
        },
        {
          id: "n",
          label: "So the system is wrong and nobody is",
          sub: "no message to point at",
          tone: "crit"
        },
        {
          id: "h",
          label: "Record handoffs WITH their reasons",
          sub: "8.8's Command argument",
          tone: "violet"
        },
        {
          id: "c",
          label: "Then 'why did you give it that' is answerable",
          sub: "5.7's auditability",
          tone: "good"
        }
      ],
      edges: [["a", "n"], ["b", "n"], ["n", "h"], ["h", "c"]],
      t: "diagram",
      id: "dg-12_8-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "A record of every handoff (executed)",
      code: `class Handoff(TypedDict):
    frm: str
    to: str
    reason: str
    passed: str

log: list[Handoff] = [
    {
        "frm": "user",
        "to": "research",
        "reason": "needs facts",
        "passed": "What is the API limit?",
    },
    {
        "frm": "research",
        "to": "writer",
        "reason": "3 sources found",
        "passed": "S1: 100/min (current plan). S2: 60/min (plan ended 2024). S3: 100/min",
    },
    {
        "frm": "writer",
        "to": "user",
        "reason": "answer ready",
        "passed": "The limit is 60 requests per minute.",
    },
]

def carried(log, text):
    return [f"{h['frm']} -> {h['to']}" for h in log if text in h["passed"]]

print("'60' was passed on in:        ", carried(log, "60"))
print("'plan ended' was passed on in:", carried(log, "plan ended"))`,
      out: `'60' was passed on in:         ['research -> writer', 'writer -> user']
'plan ended' was passed on in: ['research -> writer']`,
      caption: "The record shows where it went wrong: the writer received the warning *plan ended* and did not pass it on."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Attribution is only half of it",
      body: [
        {
          t: "p",
          text: "The harder version: agent B's output was reasonable **given what A passed it**, and A's output was reasonable **given the question**. So no single agent is wrong and the system is — and there is no message to point at."
        },
        {
          t: "p",
          text: "That is the genuinely hard failure mode of multi-agent systems. The only thing that helps is recording the **handoffs with their reasons**, so the chain of *“why did you give it that”* is reconstructable — which is 8.8's argument for `Command` carrying the reason, and 5.7's auditability principle once more."
        }
      ]
    },
    { t: "h2", n: "05", id: "guards", text: "The guards, collected", sub: "And where they live" },
    {
      kind: "trace",
      title: "Six failures, and the right-hand column is the content",
      caption: "**Two of the six can only live in shared state**, because no agent and no payload can see what they need — the hop count and what has already been done are both properties of the system. **One lives on every message** (`name`), one in the handoff payload (the conversation id), and two are 11.8's guards arriving unchanged. Note there is no row whose answer is *“write a better prompt”*.",
      left: "failure",
      codeW: 170,
      vars: ["guard", "where it has to live"],
      steps: [
        { code: "infinite handoff", state: ["a hop budget + escalation", "shared state"], tone: "crit" },
        {
          code: "duplicated work",
          state: ["a work-done key", "shared state, or the orchestrator"],
          changed: [0, 1],
          tone: "crit"
        },
        {
          code: "context loss",
          state: ["pass the conversation id", "the handoff payload"],
          changed: [0, 1],
          tone: "warn"
        },
        {
          code: "the blame problem",
          state: ["name + recorded handoffs", "every message"],
          changed: [0, 1],
          tone: "warn"
        },
        {
          code: "a bad worker name",
          state: ["a default branch (11.2)", "every router"],
          changed: [0, 1],
          tone: "good"
        },
        {
          code: "never finishing",
          state: ["a turn budget + give-up", "the supervisor"],
          changed: [0, 1],
          tone: "good"
        }
      ],
      t: "diagram",
      id: "dg-12_8-05-4"
    },
    {
      t: "table",
      head: ["failure", "guard", "where"],
      rows: [
        ["infinite handoff", "a hop budget + escalation", "**shared state**"],
        ["context loss", "pass the conversation id", "the handoff payload"],
        ["duplicated work", "a work-done key", "**shared state**, or the orchestrator"],
        ["the blame problem", "`name` + recorded handoffs", "**every message**"],
        ["a bad worker name", "a default branch (11.2)", "every router"],
        ["never finishing", "a turn budget + give-up", "the supervisor"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "The bugs live in the gaps",
      body: [
        {
          t: "p",
          text: "Five of the six are **shared-state or trace** concerns rather than agent concerns. Which is the summary of this whole module: in a multi-agent system the failures are properties of the system, and the gaps are where nobody is looking because no single agent owns them."
        },
        {
          t: "p",
          text: "It is also 12.1's warning realised. *“Each agent is simpler”* is true, and the complexity moved to exactly the place with no owner — so the guards have to be designed deliberately rather than emerging from any individual agent being well written."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build the four failures and their guards",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Build a small research desk that cannot fall into the failures of this lesson: no task is done twice, every fact carries its source and its status, outdated facts do not reach the answer, and every handoff is recorded."
        }
      ],
      requirements: [
        "A duplicate task in the plan runs once",
        "Facts are structured: text, status, author",
        "An outdated fact does not appear in the answer",
        "Every handoff is stored with its reason"
      ],
      hint: "Remove duplicates in the orchestrator. In a fan-out no worker can see what its siblings do.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# all guards in one small desk: known work, attribution, provenance, and a filter at
# the end
class Desk(TypedDict, total=False):
    question: str
    facts: Annotated[
        dict, operator.or_
    ]  # name -> {"text", "by", "status"}: provenance travels with the fact
    handoffs: Annotated[list[dict], operator.add]
    claims: Annotated[dict, operator.or_]  # task -> owner, decided before the fan-out
    answer: str

def orchestrate(s):
    wanted = ["limits", "prices", "limits"]  # a plan with a duplicate
    claims = {t: f"worker-{i}" for i, t in enumerate(dict.fromkeys(wanted))}
    return {
        "claims": claims,
        "handoffs": [
            {"frm": "orchestrator", "to": w, "reason": t} for t, w in claims.items()
        ],
    }

def fan(s):
    return [Send("worker", {"task": t, "me": w}) for t, w in s["claims"].items()]

SOURCES = {
    "limits": [("100 per minute", "current"), ("60 per minute", "outdated")],
    "prices": [("9 euros", "current")],
}

def worker(t):
    return {
        "facts": {
            f"{t['task']}-{i}": {"text": x, "status": st, "by": t["me"]}
            for i, (x, st) in enumerate(SOURCES[t["task"]])
        }
    }

def write(s):
    good = {k: f for k, f in s["facts"].items() if f["status"] == "current"}
    return {
        "answer": "; ".join(
            f"{f['text']} [{k}, {f['by']}]" for k, f in sorted(good.items())
        )
    }

g = StateGraph(Desk)
g.add_node("orchestrate", orchestrate)
g.add_node("worker", worker)
g.add_node("write", write)
g.add_edge(START, "orchestrate")
g.add_conditional_edges("orchestrate", fan, ["worker"])
g.add_edge("worker", "write")
out = g.compile().invoke({"question": "limits and prices?"})
print("handoffs:", [(h["to"], h["reason"]) for h in out["handoffs"]])
print("facts kept:", len(out["facts"]), "| answer:", out["answer"])
assert "60" not in out["answer"] and len(out["claims"]) == 2`,
        out: `handoffs: [('worker-0', 'limits'), ('worker-1', 'prices')]
facts kept: 3 | answer: 100 per minute [limits-0, worker-0]; 9 euros [prices-0, worker-1]`,
        notes: [
          {
            t: "p",
            text: "The duplicate is removed **before** the fan-out. Workers in one superstep cannot see each other."
          },
          {
            t: "p",
            text: "The status is a field, not a phrase in a text. So the writer can filter outdated facts in code."
          },
          {
            t: "p",
            text: "Each part of the answer names its source and its worker. Now *who said that?* has an answer."
          },
          {
            t: "p",
            text: "All guards live in the shared state or in the orchestrator, none of them in a single agent."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the answer that nobody got wrong",
      body: [
        {
          t: "p",
          text: "A research agent is asked about a product's rate limits and returns three sources, one of which describes a deprecated plan. A writing agent composes an answer from all three and quotes the deprecated limit. A reviewer asks which agent made the mistake."
        },
        {
          t: "p",
          text: "Neither did. The researcher was asked for sources about rate limits and returned sources about rate limits, including a historical one — a reasonable retrieval. The writer was given three sources and synthesised them — a reasonable composition. The error is that nothing in the handoff carried *“this one is deprecated”*, and no agent was responsible for noticing."
        },
        {
          t: "p",
          text: "The guards that help are the module's: `name` so the sources are attributable, provenance carried as structured state rather than prose (12.7), and the handoff recorded with its reason. But the deeper lesson is that this failure has **no owner by construction** — which is the strongest available argument for 12.1's default of one agent, where the same mistake would at least be one component's to make."
        }
      ]
    }
  ],
  takeaways: [
    "**Four failure modes, and in all of them no agent is broken.**",
    "**The infinite handoff is a property of the pair** — guard with a hop budget in shared state.",
    "**Context loss is a choice**: shared state keeps everything, a payload drops the unanticipated.",
    "**‘I was charged twice’ became ‘check duplicate charge’** — reasonable, and the user's words are gone.",
    "**Guard: pass the conversation id**, so the receiver can fetch rather than hope.",
    "**A work-done key prevented a duplicate search**, and only works with shared state.",
    "**It fails entirely in a parallel fan-out** — both workers read the same snapshot (8.6).",
    "**So fan-out deduplication belongs in the orchestrator**, before the fan-out.",
    "**Without `name`, the blame question's answer is ‘unknown’.**",
    "**And attribution is only half of it.**",
    "**The harder version: every agent was reasonable given its input**, so the system is wrong and no agent is.",
    "**Record handoffs with their reasons**, so ‘why did you give it that’ is reconstructable (8.8).",
    "**Five of the six guards are shared-state or trace concerns**, not agent concerns.",
    "**In a multi-agent system the bugs live in the gaps**, where no agent owns them.",
    "**Which is the strongest argument for 12.1's default of one agent.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What do all four multi-agent failure modes have in common?",
        options: [
          "They are all caused by weak prompts",
          "No single agent is broken in any of them",
          "They occur only with more than three agents",
          "The recursion limit catches all of them"
        ],
        answer: 1,
        why: "A mutual handoff loop involves two agents each correctly declining a request outside its area. Duplicated work involves two agents each doing a reasonable retrieval. The blame problem involves agents whose outputs were each reasonable given their inputs. So reviewing any single agent finds nothing, which is why the guards must be designed at the system level rather than emerging from well-written agents."
      },
      {
        stem: "Why does a work-done key fail to prevent duplication in a parallel fan-out?",
        options: [
          "Reducers overwrite the claimed key each time",
          "Both read one snapshot, so neither sees a claim",
          "The key is not serialisable between workers",
          "Workers cannot read shared state at all"
        ],
        answer: 1,
        why: "A superstep reads a consistent snapshot before any node writes, so a worker checking whether the work has been claimed sees the state as it was before its sibling claimed it. The check and the act are in the same step. Deduplication therefore has to happen in the orchestrator before the fan-out, which is the only place with a view of all the pieces."
      },
      {
        stem: "A researcher returned a deprecated source and a writer quoted it. Which agent was wrong?",
        options: [
          "The researcher, for returning an old document",
          "Neither; the handoff never carried the warning",
          "The writer, for not verifying its sources",
          "Both of them, equally"
        ],
        answer: 1,
        why: "The researcher was asked for sources about rate limits and returned sources about rate limits; the writer was given three sources and synthesised them. The error is that the handoff carried no provenance and no agent was responsible for noticing. This failure has no owner by construction, which is the strongest argument for preferring a single agent where possible."
      },
      {
        stem: "Where do most multi-agent guards live?",
        options: [
          "In each agent's own prompt",
          "In the shared state or the trace",
          "In the supervisor's routing function",
          "In recursion limits and retry policies"
        ],
        answer: 1,
        why: "A hop budget and a work-done key are shared state; name and recorded handoffs are trace concerns; a default branch belongs to every router and a turn budget to the supervisor. Only the last two sit inside a component. That distribution is the module's summary: the failures are properties of the system, so the guards are too."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Multi-agent failure modes",
    questions: [
      {
        level: "core",
        q: "What are the characteristic failures of a multi-agent system?",
        strong: "A strong answer notes no agent is broken in any of them.",
        answer: [
          {
            t: "p",
            text: "Four, and what they have in common is more interesting than the list: in every one of them, no individual agent is broken."
          },
          {
            t: "p",
            text: "The infinite handoff — two agents each correctly declining a request outside its area, bounded only by the recursion limit. Context loss at a boundary, where a task payload drops what the sender did not anticipate needing. Duplicated work, where two agents each do a reasonable retrieval because neither knows the other did. And the blame problem."
          },
          {
            t: "p",
            text: "So reviewing any single agent finds nothing wrong, which is why these are hard. The guards have to be designed at the system level rather than emerging from well-written agents."
          },
          {
            t: "p",
            text: "And the guards reflect that. A hop budget and a work-done key live in the shared state, because no agent can see the others' actions. Attribution and recorded handoffs are trace concerns. Five of the six guards worth having are not agent concerns at all."
          }
        ]
      },
      {
        level: "advanced",
        q: "What is the hardest multi-agent failure to debug?",
        strong: "A strong answer describes the no-owner failure concretely.",
        answer: [
          {
            t: "p",
            text: "The one where every agent was reasonable and the system was wrong — because there is no message to point at."
          },
          {
            t: "p",
            text: "The concrete shape: a research agent is asked for sources about rate limits and returns three, one describing a deprecated plan. A writing agent is given three sources and synthesises them, quoting the deprecated limit. Ask which agent made the mistake and the honest answer is neither. The researcher retrieved what it was asked for. The writer composed from what it was given."
          },
          {
            t: "p",
            text: "The error is that nothing in the handoff carried 'this one is deprecated', and no agent was responsible for noticing. The failure has no owner by construction."
          },
          {
            t: "p",
            text: "Attribution helps and is not sufficient. Setting the name field makes 'which agent said that' answerable, which is necessary — without it the history is undifferentiated assistant turns. But it does not help when the answer is 'all of them, correctly'."
          },
          {
            t: "p",
            text: "What actually helps is recording the handoffs with their reasons, so the chain of why each agent gave the next one what it did is reconstructable. And carrying provenance as structured state rather than prose, so the deprecation is a field rather than something a reader has to infer."
          },
          {
            t: "p",
            text: "Though honestly, this failure mode is the strongest argument for preferring a single agent where one will do — because then the same mistake is at least one component's to make."
          }
        ]
      },
      {
        level: "core",
        q: "What would you monitor on a multi-agent system?",
        strong: "A strong answer instruments the gaps rather than the agents.",
        answer: [
          {
            t: "p",
            text: "The gaps, because that is where the failures are — and most of what I would want is about handoffs rather than about any agent."
          },
          {
            t: "p",
            text: "The handoff graph: which agent handed to which, how often, with the reason. That makes a mutual handoff loop visible as a class rather than as individual timeouts, and it shows up a request type that bounces — which is usually a product ambiguity about who owns something."
          },
          {
            t: "p",
            text: "Hop count per request as a distribution, not a mean, since the tail is where the loops are. And which exit fired: answered, hop budget exhausted, escalated to a human. Without that, an escalation path firing constantly is invisible."
          },
          {
            t: "p",
            text: "Coordination calls as a fraction of total model calls, which is the number that tells me whether the multi-agent structure is earning its keep. I measured a supervisor arrangement at five calls against three for one agent, so that ratio is a standing question rather than a one-off."
          },
          {
            t: "p",
            text: "Duplicated work — the same tool called with the same arguments twice in one request — which is cheap to detect from traces and otherwise invisible."
          },
          {
            t: "p",
            text: "And per-agent quality against a labelled set, so when an output is wrong I can tell whether one agent degraded or the composition did. That is the only measurement that helps with the blame problem."
          }
        ]
      }
    ]
  }
});
