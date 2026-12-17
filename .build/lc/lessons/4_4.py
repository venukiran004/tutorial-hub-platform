from mk import *
p = Patch("4.4")
p.code("Local counting", "Local counting (executed)", '''
import json
import tiktoken
enc = tiktoken.get_encoding("cl100k_base")            # downloads the vocabulary once

def count(s): return len(enc.encode(s))
print(count("How do I reset my password?"), "tokens")
''', "The encoding matters — a different model family tokenises differently. Newer OpenAI models use `o200k_base`. For other providers use their counting endpoint, or an estimate with a margin.")
p.code("Tokens against characters", "Tokens against characters (executed)", '''
question = "How do I reset my password?"
system = "You are a helpful support assistant. Use only the context below. If you do not know, say so clearly."
chunk = "Password resets are handled by the account team. A reset link is emailed and expires after thirty minutes. " * 3
tool_result = json.dumps({"id": "A-1", "status": "shipped", "items": [{"sku": "X", "qty": 2}]})
for label, text in (("a short question", question), ("a system prompt", system), ("a retrieved chunk", chunk), ("a JSON tool result", tool_result)):
    print(f"{label:20} {count(text):4} tokens {len(text):5} chars  ({len(text) / count(text):.2f} chars/token)")
''', "Prose is around 4 to 5. JSON is 2.23.")
p.code("How many chunks fit", "How many chunks fit (executed)", '''
budget, fixed, per_chunk = 2000, count(system) + count(question), count(chunk)
print(f"fixed cost {fixed} tokens, per chunk {per_chunk}, chunks that fit: {(budget - fixed) // per_chunk}")

from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langchain_core.messages.utils import count_tokens_approximately
messages = [SystemMessage(system), HumanMessage(question), ToolMessage(tool_result, tool_call_id="1")]
print("tiktoken:", sum(count(m.content) for m in messages), "| count_tokens_approximately:", count_tokens_approximately(messages))
''', "Count, decide, drop the rest — before sending rather than after failing. The approximate counter needs no vocabulary and adds a little for each message.")
p.sol("solution.py", '''
# a budget that the code keeps: reserve the output, fill by relevance, say what was dropped, know the price
from dataclasses import dataclass
@dataclass
class Plan:
    chunks: list; dropped: int; tokens: int; dollars: float
PRICE = {"in": .25, "out": 2.0}                                     # example prices per million tokens: look up the current ones

def plan(system, question, chunks, window=1200, reserve=300, margin=1.1):
    room = window - reserve
    used = int((count(system) + count(question)) * margin)
    if used > room: raise ValueError(f"the question alone needs {used} tokens, {room} are available")
    kept = []
    for score, text in sorted(chunks, reverse=True):                # the best first, so the worst are dropped
        cost = int((count(text) + 4) * margin)                      # 4 for the separator and the source label
        if used + cost > room: continue                             # a shorter one may still fit
        used += cost; kept.append((score, text))
    return Plan(kept, len(chunks) - len(kept), used, used * PRICE["in"] / 1e6 + reserve * PRICE["out"] / 1e6)

chunks = [(round(1 - i / 20, 2), chunk if i % 3 else chunk * 4) for i in range(20)]
for window in (600, 1200, 4000):
    p = plan(system, question, chunks, window)
    print(f"window {window}: kept {len(p.chunks)}, dropped {p.dropped}, {p.tokens} tokens, at most ${p.dollars:.6f}")
try: plan(system, "why? " * 2000, chunks)
except ValueError as e: print("refused:", e)

by_rule = len(json.dumps([json.loads(tool_result)] * 50)) // 4; real = count(json.dumps([json.loads(tool_result)] * 50))
print(f"50 rows of JSON: the rule of four says {by_rule}, the truth is {real}, that is {real / by_rule:.0%}")
''', ["The output is reserved first. Input and output share one window.", "The best chunks are kept, and the caller learns how many were dropped. Log this number.", "The margin covers the difference between your counter and the provider's.", "A refusal with two numbers is better than an error from the provider."],
      body=["Write `plan(...)` that chooses which chunks to send: it reserves tokens for the answer, fills by relevance, reports what it dropped and gives the highest possible price. Compare the rule “four characters per token” with the truth for JSON."],
      requirements=["Output tokens are reserved", "Dropped chunks are reported", "A clear error if the question alone is too long", "The error of the rule of four for JSON, in percent"], hint="Sort by score, add while there is room, and leave a margin.")
p.save()
