from mk import *
p = Patch("1.7")
p.code("Three ways to put a function", "Three ways to put a function in a chain (executed)", '''
import re
from langchain_core.exceptions import OutputParserException
from langchain_core.messages import AIMessage, AIMessageChunk
from langchain_core.output_parsers import BaseOutputParser, StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import Runnable, RunnableGenerator, RunnableLambda
from fake import FakeChatModel

def redact(text: str) -> str:
    return re.sub(r"\\b\\d{4}[- ]?\\d{4}[- ]?\\d{4}[- ]?\\d{4}\\b", "[CARD]", text)

print(RunnableLambda(redact).invoke("charge 4111 1111 1111 1111 today"))
chain = RunnableLambda(lambda d: d["text"]) | redact            # the pipe converts the function
print(chain.invoke({"text": "card 4111111111111111 on file"}), "|", type(chain.steps[-1]).__name__)
''', "A bare function on the right of a pipe becomes a RunnableLambda automatically.")
p.code("Configurable and named", "Configurable and named (executed)", '''
class TruncateWords(Runnable):
    """Keeps the first n words."""
    def __init__(self, n=5): self.n = n
    def invoke(self, input, config=None, **kw):
        words = str(input).split()
        return " ".join(words[:self.n]) + (" ..." if len(words) > self.n else "")
t = TruncateWords(n=4)
print(t.invoke("one two three four five six"), "|", t.batch(["a b c d e", "x y"]))
''', "`batch` was not written. The base class defines it in terms of `invoke`.")
p.code("The bullet-list parser", "The bullet-list parser 1.4 was missing (executed)", '''
class BulletListParser(BaseOutputParser):
    def get_format_instructions(self):
        return "Respond with a markdown bullet list, one item per line, each line starting with '- '."
    def parse(self, text):
        items = [l.strip()[2:].strip() for l in text.splitlines() if l.strip().startswith(("- ", "* "))]
        if not items: raise OutputParserException(f"expected a bullet list, got: {text[:60]!r}")
        return items
bp = BulletListParser()
for text in ("- alpha\\n- beta", "Sure!\\n- alpha\\n- beta\\nHope that helps", "alpha, beta"):
    try: print(bp.parse(text))
    except OutputParserException as e: print("OutputParserException:", str(e).splitlines()[0])
''', "It survives prose on both sides, because it filters lines rather than scanning for a span.")
p.code("The whole chain", "The whole chain (executed)", '''
prompt = ChatPromptTemplate.from_messages([("system", "List three items. {fmt}"), ("human", "{topic}")]).partial(fmt=bp.get_format_instructions())
model = FakeChatModel(["Here you are:\\n- alpha\\n- beta\\n- gamma"])
def pipeline(last): return prompt | model | StrOutputParser() | bp | RunnableLambda(lambda items: [i.upper() for i in items]) | last
print([type(s).__name__ for s in pipeline(TruncateWords(n=2)).steps])
print(repr(pipeline(TruncateWords(n=2)).invoke({"topic": "greek letters"})))
''', "No adapter between any pair. Now read that result again.")
p.code("One isinstance check", "One isinstance check (executed)", '''
class TruncateWordsStrict(TruncateWords):
    def invoke(self, input, config=None, **kw):
        if not isinstance(input, str): raise TypeError(f"TruncateWords expected str, got {type(input).__name__}")
        return super().invoke(input, config, **kw)
try: pipeline(TruncateWordsStrict(n=2)).invoke({"topic": "greek letters"})
except TypeError as e: print("TypeError:", e)
''', "A silently wrong answer became a loud failure at the exact step that was misused.")
p.code("A custom chat model that streams", "A custom chat model that streams (executed)", '''
from langchain_core.language_models import BaseChatModel
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult

class MyChat(BaseChatModel):
    @property
    def _llm_type(self): return "my-chat"
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        return ChatResult(generations=[ChatGeneration(message=AIMessage("one two three"))])
    def _stream(self, messages, stop=None, run_manager=None, **kw):
        for piece in ("one ", "two ", "three"):                                   # normally: the stream of your API
            chunk = ChatGenerationChunk(message=AIMessageChunk(content=piece))
            if run_manager: run_manager.on_llm_new_token(piece, chunk=chunk)       # tell the callbacks
            yield chunk
pieces = list(MyChat().stream("hi"))
print([c.content for c in pieces])
total = pieces[0]
for c in pieces[1:]: total += c
print(type(total).__name__, repr(total.content))
''', "**The chunk type is load-bearing: `AIMessageChunk` defines addition, so a stream can be added up to one final message.** `AIMessage` does not.")
p.sol("solution.py", '''
# a redactor that works on a stream, although a card number can be split between two chunks
def redact_stream(chunks):
    held = ""
    for c in chunks:
        held += c
        cut = len(held)
        while cut and (held[cut - 1].isdigit() or held[cut - 1] in " -"): cut -= 1      # digits at the end may be the start of a card
        if cut: yield redact(held[:cut]); held = held[cut:]
    if held: yield redact(held)

pieces = ["Your card 4111 11", "11 1111 11", "11 was ", "charged."]
def source(_):
    yield from pieces
def one_by_one(chunks):
    for c in chunks: yield redact(c)
naive = RunnableGenerator(source) | RunnableGenerator(one_by_one)
safe = RunnableGenerator(source) | RunnableGenerator(redact_stream)
print("chunk by chunk:", "".join(naive.stream("")))
print("with a buffer: ", list(safe.stream("")))
assert "".join(safe.stream("")) == redact("".join(pieces))
''', ["The naive version lets the number through, because no single chunk contains all of it.", "The buffer holds back only digits, spaces and hyphens at the end. Everything else goes out at once.", "The test compares the stream with the result for the whole text. That is the property to keep.", "`RunnableGenerator` turns a generator into a step that does not stop the stream (2.7)."],
      body=["Write a step that removes card numbers from a **stream**. A number can be split across chunks, and the stream must not be collected first. Show that the simple version leaks the number."],
      requirements=["The output is still a stream", "A split number is found", "Only as much text as necessary is held back", "The joined stream equals the redacted full text"], hint="Hold back the end of the buffer as long as it could be the beginning of a card number.")
p.save()
