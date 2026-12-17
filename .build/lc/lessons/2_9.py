from mk import *
p = Patch("2.9")
p.code("One chain, two behaviours", "One chain, two behaviours (executed)", '''
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import ConfigurableField
from fake import FakeChatModel
model = FakeChatModel(["a short answer"]).configurable_fields(script=ConfigurableField(id="answers", name="Answers", description="what the model returns"))
ask = ChatPromptTemplate.from_template("{q}") | model | StrOutputParser()
print(ask.invoke({"q": "x"}), "|", ask.invoke({"q": "x"}, config={"configurable": {"answers": ["another answer"]}}))
''', "Built once. The value changed at call time with nothing rebuilt. With a real model the field is `temperature` or `max_tokens`.")
p.code("A cheap model and a careful", "A cheap model and a careful one (executed)", '''
switchable = FakeChatModel(["a cheap answer"]).configurable_alternatives(ConfigurableField(id="tier"), default_key="cheap", good=FakeChatModel(["a careful answer"]))
chain = ChatPromptTemplate.from_template("{q}") | switchable | StrOutputParser()
print(chain.invoke({"q": "x"}), "|", chain.invoke({"q": "x"}, config={"configurable": {"tier": "good"}}))
try: chain.invoke({"q": "x"}, config={"configurable": {"tier": "best"}})
except ValueError as e: print("unknown tier ->", str(e)[:60])
print("misspelled key ->", chain.invoke({"q": "x"}, config={"configurable": {"teir": "good"}}))
''', "One chain object, two models, selected per request. An unknown **value** is an error. A misspelled **key** is ignored in silence, and the customer gets the cheap model.")
p.code("Naming a run", "Naming a run (executed)", '''
class Show(BaseCallbackHandler):
    def on_chain_start(self, serialized, inputs, *, tags=None, metadata=None, parent_run_id=None, name=None, **kw):
        if parent_run_id is None: print("run_name:", name, "| tags:", sorted(tags), "| tenant:", metadata["tenant"])
chain.with_config(run_name="summarise", tags=["prod", "v2"], metadata={"tenant": "acme"}).invoke({"q": "x"}, config={"callbacks": [Show()]})
''', "No behavioural effect whatsoever. All of it appears in a trace.")
p.sol("solution.py", '''
# one deployed chain: the tier comes from the customer, the prompt from a stable experiment, and keys are checked
import hashlib
prompt = ChatPromptTemplate.from_template("Short: {q}").configurable_alternatives(ConfigurableField(id="prompt"), default_key="a", b=ChatPromptTemplate.from_template("Step by step: {q}"))
cheap, good = FakeChatModel(["cheap"]), FakeChatModel(["good"])
app = prompt | cheap.configurable_alternatives(ConfigurableField(id="tier"), default_key="cheap", good=good) | StrOutputParser()
KNOWN = {s.id for s in app.config_specs}
PLAN = {"acme": "good"}

def config_for(customer, user, **extra):
    variant = "b" if int(hashlib.sha256(f"exp-7:{user}".encode()).hexdigest(), 16) % 100 < 50 else "a"
    c = {"tier": PLAN.get(customer, "cheap"), "prompt": variant, **extra}
    if unknown := set(c) - KNOWN: raise KeyError(f"unknown config {sorted(unknown)}, known: {sorted(KNOWN)}")
    return {"configurable": c, "metadata": {"customer": customer, "variant": variant}, "tags": ["exp-7"]}

for customer, user in (("acme", "ann"), ("other", "ann"), ("other", "eve"), ("other", "eve")):
    c = config_for(customer, user); print(customer, user, c["configurable"], "->", app.invoke({"q": "x"}, config=c))
try: config_for("acme", "ann", teir="good")
except KeyError as e: print(e)
''', ["Nothing is rebuilt. Tier and prompt are chosen for every call.", "The variant depends on a hash of the user, so a person always sees the same one.", "`config_specs` lists the known keys. The check turns a typing error into a real error.", "The variant is also in the metadata. Without it nobody can compare the two groups later."],
      body=["Run one chain for all customers: the plan decides the model, and an experiment decides the prompt. A user must always get the same variant. A misspelled key must be an error."],
      requirements=["One chain object", "A stable variant for each user", "Unknown keys are refused", "The variant is in the metadata of the run"], hint="`app.config_specs` contains every configurable key.")
p.save()
