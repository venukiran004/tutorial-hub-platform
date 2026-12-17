EC.receiveLesson({
  id: "9.3",
  lede: "The distinction is one sentence: **a workflow is control flow you wrote, with the model filling in steps; an agent is control flow the model decides, with tools you wrote.** It is a spectrum, and the useful question for any design is *where the control sits* — because that decides what you can predict. A workflow's cost, latency and failure modes are enumerable before you ship. An agent's are not, which is precisely why 8.9's recursion limit exists: nobody can bound an agent's step count by reading it. The practical rule that falls out is to **use the least agentic pattern that solves the problem**, and most tasks described as needing an agent are a router plus three tools.",
  objectives: [
    "State the workflow-agent distinction in terms of control",
    "Implement each pattern and identify where control sits",
    "Say which patterns have enumerable execution paths",
    "Explain why an evaluator-optimiser needs two exit conditions",
    "Apply the least-agentic-pattern rule"
  ],
  prerequisites: ["9.1", "8.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "distinction",
      text: "The distinction",
      sub: "And why it decides predictability"
    },
    {
      kind: "layers",
      title: "A spectrum, and the useful question is where the decision lives",
      caption: "A workflow is control flow **you** wrote with the model filling in steps; an agent is control flow the **model** decides with tools you wrote. Most real systems are somewhere in the middle, and naming the point is more useful than picking a label.",
      items: [
        {
          label: "a chain",
          sub: "every step fixed before the request arrives",
          tone: "good",
          side: "you decide"
        },
        {
          label: "a workflow with a router",
          sub: "you wrote the branches; the model picks one",
          tone: "teal",
          side: "you decide"
        },
        {
          label: "a workflow with an agent step",
          sub: "one node inside it is free to loop",
          tone: "warn",
          side: "mixed"
        },
        {
          label: "an agent with constrained tools",
          sub: "the model drives; the tool list is the limit",
          tone: "violet",
          side: "model decides"
        },
        {
          label: "an open agent",
          sub: "the model decides the whole path",
          tone: "crit",
          side: "model decides"
        }
      ],
      t: "diagram",
      id: "dg-9_3-01-0"
    },
    {
      t: "table",
      head: ["", "control flow", "you write"],
      rows: [
        ["workflow", "**you** wrote it", "the structure; the model fills in steps"],
        ["agent", "the **model** decides it", "the tools; the model chooses and sequences"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "It decides what you can predict",
      body: [
        {
          t: "p",
          text: "A workflow's cost, latency and failure modes are enumerable before you ship — you can count the model calls by reading the graph. An agent's are not."
        },
        {
          t: "p",
          text: "That is the concrete consequence rather than an abstraction, and 8.9's recursion limit is the evidence: a framework needs a hard step ceiling precisely because nobody can bound an agent's step count by reading it. The limit exists for agents, not for workflows."
        }
      ]
    },
    { t: "h2", n: "02", id: "chaining", text: "Prompt chaining", sub: "Control: yours, entirely" },
    {
      kind: "flow",
      title: "Prompt chaining is a chain, and wanting the steps named is not a reason for a graph",
      caption: "Three model calls in a fixed order with each output feeding the next — **which is a chain, so 8.1's rule applies and a graph adds nothing.** The exception is stated precisely: **if you need a gate between the steps, that is a reason to use a graph. Wanting the steps named is not.** Which is the most common bad reason in this module, because a graph does give you names and 2.9's `run_name` gives you the same thing on a chain.",
      cols: 3,
      nodes: [
        { id: "c", label: "Three calls, fixed order", sub: "each feeding the next", tone: "accent" },
        { id: "n", label: "This is a chain", sub: "8.1's rule applies", tone: "good" },
        { id: "g", label: "Need a gate between steps?", sub: "a real reason for a graph", tone: "violet" },
        { id: "w", label: "Want the steps named?", sub: "not a reason", tone: "crit" },
        { id: "r", label: "2.9's run_name does that on a chain", sub: "for one method call", tone: "teal" }
      ],
      edges: [["c", "n"], ["n", "g"], ["n", "w"], ["w", "r"]],
      t: "diagram",
      id: "dg-9_3-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A fixed sequence (executed)",
      code: `import operator
from typing import Annotated, Literal, TypedDict
from pydantic import BaseModel
from langgraph.graph import END, START, StateGraph
from langgraph.types import Send
from fake import FakeChatModel

class S(TypedDict, total=False):
    topic: str
    text: str
    log: Annotated[list[str], operator.add]

def step(name, model):
    def node(state):
        return {
            "text": model.invoke(
                f"{name}: {state.get('text', state['topic'])}"
            ).content,
            "log": [name],
        }

    return node

m = FakeChatModel(["1. intro 2. numbers", "A first draft.", "A polished text."])
g = StateGraph(S).add_sequence(
    [(n, step(n, m)) for n in ("outline", "draft", "polish")]
)
g.add_edge(START, "outline")
out = g.compile().invoke({"topic": "refunds"})
print(out["log"], "->", out["text"], f"({len(m.seen)} model calls)")`,
      out: "['outline', 'draft', 'polish'] -> A polished text. (3 model calls)",
      caption: "Three model calls, always, in that order."
    },
    {
      t: "p",
      text: "Which is a chain — 8.1's rule applies, and a graph adds nothing here unless you need a gate between the steps. If you do need one, that is a reason to use a graph; wanting the steps named is not."
    },
    {
      t: "h2",
      n: "03",
      id: "routing",
      text: "Routing",
      sub: "Control: yours, with the model classifying"
    },
    {
      kind: "flow",
      title: "Routing in a graph is 2.5's router with the destinations visible",
      caption: "A classifier node plus a conditional edge does what 2.5's `RunnableLambda` returning a Runnable did — **and the difference is that the destinations are in the graph rather than inside a function.** So the drawing shows every branch, 8.7's path map keeps the decision topology-independent, and the router is a pure function you can test. **The cost is the schema and the wiring**, which is 8.6's four-lines-against-one comparison again.",
      cols: 3,
      nodes: [
        { id: "c", label: "A classifier node", sub: "returns a domain word", tone: "accent" },
        { id: "e", label: "A conditional edge with a path map", sub: "8.7", tone: "violet" },
        { id: "d", label: "Destinations are in the graph", sub: "not inside a function", tone: "good" },
        { id: "r", label: "So the drawing shows every branch", sub: "which 2.5 could not", tone: "good" },
        { id: "s", label: "At the cost of a schema and wiring", sub: "8.6's comparison", tone: "warn" }
      ],
      edges: [["c", "e"], ["e", "d"], ["d", "r"], ["r", "s"]],
      t: "diagram",
      id: "dg-9_3-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "The model picks a category; you picked the destinations (executed)",
      code: `def classify(state):  # stands for a model with structured output (1.5)
    return {"log": ["classified"]}

def route(state) -> Literal["billing", "technical"]:
    return "billing" if "refund" in state["topic"] else "technical"

g = StateGraph(S)
g.add_node("classify", classify)
for n in ("billing", "technical"):
    g.add_node(n, lambda state, n=n: {"log": [n]})
g.add_edge(START, "classify")
g.add_conditional_edges("classify", route)
router = g.compile()
for topic in ("refund", "api error"):
    print(f"{topic:10}", router.invoke({"topic": topic})["log"])`,
      out: `refund     ['classified', 'billing']
api error  ['classified', 'technical']`,
      caption: "The set of possible paths is still enumerable."
    },
    {
      t: "callout",
      kind: "good",
      title: "The cheapest way to add model-driven behaviour",
      body: [
        {
          t: "p",
          text: "The model contributes a classification and you retain every destination, so the number of distinct execution paths equals the number of categories. Cost and latency are bounded by the most expensive branch."
        },
        {
          t: "p",
          text: "This is the pattern most often skipped in favour of an agent, and it solves a surprising proportion of “we need an agent” requirements — because the real requirement is usually *handle these five kinds of request differently*, which is a router."
        }
      ]
    },
    { t: "h2", n: "04", id: "parallel", text: "Parallelisation", sub: "Control: yours, fan-out fixed" },
    {
      kind: "flow",
      title: "The reducer on the shared key is mandatory, not optional",
      caption: "**8.6's superstep model applies in full: all three branches see the same snapshot, none can observe another, and the reducer on the shared findings key is mandatory rather than optional** — without one the fan-in **raises** `InvalidUpdateError`, which 8.3 measured. Which makes parallelisation the pattern that forces you to understand reducers: you cannot build it and discover the requirement later, because it will not run.",
      cols: 3,
      nodes: [
        { id: "s", label: "Three branches, one snapshot", sub: "none observes another", tone: "accent" },
        { id: "w", label: "All three write 'findings'", sub: "in one superstep", tone: "violet" },
        { id: "n", label: "No reducer: InvalidUpdateError", sub: "8.3 measured it", tone: "crit" },
        { id: "r", label: "So the reducer is mandatory", sub: "not an optimisation", tone: "good" },
        { id: "f", label: "You cannot discover it later", sub: "it will not run at all", tone: "teal" }
      ],
      edges: [["s", "w"], ["w", "n"], ["n", "r"], ["r", "f"]],
      t: "diagram",
      id: "dg-9_3-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Three reviewers in one superstep (executed)",
      code: `g = StateGraph(S)
kinds = ["security", "performance", "style"]
for k in kinds:
    g.add_node(k, lambda state, k=k: {"log": [f"{k} review"]})
    g.add_edge(START, k)
g.add_node("merge", lambda state: {"log": [f"merged {len(state['log'])}"]})
g.add_edge(kinds, "merge")
print(g.compile().invoke({"topic": "pull request"})["log"])`,
      out: "['performance review', 'security review', 'style review', 'merged 3']",
      caption: "Latency is the slowest branch; cost is still the sum."
    },
    {
      t: "p",
      text: "8.6's superstep model applies in full: all three see the same snapshot, none can observe another, and the reducer on the shared findings key is **mandatory** rather than optional (8.3) — without one the fan-in raises."
    },
    { t: "h2", n: "05", id: "orchestrator", text: "Orchestrator-worker", sub: "Control: shared" },
    {
      kind: "flow",
      title: "The orchestrator decides how many workers, which a fixed fan-out cannot",
      caption: "**It needs 8.7's list-returning router**: the orchestrator produced three sections, so three workers ran. **A statically wired fan-out would have had to guess that number** — and guessing high wastes calls on sections that do not exist while guessing low drops work. Which is the first pattern in this lesson where the graph is doing something a chain genuinely cannot, rather than doing the same thing with more machinery.",
      cols: 3,
      nodes: [
        { id: "o", label: "The orchestrator plans", sub: "three sections, this time", tone: "violet" },
        { id: "l", label: "Returns a list of destinations", sub: "8.7's dynamic fan-out", tone: "violet" },
        { id: "w", label: "Three workers run", sub: "the count came from runtime", tone: "good" },
        { id: "s", label: "A static fan-out must guess", sub: "high wastes, low drops work", tone: "crit" },
        {
          id: "f",
          label: "The first pattern a chain cannot do",
          sub: "rather than do more slowly",
          tone: "teal"
        }
      ],
      edges: [["o", "l"], ["l", "w"], ["w", "s"], ["s", "f"]],
      t: "diagram",
      id: "dg-9_3-05-4"
    },
    {
      t: "p",
      text: "The orchestrator decides **how many** workers at runtime, which a fixed fan-out cannot — it needs one `Send` per piece of work (lesson 10.2). The program plans a section per topic, and starts as many workers as there are sections."
    },
    {
      t: "code",
      lang: "python",
      title: "Orchestrator and workers (executed)",
      code: `class O(TypedDict, total=False):
    request: str
    sections: list[str]
    done: Annotated[list[str], operator.add]

MAX_WORKERS = 4

def plan(state):  # a model would write this list
    return {"sections": state["request"].split(", ")[:MAX_WORKERS]}

def fan_out(state):
    return [Send("worker", {"section": s}) for s in state["sections"]]

g = StateGraph(O)
g.add_node("plan", plan)
g.add_node("worker", lambda task: {"done": [f"text about {task['section']}"]})
g.add_node("join", lambda state: {"request": " + ".join(state["done"])})
g.add_edge(START, "plan")
g.add_conditional_edges("plan", fan_out, ["worker"])
g.add_edge("worker", "join")
orchestrator = g.compile()
for request in ("price", "price, delivery, returns", "a, b, c, d, e, f, g"):
    print(
        len(orchestrator.invoke({"request": request})["done"]),
        "workers for",
        repr(request),
    )`,
      out: `1 workers for 'price'
3 workers for 'price, delivery, returns'
4 workers for 'a, b, c, d, e, f, g'`,
      caption: "The number of workers is decided at run time, and the cap in `plan` keeps a bad plan affordable."
    },
    {
      t: "trace",
      kind: "state",
      title: "How many workers run?",
      caption: "The drawing shows one `worker` box. Choose a request and see how often it runs.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "plan", x: 182, y: 55, label: "plan" },
          { id: "worker", x: 320, y: 55, label: "worker" },
          { id: "join", x: 458, y: 55, label: "join" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "plan", "", false],
          ["plan", "worker", "", true],
          ["worker", "join", "", false],
          ["join", "__end__", "", false]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "three sections",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["request", null, "price, delivery, returns", true], ["done", null, "[]", true]],
              next: ["plan"],
              note: ""
            },
            {
              label: "plan",
              active: ["plan"],
              done: [],
              ups: [["plan", "{sections: [price, delivery, returns]}"]],
              rows: [
                ["request", "price, delivery, returns", "price, delivery, returns", false],
                ["done", "[]", "[]", false],
                ["sections", null, "[price, delivery, returns]", true]
              ],
              next: ["worker"],
              note: "The plan is a list. The router turns each entry into one `Send`."
            },
            {
              label: "worker",
              active: ["worker"],
              done: ["plan"],
              ups: [
                ["worker", "{done: [text about price]}"],
                ["worker", "{done: [text about delivery]}"],
                ["worker", "{done: [text about returns]}"]
              ],
              rows: [
                ["request", "price, delivery, returns", "price, delivery, returns", false],
                ["sections", "[price, delivery, returns]", "[price, delivery, returns]", false],
                ["done", "[]", "[text about price, text about delivery, text about returns]", true]
              ],
              next: ["join"],
              note: "Three workers ran in the same step, each with its own small input."
            },
            {
              label: "join",
              active: ["join"],
              done: ["plan", "worker", "worker", "worker"],
              ups: [["join", "{request: text about price + text about delivery + text about returns}"]],
              rows: [
                [
                  "request",
                  "price, delivery, returns",
                  "text about price + text about delivery + text about returns",
                  true
                ],
                ["sections", "[price, delivery, returns]", "[price, delivery, returns]", false],
                [
                  "done",
                  "[text about price, text about delivery, text about returns]",
                  "[text about price, text about delivery, text about returns]",
                  false
                ]
              ],
              next: ["__end__"],
              note: "The reducer collected the results, in the order of the plan."
            }
          ]
        },
        {
          label: "one section",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["request", null, "price", true], ["done", null, "[]", true]],
              next: ["plan"],
              note: ""
            },
            {
              label: "plan",
              active: ["plan"],
              done: [],
              ups: [["plan", "{sections: [price]}"]],
              rows: [
                ["request", "price", "price", false],
                ["done", "[]", "[]", false],
                ["sections", null, "[price]", true]
              ],
              next: ["worker"],
              note: ""
            },
            {
              label: "worker",
              active: ["worker"],
              done: ["plan"],
              ups: [["worker", "{done: [text about price]}"]],
              rows: [
                ["request", "price", "price", false],
                ["sections", "[price]", "[price]", false],
                ["done", "[]", "[text about price]", true]
              ],
              next: ["join"],
              note: "The same graph, one worker."
            },
            {
              label: "join",
              active: ["join"],
              done: ["plan", "worker"],
              ups: [["join", "{request: text about price}"]],
              rows: [
                ["request", "price", "text about price", true],
                ["sections", "[price]", "[price]", false],
                ["done", "[text about price]", "[text about price]", false]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The first pattern you cannot enumerate by reading",
      body: [
        {
          t: "p",
          text: "The execution graph depends on what the model planned, so cost and latency become **distributions rather than numbers**. That is the point at which capacity planning changes character: you are reasoning about a p99 rather than a count."
        },
        {
          t: "p",
          text: "Which also means the plan needs a bound. An orchestrator that decides to spawn two hundred workers is a correct implementation of a bad plan, and nothing downstream will question it — so the cap belongs in the orchestrator node, not in the worker."
        }
      ]
    },
    {
      t: "h2",
      n: "06",
      id: "evaluator",
      text: "Evaluator-optimiser",
      sub: "Control: shared, with a cycle"
    },
    {
      kind: "cycle",
      title: "Evaluator-optimiser is a cycle with a condition, so the iteration count is runtime",
      caption: "Generate, evaluate, and loop back if the evaluation says to. **Which makes the iteration count a runtime property** — so, like the orchestrator, this needs a graph rather than wanting one. And it inherits the agent's termination problem in a milder form: **the loop ends when the evaluator is satisfied, so an evaluator that is never satisfied is bounded only by the recursion limit.**",
      centre: "until the evaluator passes",
      nodes: [
        { label: "generate", sub: "a draft", tone: "violet", edge: "then" },
        { label: "evaluate", sub: "against a rubric", tone: "accent", edge: "good enough?" },
        { label: "revise", sub: "with the critique", tone: "good", edge: "back to evaluate" }
      ],
      t: "diagram",
      id: "dg-9_3-06-5"
    },
    {
      t: "code",
      lang: "python",
      title: "Generate, evaluate, loop back (executed)",
      code: `class E(TypedDict, total=False):
    text: str
    score: int
    attempts: Annotated[int, operator.add]
    log: Annotated[list[str], operator.add]

def improving(writer_script, score_script, budget=5):
    writer, judge = FakeChatModel(writer_script), FakeChatModel(score_script)

    def generate(state):
        return {
            "text": writer.invoke("write").content,
            "attempts": 1,
            "log": ["generate"],
        }

    def evaluate(state):
        s = int(judge.invoke("score 1-5: " + state["text"]).content)
        return {"score": s, "log": [f"evaluate(score={s})"]}

    def decide(state) -> Literal["generate", "__end__"]:
        good, spent = state["score"] >= 4, state["attempts"] >= budget
        return END if good or spent else "generate"

    g = StateGraph(E)
    g.add_node("generate", generate)
    g.add_node("evaluate", evaluate)
    g.add_edge(START, "generate")
    g.add_edge("generate", "evaluate")
    g.add_conditional_edges("evaluate", decide)
    return g.compile()

out = improving(["v1", "v2", "v3"], ["2", "3", "4"]).invoke({"log": []})
print(out["log"], "attempts:", out["attempts"])
out = improving(["v"], ["1"]).invoke({"log": []})
print("never good enough: attempts", out["attempts"], "final score", out["score"])`,
      out: `['generate', 'evaluate(score=2)', 'generate', 'evaluate(score=3)', 'generate', 'evaluate(score=4)'] attempts: 3
never good enough: attempts 5 final score 1`,
      caption: "The first run ends on quality, the second on the budget."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The router needs two exit conditions",
      body: [
        {
          t: "p",
          text: "Good enough, **and out of attempts**. The second one is the lesson: without it the only exit is the recursion limit, and 8.9 showed that a graph whose normal failure path is an exception cannot distinguish failure from runaway."
        },
        {
          t: "p",
          text: "With both, “the output never got good enough” is a state you can route on, record, and return to the caller as a result rather than an error — which is what lets a caller decide between retrying, escalating and accepting the best attempt."
        }
      ]
    },
    { t: "h2", n: "07", id: "table", text: "Where the control sits", sub: "The whole catalogue" },
    {
      kind: "matrix",
      title: "Six patterns, sorted by who holds control and whether the paths are enumerable",
      caption: "**The enumerable column is the one that decides how you test and budget.** The first three have control in your code and **exactly enumerable paths** — so you can assert on the path, bound the cost and draw the graph completely. The last three take their shape from runtime, and the agent row is the honest end of it: **control is the model's and nothing is bounded**, which is 3.8's p95 and 8.9's recursion limit in one line.",
      cols: ["Control", "Paths enumerable?"],
      rows: [
        "Prompt chaining",
        "Routing",
        "Parallelisation",
        "Orchestrator-worker",
        "Evaluator-optimiser",
        "Agent"
      ],
      cells: [
        [{ text: "yours", tone: "good" }, { text: "yes - exactly one", tone: "good" }],
        [{ text: "yours", tone: "good" }, { text: "yes - one per category", tone: "good" }],
        [{ text: "yours", tone: "good" }, { text: "yes - a fixed fan-out", tone: "good" }],
        ["shared", { text: "no - the count is runtime", tone: "warn" }],
        ["shared", { text: "no - iterations are runtime", tone: "warn" }],
        [{ text: "the model's", tone: "crit" }, { text: "no - nothing is bounded", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-9_3-07-6"
    },
    {
      t: "table",
      head: ["pattern", "control", "paths enumerable?"],
      rows: [
        ["prompt chaining", "yours", "**yes** — exactly one"],
        ["routing", "yours", "**yes** — one per category"],
        ["parallelisation", "yours", "**yes** — fixed fan-out"],
        ["orchestrator-worker", "shared", "no — count from runtime"],
        ["evaluator-optimiser", "shared", "no — iterations from runtime"],
        ["agent", "the model's", "no — nothing is bounded"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Use the least agentic pattern that solves the problem",
      body: [
        {
          t: "p",
          text: "Every row down that table trades predictability for flexibility. Reading upward is the cheaper direction: a bounded pattern that nearly works is usually closer to a solution than an agent that works unpredictably."
        },
        {
          t: "p",
          text: "And most tasks described as needing an agent are a router plus three tools. The tell is whether the *sequence* of operations genuinely varies by request, or whether only the *choice* does — the second is routing, and it keeps every property you want."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Implement the pattern catalogue",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Build the five patterns of this lesson as graphs. Then answer two questions for each, with code where you can: how many paths are possible, and what is the **largest** number of model calls one request can cost?"
        }
      ],
      requirements: [
        "The drawn graph gives the number of paths",
        "Every pattern has a largest number of model calls",
        "The loop has two exit conditions",
        "Say who holds the control in each pattern"
      ],
      hint: "`app.get_graph().edges` is enough to count paths. A cycle means that there is no fixed number.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# count the possible paths of each pattern from its drawing
def paths(app, limit=50):
    edges = {}
    for e in app.get_graph().edges:
        edges.setdefault(e.source, []).append(e.target)
    found, todo = 0, [("__start__", frozenset())]
    while todo:
        node, seen = todo.pop()
        if node == "__end__":
            found += 1
        elif node in seen:
            return "no fixed number (cycle)"
        else:
            todo += [(t, seen | {node}) for t in edges.get(node, [])]
    return found

print("routing               ", paths(router))
print(
    "orchestrator-worker   ",
    paths(orchestrator),
    "in the drawing, but the number of workers comes from the plan",
)
print("evaluator-optimiser   ", paths(improving(["v"], ["5"])))

worst = {
    "routing": 1 + 1,
    "orchestrator-worker": 1 + MAX_WORKERS + 1,
    "evaluator-optimiser": 5 * 2,
}
print("most model calls:", worst)`,
        out: `routing                2
orchestrator-worker    1 in the drawing, but the number of workers comes from the plan
evaluator-optimiser    no fixed number (cycle)
most model calls: {'routing': 2, 'orchestrator-worker': 6, 'evaluator-optimiser': 10}`,
        notes: [
          { t: "p", text: "Routing: you know every path. The model chooses one of them." },
          {
            t: "p",
            text: "With orchestrator and workers only the cap makes the cost predictable. Without `MAX_WORKERS` there is no worst case."
          },
          {
            t: "p",
            text: "The loop has two exits. Remove the budget, and its worst case is the recursion limit."
          }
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
          text: "A team builds an agent with five tools for a support assistant. It works most of the time, occasionally calls three tools when one would do, occasionally loops, and nobody can quote a per-request cost. Six weeks go into prompt engineering to make it more decisive."
        },
        {
          t: "p",
          text: "Looking at the traffic, every request resolves to exactly one of five known intents, and each intent needs exactly one tool. The *choice* varies; the *sequence* never does. That is a router, and as a router the cost is one classification call plus one tool call, the paths number five, and looping is structurally impossible."
        },
        {
          t: "p",
          text: "The prompt engineering was trying to make the model behave like a router, which is work a conditional edge does for free and correctly. The diagnostic question is the one that generalises: does the sequence of operations genuinely vary by request, or only the choice? If only the choice varies, every property you are fighting for — bounded cost, enumerable paths, no loops — is available by construction."
        }
      ]
    }
  ],
  takeaways: [
    "**A workflow is control flow you wrote; an agent is control flow the model decides.**",
    "**It is a spectrum, and the question is where the control sits.**",
    "**That decides predictability**: a workflow's cost and latency are countable by reading the graph.",
    "**An agent's are not** — which is why a framework needs a recursion limit at all.",
    "**Prompt chaining: one path.** A chain, so a graph adds nothing without a gate between steps.",
    "**Routing: one path per category**, and the cheapest way to add model-driven behaviour.",
    "**Parallelisation: fixed fan-out**, latency is the slowest branch and cost is still the sum.",
    "**And its reducer is mandatory** — a fan-in without one raises (8.3).",
    "**Orchestrator-worker is the first pattern you cannot enumerate by reading.**",
    "**So cost and latency become distributions**, and the worker cap belongs in the orchestrator.",
    "**The evaluator-optimiser needs two exit conditions**: good enough, and out of attempts.",
    "**Without the second, the only exit is the recursion limit** — failure indistinguishable from runaway.",
    "**Use the least agentic pattern that solves the problem.**",
    "**Most tasks described as needing an agent are a router plus three tools.**",
    "**The tell: does the sequence vary by request, or only the choice?**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What distinguishes a workflow from an agent?",
        options: [
          "Agents use tools and workflows do not",
          "Who decides the control flow: you or the model",
          "Agents have cycles; workflows are linear",
          "Workflows are compiled; agents are interpreted"
        ],
        answer: 1,
        why: "Both can use tools, have cycles and call models. The difference is who decides the sequence, and it has a concrete consequence: a workflow's cost, latency and failure modes are enumerable by reading the graph, while an agent's are not. That is why frameworks need a recursion limit — the ceiling exists because nobody can bound an agent's step count statically."
      },
      {
        stem: "Why does an evaluator-optimiser router need two exit conditions?",
        options: [
          "To handle both success and error states",
          "Otherwise only the recursion limit ends a failure",
          "To let the evaluator skip the first pass",
          "Because the quality score may be missing"
        ],
        answer: 1,
        why: "Exiting only on 'good enough' means a generator that never reaches the threshold loops until GraphRecursionError, which is an exception rather than a result. With an explicit budget, 'never got good enough' becomes a state you can route on, record, and hand back to the caller — who can then retry, escalate or accept the best attempt."
      },
      {
        stem: "Which pattern is the first whose execution paths cannot be enumerated by reading the code?",
        options: [
          "Routing, as the model picks the category",
          "Orchestrator-worker: the plan sets the count",
          "Parallelisation, as branches fail separately",
          "Prompt chaining, as each output varies"
        ],
        answer: 1,
        why: "Routing has one path per category and parallelisation has a fixed fan-out, so both remain countable. An orchestrator decides the worker count at runtime, so the execution graph depends on what the model planned — and cost and latency become distributions rather than numbers. That is also why the worker cap belongs in the orchestrator node."
      },
      {
        stem: "A support assistant resolves every request to one of five intents, each needing one tool. What pattern fits?",
        options: [
          "An agent, so the model can combine tools",
          "Routing: five fixed paths, no looping",
          "Orchestrator-worker, to parallelise calls",
          "Evaluator-optimiser, to retry poor answers"
        ],
        answer: 1,
        why: "The decisive question is whether the sequence of operations varies or only the choice does. Here only the choice varies, which a conditional edge expresses exactly — giving bounded cost of one classification plus one tool call, five enumerable paths, and no possibility of a loop. Building it as an agent means prompt-engineering a model into behaving like a router."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Workflows and agents",
    questions: [
      {
        level: "core",
        q: "When would you build an agent rather than a workflow?",
        strong: "A strong answer asks whether the sequence varies or only the choice.",
        answer: [
          {
            t: "p",
            text: "When the sequence of operations genuinely varies by request, not just the choice of operation. That distinction decides it for most of the cases I have seen."
          },
          {
            t: "p",
            text: "If the request resolves to one of a known set of intents and each needs a known operation, that is routing — the model contributes a classification and I keep every destination. Cost is one classification call plus the work, the paths number the categories, and looping is structurally impossible."
          },
          {
            t: "p",
            text: "An agent is for when you genuinely cannot say in advance how many steps are needed or in what order — open-ended research, debugging, anything where the next action depends on what the last one returned in a way you cannot enumerate."
          },
          {
            t: "p",
            text: "The reason I default toward workflows is predictability. A workflow's cost, latency and failure modes are countable by reading the graph. An agent's are not, which is why frameworks ship a recursion limit at all — it exists because nobody can bound an agent's step count statically."
          }
        ]
      },
      {
        level: "advanced",
        q: "How would you make an agentic system more predictable?",
        strong: "A strong answer moves control back up the spectrum deliberately.",
        answer: [
          {
            t: "p",
            text: "By moving control back toward me wherever the flexibility is not being used — which is usually most places."
          },
          {
            t: "p",
            text: "The first move is to look at real traffic and ask how many distinct sequences actually occur. I have seen an agent with five tools where every request used exactly one tool, chosen from five — so the sequence never varied and six weeks had gone into prompt-engineering the model into behaving like a router. Replacing it with a conditional edge made the cost one call plus one tool, the paths five, and loops impossible."
          },
          {
            t: "p",
            text: "Where I genuinely need an agent, I would bound it explicitly rather than rely on the framework. A step budget in the state with a router that ends on it, so 'gave up' is a result rather than a GraphRecursionError. A cap on any fan-out in the node that decides the count, because an orchestrator spawning two hundred workers is a correct implementation of a bad plan."
          },
          {
            t: "p",
            text: "And for anything with a quality loop, two exit conditions — good enough, and out of attempts. Omitting the second is the commonest version of this mistake, and it means the only exit is an exception."
          },
          {
            t: "p",
            text: "The general rule I would state is: use the least agentic pattern that solves the problem, and read the catalogue upward rather than downward. A bounded pattern that nearly works is closer to a solution than an agent that works unpredictably."
          }
        ]
      },
      {
        level: "core",
        q: "A stakeholder asks for 'an AI agent'. How do you scope it?",
        strong: "A strong answer converts the request into the control question.",
        answer: [
          {
            t: "p",
            text: "By turning it into a question about control: does the sequence of operations genuinely vary by request, or only the choice of operation?"
          },
          {
            t: "p",
            text: "So I would ask for ten or twenty real examples of what it should handle, and look at what each one requires. If every example resolves to one of a handful of intents and each needs one known operation, that is a router — and I would say so, because as a router the cost is one classification plus the work, the paths are enumerable, and looping is structurally impossible."
          },
          {
            t: "p",
            text: "If the examples genuinely differ in how many steps and in what order — research, diagnosis, anything where the next action depends on what the last returned in a way nobody can enumerate — then an agent is the right shape and I would scope the bounds explicitly alongside it."
          },
          {
            t: "p",
            text: "What I would be direct about is the trade. A workflow's cost, latency and failure modes are countable by reading the graph. An agent's are not, which is why frameworks ship a recursion limit — and on the version I measured the default allowed over ten thousand supersteps, all of which execute."
          },
          {
            t: "p",
            text: "In my experience most requests described as needing an agent are a router plus three tools, and saying that early is more useful than discovering it after six weeks of prompt engineering."
          }
        ]
      }
    ]
  }
});
