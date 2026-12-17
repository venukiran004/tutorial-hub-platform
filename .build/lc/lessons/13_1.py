from mk import *
p = Patch("13.1")
p.put("blocks/7/body/1/text", "9.5 found the same shape in storage: the message list grows with every turn, and each turn writes it again. So storage is quadratic too. The two costs have **one cause**, which means one fix addresses both.")
p.put("interview/questions/0/answer/3/text", "And the same mechanism produces a storage cost: a checkpointer writes the growing message list again on every turn, so persistence is quadratic for the same reason. Which means that trimming or summarising the list addresses both.")
p.rec("Four components", "The tokens were counted with one provider's tokenizer. Another one gives other numbers, and the same picture.")
p.code("Measured", "The sum of the prefixes (executed)", '''
fixed, per_turn = 122, 49                                   # measured for this agent: system prompt, tools and question; one turn

def prompt(turn): return fixed + per_turn * turn
def sent(turns):  return sum(prompt(t) for t in range(1, turns + 1))

print("turns  final prompt  sent in total  ratio")
for n in (1, 2, 5, 10, 20, 40):
    print(f"{n:5} {prompt(n):13} {sent(n):14} {sent(n) / prompt(n):5.1f}x")
''', "At 40 turns the conversation has sent **21.6×** its own final length.")
p.prog("The sum of the prefixes", "Measure your own agent, from the messages (executed)", '''
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_core.messages.utils import count_tokens_approximately as count
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langchain.agents import create_agent
from fake import FakeChatModel

@tool
def get_order(order_id: str) -> str:
    """Look up one order by its id."""
    return "shipped"

model = FakeChatModel(["I have noted that. A colleague from the payments team looks at it today."])
agent = create_agent(model, [get_order], system_prompt="You are a support agent.", checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "1"}}
for turn in range(1, 21):
    agent.invoke({"messages": [HumanMessage(f"Message {turn}: the charge on my card is still there, please check.")]}, cfg)

sizes = [count(m) for m in model.seen]                      # every prompt that was sent
print("first prompt", sizes[0], "| last prompt", sizes[-1], "| all prompts", sum(sizes), f"| ratio {sum(sizes) / sizes[-1]:.1f}x")
last = model.seen[-1]
print("share of the history:", f"{count(last[1:-1]) / (count(last) + count([], tools=[get_order])):.0%}")
''', "`count_tokens_approximately` divides characters by four. That is good enough to see the shape. For the bill use `usage_metadata` of the answers, which comes from the provider.")
p.code("An 8,192 window", "An 8,192 window with 1,000 reserved (executed)", '''
window, reserve, system_and_tools, question = 8192, 1000, 66, 13
available = window - reserve - system_and_tools - question
print("available for history:", available)
for turns in (5, 10, 20, 40, 150):
    print(f"{turns:3} turns = {prompt(turns):5} tokens  {'fits' if prompt(turns) <= available else 'DOES NOT FIT'}")
''', "The reserve is 7.3's point: a budget without it fails at generation time.")
p.sol("solution.py", '''
# a budget report for one request, and the effect of a constant history on the bill
def report(messages, tools, window=8192, reserve=1000):
    parts = {"system": count([m for m in messages if m.type == "system"]),
             "tools": count([], tools=tools),
             "question": count(messages[-1:]),
             "history": count([m for m in messages[:-1] if m.type != "system"])}
    used = sum(parts.values())
    return parts, window - reserve - used

parts, left = report(model.seen[-1], [get_order])
print(parts, "| still free:", left)

def total(turns, cap=None):                                  # cap: the history never gets longer than this
    return sum(fixed + min(per_turn * t, cap or 10**9) for t in range(1, turns + 1))
for turns in (10, 40, 100):
    print(f"{turns:3} turns: everything {total(turns):7}, history capped at 500 tokens {total(turns, 500):6}, saved {1 - total(turns, 500) / total(turns):.0%}")
''', ["Only the history grows. The other three parts are the same on every turn.", "With a cap the total grows in a straight line, and the saving gets larger with every turn.", "A cached prompt prefix lowers the price of a repeated token, but the number of tokens stays the same.", "Cost rises from the first turn and says nothing. The window says something, but at the worst moment."],
      body=["Write a budget report for one request: tokens per component and what is still free. Then calculate how much a conversation sends in total, with the full history and with a history that is capped."],
      requirements=["Four components: system, tools, question, history", "A reserve for the answer", "The total over all turns and not only the last prompt", "The saving of a cap at 10, 40 and 100 turns"], hint="Each request carries everything before it. So the total is a sum over all turns.")
p.save()
