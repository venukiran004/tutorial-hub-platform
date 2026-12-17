EC.receiveLesson({
  id: "9.7",
  lede: "`interrupt()` stops the graph mid-node: `invoke()` returns without finishing, the thread's `next` is still `('ask',)`, and the question the node asked sits in the state for a human to read. `Command(resume=\"approved\")` sends an answer back, and the value `interrupt()` **returns** is what you passed — so it is a function call that spans a process restart. Then the detail that surprises everyone once, measured: **the node body ran twice for one logical execution.** Resuming does not continue from the `interrupt()` line; it re-runs the node from the top. So anything before the interrupt happens **twice**, which makes “no side effects before the interrupt” a hard constraint rather than a style preference.",
  objectives: [
    "Pause a graph with interrupt() and read the paused state",
    "Resume with Command(resume=...) and explain where the value arrives",
    "Demonstrate that the node re-executes from the top",
    "State the constraint that follows for side effects",
    "Use one interrupt to express approve, reject and edit"
  ],
  prerequisites: ["9.4", "8.8"],
  blocks: [
    { t: "h2", n: "01", id: "pause", text: "interrupt() stops mid-node", sub: "And invoke returns" },
    {
      kind: "steps",
      title: "interrupt() stops the graph mid-node",
      caption: "`invoke()` returns **without finishing**, the thread's `next` is still `('ask',)`, and the question the node asked sits in the state for a human to read. That is the pause a chain had no way to express (8.1).",
      items: [
        {
          label: "the node calls interrupt(question)",
          desc: "execution stops inside the node, not after it",
          tone: "accent",
          code: "mid-node"
        },
        {
          label: "invoke() RETURNS",
          desc: "without finishing — and next is still ('ask',), so the run is resumable",
          tone: "warn",
          code: "not done"
        },
        {
          label: "the question is in the state",
          desc: "a human reads it from the checkpoint; no socket is held open",
          tone: "good",
          code: "durable"
        },
        {
          label: "Command(resume=“approved”)",
          desc: "sends the answer back and the node continues from the interrupt",
          tone: "good",
          code: "resumed"
        }
      ],
      t: "diagram",
      id: "dg-9_7-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "A node that asks (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph
from langgraph.types import Command, interrupt

class S(TypedDict):
    value: str
    trace: Annotated[list[str], operator.add]

runs = []  # counts how often the body of the node runs

def ask(state):
    runs.append(1)
    answer = interrupt({"question": f"approve {state['value']!r}?"})
    return {"value": answer, "trace": [f"ask ran (pass {len(runs)})"]}

def build(node, checkpointer=True):
    g = StateGraph(S)
    g.add_node("ask", node)
    g.add_node("after", lambda state: {"trace": [f"after saw {state['value']!r}"]})
    g.add_edge(START, "ask")
    g.add_edge("ask", "after")
    return g.compile(checkpointer=InMemorySaver() if checkpointer else None)

app, t = build(ask), {"configurable": {"thread_id": "h1"}}
out = app.invoke({"value": "draft", "trace": []}, t)
print("returned: ", out["__interrupt__"][0].value)
print("next:     ", app.get_state(t).next)`,
      out: `returned:  {'question': "approve 'draft'?"}
next:      ('ask',)`,
      caption: "The thread is paused, and the question is in the state."
    },
    {
      t: "p",
      text: "Note `next` is `('ask',)` — the node that interrupted is still pending. 9.4's point that a checkpoint is a **program counter** is what makes that meaningful: the position is recorded, so the pause survives the process."
    },
    {
      t: "h2",
      n: "02",
      id: "resume",
      text: "Command(resume=…) sends the answer back",
      sub: "To the interrupt() call itself"
    },
    {
      kind: "flow",
      title: "It is written like a blocking call, and the process ended in between",
      caption: "`interrupt()` **behaves like a blocking call from the node's point of view** — it returns the human's answer. **What happens in between is that the process ended, the state was written to a checkpoint, and a later invocation resumed from it.** So the illusion is complete at the level of the source and the mechanism underneath is suspend-and-restore, which is why §03's re-execution behaviour is surprising: the code reads as if nothing was interrupted.",
      cols: 3,
      nodes: [
        {
          id: "i",
          label: "answer = interrupt(question)",
          sub: "reads like a blocking call",
          tone: "accent"
        },
        { id: "w", label: "The state is checkpointed", sub: "and the process ends", tone: "violet" },
        { id: "r", label: "Command(resume=...) later", sub: "a new invocation", tone: "violet" },
        { id: "v", label: "interrupt() returns the value", sub: "as if it had blocked", tone: "good" },
        {
          id: "s",
          label: "Which is why section 03 surprises",
          sub: "the source hides the restart",
          tone: "teal"
        }
      ],
      edges: [["i", "w"], ["w", "r"], ["r", "v"], ["v", "s"]],
      t: "diagram",
      id: "dg-9_7-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Resuming (executed)",
      code: "print(app.invoke(Command(resume=\"approved\"), t))",
      out: "{'value': 'approved', 'trace': ['ask ran (pass 2)', \"after saw 'approved'\"]}",
      caption: "The value `interrupt()` returns is what you passed as `resume`."
    },
    {
      t: "trace",
      kind: "state",
      title: "Pause and resume",
      caption: "Choose the human's answer. The frame after `resume` shows the same node a second time.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "ask", x: 228, y: 55, label: "ask" },
          { id: "after", x: 412, y: 55, label: "after" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [["__start__", "ask", "", false], ["ask", "after", "", false], ["after", "__end__", "", false]],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "approved",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["value", null, "draft", true], ["trace", null, "[]", true]],
              next: ["ask"],
              note: ""
            },
            {
              label: "ask",
              active: ["ask"],
              done: [],
              ups: [],
              rows: [["value", "draft", "draft", false], ["trace", "[]", "[]", false]],
              next: [],
              note: "The node stopped at `interrupt()`. Its update is not applied, because it has not returned. `next` is still `ask`, and the process may end now."
            },
            {
              label: "resume",
              active: [],
              done: ["ask"],
              ups: [],
              rows: [["value", "draft", "draft", false], ["trace", "[]", "[]", false]],
              next: ["ask"],
              note: "The answer arrives. The checkpoint is loaded."
            },
            {
              label: "ask",
              active: ["ask"],
              done: ["ask"],
              ups: [["ask", "{value: approved, trace: [ask finished]}"]],
              rows: [["value", "draft", "approved", true], ["trace", "[]", "[ask finished]", true]],
              next: ["after"],
              note: "`ask` ran **again from its first line**. This time `interrupt()` returned the answer."
            },
            {
              label: "after",
              active: ["after"],
              done: ["ask"],
              ups: [["after", "{trace: [after saw 'approved']}"]],
              rows: [
                ["value", "approved", "approved", false],
                ["trace", "[ask finished]", "[ask finished, after saw 'approved']", true]
              ],
              next: ["__end__"],
              note: "The run continues as if nothing had happened."
            }
          ]
        },
        {
          label: "a corrected text",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["value", null, "draft", true], ["trace", null, "[]", true]],
              next: ["ask"],
              note: ""
            },
            {
              label: "ask",
              active: ["ask"],
              done: [],
              ups: [],
              rows: [["value", "draft", "draft", false], ["trace", "[]", "[]", false]],
              next: [],
              note: "The node stopped at `interrupt()`. Its update is not applied, because it has not returned. `next` is still `ask`, and the process may end now."
            },
            {
              label: "resume",
              active: [],
              done: ["ask"],
              ups: [],
              rows: [["value", "draft", "draft", false], ["trace", "[]", "[]", false]],
              next: ["ask"],
              note: "The answer arrives. The checkpoint is loaded."
            },
            {
              label: "ask",
              active: ["ask"],
              done: ["ask"],
              ups: [["ask", "{value: draft, version 2, trace: [ask finished]}"]],
              rows: [["value", "draft", "draft, version 2", true], ["trace", "[]", "[ask finished]", true]],
              next: ["after"],
              note: "`ask` ran **again from its first line**. This time `interrupt()` returned the answer."
            },
            {
              label: "after",
              active: ["after"],
              done: ["ask"],
              ups: [["after", "{trace: [after saw 'draft, version 2']}"]],
              rows: [
                ["value", "draft, version 2", "draft, version 2", false],
                ["trace", "[ask finished]", "[ask finished, after saw 'draft, version 2']", true]
              ],
              next: ["__end__"],
              note: "The run continues as if nothing had happened."
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "A function call that spans a restart",
      body: [
        {
          t: "p",
          text: "`interrupt()` is written like a blocking call and behaves like one from the node's point of view — it returns the human's answer. What happens in between is that the process ended, the state was written down, and some time later a different process read it back."
        },
        {
          t: "p",
          text: "Which only works because of the checkpointer. The whole of 9.4 is the precondition for this one function, and that is why persistence and human-in-the-loop are the same feature rather than two."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "reexec",
      text: "The node runs twice",
      sub: "Measured, and it is the detail that matters"
    },
    {
      kind: "trace",
      title: "The node body ran twice for one logical execution",
      caption: "**The node is re-executed from its first statement**, and this time `interrupt()` returns the resume value instead of pausing. So **anything before the interrupt runs twice** — the measurement shows `side effect 1` on the first pass and `side effect 2` on the resume. **The pattern is to make the interrupt the first thing the node does and put the action in a separate node after it.** A genuinely non-obvious constraint, and the whole reason approval gates are their own node rather than a check inside the acting node.",
      left: "pass",
      codeW: 160,
      vars: ["what ran", "interrupt() does"],
      steps: [
        { code: "1 (pausing)", state: ["side effect 1", "pauses"], tone: "crit" },
        {
          code: "2 (resuming)",
          state: ["side effect 2", "returns the value"],
          changed: [0],
          tone: "crit",
          note: "the body ran twice"
        },
        { code: "the fix", state: ["interrupt FIRST", "action in a later node"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-9_7-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A side effect before the interrupt (executed)",
      code: `emails = []

def careless(state):
    emails.append("please approve")  # before the pause: happens on every pass
    answer = interrupt("ok?")
    return {"value": answer}

app2 = build(careless)
app2.invoke({"value": "x", "trace": []}, t)
app2.invoke(Command(resume="yes"), t)
print("passes of ask:", len(runs), " emails sent by careless:", len(emails))`,
      out: "passes of ask: 2  emails sent by careless: 2",
      caption: "Resuming re-runs the node from the top."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Resuming does not continue from the interrupt line",
      body: [
        {
          t: "p",
          text: "The node is re-executed from its first statement, and this time `interrupt()` returns the resume value instead of pausing. So the code before the interrupt runs on both passes — and only the second pass's return value is kept, which is why the trace shows `ask ran (call 2)` and not call 1."
        },
        {
          t: "p",
          text: "The constraint that follows is hard: **a node containing `interrupt()` must have no side effects before the interrupt.** No writes, no emails, no payments, no row insertions. If it does, they happen twice."
        }
      ]
    },
    {
      t: "p",
      text: "The pattern is to make the interrupt the **first** thing the node does, and put the action in a separate node after it. That is a genuinely non-obvious constraint, and it is the whole reason approval gates are usually their own node (9.8) rather than a check inside the acting node."
    },
    {
      t: "code",
      lang: "python",
      title: "Two questions in one node (executed)",
      code: `asked = []

def two(state):
    name = interrupt("name?")
    asked.append(name)  # after the first pause, before the second
    age = interrupt("age?")
    return {"value": f"{name}, {age}"}

app3 = build(two)
for step in ({"value": "", "trace": []}, Command(resume="Ann"), Command(resume="31")):
    out = app3.invoke(step, t)
    print(
        out["__interrupt__"][0].value if "__interrupt__" in out else out["value"],
        "| code between the questions ran",
        len(asked),
        "time(s)",
    )`,
      out: `name? | code between the questions ran 0 time(s)
age? | code between the questions ran 1 time(s)
Ann, 31 | code between the questions ran 2 time(s)`,
      caption: "Answers are matched to the `interrupt()` calls **by their order**. So never put one inside a condition that may change between the passes."
    },
    { t: "h2", n: "04", id: "needs", text: "It needs a checkpointer", sub: "And the failure is loud" },
    {
      kind: "flow",
      title: "Without a checkpointer the pause cannot be continued",
      caption: "Without a checkpointer the graph still stops and returns the question. But the state is stored nowhere, so the answer has nothing to go back to: the **resume** is what fails. Older versions refused already at the `interrupt()`. Either way the rule is the same: no pause without a saver, and a saver that survives a restart if the answer may take longer than the process lives.",
      cols: 3,
      nodes: [
        {
          id: "i",
          label: "interrupt(), no checkpointer",
          sub: "nowhere to store the pause",
          tone: "accent"
        },
        { id: "r", label: "RAISES", sub: "stops, and cannot be resumed", tone: "good" },
        {
          id: "t",
          label: "thread_id, no checkpointer",
          sub: "the same missing dependency",
          tone: "accent"
        },
        { id: "a", label: "Accepted and ignored", sub: "9.4", tone: "crit" },
        {
          id: "b",
          label: "The loud one is the better design",
          sub: "and the comparison proves it",
          tone: "violet"
        }
      ],
      edges: [["i", "r"], ["t", "a"], ["r", "b"], ["a", "b"]],
      t: "diagram",
      id: "dg-9_7-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "interrupt() with no checkpointer (executed)",
      code: `no_saver = build(ask, checkpointer=False)
print(
    "first call:",
    no_saver.invoke({"value": "draft", "trace": []})["__interrupt__"][0].value,
)
try:
    no_saver.invoke(Command(resume="approved"))
except Exception as e:
    print("resume:    ", type(e).__name__ + ":", e)`,
      out: `first call: {'question': "approve 'draft'?"}
resume:     RuntimeError: Cannot use Command(resume=...) without checkpointer`,
      caption: "The pause works, the resume does not."
    },
    {
      t: "callout",
      kind: "good",
      title: "The error comes late",
      body: [
        {
          t: "p",
          text: "The first call looks fine: it returns the question. Only when the human has answered does the resume fail, perhaps hours later. Together with 9.4's ignored `thread_id` that is a second reason for a start-up check that the graph has a checkpointer."
        },
        {
          t: "p",
          text: "And think about the saver itself. `InMemorySaver` satisfies the check, and the next deploy deletes every pending approval."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "shapes",
      text: "The resume value is data",
      sub: "So one interrupt covers three decisions"
    },
    {
      t: "code",
      lang: "python",
      title: "Approve, reject and edit (executed)",
      code: `from typing import Literal
from pydantic import BaseModel, ValidationError

class Decision(BaseModel):  # what the review screen may send
    action: Literal["approve", "reject", "edit"]
    value: str | None = None

def review(state):
    d = Decision.model_validate(
        interrupt({"draft": state["value"], "allowed": ["approve", "reject", "edit"]})
    )
    return {
        "value": d.value if d.action == "edit" else state["value"],
        "trace": [d.action],
    }

reviewer = build(review)
for i, answer in enumerate(
    (
        {"action": "approve"},
        {"action": "reject"},
        {"action": "edit", "value": "corrected"},
        {"action": "aprove"},
    )
):
    t2 = {"configurable": {"thread_id": f"r{i}"}}
    reviewer.invoke({"value": "draft", "trace": []}, t2)
    try:
        print(answer, "->", reviewer.invoke(Command(resume=answer), t2)["trace"])
    except ValidationError as e:
        print(
            answer, "-> ValidationError; still waiting at", reviewer.get_state(t2).next
        )`,
      out: `{'action': 'approve'} -> ['approve', "after saw 'draft'"]
{'action': 'reject'} -> ['reject', "after saw 'draft'"]
{'action': 'edit', 'value': 'corrected'} -> ['edit', "after saw 'corrected'"]
{'action': 'aprove'} -> ValidationError; still waiting at ('ask',)`,
      caption: "One interrupt, three resume values. A bad answer raises, and the thread keeps waiting for a good one."
    },
    {
      t: "code",
      lang: "text",
      title: "Approve, reject and edit",
      code: `resume='approve'                              -> ['approved', ...]
resume='reject'                               -> ['rejected', ...]
resume={'action': 'edit', 'value': 'corrected'} -> ['edited', ...]`,
      caption: "One interrupt, three resume values — not three mechanisms."
    },
    {
      t: "p",
      text: "The node inspects whatever it was handed and branches on it, so approve, reject and edit are three *values* rather than three features. Which is why 9.8's approval gate is a single reusable node — and why the resume payload is worth designing as a small schema rather than a bare string."
    },
    {
      t: "code",
      lang: "python",
      title: "Two approvals pending at the same time (executed)",
      code: `g = StateGraph(S)
for dept in ("legal", "finance"):
    g.add_node(
        dept,
        lambda state, dept=dept: {"trace": [f"{dept}: {interrupt(dept + ' ok?')}"]},
    )
    g.add_edge(START, dept)
both = g.compile(checkpointer=InMemorySaver())
pending = both.invoke({"value": "contract", "trace": []}, t)["__interrupt__"]
try:
    both.invoke(Command(resume="yes"), t)
except RuntimeError as e:
    print("RuntimeError:", str(e).split(". ")[0])
finance = next(i for i in pending if i.value.startswith("finance"))
out = both.invoke(Command(resume={finance.id: "yes"}), t)
print("after one answer, waiting for:", [i.value for i in out["__interrupt__"]])
print(both.invoke(Command(resume="yes"), t)["trace"])`,
      out: `RuntimeError: When there are multiple pending interrupts, you must specify the interrupt id when resuming
after one answer, waiting for: ['legal ok?']
['finance: yes', 'legal: yes']`,
      caption: "With several pending questions, answer by id. The questions can be answered one by one, in any order."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Pause a graph for a human",
      difficulty: "advanced",
      minutes: 34,
      body: "Write a node that calls interrupt() and run the graph, showing that invoke returns without finishing and that the paused state records both the position and the question. Resume with Command(resume=...) and show where the value arrives. Then count how many times the node body executed for one logical run, and explain what that implies for side effects. Try interrupt() with no checkpointer. Finally handle approve, reject and edit through a single interrupt.",
      requirements: [
        "Call interrupt() in a node and show invoke returning unfinished",
        "Show the paused state's next field and the interrupt payload",
        "Resume with Command(resume=...) and show where the value arrives",
        "Count the node body's executions for one logical run",
        "State the constraint that follows for side effects",
        "Explain where the interrupt and the action should each live",
        "Try interrupt() with no checkpointer and contrast with 9.4's thread_id",
        "Handle approve, reject and edit through one interrupt"
      ],
      hint: "Increment a counter at the top of the interrupting node. The count is the lesson.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a refund that is asked once, issued once, and logged once
audit, payments = [], []

class R(TypedDict):
    amount: int
    status: str

def approve(state):  # only asks: nothing before the interrupt
    d = interrupt({"refund": state["amount"], "allowed": ["approve", "reject", "edit"]})
    if d["action"] == "reject":
        return {"status": "rejected"}
    return {"status": "approved", "amount": d.get("amount", state["amount"])}

def record_it(state):
    audit.append((state["status"], state["amount"]))
    return {}

def pay(state):
    payments.append(state["amount"])
    return {"status": "paid"}

g = StateGraph(R)
g.add_node("approve", approve)
g.add_node("audit", record_it)
g.add_node("pay", pay)
g.add_edge(START, "approve")
g.add_edge("approve", "audit")
g.add_conditional_edges(
    "audit",
    lambda s: "pay" if s["status"] == "approved" else "__end__",
    ["pay", "__end__"],
)
app = g.compile(checkpointer=InMemorySaver())

for i, answer in enumerate(
    ({"action": "approve"}, {"action": "reject"}, {"action": "edit", "amount": 40})
):
    t = {"configurable": {"thread_id": f"refund-{i}"}}
    app.invoke({"amount": 90, "status": "new"}, t)
    assert (
        app.get_state(t).next == ("approve",) and len(audit) == i
    )  # paused, nothing written yet
    print(answer, "->", app.invoke(Command(resume=answer), t))
print("audit:", audit, " payments:", payments)
assert len(audit) == 3 and payments == [90, 40]`,
        out: `{'action': 'approve'} -> {'amount': 90, 'status': 'paid'}
{'action': 'reject'} -> {'amount': 90, 'status': 'rejected'}
{'action': 'edit', 'amount': 40} -> {'amount': 40, 'status': 'paid'}
audit: [('approved', 90), ('rejected', 90), ('approved', 40)]  payments: [90, 40]`,
        notes: [
          { t: "p", text: "The asking node does nothing else, so running it twice does no harm." },
          {
            t: "p",
            text: "`next == ('approve',)` is the recorded position. Any process with the same saver can continue from it."
          },
          { t: "p", text: "The audit row and the payment are in nodes after the pause. Each runs once." },
          { t: "p", text: "The answer is data. Validate it like any other input from outside." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the refund issued twice",
      body: [
        {
          t: "p",
          text: "An approval node writes an audit row, then calls `interrupt()` for sign-off, then issues the refund. Every approved refund produces **two** audit rows, and the team cannot find the duplicate write."
        },
        {
          t: "p",
          text: "There is no duplicate write in the code. Resuming re-executes the node from the top, so the audit insert runs on the first pass and again on the resume. The measured count was two executions for one logical run — and it would be the refund itself duplicated if the order of those three statements were different."
        },
        {
          t: "p",
          text: "The structural fix is that the interrupt must be the first statement in its node, with everything that touches the world in a separate node afterwards. That is also a good reason to keep approval gates as their own node: a node whose only job is to ask has nothing to duplicate, and the constraint becomes a property of the shape rather than something to remember."
        }
      ]
    }
  ],
  takeaways: [
    "**`interrupt()` stops the graph mid-node** and `invoke()` returns without finishing.",
    "**The paused state's `next` still names the interrupting node**, and carries the question.",
    "**Which works because a checkpoint is a program counter** (9.4), not just data.",
    "**`Command(resume=...)` sends the value to the `interrupt()` call**, which returns it.",
    "**So it is a function call that spans a process restart.**",
    "**The node body ran twice for one logical execution** — resuming re-runs it from the top.",
    "**`interrupt()` returns the resume value on the second pass instead of pausing.**",
    "**So anything before the interrupt happens twice**, and only the second pass's return is kept.",
    "**Hard constraint: no side effects before the interrupt** — no writes, no emails, no payments.",
    "**Put the interrupt first and the action in a separate node.**",
    "**Without a checkpointer `interrupt()` stops the run, and the resume raises an error.**",
    "**Two pauses in the same step need a resume per interrupt id**: `Command(resume={id: answer})`.",
    "**Approve, reject and edit are three resume values, not three mechanisms.**",
    "**So design the resume payload as a small schema**, not a bare string."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A node increments a counter, then calls interrupt(), then returns. How many times does the counter increment for one logical execution?",
        options: [
          "Once; execution resumes at interrupt()",
          "Twice; resuming re-runs the node",
          "Once on the first pass, never again",
          "Three times, including a validation pass"
        ],
        answer: 1,
        why: "Resumption replays the node rather than continuing inside it, so every statement before the interrupt executes on both passes. Only the second pass's return value is kept. That makes 'no side effects before the interrupt' a correctness constraint: an audit insert or a payment placed above the interrupt happens twice, with nothing in the code suggesting a duplicate."
      },
      {
        stem: "Where should the action being approved live?",
        options: [
          "In the same node, after interrupt()",
          "In a separate node after approval",
          "In the routing function, run once",
          "In a reducer, run once per update"
        ],
        answer: 1,
        why: "Putting the action after the interrupt in the same node happens to work, since the replay reaches it only once the resume value is available — but it leaves the node holding both a pause and a side effect, so any later edit that moves a statement above the interrupt silently duplicates it. A node whose only job is to ask has nothing to duplicate, making the constraint structural rather than remembered."
      },
      {
        stem: "A graph without a checkpointer calls interrupt(). What happens?",
        options: [
          "compile() refuses a graph that contains interrupt()",
          "It returns the question, but resuming raises an error",
          "The node continues at once, with None as the answer",
          "The process blocks until somebody sends an answer"
        ],
        answer: 1,
        why: "The run stops and hands over the question, but its state is stored nowhere. The error comes when the answer arrives: \"Cannot use Command(resume=...) without checkpointer\". A check at start-up finds the mistake before a customer does."
      },
      {
        stem: "How are approve, reject and edit implemented?",
        options: [
          "Three separate interrupt types",
          "One interrupt branching on the value",
          "A static breakpoint plus two dynamic",
          "Three nodes picked by a conditional edge"
        ],
        answer: 1,
        why: "The resume value is arbitrary data, so the node can receive a string, a dict, or a structured payload and branch on it. That is why an approval gate can be a single reusable node, and why the resume payload is worth designing as a small schema rather than a bare string — it is the protocol between your UI and your graph."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Human-in-the-loop",
    questions: [
      {
        level: "core",
        q: "How does human-in-the-loop work in LangGraph?",
        strong: "A strong answer names the checkpointer as the precondition.",
        answer: [
          {
            t: "p",
            text: "A node calls interrupt() with a payload, and invoke returns without finishing. The thread is paused with its position recorded, and the question is in the state for a human to read. Later, invoking the same thread with Command(resume=value) continues, and that value is what the interrupt() call returns."
          },
          {
            t: "p",
            text: "So from inside the node it looks like a blocking call that returns the human's answer. What actually happens in between is that the process ended, the state was written down, and some time later a different process read it back."
          },
          {
            t: "p",
            text: "Which only works because of the checkpointer, and I would make that the headline: persistence and human-in-the-loop are the same feature rather than two. A checkpoint records the state plus the position in the graph, and the position is what makes resumption possible."
          },
          {
            t: "p",
            text: "Consistent with that, a graph without a checkpointer can stop at interrupt() but never continue: the resume raises an error. So I check at start-up that the graph has a saver, and that it is one that survives a restart."
          }
        ]
      },
      {
        level: "advanced",
        q: "What is the subtlest thing about interrupt()?",
        strong: "A strong answer is the re-execution, with the measurement.",
        answer: [
          {
            t: "p",
            text: "That resuming re-runs the node from the top rather than continuing from the interrupt line. I measured it — the node body executed twice for one logical execution."
          },
          {
            t: "p",
            text: "On the second pass, interrupt() returns the resume value instead of pausing, so the node completes. But everything above the interrupt has now run twice, and only the second pass's return value is kept."
          },
          {
            t: "p",
            text: "The consequence is a correctness constraint rather than a style preference: a node containing interrupt() must have no side effects before it. No audit writes, no emails, no payments, no row inserts. I have seen this as duplicate audit rows on every approved action, with the team unable to find a duplicate write — because there is not one in the code."
          },
          {
            t: "p",
            text: "So the pattern is to make the interrupt the first statement in the node and put anything that touches the world in a separate node afterwards."
          },
          {
            t: "p",
            text: "And I would go further and keep approval gates as their own node whose only job is to ask. Then the constraint is a property of the shape rather than something each future editor has to remember — a node with nothing above the interrupt has nothing to duplicate."
          }
        ]
      },
      {
        level: "core",
        q: "What does the resume payload look like in a well-designed approval flow?",
        strong: "A strong answer treats it as a protocol with a schema.",
        answer: [
          {
            t: "p",
            text: "A small structured schema rather than a bare string, because it is the protocol between the UI and the graph."
          },
          {
            t: "p",
            text: "The resume value is arbitrary data and the node branches on whatever it receives, so approve, reject and edit are three values rather than three mechanisms. I would give them an explicit shape — an action field with a known set of values, plus whatever each action needs: an edited value for an edit, a reason for a rejection."
          },
          {
            t: "p",
            text: "A reason on the rejection is worth insisting on, because it is the thing that makes the gate auditable. Without it the state records that a human said no and nothing about why, which is the same auditability argument as requiring citations."
          },
          {
            t: "p",
            text: "On the interrupt side, the payload should carry everything a human needs to decide without going elsewhere — the proposed action, the amount, the affected record, and ideally what the model's reasoning was. A gate that asks 'approve?' with no context gets approved by reflex, which is a worse outcome than no gate because it looks like control."
          },
          {
            t: "p",
            text: "And I would version that payload, since the graph and the UI deploy separately and a paused thread may be resumed by a newer version than the one that paused it."
          }
        ]
      }
    ]
  }
});
