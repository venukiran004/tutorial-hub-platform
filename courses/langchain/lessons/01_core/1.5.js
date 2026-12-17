EC.receiveLesson({
  id: "1.5",
  lede: "`with_structured_output(Schema)` is the right default, and it is not the safe default people assume. It genuinely removes the text-parsing step — your schema is bound as a tool, the model calls it, the arguments come back and Pydantic validates them, so a rating of 48.8 raises a `ValidationError` instead of becoming your data. But a structured-output call has **three outcomes, not two**. When the model answers in prose instead of calling the tool, it returns **`None`** — no exception, and `include_raw=True` reports `parsed=None` alongside `parsing_error=None`, because nothing failed to parse: nothing was offered to the parser. The guard is to check for `None` explicitly, and almost no code does.",
  objectives: [
    "Explain how a schema becomes a tool and why that removes the parse step",
    "Show that Field constraints are enforced rather than suggested",
    "Name the third outcome of a structured-output call and why it is silent",
    "Distinguish the three mechanisms a provider might use underneath",
    "Use Literal and Optional to communicate a constraint and enforce it"
  ],
  prerequisites: ["1.4"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "happy",
      text: "The schema becomes a tool",
      sub: "Which is why there is nothing to parse"
    },
    {
      kind: "flow",
      title: "The data arrives in a field that was never a string",
      caption: "`with_structured_output` **does not ask for JSON and then parse it.** It binds your schema as a **tool definition**, the model emits a tool call, and the call's arguments are validated into your type. The model's text output is empty and **the data arrives in a structured field that was never a string** — which is why every failure mode in 1.4 is simply absent here rather than mitigated: there is no text to scan, no fence to strip and no truncation to repair.",
      cols: 3,
      nodes: [
        { id: "s", label: "Your Pydantic schema", sub: "a class", tone: "accent" },
        { id: "t", label: "Bound as a TOOL definition", sub: "not as prompt text", tone: "violet" },
        { id: "c", label: "The model emits a tool call", sub: "text output is empty", tone: "violet" },
        { id: "v", label: "Arguments validated into your type", sub: "never a string", tone: "good" },
        { id: "a", label: "So 1.4's failures are absent", sub: "not mitigated - absent", tone: "good" }
      ],
      edges: [["s", "t"], ["t", "c"], ["c", "v"], ["v", "a"]],
      t: "diagram",
      id: "dg-1_5-01-1"
    },
    {
      t: "p",
      text: "`with_structured_output` does not ask the model for JSON and then parse it. It binds your schema as a **tool definition**, the model emits a tool call, and the call's arguments are validated into your type. The model's text output is empty; the data arrives in a structured field that was never a string."
    },
    {
      t: "code",
      lang: "python",
      title: "A typed object back (executed)",
      code: `from typing import Literal
from pydantic import BaseModel, Field, ValidationError
from langchain_core.output_parsers import PydanticToolsParser
from fake import FakeChatModel, ask, call

class MovieReview(BaseModel):
    """A structured movie review."""

    title: str = Field(description="Movie title")
    rating: float = Field(ge=1, le=10, description="Rating out of 10")
    recommended: bool

def structured(
    *script,
):  # what with_structured_output(MovieReview, method="function_calling") builds
    model = FakeChatModel(script)
    return model, model.bind_tools([MovieReview]) | PydanticToolsParser(
        tools=[MovieReview], first_tool_only=True
    )

model, chain = structured(
    ask(call("MovieReview", title="Inception", rating=8.8, recommended=True))
)
out = chain.invoke("Review the movie Inception")
print(repr(out))
print(out.title, out.rating, out.recommended)
print("the model was offered the tool:", model.tools)`,
      out: `MovieReview(title='Inception', rating=8.8, recommended=True)
Inception 8.8 True
the model was offered the tool: ['MovieReview']`,
      caption: "The docstring and every Field description are sent to the model as part of the tool schema. With a real provider, write `model.with_structured_output(MovieReview)`."
    },
    {
      t: "callout",
      kind: "good",
      title: "The descriptions are prompt, so write them as prompt",
      body: [
        {
          t: "p",
          text: "The class docstring and each `Field(description=...)` become the tool's description and parameter docs, which the model reads. They are not documentation for your colleagues; they are the instruction that decides whether `rating` comes back out of ten or out of five."
        },
        {
          t: "p",
          text: "This is a pleasant consequence of the design: the schema and the prompt stop being two things that can drift apart, because the schema **is** part of the prompt. 1.4's warning about parsers and format instructions travelling together does not apply here, since there is only one artefact."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "validation",
      text: "Constraints are enforced",
      sub: "Not suggested, which is what putting them in the prompt does"
    },
    {
      kind: "flow",
      title: "A Field constraint is both the request and the guarantee",
      caption: "This is the argument for putting constraints in `Field()` rather than in prompt text. **\"Rate out of ten\" in a system message is a request.** `Field(ge=1, le=10)` is **both** — a request, because it appears in the schema the model sees, **and** a guarantee, because the value is checked before it reaches you. One declaration does both jobs, and the prompt-text version does only the first and gives you no way to know when it was ignored.",
      cols: 3,
      nodes: [
        { id: "p", label: "\"Rate out of ten\" in the prompt", sub: "a request", tone: "warn" },
        { id: "n", label: "And nothing checks it", sub: "an 11 arrives silently", tone: "crit" },
        { id: "f", label: "Field(ge=1, le=10)", sub: "one declaration", tone: "violet" },
        { id: "r", label: "In the schema the model sees", sub: "so it is still a request", tone: "good" },
        { id: "g", label: "And checked on the way back", sub: "so it is also a guarantee", tone: "good" }
      ],
      edges: [["p", "n"], ["f", "r"], ["f", "g"]],
      t: "diagram",
      id: "dg-1_5-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Four malformed tool calls (executed)",
      code: `good = {"title": "Inception", "rating": 8.8, "recommended": True}

def without(key):
    return {k: v for k, v in good.items() if k != key}

for name, args in (
    ("rating above le=10", {**good, "rating": 48.8}),
    ("rating not a number", {**good, "rating": "high"}),
    ("rating missing", without("rating")),
    ("recommended missing", without("recommended")),
):
    try:
        print(name, structured(ask(call("MovieReview", **args)))[1].invoke("x"))
    except Exception as e:
        print(
            f"{name:20} -> {type(e).__name__} ({(e if isinstance(e, ValidationError) else e.__cause__ or e).errors()[0]['loc'][0] if hasattr(e, 'errors') else str(e)[:50]})"
        )`,
      out: `rating above le=10   -> ValidationError (rating)
rating not a number  -> ValidationError (rating)
rating missing       -> ValidationError (rating)
recommended missing  -> ValidationError (recommended)`,
      caption: "A model returning 48.8 does not quietly become your data."
    },
    {
      t: "p",
      text: "That is the argument for putting constraints in `Field()` rather than in prompt text. “Rate out of ten” in a system message is a request. `Field(ge=1, le=10)` is both a request — it is in the schema the model sees — and a guarantee, because the value is checked before it reaches you."
    },
    {
      t: "h2",
      n: "03",
      id: "none",
      text: "The third outcome",
      sub: "The one nobody writes a branch for"
    },
    {
      kind: "tree",
      title: "A structured-output call has three outcomes, not two",
      caption: "The third is the one almost no code guards. When the model answers in prose instead of calling the tool it returns **`None`** — no exception, and `include_raw=True` reports `parsed=None` with `parsing_error=None`, because nothing failed to parse: nothing was offered to the parser.",
      root: {
        label: "with_structured_output(Schema)",
        sub: "the schema is bound as a tool",
        tone: "accent",
        children: [
          {
            label: "valid arguments",
            sub: "Pydantic validates → your object",
            tone: "good",
            edge: "the model calls the tool"
          },
          { label: "ValidationError", sub: "a rating of 48.8 raises", tone: "warn", edge: "out of range" },
          {
            label: "returns None",
            sub: "no exception, no parsing_error",
            tone: "crit",
            edge: "answers in prose"
          }
        ]
      },
      t: "diagram",
      id: "dg-1_5-03-0"
    },
    {
      t: "p",
      text: "Everything above assumes the model called the tool. It may not. Models decline for ordinary reasons: the request was ambiguous, it decided a refusal was appropriate, the input did not contain a movie to review. When that happens, there is no tool call to read."
    },
    {
      t: "code",
      lang: "python",
      title: "What a prose answer returns (executed)",
      code: `prose = "I'd give Inception about 8.8 out of 10."
print(repr(structured(prose)[1].invoke("Review Inception")))

# with_structured_output(MovieReview, include_raw=True) returns the three parts:
raw = structured(prose)[0].bind_tools([MovieReview]).invoke("x")
error = None
try:
    parsed = PydanticToolsParser(tools=[MovieReview], first_tool_only=True).invoke(raw)
except ValidationError as e:
    parsed, error = None, e
print({"raw": raw.content, "parsed": parsed, "parsing_error": error})`,
      out: `None
{'raw': "I'd give Inception about 8.8 out of 10.", 'parsed': None, 'parsing_error': None}`,
      caption: "parsed is None and parsing_error is None. Both are accurate, and the combination is the problem."
    },
    {
      t: "callout",
      kind: "trap",
      title: "parsed=None, parsing_error=None",
      body: [
        {
          t: "p",
          text: "The library is telling the truth. Nothing failed to parse because nothing was offered to the parser — the model produced prose, which is a legitimate thing for it to do. So `parsing_error` is correctly empty, and the net effect is a `None` travelling into your pipeline with no signal attached to it."
        },
        {
          t: "p",
          text: "A structured-output call has three outcomes: a valid object, a `ValidationError`, and `None`. Code that handles the first two and not the third is the common case, and the symptom is an `AttributeError` on `NoneType` somewhere downstream, well away from the cause."
        }
      ]
    },
    {
      t: "ladder",
      title: "Handling a structured-output call, worst to best",
      rungs: [
        {
          level: "bad",
          label: "Use the result directly",
          why: "Works until the model declines once. Then a None propagates and something far away raises AttributeError on NoneType, which is a traceback that points nowhere useful.",
          code: `review = model.with_structured_output(MovieReview).invoke(text)
save(review.title, review.rating)`,
          note: "The overwhelmingly common form, and it is one declined call from an incident."
        },
        {
          level: "ok",
          label: "Check for None",
          why: "The minimum. Catches the third outcome and lets you decide what it means — which is usually not an error, because the model declining is often the correct behaviour.",
          code: `review = model.with_structured_output(MovieReview).invoke(text)
if review is None:
    return no_review_found()`,
          note: "One branch, and it removes the entire class of NoneType failures."
        },
        {
          level: "ok",
          label: "include_raw, and keep the raw message",
          why: "Gives you what the model actually said, which is what you need to decide whether this was a refusal, an ambiguity or a bug. Without it you know only that nothing came back.",
          code: `r = model.with_structured_output(MovieReview, include_raw=True).invoke(text)
if r["parsed"] is None:
    log.info("no structured output", extra={"said": r["raw"].content})`,
          note: "The raw content usually explains it in one sentence."
        },
        {
          level: "best",
          label: "Make declining a representable answer",
          why: "If the model has a legitimate reason not to produce a review, give the schema a way to say so. Then a refusal is a valid object you can branch on rather than an absence, and None genuinely means something went wrong.",
          code: `class ReviewResult(BaseModel):
    found: bool
    review: Optional[MovieReview] = None
    reason: Optional[str] = None`,
          note: "Turns three outcomes back into two, which is why it is the best rung."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "mechanisms",
      text: "Three mechanisms, one line of code",
      sub: "And the guarantee changes when you change provider"
    },
    {
      kind: "matrix",
      title: "Three mechanisms behind one line of code",
      caption: "`with_structured_output` picks one of three, and **which one you get decides what you are guaranteed.** Tool calling is strongest and needs a tool-calling model. JSON mode guarantees **valid JSON but not necessarily *your* schema** — the distinction that matters, because a valid object with the wrong fields passes the parser and fails your code. And prompt-and-parse works anywhere and is the weakest, with every failure mode from 1.4 attached.",
      cols: ["How", "What it guarantees"],
      rows: ["Tool calling", "JSON mode", "Prompt and parse"],
      cells: [
        ["the schema bound as a tool", { text: "strongest - needs a tool-calling model", tone: "good" }],
        ["the provider constrains the output", { text: "valid JSON, but not YOUR schema", tone: "warn" }],
        [
          "format instructions, then parse text",
          { text: "works anywhere; 1.4 applies in full", tone: "crit" }
        ]
      ],
      t: "diagram",
      id: "dg-1_5-04-3"
    },
    {
      t: "table",
      head: ["Mechanism", "How", "What it guarantees"],
      rows: [
        [
          "tool calling",
          "schema bound as a tool, arguments read back",
          "strongest; needs a tool-calling model"
        ],
        [
          "JSON mode",
          "provider constrains output to valid JSON",
          "valid JSON, but not necessarily *your* schema"
        ],
        [
          "prompt and parse",
          "format instructions in the prompt, text parsed",
          "works anywhere; weakest, and 1.4 applies"
        ]
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "The same call, a different guarantee",
      body: [
        {
          t: "p",
          text: "`with_structured_output` picks the strongest mechanism the model supports. That is good engineering and it has a consequence worth naming: **the same line of code gives a different guarantee on a different model**, and nothing in your source changes when you swap."
        },
        {
          t: "p",
          text: "A provider migration that moves you from tool calling to prompt-and-parse will show up as a rising rate of `None` and `ValidationError`, not as a code change. That is a thing to measure before and after a swap rather than discover from a dashboard three weeks later."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "schemas",
      text: "Literal and Optional",
      sub: "Communicating a constraint and enforcing it with one declaration"
    },
    {
      kind: "trace",
      title: "A Literal does two jobs from one declaration",
      caption: "It **appears as an enum in the tool schema**, so the model is told the allowed values, **and** it is enforced on the way back, so a model that invents a fourth category **raises rather than widening your data.** Writing \"answer positive, negative or neutral\" in the prompt does only the first — and the third row is what that costs you. `Optional` is the companion: an omitted field arrives as `None` rather than as an absence you have to test for.",
      left: "model output",
      codeW: 200,
      vars: ["result"],
      steps: [
        { code: "valid, with evidence", state: ["positive, 0.91, 2 quotes"], tone: "good" },
        {
          code: "valid, evidence omitted",
          state: ["evidence=None"],
          tone: "good",
          note: "Optional, not absent"
        },
        {
          code: "sentiment off the Literal",
          state: ["ValidationError"],
          changed: [0],
          tone: "crit",
          note: "raises, not widens"
        }
      ],
      t: "diagram",
      id: "dg-1_5-05-4"
    },
    {
      t: "code",
      lang: "python",
      title: "A classification schema (executed)",
      code: `class Sentiment(BaseModel):
    """Classification with a confidence."""

    sentiment: Literal["positive", "negative", "neutral"]
    confidence: float = Field(ge=0, le=1)
    evidence: list[str] | None = Field(default=None, description="supporting quotes")

print(Sentiment(sentiment="positive", confidence=0.91, evidence=["loved it"]))
print(Sentiment(sentiment="positive", confidence=0.91))
try:
    Sentiment(sentiment="mixed", confidence=0.5)
except ValidationError as e:
    print("ValidationError:", e.errors()[0]["msg"])
print("the model is shown:", Sentiment.model_json_schema()["properties"]["sentiment"])`,
      out: `sentiment='positive' confidence=0.91 evidence=['loved it']
sentiment='positive' confidence=0.91 evidence=None
ValidationError: Input should be 'positive', 'negative' or 'neutral'
the model is shown: {'enum': ['positive', 'negative', 'neutral'], 'title': 'Sentiment', 'type': 'string'}`,
      caption: "A Literal becomes an enum in the schema the model is shown, and a constraint Pydantic checks."
    },
    {
      t: "p",
      text: "A `Literal` does two jobs from one declaration: it appears as an enum in the tool schema, so the model is **told** the allowed values, and it is enforced on the way back, so a model that invents a fourth category raises rather than widening your data. Writing “answer positive, negative or neutral” in the prompt does only the first job, and does it less reliably."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Find the third outcome",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Write `extract(model, schema, text)` for all three outcomes. If the model answers in prose or with invalid values, tell it what was wrong and try once more. After that raise an exception. `None` must never be returned."
        }
      ],
      requirements: [
        "A valid object or an exception, nothing else",
        "The validation error is sent back as a `ToolMessage`",
        "Prose and invalid values are counted separately",
        "At most two calls"
      ],
      hint: "Check `reply.tool_calls` first. An empty list is the third outcome.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# three outcomes, one function: a value, one more try with the error, or an honest
# failure
from collections import Counter
from langchain_core.messages import HumanMessage, ToolMessage

outcomes = Counter()

class NoAnswer(Exception):
    pass

def extract(model, schema, text, tries=2):
    messages = [HumanMessage(text)]
    for n in range(tries):
        reply = model.bind_tools([schema]).invoke(messages)
        if not reply.tool_calls:
            outcomes["prose"] += 1
            messages += [
                reply,
                HumanMessage(
                    f"Call the tool {schema.__name__}. Do not answer in prose."
                ),
            ]
            continue
        c = reply.tool_calls[0]
        try:
            value = schema.model_validate(c["args"])
        except ValidationError as e:
            outcomes["invalid"] += 1
            messages += [
                reply,
                ToolMessage(
                    f"Invalid: {e.errors()[0]['loc']}: {e.errors()[0]['msg']}",
                    tool_call_id=c["id"],
                ),
            ]
            continue
        outcomes["ok, try %d" % (n + 1)] += 1
        return value
    raise NoAnswer(f"no valid {schema.__name__} after {tries} tries")

right, wrong = ask(call("MovieReview", **good)), ask(
    call("MovieReview", **{**good, "rating": 48.8})
)
for script in ([right], [wrong, right], [prose, right], [prose, prose]):
    try:
        print(extract(FakeChatModel(script), MovieReview, "Review Inception"))
    except NoAnswer as e:
        print("NoAnswer:", e)
print(dict(outcomes))`,
        out: `title='Inception' rating=8.8 recommended=True
title='Inception' rating=8.8 recommended=True
title='Inception' rating=8.8 recommended=True
NoAnswer: no valid MovieReview after 2 tries
{'ok, try 1': 1, 'invalid': 1, 'ok, try 2': 2, 'prose': 3}`,
        notes: [
          {
            t: "p",
            text: "`None` never leaves the function. The caller gets a valid object or an exception."
          },
          {
            t: "p",
            text: "The model reads its own mistake in a `ToolMessage`. That is more precise than *try again*."
          },
          {
            t: "p",
            text: "The counter separates *prose* from *invalid*. They have different causes: the prompt, or the schema."
          },
          { t: "p", text: "Two tries are enough. If the second one fails, the third one rarely helps." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: AttributeError on NoneType, once a week",
      body: [
        {
          t: "p",
          text: "A review-extraction service raises `AttributeError: 'NoneType' object has no attribute 'title'` roughly once a week. The traceback points at the database write, which is nowhere near the model call, and the inputs that trigger it look unremarkable."
        },
        {
          t: "p",
          text: "The cause is upstream: `with_structured_output` returned `None` because the model answered in prose rather than calling the tool, and the `None` travelled several function calls before anyone dereferenced it. The inputs look unremarkable because they are — the distinguishing feature is usually that the text contains no movie to review, so the model quite reasonably said so."
        },
        {
          t: "p",
          text: "The one-line fix is a `None` check at the call site. The better fix is to make declining representable: a wrapper schema with `found: bool` and an optional review means the model has a way to express “there is nothing here” inside the type system, the pipeline gets a valid object on every call, and a `None` afterwards means something is actually broken rather than that the model was being sensible."
        }
      ]
    }
  ],
  takeaways: [
    "**`with_structured_output` binds your schema as a tool** — the model emits a tool call and the arguments are validated, so there is no string to parse.",
    "**That removes every failure mode in 1.4 at once**, including the silent truncation repair.",
    "**The docstring and Field descriptions are prompt**, not documentation — they are sent to the model as the tool schema, so the schema and the prompt cannot drift apart.",
    "**Constraints in `Field()` are enforced**: a rating of 48.8 against `ge=1, le=10` raises ValidationError rather than becoming your data.",
    "**A constraint in prompt text is a request; a constraint in the schema is a request and a guarantee.**",
    "**A structured-output call has three outcomes**: a valid object, a ValidationError, and `None`.",
    "**`None` is returned when the model answers in prose instead of calling the tool**, which models do for ordinary reasons.",
    "**`include_raw` reports `parsed=None` and `parsing_error=None` together** — both accurate, since nothing was offered to the parser.",
    "**The symptom is an AttributeError on NoneType downstream**, nowhere near the cause.",
    "**The best fix is a schema that can decline** — `found: bool` plus an optional payload turns three outcomes back into two.",
    "**Three mechanisms sit underneath** — tool calling, JSON mode, prompt-and-parse — and the library picks the strongest the model supports.",
    "**So the same line gives a different guarantee on a different model**; a provider swap changes the failure rate without changing the source.",
    "**A `Literal` is communicated and enforced from one declaration**, which prompt text cannot do."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "The model answers in prose instead of calling the bound schema tool. What does `with_structured_output` return?",
        options: [
          "An OutputParserException, since the response did not match the schema",
          "`None`, with no exception — and include_raw reports parsing_error as None too",
          "A partially populated object with missing fields set to None",
          "The raw AIMessage, so the caller can decide what to do"
        ],
        answer: 1,
        why: "There was no tool call to read, so nothing reached the parser — which means `parsing_error` is correctly empty while `parsed` is also empty. Both values are accurate and the combination is the problem: a None travels into the pipeline with no signal attached. That makes three outcomes rather than two, and code written for a valid object or an exception will fail downstream with an AttributeError on NoneType."
      },
      {
        stem: "Why put `ge=1, le=10` in Field() rather than “rate out of ten” in the system prompt?",
        options: [
          "It is shorter and keeps the prompt on task",
          "The schema is both sent and enforced",
          "Tool-calling models ignore prompt text",
          "Pydantic clamps values into the range"
        ],
        answer: 1,
        why: "The Field constraint appears in the tool schema the model reads, so it does everything the prompt sentence does, and it is enforced when the arguments come back, so a model returning 48.8 raises instead of writing bad data. Prompt text can only ask. Nothing is coerced — an out-of-range value is a ValidationError, which is the behaviour you want over a silently clamped number."
      },
      {
        stem: "What is the best way to handle the `None` outcome?",
        options: [
          "Wrap it in try/except and treat None as an error",
          "Let the schema decline: `found: bool` plus payload",
          "Retry the call until the model makes a tool call",
          "Use include_raw and parse the prose as a fallback"
        ],
        answer: 1,
        why: "The model declining is frequently the correct behaviour — there may genuinely be no movie in the text — so treating it as an error or retrying it fights the model rather than the bug. Making refusal representable inside the schema collapses three outcomes back to two: every call returns a valid object, and a None afterwards means something is actually broken rather than that the model was being sensible."
      },
      {
        stem: "You migrate to a provider without tool calling. Your code is unchanged. What happens?",
        options: [
          "Nothing: it abstracts the difference completely",
          "The guarantee weakens; failure rates quietly rise",
          "The call raises NotImplementedError at startup",
          "LangChain falls back to returning raw strings"
        ],
        answer: 1,
        why: "The library picks the strongest mechanism the model supports, which is good engineering with a consequence: the same source line carries a different guarantee on a different model. Dropping from tool calling to prompt-and-parse reintroduces every text-parsing failure mode from 1.4, and it surfaces as a rising failure rate rather than as anything visible in a diff — so it is worth measuring across a provider swap rather than discovering later."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Structured output",
    questions: [
      {
        level: "core",
        q: "How does with_structured_output work, and why prefer it to a parser?",
        strong: "A strong answer explains the tool binding and what it eliminates.",
        answer: [
          {
            t: "p",
            text: "It binds your schema as a tool definition rather than asking for JSON in the prompt. The model emits a tool call, the call's arguments come back as structured data, and Pydantic validates them into your type. The model's text content is empty — there is never a string, so there is nothing to parse."
          },
          {
            t: "p",
            text: "That is the reason to prefer it. Every failure mode of text parsing disappears at once: code fences, preambles, single quotes, trailing commas. Including the worst one, which is that a JSON parser silently repairs truncated output — a rating cut off at eight-point parses as eight, a different number with no error raised."
          },
          {
            t: "p",
            text: "A detail I would mention because people miss it: the class docstring and the Field descriptions are sent to the model as the tool schema. They are prompt, not documentation. That is a nice property, because the schema and the instructions cannot drift apart the way a parser and its format instructions can."
          },
          {
            t: "p",
            text: "And constraints become real. Field with ge one and le ten is both a request — it is in the schema the model sees — and a guarantee, because a model returning 48.8 raises a ValidationError rather than having its answer written to your database."
          }
        ]
      },
      {
        level: "advanced",
        q: "We get AttributeError on NoneType once a week, deep in the write path. Where would you look?",
        strong: "A strong answer identifies the third outcome and fixes it in the schema.",
        answer: [
          {
            t: "p",
            text: "At the structured-output call, several frames upstream. A structured-output call has three outcomes and most code is written for two: a valid object, a ValidationError, and None. The None happens when the model answers in prose instead of calling the tool, and it then travels through however many function calls before someone dereferences it — which is why the traceback points at the write and not at the cause."
          },
          {
            t: "p",
            text: "What makes it hard to spot is that the diagnostic channel agrees that nothing is wrong. I checked this: with include_raw on, you get parsed equal to None and parsing_error also equal to None. Both are accurate — nothing failed to parse because nothing was offered to the parser — so the one place you would look for an explanation is empty."
          },
          {
            t: "p",
            text: "The inputs look unremarkable because they are. The usual distinguishing feature is that the text contains nothing to extract, so the model quite reasonably says so in prose rather than inventing a tool call. It is behaving well."
          },
          {
            t: "p",
            text: "So the one-line fix is a None check at the call site, and the fix I would actually make is to give the schema a way to decline — a wrapper with a found boolean and an optional payload. Then refusal is a valid object the pipeline can branch on, every call returns something, and a None afterwards means something is genuinely broken instead of meaning the model was being sensible."
          }
        ]
      },
      {
        level: "advanced",
        q: "What changes about structured output when you swap provider?",
        strong: "A strong answer names the three mechanisms and the invisible regression.",
        answer: [
          {
            t: "p",
            text: "The guarantee, without the code changing. There are three mechanisms underneath: binding the schema as a tool, which is strongest; the provider's JSON mode, which guarantees valid JSON but not that it matches your schema; and prompt-and-parse, which puts format instructions in the prompt and parses the text, which is the weakest and reintroduces every parsing failure mode."
          },
          {
            t: "p",
            text: "with_structured_output picks the strongest the model supports. That is the right design, and the consequence is that the same source line means something different on a different model. A migration from a tool-calling model to one without it silently drops you to prompt-and-parse."
          },
          {
            t: "p",
            text: "The way it surfaces is a rising rate of None and ValidationError, which looks like a quality regression rather than an architecture change, and nothing in the diff explains it. So I would treat it as a thing to measure deliberately across a swap: run the same evaluation set on both, compare the rate of valid objects, and know the number before shipping rather than inferring it from a dashboard three weeks later."
          },
          {
            t: "p",
            text: "If the target provider does not support tool calling, I would want that written down as a known limitation with the measured failure rate next to it, because the mitigation is different — at that point you are back to needing a fixing parser and a repair counter, which is a different operational posture from one where the schema is enforced."
          }
        ]
      }
    ]
  }
});
