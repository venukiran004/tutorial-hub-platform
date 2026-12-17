from mk import *
p = Patch("11.2")
p.code("Three requests", "Three requests (executed)", '''
from typing import Literal, TypedDict
from pydantic import BaseModel, ValidationError
from langgraph.graph import START, StateGraph
from fake import FakeChatModel, ask, call

CATS = ["billing", "technical", "account"]

class S(TypedDict, total=False):
    text: str
    category: str
    answer: str

def build(model, route, extra=()):
    g = StateGraph(S)
    g.add_node("classify", lambda s: {"category": model.invoke(f"Answer with one of {CATS}: {s['text']}").content.strip()})
    for c in [*CATS, *extra]:
        g.add_node(c, lambda s, c=c: {"answer": f"{c} handled {s['category']!r}"})
    g.add_edge(START, "classify"); g.add_conditional_edges("classify", route, {c: c for c in [*CATS, *extra]})
    return g.compile()

def trusting(state): return state["category"]

for text, reply in (("I want a refund", "billing"), ("the API returns 500", "technical")):
    print(f"{text!r:24}", build(FakeChatModel([reply]), trusting).invoke({"text": text})["answer"])
''', "The branch did no model work, so the cost is one classification plus the handler.")
p.code("A category not in the path map", "What models really answer (executed)", '''
replies = ["Billing", "billing.", "I think it is billing", "nonsense"]
for r in replies:
    try:
        print(f"{r!r:24}", build(FakeChatModel([r]), trusting).invoke({"text": "x"})["answer"])
    except KeyError as e:
        print(f"{r!r:24} KeyError {e}")
''', "8.7's failure, reached from model output.")
p.code("So: a default branch", "So: a default branch, always (executed)", '''
def safe(state):
    c = state["category"].lower().strip(" .")                 # forgive the form, not the content
    return c if c in CATS else "fallback"

for r in replies:
    print(f"{r!r:24}", build(FakeChatModel([r]), safe, ["fallback"]).invoke({"text": "x"})["answer"])
''', "Membership checked in the router.")
p.trace("So: a default branch", "The same router with four replies", "Choose what the model answers.", '''
apps = [(r, build(FakeChatModel([r]), safe, ["fallback"])) for r in ("billing", "technical", "I think it is billing")]
dump(apps[0][1], *[record(a, {"text": "refund please"}, r, {1: f"The model wrote `{r}`. " + ("It is in the list, so the branch is taken." if r in CATS else "That is not one of the three words. The router sends it to `fallback`.")}) for r, a in apps])
''')
p.code("A constrained classification", "A constrained classification (executed)", '''
class Classification(BaseModel):
    """The kind of support request."""
    category: Literal["billing", "technical", "account", "unclear"]

def classify(model, text):
    reply = model.bind_tools([Classification]).invoke(text)          # what with_structured_output does (1.5)
    return Classification.model_validate(reply.tool_calls[0]["args"]).category

print(classify(FakeChatModel([ask(call("Classification", category="billing"))]), "refund"))
try:
    classify(FakeChatModel([ask(call("Classification", category="legal"))]), "sue you")
except ValidationError as e:
    print("ValidationError:", e.errors()[0]["msg"])
''', "Give the model an honest way out: `unclear` is a category too. Without it every request that fits nowhere is pushed into a wrong one.")
p.sol("solution.py", '''
# a router with a default branch, and a log that shows when the default is used too often
from collections import Counter

class Router:
    def __init__(self, model):
        self.model, self.counts = model, Counter()
    def route(self, text):
        raw = self.model.invoke(f"Answer with one of {CATS}: {text}").content
        c = raw.lower().strip(" .")
        target = c if c in CATS else "fallback"
        self.counts[target] += 1
        return target, raw
    def alarm(self, limit=.2):
        share = self.counts["fallback"] / max(1, self.counts.total())
        return f"ALARM: {share:.0%} of the requests use the fallback" if share > limit else f"ok, fallback {share:.0%}"

old = Router(FakeChatModel(["billing", "technical", "Account", "billing", "nonsense"]))
new = Router(FakeChatModel(["This appears to be a billing question.", "technical", "The category is account.", "billing", "billing"]))
for name, r in (("old model", old), ("new model", new)):
    for i in range(5):
        r.route(f"request {i}")
    print(name, dict(r.counts), "-", r.alarm())

# every outcome, without a graph or a model call
assert {Router(FakeChatModel([x])).route("t")[0] for x in ("billing", "technical", "account", "?")} == {*CATS, "fallback"}
''', ["The check belongs in the router. A sentence in the prompt is a request, a check in code is a guarantee.", "The fallback turns an error into a handled case. The counter turns a silent drop in quality into an alarm.", "In a real system use structured output as well. The fallback stays, because the category can still be the wrong one."],
      body=["Build a router that survives every answer of the model. Then simulate an upgrade to a chattier model, and make the system **notice** that more requests than usual land in the fallback."],
      requirements=["An unknown category goes to the fallback", "Small differences in spelling are accepted", "The share of the fallback is measured, with a limit", "Every outcome is tested without a graph"], hint="Return the raw answer together with the target. You will want it in the log when the alarm goes off.")
p.save()
