from mk import *
p = Patch("1.1")
p.run("A composable protocol", "Adding a retry wrapper", "The hand-built chain")
p.code("And a message is not only text", "And a message is not only text (executed)", '''
import base64
from langchain_core.messages import HumanMessage

b64 = base64.b64encode(b"...the bytes of a file...").decode()
receipt = HumanMessage(content=[{"type": "text", "text": "What is the charge on this receipt?"},
                                {"type": "image", "base64": b64, "mime_type": "image/png"}])
voice = HumanMessage(content=[{"type": "audio", "base64": b64, "mime_type": "audio/wav"}])

for m in (HumanMessage("only text"), receipt, voice):
    print(type(m.content).__name__, [block["type"] for block in m.content_blocks], "| text:", repr(m.text))
''', "`content` is a string **or** a list of typed blocks — same message class. These are LangChain's standard blocks; the integration package translates them into the format of its provider. `content_blocks` reads both forms in the same way.")
p.sol("solution.py", '''
# a protocol of twenty lines, a new kind of component, and the point where it breaks
class Parallel(Runnable):
    """Sends one input to several runnables. Nobody planned for it, and it fits."""
    def __init__(self, **branches): self.branches = branches
    def invoke(self, x): return {k: r.invoke(x) for k, r in self.branches.items()}
    def __repr__(self): return "Parallel(%s)" % ", ".join(self.branches)

shout, count = Lambda(str.upper, "shout"), Lambda(len, "count")
c = Lambda(str.strip, "strip") | Parallel(loud=shout | Lambda(lambda s: s + "!", "excl"), size=count) | Lambda(lambda d: f"{d['loud']} ({d['size']})", "join")
print(c); print(c.invoke("  hello "))

providers, kinds = 4, 5
print("adapters without an interface:", providers * kinds, "| implementations with one:", providers + kinds)

class NotARunnable:
    def call(self, x): return x
try: (shout | NotARunnable()).invoke("x")
except AttributeError as e: print("broken contract:", e)
''', ["`Parallel` was written last and needed no change in any other class.", "Everything that has `invoke` can be composed. That single agreement replaces twenty adapters.", "The error appears only when the chain runs. The real library checks at the pipe, when the chain is built."],
      body=["Add a component to the hand-written protocol that sends one input to several branches and collects a dictionary. Use it in the middle of a chain. Then compose something that does not keep the contract, and look at **when** it fails."],
      requirements=["No change to `Runnable`, `Sequence` or `Lambda`", "A branch may be a chain itself", "The number of adapters with and without an interface", "A component without `invoke`, and its error"], hint="The branches are runnables too, so the new class only calls `invoke` on each of them.")
p.save()
