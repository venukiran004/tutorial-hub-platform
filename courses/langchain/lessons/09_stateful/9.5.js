EC.receiveLesson({
  id: "9.5",
  lede: "`thread_id` is the conversation key, and it is **the only thing** separating two users' conversations — whatever the caller passes, with nothing validating it. The three ways that goes wrong are worth naming precisely, and the demonstration is blunt: two users invoking with `thread_id=\"default\"` produce one conversation, so the second user's model call saw the first user's message. The other measurement is the cost of memory working correctly: six turns wrote **18 checkpoints**, each containing the full history to that point — so storage is **quadratic in turns**, not linear. That one surprises people more than the context-window problem.",
  objectives: [
    "Show that thread_id is the conversation boundary",
    "Say what is scoped to a thread and what should not be",
    "Name the three ways multi-user scoping goes wrong",
    "Measure how a thread's storage grows with turns",
    "Explain why trimming is a node rather than a setting"
  ],
  prerequisites: ["9.4"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "key",
      text: "thread_id is the conversation key",
      sub: "And the only boundary"
    },
    {
      kind: "matrix",
      title: "thread_id is the only thing separating two users",
      caption: "Whatever the caller passes, with **nothing validating it**. Three ways that goes wrong, and all three are the same bug: an identifier chosen by the client is a security boundary chosen by the client.",
      cols: ["what happens", "severity"],
      rows: ["two users share an id", "an id is guessable", "an id is reused", "an id is omitted"],
      cells: [
        [{ text: "they share a conversation", tone: "crit" }, { text: "data exposure", tone: "crit" }],
        [{ text: "anyone can read the thread", tone: "crit" }, { text: "data exposure", tone: "crit" }],
        [{ text: "the next user sees the history", tone: "crit" }, { text: "data exposure", tone: "crit" }],
        [{ text: "no persistence at all", tone: "warn" }, { text: "silent memory loss", tone: "warn" }]
      ],
      t: "diagram",
      id: "dg-9_5-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Three invocations across two threads (executed)",
      code: `from langchain_core.messages import (
    HumanMessage,
    RemoveMessage,
    filter_messages,
    trim_messages,
)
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
        g.add_node("prune", prune)
        g.add_edge("chat", "prune")
    return g.compile(checkpointer=InMemorySaver())

def thread(id):
    return {"configurable": {"thread_id": id}}

def say(app, id, text):
    return app.invoke({"messages": [HumanMessage(text)]}, thread(id))["messages"]

app = build(FakeChatModel([echo]))
for id, text in (("alice", "hello"), ("alice", "again"), ("bob", "hi")):
    print(
        f"thread={id:6} sent {text!r:8} -> {len(say(app, id, text))} messages in state"
    )
show(app.get_state(thread("alice")).values["messages"])`,
      out: `thread=alice  sent 'hello'  -> 2 messages in state
thread=alice  sent 'again'  -> 4 messages in state
thread=bob    sent 'hi'     -> 2 messages in state
human   hello
ai      you said: hello
human   again
ai      you said: again`,
      caption: "Alice's second message landed in a four-message conversation; Bob's first in a two-message one."
    },
    {
      t: "trace",
      kind: "state",
      title: "Two threads, one graph",
      caption: "The same graph and the same saver. Only the id differs.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "chat", x: 320, y: 55, label: "chat" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [["__start__", "chat", "", false], ["chat", "__end__", "", false]],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "alice, two messages",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: hello", true]],
              next: ["chat"],
              note: ""
            },
            {
              label: "chat",
              active: ["chat"],
              done: [],
              ups: [["chat", "{messages: [ai: you said: hello]}"]],
              rows: [
                [
                  "messages",
                  "human: hello",
                  `human: hello
ai: you said: hello`,
                  true
                ]
              ],
              next: ["__start__"],
              note: ""
            },
            {
              label: "input",
              active: ["__start__"],
              done: ["chat"],
              ups: [],
              rows: [
                [
                  "messages",
                  `human: hello
ai: you said: hello`,
                  `human: hello
ai: you said: hello
human: again`,
                  true
                ]
              ],
              next: ["chat"],
              note: "The second call on the thread. The old messages come from the checkpoint, the new one is appended."
            },
            {
              label: "chat",
              active: ["chat"],
              done: ["chat"],
              ups: [["chat", "{messages: [ai: you said: again]}"]],
              rows: [
                [
                  "messages",
                  `human: hello
ai: you said: hello
human: again`,
                  `human: hello
ai: you said: hello
human: again
ai: you said: again`,
                  true
                ]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "bob, one message",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: hi", true]],
              next: ["chat"],
              note: "Another id: the list starts empty."
            },
            {
              label: "chat",
              active: ["chat"],
              done: [],
              ups: [["chat", "{messages: [ai: you said: hi]}"]],
              rows: [
                [
                  "messages",
                  "human: hi",
                  `human: hi
ai: you said: hi`,
                  true
                ]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "scoped",
      text: "What is scoped to a thread",
      sub: "Everything in the state"
    },
    {
      kind: "matrix",
      title: "The whole state is thread-scoped, and two of these three want something else",
      caption: "**There is no per-thread and per-user distinction inside the state** — the whole thing is scoped to the `thread_id`. Which is correct for conversation history and **wrong for the other two rows**: a user's preferences are **forgotten when a new conversation starts**, and a cached lookup is **recomputed once per thread.** Neither is a bug in the mechanism; both are the mechanism being asked to hold something whose lifetime is different, which is what 9.6's store is for.",
      cols: ["Scope it wants", "What thread-scoping does"],
      rows: ["Conversation history", "A user's preferences", "A cached lookup"],
      cells: [
        [{ text: "the thread", tone: "good" }, { text: "correct", tone: "good" }],
        [{ text: "the user", tone: "crit" }, { text: "forgotten on a new conversation", tone: "crit" }],
        [{ text: "global", tone: "crit" }, { text: "recomputed once per thread", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-9_5-02-1"
    },
    {
      t: "p",
      text: "There is no per-thread and per-user distinction inside the state. The **whole** state is scoped to the `thread_id`, which means:"
    },
    {
      t: "dl",
      items: [
        ["conversation history", "correctly thread-scoped"],
        ["a user's preferences", "**wrongly** thread-scoped — forgotten when a new conversation starts"],
        ["a cached lookup", "wrongly thread-scoped — recomputed once per thread"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "The tell is a key you would want to read from another thread",
      body: [
        {
          t: "p",
          text: "Anything that should outlive one conversation does not belong in graph state at all — that is what the Store is for (9.6). The test is simple: would you ever want to read this key while serving a *different* thread? If yes, it is in the wrong place."
        },
        {
          t: "p",
          text: "There is a cost argument too (9.4): some savers write the whole state again in every checkpoint, and every new conversation needs its own copy of the preference. In the store it is written once."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "leak",
      text: "The three ways it goes wrong",
      sub: "And the mechanism is not subtle"
    },
    {
      kind: "flow",
      title: "Nothing validates a thread_id, so the boundary has to be an authorisation decision",
      caption: "**It is a dictionary key.** So a `thread_id` taken from the request body lets a caller read any conversation whose id they can guess or enumerate. **The fix is to derive it server-side from the authenticated session and never from the request body, which makes the boundary an authorisation decision rather than a parameter.** And the third failure is 9.4's, which is **the opposite bug — the leak is absent and so is the memory — and it hides the other two during testing.**",
      cols: 3,
      nodes: [
        { id: "k", label: "thread_id is a dictionary key", sub: "nothing validates it", tone: "crit" },
        { id: "b", label: "Taken from the request body", sub: "guessable, enumerable", tone: "crit" },
        { id: "s", label: "Derive it from the session", sub: "server-side, always", tone: "good" },
        { id: "a", label: "Now it is an authorisation decision", sub: "not a parameter", tone: "good" },
        {
          id: "o",
          label: "And 9.4's bug hides both in testing",
          sub: "nothing stored, nothing leaked",
          tone: "violet"
        }
      ],
      edges: [["k", "b"], ["b", "s"], ["s", "a"], ["a", "o"]],
      t: "diagram",
      id: "dg-9_5-03-2"
    },
    { t: "h3", text: "1. A thread_id that is not user-scoped" },
    {
      t: "code",
      lang: "python",
      title: "Where the id comes from",
      code: `thread_id = request.json[
    "conversation_id"
]  # wrong: anyone who can guess an id reads the conversation

conversation = db.get_conversation(request.json["conversation_id"])
if conversation is None or conversation.owner != session.user_id:
    raise HTTPException(404)  # the same answer for "not yours" and "does not exist"
thread_id = (
    f"{session.user_id}:{conversation.id}"  # right: the owner comes from the session
)`,
      caption: "The id may come from the client. The **permission** must not."
    },
    {
      t: "p",
      text: "Nothing validates a `thread_id` — it is a dictionary key. So the fix is to derive it server-side from the authenticated session and never from the request body, which makes the boundary an authorisation decision rather than a parameter."
    },
    { t: "h3", text: "2. A default thread_id" },
    {
      t: "code",
      lang: "python",
      title: "Two users, both with thread_id=“default” (executed)",
      code: `model = FakeChatModel([echo])
shared = build(model)
say(shared, "default", "user one secret")
say(shared, "default", "user two question")
print("the model call for user two received:")
show(model.seen[1])`,
      out: `the model call for user two received:
human   user one secret
ai      you said: user one secret
human   user two question`,
      caption: "User two's model call saw user one's message."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A cross-user leak produced by a sensible-looking default",
      body: [
        {
          t: "p",
          text: "`thread_id=\"default\"` is what you write while developing, and it works. It is also a single shared conversation for every user of the system, so one user's private message is in the next user's prompt."
        },
        {
          t: "p",
          text: "This is 7.6's lesson in a different place: the context window is the trust boundary, and anything that reaches it reaches the model. Here the leak is not an injection — it is a dictionary key with a careless value."
        }
      ]
    },
    { t: "h3", text: "3. A missing checkpointer" },
    {
      t: "p",
      text: "9.4's failure: the `thread_id` is accepted, nothing is persisted, no error. This is the **opposite** bug — the leak is absent and so is the memory — and it hides the other two during testing, because a system that remembers nothing cannot leak anything."
    },
    {
      t: "h2",
      n: "04",
      id: "growth",
      text: "The history grows without limit",
      sub: "And storage is quadratic"
    },
    {
      kind: "trace",
      title: "Memory working correctly and storage growing quadratically are the same mechanism",
      caption: "Six turns gives **12 messages in state and 18 checkpoints for the thread** — and because the whole state is written at every superstep, **the storage is the sum of a growing list written once per step.** `add_messages` appends and **nothing removes anything**, so the growth is not a leak to find; it is the feature. **Which is why trimming is not an optional optimisation** — there is no setting that bounds this.",
      left: "after 6 turns",
      codeW: 190,
      vars: ["value"],
      steps: [
        { code: "messages in state", state: ["12"], tone: "accent" },
        { code: "checkpoints for the thread", state: ["18"], tone: "accent" },
        {
          code: "each checkpoint holds",
          state: ["the whole list, again"],
          changed: [0],
          tone: "crit",
          note: "quadratic in turns"
        }
      ],
      t: "diagram",
      id: "dg-9_5-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Six turns, then sixty (executed)",
      code: `app = build(FakeChatModel([echo]))
for turn in range(1, 61):
    say(app, "long", f"message number {turn}")
    if turn in (6, 15, 30, 60):
        history = list(app.get_state_history(thread("long")))
        stored = sum(len(c.values.get("messages", [])) for c in history)
        print(
            f"{turn:2} turns: {len(history[0].values['messages']):3} messages in state, {len(history):3} checkpoints, {stored:5,} messages in all of them together"
        )`,
      out: ` 6 turns:  12 messages in state,  18 checkpoints,   108 messages in all of them together
15 turns:  30 messages in state,  45 checkpoints,   675 messages in all of them together
30 turns:  60 messages in state,  90 checkpoints, 2,700 messages in all of them together
60 turns: 120 messages in state, 180 checkpoints, 10,800 messages in all of them together`,
      caption: "Twice the turns, four times the stored messages. That is what quadratic growth means."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Two consequences, biting at different times",
      body: [
        {
          t: "p",
          text: "The first is familiar: the model call grows until it exceeds the context window (7.3). The second is the one that surprises people — **every checkpoint serialises the whole history**, so storage is quadratic in turns rather than linear."
        },
        {
          t: "p",
          text: "Six turns wrote 18 checkpoints, each holding the conversation to that point. At a hundred turns that is not a hundred messages stored, it is the sum of the first hundred prefixes."
        }
      ]
    },
    {
      t: "p",
      text: "`add_messages` appends, so nothing removes anything. Memory working correctly and storage growing quadratically are the same mechanism — which is why trimming is not an optional optimisation."
    },
    {
      t: "h2",
      n: "05",
      id: "trimming",
      text: "Trimming is a node, not a setting",
      sub: "And it has two shapes"
    },
    {
      kind: "matrix",
      title: "Two trimming strategies, and both are nodes you can get wrong",
      caption: "**Both are nodes in the graph, which means they are also places where a decision gets made and can be got wrong.** Keeping the last N loses the beginning — **including anything the user said once and expects to be remembered.** Summarising uses 8.3's **id-based replacement** in `add_messages`, because you are editing history rather than appending to it. And the detail that makes the naive version fail: **a trimming node that drops a tool call but keeps its `ToolMessage` leaves the history malformed**, so trimming has to respect message pairing.",
      cols: ["Loses", "The trap"],
      rows: ["Keep the last N turns", "Summarise older turns"],
      cells: [
        [
          { text: "the beginning - said once, expected remembered", tone: "crit" },
          "and it must respect message pairing"
        ],
        ["specifics, as 3.5 said", { text: "needs id-based replacement, not an append", tone: "violet" }]
      ],
      t: "diagram",
      id: "dg-9_5-05-4"
    },
    {
      t: "dl",
      items: [
        [
          "keep the last N turns",
          "A node that returns a message list with the old ones removed. Simple, and it loses the beginning of the conversation — including anything the user said once and expects to be remembered."
        ],
        [
          "summarise older turns",
          "A node that replaces a run of old messages with one summary message. This is what 8.3's **id-based replacement** in `add_messages` is for — you are editing history, not appending to it."
        ]
      ]
    },
    {
      t: "p",
      text: "Both are nodes in the graph, which means they are also places where a decision gets made and can be got wrong. A trimming node that drops a tool call but keeps its `ToolMessage` leaves the history malformed — so trimming has to respect message pairing, which is the detail that makes the naive version fail."
    },
    {
      t: "code",
      lang: "python",
      title: "Two utilities with different effects (executed)",
      code: `history = app.get_state(thread("long")).values["messages"]

window = trim_messages(
    history, max_tokens=6, token_counter=len, strategy="last", start_on="human"
)
print(
    "trim_messages:  send",
    len(window),
    "of",
    len(history),
    "- the state still has",
    len(app.get_state(thread("long")).values["messages"]),
)
print(
    "filter_messages:",
    len(filter_messages(history, include_types=["human"])),
    "human messages",
)

def prune(state):  # a node: its update deletes messages from the state
    return {"messages": [RemoveMessage(id=m.id) for m in state["messages"][:-4]]}

small = build(FakeChatModel([echo]), prune)
for turn in range(1, 31):
    say(small, "long", f"message number {turn}")
print(
    "with prune:     the state has",
    len(small.get_state(thread("long")).values["messages"]),
    "messages after 30 turns",
)`,
      out: `trim_messages:  send 6 of 120 - the state still has 120
filter_messages: 60 human messages
with prune:     the state has 4 messages after 30 turns`,
      caption: "`trim_messages` shapes what you **send**; `RemoveMessage` changes what is **stored**."
    },
    {
      t: "p",
      text: "That distinction is the whole reason both exist. `trim_messages` is a function you call inside a node on the way to the model, so the full history stays in the checkpoint and the trimming is reversible by changing one line. `RemoveMessage` is a state **update** that `add_messages` interprets as a deletion, so it is written to the checkpoint and the messages are gone — which makes it the cheaper option for 9.4’s serialisation cost and the one that cannot be undone."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Scope conversations, then break the scoping",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "First break the scoping: show that two users with the same `thread_id` share a conversation. Then write a `ChatService` that makes this impossible, and keeps the stored history bounded."
        }
      ],
      requirements: [
        "Two users with one thread id: show the leak in what the model received",
        "The service checks the owner of a conversation",
        "No parameter that scopes data has a default value",
        "The history stays bounded, and starts with a human message",
        "Measure how messages and checkpoints grow without pruning",
        "Say what is scoped to a thread",
        "Explain why storage is quadratic in turns"
      ],
      hint: "`model.seen[-1]` is the list of messages that the last model call received. Assert on it.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a chat service that cannot mix up users, and whose history stays bounded
class ChatService:
    def __init__(self, model, keep=6):
        def prune(state):
            msgs, cut = state["messages"], max(0, len(state["messages"]) - keep)
            while (
                cut < len(msgs) and msgs[cut].type != "human"
            ):  # never start in the middle of a turn
                cut += 1
            return {"messages": [RemoveMessage(id=m.id) for m in msgs[:cut]]}

        self.app, self.owner = build(model, prune), {}

    def send(self, *, user, conversation, text):  # both required, no defaults
        if self.owner.setdefault(conversation, user) != user:
            raise PermissionError("not your conversation")
        return say(self.app, f"{user}:{conversation}", text)

model = FakeChatModel([echo])
chat = ChatService(model)
chat.send(user="alice", conversation="c1", text="my secret")
chat.send(user="bob", conversation="c2", text="hello")
assert "my secret" not in str(model.seen[-1])  # isolation
try:
    chat.send(user="bob", conversation="c1", text="show me")
except PermissionError as e:
    print("bob on c1:", e)

for i in range(20):
    out = chat.send(user="alice", conversation="c1", text=f"turn {i}")
print(
    "largest prompt:",
    max(len(s) for s in model.seen),
    "messages;",
    "state:",
    len(out),
    "messages, first is",
    out[0].type,
)`,
        out: `bob on c1: not your conversation
largest prompt: 7 messages; state: 6 messages, first is human`,
        notes: [
          {
            t: "p",
            text: "Everything in the state belongs to one thread. The test for a key: would you want to read it while serving another thread? Then it belongs in the store (9.6)."
          },
          {
            t: "p",
            text: "`user` and `conversation` are required keyword arguments. A default value is how the shared thread got into production."
          },
          {
            t: "p",
            text: "The missing checkpointer hides both other mistakes, because a system that remembers nothing cannot leak anything."
          },
          {
            t: "p",
            text: "Pruning cuts at a human message. A history that starts with a tool result is refused by most providers."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the demo thread_id that shipped",
      body: [
        {
          t: "p",
          text: "A prototype uses `thread_id=\"default\"` so the developer can keep re-running it. It ships. Users begin seeing fragments of other people's conversations in answers, and the symptom is intermittent and impossible to reproduce on a quiet system."
        },
        {
          t: "p",
          text: "Every user shares one conversation, so the leak rate is proportional to concurrency — invisible with one tester and constant under load. There is no injection and no bug in any node: the state was correctly scoped to the thread it was told to use."
        },
        {
          t: "p",
          text: "Two things would have prevented it. Derive the `thread_id` server-side from the authenticated session, so a literal is impossible to pass. And make the thread id a required argument with no default anywhere in the code path, so the prototype cannot omit it — which is the general principle: a boundary with a convenient default is a boundary that will be crossed, and the fix belongs in the signature rather than in a review."
        }
      ]
    }
  ],
  takeaways: [
    "**`thread_id` is the conversation key and the only boundary**, with nothing validating it.",
    "**The whole state is thread-scoped** — there is no per-user scope inside it.",
    "**The test for a misplaced key**: would you read it while serving a different thread?",
    "**If yes it belongs in the Store** (9.6), and 9.4's per-superstep cost argues the same way.",
    "**Two users with `thread_id=\"default\"` share one conversation** — a measured cross-user leak.",
    "**A guessable `thread_id` is a read of someone else's conversation.**",
    "**So derive it server-side from the authenticated session, never from the request body.**",
    "**A missing checkpointer is the opposite bug** — no leak and no memory.",
    "**And it hides the other two in testing**, because a system that remembers nothing cannot leak.",
    "**Six turns produced 12 messages and 18 checkpoints**, each holding the full history to that point.",
    "**So storage is quadratic in turns**, not linear — the sum of the prefixes.",
    "**Memory working and storage growing quadratically are the same mechanism.**",
    "**Trimming is a node, not a setting**: last N turns, or summarise with id-based replacement.",
    "**And it must respect message pairing**, or a dropped tool call leaves a stranded `ToolMessage`.",
    "**A boundary with a convenient default will be crossed** — fix it in the signature."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What separates two users' conversations in a LangGraph application?",
        options: [
          "The checkpointer's per-user namespace",
          "Only the thread_id, unvalidated",
          "A user key in the state schema",
          "The store's namespace tuple"
        ],
        answer: 1,
        why: "A thread_id is effectively a dictionary key into the checkpointer, and the entire state is scoped to it. Nothing checks that the caller is entitled to that thread, so a guessable or shared id is a direct read of someone else's conversation. That makes deriving it server-side from an authenticated session an authorisation decision rather than a convenience."
      },
      {
        stem: "Six turns on one thread produced 18 checkpoints. What does that imply for storage?",
        options: [
          "Linear: about two checkpoints per turn",
          "Quadratic: each holds the full history so far",
          "Constant: only the latest is retained",
          "Negligible, because checkpoints store deltas"
        ],
        answer: 1,
        why: "Each checkpoint serialises the whole state including the entire message list as it stood at that step. So a hundred-turn conversation does not store a hundred messages; it stores the sum of the first hundred prefixes. This is the same mechanism that makes conversational memory work, which is why trimming is structural rather than an optimisation."
      },
      {
        stem: "Which multi-user mistake hides the other two during testing?",
        options: [
          "A guessable thread_id taken from a URL",
          "No checkpointer, so nothing can leak",
          "A default thread_id shared by everyone",
          "User preferences stored in graph state"
        ],
        answer: 1,
        why: "With no checkpointer the thread_id is accepted and ignored, so no state is retained and cross-user leakage is impossible by construction. Tests pass and the scoping bugs stay dormant until a durable saver is added — at which point both the memory and the leak appear together, which is a confusing moment to discover the scoping was never right."
      },
      {
        stem: "Where do a user's preferences belong, and why not in graph state?",
        options: [
          "In graph state, since every node needs them",
          "In the Store; state is per thread and re-saved",
          "In the system prompt, regenerated per request",
          "In the checkpointer's metadata"
        ],
        answer: 1,
        why: "The whole state is scoped to one thread_id, so a preference written in one conversation is invisible in the next. The test that generalises is whether you would ever want to read the key while serving a different thread — if so, it is in the wrong place."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Threads and short-term memory",
    questions: [
      {
        level: "core",
        q: "How does conversational memory work in LangGraph?",
        strong: "A strong answer names the two mechanisms and their consequence.",
        answer: [
          { t: "p", text: "It is a checkpointer plus a reducer. There is no separate memory feature." },
          {
            t: "p",
            text: "The checkpointer persists the state against a thread_id, so invoking that thread again starts from the persisted state. The reducer on the message key appends, so the new turn is added to the history that came back. The model's next call then sees the whole conversation."
          },
          {
            t: "p",
            text: "Which means memory and unbounded growth are the same mechanism. I measured six turns producing twelve messages and eighteen checkpoints, each checkpoint holding the full history to that point — so storage is quadratic in turns, not linear. That surprises people more than the context-window problem does."
          },
          {
            t: "p",
            text: "So trimming is structural rather than an optimisation, and it is a node in the graph: either keep the last N turns, or summarise older ones into a single message. The second is what add_messages' id-based replacement is for, since you are editing history rather than appending to it."
          }
        ]
      },
      {
        level: "advanced",
        q: "What would you check in a multi-tenant LangGraph deployment?",
        strong: "A strong answer treats thread_id as an authorisation decision.",
        answer: [
          {
            t: "p",
            text: "Where the thread_id comes from, first and mainly. It is the only thing separating two users' conversations and nothing validates it — it is effectively a dictionary key into the checkpointer."
          },
          {
            t: "p",
            text: "So I would want it derived server-side from the authenticated session, never taken from a request body or a URL. If a conversation id from a URL is used directly, anyone who can pass that id reads the conversation, and that is an authorisation bug rather than a framework one."
          },
          {
            t: "p",
            text: "Then I would grep for literal thread ids. A default like 'default' is what you write while prototyping and it works perfectly — and it is one shared conversation for every user of the system. I measured that: two users invoking with the same default produced a single four-message conversation, so the second user's model call contained the first user's message. The leak rate is proportional to concurrency, so it is invisible with one tester."
          },
          {
            t: "p",
            text: "I would make the thread id a required argument with no default anywhere in the code path, because a boundary with a convenient default is a boundary that gets crossed — the fix belongs in the signature rather than in a code review."
          },
          {
            t: "p",
            text: "And I would check whether anything user-scoped rather than conversation-scoped has ended up in graph state, since the whole state is thread-scoped. Preferences there are forgotten between conversations."
          }
        ]
      },
      {
        level: "core",
        q: "How would you manage a conversation that gets too long?",
        strong: "A strong answer makes trimming a node and respects pairing.",
        answer: [
          {
            t: "p",
            text: "A trimming node in the graph, before the model call, with the strategy chosen from what the conversation needs — and respecting message pairing, which is the detail that makes the naive version fail."
          },
          {
            t: "p",
            text: "Two shapes. Keep the last N turns, which is simple and loses the beginning — including anything the user said once and expects to be remembered. Or summarise older turns into one message, which preserves the gist and is what add_messages' id-based replacement is for, since you are editing history rather than appending to it."
          },
          {
            t: "p",
            text: "The pairing constraint is the part people get wrong: dropping an AIMessage that contained tool calls while keeping its ToolMessage leaves a result with no request, and providers reject that. So the trim has to operate on turn boundaries rather than on a message count."
          },
          {
            t: "p",
            text: "There are two pressures to manage, not one. The obvious one is the context window. The less obvious one is storage: I measured six turns producing eighteen checkpoints, each holding the full history to that point — so storage is quadratic in turns, not linear."
          },
          {
            t: "p",
            text: "Trimming helps both, which is worth knowing because the storage cost is usually the one nobody has budgeted for and it grows faster than anyone expects."
          }
        ]
      }
    ]
  }
});
