EC.receiveLesson({
  id: "14.5",
  lede: "The intuitive way to get partial results — fan out to five sources and let the broken ones fail — **does not work**. Measured: one exception in one parallel branch failed the whole superstep, and the three branches that **had succeeded** never reached the caller. With a checkpointer their results are saved for a resume, but the run still has no answer, which is the opposite of what k-of-N needs. So partial results require catching **inside** the node, which turns the failure into **data**: 3 of 5 arrived, the run completed, and a gather step owns the threshold. Then the budget, checked in the **router** before the next call rather than after it — and exiting through a node that **produces** something, because a budget that raises has spent the money and thrown away the work.",
  objectives: [
    "Show that one failing branch ends the run, and what happens to the branches that succeeded",
    "Implement k-of-N by catching inside the node",
    "Put the threshold decision in the gather step",
    "Implement a spend budget checked in the router",
    "Name the three budgets and the one that catches a loop"
  ],
  prerequisites: ["14.4", "8.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "cannot",
      text: "You cannot get partial results by letting branches fail",
      sub: "The measurement"
    },
    {
      kind: "trace",
      title: "Three branches finished and their results went with the failing one",
      caption: "**And that is correct, not a flaw: a superstep is a transaction — either all of its writes commit or none do — because committing a partial superstep would leave state no node had agreed on.** It is the same property that makes 14.3's retry transparent, where a failed attempt leaves no trace. **Correct, and the exact opposite of what partial results need, which is why k-of-N is not a configuration setting.**",
      left: "branch",
      codeW: 160,
      vars: ["finished?", "its writes"],
      steps: [
        { code: "docs, tickets, wiki", state: ["yes", "run ends"], tone: "crit" },
        { code: "crm", state: ["no - ConnectionError", "none"], changed: [0, 1], tone: "crit" },
        { code: "billing", state: ["no", "none"], tone: "crit" },
        {
          code: "the run",
          state: ["raised", "nothing committed"],
          changed: [0, 1],
          tone: "crit",
          note: "a superstep is a transaction"
        }
      ],
      t: "diagram",
      id: "dg-14_5-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Five sources, two of them down (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph

class S(TypedDict, total=False):
    found: Annotated[list[str], operator.add]
    errors: Annotated[list[str], operator.add]
    answer: str

DOWN = {"crm", "billing"}

def raising(name):
    def node(s):
        if name in DOWN:
            raise ConnectionError(f"{name} is down")
        return {"found": [name]}

    return node

def build(make, gather=lambda s: {}, saver=None):
    g = StateGraph(S)
    g.add_node("gather", gather)
    for n in ("docs", "crm", "tickets", "billing", "wiki"):
        g.add_node(n, make(n))
        g.add_edge(START, n)
        g.add_edge(n, "gather")
    return g.compile(checkpointer=saver)

try:
    build(raising).invoke({})
except ConnectionError as e:
    print("the whole run raised:", e, "| the caller has: nothing")

app, cfg = build(raising, saver=InMemorySaver()), {"configurable": {"thread_id": "1"}}
try:
    app.invoke({}, cfg)
except ConnectionError:
    pass
DOWN.clear()  # later, both systems are back
print("resumed with a checkpointer:", sorted(app.invoke(None, cfg)["found"]))
DOWN.update({"crm", "billing"})`,
      out: `the whole run raised: billing is down | the caller has: nothing
resumed with a checkpointer: ['billing', 'crm', 'docs', 'tickets', 'wiki']`,
      caption: "One exception in one parallel node ends the run. A checkpointer makes it possible to continue **later**. It does not give you an answer now."
    },
    {
      t: "callout",
      kind: "insight",
      title: "And that is correct, not a flaw",
      body: [
        {
          t: "p",
          text: "The state moves from one superstep to the next only when all its branches have finished, because a partial step would leave state that no node had agreed on. Three branches finished, and the run stopped with the failing one. A checkpointer stores their writes as *pending*, so that a resume does not repeat them."
        },
        {
          t: "p",
          text: "It is the same property that makes 14.3's retry transparent — a failed attempt leaves no trace. Correct, and the exact opposite of what partial results need, which is why k-of-N is not a configuration setting."
        }
      ]
    },
    { t: "h2", n: "02", id: "inside", text: "So catch inside the node", sub: "Failure becomes data" },
    {
      kind: "flow",
      title: "k-of-N needs the catch INSIDE the node",
      cols: 5,
      caption: "Letting the branches raise ended the run, and the three results that were **already there** reached nobody. A checkpointer keeps them for a resume, but there is still no partial answer. Guarded, 3 of 5 arrived and the run completed.",
      nodes: [
        { id: "docs", label: "docs", sub: "ok", tone: "good" },
        { id: "tix", label: "tickets", sub: "ok", tone: "good" },
        { id: "wiki", label: "wiki", sub: "ok", tone: "good" },
        { id: "crm", label: "crm", sub: "down", tone: "crit" },
        { id: "bill", label: "billing", sub: "down", tone: "crit" },
        { id: "gather", label: "gather", sub: "3 of 5 — proceed, and LABEL it", tone: "accent" }
      ],
      edges: [
        ["docs", "gather"],
        ["tix", "gather"],
        ["wiki", "gather"],
        ["crm", "gather", null, "dashed"],
        ["bill", "gather", null, "dashed"]
      ],
      t: "diagram",
      id: "dg-14_5-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The same five sources, guarded (executed)",
      code: `def guarded(name):
    node = raising(name)

    def safe(s):
        try:
            return node(s)
        except ConnectionError as e:
            return {"errors": [str(e)]}

    return safe

out = build(guarded).invoke({})
print("succeeded:", out["found"], "\\nfailed   :", out["errors"])`,
      out: `succeeded: ['docs', 'tickets', 'wiki'] 
failed   : ['billing is down', 'crm is down']`,
      caption: "The run **completed**."
    },
    {
      t: "trace",
      kind: "state",
      title: "Five sources: fail loudly or degrade",
      caption: "The same two systems are down in both runs.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 165, label: "START" },
          { id: "gather", x: 412, y: 165, label: "gather" },
          { id: "docs", x: 228, y: 55, label: "docs" },
          { id: "crm", x: 228, y: 110, label: "crm" },
          { id: "tickets", x: 228, y: 165, label: "tickets" },
          { id: "billing", x: 228, y: 220, label: "billing" },
          { id: "wiki", x: 228, y: 275, label: "wiki" },
          { id: "__end__", x: 595, y: 165, label: "END" }
        ],
        edges: [
          ["__start__", "billing", "", false],
          ["__start__", "crm", "", false],
          ["__start__", "docs", "", false],
          ["__start__", "tickets", "", false],
          ["__start__", "wiki", "", false],
          ["billing", "gather", "", false],
          ["crm", "gather", "", false],
          ["docs", "gather", "", false],
          ["tickets", "gather", "", false],
          ["wiki", "gather", "", false],
          ["gather", "__end__", "", false]
        ],
        width: 640,
        height: 330
      },
      runs: [
        {
          label: "two are down, guarded",
          frames: [
            {
              label: "billing + crm + docs + tickets + wiki",
              active: ["billing", "crm", "docs", "tickets", "wiki"],
              done: [],
              ups: [
                ["billing", "{errors: [billing is down]}"],
                ["crm", "{errors: [crm is down]}"],
                ["docs", "{found: [docs]}"],
                ["tickets", "{found: [tickets]}"],
                ["wiki", "{found: [wiki]}"]
              ],
              rows: [
                ["found", null, "[docs, tickets, wiki]", true],
                ["errors", null, "[billing is down, crm is down]", true]
              ],
              next: ["gather"],
              note: ""
            },
            {
              label: "gather",
              active: ["gather"],
              done: ["billing", "crm", "docs", "tickets", "wiki"],
              ups: [["gather", "{answer: from 3 of 5, missing: billing, crm}"]],
              rows: [
                ["found", "[docs, tickets, wiki]", "[docs, tickets, wiki]", false],
                ["errors", "[billing is down, crm is down]", "[billing is down, crm is down]", false],
                ["answer", null, "from 3 of 5, missing: billing, crm", true]
              ],
              next: ["__end__"],
              note: "The failures arrive as values in `errors`."
            }
          ]
        },
        {
          label: "all systems up",
          frames: [
            {
              label: "billing + crm + docs + tickets + wiki",
              active: ["billing", "crm", "docs", "tickets", "wiki"],
              done: [],
              ups: [
                ["billing", "{found: [billing]}"],
                ["crm", "{found: [crm]}"],
                ["docs", "{found: [docs]}"],
                ["tickets", "{found: [tickets]}"],
                ["wiki", "{found: [wiki]}"]
              ],
              rows: [["found", null, "[billing, crm, docs, tickets, wiki]", true], ["errors", null, "[]", true]],
              next: ["gather"],
              note: ""
            },
            {
              label: "gather",
              active: ["gather"],
              done: ["billing", "crm", "docs", "tickets", "wiki"],
              ups: [["gather", "{answer: from 5 of 5, missing: nothing}"]],
              rows: [
                ["found", "[billing, crm, docs, tickets, wiki]", "[billing, crm, docs, tickets, wiki]", false],
                ["errors", "[]", "[]", false],
                ["answer", null, "from 5 of 5, missing: nothing", true]
              ],
              next: ["__end__"],
              note: "Five branches, one superstep."
            }
          ]
        }
      ]
    },
    {
      t: "p",
      text: "The node is now a `try`/`except` that **always returns**, writing either to `found` or to `errors`. Which means the failure is a value in state rather than an exception — and a value can be routed on, counted, and reported to the user."
    },
    {
      t: "callout",
      kind: "mental",
      title: "This is the general move",
      body: [
        {
          t: "p",
          text: "Anywhere you want to survive a partial failure, the failure has to stop being an exception and start being data. 8.7 found the related hazard: a join node ran with one branch incomplete and read `'<unset>'` silently — so “always returns” has to mean “always returns something the gather step can tell apart”."
        },
        {
          t: "p",
          text: "Hence the separate `errors` key. A gather step that can only see `found` cannot distinguish two sources being down from two sources having nothing to say."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "threshold",
      text: "The gather step owns the threshold",
      sub: "One line, and it is a product decision"
    },
    {
      kind: "trace",
      title: "A threshold, not whatever arrived",
      caption: "The same 3 of 5 passes at k=3 and fails the run at k=4, **which makes it a product decision rather than a tuning knob.** And the label is the rest of it: **a run that answers from 1 of 5 sources and does not say so is worse than an error, because the user cannot tell the answer is partial and will act on it as if it were complete.** *“I could not reach the billing system, so this excludes your balance”* **is a degraded answer; the same text without the caveat is a wrong answer. That sentence costs one string.**",
      left: "threshold",
      codeW: 150,
      vars: ["3 of 5 arrived", "and if unlabelled"],
      steps: [
        { code: "k = 1 of 5", state: ["proceed", "a wrong answer"], tone: "warn" },
        { code: "k = 3 of 5", state: ["proceed", "a wrong answer"], tone: "good", note: "label it" },
        { code: "k = 4 of 5", state: ["FAIL the run", "-"], changed: [0, 1], tone: "crit" },
        { code: "k = 5 of 5", state: ["FAIL the run", "-"], tone: "crit" }
      ],
      t: "diagram",
      id: "dg-14_5-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "3 of 5 arrived (executed)",
      code: `for k in (1, 3, 4, 5):
    print(
        f"threshold k={k} of 5 ->",
        "proceed" if len(out["found"]) >= k else "FAIL the run",
    )`,
      out: `threshold k=1 of 5 -> proceed
threshold k=3 of 5 -> proceed
threshold k=4 of 5 -> FAIL the run
threshold k=5 of 5 -> FAIL the run`,
      caption: "It has to be a **threshold**, not “whatever arrived”."
    },
    {
      t: "callout",
      kind: "warn",
      title: "And the degraded answer has to be labelled",
      body: [
        {
          t: "p",
          text: "A run that answers from 1 of 5 sources and does not say so is **worse than an error**, because the user cannot tell the answer is partial and will act on it as if it were complete."
        },
        {
          t: "p",
          text: "*“I could not reach the billing system, so this does not include your current balance”* is a degraded answer. The same text without the caveat is a **wrong answer**. That sentence is the entire difference, and it costs one string."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "budget",
      text: "A budget that caps a run's spend",
      sub: "Checked in the router"
    },
    {
      kind: "trace",
      title: "Four calls, and the fifth was never made",
      caption: "**The check belongs in the router, before the next call — checking afterwards tells you that you have already overspent, which is a report rather than a budget.** And **it exits through a node that produces something, not by raising: a budget that raises has spent the money and thrown away the work, the worst of both.** The exhausted run returns its partial answer, labelled — the same rule as the k-of-N case.",
      left: "router check",
      codeW: 160,
      vars: ["spent", "next call allowed?"],
      steps: [
        { code: "before call 1", state: ["$0.000", "yes"], tone: "good" },
        { code: "before call 4", state: ["$0.036", "yes"], changed: [0], tone: "good" },
        { code: "before call 5", state: ["$0.048", "NO - cap $0.05"], changed: [0, 1], tone: "warn" },
        {
          code: "exit",
          state: ["$0.048", "partial answer, labelled"],
          changed: [1],
          tone: "violet",
          note: "not an exception"
        }
      ],
      t: "diagram",
      id: "dg-14_5-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "$0.05 at $0.012 a call (executed)",
      code: `class B(TypedDict, total=False):
    calls: Annotated[int, operator.add]
    answer: str

PRICE, BUDGET = 0.012, 0.05

def can_pay(s):
    return "work" if (s.get("calls", 0) + 1) * PRICE <= BUDGET else "finish"

g = StateGraph(B)
g.add_node("work", lambda s: {"calls": 1})
g.add_node(
    "finish",
    lambda s: {"answer": f"partial answer, budget used up after {s['calls']} calls"},
)
g.add_conditional_edges(START, can_pay, ["work", "finish"])
g.add_conditional_edges("work", can_pay, ["work", "finish"])
r = g.compile().invoke({})
print("calls made:", r["calls"], f"| spent: \${r['calls'] * PRICE:.3f} |", r["answer"])`,
      out: "calls made: 4 | spent: $0.048 | partial answer, budget used up after 4 calls",
      caption: "Checked **before** the next call, not after it."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Two things about where and how it exits",
      body: [
        {
          t: "p",
          text: "The check belongs in the **router**, before the next call. Checking afterwards tells you that you have already overspent, which is a report rather than a budget."
        },
        {
          t: "p",
          text: "And it exits through a node that **produces** something, not by raising. A budget that raises has spent the money **and** thrown away the work — the worst of both. The exhausted run should return its partial answer, labelled, which is the same rule as the k-of-N case."
        }
      ]
    },
    { t: "h2", n: "05", id: "three", text: "Three budgets", sub: "And the one that catches a loop" },
    {
      kind: "flow",
      title: "A recursion limit for structural loops, a call budget for semantic ones",
      caption: "**A loop that is making progress by LangGraph's reckoning never hits the recursion limit — and that default is 10007 supersteps, which at $0.012 a call is roughly $120 before anything stops it.** So the call budget is the much smaller number and the one that catches a silent loop. **All three belong in the config and are read in the router, which also makes them testable without reaching into the graph.**",
      cols: 3,
      nodes: [
        { id: "c", label: "Cost: dollars per run", sub: "the one on the bill", tone: "good" },
        { id: "n", label: "Calls: model calls per run", sub: "no pricing table needed", tone: "violet" },
        { id: "w", label: "Wall time: the one a user notices", sub: "latency per run", tone: "good" },
        {
          id: "r",
          label: "recursion_limit defaults to 10007",
          sub: "~$120 at $0.012 a call",
          tone: "crit"
        },
        {
          id: "s",
          label: "So: structural loops vs semantic ones",
          sub: "both, in the config",
          tone: "teal"
        }
      ],
      edges: [["c", "s"], ["n", "r"], ["r", "s"], ["w", "s"]],
      t: "diagram",
      id: "dg-14_5-05-4"
    },
    {
      t: "dl",
      items: [
        ["**cost**", "Dollars per run. The one that shows up on a bill."],
        ["**calls**", "Model calls per run. A cheaper proxy, checkable without a pricing table."],
        ["**wall time**", "Latency per run. The one a user notices."]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "The calls budget is the one that catches a silent loop",
      body: [
        {
          t: "p",
          text: "A loop that is **making progress** by LangGraph's reckoning never hits the recursion limit — and that default is **10007** supersteps, which at $0.012 a call is roughly $120 before anything stops it."
        },
        {
          t: "p",
          text: "So: a recursion limit for **structural** loops and a call budget for **semantic** ones, and the call budget is the much smaller number. All three belong in the config and are read in the router, which also makes them testable without reaching into the graph."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Degrade instead of failing",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Fetch from one required and two optional sources in parallel. One optional source is very slow. Give each source a time limit, refuse to answer without the required one, and name the missing ones in the answer."
        }
      ],
      requirements: [
        "A time limit inside each node",
        "Required sources are more than a number",
        "The slow source does not delay the answer",
        "The answer names what is not included"
      ],
      hint: "`asyncio.timeout()` raises `TimeoutError`, which you catch in the same node.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# required and optional sources, a time limit per source, and an answer that names
# what is missing
import asyncio, time

SOURCES = {
    "account": {"required": True, "seconds": 0.01},
    "orders": {"required": False, "seconds": 0.01},
    "offers": {"required": False, "seconds": 5},
}

def fetch(name, spec):
    async def node(s):
        try:
            async with asyncio.timeout(0.1):
                await asyncio.sleep(spec["seconds"])
                if name in broken:
                    raise ConnectionError("down")
                return {"found": [name]}
        except (TimeoutError, ConnectionError) as e:
            return {
                "errors": [
                    f"{name}: {'too slow' if isinstance(e, TimeoutError) else e}"
                ]
            }

    return node

def answer(s):
    missing = {e.split(":")[0] for e in s.get("errors", [])}
    if any(SOURCES[m]["required"] for m in missing):
        return {
            "answer": "I cannot answer this now, because your account data is not available."
        }
    note = f" Not included: {', '.join(sorted(missing))}." if missing else ""
    return {"answer": f"Based on {', '.join(sorted(s['found']))}.{note}"}

g = StateGraph(S)
g.add_node("answer", answer)
for n, spec in SOURCES.items():
    g.add_node(n, fetch(n, spec))
    g.add_edge(START, n)
g.add_edge(list(SOURCES), "answer")
app = g.compile()
for broken in (set(), {"orders"}, {"account"}):
    start = time.perf_counter()
    out = asyncio.run(app.ainvoke({}))
    print(
        sorted(broken) or "nothing broken",
        "->",
        out["answer"],
        "| under one second:",
        time.perf_counter() - start < 1,
    )`,
        out: `nothing broken -> Based on account, orders. Not included: offers. | under one second: True
['orders'] -> Based on account. Not included: offers, orders. | under one second: True
['account'] -> I cannot answer this now, because your account data is not available. | under one second: True`,
        notes: [
          { t: "p", text: "The slow source costs a tenth of a second and not five seconds." },
          {
            t: "p",
            text: "A threshold that only counts would treat the account data like the offers. Required sources are named."
          },
          {
            t: "p",
            text: "The answer says what is missing. Without that sentence a partial answer is a wrong one."
          },
          { t: "p", text: "All sources always return, so the join runs exactly once." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the dashboard that failed completely when one source was slow",
      body: [
        {
          t: "p",
          text: "An agent gathers from five internal systems in parallel and answers from all of them. When one system is down, the user gets an error page — even though four systems answered."
        },
        {
          t: "p",
          text: "The branches raise, and one exception in a parallel node ends the run before the answer step. A checkpointer would keep the finished results for a resume, but the user is waiting now. So the catch has to move inside each node, and the failure becomes a value rather than an exception."
        },
        {
          t: "p",
          text: "With that done, the node always returns, writing to a results key or an errors key, and a gather step applies a threshold — proceed at 3 of 5, fail below. Two keys rather than one, because otherwise the gather step cannot distinguish a source being down from a source having nothing to report. And the answer has to say which source was missing: 'this does not include your current balance' is a degraded answer, while the same text without that line is a wrong one."
        }
      ]
    }
  ],
  takeaways: [
    "**Letting a parallel branch fail failed the whole superstep**, losing three successful branches' writes.",
    "**Which is correct transactional behaviour**, and the opposite of what k-of-N needs.",
    "**So there is no setting** — the catch has to move inside the node.",
    "**Which turns the failure into data**, and data can be routed on and counted.",
    "**Two keys, not one**: otherwise a source being down looks like a source with nothing to say (8.7).",
    "**3 of 5 arrived and the run completed.**",
    "**The gather step owns the threshold**, and it must be a threshold rather than ‘whatever arrived’.",
    "**A degraded answer must be labelled** — the same text without the caveat is a wrong answer.",
    "**Which costs one string** and is the whole difference.",
    "**The budget is checked in the router, before the next call.**",
    "**Checking afterwards is a report, not a budget.**",
    "**And it exits through a node that produces something** — raising spends the money and discards the work.",
    "**Three budgets**: cost, calls, wall time — all in the config, read in the router.",
    "**The calls budget catches a semantic loop**, which never reaches the 10007-superstep recursion limit."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Five parallel branches run and two raise. What happens to the three that succeeded?",
        options: [
          "They are committed, and the run goes on with the partial state",
          "The run ends without them; only a checkpointer keeps them",
          "They are retried one by one, until all five have returned",
          "They are written, but the state marks them as incomplete"
        ],
        answer: 1,
        why: "One exception ends the run before the next superstep, so the caller gets an error and no partial state. With a checkpointer the finished results are saved, and a resume runs only the failed branches. Neither of them gives the user a partial answer. For that the catch must move inside each node."
      },
      {
        stem: "Why does a guarded node write to two keys rather than one?",
        options: [
          "Reducers cannot merge one key across branches",
          "To tell a source down from one with nothing",
          "To keep the error out of the final answer",
          "Because errors need a different reducer"
        ],
        answer: 1,
        why: "If a failing node simply returns an empty result, the gather step sees the same thing as a healthy source with no matches, and the degraded answer cannot be labelled. The related hazard is a join node reading an unset value silently — so 'always returns' has to mean 'always returns something the gather step can tell apart'."
      },
      {
        stem: "Where should a spend budget be checked, and how should the run exit?",
        options: [
          "After each call, raising BudgetExceeded",
          "In the router, exiting via a labelled partial",
          "In the checkpointer, by refusing to write",
          "At the end of the run, in the gather step"
        ],
        answer: 1,
        why: "Checking after a call reports an overspend rather than preventing it. And raising spends the money and then discards the work that money bought, which is the worst of both outcomes — the exhausted run should return what it has, labelled as partial, exactly as a k-of-N degraded answer does."
      },
      {
        stem: "Which budget catches a loop that is succeeding?",
        options: [
          "The recursion limit, since loops exceed it",
          "The calls budget; progress never hits the limit",
          "The wall-time budget, since loops run slowly",
          "The cost budget, as only cost shows repetition"
        ],
        answer: 1,
        why: "A semantic loop — an agent re-deriving the same next step — advances the graph legitimately each turn, so the structural limit is no protection, and at roughly a cent a call that default is about $120 of spend. A call budget is a much smaller number and is the right instrument for a loop that looks like progress."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Budgets and degradation",
    questions: [
      {
        level: "core",
        q: "How would you make an agent return a partial answer when one source is down?",
        strong: "A strong answer moves the catch inside the node.",
        answer: [
          {
            t: "p",
            text: "By catching inside each node so the failure becomes data rather than an exception — and that is not the obvious design."
          },
          {
            t: "p",
            text: "The obvious design is to fan out and let the broken branches fail, and I measured that it does not work. One exception in one parallel node ended the run, and the caller got nothing from the three branches that had already finished. A checkpointer saves their results for a resume, which helps a background job but not a user who is waiting."
          },
          {
            t: "p",
            text: "So each node becomes a try/except that always returns, writing either to a results key or an errors key. Then 3 of 5 arrive, the run completes, and a gather step applies the threshold."
          },
          {
            t: "p",
            text: "Two keys rather than one, because a gather step that only sees results cannot distinguish a source being down from a source with nothing to report — and that distinction is what makes the answer labellable."
          },
          {
            t: "p",
            text: "Which is the part I would insist on. A run that answers from 1 of 5 sources and does not say so is worse than an error, because the user acts on it as if it were complete. 'I could not reach the billing system, so this does not include your balance' is a degraded answer; the same text without that line is a wrong one, and it costs one string."
          }
        ]
      },
      {
        level: "advanced",
        q: "What stops an agent spending an unbounded amount on one request?",
        strong: "A strong answer distinguishes structural from semantic loops.",
        answer: [
          {
            t: "p",
            text: "A call budget read in the router, and it has to be separate from the recursion limit because they catch different things."
          },
          {
            t: "p",
            text: "The recursion limit catches a structural loop — a cycle with no exit. It defaults to 10007 supersteps, which at roughly a cent a model call is about $120 before anything stops it. And a semantic loop never reaches it anyway, because an agent re-deriving the same next step is making legitimate progress by the graph's reckoning."
          },
          {
            t: "p",
            text: "So I would have three budgets in the config: cost in dollars, model calls as a cheaper proxy that needs no pricing table, and wall time because that is what a user notices. All read in the router."
          },
          {
            t: "p",
            text: "The router is the important part. Checking after a call tells you that you have already overspent, which is a report rather than a budget."
          },
          {
            t: "p",
            text: "And it must not exit by raising. A budget that raises has spent the money and then discarded the work the money bought — the exhausted run should return its partial answer, labelled as partial. Which is the same rule as the degraded-answer case, and I think that is the general principle: every failure path should produce something the user can act on, including the knowledge that it is incomplete."
          }
        ]
      },
      {
        level: "advanced",
        q: "How would you choose the k in a k-of-N threshold?",
        strong: "A strong answer makes it a per-source property, not one number.",
        answer: [
          {
            t: "p",
            text: "I would resist a single number, because the sources are rarely interchangeable — which is the assumption k-of-N quietly makes."
          },
          {
            t: "p",
            text: "3 of 5 is fine if any three sources support an answer. But if one of the five is the account system and the question is about an account, then that source is required and the other four are supplementary. A threshold of 3 passes a run that is missing the only source that mattered."
          },
          {
            t: "p",
            text: "So what I would actually want is a required set plus a threshold over the rest: the account lookup must succeed, and at least two of the remaining four. That is the same shape as the tool assertions I would use for trajectory evaluation, and it is roughly as cheap to express."
          },
          {
            t: "p",
            text: "Where a plain k is right is a genuinely redundant fan-out — three search backends over the same corpus, say, where any of them answers the question. There the sources are interchangeable and the threshold is the whole policy."
          },
          {
            t: "p",
            text: "Whatever the rule, the answer has to name what is missing. 'This does not include your current balance because I could not reach the billing system' is a degraded answer; the same text without that clause is a wrong one, and the user has no way to tell. That sentence costs one string and it is the difference between the two."
          }
        ]
      }
    ]
  }
});
