from mk import *
p = Patch("13.4")
p.code("Two levels", "Two levels (executed)", '''
from langchain_core.messages import HumanMessage
from langchain_core.messages.utils import count_tokens_approximately
def count(text): return count_tokens_approximately([HumanMessage(text)], extra_tokens_per_message=0, count_name=False)

FACTS = {"the order id": "ORD-4471", "the amount": "148.50", "the card": "9921", "the date": "11 March", "the reason": "duplicate charge"}
def kept(text): return [name for name, value in FACTS.items() if value in text]

level1 = ["Turns 1-4: customer reported a duplicate charge on order ORD-4471 for 148.50 on 11 March, card ending 9921.",
          "Turns 5-8: payments team investigating; customer confirmed the card is theirs.",
          "Turns 9-12: reversal scheduled; customer asked about the timeline.",
          "Turns 13-16: customer asked whether the card would be charged again."]
level2 = "Customer disputes a charge of 148.50 on order ORD-4471 dated 11 March, card ending 9921; reversal scheduled, timeline given."
print("level 1:", sum(map(count, level1)), "tokens, facts:", len(kept(" ".join(level1))))
print("level 2:", count(level2), "tokens, facts:", kept(level2))
''', "The summaries are written by hand, as a model would return them. Level 2 is much shorter, and the cost stops growing. Other tokenizers give other numbers; with the one used in the text it was 85 and 46.")
p.code("A vague level 1", "A vague level 1 (executed)", '''
vague1 = ["Turns 1-4: customer reported a billing problem.", "Turns 5-8: investigation ongoing."]
vague2 = "The customer has a billing problem under investigation."
print("level 1 kept:", kept(" ".join(vague1)), "-> level 2 can keep at most:", kept(vague2))
''', "Level 2 can only keep what level 1 kept.")
p.prog("One per segment", "The size of each strategy over time (executed)", '''
per_turn, flat_summary, top_summary, window = 49, 40, 60, 6
print("turns  everything  flat summaries  two levels")
for turns in (20, 50, 200, 1000):
    segments = turns // 8
    recent = per_turn * window
    open_segments = min(segments, 4) * flat_summary               # at most four summaries wait before level 2 absorbs them
    print(f"{turns:5} {turns * per_turn:11} {segments * flat_summary + recent:15} {top_summary + open_segments + recent:11}")
''', "Arithmetic with the sizes of this conversation. The second column still grows, only more slowly. The third does not.")
p.prog("So replacing a window with retrieval", "Retrieval always returns k turns (executed)", '''
from rank_bm25 import BM25Okapi
history = ["My order ORD-4471 was charged twice", "I paid with the card ending 9921", "I live in Leeds", "The parcel arrived with a broken lid", "Please write to me and do not call", "I had the same problem with the order last year"]
def words(t): return t.lower().replace("?", "").split()
bm25 = BM25Okapi([words(h) for h in history])

def search(q, k=2):
    scores = bm25.get_scores(words(q))
    return [(round(float(scores[i]), 2), history[i]) for i in sorted(range(len(history)), key=lambda i: -scores[i])[:k]]
for q in ("Which card did I use?", "What is the status of the thing I bought?", "How do I reset my password?"):
    print(q, *search(q), sep="\\n   ")
''', "Every question gets two turns back, also the last one, for which the history contains nothing. And the score is no warning: the question without any answer has the **highest** one, because `my` and `do` are rare in this small history. A minimum score has to be measured on your own data.")
p.sol("solution.py", '''
# a context that stays the same size: summary of summaries, open segments, recent turns, and a store for the rest
from langgraph.store.memory import InMemoryStore

class Memory:
    def __init__(self, summarise, segment=4, fan=3):
        self.summarise, self.segment, self.fan = summarise, segment, fan
        self.top, self.open, self.recent, self.store, self.n = "", [], [], InMemoryStore(), 0
    def add(self, turn):
        self.store.put(("turns",), str(self.n), {"text": turn}); self.n += 1   # nothing is ever deleted
        self.recent.append(turn)
        if len(self.recent) > 2 * self.segment:
            old, self.recent = self.recent[:self.segment], self.recent[self.segment:]
            self.open.append(self.summarise(old))                               # level 1 reads the original text
        if len(self.open) == self.fan:
            self.top, self.open = self.summarise([self.top, *self.open]), []    # level 2 reads level 1
    def context(self): return " | ".join(x for x in [self.top, *self.open, *self.recent] if x)

def keep_facts(texts):  return "; ".join(dict.fromkeys(v for v in FACTS.values() for t in texts if v in t)) or "small talk"
def be_brief(texts):    return "the customer asked something"

for name, summarise in (("told to keep identifiers", keep_facts), ("told to be brief", be_brief)):
    m, sizes = Memory(summarise), []
    for i in range(200):
        m.add("order ORD-4471, 148.50 on 11 March, card 9921, duplicate charge" if i == 0 else f"turn {i}: is there any news")
        sizes.append(count(m.context()))
    print(f"{name:25} size after 50/100/200 turns: {sizes[49]}/{sizes[99]}/{sizes[199]}, facts: {len(kept(m.context()))}/5, stored turns: {m.n}")
print("from the store:", m.store.get(("turns",), "0").value["text"][:30], "...")
''', ["The size stays in the same range at 50, 100 and 200 turns.", "The instruction for level 1 decides what survives, because only level 1 reads the original text.", "The complete history is in the store. A fact that a summary lost can still be fetched, if somebody knows that it is missing.", "`keep_facts` stands in for a model with a precise prompt. Measure a real one with the same list of facts."],
      body=["Build a memory whose context stays about the same size, however long the conversation is: recent turns, summaries of segments, and one summary of those summaries. Store every original turn. Compare a summariser that keeps identifiers with one that is only brief."],
      requirements=["The size at 50, 100 and 200 turns is about the same", "Level 1 reads original turns, level 2 only summaries", "Every turn is kept in a store", "The facts are counted for both summarisers"], hint="When the list of recent turns is twice a segment long, summarise its older half.")
p.save()
