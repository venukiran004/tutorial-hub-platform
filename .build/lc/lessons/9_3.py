from mk import *
p = Patch("9.3")
p.code("A fixed sequence", "A fixed sequence (executed)", '''
import operator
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
        return {"text": model.invoke(f"{name}: {state.get('text', state['topic'])}").content, "log": [name]}
    return node

m = FakeChatModel(["1. intro 2. numbers", "A first draft.", "A polished text."])
g = StateGraph(S).add_sequence([(n, step(n, m)) for n in ("outline", "draft", "polish")])
g.add_edge(START, "outline")
out = g.compile().invoke({"topic": "refunds"})
print(out["log"], "->", out["text"], f"({len(m.seen)} model calls)")
''', "Three model calls, always, in that order.")
p.code("The model picks a category", "The model picks a category; you picked the destinations (executed)", '''
def classify(state):                                        # stands for a model with structured output (1.5)
    return {"log": ["classified"]}

def route(state) -> Literal["billing", "technical"]:
    return "billing" if "refund" in state["topic"] else "technical"

g = StateGraph(S)
g.add_node("classify", classify)
for n in ("billing", "technical"):
    g.add_node(n, lambda state, n=n: {"log": [n]})
g.add_edge(START, "classify"); g.add_conditional_edges("classify", route)
router = g.compile()
for topic in ("refund", "api error"):
    print(f"{topic:10}", router.invoke({"topic": topic})["log"])
''', "The set of possible paths is still enumerable.")
p.code("Three reviewers in one superstep", "Three reviewers in one superstep (executed)", '''
g = StateGraph(S)
kinds = ["security", "performance", "style"]
for k in kinds:
    g.add_node(k, lambda state, k=k: {"log": [f"{k} review"]}); g.add_edge(START, k)
g.add_node("merge", lambda state: {"log": [f"merged {len(state['log'])}"]})
g.add_edge(kinds, "merge")
print(g.compile().invoke({"topic": "pull request"})["log"])
''', "Latency is the slowest branch; cost is still the sum.")
p.sub("it needs 8.7's list-returning router. In the measured run the orchestrator produced three sections, so three workers ran; a statically wired fan-out would have had to guess that number.", "it needs one `Send` per piece of work (lesson 10.2). The program plans a section per topic, and starts as many workers as there are sections.")
p.prog("The orchestrator decides **how many**", "Orchestrator and workers (executed)", '''
class O(TypedDict, total=False):
    request: str
    sections: list[str]
    done: Annotated[list[str], operator.add]

MAX_WORKERS = 4
def plan(state):                                            # a model would write this list
    return {"sections": state["request"].split(", ")[:MAX_WORKERS]}
def fan_out(state):
    return [Send("worker", {"section": s}) for s in state["sections"]]

g = StateGraph(O)
g.add_node("plan", plan); g.add_node("worker", lambda task: {"done": [f"text about {task['section']}"]})
g.add_node("join", lambda state: {"request": " + ".join(state["done"])})
g.add_edge(START, "plan"); g.add_conditional_edges("plan", fan_out, ["worker"]); g.add_edge("worker", "join")
orchestrator = g.compile()
for request in ("price", "price, delivery, returns", "a, b, c, d, e, f, g"):
    print(len(orchestrator.invoke({"request": request})["done"]), "workers for", repr(request))
''', "The number of workers is decided at run time, and the cap in `plan` keeps a bad plan affordable.")
p.trace("Orchestrator and workers", "How many workers run?", "The drawing shows one `worker` box. Choose a request and see how often it runs.", '''
dump(orchestrator, record(orchestrator, {"request": "price, delivery, returns"}, "three sections", {1: "The plan is a list. The router turns each entry into one `Send`.", 2: "Three workers ran in the same step, each with its own small input.", 3: "The reducer collected the results, in the order of the plan."}), record(orchestrator, {"request": "price"}, "one section", {2: "The same graph, one worker."}))
''')
p.code("Generate, evaluate, loop back", "Generate, evaluate, loop back (executed)", '''
class E(TypedDict, total=False):
    text: str
    score: int
    attempts: Annotated[int, operator.add]
    log: Annotated[list[str], operator.add]

def improving(writer_script, score_script, budget=5):
    writer, judge = FakeChatModel(writer_script), FakeChatModel(score_script)
    def generate(state):
        return {"text": writer.invoke("write").content, "attempts": 1, "log": ["generate"]}
    def evaluate(state):
        s = int(judge.invoke("score 1-5: " + state["text"]).content)
        return {"score": s, "log": [f"evaluate(score={s})"]}
    def decide(state) -> Literal["generate", "__end__"]:
        good, spent = state["score"] >= 4, state["attempts"] >= budget
        return END if good or spent else "generate"
    g = StateGraph(E)
    g.add_node("generate", generate); g.add_node("evaluate", evaluate)
    g.add_edge(START, "generate"); g.add_edge("generate", "evaluate"); g.add_conditional_edges("evaluate", decide)
    return g.compile()

out = improving(["v1", "v2", "v3"], ["2", "3", "4"]).invoke({"log": []})
print(out["log"], "attempts:", out["attempts"])
out = improving(["v"], ["1"]).invoke({"log": []})
print("never good enough: attempts", out["attempts"], "final score", out["score"])
''', "The first run ends on quality, the second on the budget.")
p.sol("solution.py", '''
# count the possible paths of each pattern from its drawing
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
print("orchestrator-worker   ", paths(orchestrator), "in the drawing, but the number of workers comes from the plan")
print("evaluator-optimiser   ", paths(improving(["v"], ["5"])))

worst = {"routing": 1 + 1, "orchestrator-worker": 1 + MAX_WORKERS + 1, "evaluator-optimiser": 5 * 2}
print("most model calls:", worst)
''', ["Routing: you know every path. The model chooses one of them.", "With orchestrator and workers only the cap makes the cost predictable. Without `MAX_WORKERS` there is no worst case.", "The loop has two exits. Remove the budget, and its worst case is the recursion limit."],
      body=["Build the five patterns of this lesson as graphs. Then answer two questions for each, with code where you can: how many paths are possible, and what is the **largest** number of model calls one request can cost?"],
      requirements=["The drawn graph gives the number of paths", "Every pattern has a largest number of model calls", "The loop has two exit conditions", "Say who holds the control in each pattern"], hint="`app.get_graph().edges` is enough to count paths. A cycle means that there is no fixed number.")
p.save()
