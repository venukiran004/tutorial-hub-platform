from mk import *
p = Patch("9.6")
p.put("blocks/4/cells/4/0/text", "written again on change; SQLite: always")
p.put("blocks/5/rows/4/1", "a copy per thread, or more (9.4)")
p.put("blocks/6/body/0/text", "State belongs to one thread. So a user's preferences in graph state exist once per conversation, and the next conversation starts without them. In the store they are written once and read when needed.")
p.put("quiz/questions/1/options/3", "It is faster to read than the state")
p.put("interview/questions/0/answer/2/text", "There is a cost argument too. State is copied into every thread, and some savers copy it into every checkpoint. In the store a preference is written once, by an explicit put.")
p.code("put, get, search", "put, get, search (executed)", '''
from langgraph.store.memory import InMemoryStore

store = InMemoryStore()
store.put(("users", "alice"), "prefs", {"tone": "brief", "lang": "en"})
store.put(("users", "alice"), "facts", {"team": "platform"})
store.put(("users", "bob"), "prefs", {"tone": "detailed"})

print(store.get(("users", "alice"), "prefs").value)
for item in store.search(("users", "alice")):
    print(item.namespace, item.key, item.value)
print("filtered:", [i.key for i in store.search(("users",), filter={"tone": "detailed"})])
print("missing: ", store.get(("users", "cleo"), "prefs"))
''', "The namespace is a **tuple**, which is the decision that matters.")
p.prog("put, get, search", "Inside a graph: two conversations, one memory (executed)", '''
from dataclasses import dataclass
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.runtime import Runtime
from fake import FakeChatModel

@dataclass
class Context:
    user_id: str

model = FakeChatModel(["Noted.", "Short answer."])

def chat(state: MessagesState, runtime: Runtime[Context]):
    ns = ("users", runtime.context.user_id)
    text = state["messages"][-1].content
    if text.startswith("remember: "):                         # an explicit request, not a guess
        runtime.store.put(ns, "style", {"text": text.removeprefix("remember: "), "source": "user request"})
    known = [i.value["text"] for i in runtime.store.search(ns) if "text" in i.value]
    return {"messages": [model.invoke([("system", f"Known about the user: {known}"), *state["messages"]])]}

g = StateGraph(MessagesState, context_schema=Context)
g.add_node("chat", chat); g.add_edge(START, "chat")
app = g.compile(checkpointer=InMemorySaver(), store=InMemoryStore())

for thread, user, text in (("monday", "alice", "remember: answer in one sentence"), ("tuesday", "alice", "What is RAG?"), ("wednesday", "bob", "What is RAG?")):
    app.invoke({"messages": [text]}, {"configurable": {"thread_id": thread}}, context=Context(user_id=user))
    print(f"{thread:10} {user:6} messages sent: {len(model.seen[-1])}  system: {model.seen[-1][0].content}")
''', "A new thread has no history, and Alice's preference is there all the same. Bob does not get it. The node receives the store through `runtime`.")
p.code("The same data, two layouts", "The same data, two layouts (executed)", '''
flat, nested = InMemoryStore(), InMemoryStore()
for user, key, v in (("alice", "tone", "brief"), ("alice", "lang", "en"), ("bob", "tone", "detailed")):
    flat.put(("memories",), f"{user}:pref:{key}", {"v": v})
    nested.put(("users", user, "prefs"), key, {"v": v})

print("flat:  ", [i.key for i in flat.search(("memories",))])
print("nested:", [i.key for i in nested.search(("users", "alice"))])
for i in range(20):
    nested.put(("users", "alice", "facts"), f"f{i}", {"v": i})
print("search returns", len(nested.search(("users", "alice"))), "items unless you pass a larger limit")
''', "A tuple namespace is a path, so the second layout gets prefix search for free. Note the default `limit` of 10.")
p.prog("And B is the one you can delete per user", "Delete everything about one user (executed)", '''
def forget(store, user):
    n = 0
    while items := store.search(("users", user), limit=100):     # in pages: search has a limit
        for i in items:
            store.delete(i.namespace, i.key); n += 1
    return n

print("deleted:", forget(nested, "alice"), " left:", [i.namespace for i in nested.search(())])
''', "There is no call that deletes a whole namespace. A loop over the prefix does it, and the loop must not stop at the first ten.")
p.code("The store interface, and the one", "Search by meaning: the index argument (executed)", '''
import math

def embed(texts):                                            # stands for an embedding model: it counts topic words
    topics = [("email", "contact", "phone", "reach"), ("vegan", "food", "eat"), ("python", "code", "program")]
    out = []
    for t in texts:
        v = [sum(w in t.lower() for w in words) + .01 for words in topics]
        n = math.sqrt(sum(x * x for x in v)); out.append([x / n for x in v])
    return out

store = InMemoryStore(index={"embed": embed, "dims": 3, "fields": ["text"]})
for k, t in {"m1": "prefers email over phone", "m2": "eats vegan food", "m3": "writes python code"}.items():
    store.put(("memories", "u1"), k, {"text": t})
for query in ("how can I reach them", "what is their shoe size"):
    print(query, "->", [(i.key, round(i.score, 2)) for i in store.search(("memories", "u1"), query=query, limit=3)])
''', "Without `index=`, `search` filters; with it, `search` is a vector search. The second question has no answer in the memory, and three results come back anyway. Check the score.")
p.sol("solution.py", '''
# a memory with rules: explicit, attributed, corrected instead of duplicated, deletable
from datetime import UTC, datetime

class Memory:
    KINDS = {"prefs", "facts", "events"}
    def __init__(self, store): self.store = store
    def write(self, user, kind, key, text, source):
        if kind not in self.KINDS or not source:
            raise ValueError("a memory needs a known kind and a source")
        self.store.put(("users", user, kind), key, {"text": text, "source": source, "at": datetime.now(UTC).isoformat()})
    def read(self, user, kind, limit=20):
        return {i.key: i.value["text"] for i in self.store.search(("users", user, kind), limit=limit)}
    def forget(self, user):
        return forget(self.store, user)

mem = Memory(InMemoryStore())
mem.write("alice", "facts", "city", "lives in Graz", "conversation 12")
mem.write("alice", "facts", "city", "lives in Linz", "conversation 31")      # same key: corrected, not added
mem.write("alice", "prefs", "tone", "short answers", "settings page")
mem.write("bob", "facts", "city", "lives in Wien", "conversation 7")
print(mem.read("alice", "facts"), mem.read("bob", "facts"))
try:
    mem.write("alice", "facts", "mood", "seems annoyed", "")
except ValueError as e:
    print("refused:", e)
print("deleted", mem.forget("alice"), "- alice:", mem.read("alice", "facts"), "- bob:", mem.read("bob", "facts"))
''', ["The store is needed, and not only cheaper, because of its scope: no thread can see the state of another one.", "One key per fact (`city`) makes a correction replace the old value. With a random key both would stay, and the model would read both.", "*Remember wrong* is the failure that argues for conservative writing. A wrong memory affects every later answer, so each one records where it came from."],
      body=["Design a memory for a support assistant on top of the store. It separates preferences, facts and events, records the source of each entry, **replaces** a corrected fact, and can delete everything about one user."],
      requirements=["User and kind are in the namespace, not in the key", "A corrected fact replaces the old one", "A write without a source is refused", "Deleting one user leaves the others untouched"], hint="Choose the key by what the fact is about, for example `city`. A second `put` with the same key replaces the value.")
p.save()
