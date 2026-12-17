EC.receiveLesson({
  id: "9.6",
  lede: "The Store is keyed by a **namespace tuple** rather than by a thread, which is the design decision everything else follows from: a tuple is a path, so it supports prefix search. `search((\"users\", \"alice\", \"prefs\"))` returns alice's two preferences; the same data in a flat namespace returns all three users' and needs filtering in Python. The hierarchical layout is also the one you can **delete per user**, which is a GDPR requirement rather than a convenience. And the hard part is not the API — it is four methods. It is deciding what to remember, where the failure modes are *remember everything*, *remember nothing*, and the one that argues for conservatism: **remember wrong**.",
  objectives: [
    "Use the Store's namespace-and-key API",
    "Say why the Store is not graph state with extra steps",
    "Distinguish semantic, episodic and procedural memory by retrieval pattern",
    "Design a namespace that supports search and deletion",
    "Name the three failure modes of memory writing"
  ],
  prerequisites: ["9.5"],
  blocks: [
    { t: "h2", n: "01", id: "api", text: "Namespace and key", sub: "Four methods" },
    {
      kind: "tree",
      title: "The Store is keyed by a path, which is why it searches",
      caption: "A namespace **tuple is a path**, so it supports prefix search — `search((“users”, “alice”, “prefs”))` returns alice's preferences and nothing else. That one design decision is what everything else about the Store follows from.",
      root: {
        label: "(“users”,)",
        sub: "the namespace root",
        tone: "accent",
        children: [
          {
            label: "(… “alice”)",
            sub: "one user’s subtree",
            tone: "good",
            children: [
              { label: "“prefs”", sub: "searchable by prefix", tone: "teal" },
              { label: "“facts”", sub: "and outlives the thread", tone: "teal" }
            ]
          },
          {
            label: "(… “bob”)",
            sub: "a sibling subtree",
            tone: "good",
            children: [{ label: "“prefs”", sub: "never returned to alice", tone: "violet" }]
          }
        ]
      },
      t: "diagram",
      id: "dg-9_6-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "put, get, search (executed)",
      code: `from langgraph.store.memory import InMemoryStore

store = InMemoryStore()
store.put(("users", "alice"), "prefs", {"tone": "brief", "lang": "en"})
store.put(("users", "alice"), "facts", {"team": "platform"})
store.put(("users", "bob"), "prefs", {"tone": "detailed"})

print(store.get(("users", "alice"), "prefs").value)
for item in store.search(("users", "alice")):
    print(item.namespace, item.key, item.value)
print(
    "filtered:", [i.key for i in store.search(("users",), filter={"tone": "detailed"})]
)
print("missing: ", store.get(("users", "cleo"), "prefs"))`,
      out: `{'tone': 'brief', 'lang': 'en'}
('users', 'alice') prefs {'tone': 'brief', 'lang': 'en'}
('users', 'alice') facts {'team': 'platform'}
filtered: ['prefs']
missing:  None`,
      caption: "The namespace is a **tuple**, which is the decision that matters."
    },
    {
      t: "code",
      lang: "python",
      title: "Inside a graph: two conversations, one memory (executed)",
      code: `from dataclasses import dataclass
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
    if text.startswith("remember: "):  # an explicit request, not a guess
        runtime.store.put(
            ns,
            "style",
            {"text": text.removeprefix("remember: "), "source": "user request"},
        )
    known = [i.value["text"] for i in runtime.store.search(ns) if "text" in i.value]
    return {
        "messages": [
            model.invoke(
                [("system", f"Known about the user: {known}"), *state["messages"]]
            )
        ]
    }

g = StateGraph(MessagesState, context_schema=Context)
g.add_node("chat", chat)
g.add_edge(START, "chat")
app = g.compile(checkpointer=InMemorySaver(), store=InMemoryStore())

for thread, user, text in (
    ("monday", "alice", "remember: answer in one sentence"),
    ("tuesday", "alice", "What is RAG?"),
    ("wednesday", "bob", "What is RAG?"),
):
    app.invoke(
        {"messages": [text]},
        {"configurable": {"thread_id": thread}},
        context=Context(user_id=user),
    )
    print(
        f"{thread:10} {user:6} messages sent: {len(model.seen[-1])}  system: {model.seen[-1][0].content}"
    )`,
      out: `monday     alice  messages sent: 2  system: Known about the user: ['answer in one sentence']
tuesday    alice  messages sent: 2  system: Known about the user: ['answer in one sentence']
wednesday  bob    messages sent: 2  system: Known about the user: []`,
      caption: "A new thread has no history, and Alice's preference is there all the same. Bob does not get it. The node receives the store through `runtime`."
    },
    {
      t: "h2",
      n: "02",
      id: "why",
      text: "Why not just use graph state?",
      sub: "Five properties differ"
    },
    {
      kind: "matrix",
      title: "Five properties, and the written row is the one with a cost",
      caption: "The store is not a nicer state — **it is state with a different lifetime and a different write cost.** The row that matters operationally is the fourth: **graph state is written every superstep and a store is written when you call `put`**, so 9.4's 8 KB blob costs 8 KB per step in state and 8 KB once in a store. And the read row is the trade going the other way: state arrives automatically and a store has to be read **explicitly, by key**, which means you have to know what you are looking for.",
      cols: ["Graph state", "Store"],
      rows: ["Scope", "Lifetime", "Written", "Read", "Size cost"],
      cells: [
        ["one thread", { text: "any namespace you choose", tone: "good" }],
        ["the thread", { text: "independent of threads", tone: "good" }],
        [{ text: "EVERY superstep", tone: "crit" }, { text: "when you call put", tone: "good" }],
        [{ text: "automatically", tone: "good" }, { text: "explicitly, by key", tone: "warn" }],
        [
          { text: "written again on change; SQLite: always", tone: "crit" },
          { text: "paid once", tone: "good" }
        ]
      ],
      t: "diagram",
      id: "dg-9_6-02-1"
    },
    {
      t: "table",
      head: ["property", "graph state", "store"],
      rows: [
        ["scope", "one thread", "any namespace you choose"],
        ["lifetime", "the thread", "independent of threads"],
        ["written", "**every superstep**", "when you call `put`"],
        ["read", "automatically", "explicitly, by key"],
        ["size cost", "a copy per thread, or more (9.4)", "paid once"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "The last row decides borderline cases",
      body: [
        {
          t: "p",
          text: "State belongs to one thread. So a user's preferences in graph state exist once per conversation, and the next conversation starts without them. In the store they are written once and read when needed."
        },
        {
          t: "p",
          text: "The scope row is the one that makes it necessary rather than merely cheaper: 9.5 showed the whole state is thread-scoped, so anything a *second* conversation should know cannot live there at all."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "kinds",
      text: "Three kinds of memory",
      sub: "Distinguished by retrieval pattern"
    },
    {
      kind: "matrix",
      title: "Three kinds of memory, distinguished by how they are retrieved",
      caption: "The useful distinction is not what they contain but **how you get them back.** Semantic facts are retrieved **by key, or by embedding search over the values**. Episodic records are retrieved **by recency, or by similarity to the current situation** — which is module 5's machinery pointed at your own history. And procedural instructions are **always loaded and injected into the system prompt**, so they are not retrieved at all — which also makes them the only kind with an unbounded prompt cost.",
      cols: ["Example", "Retrieved by"],
      rows: ["Semantic - facts", "Episodic - what happened", "Procedural - how to behave"],
      cells: [
        ["('users','alice'), 'facts'", "key, or embedding search over values"],
        ["('users','alice','episodes'), a date", { text: "recency, or similarity to now", tone: "accent" }],
        [
          "('agent','instructions'), 'tone'",
          { text: "always loaded - so it costs prompt tokens", tone: "warn" }
        ]
      ],
      t: "diagram",
      id: "dg-9_6-03-2"
    },
    {
      t: "dl",
      items: [
        [
          "semantic — facts",
          "`(\"users\",\"alice\"), \"facts\" → {\"team\": \"platform\"}`. Retrieved by key, or by embedding search over the values."
        ],
        [
          "episodic — what happened",
          "`(\"users\",\"alice\",\"episodes\"), \"2024-03-11\" → {…}`. Retrieved by recency, or by similarity to the current situation."
        ],
        [
          "procedural — how to behave",
          "`(\"agent\",\"instructions\"), \"tone\" → \"be brief with alice\"`. Always loaded, injected into the system prompt."
        ]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "The distinction is the retrieval pattern, not the content",
      body: [
        {
          t: "p",
          text: "It is not an academic taxonomy — each kind has a different retrieval pattern, and that is what the namespace design has to support."
        },
        {
          t: "p",
          text: "Procedural memory is always loaded, so a flat namespace is fine. Episodic memory is **searched**, so it needs a namespace you can prefix-scan and a value you can embed. Getting the namespace wrong for the kind means the memory exists and cannot be found — which is 7.8's summary problem in a new place."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "namespace",
      text: "Namespace design decides retrievability",
      sub: "And deletability"
    },
    {
      kind: "trace",
      title: "Namespace design decides what you can retrieve without a scan",
      caption: "Layout A puts everything in one namespace with the user encoded in the key: **`search(('memories',))` returns all three items — every user's — and getting just alice's means filtering in your own code.** Layout B puts the user in the namespace, so the same question is a namespace read. **The retrieval pattern is fixed at write time by a decision that looks like naming**, and changing it later means rewriting every key.",
      left: "layout",
      codeW: 190,
      vars: ["namespace and key", "getting one user's"],
      steps: [
        {
          code: "A: everything in one namespace",
          state: ["('memories',), 'alice:pref:tone'", "filter in your code"],
          tone: "crit"
        },
        {
          code: "B: user in the namespace",
          state: ["('users','alice','prefs'), 'tone'", "a namespace read"],
          changed: [1],
          tone: "good"
        },
        {
          code: "and it is fixed at write time",
          state: ["by a naming decision", "rewrite every key to change"],
          tone: "violet"
        }
      ],
      t: "diagram",
      id: "dg-9_6-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "The same data, two layouts (executed)",
      code: `flat, nested = InMemoryStore(), InMemoryStore()
for user, key, v in (
    ("alice", "tone", "brief"),
    ("alice", "lang", "en"),
    ("bob", "tone", "detailed"),
):
    flat.put(("memories",), f"{user}:pref:{key}", {"v": v})
    nested.put(("users", user, "prefs"), key, {"v": v})

print("flat:  ", [i.key for i in flat.search(("memories",))])
print("nested:", [i.key for i in nested.search(("users", "alice"))])
for i in range(20):
    nested.put(("users", "alice", "facts"), f"f{i}", {"v": i})
print(
    "search returns",
    len(nested.search(("users", "alice"))),
    "items unless you pass a larger limit",
)`,
      out: `flat:   ['alice:pref:tone', 'alice:pref:lang', 'bob:pref:tone']
nested: ['tone', 'lang']
search returns 10 items unless you pass a larger limit`,
      caption: "A tuple namespace is a path, so the second layout gets prefix search for free. Note the default `limit` of 10."
    },
    {
      t: "callout",
      kind: "warn",
      title: "And B is the one you can delete per user",
      body: [
        {
          t: "p",
          text: "*“Delete everything about alice”* is a namespace prefix in layout B and a full scan with string matching in layout A. That is a **GDPR requirement** rather than a convenience, and it is not the kind of thing you want to discover you cannot do."
        },
        {
          t: "p",
          text: "So the namespace is a schema decision with the same weight as 5.2's metadata: cheap to get right now, a migration later. And like 5.2, the cost of over-structuring is nearly zero while the cost of under-structuring is a data-rewrite."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Delete everything about one user (executed)",
      code: `def forget(store, user):
    n = 0
    while items := store.search(
        ("users", user), limit=100
    ):  # in pages: search has a limit
        for i in items:
            store.delete(i.namespace, i.key)
            n += 1
    return n

print(
    "deleted:",
    forget(nested, "alice"),
    " left:",
    [i.namespace for i in nested.search(())],
)`,
      out: "deleted: 22  left: [('users', 'bob', 'prefs')]",
      caption: "There is no call that deletes a whole namespace. A loop over the prefix does it, and the loop must not stop at the first ten."
    },
    {
      t: "h2",
      n: "05",
      id: "writing",
      text: "The hard part is writing",
      sub: "And nothing in the API helps"
    },
    {
      kind: "layers",
      title: "The API is four methods; deciding what is worth remembering is the problem",
      caption: "**No part of the interface addresses what to remember — it is a product and prompt-design problem that happens to have a storage layer.** And the three failures are not symmetrical. **Remember everything** fills the store with noise and **retrieval returns irrelevant memories — 6.6's near-duplicate problem, with no relevance labels to tune against.** Remember nothing is a feature nobody notices. And **remember wrong persists a mistaken fact across every future conversation**, which is the only one of the three that gets worse with time.",
      items: [
        {
          label: "Remember everything",
          sub: "noise, and 6.6's problem with no labels to tune against",
          tone: "crit"
        },
        { label: "Remember nothing", sub: "a memory feature nobody notices" },
        {
          label: "Remember wrong",
          sub: "a mistaken fact in every future conversation - and it compounds",
          tone: "crit"
        }
      ],
      t: "diagram",
      id: "dg-9_6-05-4"
    },
    {
      t: "p",
      text: "The store API is four methods. What makes long-term memory hard is deciding **what is worth remembering**, and no part of the interface addresses that — it is a product and prompt-design problem that happens to have a storage layer."
    },
    {
      t: "table",
      head: ["failure", "what happens"],
      rows: [
        [
          "remember everything",
          "the store fills with noise and retrieval returns irrelevant memories — 6.6's near-duplicate problem, with no relevance labels to tune against"
        ],
        ["remember nothing", "a “memory” feature nobody notices"],
        ["remember wrong", "a mistaken fact persists across every future conversation"]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The third one argues for a conservative policy",
      body: [
        {
          t: "p",
          text: "A bad retrieval affects one answer. A bad **memory** affects every answer until someone finds it — and nobody is looking, because the memory is doing exactly what it was asked to do."
        },
        {
          t: "p",
          text: "So writes want to be explicit, attributable and easy to delete: written in response to something specific rather than as a background summarisation pass, recorded with where they came from, and removable per user. All three are easier in layout B, which is another argument for the hierarchical namespace."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Search by meaning: the index argument (executed)",
      code: `import math

def embed(texts):  # stands for an embedding model: it counts topic words
    topics = [
        ("email", "contact", "phone", "reach"),
        ("vegan", "food", "eat"),
        ("python", "code", "program"),
    ]
    out = []
    for t in texts:
        v = [sum(w in t.lower() for w in words) + 0.01 for words in topics]
        n = math.sqrt(sum(x * x for x in v))
        out.append([x / n for x in v])
    return out

store = InMemoryStore(index={"embed": embed, "dims": 3, "fields": ["text"]})
for k, t in {
    "m1": "prefers email over phone",
    "m2": "eats vegan food",
    "m3": "writes python code",
}.items():
    store.put(("memories", "u1"), k, {"text": t})
for query in ("how can I reach them", "what is their shoe size"):
    print(
        query,
        "->",
        [
            (i.key, round(i.score, 2))
            for i in store.search(("memories", "u1"), query=query, limit=3)
        ],
    )`,
      out: `how can I reach them -> [('m1', 1.0), ('m3', 0.01), ('m2', 0.01)]
what is their shoe size -> [('m1', 0.58), ('m3', 0.58), ('m2', 0.58)]`,
      caption: "Without `index=`, `search` filters; with it, `search` is a vector search. The second question has no answer in the memory, and three results come back anyway. Check the score."
    },
    {
      t: "p",
      text: "That `index=` argument is the part worth noticing, because it changes what kind of failure §04’s namespace design protects you from. Without it the store is a key-value map and a lookup either hits the right namespace or returns nothing — knowable, per 13.4. With it, `search` is retrieval over your memories, which means every finding from modules 5 to 7 now applies to your memory layer, including the one where k results come back whether or not any is relevant."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Design a memory namespace",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Design a memory for a support assistant on top of the store. It separates preferences, facts and events, records the source of each entry, **replaces** a corrected fact, and can delete everything about one user."
        }
      ],
      requirements: [
        "User and kind are in the namespace, not in the key",
        "A corrected fact replaces the old one",
        "A write without a source is refused",
        "Deleting one user leaves the others untouched"
      ],
      hint: "Choose the key by what the fact is about, for example `city`. A second `put` with the same key replaces the value.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a memory with rules: explicit, attributed, corrected instead of duplicated, deletable
from datetime import UTC, datetime

class Memory:
    KINDS = {"prefs", "facts", "events"}

    def __init__(self, store):
        self.store = store

    def write(self, user, kind, key, text, source):
        if kind not in self.KINDS or not source:
            raise ValueError("a memory needs a known kind and a source")
        self.store.put(
            ("users", user, kind),
            key,
            {"text": text, "source": source, "at": datetime.now(UTC).isoformat()},
        )

    def read(self, user, kind, limit=20):
        return {
            i.key: i.value["text"]
            for i in self.store.search(("users", user, kind), limit=limit)
        }

    def forget(self, user):
        return forget(self.store, user)

mem = Memory(InMemoryStore())
mem.write("alice", "facts", "city", "lives in Graz", "conversation 12")
mem.write(
    "alice", "facts", "city", "lives in Linz", "conversation 31"
)  # same key: corrected, not added
mem.write("alice", "prefs", "tone", "short answers", "settings page")
mem.write("bob", "facts", "city", "lives in Wien", "conversation 7")
print(mem.read("alice", "facts"), mem.read("bob", "facts"))
try:
    mem.write("alice", "facts", "mood", "seems annoyed", "")
except ValueError as e:
    print("refused:", e)
print(
    "deleted",
    mem.forget("alice"),
    "- alice:",
    mem.read("alice", "facts"),
    "- bob:",
    mem.read("bob", "facts"),
)`,
        out: `{'city': 'lives in Linz'} {'city': 'lives in Wien'}
refused: a memory needs a known kind and a source
deleted 2 - alice: {} - bob: {'city': 'lives in Wien'}`,
        notes: [
          {
            t: "p",
            text: "The store is needed, and not only cheaper, because of its scope: no thread can see the state of another one."
          },
          {
            t: "p",
            text: "One key per fact (`city`) makes a correction replace the old value. With a random key both would stay, and the model would read both."
          },
          {
            t: "p",
            text: "*Remember wrong* is the failure that argues for conservative writing. A wrong memory affects every later answer, so each one records where it came from."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the memory that could not be deleted",
      body: [
        {
          t: "p",
          text: "An assistant stores learned facts under a single namespace with composite string keys like `alice:fact:team`. A deletion request arrives and there is no way to remove one user's memories without scanning every key in the store and matching a prefix in application code."
        },
        {
          t: "p",
          text: "The namespace was treated as a bucket rather than a path, so the structure that would have made the question answerable lives inside the key strings — where the store cannot use it. Nothing was wrong until the requirement arrived, and by then the data is written."
        },
        {
          t: "p",
          text: "The design that avoids it is to put every dimension you might need to scope by into the **namespace tuple** rather than the key: user, then memory kind, then the identifier. That gives per-user search and per-user deletion for free, and it is the same lesson as 5.2's metadata — capture the structure while it is free, because reconstructing it later means rewriting the data."
        }
      ]
    }
  ],
  takeaways: [
    "**The namespace is a tuple, which is a path** — so it supports prefix search.",
    "**`put(namespace, key, value)`, `get`, `search`** — the API is four methods.",
    "**The store is scoped by namespace, not by thread**, which is what makes it necessary.",
    "**Because the whole graph state is thread-scoped** (9.5), so cross-conversation data cannot live there.",
    "**And it is written on `put`, not every superstep** — one write rather than one per step forever.",
    "**Semantic memory is facts**, retrieved by key or by embedding search.",
    "**Episodic memory is what happened**, retrieved by recency or similarity.",
    "**Procedural memory is how to behave**, always loaded into the system prompt.",
    "**The distinction is the retrieval pattern**, which is what the namespace must support.",
    "**A flat namespace returns every user's data**; a hierarchical one scopes with a prefix.",
    "**And only the hierarchical one can be deleted per user** — a GDPR requirement.",
    "**Put every dimension you might scope by into the namespace, not the key.**",
    "**The hard part is writing, not storage** — the API does not help you decide.",
    "**Remember everything gives noise; remember nothing gives an unnoticed feature.**",
    "**Remember wrong affects every future answer until someone finds it**, and nobody is looking.",
    "**So make writes explicit, attributable and deletable.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why is the Store's namespace a tuple rather than a string?",
        options: [
          "To allow non-string keys",
          "A path, giving prefix search",
          "To support concurrent writes",
          "To keep stored keys shorter"
        ],
        answer: 1,
        why: "A tuple namespace lets search scope to a prefix, so ('users','alice','prefs') returns one user's data while a flat ('memories',) namespace returns everyone's and needs filtering in application code. The same property makes per-user deletion a prefix operation rather than a full scan — which matters because that is a compliance requirement, not a convenience."
      },
      {
        stem: "Which property makes the Store necessary rather than just cheaper than graph state?",
        options: [
          "It is written only when you call put",
          "It is scoped by namespace, not thread",
          "It supports embedding search on values",
          "It is faster to read than the state"
        ],
        answer: 1,
        why: "The write-frequency and cost differences make it cheaper, and they would not make it necessary. The scope difference does: the entire graph state is scoped to one thread_id, so anything a second conversation needs to know cannot be stored there at all. The test is whether you would read the key while serving a different thread."
      },
      {
        stem: "What distinguishes semantic, episodic and procedural memory in practice?",
        options: [
          "Which storage backend each one uses",
          "Their retrieval patterns",
          "How long each one is retained",
          "Whether the model or developer writes them"
        ],
        answer: 1,
        why: "The taxonomy earns its keep by telling you how each kind gets found. Procedural memory is always loaded into the prompt, so a flat namespace suffices; episodic memory is searched, so it needs a prefix-scannable namespace and an embeddable value. Choosing the wrong layout for the kind leaves the memory present and unretrievable."
      },
      {
        stem: "Which memory-writing failure is the most dangerous?",
        options: [
          "Remembering too much, adding noisy retrieval",
          "Remembering something wrong, unnoticed for good",
          "Remembering nothing, so nobody notices it",
          "Remembering duplicates of the same fact"
        ],
        answer: 1,
        why: "A bad retrieval degrades one answer and the next request starts fresh. A bad memory is applied to every subsequent conversation, and because the system is behaving exactly as instructed there is no error to investigate. That asymmetry argues for conservative, explicit writes that record their provenance and can be deleted per user."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Long-term memory",
    questions: [
      {
        level: "core",
        q: "When would you use the Store rather than graph state?",
        strong: "A strong answer leads with scope and gives a concrete test.",
        answer: [
          {
            t: "p",
            text: "Whenever the data should outlive one conversation, and the test I use is: would I ever want to read this key while serving a different thread? If yes, graph state is the wrong place."
          },
          {
            t: "p",
            text: "The reason is that the entire graph state is scoped to one thread_id. So a user's preferences stored there are forgotten the moment a new conversation starts — not degraded, simply absent."
          },
          {
            t: "p",
            text: "There is a cost argument too. State is copied into every thread, and some savers copy it into every checkpoint. In the store a preference is written once, by an explicit put."
          },
          {
            t: "p",
            text: "What the store gives up is automatic reading. Graph state arrives in every node; store values have to be fetched by key, which means a node that needs them has to know to ask. That is usually the right trade, and it does mean memory retrieval becomes something you design rather than something you get."
          }
        ]
      },
      {
        level: "advanced",
        q: "How would you design the namespace for a memory store?",
        strong: "A strong answer puts scoping dimensions in the namespace, not the key.",
        answer: [
          {
            t: "p",
            text: "Every dimension I might need to scope by goes into the namespace tuple, not into the key. So user, then memory kind, then the identifier — ('users', user_id, 'prefs') with 'tone' as the key, rather than a single namespace with 'alice:pref:tone' as the key."
          },
          {
            t: "p",
            text: "The namespace is a path, so that gives prefix search for free. I measured both layouts: searching the hierarchical one returns just that user's items, while the flat one returns every user's and needs filtering in application code."
          },
          {
            t: "p",
            text: "The argument that settles it is deletion. 'Delete everything about this user' is a namespace prefix in the hierarchical layout and a full scan with string matching in the flat one. That is a compliance requirement rather than a convenience, and it is a bad thing to discover you cannot do after the data is written."
          },
          {
            t: "p",
            text: "I would also let the namespace reflect the kind of memory, because the kinds have different retrieval patterns. Procedural memory is always loaded into the prompt so a flat layout is fine; episodic memory is searched, so it needs to be prefix-scannable and its values need to be embeddable."
          },
          {
            t: "p",
            text: "It is the same lesson as capturing document metadata at ingest: the structure is nearly free while you are writing, and reconstructing it afterwards means rewriting the data."
          }
        ]
      },
      {
        level: "core",
        q: "How would you decide what an agent should remember?",
        strong: "A strong answer is conservative because of the asymmetry.",
        answer: [
          {
            t: "p",
            text: "Conservatively, and explicitly rather than as a background summarisation pass — because the failure modes are not symmetric."
          },
          {
            t: "p",
            text: "A bad retrieval degrades one answer and the next request starts fresh. A bad memory is applied to every future conversation, and because the system is doing exactly what it was told there is no error to investigate and nobody is looking. So remembering something wrong is much worse than remembering too little."
          },
          {
            t: "p",
            text: "Which means I would rather write on an explicit signal than infer. A user stating a preference, correcting the assistant, or supplying a durable fact like a team or a timezone — those are events I can point at. Summarising every conversation into facts produces noise, and retrieval over noisy memories has the near-duplicate problem with no relevance labels to tune against."
          },
          {
            t: "p",
            text: "I would also record provenance with each memory: when it was written and what prompted it. That is what makes a wrong memory findable later, and it costs a couple of fields."
          },
          {
            t: "p",
            text: "And I would make every memory deletable per user, which means putting the user in the namespace tuple rather than in the key — so 'forget everything about this person' is a prefix operation. That is a compliance requirement, and it is also the mechanism you need when a memory turns out to be wrong."
          }
        ]
      }
    ]
  }
});
