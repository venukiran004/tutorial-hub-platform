EC.receiveLesson({
  id: "3.6",
  lede: "`RunnableWithMessageHistory` wires a store into a chain and keys it by `session_id` — which is config, not input, exactly as 2.9's rule predicts, since two concurrent users differ on it and it is not part of the question. It also emits a deprecation warning: **“RunnableWithMessageHistory is deprecated. Use LangGraph's built-in persistence instead”**, which is 9.4. `trim_messages` is the other half, and the parameter that matters most is `include_system` — keeping the instructions even when they are the oldest message, because dropping the system prompt to save tokens silently changes the behaviour of every subsequent turn.",
  objectives: [
    "Wire history into a chain and key it correctly",
    "Explain why session_id is config rather than input",
    "Apply trim_messages with the four main strategies",
    "Say why include_system is almost always right",
    "Recognise that this API is superseded by graph persistence"
  ],
  prerequisites: ["3.5", "2.9"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "wire",
      text: "Wiring history in",
      sub: "A store, a key, and a placeholder"
    },
    {
      kind: "trace",
      title: "Two messages per turn, stored",
      caption: "Three turns in, six messages out — the history store holds the human and AI message from each turn, in order, and nothing else. Which is the baseline that makes 3.5's arithmetic concrete: **the store is append-only and nothing in it is ever smaller than it was**, so every trimming or summarisation strategy is a thing you do to this list on the way to the model rather than a thing the store does for you.",
      left: "after",
      codeW: 150,
      vars: ["stored messages"],
      steps: [
        { code: "turn 1", state: ["2"], tone: "good" },
        { code: "turn 2", state: ["4"], tone: "accent" },
        { code: "turn 3", state: ["6"], changed: [0], tone: "warn", note: "append-only, always growing" }
      ],
      t: "diagram",
      id: "dg-3_6-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Three turns against one session (executed)",
      code: `import warnings
from langchain_core.chat_history import InMemoryChatMessageHistory
from langchain_core.messages import (
    AIMessage,
    HumanMessage,
    SystemMessage,
    trim_messages,
)
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.runnables.history import RunnableWithMessageHistory
from fake import FakeChatModel, show

store = {}

def get_history(session_id):
    return store.setdefault(session_id, InMemoryChatMessageHistory())

prompt = ChatPromptTemplate.from_messages(
    [("system", "You are terse."), MessagesPlaceholder("history"), ("human", "{input}")]
)
model = FakeChatModel(["ok 1", "ok 2", "ok 3"])
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    chat = RunnableWithMessageHistory(
        prompt | model | StrOutputParser(),
        get_history,
        input_messages_key="input",
        history_messages_key="history",
    )
for i in (1, 2, 3):
    chat.invoke(
        {"input": f"question {i}"}, config={"configurable": {"session_id": "s1"}}
    )
show(store["s1"].messages)
print("warning:", str(w[0].message)[:95] if w else "none")`,
      out: `human   question 1
ai      ok 1
human   question 2
ai      ok 2
human   question 3
ai      ok 3
warning: RunnableWithMessageHistory is deprecated. Use LangGraph's built-in persistence instead.`,
      caption: "Two messages stored per turn. The placeholder from 1.3 is where they go back in."
    },
    {
      t: "callout",
      kind: "good",
      title: "session_id is config, and that is the rule from 2.9",
      body: [
        {
          t: "p",
          text: "Apply the test: could two concurrent calls legitimately differ on it, and is it part of the question being asked? A session id differs per call and is not part of the question, so it is config — and that is exactly where the API puts it."
        },
        {
          t: "p",
          text: "The failure if you get this wrong is a good one to picture: a session id in the input dict would be interpolated into the prompt as data, so the model would see it, and the history lookup would not happen at all."
        }
      ]
    },
    { t: "h2", n: "02", id: "deprecated", text: "And it is deprecated", sub: "Pointing at module 9" },
    {
      kind: "flow",
      title: "Worth understanding anyway, for the same reason as the hand-written loop",
      caption: "`RunnableWithMessageHistory` is deprecated in favour of a LangGraph checkpointer, and it is worth understanding **for the same reason 3.3 writes the agent loop by hand**: the graph version does the same job with more machinery, and **knowing what the simple version does makes the richer one legible rather than magical.** Read it once as the definition of what a checkpointer has to provide, then use the checkpointer.",
      cols: 3,
      nodes: [
        { id: "d", label: "RunnableWithMessageHistory", sub: "deprecated", tone: "warn" },
        { id: "j", label: "It does one job", sub: "load, append, save, per session", tone: "accent" },
        {
          id: "c",
          label: "A checkpointer does the same job",
          sub: "with more machinery (9.4)",
          tone: "accent"
        },
        {
          id: "l",
          label: "So read this as the definition",
          sub: "of what the richer one provides",
          tone: "good"
        },
        { id: "m", label: "Legible rather than magical", sub: "3.3's argument, again", tone: "teal" }
      ],
      edges: [["d", "j"], ["j", "c"], ["c", "l"], ["l", "m"]],
      t: "diagram",
      id: "dg-3_6-02-2"
    },
    {
      t: "callout",
      kind: "warn",
      title: "The warning this emits",
      body: [
        {
          t: "p",
          text: "Running the code above produces: *“RunnableWithMessageHistory is deprecated. Use LangGraph's built-in persistence instead.”*"
        },
        {
          t: "p",
          text: "That is a real directional signal rather than a detail. Conversation memory has moved from being a chain wrapper to being graph state with a checkpointer — which is 9.4 and 9.5, and which gets you durability, time travel and a pause point as well as history. The chain-level API still works and is what most existing code uses."
        }
      ]
    },
    {
      t: "p",
      text: "It is worth understanding this one anyway, for the same reason 3.3 writes the agent loop by hand: the graph version does the same job with more machinery, and knowing what the simple version does makes the richer one legible rather than magical."
    },
    {
      t: "h2",
      n: "03",
      id: "trim",
      text: "trim_messages",
      sub: "Four strategies, and one parameter that matters"
    },
    {
      kind: "trace",
      title: "The system message is the oldest message, so keep-the-last-N drops it first",
      caption: "**`include_system=True` pins it, which is almost always what you want** — dropping the instructions to save a few tokens silently changes the behaviour. And the failure is particularly nasty because it is **gradual and correlated with conversation length**: short conversations keep their instructions and behave correctly, long ones lose them and start drifting, so the symptom reads as *\"the model gets worse the longer you talk to it\"* rather than as a trimming bug. Note the last row: `end_on=\"human\"` kept **four** of the five it was allowed, because trimming to a clean boundary beats trimming to an exact count.",
      left: "strategy",
      codeW: 180,
      vars: ["kept", "shape"],
      steps: [
        { code: "original", state: ["17", ""], tone: "accent" },
        { code: "last 6 messages", state: ["6", "S H A H A H"], tone: "good" },
        { code: "last 4 messages", state: ["4", "S H A H"], tone: "good" },
        { code: "first 5 messages", state: ["5", "S H A H A"], tone: "warn" },
        {
          code: "last 5, end on human",
          state: ["4", "S H A H"],
          changed: [0],
          tone: "violet",
          note: "a clean boundary, not a count"
        }
      ],
      t: "diagram",
      id: "dg-3_6-03-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Trimming a 17-message history (executed)",
      code: `history = [SystemMessage("You are terse.")]
for i in range(1, 9):
    history += [HumanMessage(f"q{i}"), AIMessage(f"a{i}")]

def letters(ms):
    return " ".join({"system": "S", "human": "H", "ai": "A"}[m.type] for m in ms)

print("original:", len(history), "messages")
for title, kw in (
    ("last 6, system kept", dict(max_tokens=6, strategy="last", include_system=True)),
    ("last 6, without include_system", dict(max_tokens=6, strategy="last")),
    ("first 5", dict(max_tokens=5, strategy="first")),
    (
        "last 6, start on human",
        dict(max_tokens=6, strategy="last", include_system=True, start_on="human"),
    ),
):
    kept = trim_messages(history, token_counter=len, **kw)
    print(f"{title:31} -> {len(kept)}: {letters(kept)}")`,
      out: `original: 17 messages
last 6, system kept             -> 6: S A H A H A
last 6, without include_system  -> 6: H A H A H A
first 5                         -> 5: S H A H A
last 6, start on human          -> 5: S H A H A`,
      caption: "S = system, H = human, A = ai. The second line loses the system message. `token_counter=len` counts messages; pass a model or `count_tokens_approximately` to count tokens."
    },
    {
      t: "callout",
      kind: "insight",
      title: "include_system is the parameter that matters",
      body: [
        {
          t: "p",
          text: "The system message is usually the *oldest* message, so a naive “keep the last N” drops it first. `include_system=True` pins it, which is almost always what you want — dropping the instructions to save a few tokens silently changes the behaviour of every subsequent turn."
        },
        {
          t: "p",
          text: "The failure is particularly nasty because it is gradual and correlated with conversation length: short conversations keep their instructions and behave correctly, long ones lose them and start drifting, so the symptom looks like “the model gets worse the longer you talk to it” rather than like a bug."
        }
      ]
    },
    {
      t: "p",
      text: "`end_on=\"human\"` is the other parameter worth knowing. A history that ends on a tool call or an incomplete exchange can confuse the next turn, so trimming to a clean boundary is safer than trimming to an exact count — which is why the last row kept four messages rather than the five it was allowed."
    },
    {
      t: "h2",
      n: "04",
      id: "loses",
      text: "What each strategy loses",
      sub: "The decision this is really about"
    },
    {
      kind: "matrix",
      title: "Trimming strategies, and what each one loses",
      caption: "`RunnableWithMessageHistory` keys a store by `session_id` — config, not input, exactly as 2.9's test predicts. What it does not decide is which messages survive, and that choice is the one with consequences (13.3 measures them).",
      cols: ["per-turn cost", "what it loses"],
      rows: ["the full buffer", "last-k messages", "a token-budget trim", "a running summary"],
      cells: [
        [{ text: "grows every turn", tone: "crit" }, { text: "nothing — until the window", tone: "good" }],
        [{ text: "constant", tone: "good" }, { text: "the beginning, where the facts are", tone: "crit" }],
        [{ text: "bounded", tone: "good" }, { text: "the same, but by the right unit", tone: "warn" }],
        [{ text: "bounded + a call", tone: "warn" }, { text: "whatever the prompt omitted", tone: "warn" }]
      ],
      t: "diagram",
      id: "dg-3_6-04-0"
    },
    {
      t: "table",
      head: ["Strategy", "Loses"],
      rows: [
        ["drop oldest (`last`)", "early facts: a name, an order id, a constraint stated once"],
        ["keep oldest (`first`)", "everything recent, which is usually what the question is about"],
        ["summarise", "specifics — numbers, names and exact wording become a paraphrase"],
        ["retrieve from history", "nothing, but adds a lookup and can retrieve the wrong turn"]
      ]
    },
    {
      t: "p",
      text: "`strategy=\"first\"` is listed for completeness and is almost never right for a conversation — it keeps the opening and discards everything the user has said since, which inverts the usual relevance ordering. It exists for cases where the beginning is the specification and the rest is working."
    },
    {
      t: "code",
      lang: "python",
      title: "The history backends, and the one function they all fit behind",
      code: `# pip install langchain-redis langchain-postgres langchain-mongodb
from langchain_redis import RedisChatMessageHistory

def get_session_history(session_id: str):
    return RedisChatMessageHistory(
        session_id=session_id, redis_url=REDIS_URL, ttl=86_400
    )

# PostgresChatMessageHistory (langchain_postgres) and MongoDBChatMessageHistory
# (langchain_mongodb) have the same interface`,
      caption: "One factory function, and the storage is the only line that changes. Not executed here, because it needs a server. The versions in `langchain_community` are older."
    },
    {
      t: "p",
      text: "The `ttl` is the argument worth noticing, because the graph equivalent does not have one: a checkpointer keeps a thread until something deletes it (9.4), while these backends can expire a session on their own. Which is the one thing the deprecated API does more cheaply than its replacement — and it is also the shape of what you lose, since a history that expires takes the audit trail with it."
    },
    {
      t: "code",
      lang: "python",
      title: "The same job with LangGraph persistence (executed)",
      code: `from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, MessagesState, StateGraph

model = FakeChatModel(["ok 1", "ok 2", "ok 3"])

def chatbot(state):
    return {
        "messages": [
            model.invoke([SystemMessage("You are terse."), *state["messages"]])
        ]
    }

app = (
    StateGraph(MessagesState)
    .add_node("chatbot", chatbot)
    .add_edge(START, "chatbot")
    .compile(checkpointer=InMemorySaver())
)
for i in (1, 2, 3):
    app.invoke(
        {"messages": [("human", f"question {i}")]},
        {"configurable": {"thread_id": "s1"}},
    )
print(
    letters(app.get_state({"configurable": {"thread_id": "s1"}}).values["messages"]),
    "| other thread:",
    app.get_state({"configurable": {"thread_id": "s2"}}).values,
)`,
      out: "H A H A H A | other thread: {}",
      caption: "`thread_id` takes the place of `session_id`. This is the form for new code. Older tutorials use `ChatMessageHistory`, which is the former name of `InMemoryChatMessageHistory`."
    },
    {
      t: "p",
      text: "**The in-memory implementation is a development convenience with two properties that rule it out in production:** the conversation dies with the process, and it is per-process, so two replicas behind a load balancer give one user two half-conversations. The Redis, SQL and Postgres implementations share the interface exactly, which makes the change a constructor and nothing else."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Building new memory on a wrapper that is being retired",
      body: [
        {
          t: "p",
          text: "`RunnableWithMessageHistory` still works and is deprecated in favour of LangGraph persistence. New code built on it inherits a migration, and the two approaches store conversations differently, so the migration includes the data."
        },
        {
          t: "p",
          text: "Use graph persistence with a checkpointer for new conversational features (lesson 9.4), and keep the wrapper only where existing code already depends on it."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Wire history, then trim it",
      difficulty: "core",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Write `view(messages)` that limits what the model sees. Test it on conversations of 60 different lengths, with tool calls in them: the system message stays, the first turn is human, the newest message is there, and no tool result stands without its call."
        }
      ],
      requirements: [
        "The stored history is not changed",
        "Four properties, checked for every length",
        "Compare with a plain slice"
      ],
      hint: "`start_on=\"human\"` also prevents a tool result without its call at the beginning.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# trim what the model sees, keep everything that was said, and test the properties for
# every length
from langchain_core.messages import ToolMessage

def view(messages, n=6):
    return trim_messages(
        messages,
        max_tokens=n,
        token_counter=len,
        strategy="last",
        include_system=True,
        start_on="human",
        end_on=("human", "tool"),
    )

def ok(v, full):
    asked = {c["id"] for m in v if m.type == "ai" for c in m.tool_calls}
    return (
        v[0].type == "system"
        and v[1].type == "human"
        and v[-1] is full[-1]
        and all(m.tool_call_id in asked for m in v if m.type == "tool")
    )

def conversation(turns):
    ms = [SystemMessage("You are terse.")]
    for i in range(turns):
        ms.append(HumanMessage(f"q{i}"))
        if i % 2:
            ms += [
                AIMessage(
                    "",
                    tool_calls=[
                        {"name": "t", "args": {}, "id": f"c{i}", "type": "tool_call"}
                    ],
                ),
                ToolMessage("r", tool_call_id=f"c{i}"),
            ]
        ms.append(AIMessage(f"a{i}"))
    return [*ms, HumanMessage("now")]

print("all lengths fine:", all(ok(view(c), c) for c in map(conversation, range(60))))
bad = [
    n for n, c in enumerate(map(conversation, range(60))) if not ok([c[0], *c[-5:]], c)
]
print("a plain slice breaks", len(bad), "of 60 conversations")
print(
    letters([m for m in view(conversation(9)) if m.type != "tool"]),
    "| stored:",
    len(conversation(9)),
)`,
        out: `all lengths fine: True
a plain slice breaks 31 of 60 conversations
S H A H | stored: 28`,
        notes: [
          {
            t: "p",
            text: "The system message stays, the first visible turn is a human one, and no tool result stands without its call."
          },
          {
            t: "p",
            text: "A simple slice breaks these rules for many lengths, and only with tool calls. That is why it passes a short test."
          },
          { t: "p", text: "`view` is for the model. The complete history stays in the store." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the assistant that gets worse the longer you talk to it",
      body: [
        {
          t: "p",
          text: "Users report that an assistant starts well and degrades over a long session — it forgets its tone, stops following formatting rules, and eventually answers questions it was told to refuse. Short sessions are fine. Nothing is logged."
        },
        {
          t: "p",
          text: "The trimmer is dropping the system message. It is the oldest message in the list, so a keep-the-last-N strategy without `include_system=True` discards it first, and after that every turn runs without instructions."
        },
        {
          t: "p",
          text: "The reason it reads as model degradation rather than as a bug is the correlation with length — it looks exactly like a context-quality problem, which sends people to prompt engineering and model upgrades. The one-line fix is `include_system=True`; the general guard is a test that asserts the system message survives trimming at several history lengths, because this is not visible in any output and no error is raised."
        }
      ]
    }
  ],
  takeaways: [
    "**`RunnableWithMessageHistory` wires a store into a chain**, keyed by `session_id`.",
    "**`session_id` is config, not input** — 2.9's test exactly: concurrent calls differ on it and it is not part of the question.",
    "**The API is deprecated**, pointing at LangGraph's built-in persistence (9.4).",
    "**Memory has moved from a chain wrapper to graph state with a checkpointer**, which also gets durability, time travel and a pause point.",
    "**Learn it anyway**, for the same reason 3.3 writes the agent loop by hand — it makes the richer version legible.",
    "**`include_system=True` is the parameter that matters**, because the system message is usually the oldest and gets dropped first.",
    "**Dropping the system prompt silently changes every subsequent turn.**",
    "**That failure is gradual and correlated with length**, so it reads as “the model gets worse the longer you talk” rather than as a bug.",
    "**`end_on=\"human\"` trims to a clean boundary** rather than an exact count, avoiding a dangling turn.",
    "**`strategy=\"first\"` is almost never right for a conversation**, since it inverts the usual relevance ordering.",
    "**Test that the system message survives trimming** at several history lengths — nothing else will tell you."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why is `session_id` passed in config rather than in the input dict?",
        options: [
          "Config values are cached between calls",
          "Concurrent calls differ on it; not the question",
          "The input dict is for prompt variables only",
          "It must be serialisable; inputs need not be"
        ],
        answer: 1,
        why: "It satisfies both halves of the rule: two concurrent users legitimately differ on it, and it is operational rather than part of what is being asked. Putting it in the input would interpolate it into the prompt as data the model sees, and the history lookup would not happen at all — so the mistake fails in two ways at once, one visible and one silent."
      },
      {
        stem: "What does `include_system=True` do, and why does it matter?",
        options: [
          "Adds a system message if none exists yet",
          "Keeps the system message when trimming",
          "Counts system messages in the token total",
          "Lets trimming rewrite the system prompt"
        ],
        answer: 1,
        why: "The system message sits at the start of the list, so a keep-the-last-N strategy discards it before anything else. Losing it silently changes the behaviour of every later turn, and the failure correlates with conversation length — short sessions keep their instructions and behave, long ones drift — so it reads as model degradation rather than as a bug and sends people to prompt engineering instead."
      },
      {
        stem: "What does the RunnableWithMessageHistory deprecation warning recommend?",
        options: [
          "Using trim_messages directly instead",
          "LangGraph's built-in persistence",
          "Managing history manually in the application layer",
          "Switching to the chat model's own memory parameter"
        ],
        answer: 1,
        why: "Conversation memory has moved from a chain wrapper to graph state with a checkpointer, which is module 9. That version also provides durability across restarts, time-travel debugging and a pause point for human input — so it is a genuine supersession rather than a rename. The chain-level API still works and is what most existing code uses, which is why it is worth knowing."
      },
      {
        stem: "Which trimming strategy is almost never right for a conversation?",
        options: [
          "`last` with include_system",
          "`first`",
          "`last` with end_on='human'",
          "Any strategy with a token counter"
        ],
        answer: 1,
        why: "`first` keeps the opening messages and discards everything said since, which inverts the relevance ordering of almost every conversation — the recent turns are usually what the current question is about. It exists for cases where the beginning is a specification and the rest is working through it, which is a real but narrow situation and not what a chat assistant looks like."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "History and trimming",
    questions: [
      {
        level: "core",
        q: "How do you add conversation memory to a chain?",
        strong: "A strong answer wires it and then flags the supersession.",
        answer: [
          {
            t: "p",
            text: "A MessagesPlaceholder in the prompt for the history to go into, a per-session store, and RunnableWithMessageHistory to wire the two together — telling it which input key is the new message and which placeholder receives the history."
          },
          {
            t: "p",
            text: "The session id goes in config rather than in the input, which is the general rule: two concurrent users differ on it and it is not part of the question being asked. Putting it in the input would be wrong twice over — it would interpolate into the prompt as data the model sees, and the history lookup would not happen."
          },
          {
            t: "p",
            text: "I would flag that this API is deprecated. Running it emits a warning pointing at LangGraph's built-in persistence, because memory has moved from being a chain wrapper to being graph state with a checkpointer."
          },
          {
            t: "p",
            text: "That is a genuine supersession rather than a rename — the graph version also gives you durability across a restart, time-travel debugging and a pause point for human input. I would still learn the chain version, because it is what most existing code uses and because knowing the simple version is what makes the richer one legible."
          }
        ]
      },
      {
        level: "advanced",
        q: "An assistant gets worse the longer the conversation. What is your first hypothesis?",
        strong: "A strong answer goes to the dropped system message.",
        answer: [
          {
            t: "p",
            text: "That the trimmer is dropping the system message. It is the oldest message in the list, so a keep-the-last-N strategy without include_system discards it first, and after that every turn runs with no instructions at all."
          },
          {
            t: "p",
            text: "What makes it convincing as a hypothesis is the shape of the symptom. It correlates with length — short sessions are fine, long ones drift — and the drift is specifically about instruction-following: tone, formatting, refusals. Those are exactly the things the system prompt was carrying."
          },
          {
            t: "p",
            text: "And it reads as model degradation rather than as a bug, which is why it survives. People go to prompt engineering or a bigger model, both of which are reasonable responses to the symptom and neither of which touches the cause."
          },
          {
            t: "p",
            text: "The fix is include_system equals True, which is one parameter. The guard I would add is a test asserting the system message survives trimming at several history lengths, because nothing in the output reveals this and no error is ever raised."
          }
        ]
      },
      {
        level: "core",
        q: "What does end_on do, and when would you use it?",
        strong: "A strong answer is about clean boundaries rather than counts.",
        answer: [
          {
            t: "p",
            text: "It trims to a clean conversational boundary rather than to an exact message count. end_on human means the trimmed history stops after a human turn, so you may keep fewer messages than your budget allowed — in the run I did, it kept four of the five it was permitted."
          },
          {
            t: "p",
            text: "The reason it matters is that a history ending in the wrong place confuses the next request. If trimming cuts after an assistant message that was mid-exchange, or worse after a tool call whose result was dropped, the model sees a dangling turn and the transcript is arguably malformed."
          },
          {
            t: "p",
            text: "The tool-call case is the one I would call out specifically, because it connects to the protocol from 3.2. A tool call with no corresponding ToolMessage is rejected by the provider, so a trimmer that splits a call from its result does not degrade quality — it breaks the request outright."
          },
          {
            t: "p",
            text: "So I would use it by default in anything with tools, and treat the exact-count version as acceptable only for plain back-and-forth chat where there is nothing to split."
          }
        ]
      }
    ]
  }
});
