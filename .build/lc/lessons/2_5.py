from mk import *
p = Patch("2.5")
p.code("Conditions and chains, in order", "Conditions and chains, in order (executed)", '''
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableBranch, RunnableLambda, RunnablePassthrough
from fake import FakeChatModel
def specialist(name): return RunnableLambda(lambda x: f"{name}: help")
math_chain, code_chain, general = specialist("MATH"), specialist("CODE"), specialist("GENERAL")

branch = RunnableBranch((lambda x: "math" in x["topic"].lower(), math_chain),
                        (lambda x: "code" in x["topic"].lower(), code_chain),
                        general)                               # the default: last, and without a condition
TOPICS = ("Math", "Code review", "Weather")
for t in TOPICS: print(f"{t:12} -> {branch.invoke({'topic': t})}")
''', "Evaluated top to bottom; the first matching condition wins.")
p.code("The same router, as ordinary", "The same router, as ordinary Python (executed)", '''
def route(x):
    t = x["topic"].lower()
    if "math" in t: return math_chain
    if "code" in t: return code_chain
    return general
router = RunnableLambda(route)
print("same answers:", all(router.invoke({"topic": t}) == branch.invoke({"topic": t}) for t in TOPICS))
try: RunnableBranch((lambda x: True, math_chain))
except ValueError as e: print("no default ->", e)
''', "Identical behaviour. LCEL invokes a Runnable returned from a RunnableLambda.")
p.code("An honest default", "An honest default (executed)", '''
safe = RunnableBranch((lambda x: "math" in x["topic"].lower(), math_chain), RunnableLambda(lambda x: "I am not sure which specialist handles that."))
print(safe.invoke({"topic": "Weather"}))
''', "A default that declines beats a default that guesses.")
p.sol("solution.py", '''
# a model as the router, with a closed set of labels, and a counter for what it cannot decide
from collections import Counter
from typing import Literal, get_args
Label = Literal["billing", "technical", "account"]
SPECIALISTS = {name: specialist(name.upper()) for name in get_args(Label)}
fired = Counter()

def decide(x):
    label = x["label"].strip().lower().rstrip(".")
    fired[label if label in SPECIALISTS else "unknown"] += 1
    return SPECIALISTS.get(label, RunnableLambda(lambda x: f"A colleague will answer: {x['question']}"))

model = FakeChatModel(["billing", "Technical.", "It depends on the case", "account"])
classify = ChatPromptTemplate.from_template("One of {labels}. Question: {question}").partial(labels=", ".join(SPECIALISTS)) | model | StrOutputParser()
app = RunnablePassthrough.assign(label=classify) | RunnableLambda(decide)
for q in ("charged twice", "error 500", "hello?", "new email address"): print(f"{q:18} -> {app.invoke({'question': q})}")
print(dict(fired), f"| unknown: {fired['unknown'] / fired.total():.0%}")
''', ["The label and the question are both needed after the classification, so `assign` keeps them together.", "Small differences such as a capital letter or a full stop are cleaned. Everything else is *unknown*.", "The rate of *unknown* is the number to watch. A general chain as default would hide it.", "With a real model bind the labels as a schema (1.5). The check stays, because a schema can also fail."],
      body=["Build a router in which a model chooses one of three labels. Accept harmless variants of a label, send everything else to a person, and count how often that happens."],
      requirements=["The labels are defined in one place", "The question is still available after the classification", "An unknown label never reaches a specialist", "The share of unknown labels is reported"], hint="`RunnablePassthrough.assign(label=…)` keeps the question next to the label.")
p.save()
