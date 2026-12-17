from mk import *
p = Patch("11.4")
p.code("The trace", "Three rounds (executed)", '''
import operator
from typing import Annotated, Literal, TypedDict
from pydantic import BaseModel
from langgraph.graph import END, START, StateGraph
from fake import FakeChatModel

class S(TypedDict, total=False):
    draft: str
    critique: str
    previous: str
    rounds: Annotated[int, operator.add]
    exit: str
    log: Annotated[list[str], operator.add]

DRAFTS = ["Refunds take 30 days.", "Refunds are available within 30 days of purchase, to the original payment method.",
          "Refunds are available within 30 days of purchase and reach the original payment method within 5 business days."]
CRITIQUES = ["Too terse. State the payment method.", "Better. Add the processing time.", "GOOD"]

def build(writer, critic, budget=3):
    def generate(s):
        note = f" Revise. Draft: {s['draft']} Critique: {s['critique']}" if s.get("critique") else ""
        d = writer.invoke("Answer the refund question." + note).content
        return {"draft": d, "rounds": 1, "log": [f"generate: {d[:40]}"]}
    def review(s):
        c = critic.invoke(f"Criticise: {s['draft']}").content
        why = "good" if c.startswith("GOOD") else "no progress" if c == s.get("critique") else "budget" if s["rounds"] >= budget else ""
        return {"critique": c, "exit": why, "log": [f"critique: {c}"]}
    g = StateGraph(S)
    g.add_node("generate", generate); g.add_node("review", review)
    g.add_edge(START, "generate"); g.add_edge("generate", "review")
    g.add_conditional_edges("review", lambda s: END if s["exit"] else "generate", ["generate", END])
    return g.compile()

writer, critic = FakeChatModel(DRAFTS), FakeChatModel(CRITIQUES)
out = build(writer, critic).invoke({})
print(*out["log"], sep="\\n")
print("exit:", out["exit"], "| final:", out["draft"])
''', "The critique feeds back into the next generation.")
p.code("Model calls", "Calls and tokens (executed)", '''
def tokens(model):                                            # 4 characters are roughly one token
    return [sum(len(str(m.content)) for m in seen) // 4 for seen in model.seen]
print("calls:", len(writer.seen), "+", len(critic.seen), "=", len(writer.seen) + len(critic.seen))
print("input tokens per generation:", tokens(writer), " per critique:", tokens(critic))
''', "A single call would have been **1**. And the later calls are the larger ones.")
p.code("The three drafts", "The three drafts (executed)", '''
for i, d in enumerate(DRAFTS, 1):
    print(i, len(d.split()), "words:", d)
''', "Written for this example. With a real model, measure on your own task how much each round adds.")
p.trace("Three rounds", "One loop, three exits", "Choose how the critic behaves. The key `exit` records why the loop ended.", '''
def play(critiques, label, notes):
    a = build(FakeChatModel(DRAFTS), FakeChatModel(critiques))
    return a, record(a, {}, label, notes, hide=("log",), width=110)
a, r1 = play(CRITIQUES, "ends well", {6: "The critic is satisfied: `exit = good`."})
_, r2 = play(["Cite the source."], "critic repeats itself", {4: "The same critique twice. The writer cannot fix this point, so another round would change nothing."})
_, r3 = play(["a", "b", "c"], "always something new", {6: "Three rounds are used up. The draft may be fine, but the caller should know that nobody approved it."})
dump(a, r1, r2, r3)
''')
p.sol("solution.py", '''
# a critic that can be checked: it must quote the source for every complaint and for its approval
SOURCE = "Refunds: within 30 days of purchase. Processing: 5 business days. Gift cards cannot be refunded."

class Review(BaseModel):
    ok: bool
    quote: str                                                # the sentence of the source that decides it

def grounded(review, source):
    return review.quote != "" and review.quote in source

def loop(drafts, reviews, budget=2):
    for n, (draft, review) in enumerate(zip(drafts, reviews), 1):
        if not grounded(review, SOURCE):
            return draft, n, "critic not grounded"            # it invents: stop listening to it
        if review.ok:
            return draft, n, "good"
        if n == budget:
            return draft, n, "budget"

A, B = "Refunds within 30 days.", "Refunds within 30 days, except gift cards."
print(loop([A, B], [Review(ok=False, quote="Gift cards cannot be refunded."), Review(ok=True, quote="within 30 days of purchase")]))
print(loop([A, B], [Review(ok=False, quote="Refunds take 14 days.")]))
print(loop([A, A], [Review(ok=False, quote="Gift cards cannot be refunded.")] * 2))

def model_calls(rounds): return 2 * rounds
print("calls for 1, 2, 3 rounds:", [model_calls(n) for n in (1, 2, 3)], "against 1 without reflection")
''', ["A critic without the source can only judge style, completeness and structure. It shares the beliefs of the writer.", "With a quote you can check the critic by code, at no cost.", "Every result says why the loop ended. Without it, *good* and *out of rounds* look the same."],
      body=["Give the critic the source document, and make its judgement **checkable**: every verdict must quote a sentence of the source, and your code verifies the quote. The loop ends with one of three named exits."],
      requirements=["The critic's answer is a schema", "Code checks that the quote is in the source", "At most two rounds", "The result names the exit", "Compare the number of model calls with a single call"], hint="`review.quote in source` is a check that needs no model.")
p.save()
