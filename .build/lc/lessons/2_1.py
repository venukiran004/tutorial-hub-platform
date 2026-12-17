from mk import *
p = Patch("2.1")
p.code("The same six, checked on", "The same six, checked on five kinds of object (executed)", '''
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import Runnable, RunnableLambda
from fake import FakeChatModel
prompt, model = ChatPromptTemplate.from_template("{q}"), FakeChatModel(["answer"])
METHODS = ("invoke", "batch", "stream", "ainvoke", "abatch", "astream")
objects = {"ChatPromptTemplate": prompt, "FakeChatModel": model, "StrOutputParser": StrOutputParser(), "RunnableLambda": RunnableLambda(str), "a whole chain": prompt | model | StrOutputParser()}
for name, o in objects.items():
    print(f"{name:19}", "has all six" if all(callable(getattr(o, m, None)) for m in METHODS) else "INCOMPLETE", "| with_retry:", hasattr(o, "with_retry"))
''', "The last row is the one that matters.")
p.run("A Runnable in four lines")
p.code("Two different things", "Two different things (executed)", '''
upper = RunnableLambda(str.upper)
print(upper.map().invoke(["a", "b", "c"]), "one call, the input is a list")
print(upper.batch(["a", "b", "c"]), "three calls, at the same time")
print((RunnableLambda(str.split) | upper.map() | "-".join).invoke("only map fits into a chain"))
''', "Identical results, different things entirely.")
p.sol("solution.py", '''
# one step that forwards a stream, and what batch does with slow code
import threading, time
class Exclaim(Runnable):
    def invoke(self, input, config=None, **kw): return input + "!"
    def transform(self, input, config=None, **kw):           # streaming input in, streaming output out
        for piece in input: yield piece
        yield "!"
    def stream(self, input, config=None, **kw): yield from self.transform(iter([input]), config)

chain = prompt | FakeChatModel(["one two three"]) | StrOutputParser()
class Plain(Runnable):
    def invoke(self, input, config=None, **kw): return input + "!"
print("only invoke:   ", list((chain | Plain()).stream({"q": "x"})))
print("with transform:", list((chain | Exclaim()).stream({"q": "x"})))

threads = set()
def slow(x): threads.add(threading.get_ident()); time.sleep(.05); return x
start = time.perf_counter(); RunnableLambda(slow).batch(range(4))
print("four calls that wait:", "concurrent" if time.perf_counter() - start < .15 else "serial", "in", len(threads), "threads")
assert all(hasattr(Exclaim(), m) for m in METHODS)
''', ["A step with only `invoke` collects the stream. With `transform` the pieces pass through.", "`batch` uses threads. That helps code that waits, and it does not help code that calculates.", "The last line checks the contract. Keep such a test next to every custom component."],
      body=["Write one component with only `invoke` and one that also implements `transform`, and compare their streams at the end of a chain. Then find out how `batch` runs your `invoke`."],
      requirements=["The six methods exist on your component", "The stream is not collected", "The number of threads that `batch` used"], hint="`transform` receives an iterator of chunks and yields chunks.")
p.save()
