EC.receiveLesson({
  id: "2.9",
  lede: "A chain is built once and deployed once, and the things that vary — which model tier a customer gets, which prompt an experiment is testing, which tenant a request belongs to — vary per call. `configurable_fields` exposes a **value** for override at call time; `configurable_alternatives` swaps a **whole component**, so one chain object can hold a cheap model and a careful one and choose between them from config. `with_config` attaches a run name, tags and metadata, which change no behaviour at all and are the difference between a span tree you can filter and forty rows called `RunnableSequence`. The rule for what belongs in config rather than input is one sentence, and it is at the end.",
  objectives: [
    "Expose a value for runtime override with configurable_fields",
    "Swap a whole component with configurable_alternatives",
    "Attach a run name, tags and metadata with with_config",
    "Decide whether a value belongs in config or in the input",
    "Explain why this keeps 1.8's line count flat"
  ],
  prerequisites: ["2.8"],
  blocks: [
    { t: "h2", n: "01", id: "fields", text: "configurable_fields", sub: "Change a value per call" },
    {
      kind: "compare",
      title: "Two kinds of runtime configuration",
      caption: "A chain is built once and deployed once; the things that vary — a customer's model tier, an experiment's prompt, a request's tenant — vary per call. Both of these are config rather than input, which is 2.9's test: two concurrent users differ on it and it is not part of the question.",
      columns: [
        {
          title: "configurable_fields",
          tone: "accent",
          items: [
            "exposes a VALUE for override at call time",
            "temperature, max_tokens, a model name",
            "chain.invoke(x, {“configurable”: {“temperature”: 0}})",
            "same shape, different setting"
          ]
        },
        {
          title: "configurable_alternatives",
          tone: "violet",
          items: [
            "swaps a whole COMPONENT for another",
            "a different model, a different prompt, a different retriever",
            "declared with a default and named options",
            "same interface, different implementation"
          ]
        }
      ],
      t: "diagram",
      id: "dg-2_9-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "One chain, two behaviours (executed)",
      code: `from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import ConfigurableField
from fake import FakeChatModel

model = FakeChatModel(["a short answer"]).configurable_fields(
    script=ConfigurableField(
        id="answers", name="Answers", description="what the model returns"
    )
)
ask = ChatPromptTemplate.from_template("{q}") | model | StrOutputParser()
print(
    ask.invoke({"q": "x"}),
    "|",
    ask.invoke({"q": "x"}, config={"configurable": {"answers": ["another answer"]}}),
)`,
      out: "a short answer | another answer",
      caption: "Built once. The value changed at call time with nothing rebuilt. With a real model the field is `temperature` or `max_tokens`."
    },
    {
      t: "p",
      text: "In a real deployment the field would be `temperature`, `model_name` or `max_tokens`. The mechanism is the point: the chain is a long-lived object, and the per-request variation goes through config rather than through constructing a new chain for every request."
    },
    {
      t: "h2",
      n: "02",
      id: "alternatives",
      text: "configurable_alternatives",
      sub: "Swap the whole component"
    },
    {
      kind: "flow",
      title: "Four product features from one deployed object",
      caption: "Worth being explicit about what `configurable_alternatives` makes possible, because the mechanism is small and the consequences are not. **Per-tenant model choice, an A/B test between two prompts, a premium tier on a larger model, and a fallback to a cheaper model under load — all from one deployed object**, selected by a value that can arrive in a request header. None of those needs a second deployment, a feature flag in the chain's code, or a branch you have to maintain.",
      cols: 3,
      nodes: [
        { id: "o", label: "One deployed object", sub: "with declared alternatives", tone: "violet" },
        { id: "t", label: "Per-tenant model choice", sub: "from a header", tone: "good" },
        { id: "a", label: "An A/B between two prompts", sub: "no second deployment", tone: "good" },
        { id: "p", label: "A premium tier on a bigger model", sub: "same object", tone: "good" },
        { id: "f", label: "A cheaper fallback under load", sub: "selected at request time", tone: "good" },
        { id: "n", label: "And no branch to maintain", sub: "which is the point", tone: "teal" }
      ],
      edges: [["o", "t"], ["o", "a"], ["o", "p"], ["o", "f"], ["t", "n"]],
      t: "diagram",
      id: "dg-2_9-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A cheap model and a careful one (executed)",
      code: `switchable = FakeChatModel(["a cheap answer"]).configurable_alternatives(
    ConfigurableField(id="tier"),
    default_key="cheap",
    good=FakeChatModel(["a careful answer"]),
)
chain = ChatPromptTemplate.from_template("{q}") | switchable | StrOutputParser()
print(
    chain.invoke({"q": "x"}),
    "|",
    chain.invoke({"q": "x"}, config={"configurable": {"tier": "good"}}),
)
try:
    chain.invoke({"q": "x"}, config={"configurable": {"tier": "best"}})
except ValueError as e:
    print("unknown tier ->", str(e)[:60])
print(
    "misspelled key ->",
    chain.invoke({"q": "x"}, config={"configurable": {"teir": "good"}}),
)`,
      out: `a cheap answer | a careful answer
unknown tier -> Unknown alternative: best
misspelled key -> a cheap answer`,
      caption: "One chain object, two models, selected per request. An unknown **value** is an error. A misspelled **key** is ignored in silence, and the customer gets the cheap model."
    },
    {
      t: "callout",
      kind: "good",
      title: "This is the requirement that kept 1.8's column flat",
      body: [
        {
          t: "p",
          text: "“Swap the model per customer” was one of the seven accumulating requirements in 1.8, where the raw implementation grew by seven lines and the LCEL version by one. This is that one line."
        },
        {
          t: "p",
          text: "The reason it is cheap is the uniformity from 1.1: `configurable_alternatives` does not care that it is swapping a chat model. It would swap a retriever, a parser or an entire sub-chain the same way, because all it needs is that the alternatives satisfy the same interface."
        }
      ]
    },
    {
      t: "p",
      text: "Worth being explicit about what this makes possible: per-tenant model choice, an A/B test between two prompts, a premium tier that uses a larger model, and a fallback to a cheaper model under load — all from one deployed object, selected by a value that can come from a request header."
    },
    {
      t: "h2",
      n: "03",
      id: "withconfig",
      text: "with_config",
      sub: "Changes nothing, and matters at three in the morning"
    },
    {
      kind: "trace",
      title: "Name it while you build, because the moment you need it is an incident",
      caption: "2.2 noted that a chain is a value you can name; this is how. The argument for doing it **as you build rather than when you need it** is specific: **the moment you need it is during an incident, and at that point every span in the tree is called `RunnableSequence` and you are matching step indices by hand.** Tags and metadata do the same job for filtering — a `tenant` in metadata is what turns \"it is slow\" into \"it is slow for one customer\".",
      left: "what with_config sets",
      codeW: 190,
      vars: ["value", "what it buys"],
      steps: [
        { code: "run_name", state: ["summarise", "a name in the trace"], tone: "good" },
        { code: "tags", state: ["['prod','v2']", "filtering by deploy"], tone: "good" },
        { code: "metadata", state: ["{'tenant': 'acme'}", "slow for one customer"], tone: "good" },
        {
          code: "without it",
          state: ["RunnableSequence", "step indices, by hand"],
          changed: [0, 1],
          tone: "crit"
        }
      ],
      t: "diagram",
      id: "dg-2_9-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Naming a run (executed)",
      code: `class Show(BaseCallbackHandler):
    def on_chain_start(
        self,
        serialized,
        inputs,
        *,
        tags=None,
        metadata=None,
        parent_run_id=None,
        name=None,
        **kw,
    ):
        if parent_run_id is None:
            print(
                "run_name:",
                name,
                "| tags:",
                sorted(tags),
                "| tenant:",
                metadata["tenant"],
            )

chain.with_config(
    run_name="summarise", tags=["prod", "v2"], metadata={"tenant": "acme"}
).invoke({"q": "x"}, config={"callbacks": [Show()]})`,
      out: "run_name: summarise | tags: ['prod', 'v2'] | tenant: acme",
      caption: "No behavioural effect whatsoever. All of it appears in a trace."
    },
    {
      t: "p",
      text: "2.2 noted that a chain is a value you can name. This is how, and it is worth doing as you build rather than when you need it — the moment you need it is during an incident, and at that point every span in the tree is called `RunnableSequence` and you are matching step indices by hand."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Tags are how you find one tenant's traffic",
      body: [
        {
          t: "p",
          text: "A `run_name` makes a span readable. **Tags and metadata make a trace queryable**, which is the thing that actually matters once there is volume: show me the failures for this tenant, this version, this experiment arm."
        },
        {
          t: "p",
          text: "Attaching the tenant and the deployment version costs one call and is nearly impossible to add retrospectively, because by the time you want it you want it for traffic that has already happened. 4.2 builds on this."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "which",
      text: "Config or input?",
      sub: "One sentence, and it resolves most cases"
    },
    {
      kind: "matrix",
      title: "Config or input, decided by one question",
      caption: "The dividing line is whether **a later step reads it as data**. Anything the prompt interpolates, anything a step consumes — that is input. Anything that selects *how* the chain runs — which tier, which tenant, a request id, callbacks, a concurrency limit, a recursion cap — that is config. The test is practical rather than philosophical: **if removing it from the input would change what the prompt says, it is input.**",
      cols: ["Config", "Input"],
      rows: ["Selection", "Identity", "Tracing", "Limits", "The content"],
      cells: [
        [{ text: "which model tier", tone: "violet" }, "the question being asked"],
        [{ text: "which tenant", tone: "violet" }, "the user's name, if the answer uses it"],
        [{ text: "a request id, callbacks, tags", tone: "violet" }, "the conversation history"],
        [{ text: "max_concurrency, recursion limit", tone: "violet" }, "the documents to summarise"],
        ["-", { text: "anything the prompt interpolates", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-2_9-04-3"
    },
    {
      t: "table",
      head: ["Belongs in config", "Belongs in the input"],
      rows: [
        ["which model tier", "the question being asked"],
        ["which tenant", "the documents to summarise"],
        ["a request id", "the conversation history"],
        ["callbacks and tags", "the user's name, if the answer uses it"],
        ["max_concurrency", "anything the prompt interpolates"],
        ["a recursion limit", "anything a later step reads as data"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "The test",
      body: [
        {
          t: "p",
          text: "**If two concurrent calls could legitimately differ on it, and it is not part of the question being asked, it is config.** A tenant id differs per call and is not part of the question — config. The document to summarise differs per call and *is* the question — input."
        },
        {
          t: "p",
          text: "Getting it wrong in one direction puts operational concerns into your prompt variables, where they leak into the model's context. Getting it wrong in the other direction puts data into config, where it does not reach the prompt template at all and fails as a missing variable."
        }
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "Putting per-request values into the chain's input",
      body: [
        {
          t: "p",
          text: "Passing the model tier or tenant id as an input key works, and it means every prompt must accept and ignore it, every parser must pass it through, and it appears in traces as if it were part of the question. Values that select behaviour rather than form the question belong in config."
        },
        {
          t: "p",
          text: "The test from the lesson: if two concurrent requests differ on it and it is not part of what the model is asked, it is config — `configurable_fields`, `configurable_alternatives` or `with_config`."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "One chain, many behaviours",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Run one chain for all customers: the plan decides the model, and an experiment decides the prompt. A user must always get the same variant. A misspelled key must be an error."
        }
      ],
      requirements: [
        "One chain object",
        "A stable variant for each user",
        "Unknown keys are refused",
        "The variant is in the metadata of the run"
      ],
      hint: "`app.config_specs` contains every configurable key.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# one deployed chain: the tier comes from the customer, the prompt from a stable
# experiment, and keys are checked
import hashlib

prompt = ChatPromptTemplate.from_template("Short: {q}").configurable_alternatives(
    ConfigurableField(id="prompt"),
    default_key="a",
    b=ChatPromptTemplate.from_template("Step by step: {q}"),
)
cheap, good = FakeChatModel(["cheap"]), FakeChatModel(["good"])
app = (
    prompt
    | cheap.configurable_alternatives(
        ConfigurableField(id="tier"), default_key="cheap", good=good
    )
    | StrOutputParser()
)
KNOWN = {s.id for s in app.config_specs}
PLAN = {"acme": "good"}

def config_for(customer, user, **extra):
    variant = (
        "b"
        if int(hashlib.sha256(f"exp-7:{user}".encode()).hexdigest(), 16) % 100 < 50
        else "a"
    )
    c = {"tier": PLAN.get(customer, "cheap"), "prompt": variant, **extra}
    if unknown := set(c) - KNOWN:
        raise KeyError(f"unknown config {sorted(unknown)}, known: {sorted(KNOWN)}")
    return {
        "configurable": c,
        "metadata": {"customer": customer, "variant": variant},
        "tags": ["exp-7"],
    }

for customer, user in (
    ("acme", "ann"),
    ("other", "ann"),
    ("other", "eve"),
    ("other", "eve"),
):
    c = config_for(customer, user)
    print(customer, user, c["configurable"], "->", app.invoke({"q": "x"}, config=c))
try:
    config_for("acme", "ann", teir="good")
except KeyError as e:
    print(e)`,
        out: `acme ann {'tier': 'good', 'prompt': 'a'} -> good
other ann {'tier': 'cheap', 'prompt': 'a'} -> cheap
other eve {'tier': 'cheap', 'prompt': 'b'} -> cheap
other eve {'tier': 'cheap', 'prompt': 'b'} -> cheap
"unknown config ['teir'], known: ['prompt', 'tier']"`,
        notes: [
          { t: "p", text: "Nothing is rebuilt. Tier and prompt are chosen for every call." },
          {
            t: "p",
            text: "The variant depends on a hash of the user, so a person always sees the same one."
          },
          {
            t: "p",
            text: "`config_specs` lists the known keys. The check turns a typing error into a real error."
          },
          {
            t: "p",
            text: "The variant is also in the metadata. Without it nobody can compare the two groups later."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: an A/B test that needed a deploy",
      body: [
        {
          t: "p",
          text: "A team wants to test two prompt variants. The current design builds the chain at import time with one prompt baked in, so testing the second means a deploy, and splitting traffic means running two deployments and a load balancer rule."
        },
        {
          t: "p",
          text: "`configurable_alternatives` on the prompt removes all of it. One object holds both variants, the arm is chosen from a value that can come from a request header or a hash of the user id, and the experiment is a config change rather than a release. Tagging the run with the arm makes the results queryable in the same trace store as everything else."
        },
        {
          t: "p",
          text: "The broader point is that the configurable mechanisms are not primarily about convenience — they change what an experiment costs. When trying a variant requires a deploy, teams try fewer variants, and the ones they do try run for longer than they should because reverting is also a deploy."
        }
      ]
    }
  ],
  takeaways: [
    "**`configurable_fields` exposes a value for override at call time** without rebuilding the chain.",
    "**`configurable_alternatives` swaps a whole component**, so one object can hold a cheap model and a careful one.",
    "**That is the ‘swap the model per customer’ requirement from 1.8**, and it is the one line that kept the LCEL column flat.",
    "**It works because of the uniform interface** — it would swap a retriever, parser or sub-chain the same way.",
    "**This enables per-tenant models, A/B tests, premium tiers and load-shedding** from one deployed object.",
    "**`with_config` changes no behaviour**; run_name, tags and metadata exist entirely for the trace.",
    "**A run name makes a span readable; tags and metadata make a trace queryable** — the second is what matters at volume.",
    "**Attach them while building**, because the moment you need them is an incident and the traffic has already happened.",
    "**The test: if two concurrent calls could legitimately differ on it and it is not part of the question, it is config.**",
    "**Getting it wrong leaks operational values into the prompt**, or puts data where the template cannot read it.",
    "**Configurability changes what an experiment costs** — when a variant needs a deploy, teams try fewer of them."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What is the difference between configurable_fields and configurable_alternatives?",
        options: [
          "Fields work on models; alternatives on chains",
          "Fields override a value; alternatives swap a part",
          "Fields apply at build time; alternatives at call",
          "Alternatives are the deprecated form of fields"
        ],
        answer: 1,
        why: "configurable_fields exposes a parameter — a temperature, a model name — so a call can override that value. configurable_alternatives registers entire replacement components, so one chain object can hold a cheap model and a careful one and select between them per request. Both are applied at call time through config, and both work on any Runnable, because all the mechanism needs is that the alternatives satisfy the same interface."
      },
      {
        stem: "Does `with_config(run_name=..., tags=[...])` change how a chain behaves?",
        options: [
          "Yes — tags can route the request to different handlers",
          "No — it exists entirely for the trace, and that is the point",
          "Yes — run_name changes which callbacks fire",
          "Only in async execution, where tags affect scheduling"
        ],
        answer: 1,
        why: "None of it affects execution. A run name makes a span readable rather than another row called RunnableSequence, and tags and metadata make the trace queryable — show me the failures for this tenant, this version, this experiment arm. That second property is what matters at volume, and it is nearly impossible to add retrospectively because by then the traffic you want to query has already happened."
      },
      {
        stem: "Is a tenant id config or input?",
        options: [
          "Input, as it varies per call like inputs do",
          "Config: it varies per call but is not the question",
          "Either, as long as it is used consistently",
          "Input, because the prompt may personalise it"
        ],
        answer: 1,
        why: "The test is whether two concurrent calls could legitimately differ on it and whether it is part of the question. A tenant id satisfies both — it varies per call and it is operational rather than part of what is being asked — so it is config. The document to summarise also varies per call but is the question itself, so it is input. The exception is if the answer genuinely personalises on it, at which point it is data too."
      },
      {
        stem: "Why does configurability change what an experiment costs?",
        options: [
          "Configurable chains run faster, so tests end sooner",
          "A variant is a config change, not a deploy",
          "It lets experiments run without tracing overhead",
          "Alternatives are run in parallel and compared"
        ],
        answer: 1,
        why: "When a prompt is baked in at import time, testing a second variant means a deploy, and splitting traffic means two deployments and a routing rule. With configurable_alternatives one object holds both and the arm is selected from a request value. The consequence is behavioural rather than technical: when variants are expensive to try, teams try fewer, and leave the ones they do try running longer because reverting is also a deploy."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Runtime configuration",
    questions: [
      {
        level: "core",
        q: "How do you vary a chain's behaviour per request?",
        strong: "A strong answer separates values from components and mentions the deployment consequence.",
        answer: [
          {
            t: "p",
            text: "Two mechanisms. configurable_fields exposes a value — a temperature, a model name, a max tokens — so a call can override it through config. configurable_alternatives registers whole replacement components, so one chain object can hold a cheap model and a careful one and pick between them per request."
          },
          {
            t: "p",
            text: "The property that matters is that the chain is built once and deployed once. Per-request variation goes through config rather than through constructing a chain per request, which means per-tenant model choice, A/B tests, premium tiers and load-shedding all come from one long-lived object selected by a value that can arrive in a request header."
          },
          {
            t: "p",
            text: "It works because of the uniform interface. configurable_alternatives does not know it is swapping a chat model — it would swap a retriever, a parser or an entire sub-chain the same way, because all it requires is that the alternatives satisfy the same protocol."
          },
          {
            t: "p",
            text: "The consequence I would actually raise in a design discussion is about experiment cost. If the prompt is baked in at import, trying a variant means a deploy and splitting traffic means two deployments and a routing rule — so teams try fewer variants and leave them running longer, because reverting is also a deploy. Configurability turns that into a config change."
          }
        ]
      },
      {
        level: "core",
        q: "What is the rule for config versus input?",
        strong: "A strong answer gives the one-sentence test and both failure directions.",
        answer: [
          {
            t: "p",
            text: "If two concurrent calls could legitimately differ on it, and it is not part of the question being asked, it is config."
          },
          {
            t: "p",
            text: "A tenant id differs per call and is not part of the question, so config. A request id, a model tier, callbacks, tags, a concurrency limit, a recursion limit — all config. The document to summarise also differs per call, but it is the question, so it is input. Same for conversation history and anything the prompt interpolates."
          },
          {
            t: "p",
            text: "Both failure directions are worth naming. Putting operational values into the input leaks them into prompt variables, where they end up in the model's context — a tenant id in a prompt is at best noise and at worst something you did not mean to send. Putting data into config means the prompt template cannot read it, and you get a missing-variable error, which at least fails loudly."
          },
          {
            t: "p",
            text: "The edge case is a value that is both, like a user's name when the answer is supposed to use it. Then it is data, and it goes in the input, even though it is also operationally interesting."
          }
        ]
      },
      {
        level: "advanced",
        q: "What would you attach with with_config, and when?",
        strong: "A strong answer distinguishes readable from queryable and insists on doing it early.",
        answer: [
          {
            t: "p",
            text: "A run name on every meaningful sub-chain, and tags and metadata carrying the tenant, the deployment version and any experiment arm. None of it changes behaviour — it exists entirely for the trace."
          },
          {
            t: "p",
            text: "The distinction I would draw is between readable and queryable. A run name makes a span readable, so you are not looking at forty rows all called RunnableSequence and matching step indices by hand. Tags and metadata make the trace queryable, which is the thing that actually matters once there is volume — show me the failures for this tenant, this version, this arm."
          },
          {
            t: "p",
            text: "And I would attach them while building, not when I need them, because the moment I need them is during an incident. At that point every span is anonymous and, worse, the traffic I want to query has already happened — I cannot retrospectively tag last Tuesday."
          },
          {
            t: "p",
            text: "The cost is one method call per chain and no behavioural risk, which makes it one of the cheapest things on the production checklist. I would treat an unnamed sub-chain in a review the same way as an unnamed thread."
          }
        ]
      }
    ]
  }
});
