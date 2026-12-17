EC.receiveLesson({
  id: "4.8",
  lede: "The highest-value test in a LangChain codebase asserts on **what the model was sent**. 1.2 established that the chain's source is not evidence about the request — only the resolved message list is — and a scripted model makes that list available to a test. Three of module 1's silent failures are visible in it and all three are one assertion away: an unapplied partial, a placeholder that filled with more history than expected, and a system prompt dropped by a trimmer. None of them raises. The discipline that follows is a split: **scripted tests for the machinery, an eval set for the model**, because conflating them gives either a brittle suite that breaks when the model rephrases or no coverage of the wiring at all.",
  objectives: [
    "Make a chain deterministic with a scripted model",
    "Assert on the resolved message list rather than the output",
    "Distinguish deterministic, property and evaluation tests",
    "Name what a scripted model cannot test",
    "Identify the assertion that catches the most silent failures"
  ],
  prerequisites: ["1.2", "3.6"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "deterministic",
      text: "A scripted model makes assertion possible",
      sub: "Which it otherwise is not"
    },
    {
      kind: "flow",
      title: "The machinery is deterministic once the token generation is",
      caption: "This is why the course runs on a scripted model at all, and **the same technique is what makes a test suite possible.** Everything around the model — prompt rendering, trimming, parsing, routing, retries, the message list — is ordinary deterministic code. Replace the one non-deterministic component with a script and **all of it becomes assertable**, which is a far larger share of a real system than people expect.",
      cols: 3,
      nodes: [
        {
          id: "m",
          label: "The model is the only non-determinism",
          sub: "everything else is code",
          tone: "violet"
        },
        { id: "s", label: "Script its output", sub: "FakeChatModel(script=[...])", tone: "good" },
        {
          id: "a",
          label: "Now the machinery is assertable",
          sub: "prompts, trimming, parsing, routing",
          tone: "good"
        },
        { id: "l", label: "Which is most of a real system", sub: "more than people expect", tone: "teal" }
      ],
      edges: [["m", "s"], ["s", "a"], ["a", "l"]],
      t: "diagram",
      id: "dg-4_8-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Three invocations (executed)",
      code: `from langchain_core.messages import (
    AIMessage,
    HumanMessage,
    SystemMessage,
    trim_messages,
)
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel, ask, call

PROMPT = ChatPromptTemplate.from_messages(
    [("system", "You are terse."), ("human", "{q}")]
)
answers = [
    (PROMPT | FakeChatModel(["a fixed answer"]) | StrOutputParser()).invoke({"q": "x"})
    for _ in range(3)
]
print(answers, "| all identical:", len(set(answers)) == 1)`,
      out: "['a fixed answer', 'a fixed answer', 'a fixed answer'] | all identical: True",
      caption: "With a real model the only safe assertion is about shape, not content."
    },
    {
      t: "p",
      text: "This is why the course runs on a scripted model at all, and the same technique is what makes a test suite possible: the machinery is deterministic once the token generation is."
    },
    {
      t: "h2",
      n: "02",
      id: "best",
      text: "The assertion that catches the most",
      sub: "On the resolved message list"
    },
    {
      kind: "trace",
      title: "The assertion that catches the most is about the prompt, not the answer",
      caption: "Three assertions on what the model **received** rather than what it returned: the message count, the system message surviving unchanged, and the question actually interpolated. That last one is 1.3's silent failure caught — **an unapplied partial sends the literal `{tone}` and produces a plausible answer**, so asserting on the answer passes and asserting on the prompt does not. **Testing the input is where the cheap bugs are.**",
      left: "assertion",
      codeW: 240,
      vars: ["result"],
      steps: [
        { code: "the model received 2 messages", state: ["True"], tone: "good" },
        {
          code: "the system message is unchanged",
          state: ["True"],
          tone: "good",
          note: "catches 3.6's trimming bug"
        },
        {
          code: "the question was interpolated",
          state: ["True"],
          changed: [0],
          tone: "violet",
          note: "catches 1.3's silent partial"
        }
      ],
      t: "diagram",
      id: "dg-4_8-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Asserting on what was sent (executed)",
      code: `m = FakeChatModel(["ok"])
(PROMPT | m | StrOutputParser()).invoke({"q": "the question"})
sent = m.seen[0]
assert len(sent) == 2
assert sent[0].content == "You are terse."          # system message intact
assert "the question" in sent[1].content            # variable interpolated
print("3 assertions about the request passed")`,
      out: "3 assertions about the request passed",
      caption: "Three assertions about the request, not the response."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Three of module 1's silent failures are visible here",
      body: [
        {
          t: "p",
          text: "**An unapplied partial** (1.3) sends a literal `{tone}` — visible in the message content. **A placeholder that filled with more history than expected** (1.3) changes the message count. **A system prompt dropped by a trimmer** (3.6) removes a message entirely."
        },
        {
          t: "p",
          text: "None of the three raises an exception, and all three produce plausible-looking answers. All three are caught by asserting on the list, which is why it is the highest-value test available."
        }
      ]
    },
    { t: "h2", n: "03", id: "three", text: "Three kinds of test", sub: "And what each can assert" },
    {
      kind: "matrix",
      title: "Three kinds of test, and only one of them has a threshold",
      caption: "**Deterministic** tests assert exact behaviour against a scripted model and either pass or fail — ordinary unit tests, and most of what this module can be tested with. **Property** tests assert something true for every input, which is how you check an invariant like *the system message survives trimming* without enumerating cases. **Evaluation** is the only one with a threshold and a trend, and therefore the only one that can be flaky by design.",
      cols: ["Asserts", "Example"],
      rows: ["Deterministic", "Property", "Evaluation"],
      cells: [
        [
          { text: "exact behaviour, scripted model", tone: "good" },
          "the model received these two messages"
        ],
        [{ text: "something true for every input", tone: "good" }, "the system message survives trimming"],
        [
          { text: "quality, with a threshold and a trend", tone: "warn" },
          "answer helpfulness on a graded set"
        ]
      ],
      t: "diagram",
      id: "dg-4_8-03-3"
    },
    {
      t: "table",
      head: ["Kind", "Asserts", "Example"],
      rows: [
        [
          "deterministic",
          "exact behaviour, with a scripted model",
          "the model received these two messages"
        ],
        ["property", "something true for every input", "the system message survives trimming"],
        ["evaluation", "quality, with a threshold and a trend", "answer helpfulness on a graded set"]
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "A property test for 3.6's failure (executed)",
      code: `for n in range(1, 40):
    history = [
        SystemMessage("You are terse."),
        *[x for i in range(n) for x in (HumanMessage(f"q{i}"), AIMessage(f"a{i}"))],
    ]
    kept = trim_messages(
        history, max_tokens=6, strategy="last", token_counter=len, include_system=True
    )
    assert any(isinstance(x, SystemMessage) for x in kept), n
print("39 lengths checked, the system message survives in all")`,
      out: "39 lengths checked, the system message survives in all",
      caption: "A property for many lengths, and it catches the “gets worse the longer you talk” failure."
    },
    {
      t: "p",
      text: "The property test is worth more than it looks because 3.6's failure is **gradual and correlated with conversation length** — short sessions behave, long ones drift, so it reads as model degradation rather than a bug. A one-line assertion at several history lengths turns an unfalsifiable complaint into a red test."
    },
    {
      t: "h2",
      n: "04",
      id: "cannot",
      text: "What a scripted model cannot test",
      sub: "And why the split matters"
    },
    {
      kind: "steps",
      title: "The highest-value test asserts on what the model was sent",
      caption: "1.2 established that the chain's source is not evidence about the request — only the resolved message list is. A scripted model makes that list available, which turns prompt construction from something you read into something you assert on.",
      items: [
        {
          label: "script the model",
          desc: "a FakeChatModel that records every message list it receives",
          tone: "accent",
          code: "no API key"
        },
        {
          label: "invoke the real chain",
          desc: "the prompt, the parser and the composition are all genuine",
          tone: "good",
          code: "real machinery"
        },
        {
          label: "assert on model.seen[0]",
          desc: "the system message, the retrieved context, the question — as actually sent",
          tone: "good",
          code: "the point"
        },
        {
          label: "assert on the parsed result",
          desc: "and on what happens when the scripted reply is malformed (1.4)",
          tone: "violet",
          code: "both halves"
        }
      ],
      t: "diagram",
      id: "dg-4_8-04-0"
    },
    {
      t: "ul",
      items: [
        "whether the model will actually call the tool you defined",
        "whether your prompt produces the tone you wanted",
        "whether the model follows the schema under load",
        "whether a retrieved chunk is actually relevant",
        "anything that depends on the model's judgement"
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "Scripted tests for the machinery, an eval set for the model",
      body: [
        {
          t: "p",
          text: "Conflating them produces one of two bad outcomes. Assert on model output in CI and you get a brittle suite that breaks every time the model rephrases something, which trains people to ignore it. Rely on an eval set for everything and you have no coverage of the wiring, where module 1 found four silent failures."
        },
        {
          t: "p",
          text: "The split is clean because the boundary is clean: everything up to and including what was sent is deterministic and testable; everything the model decides is a distribution and needs a graded set with a threshold."
        }
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "Asserting on the answer instead of on the request",
      body: [
        {
          t: "p",
          text: "A test that checks the model's reply against an expected string either fails randomly against a real model or passes trivially against a scripted one. Neither tells you whether the chain built the request correctly, which is where most bugs in chain code live."
        },
        {
          t: "p",
          text: "With a scripted model, assert on the message list the model received: the system prompt, the interpolated values and the history length. Leave answer quality to an evaluation set."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Test the machinery, not the model",
      difficulty: "core",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Write a test file for a small agent: the request, the way of the tool result to the model, one answer for each call, and an unknown order. Then break the program and check that the tests notice it."
        }
      ],
      requirements: [
        "No assertion about the wording",
        "Four independent tests",
        "Break the program and count the failing tests",
        "No network and no key"
      ],
      hint: "`model.seen[1][-1]` is the last message of the second request.",
      solution: {
        lang: "python",
        title: "test_support.py",
        code: `# a complete test file for an agent: run it with  pytest -q test_support.py
import json
from langchain.agents import create_agent
from langchain_core.tools import tool

PRICES = {"A-1": 19.99}

@tool
def price(order_id: str) -> str:
    """Get the price of an order."""
    return (
        json.dumps({"id": order_id, "price": PRICES[order_id]})
        if order_id in PRICES
        else "error: unknown order"
    )

def build(model):
    return create_agent(model, [price], system_prompt="Never guess a price.")

def run(script, text):
    model = FakeChatModel(script)
    return model, build(model).invoke({"messages": [("human", text)]})["messages"]

def test_the_request():
    model, _ = run(["hi"], "hello")
    assert [x.type for x in model.seen[0]] == ["system", "human"] and model.tools == [
        "price"
    ]

def test_the_tool_result_reaches_the_model():
    model, _ = run([ask(call("price", order_id="A-1")), "19.99"], "price of A-1?")
    assert "19.99" in model.seen[1][-1].content

def test_every_call_is_answered():
    _, ms = run(
        [
            ask(
                call("price", order_id="A-1"),
                call("price", order_id="?"),
                call("nothing"),
            ),
            "ok",
        ],
        "x",
    )
    assert {c["id"] for x in ms if x.type == "ai" for c in x.tool_calls} == {
        x.tool_call_id for x in ms if x.type == "tool"
    }

def test_an_unknown_order_is_not_an_exception():
    model, ms = run(
        [ask(call("price", order_id="Z-9")), "I do not know this order."],
        "price of Z-9?",
    )
    assert "unknown order" in model.seen[1][-1].content

tests = [f for n, f in list(globals().items()) if n.startswith("test_")]
for t in tests:
    t()
    print("passed", t.__name__)
# does the suite notice a broken program? change the program, not the tests
good_price, caught = build, []

def broken(model):
    return create_agent(model, [])

build = broken
for t in tests:
    try:
        t()
    except (AssertionError, IndexError):
        caught.append(t.__name__)
build = good_price
print(f"with the tool removed, {len(caught)} of {len(tests)} tests fail")`,
        out: `passed test_the_request
passed test_the_tool_result_reaches_the_model
passed test_every_call_is_answered
passed test_an_unknown_order_is_not_an_exception
with the tool removed, 4 of 4 tests fail`,
        notes: [
          {
            t: "p",
            text: "All tests look at the request, the tool results and the structure. None of them looks at the wording."
          },
          {
            t: "p",
            text: "The last part breaks the program on purpose. A suite that stays green would be worthless."
          },
          { t: "p", text: "The run takes a moment and no money, so it can run for every commit." },
          {
            t: "p",
            text: "Whether the answer is *good* is a question for an evaluation set (14.7) and not for this file."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the suite everyone ignores",
      body: [
        {
          t: "p",
          text: "A team asserts on model output in CI. The suite is red about a third of the time, always for the same reason: the model phrased something differently. People rerun it until it passes, and eventually stop reading failures at all."
        },
        {
          t: "p",
          text: "Then a real regression ships — a partial that stopped being applied, so a literal placeholder went to the model for two weeks — and the suite was green throughout, because it was only ever asserting on output text that remained plausible."
        },
        {
          t: "p",
          text: "The fix is the split. Move the output assertions to an eval set with a threshold and a trend, where a drop is a signal rather than a failure. Replace them in CI with assertions on the resolved message list, which is deterministic, catches exactly this class of bug, and never breaks because the model chose a different synonym. A suite that fails only for real reasons is the only kind anyone reads."
        }
      ]
    }
  ],
  takeaways: [
    "**A scripted model makes a chain deterministic**, which is what makes assertion possible at all.",
    "**Assert on the resolved message list** — the highest-value test in a LangChain codebase.",
    "**Because the chain's source is not evidence about what was sent** (1.2); only the list is.",
    "**An unapplied partial is visible as literal text** in the message content.",
    "**A placeholder that over-filled is visible as a message count.**",
    "**A dropped system prompt is visible as a missing message.**",
    "**None of those three raises**, and all produce plausible answers.",
    "**Three kinds of test**: deterministic for exact behaviour, property for invariants, evaluation for quality.",
    "**The trimming property test is one line** and catches a failure that otherwise reads as model degradation.",
    "**A scripted model cannot test anything that depends on the model's judgement.**",
    "**So: scripted tests for the machinery, an eval set for the model.**",
    "**Conflating them gives a brittle suite people ignore, or no coverage of the wiring.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What is the highest-value assertion in a LangChain test suite?",
        options: [
          "The final output matches an expected string",
          "The model received the expected message list",
          "No exception was raised during the run",
          "The chain has the expected number of steps"
        ],
        answer: 1,
        why: "1.2 established that the chain's source cannot tell you what was sent — only the resolved list can, because templates, partials and placeholders all converge on it. Asserting on that list catches an unapplied partial, an over-filled placeholder and a dropped system prompt, none of which raises an exception and all of which produce plausible-looking answers."
      },
      {
        stem: "A trimmer drops the system message on long conversations. How does that surface, and what catches it?",
        options: [
          "An exception next call; try/except catches it",
          "Gradual decline; a one-line property test",
          "A context-length error; a token budget catches it",
          "A parse failure; a fixing parser catches it"
        ],
        answer: 1,
        why: "Nothing raises — the model simply runs without instructions, so tone, formatting and refusals drift, and only on long sessions. That correlation makes it read as model degradation and sends people to prompt engineering or a bigger model. Asserting that a SystemMessage survives trimming at several history lengths turns an unfalsifiable complaint into a red test."
      },
      {
        stem: "Why not assert on model output in CI?",
        options: [
          "Model calls are far too slow to run in CI",
          "It is brittle and teaches people to ignore failures",
          "Provider costs make it uneconomical to run",
          "Outputs cannot be compared across versions"
        ],
        answer: 1,
        why: "Output varies legitimately, so the suite goes red for non-reasons and people learn to rerun until green — at which point a real regression passes unnoticed. The split is to move quality assertions to an eval set with a threshold and a trend, and to keep CI assertions on the deterministic part: the resolved message list, which never changes because the model chose a different synonym."
      },
      {
        stem: "What can a scripted model not test?",
        options: [
          "Whether variables were interpolated correctly",
          "Whether the model will actually call the tool you defined",
          "Whether the system message reached the model",
          "Whether the right number of messages was sent"
        ],
        answer: 1,
        why: "Everything up to and including what was sent is deterministic and testable with a script. Whether the model chooses to call a tool is its judgement, which a scripted model supplies by construction rather than exercises — along with tone, schema adherence under load, and retrieval relevance. Those belong in an eval set, which is why the split between testing the machinery and evaluating the model is clean."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Testing",
    questions: [
      {
        level: "core",
        q: "How do you test a LangChain application?",
        strong: "A strong answer asserts on the request and splits testing from evaluation.",
        answer: [
          {
            t: "p",
            text: "With a scripted model, asserting on what the model was sent rather than on what it returned."
          },
          {
            t: "p",
            text: "That is the highest-value test available, because the chain's source cannot tell you what was actually sent — templates, partials, placeholders and trimming all converge on one resolved message list, and only that list is evidence. A scripted model records it, so you can assert on the message count, the system message and whether variables were interpolated."
          },
          {
            t: "p",
            text: "Three of the silent failures I have hit are visible in exactly that list. A partial that was never applied leaves literal brace-tone in the content. A placeholder that filled with more history than expected changes the count. A trimmer that dropped the system prompt removes a message. None of them raises, all of them produce plausible answers, and all three are one assertion away."
          },
          {
            t: "p",
            text: "Then a split: scripted tests for the machinery, an eval set for the model. Everything up to what was sent is deterministic and belongs in CI; anything that depends on the model's judgement is a distribution and belongs in a graded set with a threshold and a trend."
          }
        ]
      },
      {
        level: "advanced",
        q: "A team's CI suite is red a third of the time and people have stopped reading it. Fix it.",
        strong: "A strong answer diagnoses the conflation and moves the boundary.",
        answer: [
          {
            t: "p",
            text: "They are almost certainly asserting on model output in CI. Output varies legitimately — the model rephrases something and the test fails for a non-reason — so people rerun until green and eventually stop reading failures at all."
          },
          {
            t: "p",
            text: "The cost of that is not the wasted time, it is that a real regression then ships unnoticed. The version of this I would expect is a partial that stopped being applied, so a literal placeholder went to the model for weeks while the suite stayed green, because the output remained plausible."
          },
          {
            t: "p",
            text: "So I would move the boundary. Quality assertions go to an eval set with a threshold and a trend, where a drop is a signal to investigate rather than a build failure. CI keeps assertions on the deterministic part: the resolved message list, which never changes because the model chose a different synonym."
          },
          {
            t: "p",
            text: "The principle I would state is that a suite which fails only for real reasons is the only kind anyone reads. Everything else is a slow process of training the team to ignore the one signal you have."
          }
        ]
      },
      {
        level: "core",
        q: "What belongs in an eval set rather than a test?",
        strong: "A strong answer draws the line at the model's judgement.",
        answer: [
          {
            t: "p",
            text: "Anything that depends on the model's judgement. Whether it will actually call the tool you defined, whether your prompt produces the tone you wanted, whether it holds the output schema under real load, whether a retrieved chunk is genuinely relevant."
          },
          {
            t: "p",
            text: "A scripted model cannot exercise any of those, because it supplies the judgement by construction rather than testing it. Scripting a tool call proves your loop handles a tool call; it proves nothing about whether a real model would have made one."
          },
          {
            t: "p",
            text: "The distinction I use is where determinism ends. Everything up to and including what was sent is deterministic — the template resolution, the interpolation, the trimming, the message list, the tool protocol. Everything after that is a distribution."
          },
          {
            t: "p",
            text: "And distributions need different machinery: a graded set, a score, a threshold and a trend, run on a schedule rather than per commit. Treating a distribution as a pass/fail assertion is what produces the flaky suite, and treating the deterministic part as something only an eval can cover is what leaves the wiring untested."
          }
        ]
      }
    ]
  }
});
