EC.receiveLesson({
  id: "1.2",
  lede: "A chat model in LangChain is one method: a function from a list of messages to a message. Everything else on it — batch, stream, async, tool binding, structured output, retries, fallbacks — is given to you by the base class once you implement that one. This lesson implements it, which is both how the course gets a model it can run without an API key and the clearest possible view of the contract. It also establishes the fact that organises all of Phase 1: **the model never sees your chain.** Three completely different constructions — a two-variable template, a one-variable template, a hand-built list — produce a message list that is identical in every respect, because templates and chains are machinery for producing one list, and the list is all that is sent.",
  objectives: [
    "Name the four message types and say what each is for",
    "Implement a chat model and list what the base class then provides free",
    "Explain why a tool call is an assistant message rather than a message type",
    "Show that different chain constructions converge on the same message list",
    "Distinguish what invoke, batch and stream each guarantee, with timings"
  ],
  prerequisites: ["1.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "messages",
      text: "Four message types",
      sub: "The vocabulary every later lesson uses"
    },
    {
      kind: "flow",
      title: "A class per role, so something downstream can pattern-match on it",
      caption: "A conversation is a list, and each entry has a role. **The framework gives each role a class rather than a dict key**, which is what lets a parser or a graph pattern-match on it later — `isinstance(m, ToolMessage)` is a branch you can write, and `m[\"role\"] == \"tool\"` is a string comparison you can misspell. The fourth is the one with real structure: a `ToolMessage` is tied back to the call that produced it by `tool_call_id`.",
      cols: 4,
      nodes: [
        { id: "s", label: "SystemMessage", sub: "frames the whole conversation", tone: "accent" },
        { id: "h", label: "HumanMessage", sub: "what the user said", tone: "accent" },
        { id: "a", label: "AIMessage", sub: "the reply, or a tool it wants to call", tone: "violet" },
        { id: "t", label: "ToolMessage", sub: "tied back by tool_call_id", tone: "violet" },
        { id: "p", label: "So you can branch on type", sub: "not on a string key", tone: "good" }
      ],
      edges: [["s", "h"], ["h", "a"], ["a", "t"], ["t", "p"]],
      t: "diagram",
      id: "dg-1_2-01-1"
    },
    {
      t: "p",
      text: "A conversation is a list. Each entry has a role, and LangChain gives each role a class rather than a dict key, which is what lets a parser or a graph pattern-match on it later."
    },
    {
      t: "table",
      head: ["Class", "Role", "What it is for"],
      rows: [
        ["`SystemMessage`", "system", "instructions that frame the whole conversation"],
        ["`HumanMessage`", "user", "what the user said"],
        ["`AIMessage`", "assistant", "what the model said — or which tool it wants to call"],
        ["`ToolMessage`", "tool", "the result of a tool call, tied back by `tool_call_id`"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "A tool call is not a fifth message type",
      body: [
        {
          t: "p",
          text: "This trips people up and it matters for the whole of module 3. When a model decides to call a tool, what comes back is an **`AIMessage` with empty content and a populated `tool_calls` list**. It is an assistant turn whose content happens to be a request rather than prose."
        },
        {
          t: "p",
          text: "The result then comes back as a `ToolMessage` carrying the `tool_call_id` that ties it to the specific call. Two messages, both ordinary, linked by an id — that is the entire tool protocol, and 3.2 follows one through a full round trip."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "contract",
      text: "A model is one method",
      sub: "And the base class does the rest"
    },
    {
      kind: "layers",
      title: "One method, and everything the base class gives you",
      caption: "You implement `_generate` — a function from a list of messages to a message. Every other capability on a chat model is inherited, which is why a thirty-line fake model supports batching, streaming and tool binding without another line.",
      items: [
        {
          label: "with_retry · with_fallbacks",
          sub: "resilience, composed as methods",
          tone: "violet",
          side: "free"
        },
        {
          label: "bind_tools · with_structured_output",
          sub: "the tool protocol",
          tone: "teal",
          side: "free"
        },
        { label: "batch · abatch", sub: "concurrency over a list of inputs", tone: "good", side: "free" },
        {
          label: "stream · astream · ainvoke",
          sub: "incremental and async delivery",
          tone: "good",
          side: "free"
        },
        {
          label: "_generate(messages) -> ChatResult",
          sub: "the ONE method you write",
          tone: "accent",
          side: "yours"
        }
      ],
      t: "diagram",
      id: "dg-1_2-02-0"
    },
    {
      t: "p",
      text: "The contract for a chat model is smaller than it looks. Implement `_generate`, which takes a list of messages and returns a result wrapping one message, and `BaseChatModel` supplies everything else."
    },
    {
      t: "code",
      lang: "python",
      title: "The scripted model this course runs on",
      code: `from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult

class FakeChatModel(BaseChatModel):
    """Replays \`script\` one entry per call, and records what it was asked."""

    script: list = []
    seen:   list = []      # every message list this model received
    calls:  int  = 0

    @property
    def _llm_type(self):
        return "fake-chat-model"

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        object.__setattr__(self, "seen", list(self.seen) + [list(messages)])
        idx = min(self.calls, len(self.script) - 1)
        object.__setattr__(self, "calls", self.calls + 1)
        out = self.script[idx]
        msg = out if isinstance(out, AIMessage) else AIMessage(content=str(out))
        return ChatResult(generations=[ChatGeneration(message=msg)])`,
      hl: [15, 16, 21],
      caption: "One required method. The `seen` list is what makes it a teaching instrument rather than just a stub."
    },
    {
      t: "p",
      text: "Implementing that one method produces an object with the full protocol on it: `invoke`, `batch`, `stream`, the async form of each, plus `bind_tools`, `with_structured_output`, `with_retry` and `with_fallbacks`. None of those were written here. They are defined once on the base class, in terms of `_generate`, which is 1.1's argument arriving in concrete form."
    },
    {
      t: "callout",
      kind: "note",
      title: "What is faked, exactly",
      body: [
        {
          t: "p",
          text: "Only token generation. The message objects, the prompt templating, the parsing, the composition, the streaming machinery, the callback events, the tool protocol and — later — the entire LangGraph state machine are the real library doing real work."
        },
        {
          t: "p",
          text: "So when a lesson prints a trace, that trace is real. What is scripted is what a model would have said, which means any claim about **what the model decides** is a claim this course cannot verify and will say so. Claims about **what the machinery does with a decision** are verified by construction."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "flat",
      text: "The model never sees your chain",
      sub: "The fact that organises all of Phase 1"
    },
    {
      kind: "flow",
      title: "The model receives a flat list of messages and nothing else",
      caption: "Templates, partial variables, few-shot examples, message placeholders and chains are **all machinery for producing one thing**: a flat list of messages. Three quite different constructions produce byte-identical lists here. **The model does not receive your variables, your template, your chain structure or your intentions** — which is why the single most useful debugging move in this course is to render the prompt and look at the list.",
      cols: 3,
      nodes: [
        { id: "t", label: "A template with variables", sub: "one construction", tone: "accent" },
        { id: "p", label: "A partial plus a placeholder", sub: "another", tone: "accent" },
        { id: "c", label: "A chain of three steps", sub: "a third", tone: "accent" },
        { id: "l", label: "All three produce the same list", sub: "byte-identical", tone: "violet" },
        {
          id: "m",
          label: "The model sees only that",
          sub: "not the structure that built it",
          tone: "good"
        },
        { id: "d", label: "So render it and look", sub: "the best debugging move here", tone: "teal" }
      ],
      edges: [["t", "l"], ["p", "l"], ["c", "l"], ["l", "m"], ["m", "d"]],
      t: "diagram",
      id: "dg-1_2-03-2"
    },
    {
      t: "p",
      text: "Templates, partial variables, few-shot examples, message placeholders and chains are all machinery for producing one thing: a flat list of messages. The model receives that list. It does not receive your variables, your template, your chain structure or your intentions."
    },
    {
      t: "code",
      lang: "python",
      title: "Three constructions, one request (executed)",
      code: `import time
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel

a = ChatPromptTemplate.from_messages(
    [("system", "You are a {role} expert."), ("human", "Explain {topic}.")]
)
b = ChatPromptTemplate.from_messages(
    [SystemMessage("You are a Python expert."), ("human", "Explain {topic}.")]
)
c = [SystemMessage("You are a Python expert."), HumanMessage("Explain decorators.")]

model = FakeChatModel(["ok"])
(a | model).invoke({"role": "Python", "topic": "decorators"})
(b | model).invoke({"topic": "decorators"})
model.invoke(c)
for seen in model.seen:
    print([(m.type, m.content) for m in seen])`,
      out: `[('system', 'You are a Python expert.'), ('human', 'Explain decorators.')]
[('system', 'You are a Python expert.'), ('human', 'Explain decorators.')]
[('system', 'You are a Python expert.'), ('human', 'Explain decorators.')]`,
      caption: "Identical. Whatever you built it with, the model gets the same two messages."
    },
    {
      t: "callout",
      kind: "mental",
      title: "Mental model: ask what the model saw",
      body: [
        {
          t: "p",
          text: "When a chain misbehaves, the first question is not what the prompt template says — it is what list of messages actually arrived. A partial that did not apply, a placeholder that filled with nothing, a history that grew past what you expected and a template whose variable was silently absent all look identical in the source and completely different in the list."
        },
        {
          t: "p",
          text: "`FakeChatModel.seen` exists for exactly this, and in production the equivalent is a trace that captures the resolved messages rather than the template. 4.2 sets that up; for now, the habit is what matters."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "calls",
      text: "invoke, batch and stream",
      sub: "Three guarantees, and only one of them is obvious"
    },
    {
      kind: "trace",
      title: "batch is 5.8x the loop, and max_concurrency is the dial",
      caption: "`batch` runs the inputs **concurrently against a thread pool** and returns results in input order, which on this workload is **0.726 s down to 0.126 s — 5.8×**. The third row is the one worth knowing: `max_concurrency=2` gives 0.365 s, so the parameter is a real throttle rather than a hint. Which makes it the control you reach for when the provider's rate limit is the binding constraint rather than your own patience.",
      left: "how it was called",
      codeW: 190,
      vars: ["time", "vs loop"],
      steps: [
        { code: "a loop over invoke", state: ["0.726 s", "1.00x"], tone: "crit" },
        { code: "batch, unbounded", state: ["0.126 s", "5.76x"], changed: [0, 1], tone: "good" },
        {
          code: "batch(max_concurrency=2)",
          state: ["0.365 s", "1.99x"],
          changed: [0],
          tone: "accent",
          note: "a real throttle"
        }
      ],
      t: "diagram",
      id: "dg-1_2-04-3"
    },
    {
      t: "dl",
      items: [
        {
          k: "invoke(messages) → AIMessage",
          v: "One request, one response, blocking. The thing you reach for first and the thing to stop reaching for the moment you have more than one input."
        },
        {
          k: "batch(list_of_inputs) → list",
          v: "Many inputs run **concurrently** against a thread pool, results returned in input order. Not a loop. `max_concurrency` in the config is how you stay inside a provider's rate limit."
        },
        {
          k: "stream(messages) → iterator of chunks",
          v: "Pieces as they are produced. The chunks add together into the full message, and langchain-core appends a final empty chunk to close the stream."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Batch is not a loop (executed)",
      code: `class SlowFake(FakeChatModel):
    def _generate(self, *args, **kw):
        time.sleep(0.12)  # a provider needs time; this makes the concurrency visible
        return super()._generate(*args, **kw)

inputs = [f"q{i}" for i in range(6)]

def timed(title, f):
    start = time.perf_counter()
    f()
    print(f"{title:14}{time.perf_counter() - start:.2f} s")

timed("loop", lambda: [SlowFake(["a"]).invoke(i) for i in inputs])
timed("batch", lambda: SlowFake(["a"]).batch(inputs))
timed(
    "batch(mc=2)", lambda: SlowFake(["a"]).batch(inputs, config={"max_concurrency": 2})
)`,
      out: `loop          0.73 s
batch         0.12 s
batch(mc=2)   0.36 s`,
      caption: "About six times faster from one method call. The third line is three waves of two, which is what a rate limit looks like."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The loop that should have been a batch",
      body: [
        {
          t: "p",
          text: "A list comprehension over `invoke` is the single most common avoidable latency problem in a LangChain codebase, because it reads perfectly well and is six times slower. Six calls at 120 ms is 0.726 s serially and 0.126 s batched."
        },
        {
          t: "p",
          text: "The reason it survives review is that the loop is correct — it produces the right answers in the right order, which `batch` also guarantees. It is only the wall clock that differs, and nothing in the code hints at it."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "legacy",
      text: "Legacy classes and what replaced them",
      sub: "Because half the tutorials you will find still use them"
    },
    {
      kind: "flow",
      title: "If a tutorial imports a *Chain class, reach for the modern equivalent",
      caption: "The pre-LCEL named chain classes are deprecated, **they still fill tutorials and interview questions**, and knowing the modern equivalent for each is worth more than it should be. The rule of thumb is mechanical and the reason is concrete: **you get streaming, async, batching and tracing for free, none of which the legacy classes support** — so porting is not a style preference, it is how those four features become available at all.",
      cols: 3,
      nodes: [
        { id: "l", label: "LLMChain, SequentialChain", sub: "the pipe replaces both", tone: "warn" },
        {
          id: "c",
          label: "ConversationChain",
          sub: "RunnableWithMessageHistory, or a checkpointer",
          tone: "warn"
        },
        { id: "r", label: "RetrievalQA", sub: "create_retrieval_chain in LCEL", tone: "warn" },
        {
          id: "a",
          label: "initialize_agent, AgentExecutor",
          sub: "create_agent, or LangGraph",
          tone: "warn"
        },
        {
          id: "f",
          label: "And you gain four features",
          sub: "streaming, async, batching, tracing",
          tone: "good"
        },
        {
          id: "n",
          label: "None of which the legacy classes have",
          sub: "so it is not a style choice",
          tone: "teal"
        }
      ],
      edges: [["l", "f"], ["c", "f"], ["r", "f"], ["a", "f"], ["f", "n"]],
      t: "diagram",
      id: "dg-1_2-05-4"
    },
    {
      t: "p",
      text: "Pre-LCEL LangChain shipped named chain classes. They are deprecated, they still fill tutorials and interview questions, and knowing the modern equivalent for each is worth more than it should be."
    },
    {
      t: "table",
      head: ["Legacy", "Modern replacement"],
      rows: [
        ["`LLMChain`", "`prompt | model | parser`"],
        ["`SequentialChain`", "the `|` pipe"],
        ["`ConversationChain`", "`RunnableWithMessageHistory`, or a LangGraph checkpointer (9.4)"],
        [
          "`RetrievalQA`, `ConversationalRetrievalChain`",
          "`create_retrieval_chain` composed in LCEL (5.7)"
        ],
        ["`initialize_agent`, `AgentExecutor`", "`create_agent`, or LangGraph's agent (3.4, 9.1)"],
        ["`load_summarize_chain`", "LCEL, or LangGraph map-reduce for real parallelism (10.2)"]
      ]
    },
    {
      t: "p",
      text: "The rule of thumb: **if a tutorial imports a `*Chain` class, reach for the LCEL or LangGraph equivalent.** You get streaming, async, batching and tracing for free, none of which the legacy classes support."
    },
    {
      t: "code",
      lang: "python",
      title: "And the provider classes the fake model stands in for (executed without a call)",
      code: `import os
from langchain.chat_models import init_chat_model

for k in ("OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GOOGLE_API_KEY"):
    os.environ.setdefault(k, "not-a-real-key")

options = {"timeout": 30, "max_retries": 2}
for name in (
    "openai:gpt-6-luna",
    "anthropic:claude-sonnet-5-5",
    "google_genai:gemini-3.8-flash",
    "ollama:llama3.1",
):
    m = init_chat_model(name, **({} if name.startswith("ollama") else options))
    print(
        f"{name:32} -> {type(m).__name__}, a BaseChatModel: {isinstance(m, BaseChatModel)}"
    )

from langchain_anthropic import ChatAnthropic  # the same thing with the class itself

print(ChatAnthropic(model="claude-sonnet-5-5", max_tokens=1024, timeout=30).max_tokens)`,
      out: `openai:gpt-6-luna                -> ChatOpenAI, a BaseChatModel: True
anthropic:claude-sonnet-5-5      -> ChatAnthropic, a BaseChatModel: True
google_genai:gemini-3.8-flash    -> ChatGoogleGenerativeAI, a BaseChatModel: True
ollama:llama3.1                  -> ChatOllama, a BaseChatModel: True
1024`,
      caption: "Creating a model sends nothing, so this runs without a valid key. The first `invoke` would need one. Model names change often: look them up and keep them in the configuration."
    },
    {
      t: "p",
      text: "Which is this lesson’s point from the other end: every example in this course uses a fake model because the **interface** is what the course is about, and swapping `FakeChatModel` for either line above changes nothing downstream. Note `max_retries` on the constructor — provider clients retry internally, so a `with_retry` wrapper is a **second** retry policy stacked on one you may not know is there (4.6, 14.2)."
    },
    {
      t: "code",
      lang: "python",
      title: "The provider packages, and where they stop being interchangeable",
      code: `# package                        class                     needs
# langchain-openai               ChatOpenAI                OPENAI_API_KEY
# langchain-openai               AzureChatOpenAI           endpoint, API version, and
# the name of YOUR deployment
# langchain-anthropic            ChatAnthropic             ANTHROPIC_API_KEY
# langchain-google-genai         ChatGoogleGenerativeAI    GOOGLE_API_KEY, or a Google
# Cloud project for Vertex AI
# langchain-aws                  ChatBedrockConverse       AWS credentials and a region
# langchain-ollama               ChatOllama                a local server, no key

# The interface is the same. These things are not:
#   max_tokens           required by Anthropic, optional elsewhere
#   temperature, top_p   some current models refuse or ignore them
#   system messages      a separate parameter for Anthropic, a message for OpenAI
#   documents, citations the content block has a different shape in each API
#   structured output    native schema, tool call or JSON mode (1.5)`,
      caption: "**A chain with text only is portable across these packages.** Test a chain with images or documents once for every provider."
    },
    {
      t: "p",
      text: "**Google has two ways in, and one package for both.** `ChatGoogleGenerativeAI` from `langchain-google-genai` talks to the Gemini API with a key, or to Vertex AI with a Google Cloud project and its access rights. The older `ChatVertexAI` class lives in a separate package and is being replaced. Amazon works in the same way: `ChatBedrockConverse` uses the AWS account, so it needs credentials and a region and no key from the model's vendor."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Implement a chat model and measure the protocol",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Write your own chat model that repeats the last message. Implement only what is required, and find out which methods of the protocol you get for free. Report token usage like a real provider."
        }
      ],
      requirements: [
        "Only `_generate` and `_llm_type` are implemented",
        "`invoke`, `batch` and `stream` work",
        "It works in a chain",
        "`usage_metadata` is filled"
      ],
      hint: "Return `ChatResult(generations=[ChatGeneration(message=AIMessage(...))])`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a chat model from scratch: one method, and everything else arrives
class Parrot(BaseChatModel):
    prefix: str = "you said: "

    @property
    def _llm_type(self):
        return "parrot"

    def _generate(self, messages, stop=None, run_manager=None, **kw):
        text = self.prefix + messages[-1].content
        return ChatResult(
            generations=[
                ChatGeneration(
                    message=AIMessage(
                        text,
                        usage_metadata={
                            "input_tokens": len(messages),
                            "output_tokens": 1,
                            "total_tokens": len(messages) + 1,
                        },
                    )
                )
            ]
        )

p = Parrot()
print("invoke:", p.invoke("hi").content)
print("batch :", [m.content for m in p.batch(["a", "b"])])
print(
    "stream:",
    [c.content for c in p.stream("hi")],
    "- one piece, because _stream is not implemented",
)
print(
    "chain :",
    (
        ChatPromptTemplate.from_template("Say {x}") | p | (lambda m: m.content.upper())
    ).invoke({"x": "hello"}),
)
print("usage :", p.invoke("hi").usage_metadata)
print(
    "retry :",
    type(p.with_retry()).__name__,
    "| fallback:",
    type(p.with_fallbacks([model])).__name__,
)`,
        out: `invoke: you said: hi
batch : ['you said: a', 'you said: b']
stream: ['you said: hi'] - one piece, because _stream is not implemented
chain : YOU SAID: SAY HELLO
usage : {'input_tokens': 1, 'output_tokens': 1, 'total_tokens': 2}
retry : RunnableRetry | fallback: RunnableWithFallbacks`,
        notes: [
          {
            t: "p",
            text: "Only `_generate` and `_llm_type` were written. `batch`, `stream`, async, retries and fallbacks come from the base class."
          },
          {
            t: "p",
            text: "`stream` gives one piece. A model that can stream implements `_stream` too (1.7)."
          },
          { t: "p", text: "Fill `usage_metadata`, or every cost report above your model shows zero." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the prompt that works in the playground",
      body: [
        {
          t: "p",
          text: "A prompt gives good answers pasted into a provider's playground and bad ones through the chain. The template looks right, the variables look right, and the obvious conclusion is that the framework is doing something to the prompt."
        },
        {
          t: "p",
          text: "It is, and the fix is to look rather than guess. Capture the resolved message list — `seen` here, a trace in production — and compare it to what was pasted. The usual findings are mundane and invisible in the source: a `MessagesPlaceholder` that filled with twelve turns of history nobody accounted for, a partial variable that was never applied so a literal `{tone}` was sent, a system message split into two by a template that was built from a list, or whitespace from a triple-quoted string that changed how the instruction read."
        },
        {
          t: "p",
          text: "All four are the same class of bug, and the reason this lesson spends a section on it is that the chain's source code cannot tell you which one happened. Templates and chains are machinery for producing a list; debug the list."
        }
      ]
    }
  ],
  takeaways: [
    "**Four message types**: SystemMessage, HumanMessage, AIMessage and ToolMessage — classes rather than dict keys, so later code can pattern-match on them.",
    "**A tool call is not a fifth type** — it is an AIMessage with empty content and a populated `tool_calls` list, answered by a ToolMessage carrying the matching id.",
    "**A chat model is one method**: messages in, a message out. `_generate` is the entire required contract.",
    "**That one method yields ten** — invoke, batch, stream, the async forms, bind_tools, with_structured_output, with_retry, with_fallbacks — all defined on the base class.",
    "**The model never sees your chain.** Three different constructions produced byte-identical message lists.",
    "**So the chain's source is not evidence about what was sent** — only the resolved message list is, which makes “what did the model see?” the first debugging question.",
    "**batch is not a loop**: six 120 ms calls took 0.726 s serially and 0.126 s batched, a 5.7x difference with nothing in the source to hint at it.",
    "**`max_concurrency=2` gave 0.365 s**, three waves of two — giving up speedup to stay inside a rate limit rather than discovering it with 429s.",
    "**Streaming appends a trailing empty chunk**; accumulating code is fine, counting or last-indexing code is not.",
    "**If a tutorial imports a `*Chain` class, reach for the LCEL or LangGraph equivalent** — the legacy classes have no streaming, async, batching or tracing.",
    "**Only token generation is scripted in this course.** Claims about what the machinery does are verified; claims about what a model would decide are flagged as unverifiable."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A model decides to call a tool. What comes back?",
        options: [
          "A ToolMessage containing the tool name and arguments",
          "An AIMessage with empty content and a populated tool_calls list",
          "A dedicated ToolCallMessage type",
          "A FunctionMessage, which is the modern name for a tool request"
        ],
        answer: 1,
        why: "A tool request is an assistant turn whose content happens to be a request rather than prose, so it arrives as an ordinary AIMessage with `tool_calls` set and `content` empty. The result comes back separately as a ToolMessage carrying the matching `tool_call_id`. Two ordinary messages linked by an id is the whole tool protocol — there is no special message type for the call itself."
      },
      {
        stem: "A two-variable template, a one-variable template and a hand-built message list all produce the same request. What follows?",
        options: [
          "The templates are redundant; hand-built is better",
          "Only the resolved message list shows what was sent",
          "LangChain normalises templates into one form",
          "They match only because no partials were used"
        ],
        answer: 1,
        why: "Templates, partials, placeholders and chains are machinery for producing one flat list, and the model receives that list and nothing else. So when a chain misbehaves, reading the template cannot distinguish an unapplied partial from a placeholder that filled with twelve turns of history from a variable that was silently absent — all of them look fine in the source and completely different in the list. Capture the list."
      },
      {
        stem: "Six model calls of 120 ms each: 0.726 s as a loop, 0.126 s as a batch. Why does the loop survive code review?",
        options: [
          "Reviewers rarely check latency-sensitive paths",
          "It is correct, and the source gives no hint",
          "batch was only added in recent versions",
          "The gap only appears under production load"
        ],
        answer: 1,
        why: "The loop produces the right results in the right order, which is exactly what `batch` also guarantees, so there is no correctness signal to catch. The only difference is wall-clock time, and a list comprehension over `invoke` reads perfectly naturally. That combination — correct, idiomatic-looking and six times slower — is what makes it the most common avoidable latency problem in a LangChain codebase."
      },
      {
        stem: "What does implementing `_generate` on a BaseChatModel subclass give you?",
        options: [
          "Only invoke; batch and stream need their own code",
          "The full protocol, plus tools and structured output",
          "invoke and batch, but streaming must be written",
          "Nothing until registered with a provider package"
        ],
        answer: 1,
        why: "The base class defines every other method in terms of `_generate`, so one implementation yields the whole surface. Implementing `_stream` separately is worth doing if you want genuine incremental output rather than a single chunk, but the method exists either way. This is the concrete payoff of 1.1's argument: satisfy the interface and every ecosystem feature — retries, fallbacks, structured output, tool binding — applies without being written for you."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Chat models and messages",
    questions: [
      {
        level: "core",
        q: "Walk me through what a chat model is in LangChain.",
        strong: "A strong answer reduces it to one method and then lists what that buys.",
        answer: [
          {
            t: "p",
            text: "It is a function from a list of messages to a message. That is the entire contract — you implement `_generate`, which receives the message list and returns a result wrapping one AIMessage, and you are done."
          },
          {
            t: "p",
            text: "What the base class then gives you is the interesting part: invoke, batch, stream, the async form of all three, plus bind_tools, with_structured_output, with_retry and with_fallbacks. None of those are written by the implementer; they are defined once on BaseChatModel in terms of that one method. I built a scripted model this way to run examples without an API key, and confirmed all ten exist on it."
          },
          {
            t: "p",
            text: "On the message types: system, human, AI and tool. The one worth calling out is that a tool call is not a separate type — it is an AIMessage with empty content and a populated tool_calls list, answered later by a ToolMessage carrying the matching id. People expect a ToolCallMessage and there isn't one, because a tool request is just an assistant turn whose content is a request rather than prose."
          },
          {
            t: "p",
            text: "The practical consequence of the whole design is that the model only ever receives a flat list. Templates, partials, placeholders and chains are machinery for producing that list, and the list is all that is sent."
          }
        ]
      },
      {
        level: "core",
        q: "A prompt works in the playground and fails through your chain. How do you debug it?",
        strong: "A strong answer captures the resolved messages rather than reading the template.",
        answer: [
          {
            t: "p",
            text: "I would capture the resolved message list and compare it to what was pasted into the playground, before forming any theory. The reason is structural: the model never sees the chain, only the list, so the template's source code genuinely cannot tell you what was sent. I proved that to myself by building the same request three ways — a two-variable template, a one-variable template and a hand-built list — and getting byte-identical output from all three."
          },
          {
            t: "p",
            text: "The usual findings are mundane and all invisible in the source. A MessagesPlaceholder that filled with twelve turns of history nobody accounted for. A partial variable that was never applied, so a literal brace-tone went to the model. A system message accidentally split in two by a template built from a list. Whitespace from a triple-quoted string that changed how an instruction reads."
          },
          {
            t: "p",
            text: "Those four are the same class of bug and they need the same evidence, which is why I would not reason about the template at all until I had the list in front of me."
          },
          {
            t: "p",
            text: "In a scripted test model I keep a `seen` attribute that records every message list it received; in production the equivalent is a trace that captures resolved messages rather than template names. The thing I would push for in a codebase is that the trace stores the resolved list, because a trace that records the template name and the variables separately leaves you doing the substitution in your head, which is exactly where the bug is."
          }
        ]
      },
      {
        level: "advanced",
        q: "When would you use batch rather than a loop, and what does max_concurrency do?",
        strong: "A strong answer gives the measurement and the rate-limit trade.",
        answer: [
          {
            t: "p",
            text: "Always, when there is more than one independent input. Batch runs them concurrently against a thread pool and returns results in input order, so it has the same contract as a loop and a very different wall clock. On six calls of 120 milliseconds each I measured 0.726 seconds for the loop and 0.126 for the batch — about 5.7 times."
          },
          {
            t: "p",
            text: "What makes this worth raising in a review is that the loop is not wrong. It returns the right answers in the right order, it reads naturally as a list comprehension, and nothing in the source suggests a problem. Correct, idiomatic and six times slower is a combination that survives review indefinitely, which is why I treat it as a thing to look for rather than a thing to notice."
          },
          {
            t: "p",
            text: "`max_concurrency` bounds how many run at once. At two, the same six calls took 0.365 seconds — three waves of two, almost exactly. So you give up most of the speedup, and what you buy is never discovering the provider's rate limit with a burst of 429s and a retry storm behind it."
          },
          {
            t: "p",
            text: "The way I would set it is from the provider's documented limit and the number of concurrent workers, not from benchmarking — because the number you can get away with on an idle account is not the number you can get away with at peak, and the failure mode when you are wrong is correlated across every request in the burst."
          }
        ]
      }
    ]
  }
});
