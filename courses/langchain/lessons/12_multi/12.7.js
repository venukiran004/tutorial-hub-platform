EC.receiveLesson({
  id: "12.7",
  lede: "Three options, in increasing isolation: **shared state**, where every agent reads and writes one message list; **filtered state**, where each agent receives a constructed view; and **message passing**, necessary once they are separate services. Measured: with shared state, agent B received the human's message *and* A's output — context for free, and A's working notes in B's prompt. With `Send`, the worker saw `keys=['piece']` and **not** the parent's `secret`. And the attribution problem is sharp: without the `name` field a later agent sees a sequence of assistant turns with no idea which agent produced which, which makes 12.8's blame question unanswerable.",
  objectives: [
    "Compare the three channels by isolation",
    "Show what shared state gives an agent and what it costs",
    "Use Send as an isolation boundary between agents",
    "Explain the attribution problem and its fix",
    "Decide what the payload is once agents are separate services"
  ],
  prerequisites: ["12.2", "10.2", "10.9"],
  blocks: [
    { t: "h2", n: "01", id: "three", text: "Three options", sub: "In increasing isolation" },
    {
      kind: "layers",
      title: "Three options, in increasing isolation",
      caption: "The question each one answers is what a downstream agent can **tell apart**. In a shared message list a retrieved quotation and a hedged guess have the same form — both are assistant turns — so provenance has to be structure rather than prose.",
      items: [
        {
          label: "shared state",
          sub: "every agent reads and writes one message list",
          tone: "warn",
          side: "no isolation"
        },
        {
          label: "filtered state",
          sub: "each agent receives a constructed view",
          tone: "good",
          side: "some"
        },
        {
          label: "message passing",
          sub: "necessary once they are separate services",
          tone: "accent",
          side: "full"
        }
      ],
      t: "diagram",
      id: "dg-12_7-01-0"
    },
    {
      t: "dl",
      items: [
        [
          "**shared state**",
          "Every agent reads and writes one message list. Simplest, and every agent's output is in every later agent's prompt whether relevant or not."
        ],
        [
          "**filtered state**",
          "Each agent receives a constructed view — 10.2's `Send`, which gives a worker exactly what you passed and nothing else."
        ],
        [
          "**message passing**",
          "Agents exchange explicit payloads and share no state. Necessary once they are separate services."
        ]
      ]
    },
    { t: "h2", n: "02", id: "shared", text: "Shared state", sub: "Context for free, and paid for" },
    {
      kind: "trace",
      title: "B received the human's message and A's output, with nobody designing a payload",
      caption: "Both halves of the trade are real. **The benefit is context for free — B knows what was asked and what A found, and no interface had to be written** — which is why shared state is the right default inside one graph. **The cost is that A's working notes are in B's prompt and B pays for them**, and 12.2 noted it compounds across a supervisor loop, since every worker's output reaches every later worker.",
      left: "what B's prompt held",
      codeW: 190,
      vars: ["origin", "B asked for it?", "B pays for it?"],
      steps: [
        { code: "HumanMessage", state: ["the user", "yes", "yes"], tone: "good" },
        {
          code: "A's output",
          state: ["agent A", "no", "yes"],
          changed: [0, 1],
          tone: "warn",
          note: "context for free"
        },
        {
          code: "in a supervisor loop",
          state: ["every earlier worker", "no", "every turn"],
          changed: [0, 2],
          tone: "crit"
        }
      ],
      t: "diagram",
      id: "dg-12_7-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "What B saw (executed)",
      code: `import json, operator
from typing import Annotated, TypedDict
from langchain_core.messages import (
    AIMessage,
    HumanMessage,
    messages_from_dict,
    messages_to_dict,
)
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.types import Send
from fake import FakeChatModel

a_model, b_model = FakeChatModel(["found 3 sources"]), FakeChatModel(["summarised"])

def node(name, model):
    return lambda s: {
        "messages": [AIMessage(model.invoke(s["messages"]).content, name=name)]
    }

g = (
    StateGraph(MessagesState)
    .add_sequence([("a", node("a", a_model)), ("b", node("b", b_model))])
    .add_edge(START, "a")
)
out = g.compile().invoke({"messages": [HumanMessage("task")]})
print("b received:", [(m.name or m.type, m.content) for m in b_model.seen[0]])`,
      out: "b received: [('human', 'task'), ('a', 'found 3 sources')]",
      caption: "B received the human's message **and** A's output."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "Both halves are real",
      body: [
        {
          t: "p",
          text: "The benefit is context for free: B knows what the human asked and what A found, without anyone designing a payload. That is why shared state is the right default inside one graph."
        },
        {
          t: "p",
          text: "The cost is that A's working notes are in B's prompt and B pays for them — and 12.2 noted this compounds across a supervisor loop, since every worker's output reaches every later worker."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "filtered",
      text: "Filtered state with Send",
      sub: "An isolation boundary"
    },
    {
      kind: "trace",
      title: "The worker saw one key, and not the one that mattered",
      caption: "`keys=['piece']` — **`secret` was in the parent state and did not cross.** So `Send` is the mechanism for agent-to-agent isolation **inside one graph**, and the right default when one agent's context should not reach another, **which is 12.1's second structural reason for splitting agents at all**: the isolation is the reason for the split, so it would be odd to split and then share everything anyway.",
      left: "key in the parent state",
      codeW: 170,
      vars: ["the worker saw it?"],
      steps: [
        { code: "piece", state: ["yes - sent explicitly"], tone: "good" },
        { code: "secret", state: ["no"], changed: [0], tone: "good", note: "the isolation" },
        { code: "so Send is the boundary", state: ["inside one graph"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-12_7-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "What the worker received (executed)",
      code: `class S(TypedDict, total=False):
    secret: str
    seen: Annotated[list[str], operator.add]
g = StateGraph(S).add_node("worker", lambda t: {"seen": [str(sorted(t))]})
g.add_conditional_edges(START, lambda s: [Send("worker", {"piece": "p1"})], ["worker"])
print(g.compile().invoke({"secret": "x"})["seen"])`,
      out: "[\"['piece']\"]",
      caption: "**Not** `secret`, which was in the parent state."
    },
    {
      t: "p",
      text: "So `Send` is the mechanism for agent-to-agent isolation **inside one graph**, and it is the right default when one agent's context should not reach another — which is 12.1's second structural reason for splitting agents at all."
    },
    {
      t: "h2",
      n: "04",
      id: "attribution",
      text: "The attribution problem",
      sub: "And its one-field fix"
    },
    {
      kind: "trace",
      title: "One field, and two separate things depend on it",
      caption: "**An agent cannot weigh information it cannot attribute: a claim from the retrieval agent and a guess from the summarising agent should not carry equal authority, and without `name` they are both just assistant turns.** The second reason is 12.8's: when the output is wrong, *“which agent said that”* has to be answerable from the history. **Nothing in the runtime sets `name`**, so it is a deliberate choice every agent has to make.",
      left: "message",
      codeW: 170,
      vars: ["name", "attributable?", "weighable?"],
      steps: [
        { code: "HumanMessage('task')", state: ["None", "yes - it is human", "yes"], tone: "good" },
        {
          code: "AIMessage('found 3 sources')",
          state: ["'a'", "yes", "yes - retrieval"],
          changed: [0, 2],
          tone: "good"
        },
        {
          code: "AIMessage('summarised')",
          state: ["'b'", "yes", "yes - a summary"],
          changed: [2],
          tone: "good"
        },
        {
          code: "the same two, unnamed",
          state: ["None", "no", "equal authority"],
          changed: [0, 1, 2],
          tone: "crit",
          note: "nothing sets it for you"
        }
      ],
      t: "diagram",
      id: "dg-12_7-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "With and without the name field (executed)",
      code: `for m in out["messages"]:
    print(f"name={m.name!s:5} {m.type:6} {m.content}")

def for_model(
    messages,
):  # not every provider forwards the name, so write it into the text
    return [
        (
            m.model_copy(update={"content": f"[{m.name}] {m.content}"})
            if m.type == "ai" and m.name
            else m
        )
        for m in messages
    ]

print([m.content for m in for_model(out["messages"])])`,
      out: `name=None  human  task
name=a     ai     found 3 sources
name=b     ai     summarised
['task', '[a] found 3 sources', '[b] summarised']`,
      caption: "Without `name`, those two AI messages are indistinguishable. The name is for your logs; to be sure that the **model** sees it, put it into the text."
    },
    {
      t: "code",
      lang: "python",
      title: "A task payload that crosses the wire (executed)",
      code: `from pydantic import BaseModel, ConfigDict, ValidationError

class Task(BaseModel):
    model_config = ConfigDict(extra="forbid")
    conversation_id: str  # the way back to the full history
    goal: str
    quotes: list[str] = []  # the user's own words, not a summary
    reason: str  # why this agent was chosen

wire = Task(
    conversation_id="c-17",
    goal="check for a duplicate charge",
    quotes=["I was charged twice"],
    reason="billing question",
).model_dump_json()
print(wire)
print("read back:", Task.model_validate_json(wire).goal)
try:
    Task.model_validate_json('{"goal": "x"}')
except ValidationError as e:
    print("refused, missing:", [x["loc"][0] for x in e.errors()])

history = json.dumps(messages_to_dict(out["messages"]))  # messages can travel as well
print(
    "whole history:",
    len(history),
    "characters, against",
    len(wire),
    "| restored:",
    len(messages_from_dict(json.loads(history))),
    "messages",
)`,
      out: `{"conversation_id":"c-17","goal":"check for a duplicate charge","quotes":["I was charged twice"],"reason":"billing question"}
read back: check for a duplicate charge
refused, missing: ['conversation_id', 'reason']
whole history: 673 characters, against 125 | restored: 3 messages`,
      caption: "A schema at the border: a missing field is an error on the receiving side and not a strange answer later."
    },
    {
      t: "callout",
      kind: "insight",
      title: "It matters for two different reasons",
      body: [
        {
          t: "p",
          text: "An agent cannot **weigh** information it cannot attribute. A claim from the retrieval agent and a guess from the summarising agent should not carry equal authority, and without `name` they are both just assistant turns."
        },
        {
          t: "p",
          text: "And 12.8's blame problem is unanswerable without it: when the output is wrong, *“which agent said that”* has to be answerable from the history. Nothing in the runtime sets `name`, so it is a deliberate choice every agent has to make."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "services",
      text: "Once they are separate services",
      sub: "10.9's three concerns, unchanged"
    },
    {
      kind: "flow",
      title: "10.9's three concerns, and then one design question",
      caption: "Across a service boundary the payload must be JSON-able — **a LangChain message object is; a graph's full state with reducers is not** — there is a hop per handoff, and the peer can crash, which 10.9 measured as **an empty line rather than an error.** Then the real question: **the whole conversation is simple and grows without bound and crosses the wire every hop; a task-specific payload is bounded and leaves the receiver without context it might need.**",
      cols: 3,
      nodes: [
        {
          id: "s",
          label: "A message object serialises",
          sub: "state with reducers does not",
          tone: "warn"
        },
        { id: "l", label: "A hop per handoff", sub: "on every handoff", tone: "warn" },
        { id: "f", label: "A crash returns an empty line", sub: "10.9 measured it", tone: "crit" },
        {
          id: "w",
          label: "Payload: the whole conversation",
          sub: "simple, unbounded, every hop",
          tone: "accent"
        },
        { id: "t", label: "Payload: task-specific", sub: "bounded, and missing context", tone: "accent" }
      ],
      edges: [["s", "l"], ["l", "f"], ["f", "w"], ["f", "t"]],
      t: "diagram",
      id: "dg-12_7-05-4"
    },
    {
      t: "table",
      head: ["concern", "here"],
      rows: [
        [
          "serialisation",
          "the payload must be JSON-able. A LangChain message object is; a graph's full state with reducers is not."
        ],
        ["latency", "a hop per handoff, on every handoff"],
        [
          "failure",
          "the other agent can be absent, slow, or crash mid-call — and 10.9 measured a crash returning an **empty line** rather than an error"
        ]
      ]
    },
    {
      t: "p",
      text: "So the design question becomes what the payload **is**, and there are two options:"
    },
    {
      t: "table",
      head: ["payload", "property"],
      rows: [
        ["the whole conversation", "simple, and it grows without bound and crosses the wire every hop"],
        ["a task-specific payload", "bounded, and the receiving agent lacks context it might need"]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "The second is almost always right",
      body: [
        {
          t: "p",
          text: "And it makes 12.8's context loss a **design decision** rather than an accident — you choose what to drop instead of discovering what was missing."
        },
        {
          t: "p",
          text: "The refinement that makes it workable is to send the **conversation id** alongside the task payload, so the receiving agent can fetch history if it needs it. That keeps the wire small and makes the context *available* rather than copied."
        }
      ]
    },
    { t: "h2", n: "06", id: "recommend", text: "The practical recommendation", sub: "Two settings" },
    {
      kind: "layers",
      title: "Three choices inside a graph, two across services, and one that is not optional",
      caption: "The last row is the one that applies either way: **record the handoff itself — who handed to whom and why.** That is the trace 12.8's blame problem needs, and the reason 8.8 argued for `Command` carrying the reason **with** the destination rather than leaving it to be reconstructed from state afterwards. Across services, the conversation **id** is what lets a bounded payload stay bounded without blinding the receiver.",
      items: [
        {
          label: "Shared state for the conversation",
          sub: "context for free, inside one graph",
          tone: "good",
          side: "in-graph"
        },
        {
          label: "Send for anything a worker should not see",
          sub: "the isolation boundary",
          tone: "good",
          side: "in-graph"
        },
        { label: "name on every message", sub: "so attribution survives", tone: "good", side: "in-graph" },
        {
          label: "An explicit task payload with a schema",
          sub: "bounded and declared",
          tone: "accent",
          side: "services"
        },
        {
          label: "Plus the conversation id",
          sub: "so the receiver can fetch history",
          tone: "accent",
          side: "services"
        },
        {
          label: "Record the handoff itself",
          sub: "who, to whom, and why",
          tone: "violet",
          side: "always"
        }
      ],
      t: "diagram",
      id: "dg-12_7-06-5"
    },
    {
      t: "p",
      text: "**Inside one graph**: shared state for the conversation, `Send` for anything a worker should not see, and `name` on every message so attribution survives."
    },
    {
      t: "p",
      text: "**Across services**: an explicit task payload with a schema, plus the conversation id so the receiving side can fetch history. And whichever you choose, **record the handoff itself** — who handed to whom and why, which is the trace 12.8 needs and the reason 8.8 argued for `Command` carrying the reason with the destination."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Compare the three channels",
      difficulty: "advanced",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Send the same handoff through four channels: the shared list, a filtered list, a short payload, and a payload with quotes. For each one, find out what the receiver knows, what it should not know, and how long it is."
        }
      ],
      requirements: [
        "Compare four channels in one table",
        "One fact that a short payload loses",
        "One internal note that must not be passed on",
        "The conversation id lets the receiver fetch more"
      ],
      hint: "Search the text that arrives for the fact and for the note.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the same handoff through four channels: what arrives, what it costs, what is lost
HISTORY = [
    HumanMessage("I was charged twice on 3 May, card ending 4711"),
    AIMessage("Let me look.", name="front"),
    AIMessage("internal: customer looks annoyed", name="front"),
]

def shared(h):
    return h

def filtered(h):
    return [m for m in h if not m.content.startswith("internal")]

def payload(h):
    return [
        HumanMessage(
            json.dumps(
                {"goal": "check for a duplicate charge", "conversation_id": "c-17"}
            )
        )
    ]

def quoted(h):
    return [
        HumanMessage(
            json.dumps(
                {
                    "goal": "check for a duplicate charge",
                    "quotes": [h[0].content],
                    "conversation_id": "c-17",
                }
            )
        )
    ]

print(f"{'channel':9} characters  date known  internal note leaked")
for f in (shared, filtered, payload, quoted):
    text = " ".join(m.content for m in f(HISTORY))
    print(
        f"{f.__name__:9} {len(text):10}  {str('3 May' in text):10}  {'annoyed' in text}"
    )

store = {"c-17": HISTORY}  # what the conversation id is good for

def fetch(conversation_id, pattern):
    return [m.content for m in store[conversation_id] if pattern in m.content]

print("fetched on demand:", fetch("c-17", "May"))`,
        out: `channel   characters  date known  internal note leaked
shared            92  True        True
filtered          59  True        False
payload           67  False       False
quoted           129  True        False
fetched on demand: ['I was charged twice on 3 May, card ending 4711']`,
        notes: [
          { t: "p", text: "Shared state gives everything, also what should not leave the front desk." },
          {
            t: "p",
            text: "A short payload loses the date. Nobody decided that; it was simply not mentioned."
          },
          {
            t: "p",
            text: "Quoting the user's words keeps the facts at a small price, and the id makes the rest available."
          },
          { t: "p", text: "Inside one graph, start with shared state. Between services, use a schema." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the agent that trusted a guess",
      body: [
        {
          t: "p",
          text: "A research agent retrieves sources and a writing agent composes the answer, sharing one message list. The writer occasionally states something the retriever had explicitly flagged as uncertain, presenting it as established fact."
        },
        {
          t: "p",
          text: "The messages carry no `name`, so from the writer's perspective the history is a sequence of assistant turns — a retrieved quotation and a hedged speculation look identical in form. It cannot weigh what it cannot attribute, so it treats both as prior context of equal standing."
        },
        {
          t: "p",
          text: "Setting `name` on each agent's messages is the minimum fix and lets the writer's prompt distinguish sources from working notes. The stronger version is to stop using the shared list as the channel for findings: pass retrieved sources as a structured state key with their provenance, and keep the message list for the conversation. That makes the distinction structural rather than something the writer has to infer from text — which is 5.7's citation argument applied between agents instead of between a model and a corpus."
        }
      ]
    },
    {
      t: "h2",
      n: "07",
      id: "a2a",
      text: "When the other agent is not yours",
      sub: "What A2A standardises, and what it does not"
    },
    {
      kind: "compare",
      title: "A capability you invoke, or a correspondent you delegate to",
      caption: "**The two are described as competitors and are not.** A tool server has no goals: it offers functions, you call them, and it never comes back with a question. Another agent reasons, may refuse, may need something from you, and owns its own tools — which is why the unit of work has to be a task rather than a return value. **A system of any size uses both**, and the useful habit is asking which of these two things you are talking to before choosing the machinery.",
      columns: [
        {
          title: "MCP - agent to tools",
          tone: "accent",
          items: [
            "A server offers functions",
            "No goals of its own",
            "Calls return, or they error",
            "You hold the reasoning",
            "It cannot ask you anything"
          ]
        },
        {
          title: "A2A - agent to agent",
          tone: "violet",
          items: [
            "A card advertises skills",
            "It reasons, and may refuse",
            "Tasks have a lifecycle",
            "The far side holds its own tools",
            "input-required: it stopped to ask"
          ]
        }
      ],
      t: "diagram",
      id: "dg-12_7-07-7"
    },
    {
      kind: "trace",
      title: "Four questions a shared state schema never had to answer",
      caption: "**Everything in section 05 assumed you own both ends.** Once the far agent belongs to another team, each row becomes a thing someone must invent and document — and A2A is one set of answers to exactly these four. **The task lifecycle is the choice that makes the rest fall out**, and `input-required` is the state most clients forget: a remote agent is allowed to stop and ask, which a function call has no way to express.",
      left: "question",
      codeW: 180,
      vars: ["inside one graph", "across an organisation"],
      steps: [
        { code: "what can it do?", state: ["read the node", "a versioned card, fetched"], tone: "accent" },
        {
          code: "what is a long job?",
          state: ["the edge returns", "a task with a lifecycle"],
          changed: [0, 1],
          tone: "violet"
        },
        {
          code: "how do you see progress?",
          state: ["it yields", "SSE, or a push notification"],
          changed: [0, 1],
          tone: "violet"
        },
        {
          code: "who is asking?",
          state: ["everything is yours", "HTTP auth carries the caller"],
          changed: [0, 1],
          tone: "accent"
        },
        {
          code: "and it may answer",
          state: ["-", "input-required - it stopped to ask"],
          changed: [0, 1],
          tone: "crit"
        }
      ],
      t: "diagram",
      id: "dg-12_7-07-6"
    },
    {
      t: "p",
      text: "Section 05 took the agents apart into separate services and found 10.9's three concerns unchanged. It assumed one thing throughout, though: that you own both ends. **Once the agent you are calling belongs to another team — or another company — four questions arrive that a shared state schema never had to answer.**"
    },
    {
      t: "dl",
      items: [
        [
          "How do you know what it can do?",
          "With one codebase, you read the node. Across an organisation, a capability description has to be fetched rather than assumed, and it has to be versioned, because the thing you integrated against will change without telling you."
        ],
        [
          "What does a long job look like?",
          "A supervisor edge returns when the node returns. A request to someone else's agent may take four minutes, need a human in the middle, or fail halfway — so the unit of work has to be a task with states rather than a call with a return value."
        ],
        [
          "How do you see progress?",
          "An in-process agent streams by yielding. Across a boundary, progress has to be a transport concern: server-sent events while the caller waits, or a callback when it cannot."
        ],
        [
          "Who is asking?",
          "Shared state carries no identity because everything in it is already yours. A remote call has a caller, and the remote agent's answer should depend on who that is."
        ]
      ]
    },
    {
      t: "p",
      text: "**A2A — the agent-to-agent protocol — is one set of answers to exactly those four.** An agent publishes a card at a well-known path describing its skills and its endpoint; work is submitted as a task that moves through a lifecycle rather than a function that returns; progress streams over SSE or arrives by push notification; and the call carries ordinary HTTP authentication, so identity is the transport's problem and not the message's."
    },
    {
      t: "code",
      lang: "text",
      title: "the shape of it, without the library",
      code: `GET https://billing.example.com/.well-known/agent-card.json
  -> { name, description, url, version,
       skills: [ { id, name, description, examples } ],
       capabilities: { streaming: true, pushNotifications: true } }

POST https://billing.example.com/   (JSON-RPC)
  -> message/send        submit work, get a task id back
     message/stream      the same, with SSE updates as it progresses
     tasks/get           poll a task by id
     tasks/cancel        ask it to stop

task state:  submitted -> working -> completed
                              |----> input-required  (it needs something from you)
                              |----> failed / canceled`,
      caption: "The card is discovery and the task is the unit of work — those two choices are what make the rest fall out. **Note `input-required`:** a remote agent is allowed to stop and ask, which a function call has no way to express, and which is the state most clients forget to handle."
    },
    {
      t: "p",
      text: "The distinction worth being precise about is against MCP, because the two are described as competitors and are not. **MCP connects an agent to tools and data** — a server offers functions, your agent calls them, and the server has no goals of its own. **A2A connects an agent to another agent** — the far side reasons, may refuse, may come back with a question, and owns its own tools. One is a capability you invoke, the other is a correspondent you delegate to, and a system of any size ends up using both."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "Whether you need a protocol at all",
      body: [
        {
          t: "p",
          text: "For agents inside one graph, you do not: shared state and a supervisor edge are simpler and the whole of module 12 is about making that work. For agents in two services **you own**, section 05's answer still stands — an HTTP endpoint and a schema you both import is less machinery than a protocol, and you can change both ends on the same afternoon. **The protocol earns its place at the organisational boundary**, where discovery must be dynamic because you cannot redeploy the other side, and where the long-running task and the standard error shapes are things you would otherwise have to invent and document yourself."
        },
        {
          t: "p",
          text: "The failure mode to avoid is adopting it inside a single team because it sounds like the future. Every failure mode in 12.8 gets harder across a process boundary, not easier, and none of them is solved by the wire format."
        }
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "A remote agent is an untrusted input twice over",
      body: [
        {
          t: "p",
          text: "Its card is text that goes into your prompt, and its answers are text that goes into your state. Both come from a process you do not run, and a compromised or merely careless agent on the other end is placing content directly into your model's context. **Treat a fetched card the way you treat a fetched document** — as data, delimited, never as instructions — and keep the policy that decides what your side is allowed to do in your own code, where the far side cannot argue with it."
        }
      ]
    }
  ],
  takeaways: [
    "**Three channels in increasing isolation**: shared state, `Send`-filtered state, message passing.",
    "**Shared state gave B the human's message and A's output** — context for free.",
    "**And A's working notes are in B's prompt**, paid for again, compounding across a loop.",
    "**`Send` gave the worker `keys=['piece']` and not `secret`.**",
    "**So `Send` is the isolation boundary inside one graph**, enforcing 12.1's second reason.",
    "**Without `name`, two agents' messages are indistinguishable**, and the runtime does not set it.",
    "**It matters twice**: weighing information, and answering 12.8's blame question.",
    "**An agent cannot weigh information it cannot attribute.**",
    "**Across services, 10.9's three concerns apply**: serialisation, a hop per handoff, and silent crashes.",
    "**A whole-conversation payload is simple and grows without bound.**",
    "**A task payload is bounded and drops what the sender did not think to include.**",
    "**Send a task payload plus the conversation id**, making context available rather than copied.",
    "**Which turns context loss into a design decision** rather than an accident.",
    "**Record the handoff itself** — who handed to whom and why (8.8).",
    "**Pass findings as structured state with provenance**, not as prose in a shared list."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A worker fanned out with Send from a state containing a `secret` key received which keys?",
        options: [
          "All the parent's keys plus the Send payload",
          "Only the keys the Send passed — the worker saw keys=['piece']",
          "The parent's keys, filtered by the worker's schema",
          "An empty state; the payload arrives as an argument"
        ],
        answer: 1,
        why: "The second argument to Send is the worker's whole state, so nothing from the parent leaks in. That makes Send the mechanism for agent-to-agent isolation inside one graph, and it enforces a boundary rather than requesting one — which matters when the reason for splitting agents was that one agent's context should not reach another."
      },
      {
        stem: "Why does the `name` field on agent messages matter in two distinct ways?",
        options: [
          "For routing and for checkpointing",
          "For attribution by agents and by people",
          "For token counting and for trimming",
          "For deduplication and for ordering"
        ],
        answer: 1,
        why: "Without attribution, a retrieved quotation and a hedged speculation appear identically as assistant turns, so a later agent treats them as equally authoritative. And when the final output is wrong, assigning it to a step requires knowing which agent produced which message. Nothing in the runtime sets name, so each agent must set it deliberately."
      },
      {
        stem: "Once agents are separate services, what should the handoff payload be?",
        options: [
          "The whole conversation, so nothing is lost",
          "A task payload plus the conversation id",
          "Only the task payload, kept minimal",
          "The full graph state including reducers"
        ],
        answer: 1,
        why: "A whole-conversation payload grows without bound and crosses the wire on every hop. A bare task payload is bounded but drops whatever the sender did not anticipate needing. Including the conversation id lets the receiver fetch history when required, which keeps the wire small and turns context loss into a design decision rather than an accident."
      },
      {
        stem: "A writing agent presents a retriever's flagged uncertainty as established fact. What is the structural fix?",
        options: [
          "Tell the writer to be more careful in its prompt",
          "Pass findings as structured state with provenance",
          "Give the writer its own retrieval tool",
          "Run the writer twice and compare the outputs"
        ],
        answer: 1,
        why: "In a shared message list a quotation and a speculation have the same form, so the writer has to infer the distinction from text. Carrying findings in a structured key with their provenance makes the difference available rather than inferred — the same argument citations make between a model and a corpus, applied between two agents. Setting name is the minimum; this is the robust version."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Agent-to-agent communication",
    questions: [
      {
        level: "core",
        q: "What do agents actually pass each other?",
        strong: "A strong answer gives three options ordered by isolation.",
        answer: [
          {
            t: "p",
            text: "Three options, and I would order them by isolation. Shared state, where every agent reads and writes one message list. Filtered state, where each agent gets a constructed view. And message passing with no shared state, which becomes necessary once they are separate services."
          },
          {
            t: "p",
            text: "Inside one graph, shared state is the right default. I measured it: the second agent received the human's message and the first agent's output without anyone designing a payload. The cost is that the first agent's working notes are in the second's prompt, and that compounds across a supervisor loop because every worker's output reaches every later worker."
          },
          {
            t: "p",
            text: "Where one agent's context should not reach another, Send is the mechanism. I fanned out from a state containing a secret key and the worker saw only the key I passed — so it enforces the boundary rather than requesting it, which matters if the reason for splitting the agents was isolation in the first place."
          },
          {
            t: "p",
            text: "And whichever channel I use, I would set the name field on every message. Without it two agents' outputs are indistinguishable assistant turns."
          }
        ]
      },
      {
        level: "advanced",
        q: "What changes when the agents become separate services?",
        strong: "A strong answer treats it as a payload design question.",
        answer: [
          {
            t: "p",
            text: "Shared state stops being available, so it becomes a protocol question — and the same three concerns as any out-of-process call apply: serialisation, a hop per handoff, and a wider failure set including a crash that returns nothing rather than an error."
          },
          {
            t: "p",
            text: "The serialisation constraint shapes the design immediately. A LangChain message object is JSON-able, which is convenient; a graph's full state with reducers is not. So the payload has to be something you chose."
          },
          {
            t: "p",
            text: "Then there are two options and one of them is almost always right. Sending the whole conversation is simple and grows without bound, crossing the wire on every hop. Sending a task-specific payload is bounded, and drops whatever the sender did not think to include."
          },
          {
            t: "p",
            text: "I would take the task payload plus the conversation id, so the receiving agent can fetch history if it needs it. That keeps the wire small and makes the context available rather than copied — and it converts context loss from an accident into a design decision, because you are choosing what to omit."
          },
          {
            t: "p",
            text: "And I would record the handoff itself: who handed to whom and why. That is the trace you need when the output is wrong, and it is the reason a handoff mechanism should carry its reason alongside its destination."
          }
        ]
      },
      {
        level: "core",
        q: "How would you pass retrieved documents between agents?",
        strong: "A strong answer carries provenance as structure, not prose.",
        answer: [
          {
            t: "p",
            text: "As a structured state key with provenance on each document, not as prose in the shared message list."
          },
          {
            t: "p",
            text: "The reason is that in a message list a retrieved quotation and a hedged speculation have the same form — both are assistant turns — so a downstream agent has to infer the distinction from wording. I have seen a writing agent present a researcher's flagged uncertainty as established fact for exactly that reason."
          },
          {
            t: "p",
            text: "So each document would carry its id, its source, and ideally how it was retrieved and how confident the retrieval was. Then a downstream agent can weigh them, and the final answer can cite them — which is what makes the output checkable rather than merely plausible."
          },
          {
            t: "p",
            text: "The shared message list stays for the conversation, which is what it is good at. The findings go in a key with a reducer appropriate to how they accumulate — and a deduplicating reducer is worth considering, since two agents retrieving overlapping documents is a normal occurrence."
          },
          {
            t: "p",
            text: "Across services I would send document ids and a fetch, rather than the documents themselves. That keeps the payload bounded, avoids the same text crossing the wire several times, and means every agent reads the same version rather than a copy made at handoff time."
          }
        ]
      }
    ]
  }
});
