EC.receiveLesson({
  id: "14.4",
  lede: "A four-step plan — reserve, charge, ship, email — fails at **ship**. Measured: the card is charged and nothing has shipped, so doing nothing leaves the customer paying for an order that does not exist, which is **worse than the original failure**. Compensating runs in **reverse order**, because the compensations have the same dependencies as the steps, inverted. Then the step that forces the design: move the email to **position 1** and a failure at step 2 is **unrecoverable** — an email cannot be un-sent, and a correction is a second effect, not an undo. So the rule is not stylistic: **non-compensable steps go last**, because any failure before them is recoverable and any failure after them is not — which makes a planner's step ordering a **correctness property**.",
  objectives: [
    "Run a plan that fails partway and inspect the resulting state",
    "Compensate in reverse order and explain why the order matters",
    "Identify steps that cannot be compensated",
    "Derive the ordering rule and make it checkable",
    "Say what a saga has to record, and where"
  ],
  prerequisites: ["14.3", "11.6"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "halfway",
      text: "A plan that fails halfway",
      sub: "And why doing nothing is worse"
    },
    {
      kind: "trace",
      title: "The card is charged and nothing has shipped",
      caption: "**Doing nothing leaves the customer paying for an order that does not exist — which is worse than the original failure, because the original failure was recoverable and this state is a support ticket.** That is the whole argument for compensation: not that a half-finished plan is untidy, but that the partial state is a **worse** state than either the start or the finish, and nothing in the graph will move it on its own.",
      left: "step",
      codeW: 160,
      vars: ["reserved", "charged", "shipped", "emailed"],
      steps: [
        { code: "reserve stock", state: ["True", "False", "False", "False"], tone: "good" },
        { code: "charge the card", state: ["True", "True", "False", "False"], changed: [1], tone: "good" },
        {
          code: "ship",
          state: ["True", "True", "False", "False"],
          tone: "crit",
          note: "warehouse API down"
        },
        {
          code: "do nothing",
          state: ["True", "True", "False", "False"],
          tone: "crit",
          note: "a support ticket"
        }
      ],
      t: "diagram",
      id: "dg-14_4-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Four steps, failing at the third (executed)",
      code: `world = {"reserved": False, "charged": False, "shipped": False, "emailed": False}

def do(key):
    def act():
        world[key] = True

    return act

def undo(key):
    def act():
        world[key] = False

    return act

def ship():
    raise ConnectionError("warehouse API down")

STEPS = {
    "reserve stock": (do("reserved"), undo("reserved")),
    "charge the card": (do("charged"), undo("charged")),
    "ship": (ship, None),
    "email the customer": (do("emailed"), None),
}  # None: cannot be undone

def run(plan):
    done = []
    for name in plan:
        try:
            STEPS[name][0]()
            done.append(name)
        except ConnectionError as e:
            return done, f"{name} ({e})"
    return done, None

done, failed = run(list(STEPS))
print("completed:", done, "\\nfailed at:", failed, "\\nworld    :", world)`,
      out: `completed: ['reserve stock', 'charge the card'] 
failed at: ship (warehouse API down) 
world    : {'reserved': True, 'charged': True, 'shipped': False, 'emailed': False}`,
      caption: "The card is charged and nothing has shipped."
    },
    {
      t: "p",
      text: "Doing nothing leaves the customer paying for an order that does not exist — which is **worse than the original failure**, because the original failure was recoverable and this state is a support ticket."
    },
    {
      t: "h2",
      n: "02",
      id: "reverse",
      text: "Compensating in reverse",
      sub: "And why the order is not arbitrary"
    },
    {
      kind: "flow",
      title: "Reverse order is a rule you adopt because it is cheap and always safe",
      caption: "**The compensations have the steps' dependencies, inverted.** Releasing stock before refunding is harmless here — but in a system where **the refund needs the reservation record to look up the transaction**, it is not, **and reasoning about which case you are in, per plan, is more expensive than always going in reverse.** Which is usually the right trade for a recovery path: **the code least likely to be exercised and most likely to be wrong.**",
      cols: 3,
      nodes: [
        { id: "l", label: "Last done, first undone", sub: "charge, then reserve", tone: "good" },
        { id: "d", label: "Compensations inherit the dependencies", sub: "inverted", tone: "accent" },
        {
          id: "r",
          label: "A refund may need the reservation record",
          sub: "so order can matter",
          tone: "warn"
        },
        {
          id: "p",
          label: "Deciding per plan costs more than the rule",
          sub: "always reverse",
          tone: "violet"
        },
        {
          id: "e",
          label: "Least exercised, most likely wrong",
          sub: "so prefer the cheap rule",
          tone: "teal"
        }
      ],
      edges: [["l", "d"], ["d", "r"], ["r", "p"], ["p", "e"]],
      t: "diagram",
      id: "dg-14_4-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Unwinding (executed)",
      code: `def compensate(done):
    for name in reversed(done):
        back = STEPS[name][1]
        print(f"  {name:19}", "undone" if back else "CANNOT BE UNDONE")
        if back:
            back()

compensate(done)
print(world)`,
      out: `  charge the card     undone
  reserve stock       undone
{'reserved': False, 'charged': False, 'shipped': False, 'emailed': False}`,
      caption: "Last done, first undone."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The compensations have the steps' dependencies, inverted",
      body: [
        {
          t: "p",
          text: "Releasing stock before refunding is harmless in this example. In a system where the refund needs the reservation record to look up the transaction, it is not — and reasoning about which case you are in, per plan, is more expensive than always going in reverse."
        },
        {
          t: "p",
          text: "So reverse order is a rule you adopt because it is cheap and always safe, not because every plan requires it. That is usually the right trade for a recovery path, which is the code least likely to be exercised and most likely to be wrong."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "noncomp",
      text: "The step that cannot be undone",
      sub: "The same plan, reordered"
    },
    {
      kind: "flow",
      title: "A correction is a second effect, not an undo",
      caption: "**An email is not compensable. Neither is a webhook delivered to a third party, a message posted to a channel, or a file written to someone else's bucket. Sending “please disregard” does not restore the previous state — the customer has now been told two things and trusts neither.** Which is why the **category** matters more than the mechanism: most of the literature is about *how* to compensate, and the part that decides whether your plan is correct is **which steps you cannot.**",
      cols: 3,
      nodes: [
        { id: "e", label: "'your order is confirmed' - sent", sub: "then the charge failed", tone: "crit" },
        { id: "u", label: "Can it be un-sent? No", sub: "not an undo", tone: "crit" },
        {
          id: "c",
          label: "'Please disregard' is a second effect",
          sub: "two statements, neither trusted",
          tone: "crit"
        },
        {
          id: "o",
          label: "Also: webhooks, channel posts, others' buckets",
          sub: "the same category",
          tone: "warn"
        },
        {
          id: "w",
          label: "So the question is which steps you cannot undo",
          sub: "not how to undo them",
          tone: "violet"
        }
      ],
      edges: [["e", "u"], ["u", "c"], ["c", "o"], ["o", "w"]],
      t: "diagram",
      id: "dg-14_4-03-3"
    },
    {
      t: "code",
      lang: "python",
      title: "With the email moved to step 1 (executed)",
      code: `done, failed = run(["email the customer", "reserve stock", "charge the card", "ship"])
print("failed at:", failed)
compensate(done)`,
      out: `failed at: ship (warehouse API down)
  charge the card     undone
  reserve stock       undone
  email the customer  CANNOT BE UNDONE`,
      caption: "The customer has been told their order is confirmed. It is not."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A correction is a second effect, not an undo",
      body: [
        {
          t: "p",
          text: "An email is not compensable. Neither is a webhook delivered to a third party, a message posted to a channel, or a file written to someone else's bucket. Sending *“please disregard”* does not restore the previous state — the customer has now been told two things and trusts neither."
        },
        {
          t: "p",
          text: "Which is why the category matters more than the mechanism. Most of the saga literature is about **how** to compensate; the part that decides whether your plan is correct is **which steps you cannot**."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "rule",
      text: "So the ordering rule is forced",
      sub: "Non-compensable steps go last"
    },
    {
      kind: "steps",
      title: "Non-compensable steps go last",
      caption: "Not a style choice — a **correctness property**. With the email last, a failure anywhere is recoverable. Move it to step 1 and any failure after it is not, because a correction email is a second effect rather than an undo.",
      items: [
        {
          label: "reserve stock",
          desc: "compensation: release the reservation",
          tone: "good",
          code: "reversible"
        },
        {
          label: "charge the card",
          desc: "compensation: refund txn_8841 — capture the handle NOW",
          tone: "good",
          code: "reversible"
        },
        {
          label: "create the shipment",
          desc: "compensation: cancel the shipment",
          tone: "good",
          code: "reversible"
        },
        {
          label: "email the customer",
          desc: "nothing can un-send it — so it must go last",
          tone: "crit",
          code: "FINAL"
        }
      ],
      t: "diagram",
      id: "dg-14_4-04-0"
    },
    {
      t: "code",
      lang: "text",
      title: "Same steps, same compensations, different semantics",
      code: `reserve, charge, ship, email     a failure anywhere is recoverable
email, reserve, charge, ship     a failure after step 1 is not`,
      caption: "The ordering is a **correctness property**, not a style choice."
    },
    {
      t: "callout",
      kind: "warn",
      title: "And a planner has no reason to know this",
      body: [
        {
          t: "p",
          text: "11.6's planner generates the step list from the task. Nothing in a tool's name or description tells it that `send_email` is irreversible and `reserve_stock` is not — so the ordering constraint has to be **metadata on the tool**, checked before execution."
        },
        {
          t: "p",
          text: "The check is mechanical: if any non-compensable step is followed by a compensable one, the plan is reorderable and should be reordered. If it cannot be reordered because of a real dependency, the plan needs a human (14.6) rather than an attempt."
        },
        {
          t: "code",
          lang: "python",
          title: "The check, before the plan runs (executed)",
          code: `def check(plan):
    """A step that cannot be undone must not stand before one that can."""
    for i, name in enumerate(plan):
        later = [n for n in plan[i + 1 :] if STEPS[n][1]]
        if STEPS[name][1] is None and later:
            return f"{name!r} runs before {later}"
    return "ok"

print(
    check(list(STEPS)),
    "|",
    check(["email the customer", "reserve stock", "charge the card", "ship"]),
)`,
          out: "ok | 'email the customer' runs before ['reserve stock', 'charge the card']",
          caption: "Run it on every plan that a model has written. It costs nothing and it needs no model."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "record",
      text: "What a saga records, and where",
      sub: "Not in the thing it compensates"
    },
    {
      kind: "flow",
      title: "The handle is the part people forget, and a failed compensation is a dead letter",
      caption: "14.3's measurement applies directly — **a failed attempt's state writes are discarded, so the compensation log cannot live in graph state.** It goes to a store or a table, **written as each step completes.** And **“refund the card” is not actionable while “refund transaction `txn_8841`” is: the record has to capture whatever identifier the compensation will need, at the moment the step runs, because it may not be derivable afterwards — especially if the failure is the system that would have told you.**",
      cols: 3,
      nodes: [
        { id: "s", label: "Not graph state", sub: "14.3: failed writes are discarded", tone: "crit" },
        {
          id: "l",
          label: "A store or a table, per completed step",
          sub: "step, args, result, time, handle",
          tone: "good"
        },
        {
          id: "h",
          label: "'refund txn_8841', not 'refund the card'",
          sub: "capture it when the step runs",
          tone: "violet"
        },
        {
          id: "n",
          label: "It may not be derivable later",
          sub: "the failure may be that system",
          tone: "warn"
        },
        {
          id: "d",
          label: "A failed compensation is a dead letter",
          sub: "14.6 - not a retry loop",
          tone: "crit"
        }
      ],
      edges: [["s", "l"], ["l", "h"], ["h", "n"], ["n", "d"]],
      t: "diagram",
      id: "dg-14_4-05-4"
    },
    {
      t: "p",
      text: "14.3's measurement applies directly: a failed attempt's state writes are discarded. So the compensation log cannot live in graph state — it goes to a store or a table, written as each step **completes**."
    },
    {
      t: "code",
      lang: "text",
      title: "Per completed step",
      code: "step, arguments, result, timestamp, compensation handle",
      caption: "The handle is the part people forget."
    },
    {
      t: "callout",
      kind: "good",
      title: "“Refund the card” is not actionable",
      body: [
        {
          t: "p",
          text: "*“Refund transaction `txn_8841`”* is. So the record has to capture whatever identifier the compensation will need, at the moment the step runs — because it may not be derivable afterwards, especially if the failure is the system that would have told you."
        },
        {
          t: "p",
          text: "And if compensation itself fails, that is a **dead letter** (14.6), not a retry loop. A failed compensation is the one case where a human genuinely has to look, because the system is now in a state no code path anticipated."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Undo a half-finished plan",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Build the saga as a graph. Each step stores the handle that its undo needs. A failure routes to a node that undoes the steps in reverse order. If an undo fails too, the case goes to a person with the exact handle."
        }
      ],
      requirements: [
        "Handles are stored when the step runs",
        "Undo in reverse order",
        "The step that cannot be undone comes last",
        "A failed undo names the transaction for a person"
      ],
      hint: "Give every step a conditional edge: to the next step, or to `unwind` if `failed` is set.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a saga as a graph: handles are stored when a step runs, and a failed undo goes to a
# person
import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph

class S(TypedDict, total=False):
    order: str
    handles: Annotated[
        list[dict], operator.add
    ]  # what an undo will need, in the order of the steps
    failed: str
    undone: Annotated[list[str], operator.add]
    manual: Annotated[list[str], operator.add]

provider = {"refund_works": True}

def step(name, handle, ok=True):
    def node(s):
        if not ok:
            return {"failed": f"{name}: service down"}
        return {"handles": [{"step": name, "handle": f"{handle}_{s['order']}"}]}

    return node

def unwind(s):
    undone, manual = [], []
    for h in reversed(s["handles"]):
        if h["step"] == "charge" and not provider["refund_works"]:
            manual.append(f"refund {h['handle']} by hand")
        else:
            undone.append(f"{h['step']} {h['handle']}")
    return {"undone": undone, "manual": manual}

def build(ship_ok):
    g = StateGraph(S)
    steps = [
        ("reserve", step("reserve", "res")),
        ("charge", step("charge", "txn")),
        ("ship", step("ship", "shp", ship_ok)),
        ("email", step("email", "msg")),
    ]
    for name, node in steps:
        g.add_node(name, node)
    g.add_node("unwind", unwind)
    g.add_edge(START, "reserve")
    g.add_edge("unwind", END)
    for (a, _), b in zip(steps, [n for n, _ in steps[1:]] + [END]):
        g.add_conditional_edges(
            a, lambda s, b=b: "unwind" if s.get("failed") else b, ["unwind", b]
        )
    return g.compile()

for title, ship_ok, refund in (
    ("all fine", True, True),
    ("ship fails", False, True),
    ("ship and refund fail", False, False),
):
    provider["refund_works"] = refund
    out = build(ship_ok).invoke({"order": "17"})
    print(
        f"{title:21} undone={out.get('undone', [])} for a person={out.get('manual', [])}"
    )`,
        out: `all fine              undone=[] for a person=[]
ship fails            undone=['charge txn_17', 'reserve res_17'] for a person=[]
ship and refund fail  undone=['reserve res_17'] for a person=['refund txn_17 by hand']`,
        notes: [
          {
            t: "p",
            text: "The handle is stored with the step. After the failure nobody has to search for the transaction."
          },
          { t: "p", text: "A step reports its failure as a value, so the graph can route to `unwind`." },
          { t: "p", text: "The email is the last step. If it fails, the order is still correct." },
          {
            t: "p",
            text: "In production each handle is also written to a table outside the graph, because an exception inside a node discards its update (14.3)."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the planner that emailed first",
      body: [
        {
          t: "p",
          text: "A plan-and-execute agent handles order fulfilment. Its planner, given 'confirm this order', produces: email the customer, reserve stock, charge the card, create the shipment. It works until the payment provider has an outage, and then customers hold confirmations for orders that were never charged."
        },
        {
          t: "p",
          text: "The ordering is wrong and the planner had no way to know it. Nothing in the name or description of `send_email` says it is irreversible, so the model put the customer-facing step first because that reads as helpful. Measured, the same four steps with the email last make every failure recoverable; with the email first, any failure after step 1 is not — and a 'please disregard' email is a second effect, not an undo."
        },
        {
          t: "p",
          text: "The fix is metadata rather than prompting: mark each tool compensable or not, and check the generated plan before executing it. If a non-compensable step is followed by a compensable one, reorder; if a real dependency prevents reordering, send the plan to a human instead of attempting it. And the compensation log goes to a store rather than graph state, with the handle each undo will need — 'refund txn_8841', not 'refund the card' — because a failed attempt's state writes are discarded."
        }
      ]
    }
  ],
  takeaways: [
    "**A plan that failed at step 3 left the card charged and nothing shipped.**",
    "**Doing nothing is worse than the original failure** — the failure was recoverable, this is a ticket.",
    "**Compensate in reverse order**: the compensations carry the steps' dependencies, inverted.",
    "**Reverse is adopted for being cheap and always safe**, not because every plan requires it.",
    "**With a non-compensable step first, a later failure is unrecoverable.**",
    "**A correction is a second effect, not an undo.**",
    "**An email, a webhook, a channel message and someone else's bucket are all non-compensable.**",
    "**So non-compensable steps go last** — failures before them are recoverable, after them are not.",
    "**Which makes the plan's ordering a correctness property.**",
    "**A planner cannot know which tools are reversible**, so it is metadata on the tool.",
    "**The check is mechanical**: a non-compensable step followed by a compensable one is reorderable.",
    "**If a real dependency blocks reordering, the plan needs a human** (14.6).",
    "**The compensation log goes to a store, not graph state** — failed attempts' writes are discarded (14.3).",
    "**And it must record the compensation handle** — ‘refund txn_8841’, not ‘refund the card’."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A plan fails after charging the card but before shipping. Why is doing nothing the worst option?",
        options: [
          "The retry policy will not fire again",
          "A paying customer has no order",
          "The checkpoint can no longer resume",
          "The expired reservation corrupts state"
        ],
        answer: 1,
        why: "The original failure was a warehouse API being unavailable, which is transient and recoverable. Leaving the charge in place converts it into an inconsistent state that no automatic path will resolve, and the customer experiences it as being billed for nothing. Compensation exists to keep a failure from becoming an inconsistency."
      },
      {
        stem: "Why must compensating actions run in reverse order?",
        options: [
          "The checkpointer requires reverse order",
          "They mirror the steps' dependencies, inverted",
          "Forward order double-compensates step one",
          "It minimises the total number of calls"
        ],
        answer: 1,
        why: "A refund may need the reservation record to locate the transaction, so releasing the reservation first can break it. Whether a given plan has such a dependency is more expensive to determine than simply always unwinding in reverse — a good trade for a recovery path, which is the code least exercised and most likely to be wrong."
      },
      {
        stem: "Why do non-compensable steps have to go last?",
        options: [
          "They are usually the slowest steps",
          "Their position sets what is recoverable",
          "They cannot be retried at all",
          "Planners generate them last by default"
        ],
        answer: 1,
        why: "Measured on the same four steps: with the email last, a failure anywhere can be unwound; with the email first, a failure at step 2 leaves the customer holding a confirmation for an order that was never charged. The step list is therefore a correctness property rather than a stylistic choice, and a correction email is a second effect, not an undo."
      },
      {
        stem: "Where does the compensation log belong, and why?",
        options: [
          "In graph state, checkpointed with the run",
          "Outside the graph, as failed writes vanish",
          "In the tool's own response payload",
          "In the dead letter queue from the start"
        ],
        answer: 1,
        why: "The same mechanism that makes an in-state idempotency key useless applies here: writes commit only when a node succeeds, so the log of what to undo would be lost exactly when a step fails. It must be written externally as each step completes, including the handle the undo will need — 'refund txn_8841' rather than 'refund the card'."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Saga and compensation",
    questions: [
      {
        level: "advanced",
        q: "How would you handle an agent plan that fails halfway through?",
        strong: "A strong answer compensates in reverse and records handles.",
        answer: [
          {
            t: "p",
            text: "By compensating the completed steps in reverse order, from a log written outside the graph."
          },
          {
            t: "p",
            text: "The reason it matters is that the partial state is often worse than the failure. I ran a four-step plan — reserve, charge, ship, email — that failed at ship, and the result was a charged card and no shipment. The original failure was a transient API outage; the state left behind is a customer paying for nothing."
          },
          {
            t: "p",
            text: "Reverse order because the compensations carry the steps' dependencies inverted — a refund may need the reservation record to find the transaction. Rather than reason about that per plan, I would always reverse, because this is the code path least likely to be exercised and most likely to be wrong."
          },
          {
            t: "p",
            text: "The log has to live in a store rather than graph state, for the reason I measured elsewhere: a failed attempt's state writes are discarded, so the record of what to undo disappears exactly when a step fails. It is written as each step completes."
          },
          {
            t: "p",
            text: "And each entry needs the compensation handle. 'Refund the card' is not actionable; 'refund transaction txn_8841' is — and that identifier may not be derivable later, especially if the thing that failed is the system that would have told you."
          }
        ]
      },
      {
        level: "advanced",
        q: "What do you do about steps that cannot be undone?",
        strong: "A strong answer makes ordering a checked property.",
        answer: [
          { t: "p", text: "Put them last, and check that mechanically rather than trusting the planner." },
          {
            t: "p",
            text: "The measurement that convinced me is that the same four steps have different failure semantics depending on order. With the email last, a failure anywhere is recoverable. With the email first, a failure at step 2 leaves the customer holding a confirmation for an order that was never charged — and an email cannot be un-sent. A 'please disregard' is a second effect, not an undo; the customer has now been told two things and trusts neither."
          },
          {
            t: "p",
            text: "So the step ordering is a correctness property, not a style choice. And a planner has no reason to know it — nothing in a tool's name or description says send_email is irreversible while reserve_stock is not. In fact a model will tend to put the customer-facing step first, because that reads as helpful."
          },
          {
            t: "p",
            text: "Which means compensability has to be metadata on the tool and the check runs before execution: if any non-compensable step is followed by a compensable one, the plan is reorderable and gets reordered. If a genuine dependency prevents that, the plan goes to a human rather than being attempted."
          },
          {
            t: "p",
            text: "The same category covers webhooks to third parties, messages posted to channels, and files written to someone else's storage. And if a compensation itself fails, that is a dead letter rather than a retry loop — it is the one case where a human genuinely has to look, because the system is in a state no code path anticipated."
          }
        ]
      },
      {
        level: "core",
        q: "How would you test a compensation path?",
        strong: "A strong answer forces the failure at each step deliberately.",
        answer: [
          {
            t: "p",
            text: "By forcing a failure at every step in turn and asserting the world is back where it started — because this is the code path least likely to run naturally and most likely to be wrong."
          },
          {
            t: "p",
            text: "So for an n-step plan I would have n tests: fail at step 1, fail at step 2, and so on. Each one runs the plan, triggers the failure, runs the compensation, and then asserts on the external state rather than on the log — the log says what the code thought it did."
          },
          {
            t: "p",
            text: "The case that catches real bugs is failing at the last step, because that is where the most compensations have to run and where the reverse ordering actually matters. A plan that fails at step 1 has nothing to undo."
          },
          {
            t: "p",
            text: "I would also test that a compensation failing is handled, since that is the one case that genuinely needs a human — the system is then in a state no code path anticipated, so it should become a dead letter rather than a retry loop."
          },
          {
            t: "p",
            text: "And there is a check that is not a test: assert at plan-construction time that no non-compensable step is followed by a compensable one. That is a property of the plan rather than of a run, so it catches the ordering bug before anything executes — which matters when a planner is generating the plan, because it will generate a different one tomorrow."
          }
        ]
      }
    ]
  }
});
