EC.receiveLesson({
  id: "2.5",
  lede: "Routing in LCEL has two forms and the choice between them is readability, not capability. `RunnableBranch` is an if/elif/else built from a list of condition-and-chain tuples. A **plain function returning a Runnable** does the same thing, because LCEL invokes whatever a `RunnableLambda` returns — and for three or more branches it usually reads better, since the conditions are ordinary Python rather than lambdas in a tuple list. What neither can do is the important part: **pick a branch, look at the result, and choose again.** A chain cannot loop, and that single limitation is the specific reason LangGraph exists.",
  objectives: [
    "Write a router with RunnableBranch and with a plain function",
    "Choose between them on readability grounds",
    "State the four things a chain-based router cannot do",
    "Explain why the default branch should be honest rather than a guess",
    "Identify when a router should become a graph"
  ],
  prerequisites: ["2.4"],
  blocks: [
    { t: "h2", n: "01", id: "branch", text: "RunnableBranch", sub: "if/elif/else as a data structure" },
    {
      kind: "tree",
      title: "Routing: two forms, one capability",
      caption: "The choice is readability, not capability. `RunnableBranch` is an if/elif/else built from condition-and-chain tuples; a plain function returning a Runnable does the same thing, because LCEL invokes whatever a `RunnableLambda` returns.",
      root: {
        label: "classify the question",
        sub: "RunnableBranch, or a function",
        tone: "accent",
        children: [
          { label: "billing", sub: "the billing chain", tone: "good", edge: "matches" },
          { label: "technical", sub: "the support chain", tone: "good", edge: "matches" },
          { label: "default", sub: "the catch-all — NOT optional", tone: "crit", edge: "nothing matched" }
        ]
      },
      t: "diagram",
      id: "dg-2_5-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Conditions and chains, in order (executed)",
      code: `from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableBranch, RunnableLambda, RunnablePassthrough
from fake import FakeChatModel

def specialist(name):
    return RunnableLambda(lambda x: f"{name}: help")

math_chain, code_chain, general = (
    specialist("MATH"),
    specialist("CODE"),
    specialist("GENERAL"),
)

branch = RunnableBranch(
    (lambda x: "math" in x["topic"].lower(), math_chain),
    (lambda x: "code" in x["topic"].lower(), code_chain),
    general,
)  # the default: last, and without a condition
TOPICS = ("Math", "Code review", "Weather")
for t in TOPICS:
    print(f"{t:12} -> {branch.invoke({'topic': t})}")`,
      out: `Math         -> MATH: help
Code review  -> CODE: help
Weather      -> GENERAL: help`,
      caption: "Evaluated top to bottom; the first matching condition wins."
    },
    {
      t: "p",
      text: "The final argument is the default and is not a tuple — it runs when nothing matched. Forgetting it is a construction error rather than a runtime surprise, which is the one thing `RunnableBranch` does better than an `if` chain."
    },
    {
      t: "h2",
      n: "02",
      id: "function",
      text: "A function that returns a Runnable",
      sub: "Usually more readable"
    },
    {
      kind: "trace",
      title: "A function that returns a Runnable is the whole routing mechanism",
      caption: "There is no router class doing anything clever. **A function inspects the input, returns a Runnable, and the pipe invokes whatever came back** — so routing is composition rather than a feature, and the branches can be any Runnable including whole sub-chains. Which also means the routing logic is ordinary Python you can unit-test without the framework, separately from the chains it selects between.",
      left: "classified topic",
      codeW: 170,
      vars: ["chain selected", "result"],
      steps: [
        { code: "Math", state: ["the maths chain", "MATH: help"], tone: "good" },
        { code: "Code review", state: ["the code chain", "CODE: help"], tone: "good" },
        {
          code: "Weather",
          state: ["the default", "GENERAL: help"],
          changed: [0],
          tone: "accent",
          note: "see section 04"
        }
      ],
      t: "diagram",
      id: "dg-2_5-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "The same router, as ordinary Python (executed)",
      code: `def route(x):
    t = x["topic"].lower()
    if "math" in t:
        return math_chain
    if "code" in t:
        return code_chain
    return general

router = RunnableLambda(route)
print(
    "same answers:",
    all(router.invoke({"topic": t}) == branch.invoke({"topic": t}) for t in TOPICS),
)
try:
    RunnableBranch((lambda x: True, math_chain))
except ValueError as e:
    print("no default ->", e)`,
      out: `same answers: True
no default -> RunnableBranch requires at least two branches`,
      caption: "Identical behaviour. LCEL invokes a Runnable returned from a RunnableLambda."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Returning a Runnable is a feature, not an accident",
      body: [
        {
          t: "p",
          text: "When a `RunnableLambda` returns a Runnable, LCEL invokes it with the same input rather than passing the object along as a value. That is deliberate, and it makes the function form a first-class routing mechanism rather than a trick."
        },
        {
          t: "p",
          text: "For two branches, `RunnableBranch` is fine. For three or more, the function usually wins: the conditions are ordinary statements you can read, debug and unit-test, rather than lambdas inside a tuple list where a misplaced bracket is a long afternoon."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "cannot",
      text: "What neither can do",
      sub: "And why that matters more than the choice between them"
    },
    {
      kind: "flow",
      title: "What neither a chain nor a router can express",
      caption: "Every one of these is something an agent does routinely. **Call a tool, look at what came back, decide whether to call another. Retrieve, grade the documents, decide to retrieve again with a different query. Draft, critique, revise. Ask a human to approve.** None is expressible as a chain, and **the attempt to express them is what produces the recursive-chain code nobody can follow.** 8.1 shows the three failures directly, so the graph arrives as an answer to something rather than as a new API.",
      cols: 3,
      nodes: [
        {
          id: "t",
          label: "Call a tool, then decide again",
          sub: "an unknown number of times",
          tone: "crit"
        },
        {
          id: "g",
          label: "Retrieve, grade, maybe re-retrieve",
          sub: "a loop with a condition",
          tone: "crit"
        },
        { id: "d", label: "Draft, critique, revise", sub: "a cycle", tone: "crit" },
        { id: "h", label: "Ask a human to approve", sub: "and suspend until they do", tone: "crit" },
        {
          id: "n",
          label: "A chain is a straight line",
          sub: "and a router is one branch of it",
          tone: "warn"
        },
        {
          id: "r",
          label: "Forcing them produces recursive chains",
          sub: "which is what 8.1 is for",
          tone: "teal"
        }
      ],
      edges: [["t", "n"], ["g", "n"], ["d", "n"], ["h", "n"], ["n", "r"]],
      t: "diagram",
      id: "dg-2_5-03-2"
    },
    {
      t: "ul",
      items: [
        "**Loop back to an earlier step.** A chain is a directed acyclic path; there is no way to express “go again”.",
        "**Run a branch, inspect the result, and choose again.** Routing happens once, before the branch runs.",
        "**Pause for a human and resume later.** There is no state to suspend and nothing to resume into.",
        "**Keep state across several passes.** Each invocation starts from its input."
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "This list is the reason LangGraph exists",
      body: [
        {
          t: "p",
          text: "Every item above is something an agent does routinely. Call a tool, look at what came back, decide whether to call another. Retrieve, grade the documents, decide to retrieve again with a different query. Draft, critique, revise. Ask a human to approve before acting."
        },
        {
          t: "p",
          text: "None of those are expressible as a chain, and the attempt to express them is what produces the recursive-chain code that nobody can follow. 8.1 shows the three failures directly, so that the graph arrives as an answer to something rather than as a new API to learn."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "default",
      text: "The default branch",
      sub: "Where routing costs the most"
    },
    {
      kind: "flow",
      title: "A default that answers converts every routing failure into a wrong answer",
      caption: "A router that mis-classifies sends the question to a chain that **cannot** answer it, and the user gets a confident wrong answer rather than an error — **worse than a failure, because nothing signals it.** The temptation is to make the default a general-purpose chain so something always gets answered, and that **converts every routing failure into a plausible answer from the wrong specialist**: invisible in metrics, arriving as a complaint. A default that says it does not know is **a measurable signal**, and its rate is a number you can watch.",
      cols: 3,
      nodes: [
        { id: "m", label: "The router mis-classifies", sub: "it will, at some rate", tone: "warn" },
        {
          id: "g",
          label: "Default: a general-purpose chain",
          sub: "so something always answers",
          tone: "crit"
        },
        {
          id: "p",
          label: "A plausible answer, wrong specialist",
          sub: "invisible in metrics",
          tone: "crit"
        },
        { id: "c", label: "It arrives as a complaint", sub: "weeks later", tone: "crit" },
        {
          id: "d",
          label: "Default: 'I am not sure who handles that'",
          sub: "a measurable signal",
          tone: "good"
        },
        {
          id: "w",
          label: "And its rate is a number to watch",
          sub: "which the other version has no version of",
          tone: "teal"
        }
      ],
      edges: [["m", "g"], ["g", "p"], ["p", "c"], ["m", "d"], ["d", "w"]],
      t: "diagram",
      id: "dg-2_5-04-3"
    },
    {
      t: "p",
      text: "A router that mis-classifies sends the question to a chain that cannot answer it, and the user gets a confident wrong answer rather than an error. That is worse than a failure, because nothing signals it."
    },
    {
      t: "code",
      lang: "python",
      title: "An honest default (executed)",
      code: `safe = RunnableBranch(
    (lambda x: "math" in x["topic"].lower(), math_chain),
    RunnableLambda(lambda x: "I am not sure which specialist handles that."),
)
print(safe.invoke({"topic": "Weather"}))`,
      out: "I am not sure which specialist handles that.",
      caption: "A default that declines beats a default that guesses."
    },
    {
      t: "p",
      text: "The temptation is to make the default a general-purpose chain, so that something always gets answered. That converts every routing failure into a plausible answer from the wrong specialist — which is invisible in metrics and arrives as a complaint. A default that says it does not know is a measurable signal, and the rate at which it fires tells you whether the router needs work."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A branch with no default that silently does nothing",
      body: [
        {
          t: "p",
          text: "`RunnableBranch` requires a default, and the common workaround for 'there is no sensible default' is to pass a chain that returns an empty answer. Every input that matches none of the conditions — a new category, a typo, an unexpected language — is then answered with nothing, and no error is recorded."
        },
        {
          t: "p",
          text: "Make the default branch explicit and loud: route to a human, return a clear refusal, or raise. Log which branch ran on every request, so an unmatched category shows up as a rising default count rather than as user complaints."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Route two ways, then find the wall",
      difficulty: "core",
      minutes: 22,
      body: [
        {
          t: "p",
          text: "Build a router in which a model chooses one of three labels. Accept harmless variants of a label, send everything else to a person, and count how often that happens."
        }
      ],
      requirements: [
        "The labels are defined in one place",
        "The question is still available after the classification",
        "An unknown label never reaches a specialist",
        "The share of unknown labels is reported"
      ],
      hint: "`RunnablePassthrough.assign(label=…)` keeps the question next to the label.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a model as the router, with a closed set of labels, and a counter for what it cannot
# decide
from collections import Counter
from typing import Literal, get_args

Label = Literal["billing", "technical", "account"]
SPECIALISTS = {name: specialist(name.upper()) for name in get_args(Label)}
fired = Counter()

def decide(x):
    label = x["label"].strip().lower().rstrip(".")
    fired[label if label in SPECIALISTS else "unknown"] += 1
    return SPECIALISTS.get(
        label, RunnableLambda(lambda x: f"A colleague will answer: {x['question']}")
    )

model = FakeChatModel(["billing", "Technical.", "It depends on the case", "account"])
classify = (
    ChatPromptTemplate.from_template("One of {labels}. Question: {question}").partial(
        labels=", ".join(SPECIALISTS)
    )
    | model
    | StrOutputParser()
)
app = RunnablePassthrough.assign(label=classify) | RunnableLambda(decide)
for q in ("charged twice", "error 500", "hello?", "new email address"):
    print(f"{q:18} -> {app.invoke({'question': q})}")
print(dict(fired), f"| unknown: {fired['unknown'] / fired.total():.0%}")`,
        out: `charged twice      -> BILLING: help
error 500          -> TECHNICAL: help
hello?             -> A colleague will answer: hello?
new email address  -> ACCOUNT: help
{'billing': 1, 'technical': 1, 'unknown': 1, 'account': 1} | unknown: 25%`,
        notes: [
          {
            t: "p",
            text: "The label and the question are both needed after the classification, so `assign` keeps them together."
          },
          {
            t: "p",
            text: "Small differences such as a capital letter or a full stop are cleaned. Everything else is *unknown*."
          },
          {
            t: "p",
            text: "The rate of *unknown* is the number to watch. A general chain as default would hide it."
          },
          {
            t: "p",
            text: "With a real model bind the labels as a schema (1.5). The check stays, because a schema can also fail."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the router that quietly answered everything",
      body: [
        {
          t: "p",
          text: "A support assistant routes to billing, technical and account specialists, with a general chain as the default. Satisfaction is mediocre and no errors are logged. The routing accuracy has never been measured because there is nothing to measure — every request is answered."
        },
        {
          t: "p",
          text: "The general default is doing the damage. A mis-routed billing question goes to the general chain, which produces a fluent and unhelpful answer, and no signal is emitted anywhere. The first change is not a better classifier; it is making the default decline, so the rate of “I am not sure” becomes a number on a dashboard."
        },
        {
          t: "p",
          text: "Once that number exists, two things follow. You can see whether routing is the problem at all, and you can log the declined inputs, which is a labelled dataset for improving the router — gathered automatically, from exactly the cases that were failing. Replacing a silent wrong answer with a visible refusal is usually the highest-value change available in a routed system."
        }
      ]
    }
  ],
  takeaways: [
    "**`RunnableBranch` is if/elif/else as data**: condition-and-chain tuples, evaluated top to bottom, with an unconditional default last.",
    "**A function returning a Runnable does the same thing**, because LCEL invokes what a RunnableLambda returns.",
    "**For three or more branches the function usually reads better** — ordinary statements rather than lambdas in a tuple list.",
    "**RunnableBranch's real advantage is that a missing default is a construction error**, not a runtime surprise.",
    "**Neither can loop back to an earlier step.**",
    "**Neither can run a branch, inspect the result, and choose again** — routing happens once, before the branch runs.",
    "**Neither can pause for a human or carry state across passes.**",
    "**Those four limits are the specific reason LangGraph exists**, and 8.1 demonstrates them before introducing the API.",
    "**A mis-routed question produces a confident wrong answer**, which is worse than an error because nothing signals it.",
    "**An honest default beats a general fallback chain**: it makes routing failure measurable instead of invisible.",
    "**Declined inputs are a free labelled dataset** for improving the router, gathered from exactly the failing cases."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A RunnableLambda returns a Runnable rather than a value. What does LCEL do?",
        options: [
          "Passes the Runnable along as the step's output",
          "Invokes it with the same input, enabling routing",
          "Raises a type error, as it is not a valid output",
          "Serialises it into the chain at construction"
        ],
        answer: 1,
        why: "Returning a Runnable from a RunnableLambda causes LCEL to invoke it, which is deliberate rather than incidental and makes the plain-function router a first-class mechanism. For three or more branches it usually reads better than RunnableBranch, since the conditions become ordinary statements you can debug and unit-test instead of lambdas buried in a tuple list."
      },
      {
        stem: "Which of these can a RunnableBranch express?",
        options: [
          "Run a branch, examine its output, then route again based on what came back",
          "Pick one branch based on the input and run it",
          "Loop back and retry a different branch if the first was unhelpful",
          "Pause mid-branch for human approval and resume afterwards"
        ],
        answer: 1,
        why: "Routing happens once, before any branch runs, so the decision cannot depend on a branch's output. Looping, re-deciding, pausing and carrying state across passes are all outside what a chain can express, and all four are things agents do routinely — which is exactly why LangGraph exists and why 8.1 demonstrates these failures before introducing the graph API."
      },
      {
        stem: "Why is a general-purpose default branch worse than one that declines?",
        options: [
          "It costs more, since it uses a larger model",
          "Routing failures become plausible wrong answers",
          "It increases latency on the default path",
          "It blocks retraining the router on live traffic"
        ],
        answer: 1,
        why: "A catch-all answers everything, so a mis-routed question produces a fluent unhelpful response and nothing is logged — routing accuracy becomes unmeasurable because there are no failures to count. A default that declines makes the failure rate a dashboard number, and the declined inputs are a labelled dataset drawn from precisely the cases that were going wrong."
      },
      {
        stem: "When should a router become a graph?",
        options: [
          "When there are more than five branches",
          "When a decision must be revisited after a result",
          "When the branches call different providers",
          "When routing latency becomes significant"
        ],
        answer: 1,
        why: "Branch count is a readability question, not a capability one — a plain function handles many branches fine. The capability wall is re-deciding: looking at what a branch produced and choosing again, which a chain cannot express because routing happens once before anything runs. The same wall covers looping, pausing for a human, and carrying state across passes."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Routing",
    questions: [
      {
        level: "core",
        q: "How do you route between sub-chains in LCEL?",
        strong: "A strong answer gives both forms and prefers the readable one.",
        answer: [
          {
            t: "p",
            text: "Two ways. RunnableBranch takes a list of condition-and-chain tuples plus an unconditional default, evaluated top to bottom. Or a plain function that returns a Runnable, wrapped in RunnableLambda — LCEL invokes whatever the lambda returns, so that works as a router."
          },
          {
            t: "p",
            text: "For two branches I would use RunnableBranch. For three or more I usually prefer the function, because the conditions become ordinary if statements you can read, debug and unit-test, rather than lambdas inside a tuple list where a misplaced bracket costs an afternoon."
          },
          {
            t: "p",
            text: "The one thing RunnableBranch does better is that forgetting the default is a construction error rather than a runtime surprise, which is worth something."
          },
          {
            t: "p",
            text: "The design decision I would actually spend time on is the default, not the mechanism. A general-purpose fallback answers everything, so a mis-routed question comes back as a fluent wrong answer with nothing logged. A default that declines makes routing failure a measurable rate."
          }
        ]
      },
      {
        level: "advanced",
        q: "When does a router stop being enough?",
        strong: "A strong answer identifies re-deciding, not branch count.",
        answer: [
          {
            t: "p",
            text: "When the decision needs to be revisited after seeing a result. Routing in a chain happens once, before any branch runs, so the choice cannot depend on what a branch produced."
          },
          {
            t: "p",
            text: "That is the wall, and it is not about branch count — a plain function handles twenty branches fine. The things that break are: looping back, running a branch and choosing again based on the output, pausing for a human and resuming, and carrying state across several passes."
          },
          {
            t: "p",
            text: "Every one of those is routine agent behaviour. Call a tool and decide whether to call another. Retrieve, grade the documents, retrieve again with a rewritten query. Draft, critique, revise. Ask for approval before acting. None are expressible as a chain."
          },
          {
            t: "p",
            text: "What I have seen happen when people push past the wall anyway is recursive chain code — a chain that calls itself with a modified input, with the termination condition buried somewhere. It works for a while and nobody can follow it. That is the point to move to a graph, and I would rather move early than refactor out of that."
          }
        ]
      },
      {
        level: "core",
        q: "Routing accuracy is unmeasured and satisfaction is poor. Where do you start?",
        strong: "A strong answer makes failure visible before improving the classifier.",
        answer: [
          {
            t: "p",
            text: "By making the default decline instead of answering. Right now there is nothing to measure, because every request gets answered — a mis-routed billing question goes to the general chain, which produces something fluent and unhelpful, and no signal is emitted anywhere."
          },
          {
            t: "p",
            text: "So the first change is not a better classifier. It is replacing the catch-all with a refusal, so the rate of 'I am not sure which specialist handles that' becomes a number on a dashboard. That tells you whether routing is even the problem, which you currently cannot know."
          },
          {
            t: "p",
            text: "The second benefit is that the declined inputs are a labelled dataset, gathered automatically from exactly the cases that were failing. That is the data you want for improving the router, and it only exists once you stop papering over the failures."
          },
          {
            t: "p",
            text: "The objection will be that refusing is a worse user experience than a general answer, and I would push back on that. A confident wrong answer from the wrong specialist is not a better experience, it is a worse one that arrives as a complaint instead of a metric. If the refusal rate turns out to be high, that is information you needed."
          }
        ]
      }
    ]
  }
});
