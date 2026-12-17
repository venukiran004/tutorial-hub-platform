from mk import *
p = Patch("1.2")
p.put("blocks/29/text", "**Google has two ways in, and one package for both.** `ChatGoogleGenerativeAI` from `langchain-google-genai` talks to the Gemini API with a key, or to Vertex AI with a Google Cloud project and its access rights. The older `ChatVertexAI` class lives in a separate package and is being replaced. Amazon works in the same way: `ChatBedrockConverse` uses the AWS account, so it needs credentials and a region and no key from the model's vendor.")
p.code("Three constructions, one request", "Three constructions, one request (executed)", '''
import time
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel

a = ChatPromptTemplate.from_messages([("system", "You are a {role} expert."), ("human", "Explain {topic}.")])
b = ChatPromptTemplate.from_messages([SystemMessage("You are a Python expert."), ("human", "Explain {topic}.")])
c = [SystemMessage("You are a Python expert."), HumanMessage("Explain decorators.")]

model = FakeChatModel(["ok"])
(a | model).invoke({"role": "Python", "topic": "decorators"})
(b | model).invoke({"topic": "decorators"})
model.invoke(c)
for seen in model.seen: print([(m.type, m.content) for m in seen])
''', "Identical. Whatever you built it with, the model gets the same two messages.")
p.code("Batch is not a loop", "Batch is not a loop (executed)", '''
class SlowFake(FakeChatModel):
    def _generate(self, *args, **kw):
        time.sleep(0.12)                                      # a provider needs time; this makes the concurrency visible
        return super()._generate(*args, **kw)

inputs = [f"q{i}" for i in range(6)]
def timed(title, f):
    start = time.perf_counter(); f()
    print(f"{title:14}{time.perf_counter() - start:.2f} s")
timed("loop", lambda: [SlowFake(["a"]).invoke(i) for i in inputs])
timed("batch", lambda: SlowFake(["a"]).batch(inputs))
timed("batch(mc=2)", lambda: SlowFake(["a"]).batch(inputs, config={"max_concurrency": 2}))
''', "About six times faster from one method call. The third line is three waves of two, which is what a rate limit looks like.")
p.code("And the provider classes", "And the provider classes the fake model stands in for (executed without a call)", '''
import os
from langchain.chat_models import init_chat_model
for k in ("OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GOOGLE_API_KEY"): os.environ.setdefault(k, "not-a-real-key")

options = {"timeout": 30, "max_retries": 2}
for name in ("openai:gpt-6-luna", "anthropic:claude-sonnet-5-5", "google_genai:gemini-3.8-flash", "ollama:llama3.1"):
    m = init_chat_model(name, **({} if name.startswith("ollama") else options))
    print(f"{name:32} -> {type(m).__name__}, a BaseChatModel: {isinstance(m, BaseChatModel)}")

from langchain_anthropic import ChatAnthropic                 # the same thing with the class itself
print(ChatAnthropic(model="claude-sonnet-5-5", max_tokens=1024, timeout=30).max_tokens)
''', "Creating a model sends nothing, so this runs without a valid key. The first `invoke` would need one. Model names change often: look them up and keep them in the configuration.")
p.norun("The provider packages, and the three", "The provider packages, and where they stop being interchangeable", '''
# package                        class                     needs
# langchain-openai               ChatOpenAI                OPENAI_API_KEY
# langchain-openai               AzureChatOpenAI           endpoint, API version, and the name of YOUR deployment
# langchain-anthropic            ChatAnthropic             ANTHROPIC_API_KEY
# langchain-google-genai         ChatGoogleGenerativeAI    GOOGLE_API_KEY, or a Google Cloud project for Vertex AI
# langchain-aws                  ChatBedrockConverse       AWS credentials and a region
# langchain-ollama               ChatOllama                a local server, no key

# The interface is the same. These things are not:
#   max_tokens           required by Anthropic, optional elsewhere
#   temperature, top_p   some current models refuse or ignore them
#   system messages      a separate parameter for Anthropic, a message for OpenAI
#   documents, citations the content block has a different shape in each API
#   structured output    native schema, tool call or JSON mode (1.5)
''', "**A chain with text only is portable across these packages.** Test a chain with images or documents once for every provider.")
p.sol("solution.py", '''
# a chat model from scratch: one method, and everything else arrives
class Parrot(BaseChatModel):
    prefix: str = "you said: "
    @property
    def _llm_type(self): return "parrot"
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        text = self.prefix + messages[-1].content
        return ChatResult(generations=[ChatGeneration(message=AIMessage(text, usage_metadata={"input_tokens": len(messages), "output_tokens": 1, "total_tokens": len(messages) + 1}))])

p = Parrot()
print("invoke:", p.invoke("hi").content)
print("batch :", [m.content for m in p.batch(["a", "b"])])
print("stream:", [c.content for c in p.stream("hi")], "- one piece, because _stream is not implemented")
print("chain :", (ChatPromptTemplate.from_template("Say {x}") | p | (lambda m: m.content.upper())).invoke({"x": "hello"}))
print("usage :", p.invoke("hi").usage_metadata)
print("retry :", type(p.with_retry()).__name__, "| fallback:", type(p.with_fallbacks([model])).__name__)
''', ["Only `_generate` and `_llm_type` were written. `batch`, `stream`, async, retries and fallbacks come from the base class.", "`stream` gives one piece. A model that can stream implements `_stream` too (1.7).", "Fill `usage_metadata`, or every cost report above your model shows zero."],
      body=["Write your own chat model that repeats the last message. Implement only what is required, and find out which methods of the protocol you get for free. Report token usage like a real provider."],
      requirements=["Only `_generate` and `_llm_type` are implemented", "`invoke`, `batch` and `stream` work", "It works in a chain", "`usage_metadata` is filled"], hint="Return `ChatResult(generations=[ChatGeneration(message=AIMessage(...))])`.")
p.save()
