from mk import *
p = Patch("3.5")
p.code("Twelve turns through an", "Twelve turns through an unchanged system (executed)", '''
from langchain_core.messages import AIMessage, HumanMessage
messages, total, first = [], 0, None
print("turn  messages  characters  cumulative")
for turn in range(1, 13):
    messages.append(HumanMessage(f"question number {turn:2}, please answer"))
    size = sum(len(m.content) for m in messages); total += size; first = first or size
    messages.append(AIMessage(f"the answer to question {turn:2}"))
    if turn in (1, 2, 3, 12): print(f"{turn:4}  {len(messages):8}  {size:10}  {total:10}")
print(f"the last turn costs {size / first:.0f}x the first")
''', "Each turn adds a fixed amount; each turn pays for everything before it. The text counts the answer as well, so its numbers are a little larger.")
p.sol("solution.py", '''
# price a conversation before it happens, and compare three strategies
IN, OUT = .25, 2.0                                           # example prices in dollars per million tokens: look up the current ones
def price(turns, question=50, answer=150, system=500, strategy="buffer"):
    sent = 0
    for t in range(1, turns + 1):
        old = (t - 1) * (question + answer)
        history = {"buffer": old, "window of 5": min(old, 5 * (question + answer)), "summary + 3": min(old, 3 * (question + answer) + 200)}[strategy]
        sent += system + history + question
    return sent * IN / 1e6 + turns * answer * OUT / 1e6, sent
print("strategy      10 turns   100 turns   factor")
for s in ("buffer", "window of 5", "summary + 3"):
    a, b = price(10, strategy=s)[0], price(100, strategy=s)[0]
    print(f"{s:12} ${a:.4f}    ${b:.4f}     {b / a:.0f}x")
limit = next(t for t in range(1, 10_000) if 500 + t * 200 > 128_000)
print("a window of 128,000 tokens is full after", limit, "turns; with a tool result of 4,000 tokens per turn after", next(t for t in range(1, 999) if 500 + t * 4200 > 128_000))
''', ["With the buffer, ten times the turns cost far more than ten times the money.", "With a limited history the price grows in step with the number of turns.", "The summary needs extra calls of its own. Add them when you compare for real.", "Tool results fill the window much faster than words do."],
      body=["Write a function that prices a conversation before it happens. Compare a full buffer, a window and a summary for 10 and 100 turns, and calculate when the context window is full, with and without tool results."],
      requirements=["Input and output have different prices", "The sum over all turns, not only the last one", "Three strategies in one table", "The turn at which the window is full"], hint="Only the history term differs between the strategies.")
p.save()
