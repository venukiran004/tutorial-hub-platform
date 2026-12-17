EC.receiveLesson({
  id: "2.7",
  lede: "A chain streams only if **every step after the model is a streaming transform**, and most steps are not. `StrOutputParser` passes chunks through, so `prompt | model | parser` yields five chunks for a five-word answer. Add one ordinary `RunnableLambda` at the end and you get **one chunk** — a lambda waits for its whole input, applies the function and emits once, collapsing the stream from that point on. `JsonOutputParser` does something different again: it emits **partial objects** rather than text, which is the partial parser from 1.4 doing its intended job here, and is either exactly what a progressive UI wants or a type error waiting to happen.",
  objectives: [
    "Explain what has to be true for a chain to stream end to end",
    "Identify the steps that collapse a stream and why",
    "Distinguish text chunks from the partial objects JsonOutputParser yields",
    "Predict the chunk count for a given chain shape",
    "Choose between stream and astream_events"
  ],
  prerequisites: ["2.6"],
  blocks: [
    { t: "h2", n: "01", id: "works", text: "When it works", sub: "The parser streams too" },
    {
      kind: "trace",
      title: "Five chunks for five words",
      caption: "Each word arrives as its own chunk, and joining the chunks gives the full string. A chat model itself ends its stream with one more **empty** chunk (1.2), which this parser does not pass on. **Never index the last chunk to find the final token**: add the chunks up and look at the sum.",
      left: "what you get",
      codeW: 170,
      vars: ["value"],
      steps: [
        { code: "chunks", state: ["'one ','two ','three ','four ','five',''"], tone: "accent" },
        { code: "count", state: ["5"], changed: [0], tone: "warn", note: "for five words" },
        {
          code: "joined",
          state: ["'one two three four five'"],
          tone: "good",
          note: "accumulating is fine"
        }
      ],
      t: "diagram",
      id: "dg-2_7-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Five words, five chunks (executed)",
      code: `from langchain_core.output_parsers import JsonOutputParser, StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableGenerator, RunnableLambda
from fake import FakeChatModel

prompt = ChatPromptTemplate.from_template("{q}")

def chain(text):
    return prompt | FakeChatModel([text]) | StrOutputParser()

chunks = list(chain("one two three four five").stream({"q": "x"}))
print(chunks, len(chunks), repr("".join(chunks)))`,
      out: "['one ', 'two ', 'three ', 'four ', 'five'] 5 'one two three four five'",
      caption: "`StrOutputParser` forwards chunks rather than waiting for the whole message."
    },
    {
      t: "p",
      text: "The model itself ends its stream with an empty chunk, as 1.2 found, and older versions passed it on through the parser. So do not rely on the number of chunks. Add them up."
    },
    {
      t: "h2",
      n: "02",
      id: "collapse",
      text: "The step that collapses it",
      sub: "One lambda is enough"
    },
    {
      kind: "matrix",
      title: "One ordinary step ends the stream",
      caption: "A chain streams only if **every** step after the model is a streaming transform, and most are not. `StrOutputParser` passes chunks through; a plain `RunnableLambda` buffers the whole thing and yields once — a latency change that reads as a one-line addition in a diff.",
      cols: ["chunks yielded", "streams?"],
      rows: ["prompt | model", "… | StrOutputParser", "… | RunnableLambda(…)"],
      cells: [
        [{ text: "5 for a 5-word answer", tone: "good" }, true],
        [{ text: "5 — passes through", tone: "good" }, true],
        [{ text: "1 — buffered", tone: "crit" }, false]
      ],
      t: "diagram",
      id: "dg-2_7-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "A plain function at the end (executed)",
      code: `print(
    list(
        (chain("one two three") | RunnableLambda(lambda s: s.upper())).stream(
            {"q": "x"}
        )
    )
)`,
      out: "['ONE TWO THREE']",
      caption: "One chunk. The lambda had to see the whole string before it could uppercase it."
    },
    {
      t: "callout",
      kind: "insight",
      title: "A function is not a streaming transform",
      body: [
        {
          t: "p",
          text: "`RunnableLambda` receives a complete input, applies the function and returns once. It has no way to emit incrementally, and in general it could not — a function that reverses a string or parses a date genuinely cannot produce output before it has all its input."
        },
        {
          t: "p",
          text: "So the rule is positional: **anything non-streaming collapses the stream from that point on**. Steps before the model are irrelevant, because nothing is streaming yet. One lambda after it is enough to turn a token-by-token UI into a spinner."
        }
      ]
    },
    {
      t: "p",
      text: "`RunnableGenerator` is the escape hatch: wrap a generator function and you get a step that *can* emit incrementally, which is how you write a streaming transform when you need one — filtering tokens, or accumulating until a sentence boundary before forwarding."
    },
    {
      t: "h2",
      n: "03",
      id: "json",
      text: "JsonOutputParser streams objects",
      sub: "Not text, which is a feature and a trap"
    },
    {
      kind: "flow",
      title: "The partial parser, doing the job it was actually built for",
      caption: "This is the same parser from 1.4 — **the one that silently repairs truncated JSON** — and here it is correct rather than dangerous. **Streaming is the context where incomplete input is normal rather than an error**, so parsing progressively and emitting the object at each parseable state is exactly right. The lesson generalises: 1.4's failure was not a bad parser, it was **a streaming parser used on a non-streamed response**, where incompleteness means truncation instead of progress.",
      cols: 3,
      nodes: [
        { id: "p", label: "A partial JSON parser", sub: "the same one as 1.4", tone: "violet" },
        { id: "s", label: "In a stream: incompleteness is normal", sub: "it means progress", tone: "good" },
        { id: "o", label: "So emit at each parseable state", sub: "exactly right here", tone: "good" },
        {
          id: "n",
          label: "Non-streamed: incompleteness means truncation",
          sub: "and it repairs it silently",
          tone: "crit"
        },
        {
          id: "l",
          label: "So 1.4's bug was the context, not the parser",
          sub: "the same code, two meanings",
          tone: "teal"
        }
      ],
      edges: [["p", "s"], ["s", "o"], ["p", "n"], ["n", "l"]],
      t: "diagram",
      id: "dg-2_7-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Partial objects, growing (executed)",
      code: `objects = prompt | FakeChatModel(['{"a": 1, "b": 2}']) | JsonOutputParser()
print(list(objects.stream({"q": "x"})))`,
      out: "[{}, {'a': 1}, {'a': 1, 'b': 2}]",
      caption: "Each chunk is a more complete dict, not a fragment of text."
    },
    {
      t: "code",
      lang: "python",
      title: "Progress with astream_events (executed)",
      code: `import asyncio

async def watch(c):
    async for e in c.astream_events({"q": "x"}, version="v2"):
        text = getattr(e["data"].get("chunk"), "content", "")
        if e["event"].endswith(("_start", "_end")) or text:
            print(f"{e['event']:21} {e['name'][:20]:20} {text!r}")

asyncio.run(watch(prompt | FakeChatModel(["one two"])))`,
      out: `on_chain_start        RunnableSequence     ''
on_prompt_start       ChatPromptTemplate   ''
on_prompt_end         ChatPromptTemplate   ''
on_chat_model_start   FakeChatModel        ''
on_chat_model_stream  FakeChatModel        'one '
on_chain_stream       RunnableSequence     'one '
on_chat_model_stream  FakeChatModel        'two'
on_chain_stream       RunnableSequence     'two'
on_chat_model_end     FakeChatModel        ''
on_chain_end          RunnableSequence     ''`,
      caption: "`stream` gives the answer. `astream_events` gives every step, with its name, and you choose which ones to show."
    },
    {
      t: "p",
      text: "This is the partial parser from 1.4 — the one that silently repairs truncated JSON — doing the job it was actually built for. Streaming is the context where incomplete input is normal rather than an error, so parsing it progressively is exactly right."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "Useful for a UI, wrong for a string handler",
      body: [
        {
          t: "p",
          text: "If you are filling fields in an interface as they arrive, a stream of increasingly complete objects is precisely what you want. If the code downstream expects text chunks to concatenate, it gets dicts and — because LCEL does not type-check (1.7) — may well stringify them into something plausible and wrong."
        },
        {
          t: "p",
          text: "So “does my chain stream?” is two questions: does it emit more than one chunk, and are the chunks the type the consumer expects."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "predict",
      text: "Predicting the chunk count",
      sub: "Three chains, three answers"
    },
    {
      kind: "trace",
      title: "The chunk count tells you which steps are streaming",
      caption: "Three chains over the same model, and **the chunk count is a direct readout of where incrementality survives.** A forwarding parser passes chunks through and gives 5. **A `RunnableLambda` collapses the stream to 1, because it waits for the whole input** — which is the thing to know, since one bare function anywhere in a chain silently ends streaming for everything after it. And a partial JSON parser emits one chunk per parseable state: 3.",
      left: "chain",
      codeW: 220,
      vars: ["chunks", "why"],
      steps: [
        {
          code: "prompt | model | StrOutputParser",
          state: ["5", "forwards, plus one closer"],
          tone: "good"
        },
        {
          code: "... | RunnableLambda(upper)",
          state: ["1", "it waits for all of it"],
          changed: [0],
          tone: "crit",
          note: "streaming ends here"
        },
        {
          code: "prompt | model | JsonOutputParser",
          state: ["3", "one per parseable state"],
          changed: [0],
          tone: "accent"
        }
      ],
      t: "diagram",
      id: "dg-2_7-04-3"
    },
    {
      t: "table",
      head: ["Chain", "Chunks", "Why"],
      rows: [
        ["`prompt | model | StrOutputParser`", "5", "the parser forwards each chunk"],
        ["`... | RunnableLambda(upper)`", "1", "the lambda waits for the whole input"],
        ["`prompt | model | JsonOutputParser`", "3", "partial objects, one per parseable state"]
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "events",
      text: "stream against astream_events",
      sub: "Two different questions"
    },
    {
      kind: "flow",
      title: "stream renders an answer; astream_events renders progress",
      caption: "`stream` gives you the **final output** incrementally. `astream_events` gives you **every internal step** — model tokens, tool calls, retriever hits, each sub-chain starting and ending — as a structured event stream. Which settles when to use which: **use `stream` when rendering an answer, and `astream_events` when rendering progress.** Showing that a retrieval happened, that a tool is running, that the agent is on its third step is what a user staring at an eight-second run actually wants, and **`stream` cannot show them because they are not in the output.**",
      cols: 3,
      nodes: [
        { id: "s", label: "stream", sub: "the final output, incrementally", tone: "accent" },
        { id: "a", label: "astream_events", sub: "every internal step, structured", tone: "violet" },
        { id: "r", label: "Rendering an answer", sub: "use stream", tone: "good" },
        { id: "p", label: "Rendering progress", sub: "use astream_events", tone: "good" },
        { id: "e", label: "'retrieving...', 'step 3 of n'", sub: "not in the output at all", tone: "teal" }
      ],
      edges: [["s", "r"], ["a", "p"], ["p", "e"]],
      t: "diagram",
      id: "dg-2_7-05-4"
    },
    {
      t: "p",
      text: "`stream` gives you the **final output** incrementally. `astream_events` gives you **every internal step** — model tokens, tool calls, retriever hits, each sub-chain starting and ending — as a structured event stream."
    },
    {
      t: "p",
      text: "Use `stream` when you are rendering an answer. Use `astream_events` when you are rendering **progress**: showing that a retrieval happened, that a tool is running, that the agent is on its third step. Those are the things a user staring at an eight-second agent run actually wants, and `stream` cannot show them because they are not the final output."
    },
    {
      t: "callout",
      kind: "trap",
      title: "One ordinary function at the end turns a stream into one chunk",
      body: [
        {
          t: "p",
          text: "Adding a `RunnableLambda` that tidies the model's output — strips whitespace, fixes a prefix — after a streaming chain makes the whole chain emit a single chunk at the end. The function waits for its complete input. The UI still works, so the regression is noticed only as 'streaming feels slower'."
        },
        {
          t: "p",
          text: "Post-process inside a generator function that transforms chunks as they arrive, or do the tidying on the client. A test that counts chunks from `stream` catches the regression immediately."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Find the step that stops the stream",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Clean the beginning of an answer, remove spaces and write the first letter in upper case, without stopping the stream. Write a test that fails if somebody adds a blocking step later."
        }
      ],
      requirements: [
        "Both versions give the same text",
        "The generator version sends several chunks",
        "The test counts chunks of the whole chain"
      ],
      hint: "Only the first chunk with text needs a change. After that, pass everything on.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# two versions of the same clean-up step, and a test that finds the blocking one
def first_upper(s):
    return s[:1].upper() + s[1:]

def streaming(chunks):
    started = False
    for c in chunks:
        if not started:
            c = c.lstrip()
            c, started = first_upper(c), bool(c)
        if c:
            yield c

text = "  one two three four"
versions = {
    "lambda at the end": chain(text) | RunnableLambda(lambda s: first_upper(s.strip())),
    "generator": chain(text) | RunnableGenerator(streaming),
}

def streams(c):
    return len([x for x in c.stream({"q": "x"}) if x]) > 1

for name, c in versions.items():
    print(
        f"{name:18} {list(c.stream({'q': 'x'}))} -> {'ok' if streams(c) else 'BLOCKS'}"
    )
assert "".join(versions["generator"].stream({"q": "x"})) == versions[
    "lambda at the end"
].invoke({"q": "x"})`,
        out: `lambda at the end  ['One two three four'] -> BLOCKS
generator          ['One ', 'two ', 'three ', 'four'] -> ok`,
        notes: [
          { t: "p", text: "The lambda is correct and ends the stream. No error is shown anywhere." },
          { t: "p", text: "The generator changes only the first chunk that has text." },
          { t: "p", text: "`streams` is the test for CI: more than one chunk from the complete chain." },
          { t: "p", text: "The last line checks that both versions produce the same text." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: streaming that stopped working",
      body: [
        {
          t: "p",
          text: "A chat UI streamed tokens for months. After a release adding light post-processing — trimming whitespace and capitalising the first letter — the response arrives all at once. No errors, same latency to completion, and the diff is two lines."
        },
        {
          t: "p",
          text: "The post-processing is a `RunnableLambda` appended after the parser, so it waits for the whole string. Total latency is unchanged, which is why nobody noticed in testing: only the *perceived* latency changed, and only for a human watching it."
        },
        {
          t: "p",
          text: "Two fixes, and the choice depends on what the function does. If it can be expressed incrementally, use `RunnableGenerator` so it transforms chunks as they pass. If it genuinely needs the whole string — capitalising the first letter does not, trimming trailing whitespace does — move it out of the chain and apply it in the consumer, which already has the accumulated text. The general check worth adding to a review: **any step added after the model is a streaming decision**, whatever else it is."
        }
      ]
    }
  ],
  takeaways: [
    "**A chain streams only if every step after the model is a streaming transform.**",
    "**`StrOutputParser` forwards chunks**: a five-word answer gave five chunks.",
    "**A chat model ends its stream with an empty chunk**; code that adds chunks up is fine, code that counts them is not.",
    "**One `RunnableLambda` collapses the stream to a single chunk**, because a function needs its whole input before it returns.",
    "**The rule is positional**: anything non-streaming collapses the stream from that point on; steps before the model are irrelevant.",
    "**`RunnableGenerator` is the escape hatch** for writing a genuine streaming transform.",
    "**`JsonOutputParser` emits partial objects, not text** — the 1.4 partial parser doing the job it was built for.",
    "**That is right for a progressive UI and wrong for a string handler**, and LCEL will not type-check the difference.",
    "**So “does it stream?” is two questions**: more than one chunk, and chunks of the expected type.",
    "**`stream` gives the final output incrementally; `astream_events` gives every internal step.**",
    "**Use astream_events to show progress** — retrieval happened, a tool is running — which `stream` cannot express.",
    "**Any step added after the model is a streaming decision**, whatever else it is."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A chain is `prompt | model | StrOutputParser() | RunnableLambda(str.upper)`. How many chunks does it stream?",
        options: [
          "One per token, as before — the lambda is applied per chunk",
          "One — the lambda waits for its whole input and emits once",
          "Two — one for the text and one to close the stream",
          "None — adding a lambda disables streaming entirely"
        ],
        answer: 1,
        why: "RunnableLambda receives a complete input, applies the function and returns once; it has no mechanism to emit incrementally, and for a general function it could not — reversing a string or parsing a date needs all the input first. So anything non-streaming collapses the stream from its position onward. RunnableGenerator is the escape hatch when a transform genuinely can work chunk by chunk."
      },
      {
        stem: "What does `JsonOutputParser` yield when streamed?",
        options: [
          "Text fragments of the JSON, to concatenate",
          "Progressively more complete dicts",
          "One chunk with the final parsed object",
          "Nothing until valid, then one object"
        ],
        answer: 1,
        why: "It uses the partial parser from 1.4 — the one that silently repairs truncated input — which in a streaming context is doing exactly the job it was designed for, since incomplete input is normal rather than an error. That is ideal for a UI filling fields progressively, and wrong for a consumer expecting text chunks, which LCEL will not catch because it does not type-check between steps."
      },
      {
        stem: "When would you use `astream_events` rather than `stream`?",
        options: [
          "When the chain is async, as stream is sync-only",
          "To show progress, such as a tool running",
          "When the output is structured, not plain text",
          "When chunks must arrive in guaranteed order"
        ],
        answer: 1,
        why: "`stream` gives the final output incrementally and nothing else, so it cannot express that a retrieval occurred or that an agent is on its third tool call — those are not the final output. `astream_events` emits every internal step as a structured stream, which is what a user watching an eight-second agent run actually wants to see. Both have sync and async forms, so that is not the distinction."
      },
      {
        stem: "Streaming stopped after a release that added whitespace trimming. Why, and what is the fix?",
        options: [
          "It removed chunk delimiters; escape them instead",
          "A lambda after the parser buffers; use a generator",
          "Trimming breaks streaming parsers; write a custom one",
          "The release changed to a model without streaming"
        ],
        answer: 1,
        why: "A lambda appended after the parser collapses the stream, and total latency is unchanged — only perceived latency moves, which is why testing caught nothing. If the transform can work incrementally, RunnableGenerator keeps the stream alive; if it genuinely needs the whole string, apply it in the consumer, which already has the accumulated text. The reviewable rule is that any step added after the model is a streaming decision."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Streaming",
    questions: [
      {
        level: "core",
        q: "What has to be true for an LCEL chain to stream?",
        strong: "A strong answer gives the positional rule.",
        answer: [
          {
            t: "p",
            text: "Every step after the model has to be a streaming transform. Steps before the model do not matter, because nothing is streaming yet — the prompt has to be complete before the call is made anyway."
          },
          {
            t: "p",
            text: "StrOutputParser forwards chunks, so prompt-model-parser streams fine. A plain RunnableLambda does not: it receives a complete input, applies the function and returns once. I measured that — a five-word answer streamed as five chunks, and adding one lambda took it to a single chunk."
          },
          {
            t: "p",
            text: "And in general a lambda could not do otherwise. A function that reverses a string or parses a date genuinely cannot emit anything before it has all its input. RunnableGenerator is the escape hatch for the cases where a transform can work incrementally."
          },
          {
            t: "p",
            text: "One detail worth knowing: a chat model closes its stream with an empty chunk. Code that accumulates is unaffected, code that counts chunks or looks at the last one is not."
          }
        ]
      },
      {
        level: "advanced",
        q: "Streaming silently stopped after a small release. Walk me through it.",
        strong: "A strong answer identifies perceived latency and the two fixes.",
        answer: [
          {
            t: "p",
            text: "I would look for a non-streaming step added after the model, which is almost always a RunnableLambda doing some light post-processing — trimming whitespace, capitalising a first letter, redacting something."
          },
          {
            t: "p",
            text: "The reason it gets through testing is that total latency is unchanged. The response still completes at the same moment; it just arrives all at once. Only perceived latency moved, and only for a human watching it, so no automated test catches it and no metric moves."
          },
          {
            t: "p",
            text: "There are two fixes and the choice depends on the function. If it can be expressed incrementally, RunnableGenerator wraps a generator and keeps the stream alive. If it genuinely needs the whole string — trimming trailing whitespace does, capitalising the first letter does not — then move it out of the chain and apply it in the consumer, which already has the accumulated text."
          },
          {
            t: "p",
            text: "The thing I would add to the review checklist is the general form: any step added after the model is a streaming decision, whatever else it is. That framing catches it at review time, which is the only place it is cheap to catch."
          }
        ]
      },
      {
        level: "core",
        q: "stream or astream_events for an agent UI?",
        strong: "A strong answer separates final output from progress.",
        answer: [
          {
            t: "p",
            text: "astream_events, for an agent specifically. stream gives you the final output incrementally, which is the right thing for a chat answer. It cannot tell you that a retrieval happened or that the agent is on its third tool call, because those are not the final output."
          },
          {
            t: "p",
            text: "For an agent that is the entire problem. A user watching an eight-second run wants to know something is happening and roughly what — searching, reading, calling an API. astream_events emits every internal step as a structured stream: model tokens, tool calls, retriever hits, sub-chains starting and ending."
          },
          {
            t: "p",
            text: "The cost is that you now have to decide which events to surface, because the raw stream includes a lot of nesting — 1.6 showed a two-step chain emitting three chain-start events, and an agent emits far more. Showing all of it is worse than showing none."
          },
          {
            t: "p",
            text: "So in practice I would filter to a small set of user-meaningful events and map them to copy — tool start becomes 'checking your order', retriever start becomes 'searching the docs'. That is a product decision as much as a technical one, and it is why the raw event stream is the right API: it gives you everything and lets you choose."
          }
        ]
      }
    ]
  }
});
