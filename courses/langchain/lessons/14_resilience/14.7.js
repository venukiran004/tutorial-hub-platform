EC.receiveLesson({
  id: "14.7",
  lede: "Four runs, scored two ways, and the scores **disagree on three of them** — each disagreement a different bug. A run that got the right answer from a **web search** instead of the order system scores 1.0 on outcome and 0.0 on trajectory: it **guessed**, and it will be wrong on the next order while the outcome score stays silent. A run that called `get_order` **three times** scores 1.0 on outcome and on subset-trajectory, hiding a cost bug. And a run that took the perfect path and then **failed to answer** scores 0.0 on outcome and 1.0 on trajectory, which localises the bug to generation. Outcome-only reported **0.75** for this system. *“Right answer, wrong source”* is the category that justifies trajectory scoring on its own, because it is indistinguishable from success on **every** output metric.",
  objectives: [
    "Score the same runs on outcome and on trajectory",
    "Show what each disagreement between them means",
    "Explain why exact-match trajectory scoring fights improvement",
    "Build the composite that separates three different bugs",
    "List the measurements that need no labels at all"
  ],
  prerequisites: ["14.6", "12.8"],
  blocks: [
    { t: "h2", n: "01", id: "four", text: "Four runs, two scores", sub: "Disagreeing on three" },
    {
      kind: "matrix",
      title: "The two scores disagreed on three of four runs",
      caption: "Each disagreement is a different bug. *“Right answer, wrong source”* justifies trajectory scoring on its own, because it is indistinguishable from success on **every** output metric — exact match, an LLM judge, a human reading the answer.",
      cols: ["outcome", "trajectory", "duplicates", "what it means"],
      rows: ["run 1 — the ideal path", "run 2 — search_web only", "run 3 — 3x get_order", "run 4 — no answer"],
      cells: [
        [
          { text: "1.0", tone: "good" },
          { text: "1.0", tone: "good" },
          "no",
          { text: "pass", tone: "good" }
        ],
        [
          { text: "1.0", tone: "good" },
          { text: "0.0", tone: "crit" },
          "no",
          { text: "it GUESSED", tone: "crit" }
        ],
        [
          { text: "1.0", tone: "good" },
          { text: "subset 1.0", tone: "warn" },
          { text: "yes", tone: "crit" },
          { text: "a cost bug", tone: "warn" }
        ],
        [
          { text: "0.0", tone: "crit" },
          { text: "1.0", tone: "good" },
          "no",
          { text: "fails at generation", tone: "warn" }
        ]
      ],
      t: "diagram",
      id: "dg-14_7-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The same question, four trajectories (executed)",
      code: `from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from langchain.agents import create_agent
from fake import FakeChatModel, ask, call

@tool
def get_order(order_id: str) -> str:
    """Look up an order."""
    return "delivered on 2 May"

@tool
def get_policy(topic: str) -> str:
    """Read a policy."""
    return "refunds take 5 days"

@tool
def search_web(query: str) -> str:
    """Search the web."""
    return "shops usually refund within 5 days"

order, policy, web = (
    call("get_order", order_id="ORD-1"),
    call("get_policy", topic="refund"),
    call("search_web", query="refund time"),
)
good, bad = "It will be refunded within 5 days.", "It will be refunded within 5 weeks."

def step(c):
    return ask({**c, "id": call("x")["id"]})

scripts = {
    "run 1": [step(order), step(policy), good],
    "run 2": [step(web), good],
    "run 3": [step(order), step(order), step(order), step(policy), good],
    "run 4": [step(order), step(policy), bad],
}

def trajectory(messages):
    return [
        (c["name"], str(c["args"]))
        for m in messages
        if m.type == "ai"
        for c in m.tool_calls
    ]

runs = {}
for name, script in scripts.items():
    out = create_agent(
        FakeChatModel(script), [get_order, get_policy, search_web]
    ).invoke({"messages": [HumanMessage("When do I get my money for ORD-1?")]})
    runs[name] = {
        "answer": out["messages"][-1].content,
        "calls": trajectory(out["messages"]),
    }

GOLD_ANSWER, GOLD = "refunded within 5 days", ["get_order", "get_policy"]

def outcome(r):
    return float(GOLD_ANSWER in r["answer"])

def exact(r):
    return float([n for n, _ in r["calls"]] == GOLD)

def subset(r):
    return float(set(GOLD) <= {n for n, _ in r["calls"]})

print("run    outcome  exact  subset  trajectory")
for name, r in runs.items():
    print(
        f"{name}  {outcome(r):7}  {exact(r):5}  {subset(r):6}  {' -> '.join(n for n, _ in r['calls'])}"
    )`,
      out: `run    outcome  exact  subset  trajectory
run 1      1.0    1.0     1.0  get_order -> get_policy
run 2      1.0    0.0     0.0  search_web
run 3      1.0    0.0     1.0  get_order -> get_order -> get_order -> get_policy
run 4      0.0    1.0     1.0  get_order -> get_policy`,
      caption: "Only run 1 is unambiguous. The agents are real, their model replays a script."
    },
    {
      t: "dl",
      items: [
        [
          "**run 2** — outcome 1.0, trajectory 0.0",
          "The right answer from a **web search** instead of the order system. So it was guessed, or the test data leaked into the prompt. It will be wrong on the next order and the outcome score will not have warned you."
        ],
        [
          "**run 3** — outcome 1.0, exact 0.0, subset 1.0",
          "Correct, and it called `get_order` **three times**. A cost and latency bug that both outcome scoring and subset scoring miss."
        ],
        [
          "**run 4** — outcome 0.0, trajectory 1.0",
          "It did everything right and then failed to answer — which **localises** the bug to the final generation rather than the tools."
        ]
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "neither",
      text: "Neither score is sufficient",
      sub: "And they fail differently"
    },
    {
      kind: "trace",
      title: "Three aggregates for a system where one run guessed and one did triple the work",
      caption: "**Exact-match trajectory scoring has the worse problem: it assumes one correct path, and for most questions there are several — so a perfectly good alternative route scores zero, which makes the metric fight any improvement to the agent's planning.** And it marked run 3 down for being **inefficient rather than wrong**: the right signal in the wrong column, because efficiency is worth measuring and should not come out of the correctness score.",
      left: "metric",
      codeW: 190,
      vars: ["score over 4 runs", "what it misses"],
      steps: [
        { code: "outcome only", state: ["0.75", "the guess, and the triple call"], tone: "warn" },
        {
          code: "trajectory, exact",
          state: ["0.50", "penalises any valid alternative"],
          changed: [0, 1],
          tone: "crit"
        },
        {
          code: "trajectory, subset",
          state: ["0.75", "the three duplicate calls"],
          changed: [0, 1],
          tone: "warn"
        },
        { code: "so neither is sufficient", state: ["-", "and they fail differently"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-14_7-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Aggregated over the four runs (executed)",
      code: `for f in (outcome, exact, subset):
    print(f"{f.__name__:8} {sum(map(f, runs.values())) / len(runs):.2f}")`,
      out: `outcome  0.75
exact    0.50
subset   0.75`,
      caption: "0.75 for a system where one run guessed and one did triple the work."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Exact-match trajectory scoring has a worse problem",
      body: [
        {
          t: "p",
          text: "It assumes **one** correct path. For most questions there are several, so a perfectly good alternative route scores zero — which makes the metric **fight any improvement** to the agent's planning."
        },
        {
          t: "p",
          text: "And it penalised run 3 for being inefficient rather than wrong. That is the right signal in the wrong column: efficiency is worth measuring and it should not come out of the correctness score."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "composite",
      text: "The composite that works",
      sub: "Three measurements, not one"
    },
    {
      kind: "trace",
      title: "Three measurements, and each verdict maps to a different fix",
      caption: "**“Right answer, wrong source” justifies trajectory scoring on its own: it is indistinguishable from success on every output-based metric — exact match, BLEU, an LLM judge, a human reading the answer. All of them see a correct response.** And it is the failure that **generalises worst**: right on your test set and wrong in production, **because the mechanism that produced the right answer was not the mechanism you intended.** 7.1's lesson — a plausible path to the right output is not evidence the path was used.",
      left: "run",
      codeW: 130,
      vars: ["outcome", "required tools", "duplicates", "verdict"],
      steps: [
        { code: "1", state: ["1", "1", "no", "PASS"], tone: "good" },
        { code: "2", state: ["1", "0", "no", "SUSPECT - wrong source"], changed: [1, 3], tone: "crit" },
        { code: "3", state: ["1", "1", "yes", "pass, inefficient"], changed: [1, 2, 3], tone: "warn" },
        { code: "4", state: ["0", "1", "no", "FAIL at generation"], changed: [0, 2, 3], tone: "warn" }
      ],
      t: "diagram",
      id: "dg-14_7-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Outcome, required tools, duplicates (executed)",
      code: `def verdict(r):
    right, sources, repeated = (
        outcome(r),
        subset(r),
        len(r["calls"]) != len(set(r["calls"])),
    )
    if right and not sources:
        return "SUSPECT: right answer, wrong source"
    if not right:
        return "FAIL at generation" if sources else "FAIL at tool choice"
    return "pass, inefficient" if repeated else "PASS"

for name, r in runs.items():
    print(name, verdict(r))`,
      out: `run 1 PASS
run 2 SUSPECT: right answer, wrong source
run 3 pass, inefficient
run 4 FAIL at generation`,
      caption: "Each verdict maps to a **different fix**."
    },
    {
      t: "callout",
      kind: "insight",
      title: "“Right answer, wrong source” justifies trajectory scoring on its own",
      body: [
        {
          t: "p",
          text: "It is **indistinguishable from success** on every output-based metric — exact match, BLEU, an LLM judge, a human reading the answer. All of them see a correct response."
        },
        {
          t: "p",
          text: "And it is the failure that **generalises worst**: the agent is right on your test set and wrong in production, because the mechanism that produced the right answer was not the mechanism you intended. 7.1's lesson applies — a plausible path to the right output is not evidence the path was used."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "labels",
      text: "What the labelled set has to contain",
      sub: "And the field people leave out"
    },
    {
      kind: "flow",
      title: "Most agent evaluation is outcome-only because the labels do not exist",
      caption: "Each case needs the question, the expected answer, **and the set of tools a correct answer requires** — and that last field is expensive: **it means someone deciding, per question, which sources a correct answer must consult.** Not that trajectory scoring is disputed; the labels simply are not there. **The cheap approximation is one line per case: assert that certain tools must appear and certain tools must not.** *“Must call `get_order`, must not call `search_web`”* catches run 2 without labelling a path.",
      cols: 3,
      nodes: [
        {
          id: "q",
          label: "The question and expected answer",
          sub: "the ordinary two fields",
          tone: "good"
        },
        {
          id: "t",
          label: "Plus the tools a correct answer needs",
          sub: "the expensive field",
          tone: "accent"
        },
        {
          id: "p",
          label: "Someone decides that per question",
          sub: "which is why it is skipped",
          tone: "warn"
        },
        { id: "c", label: "Cheap version: must / must-not", sub: "one line per case", tone: "good" },
        { id: "r", label: "Which still catches run 2", sub: "without a labelled path", tone: "violet" }
      ],
      edges: [["q", "t"], ["t", "p"], ["p", "c"], ["c", "r"]],
      t: "diagram",
      id: "dg-14_7-04-3"
    },
    {
      t: "p",
      text: "For each case: the question, the expected answer, **and** the set of tools a correct answer requires. That last field is the expensive one to produce and the one that makes trajectory scoring possible at all."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "Which is why most agent evaluation is outcome-only",
      body: [
        {
          t: "p",
          text: "Not because trajectory scoring is disputed — because the labels for it **do not exist**. Producing them means someone deciding, per question, which sources a correct answer must consult."
        },
        {
          t: "p",
          text: "The cheap approximation: assert that certain tools **must** appear and certain tools must **not**. *“Answers about an order must call `get_order`”* and *“must not call `search_web`”* catches run 2 without labelling a full path, and it is one line per case."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "nolabels",
      text: "The measurements that need no labels",
      sub: "And catch real bugs"
    },
    {
      kind: "layers",
      title: "Five metrics that need no labels and catch real bugs",
      caption: "**None of these tells you whether the answer was right, and all of them tell you something an outcome score cannot** — so they are worth having **before** a labelled set exists, which is the order most teams end up in anyway and not a compromise. The tool-error row is the bluntest of them: **a tool failing 40% of the time is a dependency problem wearing an agent costume.**",
      items: [
        {
          label: "Duplicate tool calls",
          sub: "same tool, same arguments, one run (12.8)",
          tone: "violet",
          side: "caught run 3"
        },
        {
          label: "Tool error rate, per tool",
          sub: "40% is a dependency problem",
          tone: "warn",
          side: "per tool"
        },
        {
          label: "Turns per run, as a distribution",
          sub: "the tail is where the loops are",
          tone: "warn",
          side: "the tail"
        },
        {
          label: "Cost per run",
          sub: "13.1 - a run that succeeded expensively",
          tone: "good",
          side: "the bill"
        },
        {
          label: "Fallback firing rate",
          sub: "8% firing is 8% misrouted (12.2)",
          tone: "good",
          side: "misrouting"
        }
      ],
      t: "diagram",
      id: "dg-14_7-05-4"
    },
    {
      t: "dl",
      items: [
        ["**duplicate tool calls**", "Same tool, same arguments, one run (12.8). Caught run 3."],
        [
          "**tool error rate**",
          "Per tool. A tool failing 40% of the time is a dependency problem wearing an agent costume."
        ],
        ["**turns per run**", "As a distribution. The tail is where the loops are."],
        ["**cost per run**", "The one that catches a run that succeeded expensively (13.1)."],
        [
          "**fallback rate**",
          "How often the default branch fired. A classifier whose unmapped-output branch fires 8% of the time is misrouting 8% of traffic (12.2)."
        ]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "None of these tell you whether the answer was right",
      body: [
        {
          t: "p",
          text: "And all of them tell you something an outcome score cannot. So they are worth having **before** a labelled set exists — which is the practical order most teams end up in anyway, and there is no reason to treat it as a compromise."
        },
        {
          t: "p",
          text: "They also come from traces you are already producing (14.8), so the marginal cost is a group-by rather than a labelling project."
        },
        {
          t: "code",
          lang: "python",
          title: "The same check with LangSmith, without an upload (executed)",
          code: `import uuid
from datetime import datetime, timezone
from langsmith import Client, evaluate
from langsmith.schemas import Example

dataset = uuid.uuid4()
examples = [
    Example(
        id=uuid.uuid4(),
        dataset_id=dataset,
        created_at=datetime.now(timezone.utc),
        inputs={"run": n},
        outputs={"answer": GOLD_ANSWER, "tools": GOLD},
    )
    for n in runs
]

def target(inputs):
    return runs[inputs["run"]]  # normally: run the agent here

def answer_ok(outputs, reference_outputs):
    return reference_outputs["answer"] in outputs["answer"]

def sources_ok(outputs, reference_outputs):
    return set(reference_outputs["tools"]) <= {n for n, _ in outputs["calls"]}

results = evaluate(
    target,
    data=examples,
    evaluators=[answer_ok, sources_ok],
    upload_runs=False,
    client=Client(api_key="unused", api_url="http://localhost:1"),
)
for r in results:
    print(
        r["example"].inputs["run"],
        {e.key: e.score for e in r["evaluation_results"]["results"]},
    )`,
          out: `Starting evaluation of experiment: shiny-wound-84
run 1 {'answer_ok': True, 'sources_ok': True}
run 2 {'answer_ok': True, 'sources_ok': False}
run 3 {'answer_ok': True, 'sources_ok': True}
run 4 {'answer_ok': False, 'sources_ok': True}`,
          caption: "Evaluators are plain functions, so the same ones run in a test, in CI and in LangSmith. Remove `upload_runs=False` and pass the name of a dataset to store the experiment on the server."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Evaluate an agent two ways",
      difficulty: "advanced",
      minutes: 36,
      body: [
        {
          t: "p",
          text: "Write a gate for CI. Each case names tools that **must** and **must not** be used. Calculate three metrics, compare them with the last release, and fail with the names of the metrics that got worse."
        }
      ],
      requirements: [
        "Rules instead of complete paths",
        "One metric that needs no labels",
        "A tolerance for the comparison",
        "The report names the case and the broken rule"
      ],
      hint: "Reduce each run to its answer and its list of `(tool, arguments)`. All metrics are functions of these two.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a gate for CI: rules per case, label-free metrics, and a comparison with the last
# release
CASES = {
    "run 1": {"must": ["get_order"], "must_not": ["search_web"]},
    "run 2": {"must": ["get_order"], "must_not": ["search_web"]},
    "run 3": {"must": ["get_order"], "must_not": []},
    "run 4": {"must": ["get_order"], "must_not": []},
}

def broken_rules(r, case):
    used = {n for n, _ in r["calls"]}
    return [f"missing {t}" for t in case["must"] if t not in used] + [
        f"forbidden {t}" for t in case["must_not"] if t in used
    ]

def metrics(runs):
    n = len(runs)
    return {
        "right": sum(map(outcome, runs.values())) / n,
        "rules kept": sum(not broken_rules(r, CASES[k]) for k, r in runs.items()) / n,
        "no repeats": sum(
            len(r["calls"]) == len(set(r["calls"])) for r in runs.values()
        )
        / n,
    }

def gate(new, old, tolerance=0.02):
    return [
        f"{k}: {old[k]:.2f} -> {new[k]:.2f}" for k in new if new[k] < old[k] - tolerance
    ]

new = metrics(runs)
print(new)
print(
    "violations:", {k: v for k, r in runs.items() if (v := broken_rules(r, CASES[k]))}
)
print(
    "against the last release:",
    gate(new, {"right": 0.75, "rules kept": 1.0, "no repeats": 0.75}) or "ok",
)`,
        out: `{'right': 0.75, 'rules kept': 0.75, 'no repeats': 0.75}
violations: {'run 2': ['missing get_order', 'forbidden search_web']}
against the last release: ['rules kept: 1.00 -> 0.75']`,
        notes: [
          {
            t: "p",
            text: "`right` did not change, and the gate still fails, because one answer came from a forbidden source."
          },
          {
            t: "p",
            text: "*must* and *must not* are one line per case. Nobody has to write a complete path."
          },
          {
            t: "p",
            text: "The gate compares each metric with the last release. One average would hide the difference."
          },
          {
            t: "p",
            text: "With a real model repeat every case several times, and compare rates and not single runs."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: 94% on the eval set, wrong in production",
      body: [
        {
          t: "p",
          text: "An agent scores 94% on a 200-case evaluation set built from real support tickets with reviewed answers. In production it gives confidently wrong account details. The eval set is re-run and still scores 94%."
        },
        {
          t: "p",
          text: "The evaluation is outcome-only, so it cannot see how the answers were produced. A run that reaches the right answer without consulting the account system scores identically to one that looked it up — and 'right answer, wrong source' is indistinguishable from success on every output-based metric, including an LLM judge and a human reading the response. On the eval set the answers happen to be inferable; in production they are not."
        },
        {
          t: "p",
          text: "The cheap fix does not require relabelling 200 cases: assert per case that certain tools must appear and certain tools must not. 'An answer about an account must call get_account' is one line and catches the whole class. Alongside that, the label-free metrics from traces — duplicate tool calls, tool error rate, turn distribution, cost per run, fallback firing rate — none of which say whether an answer was right, and all of which say something the 94% cannot."
        }
      ]
    }
  ],
  takeaways: [
    "**The two scores disagreed on three of four runs**, each a different bug.",
    "**Right answer from the wrong source = it guessed**, and outcome scoring stays silent.",
    "**Three identical tool calls = a cost bug** missed by outcome and subset scoring alike.",
    "**Perfect path and no answer = a generation bug**, which trajectory scoring localises.",
    "**Outcome-only reported 0.75** for a system with a guess and a triple-call in it.",
    "**Exact-match trajectory scoring assumes one correct path.**",
    "**So a good alternative route scores zero**, and the metric fights improvement.",
    "**And it penalises inefficiency in the correctness column** — right signal, wrong place.",
    "**Use three measurements**: correct answer, required sources, redundant work.",
    "**Each maps to a different fix**, which is the reason to separate them.",
    "**‘Right answer, wrong source’ justifies trajectory scoring on its own.**",
    "**Because it is indistinguishable from success on every output metric**, judge included.",
    "**The labelled set needs the required tools per question** — the field people leave out.",
    "**Five measurements need no labels**: duplicate calls, tool error rate, turns, cost, fallback rate."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A run produces the correct answer but reached it with a web search instead of the order system. What does that indicate?",
        options: [
          "An acceptable alternative path to the answer",
          "A guess or a leak; it will fail on the next case",
          "Only a tool description problem",
          "The trajectory label itself was wrong"
        ],
        answer: 1,
        why: "The mechanism that produced the right output was not the intended one, so the result does not generalise: right on the test set, wrong in production. And it scores 1.0 on every output-based metric including an LLM judge, which is why this single category justifies trajectory scoring even when nothing else does."
      },
      {
        stem: "Why is exact-match trajectory scoring a poor primary metric?",
        options: [
          "It is expensive to compute at scale",
          "It punishes good alternative routes",
          "It cannot detect duplicate tool calls",
          "It requires a labelled answer as well"
        ],
        answer: 1,
        why: "Most questions have several valid routes, so an agent that finds a better one is penalised — the metric opposes exactly the change you want. It also scored a correct-but-redundant run at zero, putting an efficiency signal in the correctness column. Subset scoring plus a separate duplicate check separates those concerns."
      },
      {
        stem: "A run takes the ideal trajectory and then produces no useful answer. What is the value of knowing that?",
        options: [
          "It confirms the trajectory labels are right",
          "It localises the bug to final generation",
          "It means the tools returned nothing useful",
          "It shows the budget was exhausted"
        ],
        answer: 1,
        why: "Outcome scoring alone says the run failed and says nothing about where. With the trajectory scoring 1.0, every tool was called correctly and the data was present, so the defect is in how the final response was produced — a prompt or truncation issue. Separating the scores turns a failure into a located failure."
      },
      {
        stem: "Which measurement requires no labelled data and still catches a real bug?",
        options: [
          "Outcome accuracy against a gold answer",
          "Duplicate calls: same tool, same arguments",
          "Exact match against a labelled trajectory",
          "Answer relevance as judged by a model"
        ],
        answer: 1,
        why: "It is a group-by over traces you already produce, needs no gold answer, and caught the run that called the same lookup three times. The same applies to tool error rate, turn count as a distribution, cost per run and fallback firing rate — none say whether an answer was right, and all say something an outcome score cannot."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Agent evaluation",
    questions: [
      {
        level: "advanced",
        q: "How do you evaluate an agent?",
        strong: "A strong answer scores outcome and trajectory separately.",
        answer: [
          {
            t: "p",
            text: "On three things separately: did it answer correctly, did it use the sources a correct answer requires, and did it do redundant work. Each maps to a different fix, which is the reason not to combine them."
          },
          {
            t: "p",
            text: "The reason outcome alone is not enough is a category I would call 'right answer, wrong source'. I scored four runs two ways and they disagreed on three. One got the correct answer from a web search instead of the order system — so it guessed, or the answer leaked into the prompt, and it will be wrong on the next order."
          },
          {
            t: "p",
            text: "That failure is indistinguishable from success on every output-based metric. Exact match, an LLM judge, a human reading the answer — all of them see a correct response. It is also the failure that generalises worst, because the mechanism that produced the right output was not the one you intended."
          },
          {
            t: "p",
            text: "The other two disagreements were useful too. A run that called the same lookup three times scored 1.0 on outcome, hiding a cost bug. And a run that took the perfect path and then failed to answer scored 0.0 on outcome and 1.0 on trajectory, which localises the bug to generation rather than to the tools."
          },
          {
            t: "p",
            text: "Aggregated, outcome-only reported 0.75 for that set — a system containing a guess and a triple-call."
          }
        ]
      },
      {
        level: "advanced",
        q: "Trajectory scoring sounds expensive. Is it worth it?",
        strong: "A strong answer offers the cheap approximation and the label-free metrics.",
        answer: [
          {
            t: "p",
            text: "The expensive version is, and I would not start there — there is a cheap approximation that catches the main thing."
          },
          {
            t: "p",
            text: "The expensive part is the label: for each case, the set of tools a correct answer requires. That is the field most teams leave out, which is why most agent evaluation is outcome-only — not because trajectory scoring is disputed but because the labels do not exist."
          },
          {
            t: "p",
            text: "And exact-match scoring on a full path is actively bad as a primary metric, because it assumes one correct route. Most questions have several, so an agent that finds a better one scores zero, and the metric fights the improvement you want."
          },
          {
            t: "p",
            text: "The cheap version is assertions: certain tools must appear and certain tools must not. 'An answer about an order must call get_order and must not call search_web' is one line per case and catches the right-answer-wrong-source class without labelling a path."
          },
          {
            t: "p",
            text: "Then the metrics that need no labels at all, which I would have first because they come from traces I already produce: duplicate tool calls, tool error rate per tool, turn count as a distribution rather than a mean, cost per run, and the firing rate of every fallback branch."
          },
          {
            t: "p",
            text: "None of those say whether an answer was right, and every one says something an outcome score cannot. A default branch firing 8% of the time means 8% of traffic is being misrouted, and no accuracy number will tell you that."
          }
        ]
      },
      {
        level: "core",
        q: "How would you build an evaluation set for an agent from scratch?",
        strong: "A strong answer starts with label-free metrics and real traffic.",
        answer: [
          {
            t: "p",
            text: "I would start with the measurements that need no labels, because they are available immediately and they catch real bugs while the labelled set is being built."
          },
          {
            t: "p",
            text: "From traces: duplicate tool calls, tool error rate per tool, turn count as a distribution rather than a mean, cost per run, and the firing rate of every fallback branch. None of those say whether an answer was right, and each says something an accuracy number cannot — a default branch firing 8% of the time means 8% of traffic is being misrouted."
          },
          {
            t: "p",
            text: "Then the labelled set from real traffic rather than invented questions, because the distribution is the point. I would sample across question types and deliberately over-sample the ones that failed, since those are where the information is."
          },
          {
            t: "p",
            text: "Each case needs three fields: the question, the expected answer, and the tools a correct answer requires. That third one is the expensive field and the one teams leave out, which is why most agent evaluation ends up outcome-only."
          },
          {
            t: "p",
            text: "If labelling full paths is too expensive, the cheap version is assertions — certain tools must appear, certain tools must not. 'An order question must call get_order and must not call search_web' is one line per case and catches the right-answer-wrong-source class, which is the failure that scores 1.0 on every output metric including an LLM judge."
          },
          {
            t: "p",
            text: "And I would score outcome and trajectory separately rather than combining them, because the disagreements are the informative part: right answer with the wrong path is a guess, right answer with redundant calls is a cost bug, and wrong answer with the right path localises the problem to generation."
          }
        ]
      }
    ]
  }
});
