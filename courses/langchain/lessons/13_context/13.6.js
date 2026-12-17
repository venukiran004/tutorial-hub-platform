EC.receiveLesson({
  id: "13.6",
  lede: "The strategies are **not interchangeable across patterns**, because the patterns need different things from context. ReAct needs the **reasoning** history — the pattern *is* the model seeing what previous turns intended — so a sliding window on a ReAct agent is actively wrong: it treats reasoning as interchangeable with tool observations, which are the **bulky** part, so it drops the reasoning and keeps the JSON. The symptom is an agent repeating tool calls it has already made. Plan-and-execute, meanwhile, has **no context problem at all**: 11.6 measured each worker receiving one step and no history, so 13.1's quadratic growth does not apply — an under-stated advantage coming from the same property that makes workers unable to adapt.",
  objectives: [
    "State what each pattern needs from context",
    "Identify the strategy that is actively wrong and why",
    "Explain why plan-and-execute has no context problem",
    "Give a per-pattern recommendation",
    "Apply one measurement across all of them"
  ],
  prerequisites: ["13.5", "11.3", "11.6", "12.2"],
  blocks: [
    { t: "h2", n: "01", id: "needs", text: "What each pattern needs", sub: "Four different answers" },
    {
      kind: "flow",
      title: "Four patterns, four different answers",
      caption: "**ReAct needs the reasoning history, because the pattern is the model seeing what previous turns intended** — drop the `AIMessage` content and you have removed the pattern and left the loop. **A supervisor needs the workers' outputs and not their reasoning**, because outputs are what it decides on. **A swarm needs whatever the handoff passed, which is a design decision rather than an accumulation.** And plan-and-execute needs almost nothing.",
      cols: 3,
      nodes: [
        { id: "r", label: "ReAct: the reasoning history", sub: "the content IS the pattern", tone: "crit" },
        { id: "p", label: "Plan-and-execute: one step", sub: "constant, whatever the task", tone: "good" },
        { id: "s", label: "Supervisor: worker outputs", sub: "not their reasoning", tone: "accent" },
        { id: "w", label: "Swarm: the handoff payload", sub: "designed, not accumulated", tone: "accent" },
        {
          id: "n",
          label: "So no single strategy fits all four",
          sub: "the needs are different in kind",
          tone: "violet"
        }
      ],
      edges: [["r", "n"], ["p", "n"], ["s", "n"], ["w", "n"]],
      t: "diagram",
      id: "dg-13_6-01-1"
    },
    {
      t: "dl",
      items: [
        [
          "**ReAct** needs the reasoning history",
          "Because the pattern **is** the model seeing what previous turns intended (11.3). Drop the `AIMessage` content and you have removed the pattern and left the loop."
        ],
        [
          "**plan-and-execute** needs almost nothing per worker",
          "11.6 measured each worker receiving one step and no history, so the prompt is constant regardless of the task's length."
        ],
        [
          "**supervisor** needs the workers' outputs",
          "Because that is what it decides on (12.2) — but not their reasoning."
        ],
        [
          "**swarm** needs whatever the handoff passed",
          "Which is a design decision rather than an accumulation (12.7)."
        ]
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "notinter",
      text: "So they are not interchangeable",
      sub: "And one row is surprising"
    },
    {
      kind: "matrix",
      title: "The strategies are not interchangeable across patterns",
      caption: "A sliding window on a ReAct agent is actively wrong: reasoning lives in `AIMessage` content and is **not** the bulky part, so the window evicts intent and keeps the JSON. Plan-and-execute has no context problem at all.",
      cols: ["what it needs from context", "the wrong strategy"],
      rows: ["ReAct", "plan-and-execute", "supervisor", "swarm"],
      cells: [
        [{ text: "reasoning + results", tone: "accent" }, { text: "an aggressive window", tone: "crit" }],
        [
          { text: "the current step only", tone: "good" },
          { text: "any — no history to manage", tone: "good" }
        ],
        [
          { text: "worker OUTPUTS, not reasoning", tone: "accent" },
          { text: "dropping worker messages", tone: "crit" }
        ],
        [
          { text: "the handoff payload", tone: "accent" },
          { text: "none — its risk is LOSS", tone: "warn" }
        ]
      ],
      t: "diagram",
      id: "dg-13_6-02-0"
    },
    {
      t: "table",
      head: ["pattern", "what it needs", "wrong strategy"],
      rows: [
        ["ReAct", "reasoning + results", "**an aggressive window**, or a vague summary"],
        ["plan-and-execute", "the current step", "any — **it has no history to manage**"],
        ["supervisor", "worker **outputs**", "dropping worker messages"],
        ["swarm", "the handoff payload", "none — but context **loss** is its risk (12.8)"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Plan-and-execute has no context problem",
      body: [
        {
          t: "p",
          text: "11.6's constant prompt size means 13.1's quadratic growth **does not apply** to the workers — only to the planner, which runs once. So the pattern that looked rigid is the one that scales to an arbitrarily long task without any of this module's machinery."
        },
        {
          t: "p",
          text: "Which is a genuine and under-stated advantage, and it comes from the **same property** that makes workers unable to adapt: they have no history. The limitation and the advantage are one mechanism seen twice."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "wrong",
      text: "The one that is actively wrong",
      sub: "A sliding window on a ReAct agent"
    },
    {
      kind: "flow",
      title: "The window drops the reasoning and keeps the JSON",
      caption: "A window keeping the last N messages treats `AIMessage` content as interchangeable with tool observations — **which are usually the bulky part, so the reasoning is what gets evicted.** The symptom is specific: **an agent calling the same tool with the same arguments it already used, because it is re-deriving its intent each turn from whatever survived. It looks like a reasoning failure and it is a configuration failure.** Hence the ordering: **compress tool results first**, then summarise older reasoning.",
      cols: 3,
      nodes: [
        {
          id: "w",
          label: "A window keeps the last N messages",
          sub: "content and observations alike",
          tone: "accent"
        },
        { id: "b", label: "Observations are the bulky part", sub: "so reasoning is evicted", tone: "crit" },
        {
          id: "s",
          label: "Symptom: the same tool, same arguments",
          sub: "12.8's duplicated work",
          tone: "crit"
        },
        {
          id: "m",
          label: "Looks like a reasoning failure",
          sub: "and is a configuration one",
          tone: "crit"
        },
        { id: "c", label: "So: compress tool results first", sub: "13.5 - free and exact", tone: "good" }
      ],
      edges: [["w", "b"], ["b", "s"], ["s", "m"], ["m", "c"]],
      t: "diagram",
      id: "dg-13_6-03-2"
    },
    {
      t: "p",
      text: "11.3's reasoning lives in `AIMessage` content, and a window that keeps the last N messages treats it as interchangeable with tool observations — which are usually the **bulky** part. So the window drops the reasoning and keeps the JSON."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The symptom is a repeated tool call",
      body: [
        {
          t: "p",
          text: "An agent that calls the same tool with the same arguments it already used, because it is re-deriving its intent each turn from whatever survived. It looks like a reasoning failure and it is a context-strategy failure — the information that would have prevented it was dropped by configuration."
        },
        {
          t: "p",
          text: "And 12.8 named duplicated work as cheap to detect from traces. This is one of its causes, which is an argument for the metric: the same tool with the same arguments twice in one request is a signal with a short list of explanations."
        },
        {
          t: "code",
          lang: "python",
          title: "The window that causes a loop (executed)",
          code: `import json
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.messages.utils import count_tokens_approximately
from langchain.agents import create_agent
from langchain.agents.middleware import (
    ClearToolUsesEdit,
    ContextEditingMiddleware,
    ModelCallLimitMiddleware,
    wrap_model_call,
)
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call

calls = []

@tool
def lookup(what: str) -> str:
    """Look up order, customer, policy or stock."""
    calls.append(what)
    return json.dumps({"what": what, "rows": ["x" * 60] * 5})

PLAN = ["order", "customer", "policy", "stock"]

def agent_brain(messages):
    """A scripted model that decides only from what it can see, like a real one."""
    seen = {c["args"]["what"] for m in messages if m.type == "ai" for c in m.tool_calls}
    todo = [w for w in PLAN if w not in seen]
    return (
        ask(call("lookup", what=todo[0]), text=f"I still need: {', '.join(todo)}.")
        if todo
        else "Refund approved."
    )

@wrap_model_call
def window(request, handler):  # the task and the last four messages
    m = request.messages
    return handler(request.override(messages=m if len(m) <= 5 else [m[0], *m[-4:]]))

def run(title, *middleware):
    calls.clear()
    model = FakeChatModel([agent_brain])
    agent = create_agent(
        model,
        [lookup],
        middleware=[
            *middleware,
            ModelCallLimitMiddleware(run_limit=10, exit_behavior="end"),
        ],
    )
    out = agent.invoke({"messages": [HumanMessage("Can order ORD-1 be refunded?")]})
    print(
        f"{title:22} {len(calls)} lookups, largest prompt {max(map(count_tokens_approximately, model.seen)):4} tokens, answer: {out['messages'][-1].content[:40]}"
    )
    print("  ", calls)

run("everything")
run("window of 4 messages", window)
run(
    "clear old results",
    ContextEditingMiddleware(edits=[ClearToolUsesEdit(trigger=200, keep=1)]),
)`,
          out: `everything             4 lookups, largest prompt  529 tokens, answer: Refund approved.
   ['order', 'customer', 'policy', 'stock']
window of 4 messages   10 lookups, largest prompt  275 tokens, answer: Model call limits exceeded: run limit (1
   ['order', 'customer', 'policy', 'order', 'customer', 'policy', 'order', 'customer', 'policy', 'order']
clear old results      4 lookups, largest prompt  276 tokens, answer: Refund approved.
   ['order', 'customer', 'policy', 'stock']`,
          caption: "The window forgets that the order was already looked up, so the agent starts again, and only the call limit stops it. Clearing old **results** keeps the record of the calls. It needs fewer tokens than the full history, and the agent finishes."
        }
      ]
    },
    {
      t: "p",
      text: "The right strategy for ReAct is **compression first** (13.5): tool results compress safely and losslessly, and they are the large part. Then a detailed summary of older reasoning, keeping the recent turns verbatim."
    },
    { t: "h2", n: "04", id: "rec", text: "The per-pattern recommendation", sub: "Four shapes" },
    {
      kind: "layers",
      title: "Four shapes, and the last one inverts the module",
      caption: "**The supervisor's `name` field is load-bearing: a summary that loses attribution makes its next decision worse, because it decides which worker to call and can no longer tell which worker said what** — so the summarisation prompt has to preserve who produced each finding, not only the findings. **And the swarm row inverts the whole module: its risk is context loss rather than accumulation, so the strategy is about what to include rather than what to drop.**",
      items: [
        {
          label: "ReAct: compress results, summarise reasoning",
          sub: "last 2-3 turns verbatim",
          tone: "good",
          side: "both"
        },
        {
          label: "Plan-and-execute: nothing per worker",
          sub: "compress results before gathering",
          tone: "good",
          side: "nothing"
        },
        {
          label: "Supervisor: keep outputs, drop reasoning",
          sub: "and preserve name",
          tone: "accent",
          side: "attribution"
        },
        {
          label: "Swarm: a task payload + the conversation id",
          sub: "the risk is loss, not accumulation",
          tone: "violet",
          side: "inverted"
        }
      ],
      t: "diagram",
      id: "dg-13_6-04-3"
    },
    {
      t: "code",
      lang: "text",
      title: "What to do",
      code: `REACT
  compress tool results (free, and they are the bulk)
  summarise older reasoning, told to preserve intent and identifiers
  keep the last 2-3 turns verbatim

PLAN-AND-EXECUTE
  nothing per worker
  the planner gets the task; the gather step gets the results
  if the results are large, compress them before gathering

SUPERVISOR
  keep worker outputs, drop worker reasoning
  the \`name\` field is load-bearing here (12.7)

SWARM
  a task payload plus the conversation id (12.7)
  the problem is not accumulation, it is loss`,
      caption: "Four patterns, four different answers."
    },
    {
      t: "callout",
      kind: "warn",
      title: "The supervisor's `name` field is load-bearing",
      body: [
        {
          t: "p",
          text: "A summary that loses attribution makes the supervisor's next decision worse, because it decides **which worker to call** and it now cannot tell which worker said what. So the summarisation prompt has to preserve who produced each finding, not only the findings."
        },
        {
          t: "p",
          text: "And the swarm row inverts the whole module: its risk is context **loss** rather than accumulation, so the strategy is about what to **include** rather than what to drop."
        }
      ]
    },
    { t: "h2", n: "05", id: "measure", text: "The measurement", sub: "The same for all of them" },
    {
      kind: "flow",
      title: "One check, whatever the pattern and whatever the strategy",
      caption: "13.3 measured a sliding window destroying **all five facts** of a conversation while reporting a healthy token count — and **no amount of tuning the window size finds them.** So **the fact-survival check is the one measurement this module insists on, and it is three lines of code. Everything else here — the triggers, the hierarchy, the compression ordering — is a choice you can revisit. This is the check that tells you whether the choice was wrong.**",
      cols: 3,
      nodes: [
        {
          id: "l",
          label: "List the facts the context must keep",
          sub: "before applying anything",
          tone: "good"
        },
        { id: "a", label: "Apply the strategy", sub: "any pattern, any strategy", tone: "good" },
        { id: "c", label: "Check which facts survive", sub: "three lines of code", tone: "good" },
        { id: "t", label: "A token count cannot say this", sub: "156 tokens, 0 of 5 facts", tone: "crit" },
        {
          id: "r",
          label: "Triggers and tiers are revisable",
          sub: "this is what says they were wrong",
          tone: "violet"
        }
      ],
      edges: [["l", "a"], ["a", "c"], ["c", "t"], ["t", "r"]],
      t: "diagram",
      id: "dg-13_6-05-4"
    },
    {
      t: "ol",
      items: ["List the facts the context must preserve.", "Apply the strategy.", "Check which facts survive."]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Whatever the pattern and whatever the strategy",
      body: [
        {
          t: "p",
          text: "13.3 measured a sliding window destroying **all five facts** of a conversation while reporting a healthy token count. A token count cannot tell you that a strategy removed the subject of the conversation, and no amount of tuning the window size finds it."
        },
        {
          t: "p",
          text: "So the fact-survival check is the one measurement this module insists on, and it is three lines of code. Everything else here — the triggers, the hierarchy, the compression ordering — is a choice you can revisit. This is the check that tells you whether the choice was wrong."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Match the strategy to the pattern",
      difficulty: "advanced",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Write a metric for duplicated tool calls and run it on an agent with and without a sliding window. Then write one context function per pattern, and compare their sizes."
        }
      ],
      requirements: [
        "Equal name **and** equal arguments count as a duplicate",
        "ReAct: calls stay, old results go",
        "Supervisor: the author of each output stays",
        "Worker: only the current step"
      ],
      hint: "`json.dumps(args, sort_keys=True)` makes two equal sets of arguments comparable.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# duplicated work as a metric, and one context policy per pattern
from collections import Counter

def duplicates(messages):
    seen = Counter(
        (c["name"], json.dumps(c["args"], sort_keys=True))
        for m in messages
        if m.type == "ai"
        for c in m.tool_calls
    )
    return {f"{name}{args}": n for (name, args), n in seen.items() if n > 1}

def react(messages):  # keep all calls, shorten old results
    last = [m for m in messages if m.type == "tool"][-1:]
    return [
        (
            m.model_copy(update={"content": "[read earlier]"})
            if m.type == "tool" and m not in last
            else m
        )
        for m in messages
    ]

def supervisor(messages):  # outputs with their author, without tool traffic
    return [
        m
        for m in messages
        if m.type == "human" or (m.type == "ai" and m.content and not m.tool_calls)
    ]

def worker(messages, step):  # plan and execute: only the step
    return [HumanMessage(step)]

def history(limit=None):
    model = FakeChatModel([agent_brain])
    mw = [window] if limit else []
    return create_agent(
        model,
        [lookup],
        middleware=[*mw, ModelCallLimitMiddleware(run_limit=10, exit_behavior="end")],
    ).invoke({"messages": [HumanMessage("Can order ORD-1 be refunded?")]})["messages"]

full, cut = history(), history(limit=4)
print("duplicates, full history:", duplicates(full))
print("duplicates, with window: ", duplicates(cut))
named = [
    *full[:-1],
    AIMessage("Refund approved.", name="research"),
    AIMessage("Draft ready.", name="writer"),
]
for name, context in (
    ("everything", named),
    ("react", react(named)),
    ("supervisor", supervisor(named)),
    ("worker", worker(named, "Check the stock.")),
):
    print(
        f"{name:11} {len(context):2} messages, {count_tokens_approximately(context):4} tokens, authors kept: {sorted({m.name for m in context if m.type == 'ai' and m.name})}"
    )`,
        out: `duplicates, full history: {}
duplicates, with window:  {'lookup{"what": "order"}': 4, 'lookup{"what": "customer"}': 3, 'lookup{"what": "policy"}': 3}
everything  11 messages,  552 tokens, authors kept: ['research', 'writer']
react       11 messages,  301 tokens, authors kept: ['research', 'writer']
supervisor   3 messages,   33 tokens, authors kept: ['research', 'writer']
worker       1 messages,    8 tokens, authors kept: []`,
        notes: [
          {
            t: "p",
            text: "A repeated call with equal arguments is a symptom that needs no labels. Alert on it."
          },
          { t: "p", text: "ReAct keeps its calls and its reasoning, and gives up old results." },
          { t: "p", text: "The supervisor needs outputs with their author, and no tool traffic." },
          { t: "p", text: "The worker of a plan needs one sentence. That pattern has no context problem." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the agent that kept calling the same tool",
      body: [
        {
          t: "p",
          text: "A ReAct agent with a ten-message sliding window starts looking up the same order three times in one request. The traces show each lookup returning identical data. The context never overflows and the token metrics look good."
        },
        {
          t: "p",
          text: "The window keeps the last ten messages, and the tool observations are far bulkier than the reasoning. So the `AIMessage` content explaining why the lookup was needed is evicted while the JSON it produced survives — and ReAct's whole mechanism is the model reading its own previous intent. Without it, the agent re-derives its plan each turn from the observations alone and arrives at the same next step."
        },
        {
          t: "p",
          text: "The fix is to compress the tool results rather than evict messages: they are the large part, they compress losslessly because their structure is known, and the saving is paid back on every later turn. Then summarise older reasoning with an instruction to preserve intent, and keep the last two or three turns verbatim. The detection worth having regardless is a duplicated-work metric — the same tool with the same arguments twice in one request is cheap to spot from traces and has a short list of causes."
        }
      ]
    }
  ],
  takeaways: [
    "**The strategies are not interchangeable across patterns**, because the patterns need different things.",
    "**ReAct needs the reasoning history** — the pattern is the model seeing its own previous intent (11.3).",
    "**So a sliding window on ReAct is actively wrong**: reasoning is not the bulky part, the JSON is.",
    "**The symptom is a repeated tool call**, which looks like a reasoning failure.",
    "**And 12.8's duplicated-work metric detects it** from traces.",
    "**ReAct's right strategy is compression first** (13.5), then a detailed summary, then recent turns.",
    "**Plan-and-execute has no context problem at all** — 11.6's workers get one step and no history.",
    "**So 13.1's quadratic growth does not apply** to them, only to the planner, which runs once.",
    "**And that advantage is the same mechanism as its limitation**: no history means no adaptation.",
    "**A supervisor needs worker outputs, not their reasoning** (12.2).",
    "**The `name` field is load-bearing there** — losing attribution makes the next decision worse.",
    "**The swarm inverts the module**: its risk is context loss, not accumulation.",
    "**So for a swarm the strategy is what to include**, not what to drop.",
    "**And one measurement covers all of them**: list the facts, apply the strategy, check which survive."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why is a sliding window actively wrong for a ReAct agent?",
        options: [
          "Windows break tool-call and result pairing",
          "It evicts the reasoning and keeps the JSON",
          "Trimmed histories cannot be checkpointed",
          "It changes the order of the messages"
        ],
        answer: 1,
        why: "ReAct's mechanism is the model reading what its previous turns intended, and a window treats that content as interchangeable with tool observations, which are usually far larger. So the pattern is removed and the loop remains — the agent re-derives its plan each turn from observations alone, and the symptom is calling the same tool with the same arguments twice."
      },
      {
        stem: "Why does plan-and-execute have no context problem?",
        options: [
          "Its planner summarises the task up front",
          "Workers get one step and no history",
          "Workers run in parallel, so contexts shrink",
          "The gather step discards worker contexts"
        ],
        answer: 1,
        why: "A constant per-worker prompt means conversation-length growth never reaches the workers; only the planner sees the whole task, and it runs once. That is a real advantage and it comes from the same property that makes workers unable to react to what earlier steps found — the limitation and the benefit are one mechanism seen twice."
      },
      {
        stem: "Why is the `name` field load-bearing when summarising a supervisor's history?",
        options: [
          "Message serialisation requires it",
          "Routing needs to know who said what",
          "Reducers key on it when merging",
          "It decides who receives the summary"
        ],
        answer: 1,
        why: "A supervisor's job is routing, and its input is what each worker produced. Strip the attribution and it can see the findings but not who found them, so it cannot tell which worker still has something to contribute. The summarisation prompt therefore has to preserve who produced each finding, not just the findings themselves."
      },
      {
        stem: "How is a swarm's context problem different from the others'?",
        options: [
          "More agents make the context grow faster",
          "Its risk is loss, so it is about inclusion",
          "Swarms cannot share a message history",
          "Handoffs reset the context automatically"
        ],
        answer: 1,
        why: "A swarm passes whatever the handoff was designed to pass, which is a deliberate payload rather than an accumulation. So nothing grows unmanageably; the failure is a receiving agent not being given what it needs — which inverts the module's framing from choosing what to drop to choosing what to include."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Pattern-specific context",
    questions: [
      {
        level: "advanced",
        q: "Does the right context strategy depend on the agent pattern?",
        strong: "A strong answer gives four different answers and one actively wrong pair.",
        answer: [
          {
            t: "p",
            text: "Yes, and there is one combination I would call actively wrong rather than merely suboptimal."
          },
          {
            t: "p",
            text: "A sliding window on a ReAct agent. ReAct's mechanism is the model seeing what its previous turns intended, and that reasoning lives in the assistant message content — which is not the bulky part. The tool observations are. So a window that keeps the last N messages evicts the reasoning and keeps the JSON, which removes the pattern and leaves the loop."
          },
          {
            t: "p",
            text: "The symptom is specific and I would look for it: an agent calling the same tool with the same arguments twice in one request, because it re-derives its intent each turn from the observations alone. It reads as a reasoning failure and it is a configuration failure."
          },
          {
            t: "p",
            text: "The others differ. A supervisor needs worker outputs but not their reasoning, and the name field is load-bearing there because it is deciding which worker to call next. A swarm's risk is context loss rather than accumulation, so its strategy is about what to include."
          },
          {
            t: "p",
            text: "And plan-and-execute has no context problem at all. Each worker gets one step and no history, so the prompt is constant and the quadratic growth never reaches them — which is an under-stated advantage that comes from the same property making workers unable to adapt."
          }
        ]
      },
      {
        level: "core",
        q: "What is the one thing you would always measure about a context strategy?",
        strong: "A strong answer names fact survival and why tokens are not enough.",
        answer: [
          {
            t: "p",
            text: "Fact survival. List the facts the context must preserve, apply the strategy, check which survive — three lines of code."
          },
          {
            t: "p",
            text: "The reason is that a token count cannot see the failure that matters. I measured a sliding window reporting 156 tokens against an original 489 — a healthy 68% saving — while having destroyed all five identifying facts of the conversation, including the order number the whole exchange was about."
          },
          {
            t: "p",
            text: "Nothing in the token metric distinguishes a 68% saving from a 68% information loss, and no amount of tuning the window size recovers it, because the facts were at the beginning and a window keeps the end."
          },
          {
            t: "p",
            text: "Everything else in context management is a choice I would be willing to revisit — the trigger threshold, whether to go hierarchical, the compression ordering. This is the check that tells me whether the choice was wrong, and it works the same way regardless of pattern or strategy."
          },
          {
            t: "p",
            text: "If the facts are not enumerable up front, the stronger version is to ask the original and the trimmed context the same question and compare the answers. That costs two model calls per test case and catches what a fact list misses, since the list only contains what I thought to write down."
          }
        ]
      },
      {
        level: "advanced",
        q: "An agent is calling the same tool twice with identical arguments. How would you diagnose it?",
        strong: "A strong answer suspects the context strategy before the prompt.",
        answer: [
          {
            t: "p",
            text: "I would suspect the context strategy before the prompt, because that symptom has a specific mechanical cause in a ReAct agent."
          },
          {
            t: "p",
            text: "ReAct works by the model reading what its previous turns intended, and that reasoning lives in the assistant message content. A sliding window keeps the last N messages and treats that content as interchangeable with tool observations — which are usually far bulkier. So the window evicts the reasoning and keeps the JSON, and the agent re-derives its plan each turn from the observations alone, arriving at the same next step."
          },
          {
            t: "p",
            text: "So the first thing I would check is whether any trimming is configured and what it kept. If reasoning content is being dropped, the behaviour is explained and no prompt change fixes it."
          },
          {
            t: "p",
            text: "The fix is to compress rather than evict. Tool results are the large part, they have a known structure so compressing them is a formatting function rather than a model call, and the saving is paid back on every later turn — I measured 80 tokens to 21, which is 590 over ten turns. Then summarise older reasoning with an instruction to preserve intent, and keep the last two or three turns verbatim."
          },
          {
            t: "p",
            text: "If there is no trimming, then it is a prompt or tool-description problem and I would look at whether two tools are indistinguishable, or whether the result is being returned in a form the model does not recognise as an answer."
          },
          {
            t: "p",
            text: "Either way I would add the detection permanently: the same tool with the same arguments twice in one request is cheap to spot from traces, it has a short list of causes, and it is otherwise invisible — the request succeeds, it just costs twice as much and takes twice as long."
          }
        ]
      }
    ]
  }
});
