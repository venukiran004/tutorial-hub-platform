EC.receiveLesson({
  id: "3.8",
  lede: "The honest summary of this module is that **an agent is a more expensive way to be less reliable**, bought for the cases where you genuinely cannot write the steps down. That is a real set of cases and it is much smaller than the number of systems that use one. The column that decides is not the median cost but the **p95**: a fixed chain takes 3 calls at p50 and 3 at p95, and an agent takes 4 and **9** — because the tail is where the model retried, second-guessed or looped to the cap. What you give up is determinism, predictable cost, predictable latency, testability and debuggability, and most production “agents” turn out to be routers with one decision and a fixed path afterwards.",
  objectives: [
    "Compare the four approaches on calls at p50 and p95",
    "Explain why an agent's tail differs from its median",
    "Name the five properties an agent gives up",
    "Apply a four-question test to a real task",
    "Recognise when a router is the right answer"
  ],
  prerequisites: ["3.7", "2.5"],
  blocks: [
    { t: "h2", n: "01", id: "four", text: "Four approaches", sub: "And the column that decides" },
    {
      kind: "trace",
      title: "The p50 is not the problem; the gap between p50 and p95 is",
      caption: "A single call and a fixed chain have **identical p50 and p95** — they do the same work every time, so there is no tail. A router adds one decision and a small spread. **An agent's p95 is more than twice its p50**, which is the property that matters operationally: you provision for the tail, you are billed for the tail on the requests that hit it, and the tail is where the timeout policy has to be set.",
      left: "approach",
      codeW: 190,
      vars: ["p50 calls", "p95 calls", "spread"],
      steps: [
        { code: "a single call", state: ["1", "1", "none"], tone: "good" },
        { code: "a fixed chain", state: ["3", "3", "none"], tone: "good" },
        { code: "a router plus chains", state: ["2", "4", "2x"], tone: "accent" },
        {
          code: "an agent",
          state: ["4", "9", "2.25x"],
          changed: [1, 2],
          tone: "crit",
          note: "provision for 9"
        }
      ],
      t: "diagram",
      id: "dg-3_8-01-1"
    },
    {
      t: "table",
      head: ["Approach", "Calls (p50)", "Calls (p95)", "Character"],
      rows: [
        ["a single call", "1", "1", "cheapest, no decisions, fails on anything unexpected"],
        ["a fixed chain", "3", "3", "deterministic path, every step runs every time"],
        ["a router plus chains", "2", "4", "one decision, then a fixed path"],
        ["an agent", "4", "9", "decides each step; cost varies per request"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "The tail is the agent's defining property",
      body: [
        {
          t: "p",
          text: "The first three rows have a p95 equal to or near their p50, because the path is fixed. The agent's p95 is more than double its median, and that gap is not noise — it is where the model retried a failed tool, fetched something it did not need, second-guessed itself, or looped until the cap."
        },
        {
          t: "p",
          text: "So an agent's cost and latency are **distributions, not numbers**. Budgeting from the median underestimates systematically, and the user experience is set by the tail, which is 13.1's argument for voice arriving in a different form."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "giveup",
      text: "What you give up",
      sub: "Five properties, all of them real"
    },
    {
      kind: "layers",
      title: "Five properties given up, and the one that compounds",
      caption: "**Testability deserves the emphasis because it compounds.** With a fixed chain you can assert that step two ran with a particular input; with an agent you can only assert on the final answer — which means **every test is an end-to-end test, and a change anywhere can break any of them** for reasons that take a while to locate. The others are costs you can budget for; this one changes how the whole test suite behaves.",
      items: [
        { label: "Determinism", sub: "the same input can take a different path" },
        { label: "Predictable cost", sub: "p50 and p95 differ by several model calls" },
        { label: "Predictable latency", sub: "the same reason" },
        { label: "Testability", sub: "every test becomes end-to-end, and compounds", tone: "crit" },
        { label: "Debuggability", sub: "a failure is somewhere in a variable-length trace", tone: "warn" }
      ],
      t: "diagram",
      id: "dg-3_8-02-2"
    },
    {
      t: "table",
      head: ["Property", "What happens instead"],
      rows: [
        ["determinism", "the same input can take a different path"],
        ["predictable cost", "p50 and p95 differ by several model calls"],
        ["predictable latency", "same reason"],
        ["testability", "you cannot assert on the path, only on the outcome"],
        ["debuggability", "a failure is somewhere in a variable-length trace"]
      ]
    },
    {
      t: "p",
      text: "The testability one deserves emphasis because it compounds. With a fixed chain you can assert that step two ran with a particular input; with an agent you can only assert on the final answer, which means every test is an end-to-end test and a change anywhere can break any of them for reasons that take a while to locate."
    },
    { t: "h2", n: "03", id: "test", text: "The test", sub: "Four questions about the actual task" },
    {
      kind: "layers",
      title: "One question, three answers, and the first one is a reminder",
      caption: "**If the steps are known in advance, you do not need a model to choose what you already know** — which is the sentence worth carrying out of this module, because the agent is the default people reach for and it is the right answer to only the third row. One decision then a fixed path is a router: cheaper, testable, and with the p50/p95 spread of §01's third row rather than its fourth.",
      items: [
        {
          label: "Steps known in advance",
          sub: "a chain - no model needed to choose what you know",
          tone: "good"
        },
        { label: "One decision, then fixed", sub: "a router (2.5) - cheaper and testable", tone: "good" },
        {
          label: "Must react, repeatedly",
          sub: "an agent, accepting the tail cost and the non-determinism",
          tone: "violet"
        }
      ],
      t: "diagram",
      id: "dg-3_8-03-3"
    },
    {
      t: "ol",
      items: [
        "Can you write down the steps in advance?",
        "Is the set of tools small and the choice usually obvious?",
        "Does the task need to react to what a tool returned?",
        "Is a wrong path expensive, or just slow?"
      ]
    },
    {
      t: "table",
      head: ["Answer", "Build"],
      rows: [
        ["steps known in advance", "a chain — you do not need a model to choose what you already know"],
        ["one decision, then a fixed path", "a router (2.5) — cheaper and testable"],
        [
          "must react to results, repeatedly",
          "an agent, accepting the tail cost and the loss of determinism"
        ]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "Most production agents are routers",
      body: [
        {
          t: "p",
          text: "When you apply this honestly to a system that is already built, the usual finding is that it makes **one** classification decision and then follows a fixed path. That is a router, and expressing it as one buys back determinism, a p95 equal to the p50, and tests that can assert on the path."
        },
        {
          t: "p",
          text: "The reason it was built as an agent is rarely that the task needed it. It is that the agent abstraction was what the examples used, and it works, so nobody revisited it — which is the same drift 1.8 warned about from the other direction."
        }
      ]
    },
    { t: "h2", n: "04", id: "honest", text: "The honest version", sub: "What the module adds up to" },
    {
      kind: "compare",
      title: "The honest summary of the module",
      caption: "An agent is a more expensive way to be less reliable, bought for the cases where you genuinely cannot write the steps down. That is a real set of cases, and it is much smaller than the number of systems using one.",
      columns: [
        {
          title: "a chain — the default",
          tone: "good",
          items: [
            "the steps are known before the request arrives",
            "one model call per unit of work",
            "the control flow is in your code, so it is readable and testable",
            "a failure has one place to be"
          ]
        },
        {
          title: "an agent — when earned",
          tone: "warn",
          items: [
            "the next step genuinely depends on what the last one returned",
            "3+ model calls, and a variable number",
            "the control flow is a model's decision, so a trace is the only record",
            "needs a cap, a budget and a guard before it ships"
          ]
        }
      ],
      t: "diagram",
      id: "dg-3_8-04-0"
    },
    {
      t: "p",
      text: "Across this module: the loop is nine lines and the termination condition is a model judgement (3.3). The transcript grows by two per round and is re-sent every time (3.3, 3.5). Three guards are mandatory and a fourth failure cannot be guarded at all (3.7). Memory is a deferred outage unless bounded (3.5). None of that is an argument against agents; it is an argument for knowing what one costs before choosing it."
    },
    {
      t: "callout",
      kind: "mental",
      title: "Mental model: an agent buys adaptability with predictability",
      body: [
        {
          t: "p",
          text: "Everything on the give-up list is a form of predictability, and the thing you get in exchange is the ability to handle inputs you did not anticipate. That is a good trade exactly when the inputs are genuinely unanticipated and a bad one when you simply did not enumerate them."
        },
        {
          t: "p",
          text: "So the question to ask is not “could an agent do this?” — it almost always could — but “do I actually not know the steps?”. If you can write them down, writing them down is cheaper, faster, testable and debuggable."
        }
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "Choosing an agent because the demo needed several steps",
      body: [
        {
          t: "p",
          text: "A task that needs three steps in a fixed order is a chain, even if a demo built it as an agent. The agent version costs more, varies more in latency, and can take a different path on the same input — all for flexibility the task does not use."
        },
        {
          t: "p",
          text: "Write the steps down first. If you can, build the chain; use an agent only for the part where the sequence genuinely depends on what the model finds."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Choose between a chain and an agent",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Send 200 requests through a router and through an agent whose number of steps varies. Compare median, p95 and total. Then write down the decision as a function and apply it to four tasks."
        }
      ],
      requirements: [
        "Median **and** p95",
        "A limit for the agent",
        "The decision depends on what you know before the run",
        "One task that needs a person"
      ],
      hint: "The important question is: can you write the steps down before you see the input?",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# measure the difference: the same questions through a router and through an agent
import random, statistics
from langchain.agents import create_agent
from langchain.agents.middleware import ModelCallLimitMiddleware
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call

rng = random.Random(1)

@tool
def search(q: str) -> str:
    """Search the documents."""
    return "a paragraph"

def agent_calls():  # this model searches one to six times before it answers
    rounds = rng.choice([1, 1, 1, 2, 2, 3, 6])
    model = FakeChatModel(
        [*[ask(call("search", q=str(i))) for i in range(rounds)], "done"]
    )
    create_agent(
        model, [search], middleware=[ModelCallLimitMiddleware(run_limit=10)]
    ).invoke({"messages": ["x"]})
    return len(model.seen)

def router_calls():
    return 2  # one classification, one answer

def p95(xs):
    return sorted(xs)[int(0.95 * len(xs))]

print("approach  median  p95  calls for 200 requests")
for name, f in (("router", router_calls), ("agent", agent_calls)):
    xs = [f() for _ in range(200)]
    print(f"{name:8} {statistics.median(xs):7.0f} {p95(xs):4} {sum(xs):8}")

def choose(steps_known, paths, may_fail):
    if steps_known:
        return "chain"
    if paths is not None:
        return "router and chains"
    return "agent" if may_fail else "agent with approval by a person"

for case in (
    ("summarise, then translate", True, None, True),
    ("one of four departments", False, 4, True),
    ("find the cause of an outage", False, None, True),
    ("repair it", False, None, False),
):
    print(f"{case[0]:27} -> {choose(*case[1:])}")`,
        out: `approach  median  p95  calls for 200 requests
router         2    2      400
agent          3    7      691
summarise, then translate   -> chain
one of four departments     -> router and chains
find the cause of an outage -> agent
repair it                   -> agent with approval by a person`,
        notes: [
          { t: "p", text: "The median of the agent looks harmless. The p95 is what users complain about." },
          {
            t: "p",
            text: "The numbers come from a script that searches one to six times. Replace it with the trace data of your own agent."
          },
          { t: "p", text: "If you can list the paths, you need a router and not an agent." },
          { t: "p", text: "The call limit belongs to every agent, also in an experiment." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the agent that was a router",
      body: [
        {
          t: "p",
          text: "A document-processing agent has four tools and a careful system prompt. It works. Costs are higher than expected and a p95 latency spike shows up in the SLO report that nobody can attribute, because the slow runs look structurally the same as the fast ones."
        },
        {
          t: "p",
          text: "Logging tool-call sequences shows that 94% of runs follow one of two fixed paths determined entirely by the document type, which is available from the file extension before the model is ever invoked. The remaining 6% are the p95, and most of them are the model retrying a tool that failed transiently."
        },
        {
          t: "p",
          text: "Rewritten as a router with two fixed chains, the median cost halves, the p95 collapses to the p50, and the tests can assert on the path rather than on the output. The 6% that genuinely needed to adapt get routed to the agent, which is now a fallback rather than the default — and that shape, **a router with an agent as the escape hatch**, is usually the right architecture for a task that is mostly predictable with a long tail."
        }
      ]
    }
  ],
  takeaways: [
    "**An agent is a more expensive way to be less reliable**, bought for cases where you cannot write the steps down.",
    "**The deciding column is p95, not p50**: a fixed chain is 3 and 3; an agent is 4 and 9.",
    "**That gap is retries, unnecessary fetches, second-guessing and loops to the cap** — not noise.",
    "**So an agent's cost and latency are distributions, not numbers**, and budgeting from the median underestimates systematically.",
    "**Five properties go**: determinism, predictable cost, predictable latency, testability, debuggability.",
    "**Testability compounds** — you can only assert on the outcome, so every test is end-to-end.",
    "**Four questions decide**: are the steps known, is the tool choice obvious, must it react to results, is a wrong path expensive.",
    "**Steps known → chain. One decision → router. Must react repeatedly → agent.**",
    "**Most production agents turn out to be routers** — one classification and then a fixed path.",
    "**Expressing that as a router buys back determinism, a p95 equal to the p50, and path assertions.**",
    "**An agent buys adaptability with predictability**, which is a bad trade if you simply did not enumerate the inputs.",
    "**A router with an agent as the escape hatch** is usually right for a task that is mostly predictable with a long tail."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A fixed chain takes 3 calls at both p50 and p95; an agent takes 4 and 9. What explains the agent's gap?",
        options: [
          "Measurement noise at the tail of the distribution",
          "Retries, extra fetches and loops vary the path",
          "Slower models chosen for harder inputs",
          "Provider rate limiting on longer runs"
        ],
        answer: 1,
        why: "The agent decides each step, so the number of steps is a property of the run rather than of the program — which makes cost and latency distributions rather than numbers. The tail is where things went sideways in recoverable ways. The practical consequence is that a budget built from the median underestimates systematically, and the user experience is set by the tail rather than the median."
      },
      {
        stem: "Which property does an agent give up that compounds into every test?",
        options: [
          "Predictable cost per request",
          "Testability: every test is end-to-end",
          "Determinism of the model's wording",
          "Support for streaming responses"
        ],
        answer: 1,
        why: "With a fixed chain you can assert that a particular step ran with a particular input. With an agent the path varies, so assertions can only target the final answer — which makes every test end-to-end, and means a change anywhere can break any of them for reasons that take a while to locate. That is why the loss of testability is worse than it first appears."
      },
      {
        stem: "You log tool-call sequences and find 94% of runs follow one of two fixed paths determined by document type. What does that suggest?",
        options: [
          "It is working well and needs no change",
          "It is a router; keep the agent as a fallback",
          "Its tool descriptions need work to explore more",
          "The model is too small to vary its decisions"
        ],
        answer: 1,
        why: "If the path is determined by something knowable before the model is invoked — a file extension here — then the decision does not need a model. Rewriting as a router with two fixed chains recovers determinism, collapses p95 to p50 and makes path assertions possible, while routing the genuinely unpredictable 6% to the agent. A router with an agent as the escape hatch is usually right for a mostly-predictable task with a long tail."
      },
      {
        stem: "What is the right question to ask when choosing between a chain and an agent?",
        options: [
          "Could an agent handle this task?",
          "Do I actually not know the steps?",
          "Which approach is more maintainable in the long run?",
          "Does the task involve more than two tools?"
        ],
        answer: 1,
        why: "An agent almost always could handle the task, so that question never discriminates. What you are buying is adaptability and what you are paying is predictability — a good trade when the inputs are genuinely unanticipated and a bad one when you simply had not enumerated them. If the steps can be written down, writing them down is cheaper, faster, testable and debuggable."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Chains or agents",
    questions: [
      {
        level: "core",
        q: "When would you use an agent rather than a chain?",
        strong: "A strong answer is about not knowing the steps, and prices the tail.",
        answer: [
          {
            t: "p",
            text: "When I genuinely cannot write the steps down in advance — when the task has to react to what a tool returned, repeatedly, in ways I cannot enumerate."
          },
          {
            t: "p",
            text: "The thing I would want priced before making that choice is the tail, not the median. A fixed chain has a p95 equal to its p50 because the path is fixed. An agent's p95 is roughly double its median, because the tail is where the model retried a failed tool, fetched something it did not need, second-guessed itself, or looped until the cap. So cost and latency become distributions rather than numbers, and a budget built from the median underestimates systematically."
          },
          {
            t: "p",
            text: "And five things go: determinism, predictable cost, predictable latency, testability and debuggability. Testability is the one that compounds — you can only assert on the outcome, so every test becomes end-to-end and a change anywhere can break any of them."
          },
          {
            t: "p",
            text: "So the question I actually ask is not whether an agent could do it, because it almost always could. It is whether I really do not know the steps. If I can write them down, writing them down is cheaper, faster, testable and debuggable."
          }
        ]
      },
      {
        level: "advanced",
        q: "You inherit an agent with higher costs than expected and an unexplained p95 spike. What do you do?",
        strong: "A strong answer logs the trajectories and expects a router.",
        answer: [
          {
            t: "p",
            text: "Log the tool-call sequence for every run and look at the distribution of paths, because the slow runs usually look structurally identical to the fast ones in a normal trace — that is why nobody can attribute the spike."
          },
          {
            t: "p",
            text: "My strong prior is that most runs follow a small number of fixed paths. When I have done this, the finding is typically something like ninety-odd per cent of runs taking one of two routes determined by something knowable before the model is ever invoked — a document type from a file extension, an intent from a form field."
          },
          {
            t: "p",
            text: "If that holds, it is a router rather than an agent, and expressing it as one buys back a great deal: the median cost drops, the p95 collapses to the p50 because the path is fixed, and the tests can assert on the path instead of only on the output."
          },
          {
            t: "p",
            text: "The remaining few per cent that genuinely need to adapt get routed to the agent, which becomes a fallback rather than the default. That shape — a router with an agent as the escape hatch — is usually the right architecture for a task that is mostly predictable with a long tail, and it is what the honest version of most production agents looks like."
          },
          {
            t: "p",
            text: "I would not assume the original choice was careless, though. The usual reason is that the agent abstraction was what the examples used and it worked, so nobody revisited it."
          }
        ]
      },
      {
        level: "core",
        q: "Summarise what this module says about agents.",
        strong: "A strong answer is unsentimental and specific.",
        answer: [
          {
            t: "p",
            text: "That an agent is a more expensive way to be less reliable, bought for the cases where you cannot write the steps down — which is a real set of cases and much smaller than the number of systems using one."
          },
          {
            t: "p",
            text: "Concretely: the loop is nine lines, and the termination condition is a model judgement rather than a program one, so you cannot bound a run in advance. The transcript grows by two messages per tool round and is re-sent on every call, which makes cost quadratic in rounds. Three guards are mandatory — an iteration cap, tool error handling and an unknown-tool guard — and there is a fourth failure none of them catch, where the model answers without calling any tool and claims it did."
          },
          {
            t: "p",
            text: "Memory is a deferred outage unless bounded, because the buffer grows until it exceeds the context window and then fails on your longest conversations, which belong to your most engaged users."
          },
          {
            t: "p",
            text: "None of that is an argument against agents. It is an argument for knowing what one costs before choosing it, and for checking afterwards whether what you built is actually a router."
          }
        ]
      }
    ]
  }
});
