EC.receiveLesson({
  id: "14.6",
  lede: "A run fails at `ship` with the card already charged. The caller sees a `ConnectionError` — and the checkpointer still holds the **thread id**, the **checkpoint id**, `next: ('ship',)` and the completed steps. So a dead letter built from the exception alone is a complaint, and one built from the checkpoint is **actionable**. The measurement that makes the queue safe to drain: resuming with `invoke(None, cfg)` ran **only the failed step** — validate and charge did **not** run again, so the card was not charged twice. A queue whose entries can only be re-run from the start is a queue you dare not drain, so it fills up and becomes a list of things nobody did.",
  objectives: [
    "Inspect what a failed run leaves in the checkpointer",
    "Build a dead letter record that a human can act on",
    "Resume a failed run rather than re-running it",
    "Give the escalation path a condition at each hop",
    "Name the two things that make a dead letter queue useless"
  ],
  prerequisites: ["14.5", "10.8", "9.5"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "leaves",
      text: "What a failed run leaves behind",
      sub: "More than the exception"
    },
    {
      kind: "trace",
      title: "The exception is the smallest part of what survives",
      caption: "**Three fields carry the weight: `next` names the step that failed, the completed list says what already happened, and the `checkpoint_id` is what makes resuming possible at all.** One detail worth knowing: **the error is stored as a string, not an exception object — so a dead letter can report the failure but cannot re-raise it**, which is fine for a human and matters if you meant to branch on the exception type during an automatic drain.",
      left: "what you can read afterwards",
      codeW: 210,
      vars: ["value"],
      steps: [
        { code: "the caller's exception", state: ["ConnectionError: 503 after 3 attempts"], tone: "crit" },
        { code: "next", state: ["('ship',)"], changed: [0], tone: "violet", note: "the failed step" },
        { code: "completed", state: ["['validate', 'charge']"], changed: [0], tone: "violet" },
        {
          code: "checkpoint_id",
          state: ["1f1c3217-...-4ab0aab7faf5"],
          changed: [0],
          tone: "good",
          note: "makes resuming possible"
        },
        { code: "tasks[0] error", state: ["a STRING, not an exception"], changed: [0], tone: "warn" }
      ],
      t: "diagram",
      id: "dg-14_6-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Read from the checkpointer after the failure (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph
from langgraph.types import RetryPolicy

class S(TypedDict, total=False):
    order: str
    steps: Annotated[list[str], operator.add]
    handles: Annotated[dict, operator.or_]

ran, down = [], {"ship"}

def step(name, handle=None):
    def node(s):
        ran.append(name)
        if name in down:
            raise ConnectionError("warehouse API returned 503")
        return {"steps": [name], "handles": {name: handle} if handle else {}}

    return node

g = StateGraph(S)
for n, h in (("validate", None), ("charge", "txn_8841"), ("ship", None)):
    g.add_node(
        n,
        step(n, h),
        retry_policy=RetryPolicy(
            max_attempts=3, initial_interval=0.01, retry_on=ConnectionError
        ),
    )
g.add_edge(START, "validate")
g.add_edge("validate", "charge")
g.add_edge("charge", "ship")
app = g.compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "ORD-4471"}}

try:
    app.invoke({"order": "ORD-4471"}, cfg)
except ConnectionError as e:
    print("the caller saw:", type(e).__name__, "-", e)
snap = app.get_state(cfg)
print("next     :", snap.next)
print("completed:", snap.values["steps"])
print("tasks    :", [(t.name, t.error) for t in snap.tasks])
print(
    "has a checkpoint id:",
    bool(snap.config["configurable"]["checkpoint_id"]),
    "| attempts of ship:",
    ran.count("ship"),
)`,
      out: `the caller saw: ConnectionError - warehouse API returned 503
next     : ('ship',)
completed: ['validate', 'charge']
tasks    : [('ship', "ConnectionError('warehouse API returned 503')")]
has a checkpoint id: True | attempts of ship: 3`,
      caption: "The state is **not** lost."
    },
    {
      t: "callout",
      kind: "note",
      title: "And the error is stored as a string",
      body: [
        {
          t: "p",
          text: "Not as an exception object. So a dead letter can **report** the failure but cannot re-raise it — which is fine for a human, and worth knowing if you intended to branch on the exception type during an automatic drain."
        },
        {
          t: "p",
          text: "The three fields that matter are `next`, which names the step that failed; the completed steps, which say what already happened; and the `checkpoint_id`, which is what makes resuming possible at all."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "record",
      text: "The dead letter record",
      sub: "Two fields nobody thinks of"
    },
    {
      kind: "flow",
      title: "Two fields nobody thinks of, and both must be written when the step ran",
      caption: "**`effects_already_applied` tells the human the card is charged before they decide anything — without it they have to go and look, and under pressure they may not, which is how a refund gets issued twice or a shipment goes out for a cancelled order.** `compensation_handles` is 14.4's point: *“refund the card”* is not actionable and *“refund `txn_8841`”* is. **Both have to be captured when the step ran, because the system that would tell you later may be the one that failed.**",
      cols: 3,
      nodes: [
        {
          id: "e",
          label: "effects_already_applied: ['charge']",
          sub: "the card IS charged",
          tone: "violet"
        },
        {
          id: "l",
          label: "Without it, the human must go and look",
          sub: "and under pressure may not",
          tone: "crit"
        },
        {
          id: "d",
          label: "A double refund, or a cancelled order shipped",
          sub: "how it actually goes wrong",
          tone: "crit"
        },
        { id: "h", label: "compensation_handles: txn_8841", sub: "14.4 - actionable", tone: "violet" },
        {
          id: "w",
          label: "Captured when the step ran",
          sub: "the source may be what failed",
          tone: "good"
        }
      ],
      edges: [["e", "l"], ["l", "d"], ["h", "w"], ["e", "w"]],
      t: "diagram",
      id: "dg-14_6-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "What goes in (executed)",
      code: `EFFECTS = {"charge", "ship"}  # steps that change something outside

def dead_letter(app, cfg, error):
    s = app.get_state(cfg)
    t = next(t for t in s.tasks if t.error)
    done = s.values.get("steps", [])
    return {
        "thread_id": cfg["configurable"]["thread_id"],
        "checkpoint_id": s.config["configurable"]["checkpoint_id"],
        "failed_node": t.name,
        "error_type": type(error).__name__,
        "error": str(error),
        "completed_steps": done,
        "effects_already_applied": [x for x in done if x in EFFECTS],
        "compensation_handles": s.values.get("handles", {}),
    }

letter = dead_letter(app, cfg, ConnectionError("warehouse API returned 503"))
for k, v in letter.items():
    print(f"{k:24} {'(set)' if k == 'checkpoint_id' else v}")`,
      out: `thread_id                ORD-4471
checkpoint_id            (set)
failed_node              ship
error_type               ConnectionError
error                    warehouse API returned 503
completed_steps          ['validate', 'charge']
effects_already_applied  ['charge']
compensation_handles     {'charge': 'txn_8841'}`,
      caption: "`effects_already_applied` and the handles are what a person needs first. Add the time, the number of attempts and whether the customer has noticed."
    },
    {
      t: "callout",
      kind: "insight",
      title: "`effects_already_applied` and `compensation_handles`",
      body: [
        {
          t: "p",
          text: "The first tells the human **the card is charged** before they decide anything. Without it they have to go and look, and under pressure they may not — which is how a refund gets issued twice or a shipment goes out for an order that was cancelled."
        },
        {
          t: "p",
          text: "The second is 14.4's point: *“refund the card”* is not actionable and *“refund `txn_8841`”* is. Both of these have to be captured **when the step ran**, because the system that would tell you later may be the one that failed."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "resume",
      text: "Resuming rather than re-running",
      sub: "The property that makes draining safe"
    },
    {
      kind: "trace",
      title: "Only the failed step executed, so the card was not charged twice",
      caption: "**This is the property that makes a dead letter queue safe to drain automatically — and it depends on the call form: 10.8 measured that `invoke(input, cfg)` starts a new run and only `invoke(None, cfg)` resumes, so a drain written with the obvious call signature repeats every effect.** And **a queue whose entries can only be re-run from the start is a queue you dare not drain — so it fills up, nobody touches it, and it becomes a list of things nobody did.**",
      left: "step",
      codeW: 170,
      vars: ["extra executions", "effect repeated?"],
      steps: [
        { code: "validate", state: ["0", "no"], tone: "good" },
        { code: "charge", state: ["0", "no"], tone: "good", note: "not charged twice" },
        { code: "ship", state: ["1 - the failed one", "n/a"], changed: [0, 1], tone: "good" },
        {
          code: "with invoke(input, cfg)",
          state: ["all of them", "YES"],
          changed: [0, 1],
          tone: "crit",
          note: "a new run, not a resume"
        }
      ],
      t: "diagram",
      id: "dg-14_6-03-3"
    },
    {
      t: "code",
      lang: "python",
      title: "invoke(None, cfg) after fixing the dependency (executed)",
      code: `down.clear()
ran.clear()
out = app.invoke(None, cfg)
print("steps:", out["steps"], "| ran now:", ran)
ran.clear()
app.invoke({"order": "ORD-4471"}, cfg)
print("the wrong call, with an input, ran:", ran)`,
      out: `steps: ['validate', 'charge', 'ship'] | ran now: ['ship']
the wrong call, with an input, ran: ['validate', 'charge', 'ship']`,
      caption: "**Only the failed step** executed. The second call passes an input, so it starts again and charges the card twice."
    },
    {
      t: "code",
      lang: "python",
      title: "The last attempt as a node: error_handler (executed)",
      code: `from langgraph.errors import NodeError

queue = []

def to_queue(state, error: NodeError):
    queue.append(
        {"order": state["order"], "node": error.node, "error": str(error.error)}
    )
    return {"steps": ["parked"]}

def broken(s):
    raise ConnectionError("503")

h = (
    StateGraph(S)
    .add_node(
        "ship",
        broken,
        error_handler=to_queue,
        retry_policy=RetryPolicy(
            max_attempts=2, initial_interval=0.01, retry_on=ConnectionError
        ),
    )
    .add_edge(START, "ship")
    .compile()
)
print(h.invoke({"order": "ORD-9"})["steps"], queue)`,
      out: "['parked'] [{'order': 'ORD-9', 'node': 'ship', 'error': '503'}]",
      caption: "The handler runs after the last attempt. The run ends normally, so the caller can say *we are working on it*."
    },
    {
      t: "callout",
      kind: "good",
      title: "So the card was not charged twice",
      body: [
        {
          t: "p",
          text: "Which is the property that makes a dead letter queue safe to drain automatically. And it depends on the call form: 10.8 measured that `invoke(input, cfg)` starts a **new run** and only `invoke(None, cfg)` resumes — so a drain written with the obvious call signature repeats every effect."
        },
        {
          t: "p",
          text: "A queue whose entries can only be re-run from the start is a queue you **dare not drain**. So it fills up, nobody touches it, and it becomes a list of things nobody did — which is the most common fate of a dead letter queue."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "escalate",
      text: "The escalation path",
      sub: "With a condition at each hop"
    },
    {
      kind: "steps",
      title: "The escalation path, with a condition at each hop",
      caption: "The condition is the useful part — *“retry then escalate”* is not a policy because it does not say when the retry is **wrong**. And the page hop is distinguished by blast radius, which is a count rather than a judgement.",
      items: [
        {
          label: "retry",
          desc: "the error is transient AND the step is idempotent",
          tone: "good",
          code: "automatic"
        },
        {
          label: "degrade",
          desc: "a partial answer is useful AND can be labelled",
          tone: "good",
          code: "automatic"
        },
        {
          label: "compensate",
          desc: "effects applied AND every one is reversible",
          tone: "warn",
          code: "automatic"
        },
        {
          label: "dead letter",
          desc: "none of the above, and the record is actionable",
          tone: "crit",
          code: "a human, eventually"
        },
        { label: "page", desc: "many runs are failing, not one", tone: "crit", code: "a human, now" }
      ],
      t: "diagram",
      id: "dg-14_6-04-0"
    },
    {
      t: "dl",
      items: [
        [
          "**retry**",
          "The error is transient **and** the step is idempotent (14.2, 14.3). Automatic, bounded, no human."
        ],
        [
          "**degrade**",
          "A partial answer is useful **and** can be labelled (14.5). Automatic, and the user is told."
        ],
        [
          "**compensate**",
          "Effects have been applied **and** can be undone (14.4). Automatic if every applied step is compensable."
        ],
        [
          "**dead letter**",
          "None of the above, and the record is complete enough to act on. A human, eventually."
        ],
        ["**page**", "The failure is affecting **many** runs, not one. A human, now."]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The condition is the useful part",
      body: [
        {
          t: "p",
          text: "*“Retry then escalate”* is not a policy, because it does not say when the retry is **wrong**. 14.3 measured a retry that succeeded while sending three emails — no amount of escalation logic would have caught that, because nothing escalated."
        },
        {
          t: "p",
          text: "And the page hop is distinguished by **blast radius**, not severity. One run failing badly is a dead letter; fifty runs failing the same way is an incident, and the difference is a count rather than a judgement."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "useless",
      text: "The two things that make the queue useless",
      sub: "Both organisational"
    },
    {
      kind: "flow",
      title: "Alert on the age of the oldest entry, not the depth",
      caption: "**A depth of 3 that is four days old is worse than a depth of 40 that is five minutes old: depth measures arrival rate, age measures whether anyone is acting** — and the second is the actual failure mode. Both killers are organisational: **no owner makes it a log file with extra steps, and no classification makes 500 entries of one cause read as 500 problems.** The metric for the mechanism itself: **what fraction of dead letters a human resolved by an action that could have been automated.**",
      cols: 3,
      nodes: [
        { id: "o", label: "No owner", sub: "a log file with extra steps", tone: "crit" },
        { id: "c", label: "No classification", sub: "500 entries, one cause", tone: "crit" },
        { id: "a", label: "Alert on AGE, not depth", sub: "age says if anyone is acting", tone: "good" },
        {
          id: "g",
          label: "Group by error type + failed node",
          sub: "which turns it into a bug report",
          tone: "good"
        },
        {
          id: "m",
          label: "Metric: resolutions that could be automated",
          sub: "high = too eager an escalation",
          tone: "violet"
        }
      ],
      edges: [["o", "a"], ["c", "g"], ["a", "m"], ["g", "m"]],
      t: "diagram",
      id: "dg-14_6-05-4"
    },
    {
      t: "ol",
      items: [
        "**No owner.** A queue nobody is paged about is a log file with extra steps.",
        "**No classification.** 500 entries of one cause read as 500 problems."
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Alert on the age of the oldest entry, not the depth",
      body: [
        {
          t: "p",
          text: "A depth of 3 that is four days old is worse than a depth of 40 that is five minutes old. Depth measures arrival rate; **age** measures whether anyone is acting — and the second is the failure mode of a dead letter queue."
        },
        {
          t: "p",
          text: "For classification, the error type plus the failed node is enough to group them, and the grouping is what turns a queue into a bug report."
        }
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "And the metric for the mechanism itself",
      body: [
        {
          t: "p",
          text: "What **fraction** of dead letters were resolved by a human action that could have been automated. If it is high, the escalation condition is too eager — usually a retry predicate that excluded something it should have retried, which 14.2's deny-list default makes likely."
        },
        {
          t: "p",
          text: "That is the one metric that tells you the escalation path is mis-tuned rather than that the system is failing, and the two look identical from the queue depth."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build a dead letter path",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Build a dead letter queue for the order graph: group the entries, alert the owner when the oldest entry is too old, and drain the queue by **resuming** each run. Prove that no card is charged twice."
        }
      ],
      requirements: [
        "One record per failed run, built from the checkpoint",
        "Groups by node and error type",
        "The alert depends on age",
        "The drain runs only the failed step"
      ],
      hint: "`app.invoke(None, {'configurable': {'thread_id': ...}})` continues a run.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a queue that can be drained: grouped, with age, an owner, and a resume instead of a
# new run
from collections import Counter
from datetime import datetime, timedelta, timezone

now = datetime(2026, 3, 15, tzinfo=timezone.utc)
OWNER = {"ship": "logistics", "charge": "payments"}

down.add("ship")
letters = []
for i, days in enumerate((4, 1, 0)):
    c = {"configurable": {"thread_id": f"ORD-{i}"}}
    try:
        app.invoke({"order": f"ORD-{i}"}, c)
    except ConnectionError as e:
        letters.append(
            {
                **dead_letter(app, c, e),
                "first_seen": now - timedelta(days=days),
                "tries": 0,
            }
        )

def dashboard(letters):
    groups = Counter((l["failed_node"], l["error_type"]) for l in letters)
    oldest = max((now - l["first_seen"]).days for l in letters) if letters else 0
    print(
        f"{len(letters)} open, groups {dict(groups)}, oldest {oldest} days",
        "-> page " + OWNER[letters[0]["failed_node"]] if oldest > 2 else "",
    )

def drain(letters, max_tries=2):
    left = []
    for l in letters:
        if l["tries"] >= max_tries:
            left.append(l)
            continue  # a person has to look
        try:
            app.invoke(None, {"configurable": {"thread_id": l["thread_id"]}})
        except ConnectionError:
            left.append({**l, "tries": l["tries"] + 1})
    return left

dashboard(letters)
letters = drain(letters)
print("still down, tries:", [l["tries"] for l in letters])
down.clear()
ran.clear()
letters = drain(letters)
print("drained, left:", len(letters), "| steps that ran:", ran)`,
        out: `3 open, groups {('ship', 'ConnectionError'): 3}, oldest 4 days -> page logistics
still down, tries: [1, 1, 1]
drained, left: 0 | steps that ran: ['ship', 'ship', 'ship']`,
        notes: [
          { t: "p", text: "Three entries with one cause are one problem. The groups show that." },
          {
            t: "p",
            text: "The alert uses the **age** of the oldest entry. The number of entries only shows how many arrive."
          },
          { t: "p", text: "The drain resumes. `validate` and `charge` did not run again." },
          {
            t: "p",
            text: "The number of tries is limited, so a letter that can never work does not stay in a loop."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the queue with 4,000 entries and no owner",
      body: [
        {
          t: "p",
          text: "A team adds a dead letter queue. Six months later it holds 4,000 entries, the oldest from the week it was built, and nobody has drained it. The reason given is that re-running an entry might charge a customer twice."
        },
        {
          t: "p",
          text: "That reason is correct for how the drain was written, and it is why the queue is unusable. A re-run from the start repeats every completed step, so draining is dangerous — and a queue you dare not drain stops being a recovery mechanism and becomes a list of things nobody did."
        },
        {
          t: "p",
          text: "The fix is to store the thread id and checkpoint id on every entry and resume rather than re-run, which measured executes only the failed step, leaving the earlier charge untouched. The call form matters: passing input starts a new run and only passing None resumes. Then two organisational changes — an owner who is paged, and an alert on the age of the oldest entry rather than the depth, since a depth of 3 that is four days old is the worse signal. And grouping by error type plus failed node, so 4,000 entries resolve into the handful of causes they actually are."
        }
      ]
    }
  ],
  takeaways: [
    "**A failed run leaves the thread id, checkpoint id, `next` and completed steps** in the checkpointer.",
    "**So a dead letter from the exception alone is a complaint**, and one from the checkpoint is actionable.",
    "**The error is stored as a string**, so a drain cannot branch on its type.",
    "**Two non-obvious fields**: effects already applied, and compensation handles.",
    "**The first prevents a double refund** by telling the human what already happened.",
    "**The second must be captured when the step ran** — the system that would tell you later may be the one that failed.",
    "**Resuming ran only the failed step**, so the card was not charged twice.",
    "**Which depends on the call form**: `invoke(None, cfg)` resumes, `invoke(input, cfg)` starts a new run (10.8).",
    "**A queue you dare not drain becomes a list of things nobody did.**",
    "**Five escalation hops**, each with a condition: retry, degrade, compensate, dead letter, page.",
    "**The condition is the useful part** — ‘retry then escalate’ does not say when the retry is wrong.",
    "**The page hop is distinguished by blast radius**, not severity — a count, not a judgement.",
    "**Alert on the age of the oldest entry, not the depth.**",
    "**And measure what fraction of dead letters a human resolved by something automatable** — that reveals a too-eager escalation."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A run fails at a step. What does the checkpointer still hold?",
        options: [
          "Nothing; the failed superstep rolls back",
          "Ids, the failed step in `next`, and done steps",
          "Only the original input to the run",
          "The full exception object for re-raising"
        ],
        answer: 1,
        why: "The run stopped before the failing step committed, so the state as of the last completed superstep survives along with the identity of what was next. That is what makes a dead letter actionable rather than a complaint. The error itself is stored as a string, not an exception, so a drain can report it but cannot branch on its type."
      },
      {
        stem: "Why is resuming a failed run different from re-running it?",
        options: [
          "Resuming skips input validation",
          "Only the failed step runs; done effects stay",
          "Re-running uses a different checkpointer",
          "Resuming bypasses the retry policy"
        ],
        answer: 1,
        why: "Measured, a resumed run executed only the step that had failed — the earlier validate and charge did not run again. That is the property that makes automatic draining safe, and it depends on the call form: passing input starts a new run and only passing None resumes, so a drain written with the obvious signature repeats every effect."
      },
      {
        stem: "Which two fields make a dead letter record actionable rather than merely informative?",
        options: [
          "The timestamp and the error message",
          "Effects applied and compensation handles",
          "The thread id and the retry count",
          "The failed node and the error type"
        ],
        answer: 1,
        why: "A human deciding what to do needs to know the card is already charged before they act, or a refund gets issued twice. And 'refund the card' is not actionable where 'refund txn_8841' is — both have to be captured at the moment the step ran, because the system that would tell you afterwards may be the one that failed."
      },
      {
        stem: "What should a dead letter queue alert on?",
        options: [
          "Queue depth, to show the failure rate",
          "Oldest entry's age: is anyone acting?",
          "The rate of change of depth",
          "The number of distinct error types"
        ],
        answer: 1,
        why: "A depth of 3 that is four days old is worse than a depth of 40 that is five minutes old. The characteristic failure of a dead letter queue is not that it fills quickly but that nobody drains it, and only age detects that. Grouping by error type plus failed node is the complementary step, turning a queue into a bug report."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Dead letters",
    questions: [
      {
        level: "core",
        q: "What happens when every recovery mechanism has failed?",
        strong: "A strong answer builds the record from the checkpoint.",
        answer: [
          {
            t: "p",
            text: "It goes to a dead letter record built from the checkpoint rather than from the exception, because the exception alone is a complaint and the checkpoint is actionable."
          },
          {
            t: "p",
            text: "I measured what survives a failure: the thread id, the checkpoint id, the name of the failed step in `next`, and the list of completed steps. So the record can say exactly where it stopped and what had already happened."
          },
          {
            t: "p",
            text: "The two fields I would insist on beyond the obvious ones are the effects already applied and the compensation handles. The first tells whoever picks it up that the card is charged before they decide anything — without it they have to go and look, and under pressure they may not, which is how a refund gets issued twice. The second is that 'refund the card' is not actionable and 'refund txn_8841' is, and that identifier has to be captured when the step ran, because the system that would tell you later may be the one that failed."
          },
          {
            t: "p",
            text: "One detail: the checkpointer stores the error as a string rather than an exception object. Fine for a human, and worth knowing if you intended an automatic drain to branch on the exception type."
          },
          {
            t: "p",
            text: "And I would want the escalation conditions written out rather than implied — retry if transient and idempotent, degrade if a labelled partial answer is useful, compensate if the applied effects are reversible, dead letter otherwise, and page if the failure is affecting many runs rather than one."
          }
        ]
      },
      {
        level: "advanced",
        q: "Why do dead letter queues usually end up unused?",
        strong: "A strong answer names the drain safety problem and the ownership gap.",
        answer: [
          { t: "p", text: "Two reasons, and the first is technical in a way that is fixable." },
          {
            t: "p",
            text: "Entries can only be re-run from the start, so draining might repeat an effect — charge a customer twice, send a second email. So nobody drains it, it fills up, and it becomes a list of things nobody did. That is the most common fate of one."
          },
          {
            t: "p",
            text: "The fix is to store the thread and checkpoint ids and resume rather than re-run. I measured a resumed run executing only the failed step, with the earlier charge untouched. It depends on the call form, which is easy to get wrong: passing input starts a new run and only passing None resumes."
          },
          {
            t: "p",
            text: "The second reason is organisational. A queue nobody is paged about is a log file with extra steps, and the right alert is the age of the oldest entry rather than the depth — a depth of 3 that is four days old is worse than a depth of 40 that is five minutes old, because age is what measures whether anyone is acting."
          },
          {
            t: "p",
            text: "The other half of that is classification. 500 entries of one cause read as 500 problems, and error type plus failed node is enough to group them. That is what turns a queue into a bug report."
          },
          {
            t: "p",
            text: "And the metric I would track about the mechanism itself is what fraction of dead letters a human resolved by an action that could have been automated. If that is high, the escalation condition is too eager — usually a retry predicate that excluded something it should have retried, which the deny-list default makes likely."
          }
        ]
      },
      {
        level: "advanced",
        q: "What would you put in front of a human reviewing a dead letter?",
        strong: "A strong answer designs for the decision, not the diagnosis.",
        answer: [
          {
            t: "p",
            text: "The decision they have to make, with everything needed to make it on one screen — not the trace, which is for diagnosis afterwards."
          },
          {
            t: "p",
            text: "So at the top: what the user asked for, what has already happened to the world, and what the options are. 'The card was charged £148.50 as transaction txn_8841. The shipment was not created. You can resume, refund, or escalate.' Those three facts and three buttons are the review."
          },
          {
            t: "p",
            text: "The effects-already-applied field is the one I would not compromise on, because without it the reviewer has to go and look in another system, and under pressure they may not — which is how a refund gets issued twice."
          },
          {
            t: "p",
            text: "Resume has to actually resume, not re-run. I measured that a resumed run executes only the failed step, so the earlier charge is untouched — but that depends on the call form, and a drain written with the obvious signature starts a new run and repeats everything. If resume is not safe, the button should not be there."
          },
          {
            t: "p",
            text: "Then grouping, because 500 entries from one cause read as 500 problems. Error type plus failed node is enough, and it turns the queue into a bug report — which is usually the more valuable output, since the individual entries are symptoms."
          },
          {
            t: "p",
            text: "And the trace link last, for the cases where the decision is not obvious. Leading with the trace is the common mistake: it is the right artefact for the engineer who will fix the cause and the wrong one for the person who has to decide what to do about this customer now."
          }
        ]
      }
    ]
  }
});
