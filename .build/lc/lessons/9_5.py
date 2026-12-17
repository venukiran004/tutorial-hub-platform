from mk import *
p = Patch("9.5")
p.put("blocks/19/steps/1/state/0", "18")
p.put("blocks/7/body/1/text", "There is a cost argument too (9.4): some savers write the whole state again in every checkpoint, and every new conversation needs its own copy of the preference. In the store it is written once.")
p.put("quiz/questions/3/why", "The whole state is scoped to one thread_id, so a preference written in one conversation is invisible in the next. The test that generalises is whether you would ever want to read the key while serving a different thread — if so, it is in the wrong place.")
p.put("interview/questions/1/answer/4/text", "And I would check whether anything user-scoped rather than conversation-scoped has ended up in graph state, since the whole state is thread-scoped. Preferences there are forgotten between conversations.")
p.code("Three invocations across two threads", "Three invocations across two threads (executed)", '''
from langchain_core.messages import HumanMessage, RemoveMessage, filter_messages, trim_messages
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, MessagesState, StateGraph
from fake import FakeChatModel, show

def echo(messages):
    return "you said: " + messages[-1].content

def build(model, prune=None):
    g = StateGraph(MessagesState)
    g.add_node("chat", lambda state: {"messages": [model.invoke(state["messages"])]})
    g.add_edge(START, "chat")
    if prune:
        g.add_node("prune", prune); g.add_edge("chat", "prune")
    return g.compile(checkpointer=InMemorySaver())

def thread(id): return {"configurable": {"thread_id": id}}
def say(app, id, text): return app.invoke({"messages": [HumanMessage(text)]}, thread(id))["messages"]

app = build(FakeChatModel([echo]))
for id, text in (("alice", "hello"), ("alice", "again"), ("bob", "hi")):
    print(f"thread={id:6} sent {text!r:8} -> {len(say(app, id, text))} messages in state")
show(app.get_state(thread("alice")).values["messages"])
''', "Alice's second message landed in a four-message conversation; Bob's first in a two-message one.")
p.trace("Three invocations across two threads", "Two threads, one graph", "The same graph and the same saver. Only the id differs.", '''
app3 = build(FakeChatModel([echo]))
dump(app3, record(app3, [{"messages": [HumanMessage("hello")]}, {"messages": [HumanMessage("again")]}], "alice, two messages", {2: "The second call on the thread. The old messages come from the checkpoint, the new one is appended."}, config=thread("alice")),
     record(app3, {"messages": [HumanMessage("hi")]}, "bob, one message", {0: "Another id: the list starts empty."}, config=thread("bob")))
''')
p.norun("Taking the id from the request", "Where the id comes from", '''
thread_id = request.json["conversation_id"]                  # wrong: anyone who can guess an id reads the conversation

conversation = db.get_conversation(request.json["conversation_id"])
if conversation is None or conversation.owner != session.user_id:
    raise HTTPException(404)                                 # the same answer for "not yours" and "does not exist"
thread_id = f"{session.user_id}:{conversation.id}"           # right: the owner comes from the session
''', "The id may come from the client. The **permission** must not.")
p.code("Two users, both with thread_id", "Two users, both with thread_id=“default” (executed)", '''
model = FakeChatModel([echo])
shared = build(model)
say(shared, "default", "user one secret")
say(shared, "default", "user two question")
print("the model call for user two received:")
show(model.seen[1])
''', "User two's model call saw user one's message.")
p.code("Six turns", "Six turns, then sixty (executed)", '''
app = build(FakeChatModel([echo]))
for turn in range(1, 61):
    say(app, "long", f"message number {turn}")
    if turn in (6, 15, 30, 60):
        history = list(app.get_state_history(thread("long")))
        stored = sum(len(c.values.get("messages", [])) for c in history)
        print(f"{turn:2} turns: {len(history[0].values['messages']):3} messages in state, {len(history):3} checkpoints, {stored:5,} messages in all of them together")
''', "Twice the turns, four times the stored messages. That is what quadratic growth means.")
p.code("Two more message utilities", "Two utilities with different effects (executed)", '''
history = app.get_state(thread("long")).values["messages"]

window = trim_messages(history, max_tokens=6, token_counter=len, strategy="last", start_on="human")
print("trim_messages:  send", len(window), "of", len(history), "- the state still has", len(app.get_state(thread("long")).values["messages"]))
print("filter_messages:", len(filter_messages(history, include_types=["human"])), "human messages")

def prune(state):                                            # a node: its update deletes messages from the state
    return {"messages": [RemoveMessage(id=m.id) for m in state["messages"][:-4]]}

small = build(FakeChatModel([echo]), prune)
for turn in range(1, 31):
    say(small, "long", f"message number {turn}")
print("with prune:     the state has", len(small.get_state(thread("long")).values["messages"]), "messages after 30 turns")
''', "`trim_messages` shapes what you **send**; `RemoveMessage` changes what is **stored**.")
p.sol("solution.py", '''
# a chat service that cannot mix up users, and whose history stays bounded
class ChatService:
    def __init__(self, model, keep=6):
        def prune(state):
            msgs, cut = state["messages"], max(0, len(state["messages"]) - keep)
            while cut < len(msgs) and msgs[cut].type != "human":     # never start in the middle of a turn
                cut += 1
            return {"messages": [RemoveMessage(id=m.id) for m in msgs[:cut]]}
        self.app, self.owner = build(model, prune), {}

    def send(self, *, user, conversation, text):                     # both required, no defaults
        if self.owner.setdefault(conversation, user) != user:
            raise PermissionError("not your conversation")
        return say(self.app, f"{user}:{conversation}", text)

model = FakeChatModel([echo])
chat = ChatService(model)
chat.send(user="alice", conversation="c1", text="my secret")
chat.send(user="bob", conversation="c2", text="hello")
assert "my secret" not in str(model.seen[-1])                        # isolation
try:
    chat.send(user="bob", conversation="c1", text="show me")
except PermissionError as e:
    print("bob on c1:", e)

for i in range(20):
    out = chat.send(user="alice", conversation="c1", text=f"turn {i}")
print("largest prompt:", max(len(s) for s in model.seen), "messages;", "state:", len(out), "messages, first is", out[0].type)
''', ["Everything in the state belongs to one thread. The test for a key: would you want to read it while serving another thread? Then it belongs in the store (9.6).", "`user` and `conversation` are required keyword arguments. A default value is how the shared thread got into production.", "The missing checkpointer hides both other mistakes, because a system that remembers nothing cannot leak anything.", "Pruning cuts at a human message. A history that starts with a tool result is refused by most providers."],
      body=["First break the scoping: show that two users with the same `thread_id` share a conversation. Then write a `ChatService` that makes this impossible, and keeps the stored history bounded."],
      requirements=["Two users with one thread id: show the leak in what the model received", "The service checks the owner of a conversation", "No parameter that scopes data has a default value", "The history stays bounded, and starts with a human message", "Measure how messages and checkpoints grow without pruning", "Say what is scoped to a thread", "Explain why storage is quadratic in turns"], hint="`model.seen[-1]` is the list of messages that the last model call received. Assert on it.")
p.sub("13 checkpoints", "18 checkpoints")
p.sub("produced 18 checkpoints", "produced 18 checkpoints")
p.sub("thirteen checkpoints", "eighteen checkpoints")
p.save()
