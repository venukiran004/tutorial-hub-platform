from mk import *
p = Patch("13.3")
p.code("19 messages, 489 tokens", "19 messages, and the facts in them (executed)", '''
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, trim_messages
from langchain_core.messages.utils import count_tokens_approximately as count

msgs = [SystemMessage("You are a support agent."),
        HumanMessage("I was charged twice for order ORD-4471: 148.50 on 11 March, card ending 9921. Please reverse the duplicate charge."),
        AIMessage("I am sorry about that. I am checking it with the payments team.")]
for i in range(8):
    msgs += [HumanMessage(f"Any news? This is question {i + 1}, I am waiting."), AIMessage("The team is still working on it. I will tell you as soon as the reversal is booked.")]

FACTS = {"the order id": "ORD-4471", "the amount": "148.50", "the card": "9921", "the date": "11 March", "the reason": "duplicate charge"}
def kept(messages):
    text = " ".join(m.content for m in messages)
    return [name for name, value in FACTS.items() if value in text]

print(len(msgs), "messages,", count(msgs), "tokens, facts:", kept(msgs))
print("facts in the first human turn:", len(kept(msgs[1:2])))
''', "All five are in the **first** human turn — which is where real conversations put them.")
p.code("Three window sizes", "Three window sizes, with trim_messages (executed)", '''
for n in (4, 6, 10):
    window = trim_messages(msgs, max_tokens=n + 1, token_counter=len, strategy="last", include_system=True, start_on="human")
    print(f"system message + last {len(window) - 1:2}: {count(window):3} tokens, facts kept: {kept(window) or 'NONE'}")

by_tokens = trim_messages(msgs, max_tokens=200, token_counter=count, strategy="last", include_system=True, start_on="human")
print("at most 200 tokens      :", count(by_tokens), "tokens, facts kept:", kept(by_tokens) or "NONE")
''', "`start_on=\"human\"` matters: a history that begins with an answer or with a tool result is refused by several providers. At every size, **every fact is gone**.")
p.code("Two summaries of the same", "Two summaries of the same conversation (executed)", '''
vague = "The customer reported a billing problem with a duplicate charge. The team is investigating."
detailed = "Customer reports a duplicate charge: order ORD-4471, 148.50, 11 March, card ending 9921. Reversal requested, payments team informed."
for name, text in (("vague", vague), ("detailed", detailed)):
    context = [msgs[0], SystemMessage("Summary so far: " + text), *msgs[-2:]]
    print(f"{name:8} {count(context):3} tokens, facts kept: {kept(context)}")
''', "Both texts are written by hand here, as two prompts would produce them. A few tokens are the difference between one fact and five. The 80 and 106 tokens in the table come from another tokenizer.")
p.prog("Two summaries of the same", "Trim in the agent: pin the first message (executed)", '''
from langchain.agents import create_agent
from langchain.agents.middleware import wrap_model_call
from fake import FakeChatModel

@wrap_model_call
def pin_and_window(request, handler):
    """The model sees the first human message and the last six. The stored history stays complete."""
    m = request.messages
    return handler(request.override(messages=m if len(m) <= 7 else [m[0], *m[-6:]]))

model = FakeChatModel(["It is order ORD-4471."])
agent = create_agent(model, [], system_prompt=msgs[0].content, middleware=[pin_and_window])
out = agent.invoke({"messages": [*msgs[1:], HumanMessage("Which order are we talking about?")]})
print("the model saw", len(model.seen[0]), "messages with", kept(model.seen[0]))
print("the state still has", len(out["messages"]))
''', "Change what the model **sees**, not what is stored. Then a better strategy can be used later on the same history.")
p.sol("solution.py", '''
# every strategy in one table: tokens, facts, and whether the question can still be answered
system, first, recent = msgs[0], msgs[1], msgs[-4:]
strategies = {"everything": msgs,
              "window of 6": [system, *msgs[-6:]],
              "first message + window": [system, first, *recent],
              "vague summary": [system, SystemMessage(vague), *recent],
              "detailed summary + window": [system, SystemMessage(detailed), *recent]}
print(f"{'strategy':26} tokens  facts  which order?")
for name, context in strategies.items():
    print(f"{name:26} {count(context):6}  {len(kept(context))}/5    {'yes' if 'the order id' in kept(context) else 'NO'}")

def check(context, must=("the order id", "the amount")):
    missing = [m for m in must if m not in kept(context)]
    if missing: raise AssertionError(f"context strategy lost {missing}")
check(strategies["detailed summary + window"])
try: check(strategies["window of 6"])
except AssertionError as e: print("test:", e)
''', ["The window has a good token count and no facts. The token count cannot show the difference.", "The pinned first message costs one message and keeps what the user said once.", "A detailed summary also keeps facts from the middle of the conversation. The pinned message does not.", "`check` belongs in the test suite, so a change of the summary prompt that loses the order id fails there."],
      body=["Compare five strategies on the same conversation: everything, a window, the first message plus a window, a vague and a detailed summary. Report tokens and surviving facts, and write a test that fails if a strategy loses the order number."],
      requirements=["A list of facts that must survive", "Tokens **and** facts for every strategy", "The recent turns stay word for word", "A test that fails for the sliding window"], hint="`[name for name, value in FACTS.items() if value in text]` is the whole measurement.")
p.save()
