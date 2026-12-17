EC.receiveLesson({
  id: "14.1",
  lede: "Nine surfaces, and the column that matters is not the cause — it is **whether anything tells you**. Measured: the model call, the graph looping and the process dying all **raise**. The state boundary, the sub-agent, retrieval, the context strategy and cost are all **silent**. That is **five of nine**, and the tool surface is split in two, which is the finding that reframes the module: the default `ToolNode` handler returns the **model's** mistakes to the model as a `ToolMessage` to fix, and **propagates the tool's own exceptions**, because the model can fix the first and cannot fix the second. So most agentic failure does not raise, and most of the work is detection you **build** rather than errors you catch.",
  objectives: [
    "Enumerate the nine failure surfaces of an agentic system",
    "Measure which surfaces raise and which are silent",
    "Explain the line the default tool error handler draws",
    "Give each surface a detection, containment and recovery column",
    "Say why a silent surface needs a mechanism you build"
  ],
  prerequisites: ["13.6", "12.8", "6.2"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "question",
      text: "The useful question",
      sub: "Not what broke — whether anything told you"
    },
    {
      kind: "flow",
      title: "A handler is for a failure you can see; a detector is something you can forget to write",
      caption: "**A failure you can see is a different engineering problem from one you cannot.** The first needs a handler and the framework usually hands you the exception. The second needs a **detector** — code somebody decides to write, which means it can simply not exist. **So the column worth having in a failure taxonomy is the signal, not the cause**, because the cause tells you what to build and the signal tells you whether you will ever get the chance.",
      cols: 3,
      nodes: [
        { id: "v", label: "A visible failure", sub: "an exception arrives", tone: "good" },
        { id: "h", label: "Needs a handler", sub: "the framework hands it to you", tone: "good" },
        { id: "s", label: "A silent failure", sub: "the run succeeds", tone: "crit" },
        { id: "d", label: "Needs a detector", sub: "which you write", tone: "crit" },
        { id: "f", label: "And can forget to write", sub: "so: classify by signal", tone: "violet" }
      ],
      edges: [["v", "h"], ["s", "d"], ["d", "f"]],
      t: "diagram",
      id: "dg-14_1-01-1"
    },
    {
      t: "p",
      text: "A failure you can see is a different engineering problem from one you cannot. The first needs a handler; the second needs a **detector**, which is something you write and can forget to write. So the column worth having in a failure taxonomy is the signal, not the cause."
    },
    { t: "h2", n: "02", id: "measured", text: "The measured table", sub: "Six surfaces, probed" },
    {
      kind: "matrix",
      title: "Five of nine surfaces are silent",
      caption: "The column that matters is not the cause — it is whether anything tells you. The three that raise are the easy ones. The tool surface is **both**, split by whose fault the failure is.",
      cols: ["the signal", "what you get"],
      rows: [
        "the model call",
        "a tool raising",
        "a tool called wrongly",
        "the state boundary",
        "the graph looping",
        "the process dying",
        "a sub-agent",
        "retrieval",
        "the context strategy",
        "cost"
      ],
      cells: [
        [{ text: "RAISES", tone: "good" }, "RuntimeError"],
        [{ text: "RAISES", tone: "good" }, "the tool’s own exception"],
        [{ text: "silent", tone: "warn" }, "ToolMessage status=error"],
        [{ text: "SILENT", tone: "crit" }, "the key is discarded"],
        [{ text: "RAISES", tone: "good" }, "GraphRecursionError"],
        [{ text: "RAISES", tone: "good" }, "the checkpoint survives"],
        [{ text: "SILENT", tone: "crit" }, "plausible nonsense"],
        [{ text: "SILENT", tone: "crit" }, "k docs, none relevant"],
        [{ text: "SILENT", tone: "crit" }, "a healthy token count"],
        [{ text: "SILENT", tone: "crit" }, "only the bill"]
      ],
      t: "diagram",
      id: "dg-14_1-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "What each one actually does (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode
from fake import FakeChatModel, ask, call

def probe(surface, f):
    try:
        print(f"{surface:24} silent  {f()}")
    except Exception as e:
        print(f"{surface:24} RAISES  {type(e).__name__}: {str(e).splitlines()[0][:50]}")

class S(TypedDict, total=False):
    known: str
    done: Annotated[list[str], operator.add]

@tool
def lookup(order_id: str) -> str:
    """Look up an order."""
    raise ValueError("order service unavailable")

def tool_run(**args):  # one ToolNode in a small graph
    g = (
        StateGraph(MessagesState)
        .add_node("tools", ToolNode([lookup]))
        .add_edge(START, "tools")
        .compile()
    )
    m = g.invoke({"messages": [ask(call("lookup", **args))]})["messages"][-1]
    return f"ToolMessage with status={m.status!r}"

def extra_key():
    g = (
        StateGraph(S)
        .add_node("n", lambda s: {"known": "x", "unknown": "lost"})
        .add_edge(START, "n")
        .compile()
    )
    return f"returned keys: {list(g.invoke({'known': ''}))}"

def looping():
    g = StateGraph(S).add_node("a", lambda s: {"done": ["a"]}).add_edge(START, "a")
    return (
        g.add_conditional_edges("a", lambda s: "a", ["a", END])
        .compile()
        .invoke({"done": []}, {"recursion_limit": 5})
    )

def crash(s):
    raise ConnectionError("connection reset")

saver, cfg = InMemorySaver(), {"configurable": {"thread_id": "1"}}
two = (
    StateGraph(S)
    .add_sequence([("a", lambda s: {"done": ["a"]}), ("b", crash)])
    .add_edge(START, "a")
    .compile(checkpointer=saver)
)

probe(
    "the model call",
    lambda: FakeChatModel([RuntimeError("503 overloaded")]).invoke("hi"),
)
probe("a tool raising", lambda: tool_run(order_id="ORD-1"))
probe("a tool called wrongly", lambda: tool_run(wrong_arg="x"))
probe("an undeclared state key", extra_key)
probe("the graph looping", looping)
probe("a node failing", lambda: two.invoke({"done": []}, cfg))
print(
    "what the checkpoint still knows: done =",
    two.get_state(cfg).values["done"],
    "next =",
    two.get_state(cfg).next,
)`,
      out: `the model call           RAISES  RuntimeError: 503 overloaded
a tool raising           RAISES  ValueError: order service unavailable
a tool called wrongly    silent  ToolMessage with status='error'
an undeclared state key  silent  returned keys: ['known', 'done']
the graph looping        RAISES  GraphRecursionError: Recursion limit of 5 reached without hitting a sto
a node failing           RAISES  ConnectionError: connection reset
what the checkpoint still knows: done = ['a'] next = ('b',)`,
      caption: "The tool row **splits in two**, which is the finding."
    },
    {
      t: "h2",
      n: "03",
      id: "toolline",
      text: "The line the tool handler draws",
      sub: "Whose fault is it"
    },
    {
      kind: "trace",
      title: "The same tool and the same ToolNode, split by whose mistake it was",
      caption: "The default handler is four lines and the policy is precise: **it returns the model's mistakes to the model — bad arguments, a missing field, an unknown tool name — because the model can read the error and fix the call. It propagates the tool's own exceptions, because the model cannot fix a dependency being down.** Which makes `handle_tool_errors=True` worse than it looks: **it erases the distinction, so an outage arrives as a request to “please fix your mistakes”, and the model obliges by calling again.**",
      left: "what went wrong",
      codeW: 170,
      vars: ["signal", "who can fix it"],
      steps: [
        { code: "the tool raises", state: ["RAISES ValueError", "not the model"], tone: "good" },
        {
          code: "bad arguments",
          state: ["silent: ToolMessage status=error", "the model"],
          changed: [0, 1],
          tone: "good",
          note: "'please fix and try again'"
        },
        {
          code: "handle_tool_errors=True",
          state: ["silent for both", "nobody"],
          changed: [0, 1],
          tone: "crit",
          note: "a loop that cannot succeed"
        }
      ],
      t: "diagram",
      id: "dg-14_1-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "The message the model gets, and what True changes (executed)",
      code: `def message(handle, **args):
    kw = {} if handle is None else {"handle_tool_errors": handle}
    g = (
        StateGraph(MessagesState)
        .add_node("tools", ToolNode([lookup], **kw))
        .add_edge(START, "tools")
        .compile()
    )
    return g.invoke({"messages": [ask(call("lookup", **args))]})["messages"][-1].content

print("wrong arguments:", message(None, wrong_arg="x"))
print("outage, True   :", message(True, order_id="ORD-1"))
print(
    "outage, handler:",
    message(
        lambda e: "The order system is down. Do not call it again. Tell the user.",
        order_id="ORD-1",
    ),
)`,
      out: `wrong arguments: Error invoking tool 'lookup' with kwargs {'wrong_arg': 'x'} with error:
 order_id: Field required
 Please fix the error and try again.
outage, True   : Error: ValueError('order service unavailable')
 Please fix your mistakes.
outage, handler: The order system is down. Do not call it again. Tell the user.`,
      caption: "With `True` an outage ends with *please fix your mistakes*, although the model made none. A handler can say what is really true."
    },
    {
      t: "callout",
      kind: "insight",
      title: "It is not “catch errors” or “do not catch errors”",
      body: [
        {
          t: "p",
          text: "It returns the **model's** mistakes to the model — bad arguments, a missing field, an unknown tool name — because the model can read the error and fix the call. And it **propagates the tool's own** exceptions, because the model cannot fix a dependency being down."
        },
        {
          t: "p",
          text: "Which makes `handle_tool_errors=True` a worse default than it looks: it erases the distinction, so an outage arrives at the model as a message to *“please fix your mistakes”*. The model obliges by calling the tool again, which is a loop that costs money and cannot succeed."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "silent",
      text: "The four surfaces no single call demonstrates",
      sub: "All silent"
    },
    {
      kind: "flow",
      title: "Four surfaces no single call can demonstrate, all silent",
      caption: "These cannot be shown by probing one call, because **in every case the run succeeds** — the supervisor treats nonsense as a result, the retriever returns its k documents, the token count looks healthy, and the request completes. **Each one needs a detector that does not exist until somebody writes it: a plausibility check, a relevance check, a fact-survival check, a cost cap.** And for cost, **the only signal is the bill.**",
      cols: 3,
      nodes: [
        {
          id: "s",
          label: "A sub-agent: plausible nonsense",
          sub: "12.8 - treated as a result",
          tone: "crit"
        },
        {
          id: "r",
          label: "Retrieval: k docs, none relevant",
          sub: "6.2 - failure looks like success",
          tone: "crit"
        },
        {
          id: "c",
          label: "Context: the subject dropped",
          sub: "13.3 - a healthy token count",
          tone: "crit"
        },
        {
          id: "o",
          label: "Cost: 40x what it should be",
          sub: "13.1 - the only signal is the bill",
          tone: "crit"
        },
        {
          id: "d",
          label: "Each needs a detector you write",
          sub: "the run succeeded in all four",
          tone: "violet"
        }
      ],
      edges: [["s", "d"], ["r", "d"], ["c", "d"], ["o", "d"]],
      t: "diagram",
      id: "dg-14_1-04-3"
    },
    {
      t: "dl",
      items: [
        [
          "**sub-agent**",
          "A worker returning plausible nonsense. No exception, and the supervisor treats it as a result (12.8)."
        ],
        [
          "**retrieval**",
          "A similarity search returns k documents whether or not any is relevant (6.2). Retrieval failure looks like retrieval success."
        ],
        [
          "**context**",
          "A trimming strategy dropping the subject of the conversation while the token count looks healthy (13.3)."
        ],
        [
          "**cost**",
          "A run that succeeds and costs 40× what it should. The only signal is the bill (13.1)."
        ]
      ]
    },
    {
      t: "code",
      lang: "text",
      title: "So, counting the nine",
      code: `RAISES   the model call, the graph looping, the process dying      3
SILENT   the state boundary, the sub-agent, retrieval, the
         context strategy, cost                                     5
BOTH     the tool, split by whose fault it is                       1`,
      caption: "**Five of nine** are silent and a sixth is half silent."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Which is the actual finding of this lesson",
      body: [
        {
          t: "p",
          text: "Most agentic failure does not raise. The surfaces that raise — the model call, the loop, the crash — are the **easy** ones: something tells you, and you write a handler. The other five produce a **wrong answer** rather than an error."
        },
        {
          t: "p",
          text: "So the instinct to start with try/except and retries covers three of nine surfaces. The remaining six need instruments, and an instrument you did not build does not fail — it is simply absent, which is why a checklist (14.10) is the only thing that catches a missing one."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "columns",
      text: "Three columns, not one",
      sub: "The shape of the rest of the module"
    },
    {
      kind: "layers",
      title: "Three columns, and only one of them changes what you know",
      caption: "**A surface with no detection column is a surface you will find out about from a user — and five of the nine start that way.** Which also says where to spend first: **containment and recovery are satisfying to build and they only help with failures you already know about. Detection is the one that changes what you know**, and for the silent surfaces it is the only column that exists at all until you build it.",
      items: [
        {
          label: "Detection: what tells you",
          sub: "a schema check, 13.3's fact check, a cost cap",
          tone: "violet",
          side: "you build it"
        },
        {
          label: "Containment: what stops it spreading",
          sub: "a timeout, a hop budget, a breaker",
          tone: "good",
          side: "14.2"
        },
        {
          label: "Recovery: what you do",
          sub: "retry, compensate, degrade, escalate",
          tone: "good",
          side: "14.2-14.6"
        },
        {
          label: "No detection column -> a user tells you",
          sub: "five of the nine surfaces",
          tone: "crit",
          side: "the finding"
        }
      ],
      t: "diagram",
      id: "dg-14_1-05-4"
    },
    {
      t: "dl",
      items: [
        [
          "**detection**",
          "What tells you. For the silent ones this is something you build — a schema check, a fact-survival check (13.3), a duplicated-work metric (12.8), a cost cap."
        ],
        [
          "**containment**",
          "What stops it spreading. A timeout, a hop budget, a recursion limit, a circuit breaker (14.2)."
        ],
        [
          "**recovery**",
          "What you do. Retry (14.2), compensate (14.4), degrade (14.5), or escalate (14.6)."
        ]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "A surface with no detection column",
      body: [
        {
          t: "p",
          text: "…is a surface you will find out about from a user. Five of the nine start that way, and that is the single most useful sentence in this module."
        },
        {
          t: "p",
          text: "It also tells you where to spend first. Containment and recovery are satisfying to build and they only help with failures you know about. Detection is the one that changes what you know."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Map the failure surfaces",
      difficulty: "core",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Write one detector for each silent surface: undeclared state keys, irrelevant retrieval, lost facts, repeated calls and cost. Then turn the first one into a wrapper that makes the failure loud."
        }
      ],
      requirements: [
        "Each detector returns the problem or `None`",
        "Five surfaces are covered",
        "The wrapper works for any node",
        "Show that a misspelled key now raises"
      ],
      hint: "The declared keys are in `S.__annotations__`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a detector for each silent surface; every check is a function that returns the
# problem or None
import json

ALLOWED = set(S.__annotations__)

def undeclared(update):
    extra = set(update) - ALLOWED
    return f"undeclared keys {sorted(extra)}" if extra else None

def irrelevant(scores, minimum=0.3):
    return (
        f"best score {max(scores):.2f} is below {minimum}"
        if max(scores) < minimum
        else None
    )

def lost_facts(before, after, facts):
    lost = [f for f in facts if f in before and f not in after]
    return f"context lost {lost}" if lost else None

def repeated(calls):
    keys = [json.dumps(c, sort_keys=True) for c in calls]
    return (
        f"{len(keys) - len(set(keys))} repeated tool calls"
        if len(keys) != len(set(keys))
        else None
    )

def over_budget(cost, limit):
    return f"cost {cost:.2f} of {limit:.2f}" if cost > limit else None

checks = {
    "state boundary": undeclared({"known": "x", "unkown": "typo"}),
    "retrieval": irrelevant([0.12, 0.11, 0.09]),
    "context": lost_facts(
        "refund ORD-4471", "the customer asks for a refund", ["ORD-4471"]
    ),
    "sub-agent": repeated([{"q": "refund"}, {"q": "refund"}, {"q": "policy"}]),
    "cost": over_budget(0.31, 0.05),
}
for surface, problem in checks.items():
    print(f"{surface:15} {problem or 'ok'}")

def strict(node):  # the first detector as a wrapper around any node
    def wrapped(s):
        update = node(s)
        if problem := undeclared(update):
            raise KeyError(problem)
        return update

    return wrapped

try:
    StateGraph(S).add_node("n", strict(lambda s: {"unkown": "x"})).add_edge(
        START, "n"
    ).compile().invoke({"known": ""})
except KeyError as e:
    print("now it raises:", e)`,
        out: `state boundary  undeclared keys ['unkown']
retrieval       best score 0.12 is below 0.3
context         context lost ['ORD-4471']
sub-agent       1 repeated tool calls
cost            cost 0.31 of 0.05
now it raises: "undeclared keys ['unkown']"`,
        notes: [
          {
            t: "p",
            text: "Every silent surface gets a check that returns a sentence. That sentence can go to a log, an alert or a test."
          },
          {
            t: "p",
            text: "`strict` turns a silent loss into an exception. Use it in development and in tests."
          },
          { t: "p", text: "The limits are examples. Measure the score limit on your own documents." },
          {
            t: "p",
            text: "A check that was never written does not fail. So keep the list of checks next to the list of surfaces."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the team that handled everything and saw nothing",
      body: [
        {
          t: "p",
          text: "A team hardens their agent: every node wrapped in try/except, retries on everything, `handle_tool_errors=True` so nothing escapes. Error rates go to near zero. Complaints about wrong answers go up."
        },
        {
          t: "p",
          text: "They covered the three surfaces that raise and made one of them worse. Turning every tool exception into a message for the model means an outage now reads to the agent as its own mistake, so it retries the call, gets the same error, and eventually answers around the missing data — a run that completes with a wrong answer instead of failing with a clear one."
        },
        {
          t: "p",
          text: "The five silent surfaces were untouched, because none of them produces an exception to catch: a retrieval returning irrelevant documents, a context strategy dropping the order number, a sub-agent returning plausible nonsense, an undeclared state key discarded, a run costing forty times what it should. The work those need is detection — a relevance check, a fact-survival check, a schema assertion, a cost cap — and the error rate going down was evidence of the handlers working, not of the system being correct."
        }
      ]
    }
  ],
  takeaways: [
    "**The useful column is whether anything tells you**, not what broke.",
    "**The model call, the graph looping and the process dying RAISE** — the easy ones.",
    "**The state boundary is silent**: an undeclared key is discarded without a word.",
    "**The tool surface splits in two**, by whose fault the failure is.",
    "**The default handler returns the model's mistakes to the model** as a ToolMessage to fix.",
    "**And propagates the tool's own exceptions**, because the model cannot fix an outage.",
    "**So `handle_tool_errors=True` is a worse default** — it makes an outage look like a fixable mistake.",
    "**Four more surfaces are silent**: the sub-agent, retrieval, the context strategy, and cost.",
    "**Five of nine are silent and a sixth is half silent.**",
    "**So try/except and retries cover three of nine surfaces.**",
    "**The silent ones produce a wrong answer rather than an error.**",
    "**Each surface needs detection, containment and recovery** — three columns.",
    "**Detection is the one you build**, and an instrument you did not build is simply absent.",
    "**A surface with no detection column is one you hear about from a user.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "The same tool raised a ValueError in one case and produced a ToolMessage in another. What distinguishes them?",
        options: [
          "Inside versus outside a graph",
          "Whose fault it was: model or tool",
          "Whether a retry policy was set",
          "Whether the failure was a timeout"
        ],
        answer: 1,
        why: "Bad arguments, a missing field or an unknown tool name come back as a ToolMessage with an error status, because the model can read that and fix the call. The tool's own exception propagates, because no amount of re-prompting fixes a dependency being down. The default is a judgement about recoverability, not a blanket catch-or-raise setting."
      },
      {
        stem: "Why is handle_tool_errors=True a worse default than it appears?",
        options: [
          "It swallows errors the retry policy needs",
          "Outages look like model mistakes to retry",
          "It strips the status field from ToolMessages",
          "It only catches ValueError in practice"
        ],
        answer: 1,
        why: "With everything converted to a message, a dependency being down arrives as 'Error: ... Please fix your mistakes', which the model cannot act on usefully. It retries the call, gets the same error, and may eventually answer around the missing data — a completed run with a wrong answer in place of a clear failure."
      },
      {
        stem: "Of the nine failure surfaces, how many are silent, and why does that matter most?",
        options: [
          "Three, the hardest ones to reproduce",
          "Five, and handling covers only the raisers",
          "Seven, and every one involves the model",
          "One, the state boundary between nodes"
        ],
        answer: 1,
        why: "The state boundary, the sub-agent, retrieval, the context strategy and cost all produce a wrong answer rather than an error, and the tool surface is split. So the instinct to start with exception handling addresses a third of the problem, and the remaining surfaces need instruments that are written deliberately or not at all."
      },
      {
        stem: "What does it mean for a surface to have no detection column?",
        options: [
          "It cannot fail in practice",
          "A user will be the one to tell you",
          "It needs a longer timeout",
          "The recursion limit contains it"
        ],
        answer: 1,
        why: "Containment and recovery only help with failures you know about. For a silent surface, the detector is something you write — a fact-survival check, a relevance assertion, a cost cap — and an instrument that was never built does not fail loudly, it is simply absent. That is why a checklist catches these and a test suite does not."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The failure surfaces",
    questions: [
      {
        level: "core",
        q: "What breaks in an agentic system?",
        strong: "A strong answer organises by signal, not by component.",
        answer: [
          {
            t: "p",
            text: "I would organise it by whether anything tells you, because that decides what kind of work each one needs."
          },
          {
            t: "p",
            text: "Three surfaces raise: the model call, the graph looping, and the process dying. Those are the easy ones — you catch them, retry them, resume them. I have measured all three and they produce a RuntimeError, a GraphRecursionError, and a surviving checkpoint respectively."
          },
          {
            t: "p",
            text: "Five are silent and produce a wrong answer instead of an error: an undeclared state key discarded without a word, a sub-agent returning plausible nonsense, a retrieval returning k documents when none is relevant, a context strategy dropping the subject of the conversation, and a run that succeeds while costing forty times what it should."
          },
          {
            t: "p",
            text: "And the tool surface is split, which I think is the most useful thing to know. LangGraph's default handler returns the model's own mistakes — bad arguments, an unknown tool name — to the model as a message to fix, and propagates the tool's own exceptions. Because the model can fix the first and cannot fix the second."
          },
          {
            t: "p",
            text: "So the practical consequence is that try/except and retries cover a third of the surface area. The rest needs detection you build, which is why I would want a checklist rather than a test suite — a test cannot fail for a check nobody wrote."
          }
        ]
      },
      {
        level: "advanced",
        q: "Where would you spend your first week hardening an agent?",
        strong: "A strong answer prioritises detection over recovery.",
        answer: [
          {
            t: "p",
            text: "On detection, not on recovery — because recovery only helps with failures I already know about, and most of the surface is silent."
          },
          {
            t: "p",
            text: "Concretely, four checks that each take under an hour. Does retrieval filter on permission before similarity or after. Is there an idempotency key on anything with an effect, and is it in graph state, where it does not work. What is the retry predicate, because the default is a deny list that retries an AttributeError and does not retry a TimeoutError. And list the facts one real conversation contains, apply the context strategy, and count the survivors."
          },
          {
            t: "p",
            text: "That last one is three lines of code and nobody runs it. I have measured a sliding window destroying all five identifying facts of a conversation while reporting a healthy token count."
          },
          {
            t: "p",
            text: "Then the metrics that need no labels: duplicate tool calls, cost per run, turn count as a distribution, and the firing rate of every fallback branch. All of those come from traces and each one catches a failure class that produces no exception."
          },
          {
            t: "p",
            text: "What I would deliberately not do first is wrap everything in try/except and turn on blanket tool error handling. That covers the three surfaces that already told me about themselves, and the blanket handler actively makes one worse by presenting an outage to the model as its own mistake."
          }
        ]
      },
      {
        level: "advanced",
        q: "A stakeholder asks why the error rate is near zero but users report wrong answers. How do you explain it?",
        strong: "A strong answer separates error rate from correctness with the surface count.",
        answer: [
          {
            t: "p",
            text: "That the error rate measures three of nine failure surfaces, and the complaints are coming from the other six."
          },
          {
            t: "p",
            text: "I would put it concretely. The failures that raise are the model call, the graph looping and the process dying — those are what an error rate counts, and a near-zero rate means the handlers for them are working."
          },
          {
            t: "p",
            text: "The ones producing wrong answers do not raise at all. A retrieval that returns k documents when none is relevant. A context strategy that dropped the order number. A sub-agent returning plausible nonsense that the supervisor treats as a result. A state key the schema does not declare, discarded silently. And a run that succeeds while costing forty times what it should."
          },
          {
            t: "p",
            text: "There is also a case where hardening made it worse. If tool errors are all being converted to messages for the model, a dependency outage arrives as 'please fix your mistakes' — so the agent retries, cannot succeed, and eventually answers around the missing data. That converts a clear failure into a completed run with a wrong answer, and it improves the error rate while doing it."
          },
          {
            t: "p",
            text: "So the thing I would propose is not better error handling but detection: a fact-survival check on the context strategy, a relevance assertion on retrieval, a schema assertion on state writes, a duplicated-work metric, and a cost cap. Each of those catches a class that no exception reports."
          }
        ]
      }
    ]
  }
});
