from mk import *
p = Patch("1.5")
p.code("A typed object back", "A typed object back (executed)", '''
from typing import Literal
from pydantic import BaseModel, Field, ValidationError
from langchain_core.output_parsers import PydanticToolsParser
from fake import FakeChatModel, ask, call

class MovieReview(BaseModel):
    """A structured movie review."""
    title: str = Field(description="Movie title")
    rating: float = Field(ge=1, le=10, description="Rating out of 10")
    recommended: bool

def structured(*script):                                      # what with_structured_output(MovieReview, method="function_calling") builds
    model = FakeChatModel(script)
    return model, model.bind_tools([MovieReview]) | PydanticToolsParser(tools=[MovieReview], first_tool_only=True)

model, chain = structured(ask(call("MovieReview", title="Inception", rating=8.8, recommended=True)))
out = chain.invoke("Review the movie Inception")
print(repr(out)); print(out.title, out.rating, out.recommended)
print("the model was offered the tool:", model.tools)
''', "The docstring and every Field description are sent to the model as part of the tool schema. With a real provider, write `model.with_structured_output(MovieReview)`.")
p.code("Four malformed tool calls", "Four malformed tool calls (executed)", '''
good = {"title": "Inception", "rating": 8.8, "recommended": True}
def without(key): return {k: v for k, v in good.items() if k != key}
for name, args in (("rating above le=10", {**good, "rating": 48.8}), ("rating not a number", {**good, "rating": "high"}), ("rating missing", without("rating")), ("recommended missing", without("recommended"))):
    try: print(name, structured(ask(call("MovieReview", **args)))[1].invoke("x"))
    except Exception as e: print(f"{name:20} -> {type(e).__name__} ({(e if isinstance(e, ValidationError) else e.__cause__ or e).errors()[0]['loc'][0] if hasattr(e, 'errors') else str(e)[:50]})")
''', "A model returning 48.8 does not quietly become your data.")
p.code("What a prose answer returns", "What a prose answer returns (executed)", '''
prose = "I'd give Inception about 8.8 out of 10."
print(repr(structured(prose)[1].invoke("Review Inception")))

# with_structured_output(MovieReview, include_raw=True) returns the three parts:
raw = structured(prose)[0].bind_tools([MovieReview]).invoke("x")
error = None
try: parsed = PydanticToolsParser(tools=[MovieReview], first_tool_only=True).invoke(raw)
except ValidationError as e: parsed, error = None, e
print({"raw": raw.content, "parsed": parsed, "parsing_error": error})
''', "parsed is None and parsing_error is None. Both are accurate, and the combination is the problem.")
p.code("A classification schema", "A classification schema (executed)", '''
class Sentiment(BaseModel):
    """Classification with a confidence."""
    sentiment: Literal["positive", "negative", "neutral"]
    confidence: float = Field(ge=0, le=1)
    evidence: list[str] | None = Field(default=None, description="supporting quotes")
print(Sentiment(sentiment="positive", confidence=.91, evidence=["loved it"]))
print(Sentiment(sentiment="positive", confidence=.91))
try: Sentiment(sentiment="mixed", confidence=.5)
except ValidationError as e: print("ValidationError:", e.errors()[0]["msg"])
print("the model is shown:", Sentiment.model_json_schema()["properties"]["sentiment"])
''', "A Literal becomes an enum in the schema the model is shown, and a constraint Pydantic checks.")
p.sol("solution.py", '''
# three outcomes, one function: a value, one more try with the error, or an honest failure
from collections import Counter
from langchain_core.messages import HumanMessage, ToolMessage
outcomes = Counter()

class NoAnswer(Exception): pass

def extract(model, schema, text, tries=2):
    messages = [HumanMessage(text)]
    for n in range(tries):
        reply = model.bind_tools([schema]).invoke(messages)
        if not reply.tool_calls:
            outcomes["prose"] += 1
            messages += [reply, HumanMessage(f"Call the tool {schema.__name__}. Do not answer in prose.")]; continue
        c = reply.tool_calls[0]
        try: value = schema.model_validate(c["args"])
        except ValidationError as e:
            outcomes["invalid"] += 1
            messages += [reply, ToolMessage(f"Invalid: {e.errors()[0]['loc']}: {e.errors()[0]['msg']}", tool_call_id=c["id"])]; continue
        outcomes["ok, try %d" % (n + 1)] += 1
        return value
    raise NoAnswer(f"no valid {schema.__name__} after {tries} tries")

right, wrong = ask(call("MovieReview", **good)), ask(call("MovieReview", **{**good, "rating": 48.8}))
for script in ([right], [wrong, right], [prose, right], [prose, prose]):
    try: print(extract(FakeChatModel(script), MovieReview, "Review Inception"))
    except NoAnswer as e: print("NoAnswer:", e)
print(dict(outcomes))
''', ["`None` never leaves the function. The caller gets a valid object or an exception.", "The model reads its own mistake in a `ToolMessage`. That is more precise than *try again*.", "The counter separates *prose* from *invalid*. They have different causes: the prompt, or the schema.", "Two tries are enough. If the second one fails, the third one rarely helps."],
      body=["Write `extract(model, schema, text)` for all three outcomes. If the model answers in prose or with invalid values, tell it what was wrong and try once more. After that raise an exception. `None` must never be returned."],
      requirements=["A valid object or an exception, nothing else", "The validation error is sent back as a `ToolMessage`", "Prose and invalid values are counted separately", "At most two calls"], hint="Check `reply.tool_calls` first. An empty list is the third outcome.")
p.save()
