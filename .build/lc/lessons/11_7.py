from mk import *
p = Patch("11.7")
NOTE = "The scores come from an embedding model (all-MiniLM-L6-v2) over the 60-document corpus of module 5, in an earlier version of this lesson. They were not measured again. The program below shows the same three paths and runs without a model."
p.rec("The good path", NOTE)
p.rec("The rewrite path", "Same setup as above.")
p.rec("The give-up path", "Same setup as above.")
p.prog("The give-up path", "The whole graph, with a small word-based retriever (executed)", '''
import operator, re
from typing import Annotated, Literal, TypedDict
from pydantic import BaseModel
from langgraph.graph import END, START, StateGraph
from fake import FakeChatModel, ask, call

DOCS = {"data-retention": "We keep your information for 24 months after the last login.",
        "cancel-order": "An order can be cancelled until it is shipped.",
        "cancel-subscription": "Cancel your subscription in the settings. Auto-renewal stops at once."}
STOP = set("a an the is it of to i my do you we for in how what until be can".split())
def words(t): return set(re.findall(r"[a-z]+", t.lower())) - STOP

def search(query):                                           # the share of the query's words found in the document
    q = words(query)
    return sorted(((len(q & words(d)) / max(1, len(q)), k) for k, d in DOCS.items()), reverse=True)

class S(TypedDict, total=False):
    question: str
    query: str
    found: list[str]
    score: float
    rewrites: Annotated[int, operator.add]
    answer: str

def build(rewriter, writer, limit=.5):
    def retrieve(s):
        score, key = search(s.get("query") or s["question"])[0]
        return {"found": [key], "score": round(score, 2)}
    def decide(s) -> Literal["generate", "rewrite", "give_up"]:
        if s["score"] >= limit: return "generate"
        return "rewrite" if s.get("rewrites", 0) < 1 else "give_up"
    g = StateGraph(S)
    g.add_node("retrieve", retrieve)
    g.add_node("rewrite", lambda s: {"query": rewriter.invoke("Rewrite for search: " + s["question"]).content, "rewrites": 1})
    g.add_node("generate", lambda s: {"answer": writer.invoke(f"{DOCS[s['found'][0]]} Q: {s['question']}").content})
    g.add_node("give_up", lambda s: {"answer": "I found nothing about this in our documents."})
    g.add_edge(START, "retrieve"); g.add_conditional_edges("retrieve", decide); g.add_edge("rewrite", "retrieve")
    return g.compile()

runs = {"keep my information": ("-", "24 months after your last login."),
        "I want out": ("cancel subscription", "Cancel it in the settings."),
        "airspeed of a swallow": ("swallow velocity", "-")}
for q, (rewritten, answer) in runs.items():
    out = build(FakeChatModel([rewritten]), FakeChatModel([answer])).invoke({"question": q})
    print(f"{q!r:24} score={out['score']:<5} rewrites={out.get('rewrites', 0)}  {out['answer']}")
''', "Rewriter and writer are scripted; retrieval, grading and routing are real.")
p.trace("The whole graph", "Three questions, three paths", "Choose a question and follow the score.", '''
def play(q, notes):
    r, a = runs[q]
    app = build(FakeChatModel([r]), FakeChatModel([a]))
    return app, record(app, {"question": q}, q, notes)
app, r1 = play("keep my information", {1: "Good enough at the first attempt: straight to `generate`."})
_, r2 = play("I want out", {1: "No word of the question is in any document.", 2: "The rewrite uses the words of the documents.", 3: "Now the score is above the limit."})
_, r3 = play("airspeed of a swallow", {3: "Still nothing after one rewrite. The graph says so, and does not guess."})
dump(app, r1, r2, r3)
''')
p.code("the support check as a node", "The support check as a node (executed)", '''
class Support(BaseModel):
    """Whether the draft is supported by the retrieved text."""
    supported: bool
    unsupported_claim: str = ""

class R(TypedDict, total=False):
    context: str
    draft: str
    problem: str
    attempts: Annotated[int, operator.add]

def self_rag(writer, grader, budget=2):
    def generate(s):
        hint = f" Avoid this claim: {s['problem']}" if s.get("problem") else ""
        return {"draft": writer.invoke(s["context"] + hint).content, "attempts": 1}
    def check(s):
        reply = grader.bind_tools([Support]).invoke(f"Context: {s['context']} Draft: {s['draft']}")
        v = Support.model_validate(reply.tool_calls[0]["args"])
        return {"problem": "" if v.supported else v.unsupported_claim}
    def route(s):
        return END if not s["problem"] else "generate" if s["attempts"] < budget else "decline"
    g = StateGraph(R)
    g.add_node("generate", generate); g.add_node("check", check)
    g.add_node("decline", lambda s: {"draft": "I cannot answer this from the document."})
    g.add_edge(START, "generate"); g.add_edge("generate", "check"); g.add_conditional_edges("check", route, ["generate", "decline", END])
    return g.compile()

BAD, OK = ask(call("Support", supported=False, unsupported_claim="free of charge")), ask(call("Support", supported=True))
for name, verdicts in {"repaired": [BAD, OK], "never supported": [BAD]}.items():
    writer = FakeChatModel(["Cancel any time, free of charge.", "Cancel it in the settings."])
    out = self_rag(writer, FakeChatModel(verdicts)).invoke({"context": DOCS["cancel-subscription"]})
    print(f"{name:16} attempts={out['attempts']}  {out['draft']}")
print("the second attempt was told:", writer.seen[1][0].content[-32:])
''', "The attempt counter is the part not to leave out: a support check with no cap is a loop between writing and criticism. **Two attempts, then decline.**")
p.sol("solution.py", '''
# a two-stage grader: the free score decides the clear cases, a model only the unclear ones
def grade(question, grader, low=.2, high=.6):
    score, key = search(question)[0]
    if score >= high: return "good", "score"
    if score < low:   return "weak", "score"
    reply = grader.invoke(f"Does this answer the question? yes or no. Q: {question} D: {DOCS[key]}").content
    return ("good" if reply.strip().lower().startswith("yes") else "weak"), "model"

grader = FakeChatModel([lambda m: "yes" if "information" in m[0].content.split("D:")[0] else "no"])
questions = ["keep my information", "cancel subscription", "airspeed swallow", "how long is information stored", "cancel my shipped pizza today"]
for q in questions:
    print(f"{q:32} {search(q)[0][0]:.2f} {grade(q, grader)}")
print("model calls:", len(grader.seen), "for", len(questions), "questions, against", len(questions), "with a model as the only grader")
''', ["The good path costs nothing extra: one retrieval, no model call for grading.", "Two limits instead of one. Between them the score says little, and only there a second opinion is worth its price.", "The limits depend on the retriever and the documents. Choose them with labelled questions, not by feeling.", "The last outcome is *give up*. Without it the graph answers from the wrong document."],
      body=["Grading every retrieval with a model is expensive. Build a two-stage grader: clear cases are decided by the retrieval score alone, and only the uncertain middle goes to a model. Count the model calls."],
      requirements=["Two limits, with an uncertain zone between them", "The result says who decided, the score or the model", "At least one question takes each way", "Compare the number of model calls with grading everything by model"], hint="Return a pair: the verdict and who gave it.")
p.save()
