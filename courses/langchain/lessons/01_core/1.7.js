EC.receiveLesson({
  id: "1.7",
  lede: "Writing your own component is both a useful skill and the clearest way to see what the protocol actually demands of an implementer, which is **one method, usually**. A Runnable needs `invoke`. A parser needs `parse`. A chat model needs `_generate`. In exchange each gets batching, streaming, async, retries, fallbacks and composition. This lesson writes three of them and pipes all three into one expression with library components — and then looks at what that chain produced, which is **wrong**. The last step expected a string, received a list, called `str()` on it and returned the first two words of a Python list literal. Nothing raised, because **LCEL does not type-check between steps**. That is the price of the uniformity 1.1 praised, and it is worth naming.",
  objectives: [
    "Choose between a function, a RunnableLambda and a Runnable subclass",
    "Implement a custom output parser with its own format instructions",
    "Compose custom and library components in a single expression",
    "Explain why a type mismatch between steps does not raise",
    "State what each base class requires and what it returns in exchange"
  ],
  prerequisites: ["1.6"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "function",
      text: "Start with a function",
      sub: "You usually do not need a class"
    },
    {
      kind: "flow",
      title: "A function is already enough, until it needs to carry something",
      caption: "For a stateless transformation a plain function is a complete component — `RunnableLambda` wraps one explicitly and the pipe will coerce a bare function for you, producing something with all four of `invoke`, `batch`, `stream` and `ainvoke`. **Reach for a subclass only when you need something a function cannot carry**: configuration, validation, or a meaningful name in a trace. The last is the practical one: a `RunnableLambda` wrapping a lambda shows up in a span tree as `RunnableLambda`, **which is unhelpful at three in the morning.**",
      cols: 3,
      nodes: [
        { id: "f", label: "A plain function", sub: "stateless transformation", tone: "good" },
        { id: "c", label: "The pipe coerces it", sub: "into a full Runnable", tone: "good" },
        {
          id: "n",
          label: "Need config or validation?",
          sub: "a function cannot carry them",
          tone: "accent"
        },
        { id: "t", label: "Or a name in the trace", sub: "the practical reason", tone: "violet" },
        { id: "u", label: "'RunnableLambda' at 3am", sub: "is unhelpful", tone: "crit" },
        { id: "s", label: "Then subclass", sub: "and not before", tone: "good" }
      ],
      edges: [["f", "c"], ["n", "s"], ["t", "u"], ["u", "s"]],
      t: "diagram",
      id: "dg-1_7-01-1"
    },
    {
      t: "p",
      text: "For a stateless transformation, a plain function is already enough. `RunnableLambda` wraps one explicitly, and the pipe will coerce a bare function for you."
    },
    {
      t: "code",
      lang: "python",
      title: "Three ways to put a function in a chain (executed)",
      code: `import re
from langchain_core.exceptions import OutputParserException
from langchain_core.messages import AIMessage, AIMessageChunk
from langchain_core.output_parsers import BaseOutputParser, StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import Runnable, RunnableGenerator, RunnableLambda
from fake import FakeChatModel

def redact(text: str) -> str:
    return re.sub(r"\\b\\d{4}[- ]?\\d{4}[- ]?\\d{4}[- ]?\\d{4}\\b", "[CARD]", text)

print(RunnableLambda(redact).invoke("charge 4111 1111 1111 1111 today"))
chain = RunnableLambda(lambda d: d["text"]) | redact  # the pipe converts the function
print(
    chain.invoke({"text": "card 4111111111111111 on file"}),
    "|",
    type(chain.steps[-1]).__name__,
)`,
      out: `charge [CARD] today
card [CARD] on file | RunnableLambda`,
      caption: "A bare function on the right of a pipe becomes a RunnableLambda automatically."
    },
    {
      t: "p",
      text: "Reach for a subclass only when you need something a function cannot carry: configuration, validation, or a meaningful name in a trace. A `RunnableLambda` wrapping a lambda shows up in a span tree as `RunnableLambda`, which is unhelpful at three in the morning."
    },
    {
      t: "h2",
      n: "02",
      id: "subclass",
      text: "A Runnable subclass",
      sub: "One method, and the rest arrives"
    },
    {
      kind: "flow",
      title: "Implement the one required method and the protocol arrives",
      caption: "The same pattern as the chat model in 1.2: define `_call` (or `invoke`) and `batch`, `stream` and the async half are **inherited, not written.** That consistency is the point, and it gives you a question to ask of any base class in this library: **which single method is it defined in terms of?** Answer that and you know both what you have to write and what you get for free.",
      cols: 3,
      nodes: [
        { id: "o", label: "Implement one method", sub: "invoke, or _call", tone: "violet" },
        { id: "b", label: "batch arrives", sub: "inherited", tone: "good" },
        { id: "s", label: "stream arrives", sub: "inherited", tone: "good" },
        { id: "a", label: "and the async half", sub: "inherited", tone: "good" },
        {
          id: "q",
          label: "So ask of any base class",
          sub: "which one method is it defined on?",
          tone: "teal"
        }
      ],
      edges: [["o", "b"], ["o", "s"], ["o", "a"], ["b", "q"], ["s", "q"], ["a", "q"]],
      t: "diagram",
      id: "dg-1_7-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Configurable and named (executed)",
      code: `class TruncateWords(Runnable):
    """Keeps the first n words."""

    def __init__(self, n=5):
        self.n = n

    def invoke(self, input, config=None, **kw):
        words = str(input).split()
        return " ".join(words[: self.n]) + (" ..." if len(words) > self.n else "")

t = TruncateWords(n=4)
print(t.invoke("one two three four five six"), "|", t.batch(["a b c d e", "x y"]))`,
      out: "one two three four ... | ['a b c d ...', 'x y']",
      caption: "`batch` was not written. The base class defines it in terms of `invoke`."
    },
    {
      t: "p",
      text: "The same pattern as the chat model in 1.2: implement the one required method and the protocol arrives. That consistency is the point — whatever you are implementing, the question is which single method the base class is defined in terms of."
    },
    {
      t: "h2",
      n: "03",
      id: "parser",
      text: "A custom parser",
      sub: "Which can be better than the general one, because you know the prompt"
    },
    {
      kind: "trace",
      title: "Writing your own parser is where 1.4's rule becomes literally true",
      caption: "The parser handles clean input and prose around it, and **raises on commas** — deliberately, because a list parser that silently splits on the wrong delimiter is 1.4's exact failure. The part worth copying is that `get_format_instructions` is **implemented in the same class**: 1.4's rule was that a parser and its instructions must travel together, and writing your own is where you can make that literally true rather than a convention someone has to remember.",
      left: "input",
      codeW: 190,
      vars: ["result"],
      steps: [
        { code: "clean bullet list", state: ["['alpha','beta','gamma']"], tone: "good" },
        {
          code: "prose around it",
          state: ["['alpha','beta','gamma']"],
          tone: "good",
          note: "tolerant where it is safe"
        },
        {
          code: "commas",
          state: ["OutputParserException"],
          changed: [0],
          tone: "violet",
          note: "strict where it matters"
        }
      ],
      t: "diagram",
      id: "dg-1_7-03-3"
    },
    {
      t: "code",
      lang: "python",
      title: "The bullet-list parser 1.4 was missing (executed)",
      code: `class BulletListParser(BaseOutputParser):
    def get_format_instructions(self):
        return "Respond with a markdown bullet list, one item per line, each line starting with '- '."

    def parse(self, text):
        items = [
            l.strip()[2:].strip()
            for l in text.splitlines()
            if l.strip().startswith(("- ", "* "))
        ]
        if not items:
            raise OutputParserException(f"expected a bullet list, got: {text[:60]!r}")
        return items

bp = BulletListParser()
for text in (
    "- alpha\\n- beta",
    "Sure!\\n- alpha\\n- beta\\nHope that helps",
    "alpha, beta",
):
    try:
        print(bp.parse(text))
    except OutputParserException as e:
        print("OutputParserException:", str(e).splitlines()[0])`,
      out: `['alpha', 'beta']
['alpha', 'beta']
OutputParserException: expected a bullet list, got: 'alpha, beta'`,
      caption: "It survives prose on both sides, because it filters lines rather than scanning for a span."
    },
    {
      t: "callout",
      kind: "good",
      title: "Yours can be stricter and more forgiving at once",
      body: [
        {
          t: "p",
          text: "1.4 found that `JsonOutputParser` fails on a leading preamble because it scans for the first JSON-shaped span. This parser filters lines, so prose before *and* after is simply ignored — more forgiving. And it raises on comma-separated input rather than returning something wrong-shaped — stricter than `CommaSeparatedListOutputParser`, which cannot fail."
        },
        {
          t: "p",
          text: "That is possible because you know what your prompt asked for and a general parser does not. When a chain's parse failures are concentrated on one predictable shape, a fifteen-line parser is often a better answer than a repair call."
        }
      ]
    },
    {
      t: "p",
      text: "Note that `get_format_instructions` is implemented too. 1.4's rule was that a parser and its instructions travel together; writing your own is where you get to make that literally true, by putting both in one class."
    },
    {
      t: "h2",
      n: "04",
      id: "compose",
      text: "Six components, one expression",
      sub: "Three from the library, two written here"
    },
    {
      kind: "trace",
      title: "Six components, three of them yours, one expression",
      caption: "A prompt, a model, a built-in parser, a custom parser, a coerced function and a custom Runnable — **three written for this chain and three from the library** — compose in a single `|` expression and inspect as a flat list of six steps. Which is the chapter's claim discharged: the protocol did not care which half of the chain you wrote, and nothing in the composition needed to know that `BulletListParser` was not shipped with the package.",
      left: "step",
      codeW: 190,
      vars: ["from"],
      steps: [
        { code: "ChatPromptTemplate", state: ["the library"], tone: "accent" },
        { code: "FakeChatModel", state: ["yours"], tone: "good" },
        { code: "StrOutputParser", state: ["the library"], tone: "accent" },
        { code: "BulletListParser", state: ["yours"], tone: "good" },
        { code: "RunnableLambda", state: ["a coerced function"], tone: "accent" },
        { code: "TruncateWords", state: ["yours"], tone: "good", note: "and the pipe cannot tell" }
      ],
      t: "diagram",
      id: "dg-1_7-04-4"
    },
    {
      t: "code",
      lang: "python",
      title: "The whole chain (executed)",
      code: `prompt = ChatPromptTemplate.from_messages(
    [("system", "List three items. {fmt}"), ("human", "{topic}")]
).partial(fmt=bp.get_format_instructions())
model = FakeChatModel(["Here you are:\\n- alpha\\n- beta\\n- gamma"])

def pipeline(last):
    return (
        prompt
        | model
        | StrOutputParser()
        | bp
        | RunnableLambda(lambda items: [i.upper() for i in items])
        | last
    )

print([type(s).__name__ for s in pipeline(TruncateWords(n=2)).steps])
print(repr(pipeline(TruncateWords(n=2)).invoke({"topic": "greek letters"})))`,
      out: `['ChatPromptTemplate', 'FakeChatModel', 'StrOutputParser', 'BulletListParser', 'RunnableLambda', 'TruncateWords']
"['ALPHA', 'BETA', ..."`,
      caption: "No adapter between any pair. Now read that result again."
    },
    {
      t: "h2",
      n: "05",
      id: "typecheck",
      text: "The chain ran and the answer is wrong",
      sub: "LCEL does not type-check between steps"
    },
    {
      kind: "flow",
      title: "The chain ran and the answer is wrong",
      caption: "A component received a list where it expected a string, did something defensible with it, and the chain completed. **Nothing raised** — which is the failure this whole lesson has been circling. Adding an explicit type check turns it into `TypeError: TruncateWords expected str, got list` at the point of the mistake. Worth doing on **any component whose expected input is not obvious from its position**, which is most custom components: a reader cannot tell from `| TruncateWords(n=2)` what the previous step produced.",
      cols: 3,
      nodes: [
        {
          id: "l",
          label: "A list arrives where a str was expected",
          sub: "from the step before",
          tone: "crit"
        },
        { id: "d", label: "The component does something defensible", sub: "and returns", tone: "crit" },
        { id: "c", label: "The chain completes", sub: "nothing raised", tone: "crit" },
        { id: "v", label: "Add an explicit check", sub: "TypeError at the mistake", tone: "good" },
        {
          id: "r",
          label: "'| TruncateWords(n=2)'",
          sub: "tells a reader nothing about its input",
          tone: "violet"
        }
      ],
      edges: [["l", "d"], ["d", "c"], ["c", "v"], ["v", "r"]],
      t: "diagram",
      id: "dg-1_7-05-5"
    },
    {
      t: "callout",
      kind: "trap",
      title: "A list met a function expecting a string",
      body: [
        {
          t: "p",
          text: "`TruncateWords` expects a string. It received a list of three strings, called `str()` on it, split the repr on spaces and returned the first two words of a Python list literal: `\"['ALPHA', 'BETA',\"`. The chain completed successfully."
        },
        {
          t: "p",
          text: "Nothing raised because the pipe only requires that both sides are Runnables — not that the output type of one matches the input type of the next. That is the cost of the uniformity that makes everything compose, and it is a real cost rather than a footnote."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "One isinstance check (executed)",
      code: `class TruncateWordsStrict(TruncateWords):
    def invoke(self, input, config=None, **kw):
        if not isinstance(input, str):
            raise TypeError(f"TruncateWords expected str, got {type(input).__name__}")
        return super().invoke(input, config, **kw)

try:
    pipeline(TruncateWordsStrict(n=2)).invoke({"topic": "greek letters"})
except TypeError as e:
    print("TypeError:", e)`,
      out: "TypeError: TruncateWords expected str, got list",
      caption: "A silently wrong answer became a loud failure at the exact step that was misused."
    },
    {
      t: "p",
      text: "Validate at the boundaries you care about. It is worth doing on any component whose expected input type is not obvious from its position in the chain — which is most custom components, since a reader cannot tell from `| TruncateWords(n=2)` what the previous step produced."
    },
    {
      t: "h2",
      n: "06",
      id: "contract",
      text: "What each base class demands",
      sub: "One or two methods, which is why the ecosystem is large"
    },
    {
      kind: "matrix",
      title: "What the protocol demands of an implementer",
      caption: "One method, usually — and in exchange each component gets batching, streaming, async and the composition operators. That trade is the whole argument for implementing the interface rather than wrapping it.",
      cols: ["the one method you write", "what you get in exchange"],
      rows: ["a Runnable", "an output parser", "a chat model", "a retriever"],
      cells: [
        [{ text: "invoke", tone: "accent" }, { text: "batch, stream, async, |", tone: "good" }],
        [{ text: "parse", tone: "accent" }, { text: "the same, plus streaming", tone: "good" }],
        [{ text: "_generate", tone: "accent" }, { text: "bind_tools, structured output", tone: "good" }],
        [
          { text: "_get_relevant_documents", tone: "accent" },
          { text: "composes into any chain", tone: "good" }
        ]
      ],
      t: "diagram",
      id: "dg-1_7-06-0"
    },
    {
      t: "table",
      head: ["Base class", "You implement", "You receive"],
      rows: [
        ["`Runnable`", "`invoke`", "batch, stream, async forms, with_retry, with_fallbacks"],
        ["`BaseOutputParser`", "`parse`", "invoke, batch, stream, composition with `|`"],
        ["`BaseChatModel`", "`_generate`", "the full protocol, bind_tools, with_structured_output"],
        ["`BaseRetriever`", "`_get_relevant_documents`", "invoke, batch, async"],
        ["`Embeddings`", "`embed_documents` + `embed_query`", "use in any vector store"]
      ]
    },
    {
      t: "p",
      text: "That ratio is the reason the ecosystem has as many integrations as it does. The cost of making something a first-class component is a single method, so people pay it — and the same mechanism is available to you for anything the library does not already have."
    },
    {
      t: "code",
      lang: "python",
      title: "A custom chat model that streams (executed)",
      code: `from langchain_core.language_models import BaseChatModel
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult

class MyChat(BaseChatModel):
    @property
    def _llm_type(self):
        return "my-chat"

    def _generate(self, messages, stop=None, run_manager=None, **kw):
        return ChatResult(
            generations=[ChatGeneration(message=AIMessage("one two three"))]
        )

    def _stream(self, messages, stop=None, run_manager=None, **kw):
        for piece in ("one ", "two ", "three"):  # normally: the stream of your API
            chunk = ChatGenerationChunk(message=AIMessageChunk(content=piece))
            if run_manager:
                run_manager.on_llm_new_token(piece, chunk=chunk)  # tell the callbacks
            yield chunk

pieces = list(MyChat().stream("hi"))
print([c.content for c in pieces])
total = pieces[0]
for c in pieces[1:]:
    total += c
print(type(total).__name__, repr(total.content))`,
      out: `['one ', 'two ', 'three', '']
AIMessageChunk 'one two three'`,
      caption: "**The chunk type is load-bearing: `AIMessageChunk` defines addition, so a stream can be added up to one final message.** `AIMessage` does not."
    },
    {
      t: "p",
      text: "**Calling `run_manager.on_llm_new_token` is the step that connects your component to everything else**, and omitting it fails quietly in the worst way — the tokens arrive, and tracing, token counting and `astream_events` in the chain above all see nothing. Implement `_stream` and the framework derives `_generate` from it if you want only one; implement both and the sync path stops being a buffered stream."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Write three components and find the bug",
      difficulty: "advanced",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Write a step that removes card numbers from a **stream**. A number can be split across chunks, and the stream must not be collected first. Show that the simple version leaks the number."
        }
      ],
      requirements: [
        "The output is still a stream",
        "A split number is found",
        "Only as much text as necessary is held back",
        "The joined stream equals the redacted full text"
      ],
      hint: "Hold back the end of the buffer as long as it could be the beginning of a card number.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a redactor that works on a stream, although a card number can be split between two
# chunks
def redact_stream(chunks):
    held = ""
    for c in chunks:
        held += c
        cut = len(held)
        while cut and (held[cut - 1].isdigit() or held[cut - 1] in " -"):
            cut -= 1  # digits at the end may be the start of a card
        if cut:
            yield redact(held[:cut])
            held = held[cut:]
    if held:
        yield redact(held)

pieces = ["Your card 4111 11", "11 1111 11", "11 was ", "charged."]

def source(_):
    yield from pieces

def one_by_one(chunks):
    for c in chunks:
        yield redact(c)

naive = RunnableGenerator(source) | RunnableGenerator(one_by_one)
safe = RunnableGenerator(source) | RunnableGenerator(redact_stream)
print("chunk by chunk:", "".join(naive.stream("")))
print("with a buffer: ", list(safe.stream("")))
assert "".join(safe.stream("")) == redact("".join(pieces))`,
        out: `chunk by chunk: Your card 4111 1111 1111 1111 was charged.
with a buffer:  ['Your card', ' [CARD] was', ' charged.']`,
        notes: [
          {
            t: "p",
            text: "The naive version lets the number through, because no single chunk contains all of it."
          },
          {
            t: "p",
            text: "The buffer holds back only digits, spaces and hyphens at the end. Everything else goes out at once."
          },
          {
            t: "p",
            text: "The test compares the stream with the result for the whole text. That is the property to keep."
          },
          {
            t: "p",
            text: "`RunnableGenerator` turns a generator into a step that does not stop the stream (2.7)."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: a chain that works and a field that is nonsense",
      body: [
        {
          t: "p",
          text: "A summarisation chain runs without error and writes a `summary` column. Someone notices the column sometimes contains text that looks like `['First point', 'Second`."
        },
        {
          t: "p",
          text: "A step in the middle was changed from returning a string to returning a list of bullet points — a reasonable improvement — and the step after it still expects a string. It calls `str()` and truncates the repr. No exception was ever raised, the chain's tests still pass if they only assert that a string came out, and the only symptom is data that looks odd to a human reading the table."
        },
        {
          t: "p",
          text: "The general fix is boundary validation rather than vigilance: an `isinstance` check in each custom component, and tests that assert on the *type* of each step's output rather than only on the end-to-end result. The specific thing to take away is that changing a step's return type is a breaking change to every downstream step, and LCEL will not tell you."
        }
      ]
    }
  ],
  takeaways: [
    "**A bare function is coerced into a RunnableLambda by the pipe**, so a stateless transformation never needs a class.",
    "**Subclass for configuration, validation or a readable trace name** — `RunnableLambda` is an unhelpful span name during an incident.",
    "**Implement `invoke` and batch, stream and the async forms arrive**, the same way `_generate` works for a chat model.",
    "**A custom parser can be more forgiving and stricter than a general one**, because you know what your prompt asked for.",
    "**Implement `get_format_instructions` alongside `parse`**, which makes 1.4's “they travel together” rule literally true.",
    "**Six components composed with no adapter between any pair**, two of them written in the same file.",
    "**The chain ran and produced the wrong answer** — a list met a step expecting a string and was stringified into a Python repr.",
    "**LCEL does not type-check between steps**: the pipe requires both sides to be Runnables, not that their types line up.",
    "**That is the cost of the uniformity that makes everything compose**, and it is a real cost rather than a footnote.",
    "**One `isinstance` check turns a silently wrong answer into a TypeError at the misused step.**",
    "**Changing a step's return type is a breaking change to everything downstream**, and nothing will tell you.",
    "**Each base class asks for one or two methods** — which is why the ecosystem has as many integrations as it does."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A chain ends `| bullet_parser | TruncateWords(n=2)` where TruncateWords expects a string. What happens?",
        options: [
          "A TypeError is raised at the TruncateWords step",
          "It completes, returning two words of the list's repr",
          "LCEL passes on only the list's first element",
          "A validation error when the chain is built"
        ],
        answer: 1,
        why: "The pipe requires only that both sides are Runnables — it does not check that the output type of one matches the input type of the next, and nothing is validated at construction. So the list reaches a function that calls `str()` on it and splits the repr, producing `\"['ALPHA', 'BETA',\"`. The chain is successful and the answer is nonsense, which is why boundary validation inside custom components is worth the line it costs."
      },
      {
        stem: "When should you write a Runnable subclass instead of using RunnableLambda?",
        options: [
          "Always, as lambdas cannot be batched or streamed",
          "For configuration, validation or a trace name",
          "Only when the component itself must be async",
          "When it appears more than once in the chain"
        ],
        answer: 1,
        why: "A RunnableLambda is a full Runnable with batch, stream and the async forms, so capability is not the deciding factor. The reasons to subclass are practical: constructor arguments the function would have to close over, an isinstance check at the boundary, and a class name that reads usefully in a span tree — `RunnableLambda` tells you nothing at three in the morning."
      },
      {
        stem: "Why can a parser you write be both more forgiving and stricter than the library's?",
        options: [
          "Because custom parsers bypass LangChain's validation layer",
          "Because you know what your prompt asked for and a general parser does not",
          "Because BaseOutputParser applies looser rules to subclasses",
          "It cannot be both — the two are necessarily a trade-off"
        ],
        answer: 1,
        why: "A general JSON parser has to scan for a JSON-shaped span, which a preamble derails. A bullet-list parser written for your prompt can filter lines, so prose on either side is ignored — more forgiving. And it can raise on input that does not look like a bullet list, where the comma-separated parser cannot fail and returns wrong-shaped data — stricter. The specificity is what buys both."
      },
      {
        stem: "What does `BaseChatModel` require of an implementer, and what does it provide?",
        options: [
          "invoke, batch and stream, each written separately",
          "`_generate` alone, for the full protocol and more",
          "`_generate` and `_stream`, for batch and async only",
          "A provider client and key, for the protocol"
        ],
        answer: 1,
        why: "`_generate` is the one required method, and everything else is defined in terms of it — which is what let the scripted model in 1.2 support ten methods without any of them being written. Implementing `_stream` as well gives genuine incremental output rather than a single chunk, but it is optional. That one-or-two-method cost across every base class is why the ecosystem has so many integrations."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Custom components",
    questions: [
      {
        level: "core",
        q: "How would you add a component LangChain does not have?",
        strong: "A strong answer starts with a function and escalates only when needed.",
        answer: [
          {
            t: "p",
            text: "Start with a function. For a stateless transformation — redaction, normalisation, reshaping a dict — a plain function is already a Runnable as far as the pipe is concerned, because a bare function on the right of a pipe gets coerced into a RunnableLambda automatically. No class, no ceremony."
          },
          {
            t: "p",
            text: "I would escalate to a subclass for three reasons only: constructor arguments I would otherwise have to close over, validation at the boundary, and a name that reads usefully in a trace. That third one is underrated — a span tree full of RunnableLambda entries tells you nothing when you are reading it during an incident."
          },
          {
            t: "p",
            text: "Either way the cost is one method. Implement invoke and you get batch, stream, the async forms, with_retry and with_fallbacks from the base class. It is the same deal as implementing _generate on a chat model, or parse on an output parser, or _get_relevant_documents on a retriever — one method each, and that ratio is why the ecosystem has as many integrations as it does."
          },
          {
            t: "p",
            text: "The place I would genuinely reach for a custom component rather than configuration is parsing. A parser written for your own prompt can be both more forgiving and stricter than a general one, because you know what shape you asked for — so when parse failures are concentrated on one predictable pattern, fifteen lines is often a better answer than adding a repair call."
          }
        ]
      },
      {
        level: "advanced",
        q: "A chain runs clean and writes nonsense into one column. How do you find it?",
        strong: "A strong answer reaches the type mismatch and the structural reason.",
        answer: [
          {
            t: "p",
            text: "I would look for a type mismatch between steps, because LCEL does not check them. The pipe requires both sides to be Runnables and nothing more — it does not verify that the output type of one matches the input type of the next, and there is no validation at construction time either."
          },
          {
            t: "p",
            text: "I hit exactly this building a demonstration chain. A parser returning a list of strings fed a step written to take a string; that step called str on it, split the repr on spaces, and returned the first two words of a Python list literal. The chain completed successfully and I only noticed when I read the output."
          },
          {
            t: "p",
            text: "The usual history behind it is benign: a step in the middle was changed from returning a string to returning a list, which was an improvement, and the step after it was never updated. If the tests only assert that a string comes out of the end, they still pass, because a stringified list is a string."
          },
          {
            t: "p",
            text: "So the fix is boundary validation rather than care. An isinstance check inside each custom component turns it into a TypeError at the step that was misused, which is a traceback that points at the actual problem. And I would add tests that assert on the type of each step's output, not just the end-to-end result — because the real lesson is that changing a step's return type is a breaking change to everything downstream, and the framework will not say so."
          }
        ]
      },
      {
        level: "core",
        q: "Why implement get_format_instructions on a custom parser?",
        strong: "A strong answer connects it to the parser-and-prompt coupling.",
        answer: [
          {
            t: "p",
            text: "Because a parser and the instructions that make its job possible have to travel together, and writing your own is where you can make that literally true by putting both in the same class."
          },
          {
            t: "p",
            text: "The problem it solves is a silent mismatch. Format instructions live in the prompt and the parsing logic lives somewhere else, so swapping one without re-running the other leaves the prompt asking for a shape the parser no longer expects. Nothing in the type system connects them, and the symptom is a parse failure rate that climbs after a change nobody associates with parsing."
          },
          {
            t: "p",
            text: "With both on one class, the prompt is built from the parser — you partial the format instructions in from get_format_instructions — so replacing the parser replaces the instructions in the same edit. It is a small discipline and it removes a whole category of drift."
          },
          {
            t: "p",
            text: "The other thing it gives you is a place to be specific. A general parser's instructions have to be generic; yours can say exactly what your prompt needs, including forbidding the particular failure you keep seeing — which is what the library's own JSON instructions do when they explicitly tell the model not to write 'Here is the JSON'."
          }
        ]
      }
    ]
  }
});
