EC.receiveLesson({
  id: "2.4",
  lede: "The most common frustration in LCEL is that **a step eats its input**. Pipe a dict into a prompt, a model and a parser, and what comes out is a string — the original text is gone, and anything downstream that needed it cannot have it. Two primitives fix this and they are not interchangeable. `RunnablePassthrough` forwards the input unchanged, which is what you want inside a fan-out. **`RunnablePassthrough.assign` adds a key and keeps everything else**, which is what you want nine times out of ten, because it never drops what was already there — and assigns chain, so a second assign can read the key the first one added.",
  objectives: [
    "Recognise the shape of the problem a pipeline step creates",
    "Use RunnablePassthrough to keep the input alongside a computed value",
    "Use .assign to add a key without losing the rest",
    "Chain assigns so later ones see earlier keys",
    "Pick the right primitive from the four plumbing shapes"
  ],
  prerequisites: ["2.3"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "problem",
      text: "The step that eats its input",
      sub: "Where everyone hits this"
    },
    {
      kind: "compare",
      title: "Two primitives, and they are not interchangeable",
      caption: "The common frustration is a step eating its input: pipe a dict through a prompt, a model and a parser and what comes out is a string, so anything downstream that needed the original cannot have it.",
      columns: [
        {
          title: "RunnablePassthrough",
          tone: "accent",
          items: [
            "forwards its input unchanged",
            "used as a branch of a parallel, to keep the original alongside a computed value",
            "{“q”: passthrough, “docs”: retriever}",
            "the input survives the step"
          ]
        },
        {
          title: "RunnableAssign",
          tone: "good",
          items: [
            "adds keys to the dict it receives",
            "the input must BE a dict — it merges rather than replaces",
            "passthrough.assign(docs=retriever)",
            "the dict grows as it flows"
          ]
        }
      ],
      t: "diagram",
      id: "dg-2_4-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The original is gone (executed)",
      code: `from operator import itemgetter
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import (
    RunnableLambda,
    RunnableParallel,
    RunnablePassthrough,
)
from fake import FakeChatModel

naive = (
    ChatPromptTemplate.from_template("Summarise: {text}")
    | FakeChatModel(["a summary"])
    | StrOutputParser()
)
print(repr(naive.invoke({"text": "long doc"})))`,
      out: "'a summary'",
      caption: "A dict went in; a string came out. The document is no longer available."
    },
    {
      t: "p",
      text: "This is correct behaviour — a pipeline step transforms its input into its output. It becomes a problem the moment a later step needs something an earlier step consumed: citing the source alongside the summary, scoring the answer against the question, logging the input with the result."
    },
    {
      t: "h2",
      n: "02",
      id: "passthrough",
      text: "RunnablePassthrough",
      sub: "Forward the input unchanged"
    },
    {
      kind: "flow",
      title: "Useless alone, load-bearing inside a fan-out",
      caption: "`RunnablePassthrough` is an identity Runnable — **on its own it is useless.** Inside a fan-out it is **how you make the input survive a branch that transforms it**: one branch produces a summary and the passthrough branch preserves the original, so the next step can see both. That is exactly the role it plays in the standard RAG chain, where the retriever branch produces context and the passthrough branch preserves the question.",
      cols: 3,
      nodes: [
        { id: "i", label: "The input", sub: "{'text': 'long doc'}", tone: "accent" },
        { id: "s", label: "Branch 1: summarise", sub: "transforms it", tone: "violet" },
        { id: "p", label: "Branch 2: RunnablePassthrough", sub: "identity - preserves it", tone: "violet" },
        { id: "b", label: "The next step sees both", sub: "summary and original", tone: "good" },
        {
          id: "r",
          label: "Which is the RAG chain exactly",
          sub: "context, and the question",
          tone: "teal"
        }
      ],
      edges: [["i", "s"], ["i", "p"], ["s", "b"], ["p", "b"], ["b", "r"]],
      t: "diagram",
      id: "dg-2_4-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Compute and keep (executed)",
      code: `print(
    RunnableParallel(summary=naive, original=RunnablePassthrough()).invoke(
        {"text": "long doc"}
    )
)`,
      out: "{'summary': 'a summary', 'original': {'text': 'long doc'}}",
      caption: "One branch computes, the other forwards. Both are available downstream."
    },
    {
      t: "p",
      text: "`RunnablePassthrough` is an identity Runnable. On its own it is useless; inside a fan-out it is how you make the input survive a branch that transforms it. This is exactly the role it plays in the standard RAG chain, where the retriever branch produces context and the passthrough branch preserves the question."
    },
    {
      t: "h2",
      n: "03",
      id: "assign",
      text: ".assign is the one you want",
      sub: "Add a key, keep the rest"
    },
    {
      kind: "trace",
      title: ".assign reads like a sequence of let bindings",
      caption: "`RunnablePassthrough.assign(k=fn)` **adds a key and keeps everything else** — which is the difference between it and a plain fan-out, where you have to name every key you want to survive. That compositionality is what makes it the backbone of real chains: **each step adds one derived value and nothing has to be threaded through by hand**, so a chain of five assigns reads like five `let` bindings rather than five dict reconstructions.",
      left: "stage",
      codeW: 150,
      vars: ["the dict"],
      steps: [
        { code: "before", state: ["{'text': 'a b c'}"], tone: "accent" },
        {
          code: "after .assign(word_count=fn)",
          state: ["{'text': 'a b c', 'word_count': 3}"],
          changed: [0],
          tone: "good",
          note: "nothing threaded by hand"
        }
      ],
      t: "diagram",
      id: "dg-2_4-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Enriching a dict (executed)",
      code: `words = RunnablePassthrough.assign(word_count=lambda x: len(x["text"].split()))
print(words.invoke({"text": "a b c"}))`,
      out: "{'text': 'a b c', 'word_count': 3}",
      caption: "The original key survived. That is the whole difference from a plain fan-out."
    },
    {
      t: "callout",
      kind: "good",
      title: "Nine times out of ten, reach for assign",
      body: [
        {
          t: "p",
          text: "A `RunnableParallel` builds a **new** dict from the keys you name, so anything you forget to carry is lost. `.assign` starts from the input and adds, so forgetting is impossible — which makes it the safer default and the one that survives a later edit when somebody adds a key upstream."
        },
        {
          t: "p",
          text: "Use a bare `RunnableParallel` when you genuinely want a new shape, and `.assign` when you want the existing shape plus something."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Assigns chain, and later ones see earlier keys (executed)",
      code: `print(
    (words | RunnablePassthrough.assign(is_long=lambda x: x["word_count"] > 2)).invoke(
        {"text": "a b c d"}
    )
)`,
      out: "{'text': 'a b c d', 'word_count': 4, 'is_long': True}",
      caption: "The second assign read `word_count`, which the first one added."
    },
    {
      t: "p",
      text: "That compositionality is what makes `.assign` the backbone of real chains: each step adds one derived value and nothing has to be threaded through by hand. A chain of five assigns reads like a sequence of `let` bindings."
    },
    {
      t: "h2",
      n: "04",
      id: "itemgetter",
      text: "itemgetter",
      sub: "Pulling one key out, with no LangChain import"
    },
    {
      kind: "flow",
      title: "A branch of a fan-out can be a whole sub-chain",
      caption: "`itemgetter(\"k\")` pulls one key out of a dict input, and the second entry is the one worth noticing: **`itemgetter(\"doc\") | RunnableLambda(len)` is a two-step chain used as a branch value.** Branches of a fan-out can be **arbitrary Runnables**, not just single steps — which is why the RAG idiom can put an entire retrieval sub-chain behind one key, and why the fan-out construct scales to real pipelines rather than only to leaf computations.",
      cols: 3,
      nodes: [
        { id: "i", label: "itemgetter('k')", sub: "a callable, so coerced", tone: "accent" },
        { id: "c", label: "itemgetter('doc') | len", sub: "a two-step chain", tone: "violet" },
        { id: "b", label: "Used as one branch value", sub: "inside the fan-out", tone: "violet" },
        { id: "a", label: "So branches are arbitrary Runnables", sub: "not single steps", tone: "good" },
        {
          id: "r",
          label: "Hence a retrieval sub-chain per key",
          sub: "which is how RAG is written",
          tone: "teal"
        }
      ],
      edges: [["i", "b"], ["c", "b"], ["b", "a"], ["a", "r"]],
      t: "diagram",
      id: "dg-2_4-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "A builtin, coerced (executed)",
      code: `pipeline = {
    "text": itemgetter("doc"),
    "n": itemgetter("doc") | RunnableLambda(len),
} | RunnablePassthrough()
print(pipeline.invoke({"doc": "hello", "other": 1}))`,
      out: "{'text': 'hello', 'n': 5}",
      caption: "`itemgetter` is from the standard library; the pipe coerces it like any function."
    },
    {
      t: "p",
      text: "Note the second entry: `itemgetter(\"doc\") | RunnableLambda(len)` is a two-step chain used as a branch value. Branches of a fan-out can be arbitrary Runnables, which is why the RAG idiom can put a whole retrieval sub-chain behind one key."
    },
    { t: "h2", n: "05", id: "shapes", text: "The four shapes", sub: "A lookup table worth memorising" },
    {
      kind: "layers",
      title: "Five shapes, and the question each one answers",
      caption: "Read as a lookup from intent to syntax, which is how it gets used in practice. The third and fourth rows are the pair people confuse: **a fan-out with a passthrough keeps the input alongside a result and makes you name every surviving key; `.assign` adds a key and keeps the rest.** Reach for the first when you are building a new dict shape and the second when you are accumulating onto an existing one.",
      items: [
        { label: "Keep only the output", sub: "a | b" },
        { label: "Run steps side by side", sub: "{'x': a, 'y': b} - coerced to RunnableParallel" },
        {
          label: "Keep the input alongside",
          sub: "RunnableParallel(out=a, orig=RunnablePassthrough())",
          tone: "accent"
        },
        { label: "Add a key, keep the rest", sub: "RunnablePassthrough.assign(k=fn)", tone: "good" },
        { label: "Take one key", sub: "itemgetter('k')" }
      ],
      t: "diagram",
      id: "dg-2_4-05-4"
    },
    {
      t: "table",
      head: ["What you want", "What to write"],
      rows: [
        ["run a step, keep only its output", "`a | b`"],
        ["run steps side by side", "`RunnableParallel(x=a, y=b)` or `{\"x\": a, \"y\": b}`"],
        ["keep the input alongside a result", "`RunnableParallel(out=a, orig=RunnablePassthrough())`"],
        ["add a key, keep everything else", "`RunnablePassthrough.assign(k=fn)`"],
        ["take one key from a dict", "`itemgetter(\"k\")`"]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "Using RunnablePassthrough where you meant .assign",
      body: [
        {
          t: "p",
          text: "`RunnablePassthrough()` forwards its input unchanged; `RunnablePassthrough.assign(key=...)` forwards its input with a new key added. Reaching for the first when you meant the second loses the original fields at the next step, and the error appears two steps later as a missing key in a prompt."
        },
        {
          t: "p",
          text: "When a later step needs both the original input and something computed from it, use `.assign`. When you need several computed values side by side, use a dict fan-out."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Keep what the chain eats",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Build a chain that returns the answer **and** the ids of its sources, and passes a key through that no step knows about. The full texts of the documents must not be in the result."
        }
      ],
      requirements: [
        "Only `assign`, no hand-made copies",
        "The sources come from the same documents as the answer",
        "An unknown key survives",
        "The result has exactly three keys"
      ],
      hint: "The complete answer chain can be the value of a key in `assign`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# an answer with sources: nothing that the caller needs is eaten on the way
DOCS = [
    {"id": "refunds#2", "text": "Refunds take 5 days."},
    {"id": "shipping#1", "text": "Shipping is free."},
]

def retrieve(x):
    return [
        d
        for d in DOCS
        if any(
            w.strip("?") in d["text"].lower()
            for w in x["question"].lower().split()
            if len(w) > 4
        )
    ]

answer = (
    RunnablePassthrough.assign(
        context=lambda x: "\\n".join(d["text"] for d in x["docs"])
    )
    | ChatPromptTemplate.from_template("{context}\\n\\nQ: {question}")
    | FakeChatModel(["Five days."])
    | StrOutputParser()
)
rag = (
    RunnablePassthrough.assign(docs=retrieve)
    | RunnablePassthrough.assign(answer=answer)
    | RunnablePassthrough.assign(sources=lambda x: [d["id"] for d in x["docs"]])
    | RunnableLambda(lambda x: {k: x[k] for k in ("answer", "sources", "user")})
)
print(rag.invoke({"question": "How long do refunds take?", "user": "ann"}))
try:
    (answer | itemgetter("sources")).invoke({"question": "x", "docs": DOCS})
except TypeError as e:
    print("TypeError:", str(e)[:40], "- a string has no keys")`,
        out: `{'answer': 'Five days.', 'sources': ['refunds#2'], 'user': 'ann'}
TypeError: string indices must be integers, not 'st - a string has no keys`,
        notes: [
          {
            t: "p",
            text: "Each `assign` adds one key. `user` is never mentioned before the last step and still arrives there."
          },
          {
            t: "p",
            text: "`answer` is a whole chain as the value of one key. It may eat its input, because `assign` kept a copy."
          },
          {
            t: "p",
            text: "The last step picks what the caller may see. Without it the full documents would leave your service."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the citation that could not be added",
      body: [
        {
          t: "p",
          text: "A summarisation chain is asked to return citations alongside the summary. The chain is `retriever | format_docs | prompt | model | parser`, and by the time the model has answered, the documents are three steps gone."
        },
        {
          t: "p",
          text: "The instinct is to re-run the retriever after the fact, which costs a second retrieval and can return different documents. The right fix is `.assign`: keep the retrieved documents in the dict and add the summary as a new key, so both are present at the end. The chain becomes `assign(docs=retriever) | assign(summary=...)` and nothing is ever lost."
        },
        {
          t: "p",
          text: "The general lesson is to **thread the dict rather than transforming it** whenever a later requirement might need an earlier value — which is most of the time, because citations, scoring, logging and evaluation all need the inputs alongside the outputs. Starting with `.assign` costs nothing and removes a rewrite."
        }
      ]
    }
  ],
  takeaways: [
    "**A pipeline step eats its input** — correct behaviour, and the first real LCEL frustration.",
    "**`RunnablePassthrough` is an identity Runnable**, useless alone and essential inside a fan-out.",
    "**It is what preserves the question in the standard RAG chain** while the retriever branch produces context.",
    "**`.assign` adds a key and keeps the rest**, which is what you want nine times out of ten.",
    "**A bare `RunnableParallel` builds a new dict** and silently drops anything you did not name.",
    "**So `.assign` is the safer default** and survives a later edit that adds an upstream key.",
    "**Assigns chain**: a second assign can read the key the first one added.",
    "**That makes a chain of assigns read like a sequence of let bindings**, with nothing threaded by hand.",
    "**`itemgetter` is standard-library and coerced by the pipe** — no LangChain import needed.",
    "**Branch values can be whole sub-chains**, which is how the RAG idiom hides retrieval behind one key.",
    "**Thread the dict rather than transforming it** when a later requirement might need an earlier value — citations, scoring, logging and evaluation all do."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What is the difference between `RunnableParallel(a=..., b=...)` and `RunnablePassthrough.assign(b=...)`?",
        options: [
          "None; assign is sugar for a parallel plus passthrough",
          "Parallel builds a new dict; assign extends the input",
          "assign runs sequentially; parallel runs concurrently",
          "assign needs a dict; parallel accepts any input"
        ],
        answer: 1,
        why: "A bare RunnableParallel constructs a fresh dict containing exactly the keys you named, so anything you forgot is silently gone. `.assign` begins from the input and adds to it, which makes forgetting impossible and keeps the chain working when somebody later introduces a new upstream key. That is why assign is the safer default and the right reach nine times out of ten."
      },
      {
        stem: "Can a second `.assign` use a key the first one created?",
        options: [
          "No — assigns are evaluated against the original input",
          "Yes — assigns chain, so later ones see earlier keys",
          "Only if both are inside the same assign call",
          "Only when the keys are declared in dependency order"
        ],
        answer: 1,
        why: "Each assign produces a dict that becomes the next step's input, so `assign(word_count=...) | assign(is_long=lambda x: x[\"word_count\"] > 2)` works. That compositionality is what makes a chain of assigns the backbone of real pipelines — each step derives one value and nothing has to be threaded through manually, so it reads like a sequence of let bindings."
      },
      {
        stem: "A summarisation chain must now return citations, but the documents are consumed three steps earlier. What is the right fix?",
        options: [
          "Re-run the retriever after the model answers",
          "Use .assign so documents stay in the dict",
          "Store the documents in a module variable",
          "Have the model write citations into its text"
        ],
        answer: 1,
        why: "Re-running the retriever costs a second retrieval and can return different documents, so the citations might not match what was actually used. Threading the dict with .assign keeps the documents present when the summary is added, so both are available at the end. The general habit is to thread rather than transform whenever a later requirement might need an earlier value — which covers citations, scoring, logging and evaluation."
      },
      {
        stem: "What is `itemgetter(\"doc\") | RunnableLambda(len)` doing as a branch value in a fan-out?",
        options: [
          "Invalid, as branch values must be one Runnable",
          "A two-step sub-chain used as a single branch",
          "Coercing the key into a Runnable before len",
          "Applying len to every key in the input dict"
        ],
        answer: 1,
        why: "A branch value can be any Runnable, including a whole composed chain, so this selects the `doc` key and pipes it into a length function. That is the mechanism behind the standard RAG idiom, where a complete retrieval sub-chain sits behind the `context` key — and `itemgetter` itself is a standard-library function the pipe coerces, needing no LangChain import."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Data plumbing",
    questions: [
      {
        level: "core",
        q: "How do you keep the original input available later in an LCEL chain?",
        strong: "A strong answer distinguishes passthrough from assign and defaults to assign.",
        answer: [
          {
            t: "p",
            text: "Two mechanisms, and I would default to the second. RunnablePassthrough is an identity Runnable — inside a fan-out, one branch computes and the other forwards the input, so both end up in the result dict. That is what preserves the question in the standard RAG chain while the retriever branch produces the context."
          },
          {
            t: "p",
            text: "RunnablePassthrough.assign is the one I reach for nine times out of ten. It starts from the input and adds a key, so everything already there survives. A bare RunnableParallel builds a new dict from exactly the keys you named, which means anything you forgot is gone silently — and worse, it breaks later when someone adds an upstream key that nothing carries forward."
          },
          {
            t: "p",
            text: "Assigns also chain, and later ones can read keys earlier ones added. So a pipeline becomes a sequence of assigns, each deriving one value, which reads like let bindings and means nothing has to be threaded through by hand."
          },
          {
            t: "p",
            text: "The habit I would argue for is threading the dict rather than transforming it, from the start. Citations, scoring, logging and evaluation all need inputs alongside outputs, so the requirement arrives eventually, and starting with assign costs nothing while retrofitting it is a rewrite."
          }
        ]
      },
      {
        level: "core",
        q: "A chain must now return citations but the documents are long gone. What do you do?",
        strong: "A strong answer rejects re-retrieval and restructures.",
        answer: [
          {
            t: "p",
            text: "I would not re-run the retriever, which is the instinctive fix. It costs a second retrieval and, more importantly, it can return different documents — so the citations would not necessarily be the ones the answer was actually grounded in, which is worse than having no citations."
          },
          {
            t: "p",
            text: "The fix is to restructure with assign so the documents stay in the dict. Assign the retrieved documents, then assign the summary computed from them, and at the end both keys are present. Nothing is lost at any point."
          },
          {
            t: "p",
            text: "That is usually a small diff, because the chain is already a sequence — you are changing pipe-transform steps into assign steps, not reorganising the logic."
          },
          {
            t: "p",
            text: "The general rule I would take away is that this requirement is not unusual. Anything that needs to explain, score or audit an answer needs the input next to the output, so a chain that transforms its way down to a bare string has painted itself into a corner. Threading the dict is the default posture and transforming is the exception."
          }
        ]
      },
      {
        level: "advanced",
        q: "When is a bare RunnableParallel the right choice over assign?",
        strong: "A strong answer identifies the deliberate reshape.",
        answer: [
          {
            t: "p",
            text: "When you genuinely want a new shape rather than the existing shape plus something. The classic case is adapting to a prompt template: the template declares variables called context and question, and your input dict has none of those names, so you build exactly those two keys and the rest is deliberately dropped."
          },
          {
            t: "p",
            text: "That is the standard RAG idiom, and it is a bare parallel for a good reason — you want the prompt's input to be precisely its variables, not the input dict plus two extras. Passing extra keys to a template is harmless but it makes the interface vague."
          },
          {
            t: "p",
            text: "The other case is at a boundary where you are deliberately narrowing — handing a sub-chain only what it needs, so that it cannot accidentally depend on something incidental in the caller's dict. That is the same argument as a function signature."
          },
          {
            t: "p",
            text: "Everywhere else I would use assign, and I would treat a bare parallel in the middle of a pipeline as something to look at twice, because the question it raises is always the same: which keys did we just throw away, and is anything downstream going to want one of them?"
          }
        ]
      }
    ]
  }
});
