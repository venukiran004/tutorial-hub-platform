EC.receiveLesson({
  id: "2.1",
  lede: "The Runnable protocol is six methods and a handful of composition helpers, and the property that matters is not the list — it is that **a chain satisfies the same interface as its parts**. A `RunnableSequence` has `invoke`, `batch`, `stream`, `with_retry` and `configurable_fields` exactly as a model does, which is what lets a chain be a step inside another chain. The protocol is closed under composition. This lesson checks that claim on five different kinds of object, then implements `invoke` on a new class and watches batching, streaming and piping arrive without being written.",
  objectives: [
    "List the six protocol methods and the composition helpers on every Runnable",
    "Verify that a chain exposes the same interface as its steps",
    "Explain what closure under composition buys",
    "Implement a Runnable and confirm what the base class derives",
    "Distinguish .map() from .batch()"
  ],
  prerequisites: ["1.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "six",
      text: "Six methods, on everything",
      sub: "Including the chain itself"
    },
    {
      kind: "matrix",
      title: "The composite satisfies the same interface as its parts",
      caption: "This is the property that matters, not the method list. A three-step chain is a Runnable, so it pipes into another chain, retries as a unit and configures as a unit — composition is **closed**, which is what makes the operators worth having.",
      cols: ["a chat model", "a 3-step chain"],
      rows: ["invoke", "batch", "stream", "with_retry", "with_fallbacks", "configurable_fields"],
      cells: [[true, true], [true, true], [true, true], [true, true], [true, true], [true, true]],
      t: "diagram",
      id: "dg-2_1-01-0"
    },
    { t: "p", text: "The contract is small: three ways to call a Runnable, each with an async twin." },
    {
      t: "table",
      head: ["Method", "What it does", "Returns"],
      rows: [
        ["`invoke(input)`", "run once, synchronously", "one output"],
        ["`ainvoke(input)`", "run once, asynchronously", "an awaitable output"],
        [
          "`batch([i1, i2, ...])`",
          "run many inputs concurrently on a thread pool",
          "a list, in input order"
        ],
        ["`abatch([...])`", "the async form of batch", "an awaitable list"],
        ["`stream(input)`", "yield output incrementally", "a generator of chunks"],
        ["`astream(input)`", "the async form of stream", "an async generator"]
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The same six, checked on five kinds of object (executed)",
      code: `from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import Runnable, RunnableLambda
from fake import FakeChatModel

prompt, model = ChatPromptTemplate.from_template("{q}"), FakeChatModel(["answer"])
METHODS = ("invoke", "batch", "stream", "ainvoke", "abatch", "astream")
objects = {
    "ChatPromptTemplate": prompt,
    "FakeChatModel": model,
    "StrOutputParser": StrOutputParser(),
    "RunnableLambda": RunnableLambda(str),
    "a whole chain": prompt | model | StrOutputParser(),
}
for name, o in objects.items():
    print(
        f"{name:19}",
        (
            "has all six"
            if all(callable(getattr(o, m, None)) for m in METHODS)
            else "INCOMPLETE"
        ),
        "| with_retry:",
        hasattr(o, "with_retry"),
    )`,
      out: `ChatPromptTemplate  has all six | with_retry: True
FakeChatModel       has all six | with_retry: True
StrOutputParser     has all six | with_retry: True
RunnableLambda      has all six | with_retry: True
a whole chain       has all six | with_retry: True`,
      caption: "The last row is the one that matters."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Closed under composition",
      body: [
        {
          t: "p",
          text: "A chain is not a different kind of thing from its steps. `prompt | model | parser` produces an object with exactly the interface that `prompt` has, which means it can be a step in a larger chain, be given `.with_retry()`, be streamed, or be handed to a graph as a node."
        },
        {
          t: "p",
          text: "That closure is what makes composition scale. Without it you would have components and chains as separate concepts, with an adapter between them — and 1.1's counting argument would apply all over again at the next level up."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "helpers",
      text: "The composition helpers",
      sub: "Defined once, inherited by everything"
    },
    {
      kind: "flow",
      title: "Seven helpers, defined once, working on anything",
      caption: "Each of these is defined **once on the base class** and works on a prompt, a model, a parser, a retriever or a whole chain. That is the closure property from 1.1 cashed out: 2.6 uses two of them on a chain, 2.9 uses the last two, and **none of those lessons needs a component-specific variant.** The grouping is worth seeing — three change behaviour on failure or configuration, two change what the call looks like, and `.map()` changes the shape of the input.",
      cols: 3,
      nodes: [
        { id: "p", label: "r1 | r2", sub: "builds a RunnableSequence", tone: "violet" },
        {
          id: "c",
          label: "with_config, with_retry, with_fallbacks",
          sub: "behaviour on failure and in traces",
          tone: "accent"
        },
        { id: "b", label: "bind, configurable_fields", sub: "what the call looks like", tone: "accent" },
        { id: "m", label: "map", sub: "changes the input's shape to a list", tone: "good" },
        {
          id: "o",
          label: "All defined once, on the base class",
          sub: "so all seven work on all of it",
          tone: "teal"
        }
      ],
      edges: [["p", "o"], ["c", "o"], ["b", "o"], ["m", "o"]],
      t: "diagram",
      id: "dg-2_1-02-1"
    },
    {
      t: "table",
      head: ["Helper", "Purpose"],
      rows: [
        ["`r1 | r2`", "pipe — feed the output of one into the next, building a RunnableSequence"],
        ["`.with_config(...)`", "attach tags, metadata, callbacks or a run name"],
        ["`.with_retry(...)`", "retry on exceptions"],
        ["`.with_fallbacks([...])`", "try backups if this one raises"],
        ["`.bind(**kwargs)`", "pre-fill call arguments, e.g. `model.bind(stop=[\"\\n\"])`"],
        ["`.map()`", "apply this Runnable to each item of a list input"],
        ["`.configurable_fields(...)`", "expose a value for runtime override"]
      ]
    },
    {
      t: "p",
      text: "Each of these is defined once on the base class and works on a prompt, a model, a parser, a retriever or a whole chain. 2.6 uses two of them on a chain, 2.9 uses the last two, and none of those lessons needs a component-specific variant."
    },
    { t: "h2", n: "03", id: "implement", text: "Implement one method", sub: "And the rest arrives" },
    {
      kind: "trace",
      title: "One method written, four available — and stream is honest about it",
      caption: "Define `invoke` and `batch`, `stream` and the pipe all work. **But `stream` yields a single chunk, because the base class cannot invent incrementality that `invoke` does not have** — which is the right behaviour rather than a shortcoming: the method **exists**, so the component composes into a streaming chain without special-casing, and it degrades to one chunk rather than raising. Implementing a real `stream` is how you get genuine chunks.",
      left: "method",
      codeW: 130,
      vars: ["result", "written?"],
      steps: [
        { code: "invoke", state: ["'HI!'", "yes - by you"], tone: "violet" },
        { code: "batch", state: ["['A!', 'B!']", "inherited"], tone: "good" },
        {
          code: "stream",
          state: ["['HI!']", "inherited"],
          changed: [0],
          tone: "warn",
          note: "one chunk, honestly"
        },
        { code: "piped", state: ["!IH", "inherited"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-2_1-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A Runnable in four lines (executed)",
      code: `class Shout(Runnable):
    def invoke(self, input, config=None, **kw):
        return str(input).upper() + "!"

s = Shout()
print(s.invoke("hi"))
print(s.batch(["a", "b"]))
print([c for c in s.stream("hi")])
print((s | RunnableLambda(lambda t: t[::-1])).invoke("hi"))`,
      out: `HI!
['A!', 'B!']
['HI!']
!IH`,
      caption: "`batch` and `stream` were never written."
    },
    {
      t: "p",
      text: "Streaming yields a single chunk, because the base class cannot invent incrementality that `invoke` does not have. Implementing a real `stream` is how you get genuine chunks — the scripted model in 1.2 does exactly that — but the method exists either way, so the component composes into a streaming chain without special-casing."
    },
    { t: "h2", n: "04", id: "map", text: "map is not batch", sub: "A common and quiet confusion" },
    {
      kind: "flow",
      title: "map is a step you compose; batch is a method you call",
      caption: "The distinction is easy to blur and decides where each one can appear. **`.map()` returns a Runnable whose input is a list**, so it composes: `retriever | summarise.map() | join` is a valid pipeline. **`.batch()` is a method you call** — there is nowhere in a pipe expression to put it. So: **map when the list is flowing through the chain, batch when you have many separate inputs to run.**",
      cols: 3,
      nodes: [
        { id: "m", label: ".map()", sub: "returns a Runnable", tone: "violet" },
        { id: "c", label: "So it composes", sub: "retriever | summarise.map() | join", tone: "good" },
        { id: "b", label: ".batch()", sub: "is a method you call", tone: "accent" },
        { id: "n", label: "Nowhere to put it in a pipe", sub: "it is not a step", tone: "warn" },
        {
          id: "r",
          label: "map: the list is flowing through",
          sub: "batch: you have many inputs",
          tone: "teal"
        }
      ],
      edges: [["m", "c"], ["b", "n"], ["c", "r"], ["n", "r"]],
      t: "diagram",
      id: "dg-2_1-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Two different things (executed)",
      code: `upper = RunnableLambda(str.upper)
print(upper.map().invoke(["a", "b", "c"]), "one call, the input is a list")
print(upper.batch(["a", "b", "c"]), "three calls, at the same time")
print(
    (RunnableLambda(str.split) | upper.map() | "-".join).invoke(
        "only map fits into a chain"
    )
)`,
      out: `['A', 'B', 'C'] one call, the input is a list
['A', 'B', 'C'] three calls, at the same time
ONLY-MAP-FITS-INTO-A-CHAIN`,
      caption: "Identical results, different things entirely."
    },
    {
      t: "p",
      text: "`.map()` returns a **Runnable whose input is a list**, so it composes into a chain: `retriever | summarise.map() | join` is a valid pipeline. `.batch()` is a **method you call**, not a step you compose. Reach for map when the list is flowing through the chain, and batch when you have many separate inputs to run."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Implementing invoke and expecting batch to be parallel",
      body: [
        {
          t: "p",
          text: "A custom Runnable that implements only `invoke` gets a `batch` for free, and the free one runs your `invoke` in a thread pool. If `invoke` is CPU-bound Python, or calls a client that is not thread-safe, `batch` is no faster than a loop — or it fails intermittently under load."
        },
        {
          t: "p",
          text: "Override `batch` (and `abatch`) when the underlying service has a real batch endpoint, and test `batch` on its own rather than assuming it inherits the behaviour you want."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Check the protocol on five objects",
      difficulty: "core",
      minutes: 22,
      body: [
        {
          t: "p",
          text: "Write one component with only `invoke` and one that also implements `transform`, and compare their streams at the end of a chain. Then find out how `batch` runs your `invoke`."
        }
      ],
      requirements: [
        "The six methods exist on your component",
        "The stream is not collected",
        "The number of threads that `batch` used"
      ],
      hint: "`transform` receives an iterator of chunks and yields chunks.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# one step that forwards a stream, and what batch does with slow code
import threading, time

class Exclaim(Runnable):
    def invoke(self, input, config=None, **kw):
        return input + "!"

    def transform(
        self, input, config=None, **kw
    ):  # streaming input in, streaming output out
        for piece in input:
            yield piece
        yield "!"

    def stream(self, input, config=None, **kw):
        yield from self.transform(iter([input]), config)

chain = prompt | FakeChatModel(["one two three"]) | StrOutputParser()

class Plain(Runnable):
    def invoke(self, input, config=None, **kw):
        return input + "!"

print("only invoke:   ", list((chain | Plain()).stream({"q": "x"})))
print("with transform:", list((chain | Exclaim()).stream({"q": "x"})))

threads = set()

def slow(x):
    threads.add(threading.get_ident())
    time.sleep(0.05)
    return x

start = time.perf_counter()
RunnableLambda(slow).batch(range(4))
print(
    "four calls that wait:",
    "concurrent" if time.perf_counter() - start < 0.15 else "serial",
    "in",
    len(threads),
    "threads",
)
assert all(hasattr(Exclaim(), m) for m in METHODS)`,
        out: `only invoke:    ['one two three!']
with transform: ['one ', 'two ', 'three', '!']
four calls that wait: concurrent in 4 threads`,
        notes: [
          {
            t: "p",
            text: "A step with only `invoke` collects the stream. With `transform` the pieces pass through."
          },
          {
            t: "p",
            text: "`batch` uses threads. That helps code that waits, and it does not help code that calculates."
          },
          {
            t: "p",
            text: "The last line checks the contract. Keep such a test next to every custom component."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the step that cannot be retried",
      body: [
        {
          t: "p",
          text: "A pipeline calls a model, parses, then posts to an internal service through a hand-written function. The model call has `with_retry`; the post does not, because the function is not a Runnable — it is called inside a lambda."
        },
        {
          t: "p",
          text: "The fix is to make it one. Wrapping the function in `RunnableLambda` costs nothing and immediately makes `with_retry`, `with_fallbacks`, `with_config` and tracing available on it, because those are defined on the base class rather than on models. The protocol is not something you satisfy to be allowed into a chain; it is what makes the chain's features apply to you."
        },
        {
          t: "p",
          text: "That is the practical reading of closure under composition: anything outside the protocol is excluded from everything the protocol provides, and the cost of joining is usually one wrapper."
        }
      ]
    }
  ],
  takeaways: [
    "**Six methods**: invoke, batch, stream and the async form of each.",
    "**A chain exposes the same interface as its steps** — the protocol is closed under composition.",
    "**That closure is what lets a chain be nested, retried, streamed or used as a graph node** without an adapter.",
    "**The composition helpers are inherited too**: with_config, with_retry, with_fallbacks, bind, map, configurable_fields.",
    "**They are defined once on Runnable**, which is why they apply to a whole chain and not just to models.",
    "**Implementing `invoke` yields batch, stream and piping** without writing them.",
    "**Derived streaming emits one chunk**, because the base class cannot invent incrementality — implement `stream` for real chunks.",
    "**`.map()` is a Runnable whose input is a list**; `.batch()` is a method you call.",
    "**map composes into a chain, batch does not** — the test is whether the list is flowing through or in your hand.",
    "**Anything outside the protocol is excluded from everything the protocol provides**, and joining usually costs one `RunnableLambda`."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does it matter that a RunnableSequence exposes the same six methods as its steps?",
        options: [
          "It does not; chains are only ever invoked",
          "The protocol is closed under composition",
          "It lets LangChain type-check between steps",
          "Batching a chain beats batching its parts"
        ],
        answer: 1,
        why: "A chain is not a different kind of object from its parts, so it can be piped into another chain, given with_retry, streamed, or handed to a graph as a node. Without that closure you would have components and chains as separate concepts with an adapter between them, and 1.1's counting argument would reappear one level up. Note it does not give type checking — 1.7 showed LCEL has none."
      },
      {
        stem: "You implement only `invoke` on a Runnable subclass and call `.stream()`. What happens?",
        options: [
          "AttributeError — stream must be implemented separately",
          "It yields a single chunk containing the whole output",
          "It raises NotImplementedError at call time",
          "It yields one chunk per word, split automatically"
        ],
        answer: 1,
        why: "The base class derives stream from invoke, so the method exists and works — it just cannot manufacture incrementality that invoke does not have, so there is exactly one chunk. That is enough for the component to drop into a streaming chain without special-casing, and implementing `stream` yourself is how you get genuine chunks, which is what the scripted chat model does."
      },
      {
        stem: "When would you use `.map()` rather than `.batch()`?",
        options: [
          "When the inputs arrive asynchronously",
          "Inside a chain: map is a composable Runnable",
          "When order matters, which batch does not keep",
          "Never; they are aliases and map is older"
        ],
        answer: 1,
        why: "`.map()` returns a Runnable whose input is a list, so `retriever | summarise.map() | join` is a valid pipeline step. `.batch()` is something you call on a Runnable with many separate inputs and cannot appear inside a pipe. Both return results in order; the distinction is whether the list is flowing through the chain or sitting in your hand."
      },
      {
        stem: "A hand-written function in the middle of a pipeline cannot be given `with_retry`. Why, and what is the fix?",
        options: [
          "Retries only suit model calls; use try/except",
          "It is not a Runnable; wrap it in RunnableLambda",
          "It must first be declared idempotent to retry",
          "It must be registered in the chain's config"
        ],
        answer: 1,
        why: "with_retry, with_fallbacks, with_config and tracing are defined on Runnable, so anything outside the protocol is excluded from all of them. RunnableLambda costs nothing and brings the function inside, at which point every helper applies. That is the practical reading of closure under composition: the protocol is not a hurdle to clear, it is what makes the framework's features apply to your code."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The Runnable protocol",
    questions: [
      {
        level: "core",
        q: "What is the Runnable interface?",
        strong: "A strong answer names the methods and then the closure property.",
        answer: [
          {
            t: "p",
            text: "Six methods: invoke, batch and stream, each with an async twin. Plus a set of composition helpers defined on the same base class — with_config, with_retry, with_fallbacks, bind, map, configurable_fields."
          },
          {
            t: "p",
            text: "The property I would actually lead with is that a chain satisfies the same interface as its parts. prompt-pipe-model-pipe-parser produces an object with exactly the interface prompt had, so it can be nested in a bigger chain, given a retry policy, streamed, or dropped into a graph as a node. The protocol is closed under composition."
          },
          {
            t: "p",
            text: "That closure is what makes it scale. Without it you would have components and chains as two different concepts with an adapter between them, and the whole combinatorial problem the interface was supposed to solve would come back one level up."
          },
          {
            t: "p",
            text: "The other thing worth knowing is how little it costs to join. Implement invoke and the base class derives batch, streaming and piping. The derived stream emits one chunk rather than many, because it cannot invent incrementality that invoke does not have, but the method is there so the component composes into a streaming chain without anyone special-casing it."
          }
        ]
      },
      {
        level: "core",
        q: "What is the difference between .map() and .batch()?",
        strong: "A strong answer is about composability, not performance.",
        answer: [
          {
            t: "p",
            text: "map returns a Runnable whose input is a list. batch is a method you call on a Runnable with many separate inputs. They produce the same results on the same data, which is why they get confused."
          },
          {
            t: "p",
            text: "The difference that matters is composability. Because map returns a Runnable, it can sit inside a pipe — retriever, then summarise-dot-map, then join, is a valid chain. batch cannot appear in a pipe at all; it is how you call the finished thing."
          },
          {
            t: "p",
            text: "So the test I use is where the list is. If the list is flowing through the pipeline, because an earlier step produced it, I want map. If I am holding a list of independent inputs and want to run the pipeline over all of them, I want batch."
          },
          {
            t: "p",
            text: "One practical note: batch takes max_concurrency in its config, which is how you stay inside a rate limit. map does not have an equivalent dial in the same place, so for a large list arriving mid-chain I would think about whether the fan-out is bounded before using it."
          }
        ]
      },
      {
        level: "advanced",
        q: "Why can with_retry be applied to a whole chain and not just a model?",
        strong: "A strong answer connects it to where the method is defined.",
        answer: [
          {
            t: "p",
            text: "Because with_retry is defined on Runnable, not on BaseChatModel, and a chain is a Runnable. So is a parser, a retriever, a lambda and a subgraph. The method does not know or care what it is wrapping — it needs something with invoke, and it returns something with invoke."
          },
          {
            t: "p",
            text: "That is the same reason I can add a Retry class to a twenty-line hand-written protocol and have it compose with components written before it. The wrapper consumes the interface and satisfies it."
          },
          {
            t: "p",
            text: "It also means the retry granularity is a design decision rather than a constraint. Wrapping the model retries just the model call; wrapping the whole chain re-runs the prompt formatting and the parsing too, which is usually wasteful and occasionally what you want — if the parse is what failed, retrying only the model gets you the same text again."
          },
          {
            t: "p",
            text: "The thing I would flag is that the composition order has real consequences. Putting a retry inside a fallback and a fallback inside a retry read almost identically and behave very differently, which is specific enough that I would want it measured rather than reasoned about."
          }
        ]
      }
    ]
  }
});
