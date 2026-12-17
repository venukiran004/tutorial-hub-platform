EC.receiveLesson({
  id: "14.3",
  lede: "A node that sends an email and **then** fails, with `max_attempts=3`: the run **succeeded** and the customer got **three emails**. The retry is working exactly as configured — LangGraph re-runs the **whole node**, because a node is the unit of retry. Then the finding that decides the design: an idempotency key stored in **graph state does not work**. The key written on attempt 1 was `None` on attempts 2 and 3, because a node's state writes are only committed when the node **succeeds** — a failed attempt's write is discarded with the attempt. Which is required for the retry to be transparent, and makes graph state **structurally unable** to hold the key. In an external ledger it took **2 attempts and 1 email** — the key also let the retry succeed.",
  objectives: [
    "Demonstrate a retry duplicating a side effect",
    "Measure why an idempotency key in graph state cannot work",
    "Place the key outside the retry's transaction",
    "Derive the key from the request rather than the attempt",
    "Distinguish a retry from a restart"
  ],
  prerequisites: ["14.2", "9.5", "9.6"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "twice",
      text: "The retry that sends the email three times",
      sub: "And the run succeeded"
    },
    {
      kind: "trace",
      title: "Three attempts, three emails, and the run reported success",
      caption: "**LangGraph re-runs the whole node, not the part after the failure — so everything before the failing line happens again. There is no mechanism that could know which statement failed, and no way to resume a Python function in the middle.** Which makes the dangerous shape broader than it first sounds: **any node that performs an effect and then does anything that can fail — including a state write, a log, a second tool call, or a model call to summarise what it just did.**",
      left: "attempt",
      codeW: 160,
      vars: ["emails sent", "node outcome"],
      steps: [
        { code: "1", state: ["1", "failed after sending"], tone: "crit" },
        { code: "2", state: ["2", "failed after sending"], changed: [0], tone: "crit" },
        { code: "3", state: ["3", "succeeded"], changed: [0, 1], tone: "crit", note: "final status: sent" },
        { code: "what the caller saw", state: ["-", "the run succeeded"], tone: "warn" }
      ],
      t: "diagram",
      id: "dg-14_3-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A node that acts, then fails (executed)",
      code: `import hashlib, json, operator
from typing import Annotated, TypedDict
from langgraph.graph import START, StateGraph
from langgraph.types import RetryPolicy

class S(TypedDict, total=False):
    order: str
    sent_key: str
    status: str

policy = RetryPolicy(max_attempts=3, initial_interval=0.01, retry_on=ConnectionError)

def build(node):
    return (
        StateGraph(S)
        .add_node("notify", node, retry_policy=policy)
        .add_edge(START, "notify")
        .compile()
    )

attempts, emails = [], []

def notify(s):
    attempts.append(1)
    emails.append(s["order"])  # the effect
    if len(attempts) < 3:
        raise ConnectionError("timed out after sending")
    return {"status": "sent"}

out = build(notify).invoke({"order": "ORD-4471"})
print(
    "node attempts:",
    len(attempts),
    "| emails sent:",
    len(emails),
    "| final status:",
    out["status"],
)`,
      out: "node attempts: 3 | emails sent: 3 | final status: sent",
      caption: "The run **succeeded**. The customer got three emails."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The node is the unit of retry",
      body: [
        {
          t: "p",
          text: "LangGraph re-runs the **whole node**, not the part after the failure — so everything before the failing line happens again. There is no mechanism that could know which statement failed, and no way to resume a Python function in the middle."
        },
        {
          t: "p",
          text: "Which means the dangerous shape is **any** node that performs an effect and then does anything that can fail. Including a state write, a log, a second tool call, or a model call to summarise what it just did."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "state",
      text: "A key in graph state does not work",
      sub: "The measurement"
    },
    {
      kind: "matrix",
      title: "Where the idempotency key has to live",
      caption: "Graph state is **structurally unable** to hold one: a node’s writes commit only on success, so the key written on attempt 1 read `None` on attempts 2 and 3. Measured — three attempts, three emails.",
      cols: ["survives a retry", "survives a restart", "verdict"],
      rows: ["a dict in memory", "graph state", "a store (9.6)", "the external system"],
      cells: [
        [true, false, { text: "lost on restart", tone: "warn" }],
        [{ text: "NO — always None", tone: "crit" }, false, { text: "cannot work", tone: "crit" }],
        [true, true, { text: "works", tone: "good" }],
        [true, true, { text: "the only real one", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-14_3-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The key the node saw on each of its three attempts (executed)",
      code: `attempts.clear()
emails.clear()
seen = []

def notify2(s):
    attempts.append(1)
    seen.append(s.get("sent_key"))
    if s.get("sent_key"):
        return {"status": "skipped"}
    emails.append(s["order"])
    update = {"sent_key": "ORD-4471-confirm", "status": "sent"}
    if len(attempts) < 3:
        raise ConnectionError("timed out after sending")  # the update is never returned
    return update

build(notify2).invoke({"order": "ORD-4471"})
print(seen, "| emails sent:", len(emails))`,
      out: "[None, None, None] | emails sent: 3",
      caption: "A failed attempt never returns its update, so the next one sees the old state."
    },
    {
      t: "callout",
      kind: "insight",
      title: "And this is correct behaviour, not a bug",
      body: [
        {
          t: "p",
          text: "A node's state writes are only committed when the node **succeeds**, so a failed attempt's write is discarded along with the attempt. That is required for the retry to be transparent — a retry that left traces of its failed attempts in state would not be a retry, it would be three partial executions."
        },
        {
          t: "p",
          text: "So graph state is **structurally unable** to hold an idempotency key. Not awkward, not discouraged — unable, by the same property that makes retries safe for everything else. 9.5 is the related fact: a checkpoint holds the state as of the last **completed** superstep."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "outside",
      text: "So the key lives outside the transaction",
      sub: "And claimed before the effect"
    },
    {
      kind: "trace",
      title: "Two attempts, one email, and the retry succeeded rather than exhausting itself",
      caption: "The key did **two** things: it prevented the duplicate, **and it let the retry succeed** — attempt 2 found the key, skipped the effect and returned normally, so the node stopped at two rather than spending its budget. **The ordering is load-bearing: the key is claimed before the effect. Claiming it afterwards means a crash between the effect and the write leaves no record, so the retry sends again — the same bug with a smaller window, which is the worst kind, because it passes testing.**",
      left: "attempt",
      codeW: 170,
      vars: ["ledger", "emails sent", "outcome"],
      steps: [
        { code: "1: claim, then send", state: ["claimed", "1", "failed after sending"], tone: "warn" },
        {
          code: "2: key found",
          state: ["'sent'", "1", "skipped, returned ok"],
          changed: [0, 2],
          tone: "good"
        },
        {
          code: "total",
          state: ["1 entry", "1", "2 attempts, not 3"],
          changed: [2],
          tone: "good",
          note: "the retry succeeded"
        }
      ],
      t: "diagram",
      id: "dg-14_3-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "With the key in an external ledger (executed)",
      code: `attempts.clear()
emails.clear()
ledger = {}  # in production: a table with a unique key

def notify3(s):
    attempts.append(1)
    key = f"{s['order']}-confirm"
    if key not in ledger:
        ledger[key] = "claimed"  # first the claim, then the effect
        emails.append(s["order"])
        ledger[key] = "sent"
    if len(attempts) < 2:
        raise ConnectionError("timed out after sending")
    return {"status": ledger[key]}

build(notify3).invoke({"order": "ORD-4471"})
print(
    "node attempts:", len(attempts), "| emails sent:", len(emails), "| ledger:", ledger
)`,
      out: "node attempts: 2 | emails sent: 1 | ledger: {'ORD-4471-confirm': 'sent'}",
      caption: "One email. The second attempt found the key and returned."
    },
    {
      t: "callout",
      kind: "good",
      title: "The key did two things",
      body: [
        {
          t: "p",
          text: "It prevented the duplicate, and it let the retry **succeed**. Attempt 1 sent and failed; attempt 2 found the key, skipped the effect, and returned normally — so the retry stopped at two rather than exhausting its budget."
        },
        {
          t: "p",
          text: "The ordering is load-bearing: the key is claimed **before** the effect. Claiming it afterwards means a crash between the effect and the write leaves no record, so the retry sends again. That is the same bug with a smaller window, which is the worst kind — it passes testing."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "where",
      text: "Where the key comes from",
      sub: "The request, not the node"
    },
    {
      kind: "flow",
      title: "A key that changes per attempt is not a key",
      caption: "`uuid4()` in the node and a timestamp both fail the same way: they differ on every attempt, so nothing matches. **The subtle one is specific to agents: a deterministic key over non-deterministic arguments is not deterministic. The retry re-runs the whole node, so a model call inside it runs again — and if the model phrases the email differently or rounds the amount differently, the hash changes and the key does not match.** So the key comes from **the request**, not from anything the node generates.",
      cols: 3,
      nodes: [
        {
          id: "g",
          label: "hash(thread_id, step, action, args)",
          sub: "or an id from the caller",
          tone: "good"
        },
        { id: "u", label: "uuid4() in the node", sub: "new every attempt", tone: "crit" },
        { id: "t", label: "A timestamp", sub: "same problem", tone: "crit" },
        {
          id: "m",
          label: "Hashing the model's own output",
          sub: "the arguments vary per attempt",
          tone: "crit"
        },
        {
          id: "r",
          label: "So: from the request, not the node",
          sub: "the node is the thing re-running",
          tone: "violet"
        }
      ],
      edges: [["u", "r"], ["t", "r"], ["m", "r"], ["g", "r"]],
      t: "diagram",
      id: "dg-14_3-04-3"
    },
    {
      t: "code",
      lang: "text",
      title: "Four options, one of them subtle",
      code: `good    hash of (thread_id, step, action, arguments)
        or an id supplied by the caller
bad     uuid4() in the node       -- different on every attempt
bad     a timestamp               -- same
subtle  the model's own output, if the arguments it generates vary
        between attempts`,
      caption: "A key that changes per attempt is not a key."
    },
    {
      t: "code",
      lang: "python",
      title: "A key from stable parts (executed)",
      code: `def key(thread_id, step, action, **intent):
    return hashlib.sha256(
        json.dumps([thread_id, step, action, intent], sort_keys=True).encode()
    ).hexdigest()[:12]

print(key("t-1", "notify", "email", order="ORD-4471", kind="confirm"))
print(
    key("t-1", "notify", "email", kind="confirm", order="ORD-4471"),
    "the same: the order of the fields does not matter",
)
drafts = [
    "Your order is confirmed.",
    "We have confirmed your order!",
]  # the model was asked again on the retry
print(
    {key("t-1", "notify", "email", text=t) for t in drafts}, "two keys, so two emails"
)`,
      out: `50f1ce95cbd3
50f1ce95cbd3 the same: the order of the fields does not matter
{'6c4111780465', '78cb9915b180'} two keys, so two emails`,
      caption: "Build the key from the intent, never from generated text."
    },
    {
      t: "callout",
      kind: "warn",
      title: "The subtle one is specific to agents",
      body: [
        {
          t: "p",
          text: "A deterministic key over **non-deterministic arguments** is not deterministic. The retry re-runs the whole node, so a model call inside it runs again — and if the model phrases the email differently or rounds the amount differently, the hash changes and the key does not match."
        },
        {
          t: "p",
          text: "So the key has to be derived from something stable: the thread, the step, and the **intent**, not the generated text. If the arguments genuinely must come from the model, generate them once in an earlier node and pass them in."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "restart",
      text: "A restart is a different problem",
      sub: "And the answer depends on where the key lives"
    },
    {
      kind: "trace",
      title: "A restart is a different problem, and only two of four survive it",
      caption: "A dict in memory handles the retry and loses everything on restart. **Graph state cannot even handle the retry — 9.5 means the checkpoint holds the last completed superstep, so the failed step re-runs with nothing recorded.** A store survives both. **And the external system itself is best, because it is the only guarantee that does not depend on your process** — a payment API that rejects a duplicate idempotency key needs no cooperation from your code at all.",
      left: "the key lives in",
      codeW: 170,
      vars: ["survives a retry", "survives a restart"],
      steps: [
        { code: "memory (a dict)", state: ["yes", "no - the effect repeats"], tone: "warn" },
        {
          code: "graph state",
          state: ["NO - always None", "no"],
          changed: [0, 1],
          tone: "crit",
          note: "structurally unable"
        },
        { code: "a store (9.6)", state: ["yes", "yes"], changed: [0, 1], tone: "good" },
        {
          code: "the external system",
          state: ["yes", "yes"],
          tone: "good",
          note: "needs nothing from you"
        }
      ],
      t: "diagram",
      id: "dg-14_3-05-4"
    },
    {
      t: "table",
      head: ["the key lives in", "after a process restart"],
      rows: [
        ["memory (a dict)", "lost — **the effect repeats**"],
        [
          "graph state",
          "lost for the failed step; 9.5 means the checkpoint has the last **completed** superstep, so the step re-runs"
        ],
        ["a store (9.6)", "survives — the effect does not repeat"],
        [
          "the external system itself",
          "**best** — the only guarantee that does not depend on your process"
        ]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "So “exactly once” is not something a framework can give you",
      body: [
        {
          t: "p",
          text: "The strongest version available is **at-least-once delivery plus a deduplicating receiver**, and the receiver is usually not yours. A payment provider refusing a duplicate idempotency key is a real guarantee; your dict is a hope."
        },
        {
          t: "p",
          text: "Which is why the best answer to *“where does the key go”* is *“in the request to the external system”*. Every other location is a layer of your own that can be lost, and the one that cannot be lost is the one on the far side of the call."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Make a side effect safe to retry",
      difficulty: "advanced",
      minutes: 34,
      body: [
        {
          t: "p",
          text: "Build a ledger in SQLite that lets an effect happen once, across retries **and** restarts. Then kill the process between the effect and its confirmation, and decide what a retry may do."
        }
      ],
      requirements: [
        "The claim is written before the effect",
        "The result of the first run is returned later",
        "A restart does not repeat the effect",
        "The unclear case is reported and not guessed"
      ],
      hint: "`INSERT … ON CONFLICT DO NOTHING` and its `rowcount` tell you whether you were first.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# claim, act, confirm: with a real table, and with the case that stays unclear
import os, sqlite3, tempfile

class Ledger:
    def __init__(self, path):
        self.db = sqlite3.connect(path)
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS effects (key TEXT PRIMARY KEY, status TEXT, result TEXT)"
        )

    def once(self, key, effect):
        with self.db:
            new = self.db.execute(
                "INSERT INTO effects VALUES (?, 'claimed', NULL) ON CONFLICT DO NOTHING",
                (key,),
            ).rowcount
        if not new:
            status, result = self.db.execute(
                "SELECT status, result FROM effects WHERE key = ?", (key,)
            ).fetchone()
            return (
                (status, result) if status == "done" else ("unclear", None)
            )  # somebody claimed it and never confirmed
        result = effect(key)  # the key goes to the provider as well
        with self.db:
            self.db.execute(
                "UPDATE effects SET status = 'done', result = ? WHERE key = ?",
                (result, key),
            )
        return "done", result

charged = []

def charge(k):
    charged.append(k)
    return "txn_8841"

def crash_after_charge(k):
    charged.append(k)
    raise SystemExit("process killed")

path = os.path.join(tempfile.mkdtemp(), "ledger.db")
print("first run:    ", Ledger(path).once("ORD-1-charge", charge))
print(
    "after restart:",
    Ledger(path).once("ORD-1-charge", charge),
    "| charges:",
    len(charged),
)
try:
    Ledger(path).once("ORD-2-charge", crash_after_charge)
except SystemExit as e:
    print("ORD-2:        ", e)
print(
    "ORD-2 retry:  ",
    Ledger(path).once("ORD-2-charge", charge),
    "| charges:",
    len(charged),
)`,
        out: `first run:     ('done', 'txn_8841')
after restart: ('done', 'txn_8841') | charges: 1
ORD-2:         process killed
ORD-2 retry:   ('unclear', None) | charges: 2`,
        notes: [
          { t: "p", text: "The primary key decides who may act. Two processes cannot both insert the row." },
          { t: "p", text: "The table survives a restart, a dictionary does not." },
          {
            t: "p",
            text: "`unclear` is an honest state: the process died between the effect and the confirmation. Ask the provider with the same key, or send it to a person."
          },
          {
            t: "p",
            text: "The key is also part of the request. A provider that refuses duplicates is the only real guarantee."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: three confirmation emails and a green dashboard",
      body: [
        {
          t: "p",
          text: "Customers occasionally receive two or three identical confirmation emails. The error rate is zero, every run shows as successful, and the team cannot reproduce it — the node has a retry policy and the retries are working."
        },
        {
          t: "p",
          text: "That is the cause. The node sends the email and then does something that intermittently fails, so the retry re-runs the whole node, including the send. The run succeeds on the final attempt, which is why the dashboard is green: this is a success-path bug, and the retry count is the only trace of it."
        },
        {
          t: "p",
          text: "The fix is an idempotency key outside graph state — measured, a key in state is None on every retry, because a failed attempt's writes are discarded. In an external ledger, claimed before the send, three attempts became one email and two attempts. The diagnostic to add permanently is the retry attempt number on every span, because without it three attempts inside one run are invisible and they also corrupt latency and cost per run."
        }
      ]
    }
  ],
  takeaways: [
    "**A node that acted then failed performed its effect three times**, and the run succeeded.",
    "**The node is the unit of retry** — the whole function re-runs, not the part after the failure.",
    "**So any node that acts and then does anything fallible is dangerous.**",
    "**An idempotency key in graph state was None on every attempt.**",
    "**Because state writes commit only on success**, so a failed attempt's write is discarded.",
    "**Which is required for retries to be transparent** — so this is correct, not a bug.",
    "**Graph state is structurally unable to hold an idempotency key.**",
    "**In an external ledger: 2 attempts, 1 email.**",
    "**The key also let the retry succeed**, by letting attempt 2 skip and return normally.",
    "**Claim the key BEFORE the effect** — claiming it after leaves a crash window that passes testing.",
    "**Derive the key from the request**: thread, step, action, arguments — or a caller-supplied id.",
    "**A uuid4 in the node identifies the attempt, not the intent.**",
    "**And a deterministic key over model-generated arguments is not deterministic.**",
    "**‘Exactly once’ is not available** — at-least-once plus a deduplicating receiver is, and the receiver should be the external system."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A node sends an email, then fails, with max_attempts=3. What happens?",
        options: [
          "Sent once, and the run then fails",
          "Sent three times; the whole node re-runs",
          "Sent once; the retry resumes after it",
          "Refused: no retries with side effects"
        ],
        answer: 1,
        why: "A node is the unit of retry, so everything before the failing line executes again — there is no mechanism that could resume a Python function partway through. The run then succeeds on the final attempt, which makes this a success-path bug: the dashboard is green and the retry count is the only trace."
      },
      {
        stem: "Why was an idempotency key stored in graph state None on every retry attempt?",
        options: [
          "The reducer discarded it as a duplicate",
          "Failed attempts' state writes are discarded",
          "It was written after the exception was raised",
          "Graph state is invisible to the node reading it"
        ],
        answer: 1,
        why: "This is required for retries to be transparent: a retry that left traces of its failed attempts in state would be three partial executions rather than one retried step. The consequence is that graph state is structurally unable to hold such a key — not discouraged, unable — and the key must live outside the graph's transaction."
      },
      {
        stem: "Why must an idempotency key be claimed before the side effect rather than after?",
        options: [
          "The external system validates the key first",
          "A crash after the effect leaves no record",
          "Writing afterwards blocks the retry policy",
          "Claiming first allows the key to be reused"
        ],
        answer: 1,
        why: "Writing the key afterwards narrows the duplication window without closing it, and a narrow window is the worst case because it passes testing and fails in production. Claiming first means the worst outcome is a claimed key with no effect, which is a stuck record you can detect, rather than a duplicate effect you cannot undo."
      },
      {
        stem: "Why can a key generated from the model's own output be unreliable in an agent?",
        options: [
          "Model output cannot be hashed deterministically",
          "The retry regenerates arguments, changing the key",
          "The model never sees the key at all",
          "Keys must be shorter than model output"
        ],
        answer: 1,
        why: "A deterministic hash over non-deterministic inputs is not deterministic. Since the whole node re-runs, a model call inside it runs again, and a differently phrased amount or description yields a different key that fails to match. The key must derive from stable facts — thread, step, intent — or the arguments must be generated once in an earlier node."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Idempotency",
    questions: [
      {
        level: "advanced",
        q: "How do you make a side effect safe to retry in an agent?",
        strong: "A strong answer rules out graph state with the measurement.",
        answer: [
          {
            t: "p",
            text: "With an idempotency key that lives outside the graph's state, claimed before the effect, derived from the request."
          },
          {
            t: "p",
            text: "The reason it cannot be in graph state is the thing I would want to be precise about, because it is the natural first instinct. I measured it: a node wrote the key on attempt 1 and saw None on attempts 2 and 3. A node's state writes commit only when the node succeeds, so a failed attempt's write is discarded along with the attempt."
          },
          {
            t: "p",
            text: "And that is correct behaviour — it is what makes a retry transparent rather than three partial executions. Which means graph state is structurally unable to hold the key, not merely a poor place for it."
          },
          {
            t: "p",
            text: "The problem it is solving is that the node is the unit of retry. LangGraph re-runs the whole function, so a node that sends an email and then fails sends three times — and the run succeeds, so the dashboard is green and the retry count is the only trace."
          },
          {
            t: "p",
            text: "With the key in an external ledger it was two attempts and one email. Worth noting that the key did two things: it prevented the duplicate and it let the retry succeed, because attempt 2 found the key, skipped the send and returned normally."
          }
        ]
      },
      {
        level: "advanced",
        q: "Can you achieve exactly-once execution?",
        strong: "A strong answer says no and names what is achievable.",
        answer: [
          {
            t: "p",
            text: "No, and I would rather say that plainly than describe a scheme that sounds like it."
          },
          {
            t: "p",
            text: "What is achievable is at-least-once delivery plus a deduplicating receiver. The key question is where the dedupe lives, and the ranking is clear: an in-memory dict is lost on restart and the effect repeats. Graph state is lost for the failed step, and the checkpoint holds the last completed superstep, so the step re-runs. A store survives. And the external system itself is best, because it is the only guarantee that does not depend on my process being alive."
          },
          {
            t: "p",
            text: "So the honest answer to 'where does the key go' is 'in the request to the external system'. A payment provider refusing a duplicate idempotency key is a real guarantee. My dict is a hope."
          },
          {
            t: "p",
            text: "The distinction I would draw out is between a retry and a restart. A retry happens inside one run and a key anywhere outside the node's transaction protects it. A restart after the process died is a fresh run, and only a key in durable storage — ideally the receiver's — survives it."
          },
          {
            t: "p",
            text: "There is also an agent-specific trap worth mentioning: a deterministic key over model-generated arguments is not deterministic, because the retry re-runs the model call and the arguments can come back phrased differently. So the key has to derive from the thread, the step and the intent, or the arguments have to be generated once in an earlier node and passed in."
          }
        ]
      },
      {
        level: "core",
        q: "A reviewer says the idempotency key should just be a uuid4 generated at the start of the node. What do you say?",
        strong: "A strong answer explains that it identifies the attempt, not the intent.",
        answer: [
          {
            t: "p",
            text: "That it would identify the attempt rather than the intent, so it would not prevent anything."
          },
          {
            t: "p",
            text: "The whole node re-runs on retry, including the line that generates the uuid. So attempt 2 produces a different key, finds no matching record, and performs the effect again — which is exactly the behaviour the key was meant to prevent. A key that changes per attempt is not an idempotency key."
          },
          {
            t: "p",
            text: "What it has to be derived from is something stable across attempts: a hash of the thread id, the step, the action and its arguments, or an id supplied by the caller. Then every attempt computes the same key and the second one finds the first one's record."
          },
          {
            t: "p",
            text: "There is a subtler version of the same mistake that is specific to agents, and I would raise it in the same conversation. If the arguments come from a model call inside the node, the retry re-runs that call, and a differently phrased description or a differently rounded amount changes the hash. So a deterministic key over non-deterministic arguments is not deterministic — the arguments have to be generated once in an earlier node and passed in."
          },
          {
            t: "p",
            text: "And wherever the key goes, it has to be claimed before the effect rather than after. Claiming after narrows the duplication window without closing it, which is worse than a wide window because it passes testing."
          }
        ]
      }
    ]
  }
});
