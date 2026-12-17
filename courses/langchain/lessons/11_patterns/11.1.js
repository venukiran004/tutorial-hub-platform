EC.receiveLesson({
  id: "11.1",
  lede: "There is a ladder from a single call to a full agent, and the rungs are not equivalent in anything except capability — each step down trades a **bound** for a **freedom**. Measured on one question: a single call is 1 model call, a single tool-calling turn is 1 (the tool output *is* the answer), a router is 1 plus a branch that does no model work, and the agent loop is **2** — a second call existing only to turn the tool result into prose. The rule is to stop at the lowest rung that works, and the test is specific: does the **sequence** of operations vary by request, or only the **choice**?",
  objectives: [
    "Describe the ladder and what each rung trades",
    "Measure the model calls at each rung on one task",
    "Recognise that a single tool-calling turn is not an agent",
    "Apply the sequence-against-choice test",
    "Explain why the mistake is asymmetric"
  ],
  prerequisites: ["9.3", "9.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "ladder",
      text: "The ladder",
      sub: "Each rung trades a bound for a freedom"
    },
    {
      kind: "timeline",
      title: "The ladder, in model calls",
      caption: "The rungs are not equivalent in anything except capability — **each step down trades a bound for a freedom**. Measured on one question, which is the comparison worth having before reaching for the top rung.",
      span: 7,
      tick: 1,
      unit: "model calls for the same question",
      lanes: [
        { label: "a single call", bars: [[0, 1, "1", "good"]] },
        { label: "a chain", bars: [[0, 2, "2", "good"]] },
        { label: "a router", bars: [[0, 2, "2 — bounded", "good"]] },
        { label: "one tool call", bars: [[0, 2, "2", "teal"]] },
        { label: "ReAct, 2 tools", bars: [[0, 3, "3", "warn"]] },
        { label: "a full agent", bars: [[0, 6.5, "unbounded", "crit"]] }
      ],
      t: "diagram",
      id: "dg-11_1-01-0"
    },
    {
      t: "table",
      head: ["rung", "model calls", "control", "can it loop?"],
      rows: [
        ["1 one call", "1", "yours", "no"],
        ["2 one call + tools", "2+", "yours", "no"],
        ["3 router", "1 + branch", "yours", "no"],
        ["4 ReAct agent", "**2..N**", "the model's", "**yes**"],
        ["5 plan-and-execute", "1 + N + …", "shared", "yes"]
      ]
    },
    {
      t: "p",
      text: "The rungs differ in capability and in what you can **predict** (9.3). A workflow's cost and latency are countable by reading the graph; an agent's are not, which is why 8.9's recursion limit exists at all."
    },
    {
      t: "h2",
      n: "02",
      id: "rung2",
      text: "Rung 2 is not an agent",
      sub: "And it covers a real class of task"
    },
    {
      kind: "flow",
      title: "One call, and the tool output is the answer",
      caption: "Worth naming as a rung because **“look this up” is a real and common requirement, and people reach for an agent loop to serve it.** The measurement is the argument: the model asked for `lookup_policy`, the tool returned the policy sentence, and that sentence **is** what the user wanted — so **returning it is the whole system**, and anything after it is a formatting decision rather than a capability.",
      cols: 3,
      nodes: [
        { id: "m", label: "The model asks for one tool", sub: "lookup_policy", tone: "accent" },
        { id: "t", label: "The tool returns the policy", sub: "a complete sentence", tone: "good" },
        { id: "a", label: "That IS the answer", sub: "1 model call", tone: "good" },
        { id: "w", label: "So returning it is the whole system", sub: "no loop to add", tone: "violet" },
        { id: "f", label: "Anything after is formatting", sub: "not capability", tone: "teal" }
      ],
      edges: [["m", "t"], ["t", "a"], ["a", "w"], ["w", "f"]],
      t: "diagram",
      id: "dg-11_1-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A single tool-calling turn (executed)",
      code: `import operator
from typing import Annotated, Literal, TypedDict
from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from fake import FakeChatModel, ask, call, show

@tool
def lookup_policy(topic: str) -> str:
    """Look up a company policy."""
    return "Refunds are available within 30 days of purchase, except for gift cards."

def rung2(question, script):
    model = FakeChatModel(script)
    reply = model.bind_tools([lookup_policy]).invoke([HumanMessage(question)])
    out = (
        lookup_policy.invoke(reply.tool_calls[0]["args"])
        if reply.tool_calls
        else reply.content
    )
    return out, len(model.seen)

print(
    rung2("What is the refund policy?", [ask(call("lookup_policy", topic="refunds"))])
)`,
      out: "('Refunds are available within 30 days of purchase, except for gift cards.', 1)",
      caption: "One call, and the tool output **is** the answer."
    },
    {
      t: "p",
      text: "Worth naming as a rung because *“look this up”* is a real and common requirement, and people reach for an agent loop to serve it. If the tool's output is what the user wants, returning it is the whole system."
    },
    {
      t: "h2",
      n: "03",
      id: "rung3",
      text: "Rung 3: the cheapest useful agency",
      sub: "One classification"
    },
    {
      kind: "flow",
      title: "The branch does no model work, which is where the cheapness comes from",
      caption: "`['classified as billing', 'billing handled it']` at **1 model call** — one classification, and the branch itself costs nothing. Which is what buys the two properties the rungs above give up: **the paths are enumerable because they are edges you wrote, and looping is not merely unlikely but structurally impossible**, because there is no edge back.",
      cols: 3,
      nodes: [
        { id: "c", label: "One classification", sub: "1 model call", tone: "good" },
        { id: "b", label: "The branch does no model work", sub: "it is an edge", tone: "good" },
        { id: "p", label: "Paths are enumerable", sub: "you wrote them", tone: "violet" },
        {
          id: "l",
          label: "Looping is structurally impossible",
          sub: "there is no edge back",
          tone: "violet"
        },
        {
          id: "r",
          label: "The cheapest useful agency",
          sub: "the model still decides something",
          tone: "teal"
        }
      ],
      edges: [["c", "b"], ["b", "p"], ["b", "l"], ["p", "r"], ["l", "r"]],
      t: "diagram",
      id: "dg-11_1-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A router (executed)",
      code: `def rung3(question, script):
    model = FakeChatModel(script)
    g = StateGraph(MessagesState)
    g.add_node("classify", lambda s: {"messages": [model.invoke(s["messages"])]})

    def route(s) -> Literal["billing", "other"]:
        return "billing" if s["messages"][-1].content == "billing" else "other"

    g.add_node(
        "billing",
        lambda s: {"messages": [("ai", lookup_policy.invoke({"topic": "refunds"}))]},
    )
    g.add_node(
        "other", lambda s: {"messages": [("ai", "A colleague will answer you.")]}
    )
    g.add_edge(START, "classify")
    g.add_conditional_edges("classify", route)
    return g.compile().invoke({"messages": [HumanMessage(question)]})["messages"][
        -1
    ].content, len(model.seen)

print(rung3("What is the refund policy?", ["billing"]))`,
      out: "('Refunds are available within 30 days of purchase, except for gift cards.', 1)",
      caption: "Paths enumerable, looping structurally impossible. A reply nobody planned for goes to `other`."
    },
    {
      t: "h2",
      n: "04",
      id: "rung4",
      text: "Rung 4: the agent, and what it costs",
      sub: "Two calls for a one-call answer"
    },
    {
      kind: "trace",
      title: "Two model calls for an answer the first tool call already had",
      caption: "The list grows to four messages and the counter reads **2** — and **the second call exists only to turn the tool result into prose.** Sometimes that is exactly what you want, because structured data does need turning into a sentence. So the question at rung 4 is **whether you are buying the loop or the phrasing**: if it is the phrasing, you are at rung 2 with a formatting step, and formatting does not need to be a loop.",
      left: "the message list",
      codeW: 230,
      vars: ["last message", "model calls"],
      steps: [
        { code: "HumanMessage", state: ["'refund policy?'", "0"], tone: "accent" },
        { code: "AIMessage(tool_calls)", state: ["lookup_policy", "1"], changed: [1], tone: "good" },
        {
          code: "ToolMessage",
          state: ["'...within 30 days...'", "1"],
          changed: [0],
          tone: "good",
          note: "the answer is here"
        },
        {
          code: "AIMessage",
          state: ["'Refunds...30 days.'", "2"],
          changed: [1],
          tone: "warn",
          note: "phrasing, not answering"
        }
      ],
      t: "diagram",
      id: "dg-11_1-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "The same question through an agent loop (executed)",
      code: `def rung4(question, script):
    model = FakeChatModel(script)
    bound = model.bind_tools([lookup_policy])
    g = StateGraph(MessagesState)
    g.add_node("agent", lambda s: {"messages": [bound.invoke(s["messages"])]})
    g.add_node("tools", ToolNode([lookup_policy]))
    g.add_edge(START, "agent")
    g.add_conditional_edges("agent", tools_condition)
    g.add_edge("tools", "agent")
    return g.compile().invoke({"messages": [HumanMessage(question)]})["messages"], len(
        model.seen
    )

messages, calls = rung4(
    "What is the refund policy?",
    [ask(call("lookup_policy", topic="refunds")), "You have 30 days to return it."],
)
show(messages)
print("model calls:", calls)`,
      out: `human   What is the refund policy?
ai      -> lookup_policy(topic='refunds')
tool    Refunds are available within 30 days of purchase, except for gift cards.
ai      You have 30 days to return it.
model calls: 2`,
      caption: "The second call turns the tool result into prose. Compare the two texts: the script dropped the exception for gift cards, which is what a real paraphrase can do too."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Two calls for the answer one tool call already had",
      body: [
        {
          t: "p",
          text: "The second model call exists to phrase the result. That is sometimes exactly what you want — a tool returning structured data needs turning into a sentence — and it is not free, and it is not the answer."
        },
        {
          t: "p",
          text: "So the question at rung 4 is whether you are buying the **loop** or the **phrasing**. If it is the phrasing, you are at rung 2 with a formatting step, and formatting does not need to be a loop."
        }
      ]
    },
    { t: "h2", n: "05", id: "rule", text: "The rule, and the test", sub: "Sequence or choice" },
    {
      kind: "flow",
      title: "Does the sequence vary, or only the choice?",
      caption: "If only the **choice** varies — the request is one of five kinds and each needs one known operation — **a conditional edge expresses it exactly**, and you are on rung 3. If the **sequence** genuinely varies, because the next action depends on what the last one returned in a way you cannot enumerate, you need rung 4. **That is the only honest justification for the loop**, and it is a claim about the task rather than about the framework.",
      cols: 3,
      nodes: [
        { id: "q", label: "Sequence, or only choice?", sub: "the whole test", tone: "violet" },
        { id: "c", label: "Choice: one of five kinds", sub: "each needs one operation", tone: "good" },
        { id: "e", label: "A conditional edge says it exactly", sub: "rung 3", tone: "good" },
        {
          id: "s",
          label: "Sequence: not enumerable",
          sub: "next depends on the last result",
          tone: "warn"
        },
        { id: "r", label: "Rung 4, honestly justified", sub: "a claim about the task", tone: "accent" }
      ],
      edges: [["q", "c"], ["c", "e"], ["q", "s"], ["s", "r"]],
      t: "diagram",
      id: "dg-11_1-05-4"
    },
    {
      t: "callout",
      kind: "mental",
      title: "Does the sequence vary, or only the choice?",
      body: [
        {
          t: "p",
          text: "If only the **choice** varies — the request is one of five kinds and each needs one known operation — you are on rung 3, and a conditional edge expresses it exactly."
        },
        {
          t: "p",
          text: "If the **sequence** genuinely varies, because the next action depends on what the last one returned in a way you cannot enumerate, you need rung 4. That is the only honest justification for the loop."
        }
      ]
    },
    {
      t: "h2",
      n: "06",
      id: "asymmetry",
      text: "Why the mistake is asymmetric",
      sub: "Which is the real argument"
    },
    {
      kind: "flow",
      title: "Guessing low costs a branch; guessing high costs you the ability to say anything",
      caption: "**A bounded pattern that nearly works is one branch away from working — the gap is visible and the fix is local.** An agent that works unpredictably is a measurement problem, a cost problem and a debugging problem **at once**, and none of those is one change away from fixed. Which is why the rule is *stop at the lowest rung that works* rather than *choose the appropriate rung*: the two errors are not the same size.",
      cols: 3,
      nodes: [
        { id: "l", label: "Guessed too low", sub: "a bounded pattern, nearly working", tone: "good" },
        { id: "b", label: "One branch away", sub: "visible gap, local fix", tone: "good" },
        { id: "h", label: "Guessed too high", sub: "an agent that works unpredictably", tone: "crit" },
        { id: "t", label: "Three problems at once", sub: "measurement, cost, debugging", tone: "crit" },
        {
          id: "r",
          label: "So: stop at the lowest rung that works",
          sub: "not 'choose the appropriate rung'",
          tone: "violet"
        }
      ],
      edges: [["l", "b"], ["h", "t"], ["b", "r"], ["t", "r"]],
      t: "diagram",
      id: "dg-11_1-06-5"
    },
    {
      t: "p",
      text: "A bounded pattern that nearly works is **one branch away** from working — the gap is visible and the fix is local. An agent that works unpredictably is a measurement problem, a cost problem and a debugging problem at once, and none of those is one change away from fixed."
    },
    {
      t: "p",
      text: "That asymmetry is why the rule is *stop at the lowest rung that works* rather than *choose the appropriate rung*. Guessing low costs you a branch; guessing high costs you the ability to say anything about the system's behaviour."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Adding an agent loop to answer what one tool call answers",
      body: [
        {
          t: "p",
          text: "When a single tool call already returns the answer, wrapping it in an agent adds a second model call whose only job is to rephrase the tool output. That doubles cost and latency and adds a chance to misstate the result."
        },
        {
          t: "p",
          text: "Return the tool's result directly, or format it with a template, when the answer is the tool output; use the loop only when the model needs to decide what to do next."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure the ladder",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Answer the same three requests on rung 2, 3 and 4 with a scripted model, and count the model calls. Then name the **lowest** rung that answers all three, and write your rule down as a function."
        }
      ],
      requirements: [
        "Count the model calls on each rung",
        "One request that no tool answers",
        "One request that needs the result of a first step",
        "The rule as a function of what varies"
      ],
      hint: "Ask for each request: does the **sequence** vary, or only the choice?",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the same three requests on three rungs: which rung is the lowest that answers all of
# them?
LOOK = ask(call("lookup_policy", topic="refunds"))
requests = {
    "refund policy?": "one lookup",
    "reset my password": "no tool fits",
    "refund policy, and is order 7 inside it?": "needs two steps",
}

print(
    "rung 2:",
    {q: rung2(q, [LOOK] if "refund" in q else ["I cannot help."])[1] for q in requests},
    "calls; the last one gets only the policy",
)
print(
    "rung 3:",
    {q: rung3(q, ["billing" if "refund" in q else "account"])[1] for q in requests},
    "calls; unknown kinds reach a person",
)
print(
    "rung 4:",
    {
        q: rung4(q, [LOOK, LOOK, "done"] if "order 7" in q else [LOOK, "done"])[1]
        for q in requests
    },
    "calls; only this one can go on after a result",
)

def choose(sequence_varies, choice_varies, needs_tool):
    """11.1 as a function."""
    if sequence_varies:
        return "agent loop"
    if choice_varies:
        return "router"
    return "one call with a tool" if needs_tool else "one call"

for case in ((False, False, True), (False, True, True), (True, True, True)):
    print(case, "->", choose(*case))`,
        out: `rung 2: {'refund policy?': 1, 'reset my password': 1, 'refund policy, and is order 7 inside it?': 1} calls; the last one gets only the policy
rung 3: {'refund policy?': 1, 'reset my password': 1, 'refund policy, and is order 7 inside it?': 1} calls; unknown kinds reach a person
rung 4: {'refund policy?': 2, 'reset my password': 2, 'refund policy, and is order 7 inside it?': 3} calls; only this one can go on after a result
(False, False, True) -> one call with a tool
(False, True, True) -> router
(True, True, True) -> agent loop`,
        notes: [
          { t: "p", text: "A single tool-calling turn is not an agent: nothing happens after the tool." },
          {
            t: "p",
            text: "The second model call of the loop buys phrasing, and phrasing can lose a detail."
          },
          {
            t: "p",
            text: "Climb one rung when a real request fails on the one below. Here only the request with two steps needs the loop."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the agent that was a lookup",
      body: [
        {
          t: "p",
          text: "A team builds an agent to answer policy questions from an internal wiki. It has one tool: a wiki search. Every request produces a tool call followed by a model call that rephrases the retrieved paragraph. Latency is two model calls and users occasionally see a rephrasing that drops a caveat from the original."
        },
        {
          t: "p",
          text: "The loop is never used — there is one tool, called once, every time. The second model call is doing formatting, and formatting is where the dropped caveat came from: the paraphrase lost information the source had."
        },
        {
          t: "p",
          text: "Returning the retrieved passage directly is rung 2, halves the latency and cost, and is **more** accurate because it does not paraphrase. If the passage needs shaping for display, that is a template or a formatting call with the original kept alongside — which is also 5.7's citation argument: the source is what makes the answer checkable, and rephrasing it away removes the thing you would verify against."
        }
      ]
    }
  ],
  takeaways: [
    "**The rungs trade a bound for a freedom** — capability for predictability.",
    "**A single call is 1 model call** and answers anything the model already knows.",
    "**A single tool-calling turn is 1 call and not an agent** — the tool output is the answer.",
    "**Which covers the whole ‘look this up’ class of task** that people build agents for.",
    "**A router is 1 call plus a branch that does no model work.**",
    "**With enumerable paths and no possibility of looping.**",
    "**The agent loop took 2 calls** for the answer one tool call already had.",
    "**The second call turns the tool result into prose** — sometimes wanted, never free.",
    "**So ask whether you are buying the loop or the phrasing.**",
    "**The test: does the sequence of operations vary, or only the choice?**",
    "**Only the choice varying is a router**, expressed exactly by a conditional edge.",
    "**The mistake is asymmetric**: a bounded pattern is one branch from working.",
    "**An unpredictable agent is a measurement, cost and debugging problem at once.**",
    "**So stop at the lowest rung that works**, rather than choosing the appropriate rung."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "An agent loop answered a question in two model calls where a single tool-calling turn needed one. What is the second call doing?",
        options: [
          "Verifying the tool's output for errors",
          "Turning the tool result into prose",
          "Deciding against calling another tool",
          "Re-reading the conversation for completeness"
        ],
        answer: 1,
        why: "The tool already produced the answer; the model's second turn phrases it. That is sometimes exactly what you want, and it means the extra call is buying formatting rather than agency. If the loop is never used — one tool, called once, every time — then you are paying an agent's cost for a formatting step that does not need to be a loop."
      },
      {
        stem: "What test decides whether you need an agent rather than a router?",
        options: [
          "Whether more than one tool is involved",
          "Whether the sequence varies, or only the choice",
          "Whether the task requires reasoning",
          "Whether the output needs to be structured"
        ],
        answer: 1,
        why: "A request resolving to one of five intents, each needing one known operation, has a varying choice and a fixed sequence — which a conditional edge expresses exactly, with one model call and no possibility of a loop. An agent is justified when the next action depends on the last result in a way you cannot enumerate in advance."
      },
      {
        stem: "Why is guessing too low on the ladder cheaper than guessing too high?",
        options: [
          "Lower rungs are easier to implement",
          "A near-working bounded pattern is one branch away",
          "Higher rungs require more infrastructure",
          "Lower rungs can be upgraded automatically"
        ],
        answer: 1,
        why: "The failure of a router is visible and local: a category it does not handle is one branch to add. The failure of an agent is diffuse — you cannot bound its cost by reading it, cannot reproduce its path reliably, and cannot say which of several interacting decisions produced a bad outcome. None of those is one change from fixed."
      },
      {
        stem: "Why is a single tool-calling turn worth naming as a distinct rung?",
        options: [
          "It is the only rung that can use tools",
          "People build agent loops just to look things up",
          "It is the cheapest way to get structured output",
          "It allows several tool calls in parallel"
        ],
        answer: 1,
        why: "If the tool's output is what the user wants, returning it is the entire system — one model call to decide what to look up, then the result. Naming the rung makes it available as a choice. Without it the ladder jumps from a single call to a loop, and the loop gets built for tasks that never iterate."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Do you need an agent?",
    questions: [
      {
        level: "core",
        q: "How do you decide how much agency a system needs?",
        strong: "A strong answer gives a ladder and a concrete test.",
        answer: [
          {
            t: "p",
            text: "I think of it as a ladder and stop at the lowest rung that works. A single call, a single tool-calling turn, a router, then an agent loop, then planning."
          },
          {
            t: "p",
            text: "The test between a router and an agent is the one I actually use: does the sequence of operations vary by request, or only the choice? If a request resolves to one of five intents and each needs one known operation, that is a router — one model call, enumerable paths, and looping is structurally impossible."
          },
          {
            t: "p",
            text: "I would also name the second rung explicitly, because people skip it. A single tool-calling turn where the tool's output is the answer is one model call and covers the whole 'look this up' class of task. I measured an agent loop taking two calls for the same question, with the second call existing to turn the tool result into prose."
          },
          {
            t: "p",
            text: "So at rung four the question is whether you are buying the loop or the phrasing. If the loop is never actually used, you are paying an agent's cost for a formatting step."
          }
        ]
      },
      {
        level: "advanced",
        q: "Why default to the simplest pattern rather than picking the right one?",
        strong: "A strong answer names the asymmetry of the two mistakes.",
        answer: [
          {
            t: "p",
            text: "Because the two mistakes are not symmetric, so 'pick the right one' is worse advice than 'start low'."
          },
          {
            t: "p",
            text: "If I guess too low, the failure is visible and local. A router that does not handle a category is one branch to add, and I can see exactly which requests fall through because the paths are enumerable."
          },
          {
            t: "p",
            text: "If I guess too high, the failure is diffuse. I cannot bound the cost by reading the code, cannot reliably reproduce the path a bad run took, and when the output is wrong I cannot say which of several interacting decisions produced it. None of that is one change from fixed — it is a measurement problem, a cost problem and a debugging problem simultaneously."
          },
          {
            t: "p",
            text: "There is also a practical asymmetry in effort. Moving up the ladder is additive: a router plus a loop is an agent. Moving down means discovering which of the agent's freedoms were load-bearing, which requires the measurements you did not have."
          },
          {
            t: "p",
            text: "So when someone asks for an agent, I ask for twenty real examples of what it must handle. Most of the time they resolve to a handful of intents with one operation each — and saying that early is worth more than knowing any individual pattern."
          }
        ]
      },
      {
        level: "core",
        q: "A product manager says competitors have an agent and we need one. How do you respond?",
        strong: "A strong answer redirects to the requirement without dismissing it.",
        answer: [
          {
            t: "p",
            text: "I would take the underlying want seriously and separate it from the implementation, because 'an agent' is usually describing an outcome rather than an architecture."
          },
          {
            t: "p",
            text: "So: what should it be able to do that the current thing cannot? Usually the answer is something like 'handle more kinds of question' or 'not need a human for simple cases', and neither of those names a pattern."
          },
          {
            t: "p",
            text: "Then I would ask for twenty real examples from the support queue. If they resolve to a handful of intents with one operation each, the honest answer is that a router delivers the outcome at one model call with enumerable paths and no possibility of a runaway — and I would say that plainly rather than build the agent and discover it."
          },
          {
            t: "p",
            text: "Where I would agree readily is if the examples genuinely vary in sequence: research, diagnosis, anything where the next step depends on the last result. Then an agent is correct and I would scope the bounds alongside it."
          },
          {
            t: "p",
            text: "What I would not do is argue the point abstractly. The examples settle it, and they are cheap to gather — which is more persuasive than a position about architectures."
          }
        ]
      }
    ]
  }
});
