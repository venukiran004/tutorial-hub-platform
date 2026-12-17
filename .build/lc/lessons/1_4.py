from mk import *
p = Patch("1.4")
p.code("JsonOutputParser on realistic", "JsonOutputParser on realistic output (executed)", '''
from langchain_core.exceptions import OutputParserException
from langchain_core.output_parsers import CommaSeparatedListOutputParser, JsonOutputParser, PydanticOutputParser
J = '{"title": "Inception", "rating": 8.8}'
OUTPUTS = {"clean json": J, "fenced json": f"```json\\n{J}\\n```", "fenced, no lang": f"```\\n{J}\\n```", "prose THEN json": f"Here is the review:\\n{J}",
           "json THEN prose": f"{J}\\nHope that helps!", "single quotes": J.replace('"', "'"), "trailing comma": J.replace("}", ",}"),
           "truncated": J[:-3], "prose only": "I would give it 8.8 out of 10."}
def attempt(parser, text):
    try: return f"OK    {parser.parse(text)}"
    except OutputParserException: return "FAIL  OutputParserException"
for name, text in OUTPUTS.items(): print(f"{name:16} {attempt(JsonOutputParser(), text)}")
''', "Five parsed, four raised. Rows 4, 5 and 8 are the ones to look at twice.")
p.code("Four truncated outputs", "Four truncated outputs, four silent repairs (executed)", '''
for text, cut in (('{"title": "Inception", "rating": 8.', "mid-number"), ('{"title": "Inception", "rating": 8.8', "before the brace"), ('{"title": "Inc', "mid-string"), ('{"a": 1, "b": [1, 2', "mid-array")):
    print(f"{cut:17} {text!r:40} -> {JsonOutputParser().parse(text)}")
''', "None of these raise. Two of them return a different value from the one the model was producing.")
p.code("CommaSeparatedListOutputParser", "CommaSeparatedListOutputParser (executed)", '''
for text in ("a, b, c", "a,b,c", "1. a\\n2. b", "- a\\n- b", "a, b, and c"):
    print(f"{text!r:15} -> {CommaSeparatedListOutputParser().parse(text)}")
''', "It splits on commas and nothing else.")
p.code("What the parser asks for", "What the parser asks for (executed)", '''
from pydantic import BaseModel, field_validator
class Order(BaseModel):
    order_id: str
    amount: float
    @field_validator("order_id")
    @classmethod
    def prefixed(cls, v):
        if not v.startswith("ORD-"): raise ValueError("order_id must start with ORD-")
        return v
parser = PydanticOutputParser(pydantic_object=Order)
print(JsonOutputParser(pydantic_object=Order).get_format_instructions()[:520], "...")
''', "Note that it explicitly forbids the preamble that breaks the parse.")
p.code("The two repair parsers", "The two repair parsers, and what each one is told (executed)", '''
from langchain_classic.output_parsers import OutputFixingParser, RetryWithErrorOutputParser      # legacy package, still maintained
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel

bad = '{"order_id": "4471", "amount": 12.5}'                  # valid JSON, wrong value
fixer, retrier = (FakeChatModel(['{"order_id": "ORD-4471", "amount": 12.5}']) for _ in range(2))
print(OutputFixingParser.from_llm(parser=parser, llm=fixer).parse(bad))
question = ChatPromptTemplate.from_template("Extract the order from: {text}").invoke({"text": "order ORD-4471 for 12.50"})
print(RetryWithErrorOutputParser.from_llm(parser=parser, llm=retrier).parse_with_prompt(bad, question))
for name, m in (("fixing", fixer), ("retry ", retrier)):
    print(name, "was told the original question:", "ORD-4471 for 12.50" in m.seen[0][-1].content)
''', "`OutputFixingParser` sees only the bad output; `RetryWithErrorOutputParser` sees the original **prompt** as well. In new code prefer structured output (1.5), and send the error back to the model yourself.")
p.sol("solution.py", '''
# a parser that does not repair in silence: it finds the JSON, refuses truncation, validates, and counts
import json
from collections import Counter
from langchain_core.output_parsers import BaseOutputParser
from pydantic import ValidationError
stats = Counter()

class StrictJson(BaseOutputParser):
    schema_: type
    def parse(self, text):
        start = text.find("{")
        if start < 0: stats["no json"] += 1; raise OutputParserException("no JSON in the answer", llm_output=text)
        try: data, end = json.JSONDecoder().raw_decode(text[start:])          # the strict decoder: no guessing
        except json.JSONDecodeError as e: stats["broken"] += 1; raise OutputParserException(f"broken JSON: {e}", llm_output=text) from e
        try: value = self.schema_.model_validate(data)
        except ValidationError as e: stats["invalid"] += 1; raise OutputParserException(str(e.errors()[0]["msg"]), llm_output=text) from e
        stats["clean" if text.strip() == text[start:start + end].strip() else "had extra text"] += 1
        return value

class Review(BaseModel):
    title: str
    rating: float
strict = StrictJson(schema_=Review)
for name, text in OUTPUTS.items(): print(f"{name:16} {attempt(strict, text)}")
print(dict(stats))
''', ["Text before the JSON is accepted now, because the parser looks for the first brace.", "The truncated output fails. `JsonOutputParser` returned 8 there.", "The counter shows how often the model ignores the instructions. A rising number is a warning before the failures come.", "If the output is cut because of `max_tokens`, check `response_metadata` for the finish reason too."],
      body=["Write a parser that accepts text around the JSON, refuses truncated JSON, validates against a Pydantic model and counts every kind of problem. Run it on the nine outputs of this lesson."],
      requirements=["Text before and after the JSON is fine", "Truncated output raises", "The schema is checked", "Counters for each outcome"], hint="`json.JSONDecoder().raw_decode(text)` reads one value and returns where it ended.")
p.save()
