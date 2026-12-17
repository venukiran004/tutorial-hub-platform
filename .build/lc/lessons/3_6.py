from mk import *
p = Patch("3.6")
p.code("Three turns against one session", "Three turns against one session (executed)", '''
import warnings
from langchain_core.chat_history import InMemoryChatMessageHistory
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, trim_messages
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.runnables.history import RunnableWithMessageHistory
from fake import FakeChatModel, show

store = {}
def get_history(session_id): return store.setdefault(session_id, InMemoryChatMessageHistory())
prompt = ChatPromptTemplate.from_messages([("system", "You are terse."), MessagesPlaceholder("history"), ("human", "{input}")])
model = FakeChatModel(["ok 1", "ok 2", "ok 3"])
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    chat = RunnableWithMessageHistory(prompt | model | StrOutputParser(), get_history, input_messages_key="input", history_messages_key="history")
for i in (1, 2, 3): chat.invoke({"input": f"question {i}"}, config={"configurable": {"session_id": "s1"}})
show(store["s1"].messages)
print("warning:", str(w[0].message)[:95] if w else "none")
''', "Two messages stored per turn. The placeholder from 1.3 is where they go back in.")
p.code("Trimming a 17-message history", "Trimming a 17-message history (executed)", '''
history = [SystemMessage("You are terse.")]
for i in range(1, 9): history += [HumanMessage(f"q{i}"), AIMessage(f"a{i}")]
def letters(ms): return " ".join({"system": "S", "human": "H", "ai": "A"}[m.type] for m in ms)
print("original:", len(history), "messages")
for title, kw in (("last 6, system kept", dict(max_tokens=6, strategy="last", include_system=True)), ("last 6, without include_system", dict(max_tokens=6, strategy="last")),
                  ("first 5", dict(max_tokens=5, strategy="first")), ("last 6, start on human", dict(max_tokens=6, strategy="last", include_system=True, start_on="human"))):
    kept = trim_messages(history, token_counter=len, **kw); print(f"{title:31} -> {len(kept)}: {letters(kept)}")
''', "S = system, H = human, A = ai. The second line loses the system message. `token_counter=len` counts messages; pass a model or `count_tokens_approximately` to count tokens.")
p.norun("The history backends, and the one", "The history backends, and the one function they all fit behind", '''
# pip install langchain-redis langchain-postgres langchain-mongodb
from langchain_redis import RedisChatMessageHistory

def get_session_history(session_id: str):
    return RedisChatMessageHistory(session_id=session_id, redis_url=REDIS_URL, ttl=86_400)

# PostgresChatMessageHistory (langchain_postgres) and MongoDBChatMessageHistory (langchain_mongodb) have the same interface
''', "One factory function, and the storage is the only line that changes. Not executed here, because it needs a server. The versions in `langchain_community` are older.")
p.code("The history class and its older", "The same job with LangGraph persistence (executed)", '''
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, MessagesState, StateGraph
model = FakeChatModel(["ok 1", "ok 2", "ok 3"])
def chatbot(state): return {"messages": [model.invoke([SystemMessage("You are terse."), *state["messages"]])]}
app = StateGraph(MessagesState).add_node("chatbot", chatbot).add_edge(START, "chatbot").compile(checkpointer=InMemorySaver())
for i in (1, 2, 3): app.invoke({"messages": [("human", f"question {i}")]}, {"configurable": {"thread_id": "s1"}})
print(letters(app.get_state({"configurable": {"thread_id": "s1"}}).values["messages"]), "| other thread:", app.get_state({"configurable": {"thread_id": "s2"}}).values)
''', "`thread_id` takes the place of `session_id`. This is the form for new code. Older tutorials use `ChatMessageHistory`, which is the former name of `InMemoryChatMessageHistory`.")
p.sol("solution.py", '''
# trim what the model sees, keep everything that was said, and test the properties for every length
from langchain_core.messages import ToolMessage
def view(messages, n=6):
    return trim_messages(messages, max_tokens=n, token_counter=len, strategy="last", include_system=True, start_on="human", end_on=("human", "tool"))

def ok(v, full):
    asked = {c["id"] for m in v if m.type == "ai" for c in m.tool_calls}
    return (v[0].type == "system" and v[1].type == "human" and v[-1] is full[-1]
            and all(m.tool_call_id in asked for m in v if m.type == "tool"))

def conversation(turns):
    ms = [SystemMessage("You are terse.")]
    for i in range(turns):
        ms.append(HumanMessage(f"q{i}"))
        if i % 2: ms += [AIMessage("", tool_calls=[{"name": "t", "args": {}, "id": f"c{i}", "type": "tool_call"}]), ToolMessage("r", tool_call_id=f"c{i}")]
        ms.append(AIMessage(f"a{i}"))
    return [*ms, HumanMessage("now")]

print("all lengths fine:", all(ok(view(c), c) for c in map(conversation, range(60))))
bad = [n for n, c in enumerate(map(conversation, range(60))) if not ok([c[0], *c[-5:]], c)]
print("a plain slice breaks", len(bad), "of 60 conversations")
print(letters([m for m in view(conversation(9)) if m.type != "tool"]), "| stored:", len(conversation(9)))
''', ["The system message stays, the first visible turn is a human one, and no tool result stands without its call.", "A simple slice breaks these rules for many lengths, and only with tool calls. That is why it passes a short test.", "`view` is for the model. The complete history stays in the store."],
      body=["Write `view(messages)` that limits what the model sees. Test it on conversations of 60 different lengths, with tool calls in them: the system message stays, the first turn is human, the newest message is there, and no tool result stands without its call."],
      requirements=["The stored history is not changed", "Four properties, checked for every length", "Compare with a plain slice"], hint="`start_on=\"human\"` also prevents a tool result without its call at the beginning.")
p.save()
