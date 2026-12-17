from mk import *
p = Patch("2.2")
p.code("Three steps, one sequence", "Three steps, one sequence (executed)", '''
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda, RunnableParallel, RunnablePassthrough
from fake import FakeChatModel
prompt, model = ChatPromptTemplate.from_template("{q}"), FakeChatModel(["an answer"])
chain = prompt | model | StrOutputParser()
print(type(chain).__name__, [type(s).__name__ for s in chain.steps], len(chain.steps))
''', "Three, not two — LangChain flattens rather than building nested pairs.")
p.code("Flattening across a named", "Flattening across a named sub-chain (executed)", '''
inner = prompt | model
outer = inner | StrOutputParser()
print(len(inner.steps), "->", [type(s).__name__ for s in outer.steps])
''', "Extracting a sub-chain into a variable costs nothing structurally.")
p.run("Both coercions in one expression")
p.code("What you can ask a chain", "What you can ask a chain before invoking it (executed)", '''
print("input :", list(chain.get_input_jsonschema()["properties"]))
print("output:", chain.get_output_jsonschema()["type"])
print("nodes :", [n.name for n in chain.get_graph().nodes.values()])
''', "Schema and graph, all available with no execution. `chain.get_graph().draw_mermaid()` returns the same graph as a diagram.")
p.sol("solution.py", '''
# a chain as data: describe it, replace one step, and reject a wrong pipe
from langchain_core.runnables import RunnableSequence

def describe(r, depth=0):
    if isinstance(r, RunnableParallel):
        for k, v in r.steps__.items(): yield "  " * depth + f"{k}:"; yield from describe(v, depth + 1)
    elif isinstance(r, RunnableSequence):
        for s in r.steps: yield from describe(s, depth)
    else: yield "  " * depth + type(r).__name__

rag = {"context": RunnableLambda(lambda q: "some documents") | str.upper, "q": RunnablePassthrough()} | ChatPromptTemplate.from_template("{context}: {q}") | model | StrOutputParser()
print(*describe(rag), sep="\\n")

def swap(chain, old, new): return RunnableSequence(*[new if s is old else s for s in chain.steps])
tested = swap(rag, model, FakeChatModel(["from the test model"]))
print(tested.invoke("hi"), "| the original is unchanged:", rag.invoke("hi"))
try: prompt | 42
except TypeError as e: print("TypeError when the chain is built:", str(e)[:48])
''', ["The dict and the function were converted when the expression was evaluated. The tree shows the real steps.", "A chain is a value, so a test can exchange the model without a patch.", "A wrong element fails at the pipe and not at the first request."],
      body=["Write a function that prints the tree of any chain, with the branches of a fan-out. Then write one that replaces a step and returns a new chain, for use in tests. Finally put something into a pipe that cannot work."],
      requirements=["The tree shows the converted dict and function", "The original chain is not changed", "The error appears while the chain is built"], hint="`RunnableSequence` has `.steps`, and `RunnableParallel` has `.steps__`.")
p.save()
