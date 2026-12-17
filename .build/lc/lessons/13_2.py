from mk import *
p = Patch("13.2")
p.code("Two turns from the same", "Two turns from the same conversation (executed)", '''
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.messages.utils import count_tokens_approximately
def count(messages): return count_tokens_approximately(messages, extra_tokens_per_message=0)

short = [HumanMessage("ok"), AIMessage("Noted.")]
long = [HumanMessage("Here is the log: " + "ERROR payment gateway timeout after 30000 ms, retrying; " * 3), AIMessage("Thank you, that helps. I pass it on.")]
print("a short turn:", count(short), "tokens | a long turn:", count(long), "tokens")
print("ten turns are between", count(short * 10), "and", count(long * 10), "tokens")
''', "A turn is not a unit of anything. With the tokenizer used for this lesson's other numbers the two turns had 2 and 51 tokens.")
p.code("Thresholds as a fraction", "Thresholds as a fraction of available history (executed)", '''
available, one_turn, prompt_of_the_summary, summary = 7042, 49, 150, 400
for share in (.5, .7, .9, 1.0):
    at = int(available * share)
    room = available - at - prompt_of_the_summary - summary - one_turn
    print(f"trigger at {share:4.0%} = {at} tokens, room left while summarising: {room:5}  {'ok' if room > 0 else 'TOO LATE'}")
''', "The summary call needs the history, its own instruction, and room for the summary.")
p.prog("A **token** trigger at 60", "The trigger as middleware (executed)", '''
from langchain.agents import create_agent
from langchain.agents.middleware import SummarizationMiddleware
from langgraph.checkpoint.memory import InMemorySaver
from fake import FakeChatModel

chat = FakeChatModel(["Understood, I am looking into it and will report back here shortly."])
summariser = FakeChatModel(["Order ORD-4471, 148.50 charged twice on 11 March, card ending 9921. Reversal requested."])
agent = create_agent(chat, [], checkpointer=InMemorySaver(), middleware=[
    SummarizationMiddleware(model=summariser, trigger=[("tokens", 300), ("messages", 40)],     # either one is enough
                            keep=("messages", 4))])
cfg = {"configurable": {"thread_id": "1"}}
for turn in range(1, 13):
    before = len(summariser.seen)
    agent.invoke({"messages": [HumanMessage(f"Update {turn}: I still see the second charge on my statement, what happens now?")]}, cfg)
    print(f"turn {turn:2}: prompt of {count_tokens_approximately(chat.seen[-1]):3} tokens", "<- summarised first" if len(summariser.seen) > before else "")
print(chat.seen[-1][0].content)
''', "`trigger` takes one condition or a list, and `keep` says what stays word for word. `(\"fraction\", 0.7)` works as well, but only for a model whose profile contains its window size.")
p.sol("solution.py", '''
# a trigger that explains itself, and the check that matters afterwards
def should_summarise(messages, available, share=.7, max_messages=60):
    tokens = count_tokens_approximately(messages)
    if tokens > available * share: return f"{tokens} tokens, limit {int(available * share)}"
    if len(messages) > max_messages: return f"{len(messages)} messages, limit {max_messages}"
    return None

cases = {"chatty": short * 25, "pasted logs": long * 12, "very chatty": short * 40, "normal": long * 2}
for name, messages in cases.items():
    print(f"{name:12} {len(messages):3} messages -> {should_summarise(messages, available=900) or 'wait'}")

must_survive = {"order": "ORD-4471", "amount": "148.50", "card": "9921", "reason": "charged twice"}
text = chat.seen[-1][0].content
print("lost facts:", [k for k, v in must_survive.items() if v not in text])
''', ["The token limit finds the conversation with pasted logs after 24 messages.", "The message limit is a backstop. It keeps very long chatty threads from growing without end.", "The trigger returns its reason. That makes a log line useful.", "Neither trigger says whether the summary is good. The list of facts does (13.3)."],
      body=["Write a trigger with a token limit and a message limit that returns the **reason** why it fired. Try it on a chatty conversation and on one with pasted logs. Then check that the summary still contains the facts."],
      requirements=["A token limit as a share of the **available** history", "A message limit as a backstop", "The reason is returned", "A check which facts the summary lost"], hint="Return a string or `None`. The caller can use it as a condition and write it into the log.")
p.save()
