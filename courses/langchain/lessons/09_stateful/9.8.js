EC.receiveLesson({
  id: "9.8",
  lede: "A **static** breakpoint is configuration: `compile(checkpointer=..., interrupt_before=[\"execute\"])` pauses before that node with no `interrupt()` call anywhere, and you resume with `invoke(None)` rather than `Command(resume=...)` — because there is no question to answer. While paused, `update_state()` lets a human **correct** the state before the action runs, which is what makes a breakpoint an approval *gate* rather than a delay. And the edit goes through the **reducers**, so a correction appends to an accumulating key rather than replacing it. The dynamic version — `interrupt()` inside a node — is what you want when the decision to ask is itself logic, which is most production approval.",
  objectives: [
    "Add a static breakpoint and resume from it",
    "Edit state while paused and note that the edit goes through reducers",
    "Say why interrupt_before on the acting node is the right choice",
    "Build a gate that decides for itself whether to ask",
    "Choose between static and dynamic breakpoints"
  ],
  prerequisites: ["9.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "static",
      text: "A static breakpoint is configuration",
      sub: "No code in the node"
    },
    {
      kind: "matrix",
      title: "A static breakpoint is configuration, not code",
      caption: "`interrupt_before=[“execute”]` pauses with **no `interrupt()` call anywhere**, and you resume with `invoke(None)` rather than `Command(resume=…)`. Two mechanisms that look alike and take different resume calls.",
      cols: ["where it is declared", "how you resume"],
      rows: ["interrupt() in a node", "interrupt_before at compile"],
      cells: [
        [{ text: "in the node body", tone: "accent" }, { text: "Command(resume=value)", tone: "good" }],
        [{ text: "in compile() — config", tone: "violet" }, { text: "invoke(None)", tone: "warn" }]
      ],
      t: "diagram",
      id: "dg-9_8-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "interrupt_before (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

class S(TypedDict):
    amount: float
    trace: Annotated[list[str], operator.add]

g = StateGraph(S)
g.add_node("prepare", lambda state: {"trace": ["prepared"]})
g.add_node(
    "execute", lambda state: {"trace": [f"EXECUTED refund of {state['amount']:.2f}"]}
)
g.add_edge(START, "prepare")
g.add_edge("prepare", "execute")
app = g.compile(checkpointer=InMemorySaver(), interrupt_before=["execute"])

t = {"configurable": {"thread_id": "b1"}}
out = app.invoke({"amount": 50, "trace": []}, t)
print("paused: ", out["trace"], "next:", app.get_state(t).next)
print("resumed:", app.invoke(None, t)["trace"])

try:
    g.compile(checkpointer=InMemorySaver(), interrupt_before=["exekute"])
except ValueError as e:
    print("compile():", e)
typo = g.compile(checkpointer=InMemorySaver()).invoke(
    {"amount": 50, "trace": []}, t, interrupt_before=["exekute"]
)
print("invoke(): ", typo["trace"])`,
      out: `paused:  ['prepared'] next: ('execute',)
resumed: ['prepared', 'EXECUTED refund of 50.00']
compile(): Interrupt node \`exekute\` not found
invoke():  ['prepared', 'EXECUTED refund of 50.00']`,
      caption: "`invoke(None)`, not `Command(resume=...)`. And the same typo, checked once and ignored once."
    },
    {
      t: "callout",
      kind: "insight",
      title: "A pause, not a prompt",
      body: [
        {
          t: "p",
          text: "There is no `interrupt()` call anywhere in the node, so there is no payload and no question — which is why resuming takes `invoke(None)`. That is the practical difference from 9.7: a static breakpoint stops, a dynamic one asks."
        },
        {
          t: "p",
          text: "Because it is configuration, it can be added to a graph you did not write. It takes the node **name**, and `compile()` checks that the node exists. Passed to `invoke()` instead, the name is **not** checked, and a typo there means no pause and no message."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "edit",
      text: "Editing state while paused",
      sub: "Which is what makes it a gate"
    },
    {
      kind: "trace",
      title: "update_state is an update like any other, so every reducer applies",
      caption: "Paused before a refund of 9999.00, `update_state` corrected the amount to 50.00 and the resumed run executed the corrected one. **Notice `'amount corrected'` was appended to the trace rather than replacing it** — `update_state()` is **an update like any other**, so 8.3's reducers apply in full. Which means editing state while paused cannot *remove* anything from a reduced key: to replace rather than append you need 8.3's id-based replacement, not a state edit.",
      left: "step",
      codeW: 200,
      vars: ["state"],
      steps: [
        { code: "paused before executing", state: ["amount = 9999.00"], tone: "crit" },
        { code: "after update_state", state: ["amount = 50.00"], changed: [0], tone: "good" },
        {
          code: "the trace key",
          state: ["appended, not replaced"],
          tone: "violet",
          note: "every reducer applies"
        },
        { code: "resumed", state: ["EXECUTED refund of 50.00"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-9_8-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Correcting a refund before it runs (executed)",
      code: `t = {"configurable": {"thread_id": "b2"}}
app.invoke({"amount": 9999, "trace": []}, t)
app.update_state(t, {"amount": 50, "trace": ["amount corrected"]})
print(app.invoke(None, t)["trace"])`,
      out: "['prepared', 'amount corrected', 'EXECUTED refund of 50.00']",
      caption: "A human changed the state and the action used the corrected value."
    },
    {
      t: "callout",
      kind: "mental",
      title: "The edit goes through the reducers",
      body: [
        {
          t: "p",
          text: "Notice `'amount corrected'` was **appended** to the trace rather than replacing it. `update_state()` is an update like any other (8.3), so every reducer applies."
        },
        {
          t: "p",
          text: "Which matters most for message lists: editing a message means `add_messages`' **id-based replacement** (8.3), not an append. Pass a message with the same id to change it; pass one without and you have added a message rather than corrected it."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "after",
      text: "interrupt_after, and why it is less useful",
      sub: "For approval specifically"
    },
    {
      kind: "flow",
      title: "They differ only when a node has several successors",
      caption: "For a two-node graph `interrupt_after=[\"prepare\"]` and `interrupt_before=[\"execute\"]` are **the same pause.** They diverge when a node has several successors: **after prepare is one pause; before each successor is several.** And for approval, **`interrupt_before` on the acting node is the right choice, because what you are gating is the action** — which also **stays correct when someone later adds another path into that node**, where the `after` version would not gate the new path at all.",
      cols: 3,
      nodes: [
        { id: "t", label: "Two nodes: identical", sub: "after A = before B", tone: "good" },
        {
          id: "s",
          label: "Several successors: they diverge",
          sub: "one pause against several",
          tone: "accent"
        },
        { id: "b", label: "Gate the ACTION, so interrupt_before", sub: "on the acting node", tone: "good" },
        {
          id: "n",
          label: "And a new path into it is still gated",
          sub: "which 'after' would miss",
          tone: "violet"
        }
      ],
      edges: [["t", "s"], ["s", "b"], ["b", "n"]],
      t: "diagram",
      id: "dg-9_8-03-2"
    },
    {
      t: "p",
      text: "For a two-node graph `interrupt_after=[\"prepare\"]` and `interrupt_before=[\"execute\"]` are the same pause. They differ when a node has several successors: *after prepare* is one pause, *before each successor* is several."
    },
    {
      t: "callout",
      kind: "good",
      title: "Gate the action, not the preparation",
      body: [
        {
          t: "p",
          text: "For approval, `interrupt_before` on the **acting** node is the right choice, because what you are gating is the action. That also stays correct when someone later adds another path into that node — the gate covers the new path automatically."
        },
        {
          t: "p",
          text: "`interrupt_after` on the preparing node gates one *route* to the action rather than the action itself, so a second route added later bypasses it. Same pause today, different invariant."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "dynamic",
      text: "The dynamic gate",
      sub: "Which decides for itself whether to ask"
    },
    {
      kind: "trace",
      title: "Most approvals should depend on the request",
      caption: "**A static breakpoint pauses every time.** The dynamic gate asks only when the condition says to: **a 50.00 refund is auto-approved and a 500.00 one waits for a human**, who can approve or deny. Which is the shape production approval actually needs — refunds over a threshold, writes to production, anything irreversible — because **approving everything is a workflow nobody sustains and approving nothing is not a gate.**",
      left: "request",
      codeW: 190,
      vars: ["what happened"],
      steps: [
        { code: "amount=50", state: ["auto-approved (50 <= 100), executed"], tone: "good" },
        {
          code: "amount=500, resume='approve'",
          state: ["approved by human, executed"],
          changed: [0],
          tone: "accent"
        },
        { code: "amount=500, resume='deny'", state: ["refused by human"], changed: [0], tone: "crit" }
      ],
      t: "diagram",
      id: "dg-9_8-04-3"
    },
    {
      t: "p",
      text: "A static breakpoint pauses **every** time. Most approvals should depend on the request: refunds over a threshold, writes to production, anything irreversible."
    },
    {
      t: "code",
      lang: "python",
      title: "One node, three behaviours (executed)",
      code: `from typing import Literal

def gate(state) -> Command[Literal["execute", "__end__"]]:
    if state["amount"] <= 100:
        return Command(goto="execute", update={"trace": ["auto-approved"]})
    decision = interrupt({"approve_refund": state["amount"]})
    if decision == "approve":
        return Command(goto="execute", update={"trace": ["approved by human"]})
    return Command(goto=END, update={"trace": ["refused by human"]})

g2 = StateGraph(S)
g2.add_node("gate", gate)
g2.add_node(
    "execute", lambda state: {"trace": [f"EXECUTED refund of {state['amount']:.2f}"]}
)
g2.add_edge(START, "gate")
gated = g2.compile(checkpointer=InMemorySaver())

for i, (amount, answer) in enumerate([(50, None), (500, "approve"), (500, "deny")]):
    t = {"configurable": {"thread_id": f"d{i}"}}
    out = gated.invoke({"amount": amount, "trace": []}, t)
    if "__interrupt__" in out:
        out = gated.invoke(Command(resume=answer), t)
    print(f"amount={amount:<4} answer={answer!s:8} -> {out['trace']}")`,
      out: `amount=50   answer=None     -> ['auto-approved', 'EXECUTED refund of 50.00']
amount=500  answer=approve  -> ['approved by human', 'EXECUTED refund of 500.00']
amount=500  answer=deny     -> ['refused by human']`,
      caption: "Skip the gate, approve, or refuse — one node. Both destinations come from the node: 8.8 showed that a normal edge to `execute` would run **in addition** to `goto=END`, and the refused refund would be paid."
    },
    {
      t: "code",
      lang: "python",
      title: "The trap of a gate with a normal edge (executed)",
      code: `def leaky(state):
    if interrupt("approve?") != "approve":
        return Command(goto=END, update={"trace": ["refused by human"]})
    return {"trace": ["approved by human"]}

g3 = StateGraph(S)
g3.add_node("gate", leaky)
g3.add_node(
    "execute", lambda state: {"trace": [f"EXECUTED refund of {state['amount']:.2f}"]}
)
g3.add_edge(START, "gate")
g3.add_edge("gate", "execute")  # always active, also after goto=END
app3 = g3.compile(checkpointer=InMemorySaver())
app3.invoke({"amount": 500, "trace": []}, t | {"configurable": {"thread_id": "leak"}})
print(
    app3.invoke(Command(resume="deny"), {"configurable": {"thread_id": "leak"}})[
        "trace"
    ]
)`,
      out: "['refused by human', 'EXECUTED refund of 500.00']",
      caption: "The human refused, and the refund was paid. `Command(goto=END)` does not switch off a normal edge."
    },
    {
      t: "trace",
      kind: "state",
      title: "The gate in three situations",
      caption: "Choose the amount and the decision.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "gate", x: 228, y: 55, label: "gate" },
          { id: "execute", x: 412, y: 55, label: "execute" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "gate", "", false],
          ["gate", "__end__", "", true],
          ["gate", "execute", "", true],
          ["execute", "__end__", "", false]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "50",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["amount", null, "50", true], ["trace", null, "[]", true]],
              next: ["gate"],
              note: ""
            },
            {
              label: "gate",
              active: ["gate"],
              done: [],
              ups: [["gate", "{trace: [auto-approved]}"]],
              rows: [["amount", "50", "50", false], ["trace", "[]", "[auto-approved]", true]],
              next: ["execute"],
              note: "Below the limit: the node decides alone, nobody is asked."
            },
            {
              label: "execute",
              active: ["execute"],
              done: ["gate"],
              ups: [["execute", "{trace: [EXECUTED refund of 50.00]}"]],
              rows: [
                ["amount", "50", "50", false],
                ["trace", "[auto-approved]", "[auto-approved, EXECUTED refund of 50.00]", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "500, approved",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["amount", null, "500", true], ["trace", null, "[]", true]],
              next: ["gate"],
              note: ""
            },
            {
              label: "gate",
              active: ["gate"],
              done: [],
              ups: [],
              rows: [["amount", "500", "500", false], ["trace", "[]", "[]", false]],
              next: [],
              note: "Above the limit: the run stops, and the amount is in the question."
            },
            {
              label: "resume",
              active: [],
              done: ["gate"],
              ups: [],
              rows: [["amount", "500", "500", false], ["trace", "[]", "[]", false]],
              next: ["gate"],
              note: ""
            },
            {
              label: "gate",
              active: ["gate"],
              done: ["gate"],
              ups: [["gate", "{trace: [approved by human]}"]],
              rows: [["amount", "500", "500", false], ["trace", "[]", "[approved by human]", true]],
              next: ["execute"],
              note: "The gate ran again, got the answer and chose `execute`."
            },
            {
              label: "execute",
              active: ["execute"],
              done: ["gate"],
              ups: [["execute", "{trace: [EXECUTED refund of 500.00]}"]],
              rows: [
                ["amount", "500", "500", false],
                ["trace", "[approved by human]", "[approved by human, EXECUTED refund of 500.00]", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "500, refused",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["amount", null, "500", true], ["trace", null, "[]", true]],
              next: ["gate"],
              note: ""
            },
            {
              label: "gate",
              active: ["gate"],
              done: [],
              ups: [],
              rows: [["amount", "500", "500", false], ["trace", "[]", "[]", false]],
              next: [],
              note: ""
            },
            {
              label: "resume",
              active: [],
              done: ["gate"],
              ups: [],
              rows: [["amount", "500", "500", false], ["trace", "[]", "[]", false]],
              next: ["gate"],
              note: ""
            },
            {
              label: "gate",
              active: ["gate"],
              done: ["gate"],
              ups: [["gate", "{trace: [refused by human]}"]],
              rows: [["amount", "500", "500", false], ["trace", "[]", "[refused by human]", true]],
              next: ["__end__"],
              note: "`goto=END`: the refund node never runs."
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "The refusal uses Command, and that is 8.8's case exactly",
      body: [
        {
          t: "p",
          text: "`Command(goto=END)` makes the gate both decide and route, which 8.8 said is the right choice when the decision depends on something the node learned while running — here, the human's answer. Writing the decision to state for a separate router to read back would be 8.8's tell for a `Command` waiting to happen."
        },
        {
          t: "p",
          text: "And the interrupt is the **first** thing in the branch that pauses, with the action in a separate node — 9.7's re-execution rule, obeyed by construction rather than by care."
        }
      ]
    },
    { t: "h2", n: "05", id: "choose", text: "Static or dynamic?", sub: "Five differences" },
    {
      kind: "matrix",
      title: "Static for debugging, dynamic for anything where asking is itself logic",
      caption: "Five differences, and the last is the one that decides it in a codebase: **a static breakpoint breaks on a node rename** — it is configuration referring to a name, which 8.5 established is public structure — while a dynamic gate breaks only if you change the node it lives in. **Use static for debugging and for a blanket *never act unattended* policy. Use dynamic for anything where the decision to ask is itself logic**, which is most production approval.",
      cols: ["Static", "Dynamic"],
      rows: ["What it is", "When it pauses", "Payload", "Resuming", "Fragility"],
      cells: [
        [{ text: "configuration, no code", tone: "good" }, "a node you write"],
        [{ text: "every time", tone: "warn" }, { text: "on a condition", tone: "good" }],
        [
          { text: "no question, no answer", tone: "warn" },
          { text: "carries a payload and a response", tone: "good" }
        ],
        ["invoke(None)", "Command(resume=...)"],
        [
          { text: "a name: checked by compile()", tone: "crit" },
          { text: "breaks only if you change the node", tone: "good" }
        ]
      ],
      t: "diagram",
      id: "dg-9_8-05-4"
    },
    {
      t: "table",
      head: ["", "static (`interrupt_before`)", "dynamic (`interrupt()` in a node)"],
      rows: [
        ["what it is", "configuration, no code", "a node you write"],
        ["when it pauses", "every time", "on a condition"],
        ["payload", "no question, no answer", "carries a payload and a response"],
        ["resuming", "`invoke(None)`", "`Command(resume=...)`"],
        [
          "fragility",
          "refers to a name: checked by `compile()`, not by `invoke()`",
          "breaks only if you change the node"
        ]
      ]
    },
    {
      t: "p",
      text: "Use static for **debugging** and for a blanket *never act unattended* policy. Use dynamic for anything where the decision to ask is itself logic — which is most production approval, because approving everything is a workflow nobody sustains and approving nothing is not a gate."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Gating the preparation instead of the action",
      body: [
        {
          t: "p",
          text: "An approval gate placed before the node that drafts a refund pauses the run before anything worth approving exists. The reviewer approves an intention, and the node that actually issues the refund runs later without a pause."
        },
        {
          t: "p",
          text: "Put the interrupt immediately before the node with the side effect, and show the reviewer the exact arguments that node will use."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build an approval gate",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Build one gate for several actions. A policy says which of them need a human, and under which condition. The reviewer can approve, reject with a reason, or change the arguments. Write tests that would notice if the gate disappeared."
        }
      ],
      requirements: [
        "Small refunds pass, large ones ask, deletions always ask",
        "An unknown action asks",
        "A refusal never reaches the acting node",
        "Edited arguments are the ones that are used",
        "The tests assert `get_state(thread).next`"
      ],
      hint: "Let the gate return `Command(goto=...)` for every outcome, and add no normal edge to the acting node.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# one gate for several actions, with a policy as data, and tests that check the pause
# itself
POLICY = {
    "refund": lambda a: a["amount"] > 100,
    "delete_user": lambda a: True,
    "lookup": lambda a: False,
}
executed = []

class A(TypedDict):
    action: str
    args: dict
    result: str

def gate(state) -> Command[Literal["act", "__end__"]]:
    risky = POLICY.get(state["action"], lambda a: True)  # an unknown action always asks
    if not risky(state["args"]):
        return Command(goto="act")
    d = interrupt({"action": state["action"], "args": state["args"]})
    if d["type"] == "reject":
        return Command(goto=END, update={"result": "refused: " + d.get("reason", "")})
    return Command(goto="act", update={"args": d.get("args", state["args"])})

def act(state):
    executed.append((state["action"], state["args"]))
    return {"result": "done"}

g = StateGraph(A)
g.add_node("gate", gate)
g.add_node("act", act)
g.add_edge(START, "gate")
app = g.compile(checkpointer=InMemorySaver())

def start(thread, action, **args):
    t = {"configurable": {"thread_id": thread}}
    out = app.invoke({"action": action, "args": args, "result": ""}, t)
    return t, out

t, out = start("1", "lookup", id=7)
assert out["result"] == "done"
t, out = start("2", "refund", amount=50)
assert out["result"] == "done"
t, out = start("3", "refund", amount=500)
assert app.get_state(t).next == ("gate",)  # the pause is asserted
n = len(executed)
app.invoke(Command(resume={"type": "approve", "args": {"amount": 100}}), t)
assert executed[-1] == ("refund", {"amount": 100})
t, out = start("4", "delete_user", id=7)
print("asks:", out["__interrupt__"][0].value)
print(
    app.invoke(Command(resume={"type": "reject", "reason": "wrong user"}), t)["result"]
)
t, out = start("5", "drop_table")
assert app.get_state(t).next == ("gate",)  # unknown: asks
print("executed:", executed)`,
        out: `asks: {'action': 'delete_user', 'args': {'id': 7}}
refused: wrong user
executed: [('lookup', {'id': 7}), ('refund', {'amount': 50}), ('refund', {'amount': 100})]`,
        notes: [
          { t: "p", text: "The policy is data, so it can be reviewed and tested without reading the graph." },
          {
            t: "p",
            text: "An action that is missing in the policy asks. The other default would make every new tool run unattended."
          },
          {
            t: "p",
            text: "The gate is the only way into `act`. There is no normal edge that could run after a refusal."
          },
          { t: "p", text: "Each test asserts where the run stopped, not only the final result." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the approval gate that stopped existing",
      body: [
        {
          t: "p",
          text: "A graph gates a payment node. The breakpoint is passed per call, `invoke(..., interrupt_before=[\"send_payment\"])`, so that tests can run without it. Months later the node is renamed to `execute_payment`. The graph compiles, every test passes, and payments now execute unattended."
        },
        {
          t: "p",
          text: "The list names a node that no longer exists, and `invoke()` does not check it. There is no error and no pause, and the only symptom is an absence. The same list in `compile()` would have raised `Interrupt node ... not found` at start-up."
        },
        {
          t: "p",
          text: "Two defences. Put static breakpoints into `compile()`, where the name is checked. Better, use a dynamic gate: a node that calls `interrupt()` cannot be disabled by renaming anything, because the pause is code in front of the action. And write one test that asserts the pause: after `invoke`, `get_state(thread).next` must be the payment node. A gate is exactly the kind of thing you want failing loudly."
        }
      ]
    }
  ],
  takeaways: [
    "**A static breakpoint is configuration**: `interrupt_before=[\"node\"]`, with no code in the node.",
    "**Resume with `invoke(None)`**, not `Command(resume=...)` — a pause, not a prompt.",
    "**It takes the node name.** `compile()` checks the name, `invoke()` does not.",
    "**`update_state()` lets a human correct the state before the action runs.**",
    "**Which is what makes a breakpoint a gate rather than a delay.**",
    "**The edit goes through the reducers** — a correction appended to the accumulating key.",
    "**So editing a message means `add_messages`' id-based replacement**, not an append.",
    "**`interrupt_before` on the acting node gates the action**; `interrupt_after` gates one route to it.",
    "**So a path added later is covered by the first and bypasses the second.**",
    "**A dynamic gate decides for itself whether to ask** — skip, approve and refuse in one node.",
    "**The refusal uses `Command(goto=END)`**, which is 8.8's case: the node learned the decision.",
    "**And the interrupt comes first in the branch**, with the action in a separate node (9.7).",
    "**Static for debugging and blanket policies; dynamic when the decision to ask is logic.**",
    "**Assert that gated node names exist after compiling** — or use a dynamic gate that cannot drift."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "How do you resume from a static breakpoint added with interrupt_before?",
        options: [
          "Command(resume=True)",
          "invoke(None)",
          "update_state() then compile()",
          "Command(goto=...) to the next node"
        ],
        answer: 1,
        why: "A static breakpoint involves no interrupt() call, so nothing asked anything and there is no payload. It is a pause rather than a prompt, and invoke(None) simply continues from the recorded position. Command(resume=...) is for a dynamic interrupt, where the value you pass becomes the return value of the interrupt() call inside the node."
      },
      {
        stem: "A human corrects a value with update_state while a graph is paused. What happens to an accumulating key in that update?",
        options: [
          "Replaced, as update_state bypasses reducers",
          "Reduced, so a correction is appended",
          "Merged only if the key has no reducer",
          "Written to the checkpoint without merging"
        ],
        answer: 1,
        why: "update_state is an ordinary update, so every reducer applies exactly as it would for a node's return value. That is usually what you want for a trace, and it is a trap for message lists: appending a corrected message leaves both versions present. Editing a message requires add_messages' id-based replacement, passing the same id as the message being changed."
      },
      {
        stem: "Why prefer interrupt_before on the acting node over interrupt_after on the preparing node?",
        options: [
          "interrupt_after does not support update_state",
          "It gates the action itself, covering new paths",
          "interrupt_after pauses after side effects ran",
          "Only interrupt_before works with a checkpointer"
        ],
        answer: 1,
        why: "In a two-node graph the two produce the same pause, so the difference is the invariant rather than today's behaviour. Gating the acting node means every route into it passes the gate, including one added next year. Gating the preparing node protects the current path and silently leaves a new path unguarded — which is exactly the kind of regression nobody tests for."
      },
      {
        stem: "A gated node is renamed, but `invoke(..., interrupt_before=[old name])` is not changed. What happens?",
        options: [
          "invoke() raises an error for the unknown node",
          "The run no longer pauses, without any message",
          "The run pauses before every node instead",
          "LangGraph follows the rename by itself"
        ],
        answer: 1,
        why: "Only `compile(interrupt_before=...)` validates the names. The argument of `invoke` is compared with the nodes as they come up, and a name that never comes up never pauses anything. Put the gate into compile(), or better into a node."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Breakpoints and approval",
    questions: [
      {
        level: "core",
        q: "How would you add an approval step to an existing graph?",
        strong: "A strong answer distinguishes static from dynamic and picks for the case.",
        answer: [
          {
            t: "p",
            text: "Two options, and I would choose based on whether the decision to ask is itself logic."
          },
          {
            t: "p",
            text: "A static breakpoint is pure configuration — interrupt_before naming the acting node, with no code in the node at all. That is ideal for debugging or a blanket 'never act unattended' policy, and it can be added to a graph you did not write. You resume it with invoke(None), because nothing asked a question."
          },
          {
            t: "p",
            text: "A dynamic gate is a node that calls interrupt(), which is what you want when approval should depend on the request — above a threshold, irreversible actions, writes to production. Approving everything is a workflow nobody sustains, so in production this is usually the right one."
          },
          {
            t: "p",
            text: "Either way I would gate the acting node rather than the preparing one. In a simple graph those are the same pause, but gating the action means every route into it is covered including one added later, whereas gating the route protects today's path and silently leaves a new one unguarded."
          }
        ]
      },
      {
        level: "advanced",
        q: "What would you be careful about with a static breakpoint?",
        strong: "A strong answer names the rename drift and the reducer on edits.",
        answer: [
          { t: "p", text: "Two things, and the first is that it refers to a node by name string." },
          {
            t: "p",
            text: "interrupt_before refers to a node by name. compile() checks the name, so a rename is found at start-up. But the same argument also exists on invoke(), and there an unknown name is ignored: the graph runs, the tests pass, and the approval gate has stopped existing. For a payment or a deletion that is a serious silent regression."
          },
          {
            t: "p",
            text: "So I would set static gates only in compile(), and have a test that asserts the pause itself. Or prefer a dynamic gate, where the pause is code in front of the action and cannot be disabled by renaming anything."
          },
          {
            t: "p",
            text: "The second is what happens when a human edits state while paused. update_state is an ordinary update, so it goes through the reducers — I watched a correction get appended to an accumulating key rather than replacing it."
          },
          {
            t: "p",
            text: "That is fine for a trace and a trap for a message list: appending a corrected message leaves both versions in the history. Editing a message means using add_messages' id-based replacement, passing the same id as the message being corrected. Otherwise your 'edit' is an addition and the model sees both."
          }
        ]
      },
      {
        level: "core",
        q: "How would you decide which actions need human approval?",
        strong: "A strong answer bounds by reversibility and blast radius.",
        answer: [
          {
            t: "p",
            text: "By reversibility and blast radius, not by how confident the model seems — confidence is not a signal I can calibrate, and reversibility is a property of the action I can state."
          },
          {
            t: "p",
            text: "So: anything that moves money, sends a message to a third party, deletes data, or changes production configuration. Those are irreversible or externally visible, and the cost of a wrong one is not recoverable by retrying."
          },
          {
            t: "p",
            text: "Then I would add a threshold where one makes sense, which is what a dynamic gate is for. Refunds under a small amount auto-approve and larger ones pause — because gating everything produces a queue nobody works, and a gate that is always approved by reflex is worse than no gate, since it looks like a control and is not one."
          },
          {
            t: "p",
            text: "Structurally I would gate the acting node with interrupt_before rather than the node that prepares the action, so every route into it is covered including one someone adds later."
          },
          {
            t: "p",
            text: "And I would prefer a dynamic gate for anything load-bearing. A static one refers to a node by name, and passed per call the name is not checked. Whatever I use, there is a test that the run stops before the action."
          }
        ]
      }
    ]
  }
});
