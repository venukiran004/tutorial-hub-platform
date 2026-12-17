EC.receiveLesson({
  id: "1.1",
  lede: "LangChain is not a library of language-model features. It is **one interface** — four methods that every prompt, model, parser, retriever and tool in the ecosystem agrees to implement — plus everything that becomes possible once they all agree. Counting the alternative makes the case better than any description: five kinds of component against four providers is **20 adapters** to write and keep working, and the same system behind one interface is **9 things**. This lesson builds that interface by hand in twenty lines, watches a new component type compose with everything already written without touching any of it, and then checks the hand-built version against the real `RunnableSequence`.",
  objectives: [
    "State the four methods the Runnable protocol requires and why uniformity is the point",
    "Count the adapters a system needs with and without a common interface",
    "Implement a composable protocol from scratch, including the pipe operator",
    "Explain why a new component type composes without changing the composition code",
    "Recognise the same shape in LangChain's own RunnableSequence"
  ],
  prerequisites: ["genai:1.9"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "problem",
      text: "The problem, counted",
      sub: "Why an interface and not a feature library"
    },
    {
      t: "p",
      text: "Every description of LangChain starts with what it contains — chat models, prompt templates, parsers, retrievers, agents. That list is the least interesting thing about it, because any of those is a weekend's work on its own. What is hard is making them compose, and composition is an interface problem."
    },
    {
      t: "p",
      text: "Consider the system without one. You have five kinds of component and four providers. A prompt builder has to emit whatever shape the provider wants. A parser has to read whatever shape it returns. A retriever has to embed with whichever embedding API you are on. Each pairing is a piece of code someone maintains."
    },
    {
      t: "viz",
      title: "Twenty adapters, or nine things",
      caption: "The quantity on the left is quadratic in what you add. The quantity on the right is linear.",
      svg: "<svg viewBox=\"0 0 760 310\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"Adapter count with and without a common interface\"><text x=\"12\" y=\"18\" class=\"s-label\">WITHOUT A COMMON INTERFACE — every pair is code</text><g><rect x=\"12\" y=\"30\" width=\"86\" height=\"22\" rx=\"3\" fill=\"var(--violet)\" opacity=\"0.2\" stroke=\"var(--violet)\"/><text x=\"55\" y=\"45\" class=\"s-sub\" text-anchor=\"middle\">prompt</text><rect x=\"12\" y=\"56\" width=\"86\" height=\"22\" rx=\"3\" fill=\"var(--violet)\" opacity=\"0.2\" stroke=\"var(--violet)\"/><text x=\"55\" y=\"71\" class=\"s-sub\" text-anchor=\"middle\">model</text><rect x=\"12\" y=\"82\" width=\"86\" height=\"22\" rx=\"3\" fill=\"var(--violet)\" opacity=\"0.2\" stroke=\"var(--violet)\"/><text x=\"55\" y=\"97\" class=\"s-sub\" text-anchor=\"middle\">parser</text><rect x=\"12\" y=\"108\" width=\"86\" height=\"22\" rx=\"3\" fill=\"var(--violet)\" opacity=\"0.2\" stroke=\"var(--violet)\"/><text x=\"55\" y=\"123\" class=\"s-sub\" text-anchor=\"middle\">retriever</text><rect x=\"12\" y=\"134\" width=\"86\" height=\"22\" rx=\"3\" fill=\"var(--violet)\" opacity=\"0.2\" stroke=\"var(--violet)\"/><text x=\"55\" y=\"149\" class=\"s-sub\" text-anchor=\"middle\">tool</text></g><g><rect x=\"252\" y=\"30\" width=\"86\" height=\"22\" rx=\"3\" fill=\"var(--accent)\" opacity=\"0.2\" stroke=\"var(--accent)\"/><text x=\"295\" y=\"45\" class=\"s-sub\" text-anchor=\"middle\">openai</text><rect x=\"252\" y=\"56\" width=\"86\" height=\"22\" rx=\"3\" fill=\"var(--accent)\" opacity=\"0.2\" stroke=\"var(--accent)\"/><text x=\"295\" y=\"71\" class=\"s-sub\" text-anchor=\"middle\">anthropic</text><rect x=\"252\" y=\"82\" width=\"86\" height=\"22\" rx=\"3\" fill=\"var(--accent)\" opacity=\"0.2\" stroke=\"var(--accent)\"/><text x=\"295\" y=\"97\" class=\"s-sub\" text-anchor=\"middle\">cohere</text><rect x=\"252\" y=\"108\" width=\"86\" height=\"22\" rx=\"3\" fill=\"var(--accent)\" opacity=\"0.2\" stroke=\"var(--accent)\"/><text x=\"295\" y=\"123\" class=\"s-sub\" text-anchor=\"middle\">local</text></g><g stroke=\"var(--crit)\" opacity=\"0.30\"><line x1=\"98\" y1=\"41\" x2=\"252\" y2=\"41\"/><line x1=\"98\" y1=\"41\" x2=\"252\" y2=\"67\"/><line x1=\"98\" y1=\"41\" x2=\"252\" y2=\"93\"/><line x1=\"98\" y1=\"41\" x2=\"252\" y2=\"119\"/><line x1=\"98\" y1=\"67\" x2=\"252\" y2=\"41\"/><line x1=\"98\" y1=\"67\" x2=\"252\" y2=\"67\"/><line x1=\"98\" y1=\"67\" x2=\"252\" y2=\"93\"/><line x1=\"98\" y1=\"67\" x2=\"252\" y2=\"119\"/><line x1=\"98\" y1=\"93\" x2=\"252\" y2=\"41\"/><line x1=\"98\" y1=\"93\" x2=\"252\" y2=\"67\"/><line x1=\"98\" y1=\"93\" x2=\"252\" y2=\"93\"/><line x1=\"98\" y1=\"93\" x2=\"252\" y2=\"119\"/><line x1=\"98\" y1=\"119\" x2=\"252\" y2=\"41\"/><line x1=\"98\" y1=\"119\" x2=\"252\" y2=\"67\"/><line x1=\"98\" y1=\"119\" x2=\"252\" y2=\"93\"/><line x1=\"98\" y1=\"119\" x2=\"252\" y2=\"119\"/><line x1=\"98\" y1=\"145\" x2=\"252\" y2=\"41\"/><line x1=\"98\" y1=\"145\" x2=\"252\" y2=\"67\"/><line x1=\"98\" y1=\"145\" x2=\"252\" y2=\"93\"/><line x1=\"98\" y1=\"145\" x2=\"252\" y2=\"119\"/></g><text x=\"175\" y=\"176\" class=\"s-mono\" text-anchor=\"middle\" fill=\"var(--crit)\">20 adapters</text><line x1=\"400\" y1=\"20\" x2=\"400\" y2=\"190\" class=\"s-stroke\" opacity=\"0.4\"/><text x=\"432\" y=\"18\" class=\"s-label\">WITH ONE — each side meets the interface</text><rect x=\"432\" y=\"30\" width=\"86\" height=\"126\" rx=\"4\" fill=\"var(--violet)\" opacity=\"0.15\" stroke=\"var(--violet)\"/><text x=\"475\" y=\"98\" class=\"s-sub\" text-anchor=\"middle\">5 steps</text><rect x=\"562\" y=\"30\" width=\"56\" height=\"126\" rx=\"4\" fill=\"var(--good)\" opacity=\"0.22\" stroke=\"var(--good)\"/><text x=\"590\" y=\"88\" class=\"s-sub\" text-anchor=\"middle\" transform=\"rotate(-90 590 93)\">Runnable</text><rect x=\"662\" y=\"30\" width=\"86\" height=\"126\" rx=\"4\" fill=\"var(--accent)\" opacity=\"0.15\" stroke=\"var(--accent)\"/><text x=\"705\" y=\"98\" class=\"s-sub\" text-anchor=\"middle\">4 providers</text><line x1=\"518\" y1=\"93\" x2=\"558\" y2=\"93\" class=\"s-stroke\"/><line x1=\"618\" y1=\"93\" x2=\"658\" y2=\"93\" class=\"s-stroke\"/><text x=\"590\" y=\"176\" class=\"s-mono\" text-anchor=\"middle\" fill=\"var(--good)\">9 things</text><text x=\"12\" y=\"214\" class=\"s-sub\">add a provider: 5 new adapters on the left, 1 on the right.</text><text x=\"12\" y=\"232\" class=\"s-sub\">add a component type: 4 new adapters on the left, 1 on the right.</text><text x=\"12\" y=\"262\" class=\"s-sub\">the left grows as steps x providers. the right grows as steps + providers.</text><text x=\"12\" y=\"280\" class=\"s-sub\">that difference is the entire argument for the Runnable protocol, and it is</text><text x=\"12\" y=\"298\" class=\"s-sub\">also the whole of what you are buying when you take the dependency.</text></svg>"
    },
    {
      t: "callout",
      kind: "insight",
      title: "The interface is the product",
      body: [
        {
          t: "p",
          text: "It is worth being blunt about this because it changes how you evaluate the library. If you need one model, one prompt shape and one output format, the interface is overhead and you should not import it — 1.8 makes that argument properly."
        },
        {
          t: "p",
          text: "If you need to swap a provider, run two in parallel, fall back from one to another, stream through a parser, or hand the whole thing to a graph that will retry parts of it, then every one of those is a thing you get *because* the pieces are uniform, and writing them yourself means rebuilding the uniformity first."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "protocol",
      text: "The protocol, by hand",
      sub: "Twenty lines, and the pipe is six of them"
    },
    {
      kind: "flow",
      title: "One method and one operator is the whole protocol",
      caption: "The fastest way to understand what the framework is doing is to write the part that matters, and it is smaller than it looks. **A protocol needs one method; composition needs one operator.** Define `invoke` on a base class and `__or__` to return a sequence that calls each member's `invoke` in turn, and `prompt | model | parser` already works. Everything else in this course is built on those two lines.",
      cols: 3,
      nodes: [
        { id: "i", label: "One method: invoke", sub: "input in, output out", tone: "violet" },
        { id: "o", label: "One operator: __or__", sub: "returns a sequence", tone: "violet" },
        {
          id: "s",
          label: "The sequence calls each in turn",
          sub: "passing output to input",
          tone: "accent"
        },
        { id: "p", label: "prompt | model | parser", sub: "works already", tone: "good" },
        {
          id: "e",
          label: "And everything else builds on it",
          sub: "the rest of this course",
          tone: "teal"
        }
      ],
      edges: [["i", "s"], ["o", "s"], ["s", "p"], ["p", "e"]],
      t: "diagram",
      id: "dg-1_1-02-0"
    },
    {
      t: "p",
      text: "The fastest way to understand what LangChain is doing is to write the part that matters. A protocol needs one method; composition needs one operator."
    },
    {
      t: "code",
      lang: "python",
      title: "A composable protocol from scratch (executed)",
      code: `class Runnable:
    """One method, and an operator that composes two of them."""
    def invoke(self, x):
        raise NotImplementedError
    def __or__(self, other):
        return Sequence(self, other)

class Sequence(Runnable):
    def __init__(self, first, second):
        self.first, self.second = first, second
    def invoke(self, x):
        return self.second.invoke(self.first.invoke(x))
    def __repr__(self):
        return "%r | %r" % (self.first, self.second)

class Lambda(Runnable):
    def __init__(self, fn, name=None):
        self.fn, self.name = fn, name or getattr(fn, "__name__", "fn")
    def invoke(self, x):
        return self.fn(x)
    def __repr__(self):
        return self.name

# three components that know nothing about each other
prompt = Lambda(lambda d: "Q: %s\\nA:" % d["q"], "prompt")
model  = Lambda(lambda s: "  " + s.upper() + "  (scripted)", "model")
parser = Lambda(lambda s: s.strip(), "parser")

chain = prompt | model | parser
print(chain)
print(repr(chain.invoke({"q": "what is a runnable?"})))`,
      out: `prompt | model | parser
'Q: WHAT IS A RUNNABLE?\\nA:  (scripted)'`,
      caption: "`__or__` is the pipe. `Sequence.invoke` is the composition. Everything else is detail."
    },
    {
      t: "callout",
      kind: "mental",
      title: "Mental model: the pipe is an operator, not magic",
      body: [
        {
          t: "p",
          text: "`a | b` is `a.__or__(b)`, and in LangChain that returns a `RunnableSequence` holding `[a, b]`. The chain you write is a **data structure built at import time**, not a function that runs when you build it. That is why you can print it, inspect its steps, draw it, and attach configuration to it before any call happens."
        },
        {
          t: "p",
          text: "The practical consequence shows up the first time a chain fails: the error comes from a step inside a sequence, and knowing the sequence is an object with a `.steps` list is what makes the traceback readable."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "payoff",
      text: "What uniformity buys",
      sub: "A new component type that composes with code written before it"
    },
    {
      kind: "flow",
      title: "The test of an interface: add a type nobody anticipated",
      caption: "Add a component the original author never planned for — a retry wrapper — and see how much existing code has to change. **The answer is none.** `Retry` wraps anything and is wrapped by anything, because the only thing it needs to know about its neighbours is that they have `invoke`. That is the whole payoff, and it is why `with_retry`, `with_fallbacks` and `with_config` can ship as methods on the base class: **each one is just a wrapper that satisfies the same protocol.**",
      cols: 3,
      nodes: [
        { id: "n", label: "A type nobody anticipated", sub: "a retry wrapper", tone: "accent" },
        { id: "k", label: "It only needs one fact", sub: "its neighbours have invoke", tone: "violet" },
        { id: "c", label: "No existing code changes", sub: "prompt | Retry(flaky) | parser", tone: "good" },
        {
          id: "w",
          label: "So wrappers can be base-class methods",
          sub: "with_retry, with_fallbacks, with_config",
          tone: "good"
        },
        { id: "d", label: "A dozen features, one mechanism", sub: "which is the payoff", tone: "teal" }
      ],
      edges: [["n", "k"], ["k", "c"], ["c", "w"], ["w", "d"]],
      t: "diagram",
      id: "dg-1_1-03-1"
    },
    {
      t: "p",
      text: "Here is the test that shows whether an interface is doing real work. Add a component type the original author never anticipated — a retry wrapper — and see how much existing code has to change."
    },
    {
      t: "code",
      lang: "python",
      title: "Adding a retry wrapper (executed)",
      code: `class Retry(Runnable):
    def __init__(self, inner, times=2):
        self.inner, self.times = inner, times
    def invoke(self, x):
        last = None
        for i in range(self.times):
            try:
                return self.inner.invoke(x)
            except Exception as e:
                last = e
        raise last
    def __repr__(self):
        return "Retry(%r)" % self.inner

flaky_state = {"n": 0}
def flaky(s):
    flaky_state["n"] += 1
    if flaky_state["n"] < 2:
        raise RuntimeError("provider 503")
    return s + " [ok on attempt %d]" % flaky_state["n"]

chain2 = prompt | Retry(Lambda(flaky, "flaky")) | parser
print(chain2)
print(repr(chain2.invoke({"q": "resilient?"})))`,
      out: `prompt | Retry(flaky) | parser
'Q: resilient?\\nA: [ok on attempt 2]'`,
      caption: "Zero changes to Runnable, Sequence, Lambda or any existing component."
    },
    {
      t: "p",
      text: "`Retry` wraps anything and is wrapped by anything, because the only thing it needs to know about its neighbours is that they have `invoke`. That is the whole payoff, and it is why LangChain can ship `with_retry`, `with_fallbacks`, `with_config` and a dozen others as methods on the base class — each one is a wrapper that satisfies the same interface it consumes."
    },
    {
      t: "callout",
      kind: "good",
      title: "This is why `with_retry` exists at all",
      body: [
        {
          t: "p",
          text: "In a library without a uniform interface, retry logic has to be written once per component type, because retrying a model call and retrying a retriever call would be different code touching different objects."
        },
        {
          t: "p",
          text: "In this one, `with_retry()` is defined once on `Runnable` and works on a model, a parser, a retriever, a tool, a whole chain, or a chain of chains. 2.6 uses it on several of those; it is the same method every time."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "real",
      text: "The same shape, in the library",
      sub: "What the real protocol adds to the hand-built one"
    },
    {
      kind: "flow",
      title: "Six methods rather than one, and the idea is unchanged",
      caption: "The library's contract is the hand-built one plus five more methods, and **each addition is a capability the uniformity makes free rather than a new concept.** `batch` is many inputs with bounded concurrency; `stream` is incremental output *through the whole chain*, not just the model; the `a`-prefixed half is async; and `with_config` attaches callbacks, tags and runtime values per call. Anything implementing them composes with anything else that does.",
      cols: 3,
      nodes: [
        { id: "i", label: "invoke", sub: "the same as the hand-built one", tone: "accent" },
        { id: "b", label: "batch", sub: "many inputs, bounded concurrency", tone: "good" },
        { id: "s", label: "stream", sub: "incremental through the WHOLE chain", tone: "good" },
        {
          id: "a",
          label: "ainvoke / abatch / astream",
          sub: "the async half of every method",
          tone: "good"
        },
        { id: "c", label: "with_config", sub: "callbacks, tags, runtime values", tone: "good" },
        { id: "u", label: "Still one idea", sub: "implement them, and you compose", tone: "teal" }
      ],
      edges: [["i", "b"], ["b", "s"], ["s", "a"], ["a", "c"], ["c", "u"]],
      t: "diagram",
      id: "dg-1_1-04-2"
    },
    {
      t: "code",
      lang: "python",
      title: "The hand-built chain, rebuilt with LangChain (executed)",
      code: `from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from fake import FakeChatModel        # the scripted model this course uses

real = (ChatPromptTemplate.from_messages([("human", "Q: {q}\\nA:")])
        | FakeChatModel(script=["A runnable is anything with invoke."])
        | StrOutputParser())

print(type(real).__name__)
print([type(s).__name__ for s in real.steps])
print(repr(real.invoke({"q": "what is a runnable?"})))`,
      out: `RunnableSequence
['ChatPromptTemplate', 'FakeChatModel', 'StrOutputParser']
'A runnable is anything with invoke.'`,
      caption: "A sequence holding a list of steps — the same structure, with more methods on the contract."
    },
    {
      t: "table",
      head: ["Hand-built", "LangChain", "What it adds"],
      rows: [
        ["`invoke`", "`invoke`", "the same"],
        ["—", "`batch`", "many inputs with bounded concurrency"],
        ["—", "`stream`", "incremental output through the whole chain"],
        ["—", "`ainvoke` / `abatch` / `astream`", "the async half of every method"],
        ["—", "`with_config`", "callbacks, tags and runtime values attached per call"],
        ["`__or__`", "`__or__`", "the same, returning a RunnableSequence"]
      ]
    },
    {
      t: "p",
      text: "Six methods rather than one, but the idea is unchanged: anything that implements them composes with anything else that implements them. 2.1 goes through the contract method by method; everything between here and there is about what you can build on top of it."
    },
    {
      t: "callout",
      kind: "note",
      title: "About the model in these examples",
      body: [
        {
          t: "p",
          text: "`FakeChatModel` is a `BaseChatModel` subclass that returns a scripted list of responses and records every prompt it was given. It is used throughout this course so that every chain, graph and retriever here can actually be executed and its real output shown, with no API key."
        },
        {
          t: "p",
          text: "Nothing else is faked. The prompt templating, the parsing, the composition, the streaming, the state machine and the tool protocol are all the real library doing real work — only the token generation is scripted. 1.2 builds the model and says exactly where the boundary is."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "And a message is not only text (executed)",
      code: `import base64
from langchain_core.messages import HumanMessage

b64 = base64.b64encode(b"...the bytes of a file...").decode()
receipt = HumanMessage(
    content=[
        {"type": "text", "text": "What is the charge on this receipt?"},
        {"type": "image", "base64": b64, "mime_type": "image/png"},
    ]
)
voice = HumanMessage(
    content=[{"type": "audio", "base64": b64, "mime_type": "audio/wav"}]
)

for m in (HumanMessage("only text"), receipt, voice):
    print(
        type(m.content).__name__,
        [block["type"] for block in m.content_blocks],
        "| text:",
        repr(m.text),
    )`,
      out: `str ['text'] | text: 'only text'
list ['text', 'image'] | text: 'What is the charge on this receipt?'
list ['audio'] | text: ''`,
      caption: "`content` is a string **or** a list of typed blocks — same message class. These are LangChain's standard blocks; the integration package translates them into the format of its provider. `content_blocks` reads both forms in the same way."
    },
    {
      t: "p",
      text: "Which is the interface argument holding up under a load it was not designed for: adding images did not add a message type, a model class or a method — `content` simply became a list of blocks, and everything downstream that treats a message as opaque kept working. What does **not** survive is anything that assumed `content` was a string: a prompt template that formats it, a trimmer that measures its length, a logger that prints it. So the cost of the generalisation is paid by the code that looked inside."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Importing the framework to call one model",
      body: [
        {
          t: "p",
          text: "The common first move is to adopt LangChain for a single prompt-and-response feature because it is the standard library for LLM work. That buys an install closure and a layer of indirection, and none of the uniformity that justifies it, because there is nothing yet to be uniform across."
        },
        {
          t: "p",
          text: "The interface pays when there are several providers, several component kinds, or behaviour you want once for all of them — retries, fallbacks, streaming, tracing. Lesson 1.8 has the test; apply it before the import, not after."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build the protocol, then break it",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Add a component to the hand-written protocol that sends one input to several branches and collects a dictionary. Use it in the middle of a chain. Then compose something that does not keep the contract, and look at **when** it fails."
        }
      ],
      requirements: [
        "No change to `Runnable`, `Sequence` or `Lambda`",
        "A branch may be a chain itself",
        "The number of adapters with and without an interface",
        "A component without `invoke`, and its error"
      ],
      hint: "The branches are runnables too, so the new class only calls `invoke` on each of them.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a protocol of twenty lines, a new kind of component, and the point where it breaks
class Parallel(Runnable):
    """Sends one input to several runnables. Nobody planned for it, and it fits."""

    def __init__(self, **branches):
        self.branches = branches

    def invoke(self, x):
        return {k: r.invoke(x) for k, r in self.branches.items()}

    def __repr__(self):
        return "Parallel(%s)" % ", ".join(self.branches)

shout, count = Lambda(str.upper, "shout"), Lambda(len, "count")
c = (
    Lambda(str.strip, "strip")
    | Parallel(loud=shout | Lambda(lambda s: s + "!", "excl"), size=count)
    | Lambda(lambda d: f"{d['loud']} ({d['size']})", "join")
)
print(c)
print(c.invoke("  hello "))

providers, kinds = 4, 5
print(
    "adapters without an interface:",
    providers * kinds,
    "| implementations with one:",
    providers + kinds,
)

class NotARunnable:
    def call(self, x):
        return x

try:
    (shout | NotARunnable()).invoke("x")
except AttributeError as e:
    print("broken contract:", e)`,
        out: `strip | Parallel(loud, size) | join
HELLO! (5)
adapters without an interface: 20 | implementations with one: 9
broken contract: 'NotARunnable' object has no attribute 'invoke'`,
        notes: [
          { t: "p", text: "`Parallel` was written last and needed no change in any other class." },
          {
            t: "p",
            text: "Everything that has `invoke` can be composed. That single agreement replaces twenty adapters."
          },
          {
            t: "p",
            text: "The error appears only when the chain runs. The real library checks at the pipe, when the chain is built."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: “why are we importing a framework for three API calls?”",
      body: [
        {
          t: "p",
          text: "A reviewer pushes back on adding LangChain to a service that makes three model calls in sequence. The objection is fair and deserves a real answer rather than a defensive one."
        },
        {
          t: "p",
          text: "The honest answer is a question: are any of these going to happen? A second provider for failover. Streaming the output to a UI. Running two of the three calls concurrently. Retrying the middle one. Swapping the model per customer. If none of them are, three SDK calls and a `try` block is genuinely the better code, and 1.8 says so in detail."
        },
        {
          t: "p",
          text: "If several of them are, then each one is something you would otherwise write against three different call sites, and you would be reinventing the uniformity before you could write the feature. The cost of the dependency is real — an abstraction to learn, a version to track, indirection in the traceback — and it should be paid for a reason that can be named, not because it is what examples use."
        }
      ]
    }
  ],
  takeaways: [
    "**LangChain's product is one interface**, not a collection of LLM features — every prompt, model, parser, retriever and tool implements the same contract.",
    "**Five component types against four providers is 20 adapters without an interface and 9 things with one**, and the gap is quadratic against linear.",
    "**Marginal cost is the sharper figure**: one new provider is 5 adapters against 1; one new component type is 4 against 1.",
    "**The protocol needs one method and one operator** — `invoke`, and `__or__` returning a composite that is itself a Runnable.",
    "**`a | b` is `a.__or__(b)`** and returns a data structure, so a chain can be printed, inspected and configured before it is ever called.",
    "**A new component type composes with code written before it**, because the composite only requires that both sides have `invoke`.",
    "**That is why `with_retry` and `with_fallbacks` are methods on the base class** rather than per-component features — they are wrappers satisfying the interface they consume.",
    "**The real contract has six methods**: invoke, batch, stream and the async form of each, plus `with_config` for per-call values.",
    "**`RunnableSequence` has the same shape as the hand-built one** — a list of steps — which is what makes an error inside a chain readable.",
    "**Take the dependency for a nameable reason**: failover, streaming, concurrency, retries or per-customer swaps. For three straight-line calls, the SDK is better code."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A system has 5 component types and 4 providers. What does a common interface change?",
        options: [
          "Nothing structural; it only trims boilerplate",
          "20 adapters become 9: growth turns linear",
          "It removes all provider-specific code",
          "It speeds up runtime by skipping adapters"
        ],
        answer: 1,
        why: "Without an interface every component-provider pair is code someone maintains, so the count is the product: 20. With one, each side only has to satisfy the interface, so the count is the sum: 9. The marginal figures make it sharper — one new provider costs 5 adapters against 1, and one new component type costs 4 against 1. Provider-specific code still exists; it just exists once per provider instead of once per pair."
      },
      {
        stem: "What does `prompt | model | parser` actually evaluate to before anything is invoked?",
        options: [
          "A function that will execute the three steps when called",
          "A RunnableSequence object holding the steps as a list",
          "A generator that yields each step's output in turn",
          "Nothing — the pipe is evaluated lazily at invoke time"
        ],
        answer: 1,
        why: "`|` is `__or__`, and it returns a composite object holding its steps. The chain is a data structure built when the expression is evaluated, not a deferred function call — which is why you can print it, read `.steps`, draw it and attach configuration before any execution. It is also what makes a failure inside a chain legible, since the traceback points at a step within a known sequence."
      },
      {
        stem: "A `Retry` wrapper is added to the hand-built protocol. How much existing code must change?",
        options: [
          "Sequence must learn about retryable components",
          "None: composites only need `invoke` on each side",
          "Lambda must change to propagate exceptions",
          "Every component needs a retry-aware variant"
        ],
        answer: 1,
        why: "`Retry` implements the interface and consumes the interface, so it wraps anything and is wrapped by anything without the composition machinery knowing it exists. That is the test of whether an interface is load-bearing, and it is the direct reason LangChain can ship `with_retry`, `with_fallbacks` and `with_config` once on the base class instead of once per component type."
      },
      {
        stem: "When is importing LangChain the wrong call for a service making three sequential model calls?",
        options: [
          "Always: three calls never justify a framework",
          "When no failover, streaming or retries are needed",
          "When the team is unfamiliar with LCEL syntax",
          "When latency matters, given abstraction overhead"
        ],
        answer: 1,
        why: "The dependency buys composition, so it is worth paying for when you need the things composition makes cheap — a second provider, streaming to a UI, concurrent calls, a retry on one step, a model that varies per customer. With none of those, three SDK calls and a `try` block is better code, because you are paying an abstraction, a version and traceback indirection for uniformity you never use."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "What LangChain is for",
    questions: [
      {
        level: "core",
        q: "What problem does LangChain actually solve?",
        strong: "A strong answer is about the interface, not the feature list.",
        answer: [
          {
            t: "p",
            text: "It is one interface, and everything that becomes possible once every component implements it. The feature list — prompt templates, parsers, retrievers, agents — is the least interesting part, because any one of those is a weekend's work. What is hard is making them compose."
          },
          {
            t: "p",
            text: "The counting argument is the clearest version. Five kinds of component against four providers, with no common interface, is twenty adapters: every component has to know how to talk to every provider. Behind one interface it is nine implementations, because each side only has to satisfy the contract. And the marginal cost is the part that actually bites — adding a provider is five new adapters or one, and adding a component type is four or one. You are choosing between quadratic and linear maintenance."
          },
          {
            t: "p",
            text: "The protocol itself is small. One method, `invoke`, and an operator that composes two things that have it. I would say that `a | b` is just `a.__or__(b)` returning a composite object — which is worth knowing because it means a chain is a data structure you can print and inspect, not a deferred function."
          },
          {
            t: "p",
            text: "The payoff is that a component type nobody anticipated composes with everything already written. That is why `with_retry` and `with_fallbacks` are methods on the base class rather than per-component features: each is a wrapper that satisfies the interface it consumes, so it works on a model, a parser, a retriever or a whole chain without caring which."
          }
        ]
      },
      {
        level: "core",
        q: "When would you not use it?",
        strong: "A strong answer names the conditions rather than hedging.",
        answer: [
          {
            t: "p",
            text: "When I do not need composition. The concrete test I would apply is a list: do I need a second provider for failover, streaming to a UI, two calls running concurrently, a retry on one step, or a model that varies per customer? If the answer to all of those is no, then three SDK calls and a try block is better code and I would write that."
          },
          {
            t: "p",
            text: "The costs are real and worth stating rather than waving away. An abstraction the team has to learn, a dependency whose release cadence you now track, and indirection in the traceback — a failure inside a chain is a failure inside a step inside a sequence, and that is genuinely harder to read than a stack trace through your own three functions."
          },
          {
            t: "p",
            text: "What I would push back on is the reverse mistake, which is more common: writing the three calls by hand and then adding failover, then streaming, then a retry. Each of those is cheap once the components are uniform and expensive when they are not, so by the third one you have rebuilt the uniformity badly and now maintain it yourself."
          },
          {
            t: "p",
            text: "So the decision is not about size. A three-call service that needs failover and streaming is a better fit than a twenty-call pipeline that is strictly sequential and will never change provider."
          }
        ]
      },
      {
        level: "advanced",
        q: "Why can LangChain offer retries and fallbacks as methods on every component?",
        strong: "A strong answer explains that the wrapper satisfies the interface it consumes.",
        answer: [
          {
            t: "p",
            text: "Because a retry wrapper takes something with `invoke` and is itself something with `invoke`. It consumes the interface and satisfies it, so it can sit anywhere in a chain, wrap anything, and be wrapped by anything, without the composition machinery knowing it exists."
          },
          {
            t: "p",
            text: "In a library without that uniformity, retry logic has to be written per component type — retrying a model call touches a different object with a different call shape than retrying a retriever, so you get `retry_model`, `retry_retriever` and so on, each maintained separately and each slightly different."
          },
          {
            t: "p",
            text: "I demonstrated this to myself by adding a `Retry` class to a hand-written twenty-line protocol. It composed with three components written before it and required zero changes to the base class, the sequence or any component. That is the test for whether an interface is load-bearing or decorative."
          },
          {
            t: "p",
            text: "The same reasoning explains the rest of the method set — `with_fallbacks`, `with_config`, `with_structured_output`, `bind` — and it is why they can be defined once on `Runnable`. The one caveat worth knowing is that the order you compose them in matters, because wrapping a retry in a fallback behaves differently from the reverse. That is specific enough that 4.6 spends a lesson on it."
          }
        ]
      }
    ]
  }
});
