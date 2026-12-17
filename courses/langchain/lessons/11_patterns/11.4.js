EC.receiveLesson({
  id: "11.4",
  lede: "Generate, critique, revise — and the cost is the part worth measuring first. Three rounds took **3 generator calls plus 3 critic calls**, so **6 model calls** where a single call would have been one, and the tokens are worse than the call count suggests because each generation carries the previous critique and each critique carries the full draft. The gain has a shape: the **first revision added the most**, which is why the honest question is not *does reflection help* but *where does another round stop helping*. And the limit is structural — the critic is the same model with a different prompt, so it **shares the generator's blind spots**.",
  objectives: [
    "Build a generate-critique-revise loop",
    "Count the model calls and explain why tokens are worse",
    "Say where the gain comes from and where it stops",
    "Explain what reflection cannot catch and why",
    "Give the router three exits rather than two"
  ],
  prerequisites: ["10.5", "7.4"],
  blocks: [
    { t: "h2", n: "01", id: "loop", text: "Generate, critique, revise", sub: "Three rounds" },
    {
      kind: "trace",
      title: "The critique feeds back into the next generation",
      caption: "Three rounds, and the loop exits on the critic's `GOOD` rather than on a counter. What makes this a pattern and not just two prompts is the **feedback edge**: round 2's generator sees *“Too terse. State the payment method”*, so the critique is an **input** to the next draft rather than a report about the last one. Which is also where the cost comes from — §02 — because that text is carried forward.",
      left: "round",
      codeW: 130,
      vars: ["critique", "exits?"],
      steps: [
        { code: "1", state: ["Too terse. State the payment method.", "no"], tone: "warn" },
        { code: "2", state: ["Better. Add the processing time.", "no"], changed: [0], tone: "warn" },
        { code: "3", state: ["GOOD", "yes"], changed: [0, 1], tone: "good", note: "not a counter" }
      ],
      t: "diagram",
      id: "dg-11_4-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Three rounds (executed)",
      code: `import operator
from typing import Annotated, Literal, TypedDict
from pydantic import BaseModel
from langgraph.graph import END, START, StateGraph
from fake import FakeChatModel

class S(TypedDict, total=False):
    draft: str
    critique: str
    previous: str
    rounds: Annotated[int, operator.add]
    exit: str
    log: Annotated[list[str], operator.add]

DRAFTS = [
    "Refunds take 30 days.",
    "Refunds are available within 30 days of purchase, to the original payment method.",
    "Refunds are available within 30 days of purchase and reach the original payment method within 5 business days.",
]
CRITIQUES = [
    "Too terse. State the payment method.",
    "Better. Add the processing time.",
    "GOOD",
]

def build(writer, critic, budget=3):
    def generate(s):
        note = (
            f" Revise. Draft: {s['draft']} Critique: {s['critique']}"
            if s.get("critique")
            else ""
        )
        d = writer.invoke("Answer the refund question." + note).content
        return {"draft": d, "rounds": 1, "log": [f"generate: {d[:40]}"]}

    def review(s):
        c = critic.invoke(f"Criticise: {s['draft']}").content
        why = (
            "good"
            if c.startswith("GOOD")
            else (
                "no progress"
                if c == s.get("critique")
                else "budget" if s["rounds"] >= budget else ""
            )
        )
        return {"critique": c, "exit": why, "log": [f"critique: {c}"]}

    g = StateGraph(S)
    g.add_node("generate", generate)
    g.add_node("review", review)
    g.add_edge(START, "generate")
    g.add_edge("generate", "review")
    g.add_conditional_edges(
        "review", lambda s: END if s["exit"] else "generate", ["generate", END]
    )
    return g.compile()

writer, critic = FakeChatModel(DRAFTS), FakeChatModel(CRITIQUES)
out = build(writer, critic).invoke({})
print(*out["log"], sep="\\n")
print("exit:", out["exit"], "| final:", out["draft"])`,
      out: `generate: Refunds take 30 days.
critique: Too terse. State the payment method.
generate: Refunds are available within 30 days of 
critique: Better. Add the processing time.
generate: Refunds are available within 30 days of 
critique: GOOD
exit: good | final: Refunds are available within 30 days of purchase and reach the original payment method within 5 business days.`,
      caption: "The critique feeds back into the next generation."
    },
    {
      t: "trace",
      kind: "state",
      title: "One loop, three exits",
      caption: "Choose how the critic behaves. The key `exit` records why the loop ended.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "generate", x: 228, y: 55, label: "generate" },
          { id: "review", x: 412, y: 55, label: "review" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "generate", "", false],
          ["generate", "review", "", false],
          ["review", "__end__", "", true],
          ["review", "generate", "", true]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "ends well",
          frames: [
            {
              label: "generate",
              active: ["generate"],
              done: [],
              ups: [["generate", "{draft: Refunds take 30 days., rounds: 1, log: [generate: Refunds take 30 days.]}"]],
              rows: [["draft", null, "Refunds take 30 days.", true], ["rounds", null, "1", true]],
              next: ["review"],
              note: ""
            },
            {
              label: "review",
              active: ["review"],
              done: ["generate"],
              ups: [
                [
                  "review",
                  "{critique: Too terse. State the payment method., exit: \"\", log: [critique: Too terse. State the payment metho…"
                ]
              ],
              rows: [
                ["draft", "Refunds take 30 days.", "Refunds take 30 days.", false],
                ["rounds", "1", "1", false],
                ["critique", null, "Too terse. State the payment method.", true],
                ["exit", null, "\"\"", true]
              ],
              next: ["generate"],
              note: ""
            },
            {
              label: "generate",
              active: ["generate"],
              done: ["generate", "review"],
              ups: [
                [
                  "generate",
                  "{draft: Refunds are available within 30 days of purchase, to the original payment method., rounds: 1, log: [g…"
                ]
              ],
              rows: [
                [
                  "draft",
                  "Refunds take 30 days.",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  true
                ],
                ["critique", "Too terse. State the payment method.", "Too terse. State the payment method.", false],
                ["rounds", "1", "2", true],
                ["exit", "\"\"", "\"\"", false]
              ],
              next: ["review"],
              note: ""
            },
            {
              label: "review",
              active: ["review"],
              done: ["generate", "review"],
              ups: [
                [
                  "review",
                  "{critique: Better. Add the processing time., exit: \"\", log: [critique: Better. Add the processing time.]}"
                ]
              ],
              rows: [
                [
                  "draft",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  false
                ],
                ["critique", "Too terse. State the payment method.", "Better. Add the processing time.", true],
                ["rounds", "2", "2", false],
                ["exit", "\"\"", "\"\"", false]
              ],
              next: ["generate"],
              note: ""
            },
            {
              label: "generate",
              active: ["generate"],
              done: ["generate", "review"],
              ups: [
                [
                  "generate",
                  "{draft: Refunds are available within 30 days of purchase and reach the original payment method within 5 busin…"
                ]
              ],
              rows: [
                [
                  "draft",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  "Refunds are available within 30 days of purchase and reach the original payment method within 5 business days.",
                  true
                ],
                ["critique", "Better. Add the processing time.", "Better. Add the processing time.", false],
                ["rounds", "2", "3", true],
                ["exit", "\"\"", "\"\"", false]
              ],
              next: ["review"],
              note: ""
            },
            {
              label: "review",
              active: ["review"],
              done: ["generate", "review"],
              ups: [["review", "{critique: GOOD, exit: good, log: [critique: GOOD]}"]],
              rows: [
                [
                  "draft",
                  "Refunds are available within 30 days of purchase and reach the original payment method within 5 business days.",
                  "Refunds are available within 30 days of purchase and reach the original payment method within 5 business days.",
                  false
                ],
                ["critique", "Better. Add the processing time.", "GOOD", true],
                ["rounds", "3", "3", false],
                ["exit", "\"\"", "good", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "critic repeats itself",
          frames: [
            {
              label: "generate",
              active: ["generate"],
              done: [],
              ups: [["generate", "{draft: Refunds take 30 days., rounds: 1, log: [generate: Refunds take 30 days.]}"]],
              rows: [["draft", null, "Refunds take 30 days.", true], ["rounds", null, "1", true]],
              next: ["review"],
              note: ""
            },
            {
              label: "review",
              active: ["review"],
              done: ["generate"],
              ups: [["review", "{critique: Cite the source., exit: \"\", log: [critique: Cite the source.]}"]],
              rows: [
                ["draft", "Refunds take 30 days.", "Refunds take 30 days.", false],
                ["rounds", "1", "1", false],
                ["critique", null, "Cite the source.", true],
                ["exit", null, "\"\"", true]
              ],
              next: ["generate"],
              note: ""
            },
            {
              label: "generate",
              active: ["generate"],
              done: ["generate", "review"],
              ups: [
                [
                  "generate",
                  "{draft: Refunds are available within 30 days of purchase, to the original payment method., rounds: 1, log: [g…"
                ]
              ],
              rows: [
                [
                  "draft",
                  "Refunds take 30 days.",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  true
                ],
                ["critique", "Cite the source.", "Cite the source.", false],
                ["rounds", "1", "2", true],
                ["exit", "\"\"", "\"\"", false]
              ],
              next: ["review"],
              note: ""
            },
            {
              label: "review",
              active: ["review"],
              done: ["generate", "review"],
              ups: [["review", "{critique: Cite the source., exit: no progress, log: [critique: Cite the source.]}"]],
              rows: [
                [
                  "draft",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  false
                ],
                ["critique", "Cite the source.", "Cite the source.", false],
                ["rounds", "2", "2", false],
                ["exit", "\"\"", "no progress", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "always something new",
          frames: [
            {
              label: "generate",
              active: ["generate"],
              done: [],
              ups: [["generate", "{draft: Refunds take 30 days., rounds: 1, log: [generate: Refunds take 30 days.]}"]],
              rows: [["draft", null, "Refunds take 30 days.", true], ["rounds", null, "1", true]],
              next: ["review"],
              note: ""
            },
            {
              label: "review",
              active: ["review"],
              done: ["generate"],
              ups: [["review", "{critique: a, exit: \"\", log: [critique: a]}"]],
              rows: [
                ["draft", "Refunds take 30 days.", "Refunds take 30 days.", false],
                ["rounds", "1", "1", false],
                ["critique", null, "a", true],
                ["exit", null, "\"\"", true]
              ],
              next: ["generate"],
              note: ""
            },
            {
              label: "generate",
              active: ["generate"],
              done: ["generate", "review"],
              ups: [
                [
                  "generate",
                  "{draft: Refunds are available within 30 days of purchase, to the original payment method., rounds: 1, log: [g…"
                ]
              ],
              rows: [
                [
                  "draft",
                  "Refunds take 30 days.",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  true
                ],
                ["critique", "a", "a", false],
                ["rounds", "1", "2", true],
                ["exit", "\"\"", "\"\"", false]
              ],
              next: ["review"],
              note: ""
            },
            {
              label: "review",
              active: ["review"],
              done: ["generate", "review"],
              ups: [["review", "{critique: b, exit: \"\", log: [critique: b]}"]],
              rows: [
                [
                  "draft",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  false
                ],
                ["critique", "a", "b", true],
                ["rounds", "2", "2", false],
                ["exit", "\"\"", "\"\"", false]
              ],
              next: ["generate"],
              note: ""
            },
            {
              label: "generate",
              active: ["generate"],
              done: ["generate", "review"],
              ups: [
                [
                  "generate",
                  "{draft: Refunds are available within 30 days of purchase and reach the original payment method within 5 busin…"
                ]
              ],
              rows: [
                [
                  "draft",
                  "Refunds are available within 30 days of purchase, to the original payment method.",
                  "Refunds are available within 30 days of purchase and reach the original payment method within 5 business days.",
                  true
                ],
                ["critique", "b", "b", false],
                ["rounds", "2", "3", true],
                ["exit", "\"\"", "\"\"", false]
              ],
              next: ["review"],
              note: ""
            },
            {
              label: "review",
              active: ["review"],
              done: ["generate", "review"],
              ups: [["review", "{critique: c, exit: budget, log: [critique: c]}"]],
              rows: [
                [
                  "draft",
                  "Refunds are available within 30 days of purchase and reach the original payment method within 5 business days.",
                  "Refunds are available within 30 days of purchase and reach the original payment method within 5 business days.",
                  false
                ],
                ["critique", "b", "c", true],
                ["rounds", "3", "3", false],
                ["exit", "\"\"", "budget", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    { t: "h2", n: "02", id: "cost", text: "The cost, counted", sub: "And the tokens are worse" },
    {
      kind: "flow",
      title: "Six calls is the floor, and the tokens are worse than six times",
      caption: "**Each generation carries the previous critique and each critique carries the full draft, so the per-call token count grows with the round number — the sixth call is the most expensive one, not an equal sixth of the total.** Which means the honest way to price reflection is in **tokens rather than calls**, and that the growth is superlinear in rounds: *“just add one more round”* is not a sixth more cost.",
      cols: 3,
      nodes: [
        { id: "c", label: "3 generator + 3 critic = 6 calls", sub: "where one call was 1", tone: "warn" },
        {
          id: "g",
          label: "Each generation carries the critique",
          sub: "and each critique the draft",
          tone: "crit"
        },
        {
          id: "p",
          label: "So per-call tokens grow with the round",
          sub: "the sixth call is the dearest",
          tone: "crit"
        },
        {
          id: "t",
          label: "Price it in tokens, not calls",
          sub: "the growth is superlinear",
          tone: "violet"
        },
        {
          id: "o",
          label: "'One more round' is not +1/6",
          sub: "which is the budgeting error",
          tone: "teal"
        }
      ],
      edges: [["c", "g"], ["g", "p"], ["p", "t"], ["t", "o"]],
      t: "diagram",
      id: "dg-11_4-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Calls and tokens (executed)",
      code: `def tokens(model):  # 4 characters are roughly one token
    return [sum(len(str(m.content)) for m in seen) // 4 for seen in model.seen]

print(
    "calls:",
    len(writer.seen),
    "+",
    len(critic.seen),
    "=",
    len(writer.seen) + len(critic.seen),
)
print("input tokens per generation:", tokens(writer), " per critique:", tokens(critic))`,
      out: `calls: 3 + 3 = 6
input tokens per generation: [6, 27, 41]  per critique: [8, 23, 30]`,
      caption: "A single call would have been **1**. And the later calls are the larger ones."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The token cost is worse than 6×",
      body: [
        {
          t: "p",
          text: "Each generation carries the previous critique, and each critique carries the full draft. So the per-call token count grows with the round number — the sixth call is the most expensive one, not an equal sixth of the total."
        },
        {
          t: "p",
          text: "Which means the honest way to price reflection is in tokens rather than calls, and the growth is superlinear in rounds. A “just add one more round” change is not a sixth more cost."
        }
      ]
    },
    { t: "h2", n: "03", id: "gain", text: "Where the gain comes from", sub: "And where it stops" },
    {
      kind: "trace",
      title: "The first revision added the most, for a structural reason",
      caption: "Round 1 to 2 adds the payment method; round 2 to 3 adds a processing time. **The diminishing return is not a tuning artefact to be optimised away — it follows from the critic being the same model with a different prompt, so it shares the generator's blind spots: a third round finds style issues because the errors it can see, it already saw.** Which is why a *different* model as critic behaves differently.",
      left: "draft",
      codeW: 110,
      vars: ["what it added", "size of the gain"],
      steps: [
        { code: "round 1", state: ["'Refunds take 30 days.'", "baseline"], tone: "accent" },
        { code: "round 2", state: ["the payment method", "the most"], changed: [0, 1], tone: "good" },
        { code: "round 3", state: ["5 business days", "less"], changed: [0, 1], tone: "warn" },
        {
          code: "round 4+",
          state: ["style, not errors", "same blind spots"],
          tone: "crit",
          note: "same model, same gaps"
        }
      ],
      t: "diagram",
      id: "dg-11_4-03-3"
    },
    {
      t: "code",
      lang: "python",
      title: "The three drafts (executed)",
      code: `for i, d in enumerate(DRAFTS, 1):
    print(i, len(d.split()), "words:", d)`,
      out: `1 4 words: Refunds take 30 days.
2 13 words: Refunds are available within 30 days of purchase, to the original payment method.
3 18 words: Refunds are available within 30 days of purchase and reach the original payment method within 5 business days.`,
      caption: "Written for this example. With a real model, measure on your own task how much each round adds."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Two rounds is the common answer, for a structural reason",
      body: [
        {
          t: "p",
          text: "The critic is the same model with a different prompt, so it shares the generator's blind spots. A third round tends to find style issues rather than errors — because the errors it can see, it already saw."
        },
        {
          t: "p",
          text: "So the diminishing return is not a tuning artefact to be optimised away. It follows from the critic and the generator being the same thing, and it is why a *different* model as critic, or a critic with **retrieved documents** in front of it, behaves differently."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "cannot",
      text: "What reflection cannot catch",
      sub: "7.4's finding, in a new place"
    },
    {
      kind: "timeline",
      title: "Reflection costs 6 calls where 1 would do",
      caption: "Generate, critique, revise — and the cost is the part worth measuring first. Three rounds took **3 generator calls plus 3 critic calls**, so six model calls against one, and the token count grows faster still because each round carries the critique.",
      span: 7,
      tick: 1,
      unit: "model calls",
      lanes: [
        { label: "a single call", bars: [[0, 1, "1", "good"]] },
        { label: "1 round", bars: [[0, 2, "2", "teal"]] },
        { label: "2 rounds", bars: [[0, 4, "4", "warn"]] },
        { label: "3 rounds", bars: [[0, 6, "6 — for one answer", "crit"]] }
      ],
      t: "diagram",
      id: "dg-11_4-04-0"
    },
    {
      t: "p",
      text: "It cannot catch what the model does not know. A factual error the model believes produces a critique that **confirms** it — which is 7.4's measurement in a new setting: a model checking its own output shares the error it is checking for."
    },
    {
      t: "table",
      head: ["reflection improves", "reflection does not reliably improve"],
      rows: [
        ["completeness — it noticed the payment method was missing", "factual accuracy against the world"],
        ["structure — format, ordering, tone", "anything requiring information the model lacks"],
        ["instruction-following — did it answer the question asked", ""]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "A complement to grounding, not a substitute",
      body: [
        {
          t: "p",
          text: "A critic with the **retrieved documents** in front of it can catch a factual error; a critic working from memory cannot. So reflection and retrieval address different failures and neither replaces the other."
        },
        {
          t: "p",
          text: "Which also suggests the cheapest useful version: give the critic the sources. That costs tokens and turns an unverifiable critique into a checkable one — the same move 5.7 made with citations."
        }
      ]
    },
    { t: "h2", n: "05", id: "guard", text: "Three exits, not two", sub: "10.5's progress check" },
    {
      kind: "flow",
      title: "Three exits, and the flag is the only signal the loop is working",
      caption: "The third exit is 10.5's progress check: **a critic that says the same thing twice means the loop is not converging.** And recording **which** exit fired is not optional monitoring — *“good enough”* and *“ran out of rounds”* produce the same output, so **the output alone cannot distinguish them, and a loop whose budget is always the exit has no real exit condition.**",
      cols: 3,
      nodes: [
        { id: "g", label: "The critique says GOOD", sub: "-> END", tone: "good" },
        { id: "b", label: "The round budget is spent", sub: "-> END, with a flag", tone: "warn" },
        { id: "u", label: "The critique is unchanged", sub: "-> END, with a flag (10.5)", tone: "warn" },
        { id: "s", label: "The outputs look identical", sub: "so record which fired", tone: "violet" },
        {
          id: "n",
          label: "Budget always the exit = no exit condition",
          sub: "an expensive no-op",
          tone: "crit"
        }
      ],
      edges: [["g", "s"], ["b", "s"], ["u", "s"], ["s", "n"]],
      t: "diagram",
      id: "dg-11_4-05-4"
    },
    {
      t: "p",
      text: "A critic that says the same thing twice means the loop is not converging. So the router wants three exits:"
    },
    {
      t: "ul",
      items: [
        "the critique says it is good → `END`",
        "the round budget is spent → `END`, **with a flag**",
        "the critique is **unchanged** → `END`, with a flag"
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "And record which exit fired",
      body: [
        {
          t: "p",
          text: "*“Good enough”* and *“ran out of rounds”* producing the same output is how a reflection loop quietly becomes an expensive no-op (10.5). The output alone cannot distinguish them."
        },
        {
          t: "p",
          text: "So the flag is not optional monitoring — it is the only signal that tells you whether the loop is doing work. A loop whose budget is always the exit has no real exit condition."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build reflection and price it",
      difficulty: "core",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Give the critic the source document, and make its judgement **checkable**: every verdict must quote a sentence of the source, and your code verifies the quote. The loop ends with one of three named exits."
        }
      ],
      requirements: [
        "The critic's answer is a schema",
        "Code checks that the quote is in the source",
        "At most two rounds",
        "The result names the exit",
        "Compare the number of model calls with a single call"
      ],
      hint: "`review.quote in source` is a check that needs no model.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a critic that can be checked: it must quote the source for every complaint and for
# its approval
SOURCE = "Refunds: within 30 days of purchase. Processing: 5 business days. Gift cards cannot be refunded."

class Review(BaseModel):
    ok: bool
    quote: str  # the sentence of the source that decides it

def grounded(review, source):
    return review.quote != "" and review.quote in source

def loop(drafts, reviews, budget=2):
    for n, (draft, review) in enumerate(zip(drafts, reviews), 1):
        if not grounded(review, SOURCE):
            return draft, n, "critic not grounded"  # it invents: stop listening to it
        if review.ok:
            return draft, n, "good"
        if n == budget:
            return draft, n, "budget"

A, B = "Refunds within 30 days.", "Refunds within 30 days, except gift cards."
print(
    loop(
        [A, B],
        [
            Review(ok=False, quote="Gift cards cannot be refunded."),
            Review(ok=True, quote="within 30 days of purchase"),
        ],
    )
)
print(loop([A, B], [Review(ok=False, quote="Refunds take 14 days.")]))
print(loop([A, A], [Review(ok=False, quote="Gift cards cannot be refunded.")] * 2))

def model_calls(rounds):
    return 2 * rounds

print(
    "calls for 1, 2, 3 rounds:",
    [model_calls(n) for n in (1, 2, 3)],
    "against 1 without reflection",
)`,
        out: `('Refunds within 30 days, except gift cards.', 2, 'good')
('Refunds within 30 days.', 1, 'critic not grounded')
('Refunds within 30 days.', 2, 'budget')
calls for 1, 2, 3 rounds: [2, 4, 6] against 1 without reflection`,
        notes: [
          {
            t: "p",
            text: "A critic without the source can only judge style, completeness and structure. It shares the beliefs of the writer."
          },
          { t: "p", text: "With a quote you can check the critic by code, at no cost." },
          {
            t: "p",
            text: "Every result says why the loop ended. Without it, *good* and *out of rounds* look the same."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the reflection loop that fixed nothing",
      body: [
        {
          t: "p",
          text: "A summarisation service adds a reflection loop with three rounds to improve quality. Costs triple. A sample review finds the summaries are better written and still contain the same factual errors they had before — including a wrong date that appears in every version of one summary."
        },
        {
          t: "p",
          text: "The critic is the same model that wrote the summary, working from the same context. It cannot see that the date is wrong, because the belief that produced the date is the belief it is checking with. So it critiques what it can assess — phrasing, completeness, structure — and the facts pass unchallenged three times."
        },
        {
          t: "p",
          text: "Two changes, and they are different in kind. Give the critic the **source document**, which turns an unverifiable critique into a checkable one and is the only version that can catch a wrong date. And stop at two rounds, since the measurements show the first revision carries most of the gain. The transferable point is that reflection improves what a model can **judge** about its own output, and factual accuracy against a source is not that — it needs the source."
        }
      ]
    }
  ],
  takeaways: [
    "**Three rounds cost 6 model calls** — 3 generator plus 3 critic — against 1 for a single call.",
    "**And the tokens are worse than 6x**, because each call carries the previous round's output.",
    "**So price reflection in tokens, not calls** — the growth is superlinear in rounds.",
    "**The first revision added the most**, which is the usual shape.",
    "**So the question is where another round stops helping**, not whether reflection helps.",
    "**Two rounds is the common answer, structurally**: the critic shares the generator's blind spots.",
    "**Because it is the same model with a different prompt.**",
    "**A third round finds style rather than errors** — the errors it can see, it already saw.",
    "**Reflection cannot catch what the model does not know** (7.4).",
    "**It improves completeness, structure and instruction-following.**",
    "**It does not reliably improve factual accuracy against the world.**",
    "**So it complements grounding rather than replacing it** — give the critic the sources.",
    "**Three exits, not two**: good enough, budget spent, and critique unchanged.",
    "**Record which exit fired**, or an expensive no-op is indistinguishable from success."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A three-round reflection loop made 6 model calls. Why is the token cost worse than six times a single call?",
        options: [
          "Critic prompts are longer than generator prompts",
          "Each call carries the last draft or critique",
          "The framework retries failed critiques",
          "Reflection requires a larger model"
        ],
        answer: 1,
        why: "The calls are not equal in size: round three's generation includes round two's critique, and that critique included round two's full draft. So the last call is the most expensive rather than an equal sixth. Pricing reflection in calls understates it, and 'just one more round' is not a sixth more cost."
      },
      {
        stem: "Why does a third round of reflection typically help less than the first?",
        options: [
          "The model grows less careful as context grows",
          "The critic shares the generator's blind spots",
          "All iterative processes show diminishing returns",
          "The critique prompt degrades with repetition"
        ],
        answer: 1,
        why: "The diminishing return is structural rather than incidental. One model cannot critique a belief it holds, so the issues it is capable of noticing surface in the first pass or two; after that it finds style. That is also why a different model as critic, or a critic given the source documents, behaves differently."
      },
      {
        stem: "What does reflection reliably fail to improve?",
        options: [
          "Response structure and formatting",
          "Factual accuracy against the world",
          "Whether the answer addressed the question",
          "Completeness of the response"
        ],
        answer: 1,
        why: "A model checking its own output shares the error it is checking for, so a wrong fact the model believes passes every round unchallenged. That is the same finding as a model judging whether its answer is grounded. Reflection improves what the model can judge — completeness, structure, instruction-following — and factual accuracy against a source requires the source."
      },
      {
        stem: "Why does a reflection router need three exits rather than two?",
        options: [
          "To handle generator failures as a separate case",
          "Stalled, good-enough and out-of-budget all differ",
          "To allow a human approval step inside the loop",
          "To support a variable number of review rounds"
        ],
        answer: 1,
        why: "Exiting only on approval or budget means a non-converging loop burns the full budget producing identical output, and the result looks the same as a successful run. A progress check catches the stalled case, and recording which exit fired is what reveals that the loop's budget is always the exit — the signature of a loop with no real exit condition."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Reflection",
    questions: [
      {
        level: "core",
        q: "Is reflection worth the cost?",
        strong: "A strong answer prices it and names what it improves.",
        answer: [
          {
            t: "p",
            text: "Sometimes, and I would price it before deciding. I measured three rounds costing six model calls — three generations and three critiques — against one for a single call."
          },
          {
            t: "p",
            text: "And the token cost is worse than the call count, because each generation carries the previous critique and each critique carries the full draft. So the sixth call is the most expensive one, not an equal sixth, and the growth is superlinear in rounds."
          },
          {
            t: "p",
            text: "What it buys is real but specific. In my measurements the first revision added the most — it caught a missing piece of information — and the third found phrasing. So reflection improves completeness, structure and instruction-following."
          },
          {
            t: "p",
            text: "What it does not improve is factual accuracy, and that is structural: the critic is the same model with a different prompt, so it shares the generator's blind spots. A wrong fact the model believes gets a critique that confirms it. So I would treat reflection as a complement to grounding, and if accuracy is the problem I would give the critic the source documents rather than add rounds."
          }
        ]
      },
      {
        level: "advanced",
        q: "How would you decide how many reflection rounds to use?",
        strong: "A strong answer stops at two and instruments the exits.",
        answer: [
          {
            t: "p",
            text: "Two as a default, and then instrument it rather than guess — because the thing I actually want to know is whether the loop is doing work, and the output cannot tell me."
          },
          {
            t: "p",
            text: "Two is the default for a structural reason rather than an empirical one. The critic and the generator are the same model, so the issues it is capable of noticing surface in the first pass or two. After that it finds style, because the errors it can see it already saw."
          },
          {
            t: "p",
            text: "For instrumentation I would give the router three exits and record which fired: the critique approved, the budget was spent, or the critique was unchanged from the previous round. That third one is the progress check, and it is what catches a non-converging loop burning the full budget on identical output."
          },
          {
            t: "p",
            text: "The flag matters because 'good enough' and 'ran out of rounds' produce the same output, so a loop whose budget is always the exit looks exactly like a working one. I have seen that cost triple for no quality change, undetected for months."
          },
          {
            t: "p",
            text: "If the exits show the budget always firing, the answer is not more rounds — it is that the critic's threshold is unreachable or the critic has nothing useful to say, and both are better fixed than funded."
          }
        ]
      },
      {
        level: "core",
        q: "How would you make a critic more useful than a second pass of the same model?",
        strong: "A strong answer gives the critic something the generator lacked.",
        answer: [
          {
            t: "p",
            text: "By giving it something the generator did not have, because otherwise it shares the generator's blind spots by construction and can only find style."
          },
          {
            t: "p",
            text: "The cheapest and most effective version is the source documents. A critic with the retrieved passages in front of it can check a claim against them; a critic working from memory is asking the model whether it believes what it just said. That turns an unverifiable critique into a checkable one — the same move citations make."
          },
          {
            t: "p",
            text: "A different model is the other option, and it helps for a specific reason: its errors are not perfectly correlated with the generator's. Though I would be careful about the version of that argument where both models are from the same family and trained on similar data — then the independence is smaller than it looks."
          },
          {
            t: "p",
            text: "A checklist in the critic's prompt is underrated. 'Does it state the time period, the destination and the exceptions' gives the critic criteria rather than a general invitation to find fault, and criteria are testable."
          },
          {
            t: "p",
            text: "And where a deterministic check exists, use it instead: a schema validating, a number parsing, a citation resolving to a retrieved id. Those are free, exact, and they catch things no critic reliably does."
          }
        ]
      }
    ]
  }
});
