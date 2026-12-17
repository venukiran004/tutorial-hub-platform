EC.receiveLesson({
  id: "1.4",
  lede: "An output parser turns a model's string into something your code can branch on, and the interesting question is not how it works but how it fails. Run nine realistic outputs through `JsonOutputParser` and five parse, four raise — and the two results worth stopping on are both surprises. **Prose *before* the JSON fails and prose *after* it succeeds**, which means “the model added a preamble” breaks your chain and “the model added a sign-off” does not. And **truncated output does not raise at all**: a response cut off by `max_tokens` mid-number turns `\"rating\": 8.` into `8`, a different value, silently, with nothing anywhere reporting a problem.",
  objectives: [
    "Predict which realistic model outputs a JSON parser accepts and rejects",
    "Explain the asymmetry between leading and trailing prose",
    "Recognise that truncation is repaired rather than reported",
    "Name what a list parser returns when the model uses bullets",
    "Price the recovery parsers against the failure rate they fix"
  ],
  prerequisites: ["1.3"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "nine",
      text: "Nine outputs, five parses",
      sub: "What actually arrives from a model"
    },
    {
      kind: "matrix",
      title: "Nine outputs, and the two surprises",
      caption: "Five parsed and four raised. Prose **before** the JSON fails and prose **after** it succeeds — so a preamble breaks the chain and a sign-off does not. And truncation does not raise: `“rating”: 8.` becomes `8`, a different value, silently.",
      cols: ["JsonOutputParser", "what you get"],
      rows: [
        "clean JSON",
        "prose BEFORE the JSON",
        "prose AFTER the JSON",
        "fenced in ```json",
        "truncated mid-number"
      ],
      cells: [
        [{ text: "parses", tone: "good" }, "the right value"],
        [{ text: "RAISES", tone: "crit" }, "a preamble breaks it"],
        [{ text: "parses", tone: "good" }, { text: "a sign-off does not", tone: "warn" }],
        [{ text: "parses", tone: "good" }, "the fence is stripped"],
        [{ text: "parses", tone: "crit" }, { text: "8 instead of 8.4 — SILENT", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-1_4-01-0"
    },
    {
      t: "p",
      text: "A parser's job is to survive what a model really produces, which is rarely the clean JSON the prompt asked for. Here are nine outputs that all occur in practice."
    },
    {
      t: "code",
      lang: "python",
      title: "JsonOutputParser on realistic output (executed)",
      code: `from langchain_core.exceptions import OutputParserException
from langchain_core.output_parsers import (
    CommaSeparatedListOutputParser,
    JsonOutputParser,
    PydanticOutputParser,
)

J = '{"title": "Inception", "rating": 8.8}'
OUTPUTS = {
    "clean json": J,
    "fenced json": f"\`\`\`json\\n{J}\\n\`\`\`",
    "fenced, no lang": f"\`\`\`\\n{J}\\n\`\`\`",
    "prose THEN json": f"Here is the review:\\n{J}",
    "json THEN prose": f"{J}\\nHope that helps!",
    "single quotes": J.replace('"', "'"),
    "trailing comma": J.replace("}", ",}"),
    "truncated": J[:-3],
    "prose only": "I would give it 8.8 out of 10.",
}

def attempt(parser, text):
    try:
        return f"OK    {parser.parse(text)}"
    except OutputParserException:
        return "FAIL  OutputParserException"

for name, text in OUTPUTS.items():
    print(f"{name:16} {attempt(JsonOutputParser(), text)}")`,
      out: `clean json       OK    {'title': 'Inception', 'rating': 8.8}
fenced json      OK    {'title': 'Inception', 'rating': 8.8}
fenced, no lang  OK    {'title': 'Inception', 'rating': 8.8}
prose THEN json  FAIL  OutputParserException
json THEN prose  OK    {'title': 'Inception', 'rating': 8.8}
single quotes    FAIL  OutputParserException
trailing comma   FAIL  OutputParserException
truncated        OK    {'title': 'Inception', 'rating': 8}
prose only       FAIL  OutputParserException`,
      caption: "Five parsed, four raised. Rows 4, 5 and 8 are the ones to look at twice."
    },
    {
      t: "p",
      text: "The good news first: **code fences are handled**, with or without a language tag. That is the single most common thing a model adds and the parser strips it, which is why so many chains work without anyone thinking about it."
    },
    {
      t: "h2",
      n: "02",
      id: "asymmetry",
      text: "Prose before fails, prose after does not",
      sub: "And which one a model does is a property of your prompt"
    },
    {
      kind: "flow",
      title: "Whether your chain works depends on which side the model puts its chattiness",
      caption: "`Here is the review:` followed by valid JSON **raises**. The same JSON followed by `Hope that helps!` **parses fine.** The parser looks for the first JSON-shaped span and reads to the end of it, so **leading prose derails the scan and trailing prose is never reached.** The consequence is uncomfortable: whether your chain works is a property of the prompt and the model version rather than of your code, so **a chain can be stable for months and break on a model update.**",
      cols: 3,
      nodes: [
        { id: "b", label: "Prose BEFORE the JSON", sub: "'Here is the review:'", tone: "crit" },
        { id: "s", label: "The scan starts on the prose", sub: "and derails", tone: "crit" },
        { id: "a", label: "Prose AFTER the JSON", sub: "'Hope that helps!'", tone: "good" },
        { id: "n", label: "Never reached", sub: "the span ended first", tone: "good" },
        { id: "p", label: "So it is a property of the model", sub: "not of your code", tone: "violet" },
        {
          id: "m",
          label: "Stable for months, broken by an update",
          sub: "and nothing in your repo changed",
          tone: "crit"
        }
      ],
      edges: [["b", "s"], ["a", "n"], ["s", "p"], ["n", "p"], ["p", "m"]],
      t: "diagram",
      id: "dg-1_4-02-1"
    },
    {
      t: "callout",
      kind: "insight",
      title: "The parser scans forward and never looks back",
      body: [
        {
          t: "p",
          text: "`Here is the review:` followed by valid JSON raises. The same JSON followed by `Hope that helps!` parses fine. The parser looks for the first JSON-shaped span and reads to the end of it, so leading prose derails the scan while trailing prose is simply never reached."
        },
        {
          t: "p",
          text: "The consequence is uncomfortable: whether your chain works depends on whether the model prefixes or suffixes its chattiness, and that is a property of the prompt and the model version rather than of your code. A chain can be stable for months and break on a model upgrade that changed nothing but the model's habit of introducing itself."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "truncation",
      text: "The failure that is not a failure",
      sub: "The most dangerous behaviour in this lesson"
    },
    {
      kind: "trace",
      title: "Truncation is repaired instead of reported",
      caption: "`JsonOutputParser` uses a **partial** JSON parser because it has to — it is the same parser used to stream, where incomplete input is normal rather than an error. On a non-streamed response that means truncation is **silently repaired**. A rating truncated to `8.` parses as `8`; a title truncated mid-word parses as the truncated word; an unclosed array is closed. **Every one is a plausible value of the right type**, so no downstream validation catches it either.",
      left: "what was cut",
      codeW: 180,
      vars: ["you get", "detectable?"],
      steps: [
        { code: "rating truncated to '8.'", state: ["8", "no - a valid rating"], tone: "crit" },
        { code: "title cut mid-word", state: ["the truncated word", "no - a valid string"], tone: "crit" },
        {
          code: "array left unclosed",
          state: ["closed for you", "no - a valid list"],
          changed: [1],
          tone: "crit",
          note: "and shorter than it was"
        }
      ],
      t: "diagram",
      id: "dg-1_4-03-2"
    },
    {
      t: "p",
      text: "`JsonOutputParser` uses a **partial** JSON parser, because it has to — it is the same parser used to parse incrementally while streaming, where incomplete input is the normal case rather than an error. The consequence on a non-streamed response is that truncation is repaired instead of reported."
    },
    {
      t: "code",
      lang: "python",
      title: "Four truncated outputs, four silent repairs (executed)",
      code: `for text, cut in (
    ('{"title": "Inception", "rating": 8.', "mid-number"),
    ('{"title": "Inception", "rating": 8.8', "before the brace"),
    ('{"title": "Inc', "mid-string"),
    ('{"a": 1, "b": [1, 2', "mid-array"),
):
    print(f"{cut:17} {text!r:40} -> {JsonOutputParser().parse(text)}")`,
      out: `mid-number        '{"title": "Inception", "rating": 8.'    -> {'title': 'Inception', 'rating': 8}
before the brace  '{"title": "Inception", "rating": 8.8'   -> {'title': 'Inception', 'rating': 8.8}
mid-string        '{"title": "Inc'                         -> {'title': 'Inc'}
mid-array         '{"a": 1, "b": [1, 2'                    -> {'a': 1, 'b': [1, 2]}`,
      caption: "None of these raise. Two of them return a different value from the one the model was producing."
    },
    {
      t: "callout",
      kind: "trap",
      title: "8.8 became 8, and nothing reported it",
      body: [
        {
          t: "p",
          text: "A rating truncated to `8.` parses as `8`. A title truncated mid-word parses as the truncated word. An unclosed array is closed. Every one of these is a **plausible value of the right type**, so no validation downstream will catch it either — `8` is a perfectly legal rating."
        },
        {
          t: "p",
          text: "The guard is not a better parser. It is to check **why the model stopped**: a `finish_reason` of `length` means the response was cut off and the parsed object should be discarded regardless of how well-formed it looks. Trusting the parse is the mistake, because the parse succeeded."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "lists",
      text: "List parsing is weaker than it looks",
      sub: "It cannot fail, so it returns something wrong instead"
    },
    {
      kind: "trace",
      title: "A forgiving parser is not a more robust parser",
      caption: "There is a tempting intuition that a forgiving parser is more robust, and these rows show the opposite. **The marker stays attached** — `'1. a\\n2. b'` becomes `['1. a', '2. b']` — and a numbered or bulleted list is exactly what a model produces when asked for a list unless told otherwise. And `'a, b, and c'` yields **`'and c'`**. The parser never raises, so a downstream loop iterates over wrong-shaped data and **the bug surfaces somewhere else entirely.**",
      left: "model output",
      codeW: 170,
      vars: ["parsed as", "right?"],
      steps: [
        { code: "'a, b, c'", state: ["['a','b','c']", "yes"], tone: "good" },
        { code: "'a,b,c'", state: ["['a','b','c']", "yes"], tone: "good" },
        {
          code: "'1. a\\n2. b'",
          state: ["['1. a','2. b']", "no - markers kept"],
          changed: [1],
          tone: "crit"
        },
        { code: "'- a\\n- b'", state: ["['- a','- b']", "no - markers kept"], tone: "crit" },
        {
          code: "'a, b, and c'",
          state: ["['a','b','and c']", "no - 'and c'"],
          changed: [0],
          tone: "crit",
          note: "and it never raises"
        }
      ],
      t: "diagram",
      id: "dg-1_4-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "CommaSeparatedListOutputParser (executed)",
      code: `for text in ("a, b, c", "a,b,c", "1. a\\n2. b", "- a\\n- b", "a, b, and c"):
    print(f"{text!r:15} -> {CommaSeparatedListOutputParser().parse(text)}")`,
      out: `'a, b, c'       -> ['a', 'b', 'c']
'a,b,c'         -> ['a', 'b', 'c']
'1. a\\n2. b'    -> ['1. a', '2. b']
'- a\\n- b'      -> ['- a', '- b']
'a, b, and c'   -> ['a', 'b', 'and c']`,
      caption: "It splits on commas and nothing else."
    },
    {
      t: "p",
      text: "A numbered or bulleted list — which is what a model produces when asked for a list unless told otherwise — comes back as one element per line **with the marker still attached**. And `a, b, and c` yields `and c`. The parser never raises, so a downstream loop iterates over wrong-shaped data and the bug surfaces somewhere else entirely."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "A parser that cannot fail is not safer",
      body: [
        {
          t: "p",
          text: "There is a tempting intuition that a forgiving parser is more robust. These two examples show the opposite: `JsonOutputParser` on truncated input and the list parser on a bulleted list both succeed and both return wrong data, which is strictly worse than raising."
        },
        {
          t: "p",
          text: "The general rule for this module: prefer the mechanism that can refuse. That is why 1.5 is about `with_structured_output`, where a schema violation is a `ValidationError` rather than a plausible-looking dict."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "instructions",
      text: "Format instructions travel with the parser",
      sub: "The parser asks the model to make the parser's job possible"
    },
    {
      kind: "flow",
      title: "A parser and its format instructions must travel together",
      caption: "`get_format_instructions()` returns text the chain injects into the prompt — **the parser telling the model what shape to produce**, and it is explicit about the failure modes above, fences and preambles included. Which makes the practical consequence sharp: **swapping a parser without re-running the prompt is a silent change.** The prompt still asks for the old shape, the new parser expects a different one, and **nothing in the type system connects them.**",
      cols: 3,
      nodes: [
        { id: "g", label: "get_format_instructions()", sub: "the parser's own request", tone: "violet" },
        { id: "i", label: "Injected into the prompt", sub: "fences and preambles covered", tone: "accent" },
        { id: "s", label: "Swap the parser only", sub: "and leave the prompt", tone: "crit" },
        {
          id: "o",
          label: "The prompt asks for the old shape",
          sub: "the parser expects a new one",
          tone: "crit"
        },
        { id: "n", label: "Nothing in the types connects them", sub: "so it is silent", tone: "crit" },
        { id: "t", label: "So move them as a pair", sub: "1.7 puts both in one class", tone: "good" }
      ],
      edges: [["g", "i"], ["s", "o"], ["o", "n"], ["n", "t"], ["i", "t"]],
      t: "diagram",
      id: "dg-1_4-05-4"
    },
    {
      t: "p",
      text: "`get_format_instructions()` returns text that the chain injects into the prompt — the parser telling the model what shape to produce. It is explicit about the failure modes above, including fences and preambles."
    },
    {
      t: "code",
      lang: "python",
      title: "What the parser asks for (executed)",
      code: `from pydantic import BaseModel, field_validator

class Order(BaseModel):
    order_id: str
    amount: float

    @field_validator("order_id")
    @classmethod
    def prefixed(cls, v):
        if not v.startswith("ORD-"):
            raise ValueError("order_id must start with ORD-")
        return v

parser = PydanticOutputParser(pydantic_object=Order)
print(JsonOutputParser(pydantic_object=Order).get_format_instructions()[:520], "...")`,
      out: `STRICT OUTPUT FORMAT:
- Return only the JSON value that conforms to the schema. Do not include any additional text, explanations, headings, or separators.
- Do not wrap the JSON in Markdown or code fences (no \`\`\` or \`\`\`json).
- Do not prepend or append any text (e.g., do not write "Here is the JSON:").
- The response must be a single top-level JSON value exactly as required by the schema (object/array/etc.), with no trailing commas or comments.

The output should be formatted as a JSON instance that conforms to the ...`,
      caption: "Note that it explicitly forbids the preamble that breaks the parse."
    },
    {
      t: "p",
      text: "The practical consequence is that **a parser and its format instructions must travel together**. Swapping a parser without re-running the prompt is a silent change: the prompt still asks for the old shape, the new parser expects a different one, and nothing in the type system connects them."
    },
    {
      t: "h2",
      n: "06",
      id: "recovery",
      text: "What repair costs",
      sub: "An extra model call, and whether that is the right trade"
    },
    {
      kind: "trace",
      title: "Repair is cheap; the deciding factor is whether the failure is visible",
      caption: "At a 5% parse-failure rate a fixing parser costs **1.05 calls per request on average** — cheap enough that cost is not the deciding factor. The deciding factor is **visibility**: a fixing parser converts a loud exception into a silent extra call, so **a parse-failure rate that was an alert becomes a cost line nobody reads.** Which is why the first row wins on a different axis: with `with_structured_output` there is nothing to parse, so there is no failure to make visible.",
      left: "strategy",
      codeW: 190,
      vars: ["calls", "at a 5% failure rate", "failure is"],
      steps: [
        {
          code: "with_structured_output",
          state: ["1", "1.00", "impossible"],
          tone: "good",
          note: "nothing to parse"
        },
        { code: "plain parser, output valid", state: ["1", "1.00", "loud"], tone: "good" },
        { code: "OutputFixingParser", state: ["2", "1.05", "silent"], changed: [2], tone: "crit" },
        {
          code: "RetryOutputParser",
          state: ["2", "1.05", "silent"],
          tone: "crit",
          note: "re-sends the prompt too"
        }
      ],
      t: "diagram",
      id: "dg-1_4-06-5"
    },
    {
      t: "table",
      head: ["Strategy", "Calls", "Extra", "Note"],
      rows: [
        ["`with_structured_output`", "1", "0", "native tool call; nothing to parse"],
        ["plain parser, output valid", "1", "0", "the common case"],
        ["`OutputFixingParser`", "2", "1", "original call plus one repair call"],
        ["`RetryOutputParser`", "2", "1", "repair call also re-sends the original prompt"]
      ]
    },
    {
      t: "p",
      text: "At a 5% parse-failure rate, a fixing parser costs 1.05 calls per request on average — which is cheap enough that cost is not the deciding factor. The deciding factor is **whether the failure is visible**. A fixing parser converts a loud exception into a silent extra call, so a parse failure rate that was an alert becomes a cost line, and a prompt that has quietly started producing preambles can run for months."
    },
    {
      t: "callout",
      kind: "good",
      title: "Use repair, and count the repairs",
      body: [
        {
          t: "p",
          text: "The right configuration is a fixing parser **plus a counter**. Recovering automatically is correct — the user should not see a 500 because the model added a preamble. Not knowing it is happening is not."
        },
        {
          t: "p",
          text: "A rising repair rate is one of the better early-warning signals available, because it moves before accuracy does: the model's output shape drifts before its answers get worse. 4.1 builds the callback that counts it."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The two repair parsers, and what each one is told (executed)",
      code: `from langchain_classic.output_parsers import (
    OutputFixingParser,
    RetryWithErrorOutputParser,
)  # legacy package, still maintained
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel

bad = '{"order_id": "4471", "amount": 12.5}'  # valid JSON, wrong value
fixer, retrier = (
    FakeChatModel(['{"order_id": "ORD-4471", "amount": 12.5}']) for _ in range(2)
)
print(OutputFixingParser.from_llm(parser=parser, llm=fixer).parse(bad))
question = ChatPromptTemplate.from_template("Extract the order from: {text}").invoke(
    {"text": "order ORD-4471 for 12.50"}
)
print(
    RetryWithErrorOutputParser.from_llm(parser=parser, llm=retrier).parse_with_prompt(
        bad, question
    )
)
for name, m in (("fixing", fixer), ("retry ", retrier)):
    print(
        name,
        "was told the original question:",
        "ORD-4471 for 12.50" in m.seen[0][-1].content,
    )`,
      out: `order_id='ORD-4471' amount=12.5
order_id='ORD-4471' amount=12.5
fixing was told the original question: False
retry  was told the original question: True`,
      caption: "`OutputFixingParser` sees only the bad output; `RetryWithErrorOutputParser` sees the original **prompt** as well. In new code prefer structured output (1.5), and send the error back to the model yourself."
    },
    {
      t: "p",
      text: "The difference between the two is which repair is possible. A parser given only the malformed string can fix syntax; one given the prompt as well can fix a **wrong value**, because it can see what was asked. Both cost a model call, which is the measurement above. And a `field_validator` on the schema moves a check the parser cannot make — *“order_id starts with ORD-”* — into the parse itself, so a plausible-looking wrong id fails here rather than three nodes later."
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Find the parse that lies",
      difficulty: "core",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Write a parser that accepts text around the JSON, refuses truncated JSON, validates against a Pydantic model and counts every kind of problem. Run it on the nine outputs of this lesson."
        }
      ],
      requirements: [
        "Text before and after the JSON is fine",
        "Truncated output raises",
        "The schema is checked",
        "Counters for each outcome"
      ],
      hint: "`json.JSONDecoder().raw_decode(text)` reads one value and returns where it ended.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a parser that does not repair in silence: it finds the JSON, refuses truncation,
# validates, and counts
import json
from collections import Counter
from langchain_core.output_parsers import BaseOutputParser
from pydantic import ValidationError

stats = Counter()

class StrictJson(BaseOutputParser):
    schema_: type

    def parse(self, text):
        start = text.find("{")
        if start < 0:
            stats["no json"] += 1
            raise OutputParserException("no JSON in the answer", llm_output=text)
        try:
            data, end = json.JSONDecoder().raw_decode(
                text[start:]
            )  # the strict decoder: no guessing
        except json.JSONDecodeError as e:
            stats["broken"] += 1
            raise OutputParserException(f"broken JSON: {e}", llm_output=text) from e
        try:
            value = self.schema_.model_validate(data)
        except ValidationError as e:
            stats["invalid"] += 1
            raise OutputParserException(
                str(e.errors()[0]["msg"]), llm_output=text
            ) from e
        stats[
            (
                "clean"
                if text.strip() == text[start : start + end].strip()
                else "had extra text"
            )
        ] += 1
        return value

class Review(BaseModel):
    title: str
    rating: float

strict = StrictJson(schema_=Review)
for name, text in OUTPUTS.items():
    print(f"{name:16} {attempt(strict, text)}")
print(dict(stats))`,
        out: `clean json       OK    title='Inception' rating=8.8
fenced json      OK    title='Inception' rating=8.8
fenced, no lang  OK    title='Inception' rating=8.8
prose THEN json  OK    title='Inception' rating=8.8
json THEN prose  OK    title='Inception' rating=8.8
single quotes    FAIL  OutputParserException
trailing comma   FAIL  OutputParserException
truncated        FAIL  OutputParserException
prose only       FAIL  OutputParserException
{'clean': 1, 'had extra text': 4, 'broken': 3, 'no json': 1}`,
        notes: [
          {
            t: "p",
            text: "Text before the JSON is accepted now, because the parser looks for the first brace."
          },
          { t: "p", text: "The truncated output fails. `JsonOutputParser` returned 8 there." },
          {
            t: "p",
            text: "The counter shows how often the model ignores the instructions. A rising number is a warning before the failures come."
          },
          {
            t: "p",
            text: "If the output is cut because of `max_tokens`, check `response_metadata` for the finish reason too."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the rating that was always a whole number",
      body: [
        {
          t: "p",
          text: "An extraction pipeline writes review ratings to a table. Someone notices that ratings are suspiciously often whole numbers — 8 rather than 8.8, 9 rather than 9.2 — but not always, and no errors have ever been logged."
        },
        {
          t: "p",
          text: "This is truncation. `max_tokens` is tight enough that long titles push the rating to the end of the response, where it gets cut mid-decimal, and the partial parser repairs `8.` to `8`. The successes and failures correlate with title length, which is why it looks random and why nobody suspected the parser: the parse never failed."
        },
        {
          t: "p",
          text: "Three things to do. Raise `max_tokens`, which fixes today. Check `finish_reason` and reject anything cut short, which fixes the class. And move to `with_structured_output`, which removes the text-parsing step entirely — 1.5 shows what that does and does not guarantee, including a silent failure of its own."
        }
      ]
    }
  ],
  takeaways: [
    "**Code fences are handled**, with or without a language tag, which is why many chains parse successfully without anyone designing for it.",
    "**Of nine realistic outputs, five parse and four raise** — single quotes, trailing commas, leading prose and prose-only all fail.",
    "**Prose before the JSON fails; prose after it succeeds** — the parser scans forward to the first JSON span and never reaches the suffix.",
    "**So chain stability depends on the model's conversational habits**, which can change on a version upgrade that touched nothing else.",
    "**Truncated output does not raise. It is repaired.** `\"rating\": 8.` parses as `8`, `\"title\": \"Inc` as `'Inc'`, an unclosed array is closed.",
    "**Every repaired value is a legal value of the right type**, so downstream validation will not catch it either.",
    "**The guard is `finish_reason`, not a better parser** — if the model stopped on the token limit, discard the parse however well-formed it looks.",
    "**The list parser splits on commas and nothing else**: bulleted lists keep their markers, and an Oxford comma yields `'and c'`.",
    "**A parser that cannot fail is not safer** — both dangerous cases in this lesson are successes, not exceptions.",
    "**A parser and its format instructions travel together**; swapping one without re-running the prompt is a silent mismatch.",
    "**Recovery parsers cost one extra call** — 1.05 calls per request at a 5% failure rate — so cost is not the deciding factor.",
    "**They convert a loud exception into a silent extra call**, so use them and count them: repair rate moves before accuracy does."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A model returns valid JSON preceded by “Here is the review:”, and on another request the same JSON followed by “Hope that helps!”. What happens?",
        options: [
          "Both parse, as the parser extracts the JSON span",
          "The preamble fails; the sign-off parses",
          "Both fail, as extra text raises an exception",
          "The preamble parses; the sign-off fails"
        ],
        answer: 1,
        why: "The parser looks for the first JSON-shaped span and reads to the end of it, so leading prose derails the scan while trailing prose is never reached. The uncomfortable consequence is that chain stability depends on whether a model prefixes or suffixes its chattiness — a property of the prompt and the model version rather than of your code, so an upgrade that changes nothing but conversational habit can break a chain that ran for months."
      },
      {
        stem: "A response is cut off by max_tokens at `{\"title\": \"Inception\", \"rating\": 8.` What does JsonOutputParser return?",
        options: [
          "It raises OutputParserException on the cut",
          "`{'title': 'Inception', 'rating': 8}`, repaired",
          "`{'title': 'Inception'}`, dropping the field",
          "`None`, with a warning written to the log"
        ],
        answer: 1,
        why: "It uses a partial JSON parser — necessarily, since the same code parses incrementally while streaming, where incomplete input is the normal case. On a non-streamed response that turns truncation into a plausible wrong value: 8.8 becomes 8. Nothing downstream catches it either, because 8 is a legal rating of the right type, which is why the guard has to be `finish_reason` rather than any amount of validation on the parsed object."
      },
      {
        stem: "Why is a parser that never raises not safer than one that does?",
        options: [
          "It is safer: fewer exceptions, fewer failures",
          "Its dangerous cases succeed with wrong data",
          "Exceptions are cheaper to handle than bad values",
          "Forgiving parsers are slower, costing latency"
        ],
        answer: 1,
        why: "Truncated JSON parses to a wrong number and a bulleted list parses to elements with their markers attached — both succeed, both produce data that flows downstream and corrupts something far from the cause. An exception is a diagnosis delivered at the point of failure. That is the argument for preferring mechanisms that can refuse, which is what structured output offers in 1.5."
      },
      {
        stem: "You add an OutputFixingParser to handle a 5% parse-failure rate. What has changed?",
        options: [
          "Cost, materially: the repair doubles spend",
          "A loud failure became a silent extra call",
          "Nothing: it only acts on malformed output",
          "Reliability, as the prompt itself improves"
        ],
        answer: 1,
        why: "At a 5% failure rate the average is 1.05 calls per request, so cost is not the deciding factor. What changes is visibility: an alertable exception becomes a quiet extra model call, and a prompt that has started producing preambles can run for months unnoticed. Use the repair — users should not see a 500 for a preamble — but count it, since repair rate drifts before accuracy does."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Output parsers",
    questions: [
      {
        level: "core",
        q: "How do output parsers fail in practice?",
        strong: "A strong answer separates the raising failures from the silent ones.",
        answer: [
          {
            t: "p",
            text: "In two categories, and the second is the one that matters. I ran nine realistic outputs through JsonOutputParser: five parsed, four raised. The raisers were single quotes, a trailing comma, prose-only, and — interestingly — valid JSON with a preamble in front of it."
          },
          {
            t: "p",
            text: "That one has an asymmetry worth knowing. Prose before the JSON fails and prose after it succeeds, because the parser scans forward to the first JSON-shaped span and reads to its end. So whether your chain works depends on whether the model introduces itself or signs off, which is a property of the prompt and the model version rather than your code. A chain can be stable for months and break on an upgrade that changed nothing but the model's manners."
          },
          {
            t: "p",
            text: "The dangerous category is the one that does not raise. JsonOutputParser uses a partial JSON parser, because the same code parses incrementally during streaming where incomplete input is normal. On a non-streamed response that means truncation gets repaired rather than reported: a rating cut off at eight-point parses as eight. A different number, no exception, and nothing downstream catches it because eight is a perfectly legal rating."
          },
          {
            t: "p",
            text: "So the guard is not a better parser, it is checking finish_reason. If the model stopped because it hit the token limit, I discard the parse no matter how well-formed it looks."
          }
        ]
      },
      {
        level: "advanced",
        q: "Ratings in our extraction table are suspiciously often whole numbers, and nothing is logged. Diagnose it.",
        strong: "A strong answer reaches truncation and explains why it looks random.",
        answer: [
          {
            t: "p",
            text: "My first hypothesis would be truncation being silently repaired, and I would check finish_reason on the raw responses before anything else."
          },
          {
            t: "p",
            text: "The mechanism: max_tokens is tight enough that some responses get cut off, and if the rating is near the end of the JSON it gets cut mid-decimal — eight-point-something becomes eight-point, which the partial parser repairs to eight. No exception is raised because the parse succeeded, and no validation catches it because eight is a legal rating."
          },
          {
            t: "p",
            text: "The reason it looks random rather than systematic is the part I would want the team to see: whether the rating gets truncated depends on how much came before it, so it correlates with title length or summary length rather than with anything about the rating. That makes it look like noise, and it is why nobody suspects the parser — from the outside, parsing has a hundred per cent success rate."
          },
          {
            t: "p",
            text: "Three fixes at different depths. Raise max_tokens, which fixes today. Check finish_reason and reject anything cut short, which fixes the class of bug. And move to structured output, which removes the text-parsing step entirely — though I would say in the same breath that it has a silent failure of its own, which is returning None when the model answers in prose instead of calling the tool."
          }
        ]
      },
      {
        level: "core",
        q: "Would you use an OutputFixingParser?",
        strong: "A strong answer accepts the repair and insists on the counter.",
        answer: [
          {
            t: "p",
            text: "Yes, with a counter on it. The repair itself is clearly right — a user should not get a 500 because the model prefixed its answer with ‘Here is the JSON’, and one extra model call to fix that is a good trade."
          },
          {
            t: "p",
            text: "The cost argument is not the interesting one. At a five per cent failure rate a fixing parser averages 1.05 calls per request, which nobody will notice on a bill. What actually changes is visibility: an exception that was alertable becomes a silent extra call."
          },
          {
            t: "p",
            text: "That matters because output shape drifts before answer quality does. A prompt change, a model upgrade or a shift in input distribution will usually show up as the model starting to add preambles or fences well before it shows up as wrong answers. So repair rate is one of the better early-warning signals available, and a fixing parser without a counter throws that signal away in exchange for the convenience it was added for."
          },
          {
            t: "p",
            text: "The configuration I would want is: fixing parser on, repair rate as a metric, and an alert on the rate rather than on any individual failure. And where the model supports it I would prefer structured output over parsing text at all, since a tool call has nothing to parse."
          }
        ]
      }
    ]
  }
});
