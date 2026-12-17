from mk import *
p = Patch("11.5")
p.code("The first task", "The first task (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph
from langgraph.store.memory import InMemoryStore
from fake import FakeChatModel

class S(TypedDict, total=False):
    task: str
    answer: str
    verdict: str
    attempt: Annotated[int, operator.add]
    log: Annotated[list[str], operator.add]

store = InMemoryStore()
TOPIC = ("lessons", "refunds")

def solver(messages):                                        # stands for a model that follows a lesson if it has one
    text = " ".join(str(m.content) for m in messages)
    return "30 days, to the original payment method" if "state the destination" in text else "30 days"

def build(solve_model, reflect_model, budget=3):
    def solve(s):
        lessons = [i.value["text"] for i in store.search(TOPIC, limit=3)]
        a = solve_model.invoke([("system", f"Lessons: {lessons}"), ("human", s["task"])]).content
        return {"answer": a, "attempt": 1, "log": [f"solve with {len(lessons)} lesson(s) -> {a!r}"]}
    def judge(s):                                            # external and cheap: code, not a model
        v = "PASS" if "payment method" in s["answer"] else "FAIL: did not say where the money goes"
        return {"verdict": v, "log": [f"judge: {v}"]}
    def reflect(s):
        text = reflect_model.invoke(f"Why did this fail? {s['verdict']}").content
        store.put(TOPIC, f"lesson-{s['attempt']}", {"text": text, "because": s["verdict"], "task": s["task"]})
        return {"log": ["wrote a lesson"]}
    g = StateGraph(S)
    for n, f in (("solve", solve), ("judge", judge), ("reflect", reflect)): g.add_node(n, f)
    g.add_edge(START, "solve"); g.add_edge("solve", "judge"); g.add_edge("reflect", "solve")
    g.add_conditional_edges("judge", lambda s: END if s["verdict"] == "PASS" or s["attempt"] >= budget else "reflect", ["reflect", END])
    return g.compile()

LESSON = "When asked about refunds, always state the destination of the money."
app = build(FakeChatModel([solver]), FakeChatModel([LESSON]))
print(*app.invoke({"task": "How do refunds work?"})["log"], sep="\\n")
''', "The lesson was written to the store, then injected into the retry.")
p.norun("The reflect node writes to the store", "The reflect node writes to the store", '''
def reflect(s):
    text = reflect_model.invoke(f"Why did this fail? {s['verdict']}").content
    store.put(TOPIC, f"lesson-{s['attempt']}", {"text": text, "because": s["verdict"], "task": s["task"]})
    return {"log": ["wrote a lesson"]}
''', "A namespace tuple (9.6), and the reason next to the text. Without the reason nobody can review it later.")
p.code("The lesson", "The lesson (executed)", '''
for item in store.search(TOPIC):
    print(item.key, item.value)
''', "Written by the model, stored outside the run.")
p.code("With the lesson in the prompt", "Another task, with the lesson in the prompt (executed)", '''
print(*app.invoke({"task": "Refund for a broken mug?"})["log"], sep="\\n")
''', "A **different** question, passed on the first attempt.")
p.trace("Another task", "First attempt, lesson, second attempt", "The store is emptied first, so the first task has to learn again. The second run finds the lesson.", '''
for i in store.search(TOPIC): store.delete(TOPIC, i.key)
a = build(FakeChatModel([solver]), FakeChatModel([LESSON]))
r1 = record(a, {"task": "How do refunds work?"}, "first task", {2: "The judge is code: it looks for the payment method.", 3: "The lesson goes to the **store**, not to the state.", 4: "The same task again, now with one sentence more in the prompt."})
r2 = record(a, {"task": "Refund for a broken mug?"}, "second task", {1: "A new run with an empty state. The lesson came from the store."})
dump(a, r1, r2)
''')
p.sol("solution.py", '''
# lessons on probation: a new lesson must help on old cases before it is used everywhere
CASES = {"How do refunds work?": "payment method", "Is shipping free?": "yes", "Refund for a mug?": "payment method"}

def answer(task, lessons):                                   # the scripted solver again
    text = " ".join(lessons)
    if "refund" in task.lower(): return "30 days" + (", to the payment method" if "destination" in text else "")
    return "It depends on many factors." if "comprehensive" in text else "yes"

def score(lessons):
    return sum(want in answer(task, lessons) for task, want in CASES.items())

class Lessons:
    def __init__(self, cap=3): self.cap, self.active = cap, []
    def propose(self, text):
        before, after = score(self.active), score([*self.active, text])
        keep = after > before
        if keep: self.active = [*self.active, text][-self.cap:]
        return f"{'kept   ' if keep else 'refused'} {before}/{len(CASES)} -> {after}/{len(CASES)}: {text}"

book = Lessons()
print(book.propose("State the destination of the money."))
print(book.propose("Always give detailed, comprehensive answers."))
print(book.propose("Be polite."))
print("active:", book.active)
''', ["A lesson from one failure is a sample of one. Testing it on old cases costs little and catches the worst ones.", "The second lesson sounds sensible and breaks an answer that was right.", "The cap keeps the prompt small. The namespace keeps a lesson about refunds away from other topics.", "All of this needs a judge that you trust: a test, a schema, a status code."],
      body=["A lesson that the model writes after one failure can make other answers worse. Build a book of lessons that accepts a new one only if it **improves the score on a small set of old cases**, and that never holds more than a few."],
      requirements=["A set of cases with a check that is code", "A lesson that helps is kept", "A lesson that breaks an old case is refused", "A lesson without an effect is refused", "A cap on the number of active lessons"], hint="Compute the score before and after. Keep the lesson only if the score went up.")
p.save()
