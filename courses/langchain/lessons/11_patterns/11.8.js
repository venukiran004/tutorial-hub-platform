EC.receiveLesson({
  id: "11.8",
  lede: "The comparison, with the costs measured rather than asserted. On the same question — *“what is the refund policy”* against a corpus containing the answer — a single tool call is **1** model call and is the cheapest **correct** answer; the agent loop is **2**; reflection is **6**. The column that decides a design is the last one: **is it predictable?** And the part most pattern catalogues omit is that the guards are **identical across all of them** — six of them, five of which are code you write. The rule, stated once: use the least agentic pattern that solves the problem, and read the table **upward**.",
  objectives: [
    "Compare the patterns on cost, paths, looping and predictability",
    "Apply the decision tree",
    "Recognise reflection, reflexion and agentic RAG as modifiers",
    "Name the guards every pattern needs",
    "State the rule and the asymmetry behind it"
  ],
  prerequisites: ["11.1", "11.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "table",
      text: "The patterns side by side",
      sub: "And the column that matters"
    },
    {
      kind: "matrix",
      title: "The comparison, with the costs measured rather than asserted",
      caption: "On the same question against a corpus containing the answer. Each row buys a freedom and pays a bound — and the right choice is the **lowest** row that can answer the question, which is almost never the bottom one.",
      cols: ["model calls", "bounded?", "when it is right"],
      rows: ["a single call", "a router", "one tool call", "ReAct", "plan-and-execute", "a full agent"],
      cells: [
        [{ text: "1", tone: "good" }, true, "the answer is in the prompt"],
        [{ text: "2", tone: "good" }, true, "a known set of kinds"],
        [{ text: "2", tone: "good" }, true, "one lookup answers it"],
        [{ text: "3+", tone: "warn" }, false, "the next step depends"],
        [{ text: "4", tone: "warn" }, { text: "mostly", tone: "warn" }, "independent steps"],
        [{ text: "unbounded", tone: "crit" }, false, { text: "rarely", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-11_8-01-0"
    },
    {
      t: "table",
      head: ["pattern", "model calls", "paths", "loops?", "predictable?"],
      rows: [
        ["single call", "1", "1", "no", "**yes**"],
        ["call + tools", "1", "1", "no", "**yes**"],
        ["router", "1 + handler", "n categories", "no", "**yes**"],
        ["ReAct", "**2..N unbounded**", "many", "**yes**", "no"],
        ["reflection", "2 × rounds", "1", "yes", "bounded"],
        ["reflexion", "reflection + memory", "", "yes", "no"],
        ["plan-and-execute", "1 + len(plan)", "many", "yes", "after planning"],
        ["agentic RAG", "2..5 + grading", "several", "yes", "bounded"]
      ]
    },
    {
      t: "p",
      text: "The last column decides a design, because it is what lets you say something about cost and latency **before** shipping (9.3). Everything else in the table is a consequence of it."
    },
    { t: "h2", n: "02", id: "tree", text: "The decision tree", sub: "Two questions" },
    {
      kind: "tree",
      title: "Two questions, four answers",
      caption: "The first question eliminates most systems: **if the model does not need to decide anything, it is a chain, and most RAG pipelines are here** (8.1). The second is 11.1's test — sequence or choice — and only the last branch produces an agent loop. Note what the tree does **not** have: a branch that arrives at ReAct because the task is important, or because an agent was asked for.",
      root: {
        label: "Does the model decide anything?",
        sub: "the first question",
        tone: "accent",
        children: [
          { label: "A chain", sub: "most RAG pipelines (8.1)", tone: "good", edge: "no" },
          {
            label: "Sequence, or only choice?",
            sub: "11.1's test",
            tone: "violet",
            edge: "yes",
            children: [
              { label: "Router", sub: "one classification", tone: "good", edge: "choice" },
              {
                label: "Can you plan it up front?",
                sub: "the last question",
                tone: "violet",
                edge: "sequence",
                children: [
                  { label: "Plan-and-execute", sub: "1 + len(plan)", tone: "good", edge: "yes" },
                  { label: "ReAct", sub: "2..N, the model's control", tone: "warn", edge: "no" }
                ]
              }
            ]
          }
        ]
      },
      t: "diagram",
      id: "dg-11_8-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "Where the control sits",
      code: `does the model need to decide ANYTHING?
  no  -> a chain. most RAG pipelines are here (8.1).
  yes -> does the SEQUENCE vary, or only the CHOICE?
         only the choice -> ROUTER
         the sequence too -> can you plan it up front?
                             yes -> PLAN-AND-EXECUTE
                             no  -> REACT`,
      caption: "Two questions, four answers."
    },
    {
      t: "h2",
      n: "03",
      id: "modifiers",
      text: "Three modifiers, not alternatives",
      sub: "Which is the part the table hides"
    },
    {
      kind: "flow",
      title: "Three modifiers, each answering a different question from the tree",
      caption: "**This is the part the decision table hides: reflection, reflexion and agentic RAG are not rungs on the ladder, they are modifiers you add to whichever rung you landed on.** A router can have agentic RAG behind one branch; a plan-and-execute worker can reflect on its output. So the tree picks the control structure, and these three answer a separate question about **which part is unreliable.**",
      cols: 3,
      nodes: [
        { id: "q", label: "Is output QUALITY the problem?", sub: "-> reflection (11.4)", tone: "good" },
        {
          id: "r",
          label: "Does it fail the SAME way repeatedly?",
          sub: "-> reflexion (11.5)",
          tone: "good"
        },
        { id: "g", label: "Is RETRIEVAL the unreliable part?", sub: "-> agentic RAG (11.7)", tone: "good" },
        {
          id: "m",
          label: "Modifiers, not alternatives",
          sub: "added to whichever rung you chose",
          tone: "violet"
        },
        {
          id: "e",
          label: "e.g. agentic RAG behind one router branch",
          sub: "the tree still picked the structure",
          tone: "teal"
        }
      ],
      edges: [["q", "m"], ["r", "m"], ["g", "m"], ["m", "e"]],
      t: "diagram",
      id: "dg-11_8-03-2"
    },
    {
      t: "dl",
      items: [
        ["is the output **quality** the problem?", "add **reflection** (11.4)"],
        ["does it fail the **same way** repeatedly?", "add **reflexion** (11.5)"],
        ["is **retrieval** the unreliable part?", "use **agentic RAG** (11.7)"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "They compose with the base pattern",
      body: [
        {
          t: "p",
          text: "Reflection, reflexion and agentic RAG are orthogonal to the router-ReAct-planning axis. You can put reflection inside a plan-and-execute worker, or make the retrieval step of a ReAct agent corrective."
        },
        {
          t: "p",
          text: "Which matters because a catalogue presented as eight alternatives invites choosing one. The useful framing is a base pattern decided by where the control sits, plus modifiers decided by which failure you are seeing."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "guards",
      text: "The guards every pattern needs",
      sub: "Identical across all of them"
    },
    {
      kind: "layers",
      title: "Six guards, and five of them live in two places",
      caption: "Read the right-hand column: **four of the six are the router's job, because the router is the only place that can make a decision rather than raise.** The give-up node is the exception and the one most often missing — **it is what turns “the agent failed” into a response you can show a user.** And `recursion_limit` is last on purpose: a backstop for what the other five did not anticipate.",
      items: [
        { label: "An iteration budget", sub: "10.5, 8.9", tone: "good", side: "the router" },
        {
          label: "A progress check",
          sub: "10.5 - a loop achieving nothing",
          tone: "good",
          side: "the router"
        },
        {
          label: "A default branch",
          sub: "11.2 - model output is not enumerable",
          tone: "good",
          side: "the router"
        },
        {
          label: "Record which exit fired",
          sub: "10.5 - or a dead loop hides",
          tone: "good",
          side: "the router"
        },
        { label: "A give-up node", sub: "11.3 - failure as a response", tone: "violet", side: "the graph" },
        {
          label: "recursion_limit",
          sub: "8.9 - for what you did not predict",
          tone: "accent",
          side: "a backstop"
        }
      ],
      t: "diagram",
      id: "dg-11_8-04-3"
    },
    {
      t: "table",
      head: ["guard", "where", "from"],
      rows: [
        ["an iteration budget", "the router", "10.5, 8.9"],
        ["a progress check", "the router", "10.5"],
        ["a **give-up node**", "the graph", "11.3 — so failure is a response, not an exception"],
        ["a **default branch**", "the router", "11.2 — model output is not enumerable"],
        ["**which exit fired**", "recorded", "10.5 — or a dead loop hides"],
        ["`recursion_limit`", "compile / invoke", "8.9, as a backstop"]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "Five of the six are code you write",
      body: [
        {
          t: "p",
          text: "The framework provides one — `recursion_limit` — and it is the one that should fire **least** often, because it firing means every other guard failed."
        },
        {
          t: "p",
          text: "This is the part most pattern descriptions omit, and it is identical regardless of which pattern you chose. So a pattern catalogue without the guards is a catalogue of half-built systems."
        }
      ]
    },
    { t: "h2", n: "05", id: "costs", text: "The same task, six ways", sub: "Measured" },
    {
      kind: "trace",
      title: "Six patterns on one task, and the cheapest one got the answer",
      caption: "**Call + tools got the answer in one call, because the tool output was the answer** — and every row below it spends more to arrive at the same place, with reflection at **6**. Two caveats keep this honest: the single call answered **from memory**, so it is ungrounded (5.7), and the router's answer depended on the category being right (11.2). The ordering is the argument of the whole module.",
      left: "pattern",
      codeW: 160,
      vars: ["model calls", "got the answer?"],
      steps: [
        { code: "a single call", state: ["1", "from memory - ungrounded"], tone: "crit" },
        { code: "call + tools", state: ["1", "yes - the tool output IS it"], changed: [1], tone: "good" },
        {
          code: "router + handler",
          state: ["1", "yes, if the category was right"],
          changed: [1],
          tone: "good"
        },
        { code: "ReAct", state: ["2", "yes - a call to phrase it"], changed: [0], tone: "warn" },
        {
          code: "reflection",
          state: ["6", "yes, polished"],
          changed: [0],
          tone: "crit",
          note: "3 rounds x 2"
        },
        {
          code: "agentic RAG",
          state: ["2 + grading", "yes, plus a retry path"],
          changed: [0, 1],
          tone: "warn"
        }
      ],
      t: "diagram",
      id: "dg-11_8-05-4"
    },
    {
      t: "table",
      head: ["pattern", "model calls", "got the answer?", "notes"],
      rows: [
        ["single call", "1", "from memory", "**ungrounded** (5.7)"],
        ["call + tools", "**1**", "yes", "the tool output **is** the answer"],
        ["router + handler", "1", "yes", "if the category was right (11.2)"],
        ["ReAct", "2", "yes", "a second call to phrase it"],
        ["reflection", "**6**", "yes, polished", "3 rounds × 2"],
        ["agentic RAG", "2 + grading", "yes", "plus the retry path if weak"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Everything above rung 2 buys something other than the answer",
      body: [
        {
          t: "p",
          text: "The single tool call is the cheapest **correct** answer, and the single call is the cheapest answer — ungrounded, which 5.7 showed is a failing test even when the content is right."
        },
        {
          t: "p",
          text: "Above that you are buying phrasing, robustness, or the ability to handle a question **this one did not need**. All three are legitimate purchases; none of them is the answer, and knowing which one you are buying is the point of the comparison."
        }
      ]
    },
    { t: "h2", n: "06", id: "rule", text: "The rule, stated once", sub: "And the asymmetry behind it" },
    {
      kind: "flow",
      title: "Twenty real examples usually resolve to a router",
      caption: "Read the table **upward** rather than downward — start at the cheapest row and stop at the first one that works. And the practical corollary is a conversation rather than a technique: **when a stakeholder asks for an agent, ask for twenty real examples of what it must handle. Most of the time they resolve to a handful of intents with one operation each, which is a router — and saying so early is worth more than any individual pattern in this module.**",
      cols: 3,
      nodes: [
        { id: "a", label: "'We need an agent'", sub: "the usual starting point", tone: "accent" },
        { id: "t", label: "Ask for twenty real examples", sub: "of what it must handle", tone: "violet" },
        { id: "h", label: "A handful of intents", sub: "one operation each", tone: "good" },
        { id: "r", label: "Which is a router", sub: "1 call, no loop", tone: "good" },
        { id: "w", label: "Saying so early is the value", sub: "more than any pattern here", tone: "teal" }
      ],
      edges: [["a", "t"], ["t", "h"], ["h", "r"], ["r", "w"]],
      t: "diagram",
      id: "dg-11_8-06-5"
    },
    {
      t: "p",
      text: "Use the least agentic pattern that solves the problem, and read the table **upward** rather than downward."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Because the two mistakes are not symmetric",
      body: [
        {
          t: "p",
          text: "A bounded pattern that nearly works is one branch or one tool away from working — the gap is visible and the fix is local. An agent that works unpredictably is a measurement problem, a cost problem and a debugging problem simultaneously, and none of those is one change from fixed."
        },
        {
          t: "p",
          text: "There is an effort asymmetry too: moving up the ladder is additive — a router plus a loop is an agent — while moving down means discovering which of the agent's freedoms were load-bearing, which requires measurements you did not take."
        }
      ]
    },
    {
      t: "p",
      text: "The practical corollary: when a stakeholder asks for an agent, ask for **twenty real examples** of what it must handle. Most of the time they resolve to a handful of intents with one operation each — which is a router — and saying so early is worth more than any individual pattern in this module."
    },
    {
      t: "code",
      lang: "python",
      title: "The five-workflow catalogue, by its usual names",
      code: `# The names below are the ones the literature and most interviews use, and
# every one of them is a pattern this module has already built.
#
# 1. PROMPT CHAINING -- fixed sequence, each step's output feeds the next.
#        extract | normalise | summarise                        (LCEL, module 2)
#
# 2. ROUTING -- classify, then dispatch to a specialist.
#        add_conditional_edges on a classifier node              (11.2)
#
# 3. PARALLELIZATION -- independent calls at once, then join.
#        sectioning:  split the task, run the parts, combine
#        voting:      run the SAME task n times, take the consensus   (10.2, Send)
#
# 4. ORCHESTRATOR-WORKERS -- a central model decides the subtasks at
#    runtime, so the number of workers is not known in advance.    (12.5)
#
# 5. EVALUATOR-OPTIMIZER -- generate, critique, refine, loop until the
#    critic passes or a budget is spent. The critic is a separate call with
#    its own prompt, which is what makes it more than a retry.      (11.4, 11.5)
#
# AND THE SIXTH THING, which is not a workflow:
#    AGENT -- the control flow is decided by the model each turn, not by you.
#    Every item above has an edge you drew. An agent does not.      (11.3)

# THE DISTINCTION THAT MATTERS IN AN INTERVIEW AND IN PRODUCTION: a workflow
# is debuggable because the path is fixed and testable. Reach for an agent only
# when the task genuinely cannot be decomposed in advance -- which is rarer
# than it sounds, and 11.1 is the question to ask first.`,
      caption: "**Five workflows and one agent, and the line between them is whether *you* drew the edge or the model chose it** — everything in the numbered list has a fixed, testable path, and that is what makes it debuggable. The names matter because they are the vocabulary the literature and the interview use for patterns this module built under its own headings."
    },
    {
      t: "p",
      text: "**Evaluator-optimiser is the one most often confused with a retry:** a retry sends the same request again, while this sends the output to a *separate* critic with its own prompt and feeds the critique back as input. That is the difference between hoping for a better sample and telling the model what was wrong — and it is why the pattern needs a stopping rule, because a critic will always find something."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Choosing a pattern by what it can do rather than what the task needs",
      body: [
        {
          t: "p",
          text: "Architecture reviews often favour the most capable pattern — a multi-agent design, reflection — because it can handle cases the simpler one cannot. Those cases are rarely the ones the system will see, and the cost and unpredictability are paid on every request."
        },
        {
          t: "p",
          text: "Start from the least agentic pattern that solves the task, measure where it fails, and add exactly the capability those failures need."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Compare the patterns on one task",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Answer one question with six patterns, using scripted models, and count the model calls. Mark which answers come from a source. Then say which pattern you would ship for this question, and which kind of question would change your mind."
        }
      ],
      requirements: [
        "All six patterns run",
        "Count the model calls",
        "Mark the answers without a source",
        "Name the cheapest correct pattern",
        "Name a question for which ReAct is the right choice"
      ],
      hint: "A pattern is a few lines here. The counting works with `len(model.seen)`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# six patterns on one task, counted, with the question each one answers
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call

@tool
def lookup(topic: str) -> str:
    """Look up a policy."""
    return "Refunds within 30 days of purchase."

Q, ASK = [HumanMessage("What is the refund policy?")], ask(
    call("lookup", topic="refunds")
)

def single():
    m = FakeChatModel(["Usually 14 days."])
    return m.invoke(Q).content, [m]

def with_tool():
    m = FakeChatModel([ASK])
    r = m.bind_tools([lookup]).invoke(Q)
    return lookup.invoke(r.tool_calls[0]["args"]), [m]

def router():
    m = FakeChatModel(["refunds"])
    return lookup.invoke({"topic": m.invoke(Q).content}), [m]

def react():
    m, msgs = FakeChatModel([ASK, "You have 30 days."]), list(Q)
    while (r := m.bind_tools([lookup]).invoke(msgs)).tool_calls:
        msgs += [r, *[lookup.invoke(c) for c in r.tool_calls]]
    return r.content, [m]

def plan_execute():
    p, w = FakeChatModel(["look up\\nwrite"]), FakeChatModel([ASK, "You have 30 days."])
    for step in p.invoke(Q).content.split("\\n"):
        r = w.invoke(step)
    return r.content, [p, w]

def reflection():
    w, c = FakeChatModel(["30 days", "You have 30 days from purchase."]), FakeChatModel(
        ["too short", "GOOD"]
    )
    draft = w.invoke(Q).content
    while not (note := c.invoke(draft).content).startswith("GOOD"):
        draft = w.invoke(draft + note).content
    return draft, [w, c]

print(f"{'pattern':14} calls  from a source  answer")
for f in (single, with_tool, router, react, plan_execute, reflection):
    answer, models = f()
    grounded = f in (with_tool, router, react, plan_execute)
    print(
        f"{f.__name__:14} {sum(len(m.seen) for m in models):5}  {'yes' if grounded else 'NO':13}  {answer}"
    )`,
        out: `pattern        calls  from a source  answer
single             1  NO             Usually 14 days.
with_tool          1  yes            Refunds within 30 days of purchase.
router             1  yes            Refunds within 30 days of purchase.
react              2  yes            You have 30 days.
plan_execute       3  yes            You have 30 days.
reflection         4  NO             You have 30 days from purchase.`,
        notes: [
          {
            t: "p",
            text: "The cheapest correct answer is one call with a tool. Everything above it buys phrasing, or the ability to handle questions that this one is not."
          },
          { t: "p", text: "Reflection made the text nicer and never looked at a source." },
          {
            t: "p",
            text: "ReAct and the planner are right when the next step depends on the last result, or when a person must see the plan. Neither is the case here."
          },
          {
            t: "p",
            text: "Every loop in this file is safe only because the script ends it. In real code each one needs a budget, a check for progress and a way to give up."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the architecture review that asked for examples",
      body: [
        {
          t: "p",
          text: "A team proposes a multi-tool agent for an internal assistant. The reviewer asks for twenty real requests it must handle, drawn from the existing support queue rather than imagined. Eighteen of them resolve to one of four intents, each needing one lookup. Two are genuinely open-ended research questions."
        },
        {
          t: "p",
          text: "That distribution answers the design: a router for the eighteen, with one of its branches being a small ReAct agent for the open-ended pair. Cost is one classification plus a lookup for ninety percent of traffic, and the unpredictable pattern is confined to the ten percent that needs it."
        },
        {
          t: "p",
          text: "What makes this the useful move is that it requires no architectural insight — just the examples. The patterns in this module are not hard to understand; the hard part is knowing which one the actual traffic needs, and that is a question about the requests rather than about the patterns. Asking for twenty examples early is worth more than knowing any of them."
        }
      ]
    },
    {
      t: "h2",
      n: "07",
      id: "lats",
      text: "Above the table: searching over trajectories",
      sub: "LATS, and why it is almost never the answer"
    },
    {
      kind: "trace",
      title: "Three conditions, and code generation is the only common task that meets them",
      caption: "**Tree search multiplies where every pattern in the table adds.** A branching factor of three to depth four is up to 81 leaf trajectories, each a full agent run with its own tool calls, plus a value call at every node visited — the table's most expensive row is a rounding error against that. **So the three conditions are the decision**, and the third is the one that disqualifies most real systems: MCTS abandons a branch and resumes from an earlier state, which is impossible once an action has sent an email or charged a card.",
      left: "condition",
      codeW: 190,
      vars: ["code against a test suite", "a support or RAG agent"],
      steps: [
        {
          code: "actions are reversible or read-only",
          state: ["yes - run the tests again", "no - it sent the email"],
          tone: "crit"
        },
        {
          code: "a real evaluator exists",
          state: ["yes - tests pass or fail", "no - a model rates itself"],
          changed: [0, 1],
          tone: "crit"
        },
        { code: "worth tens of model calls", state: ["often yes", "no"], changed: [0, 1], tone: "crit" },
        {
          code: "so tree search is",
          state: ["where it is demonstrated", "the wrong tool"],
          changed: [0, 1],
          tone: "violet"
        },
        {
          code: "and the idea to steal",
          state: ["one deliberate fork, ranked honestly", "two calls, not eighty-one"],
          changed: [0, 1],
          tone: "good"
        }
      ],
      t: "diagram",
      id: "dg-11_8-07-6"
    },
    {
      t: "p",
      text: "Every pattern in the table commits to one trajectory. ReAct takes a step, sees the result, takes the next; reflection revises a draft; plan-and-execute fixes the plan and works through it. **None of them goes back to a decision and tries the other branch**, which is a real limitation and the thing the next rung up addresses."
    },
    {
      t: "p",
      text: "**LATS — language agent tree search — treats the agent's trajectory as a tree and searches it.** It is Monte Carlo tree search with a language model in three of the four roles: the model proposes the candidate actions at a node, the model scores how promising a state looks, the environment supplies real feedback where it can, and reflection on a failed branch becomes context for the next selection. Selection, expansion, evaluation, backpropagation — the MCTS loop, with reflection layered on so a dead end teaches the search something rather than merely being abandoned."
    },
    {
      t: "p",
      text: "It is the strongest pattern in this module on the benchmarks it was published against, and it belongs in a section at the end rather than a lesson of its own, because the cost is the whole story."
    },
    {
      t: "dl",
      items: [
        [
          "The cost is multiplicative, not additive",
          "Every pattern above adds calls in a line: six steps, six calls. A search multiplies — a branching factor of three explored to depth four is up to eighty-one leaf trajectories, each one a full agent run with its own tool calls, plus a value-model call at every node visited. The table's most expensive row is a rounding error against this."
        ],
        [
          "It needs a value signal to be better than guessing",
          "Search is only as good as the evaluation that ranks the branches. Where real feedback exists — tests that pass or fail, a compiler, a simulator, a query that returns rows — the ranking is grounded and the search works. Where the only evaluator is a model scoring its own prospects, you are paying for breadth and getting the same judgement that produced the branches."
        ],
        [
          "It needs the environment to be resettable",
          "MCTS explores a branch, abandons it, and continues from an earlier state. That is fine when the actions are reads. **When an action sends an email, charges a card or writes a row, there is no backtracking** — and a search that cannot undo its exploration is not a search, it is a sequence of mistakes."
        ]
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "The honest decision rule",
      body: [
        {
          t: "p",
          text: "Reach for tree search when all three of these hold: **the actions are reversible or read-only**, **a real evaluator exists** that is cheaper than the work being evaluated, and **the answer is worth tens of model calls**. Code generation against a test suite satisfies all three, which is why that is where it is almost always demonstrated. A support agent, an internal assistant, a RAG pipeline satisfies none of them."
        },
        {
          t: "p",
          text: "For everything else the rule from section 06 still holds and this section does not amend it: the pattern you can afford to run on every request beats the pattern that wins a benchmark. **If one trajectory with a reflection step is not good enough, the problem is usually the tools, the context or the evaluator — and all three are cheaper to fix than a search is to run.**"
        }
      ]
    },
    {
      t: "callout",
      kind: "note",
      title: "What to take from it even if you never build it",
      body: [
        {
          t: "p",
          text: "The idea worth stealing is **branching at the one decision that matters** rather than over the whole trajectory. A router that tries two retrieval strategies in parallel and keeps the better result is a one-level, two-branch search with a real evaluator, and it costs two calls instead of eighty-one. Most of the benefit people attribute to search in practice comes from that shape: a single fork, chosen deliberately, where you have something honest to rank the results with."
        }
      ]
    }
  ],
  takeaways: [
    "**The column that decides a design is ‘predictable?’** — what you can say before shipping.",
    "**Two questions**: does the model decide anything, and does the sequence vary or only the choice?",
    "**Only the choice varying is a router**; a varying sequence is ReAct, or planning if you can plan it.",
    "**Reflection, reflexion and agentic RAG are modifiers**, orthogonal to that axis.",
    "**So it is a base pattern plus modifiers**, not a choice among eight alternatives.",
    "**Six guards, identical across every pattern.**",
    "**Five are code you write**; the framework provides `recursion_limit` alone.",
    "**Which should fire least often**, because it firing means every other guard failed.",
    "**A pattern catalogue without the guards is a catalogue of half-built systems.**",
    "**The single tool call is the cheapest correct answer at 1 model call.**",
    "**A single call is cheaper and ungrounded**, which 5.7 showed is a failing test.",
    "**Reflection was 6 calls** — everything above rung 2 buys phrasing, robustness or generality.",
    "**Use the least agentic pattern that solves the problem, and read the table upward.**",
    "**Because a bounded pattern is one branch from working** and an unpredictable agent is three problems at once.",
    "**Ask for twenty real examples** — most resolve to a handful of intents with one operation each."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Which column in the pattern comparison actually decides a design?",
        options: [
          "Model calls, since they determine cost",
          "Whether cost is predictable before shipping",
          "Number of paths, which sets testability",
          "Whether the pattern can loop"
        ],
        answer: 1,
        why: "The other columns are consequences. A pattern whose model-call count you can derive by reading the graph lets you commit to a latency budget and a per-request cost; one whose step count is model output does not, which is why frameworks ship a hard recursion ceiling. Predictability is the property you trade away as you move down the ladder."
      },
      {
        stem: "How do reflection, reflexion and agentic RAG relate to the router-ReAct-planning axis?",
        options: [
          "More advanced rungs further down the ladder",
          "Modifiers that compose with a base pattern",
          "Replacements for the base when quality matters",
          "Techniques for retrieval systems only"
        ],
        answer: 1,
        why: "The base pattern is decided by where the control sits; the modifiers are decided by which failure you are observing. Treating all eight as alternatives invites picking one, when the useful question is which base plus which modifier — a ReAct agent whose retrieval step is corrective, or a planner whose workers reflect."
      },
      {
        stem: "How many of the six universal guards does the framework provide?",
        options: [
          "All six, through compile() options",
          "One: recursion_limit, the last resort",
          "Three: limits, retries and interrupts",
          "None; all six are application code"
        ],
        answer: 1,
        why: "The iteration budget, progress check, give-up node, default branch and exit recording are all code you write, in routers and nodes. recursion_limit is the runtime's only contribution and is a backstop by design. A pattern described without those five is a pattern that will run away, loop uselessly, raise instead of answering, or fail on an unmapped category."
      },
      {
        stem: "For a question whose answer is in a corpus, which pattern gives the cheapest CORRECT answer?",
        options: [
          "A single call, at 1 model call",
          "One tool-calling turn, at 1 call",
          "A ReAct agent, at 2 model calls",
          "Agentic RAG, as it verifies retrieval"
        ],
        answer: 1,
        why: "A single call is equally cheap and answers from memory, which is ungrounded — a failing test even when the content happens to be right. One tool-calling turn costs the same single model call and returns the retrieved text itself. Everything above that buys phrasing, robustness or the ability to handle questions this one did not need."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Choosing a pattern",
    questions: [
      {
        level: "core",
        q: "How would you choose an agent pattern for a new project?",
        strong: "A strong answer asks for examples before choosing.",
        answer: [
          {
            t: "p",
            text: "I would ask for twenty real requests the system must handle, taken from an existing queue rather than imagined, and let the distribution answer it."
          },
          {
            t: "p",
            text: "Then two questions. Does the model need to decide anything at all — because if not, it is a chain, and most retrieval pipelines are. And if so, does the sequence of operations vary by request or only the choice? Only the choice is a router. A varying sequence is ReAct, or plan-and-execute if the steps are knowable up front."
          },
          {
            t: "p",
            text: "The thing I have seen repeatedly is that eighteen of twenty requests resolve to a handful of intents with one operation each, and two are genuinely open-ended. That answers the design: a router for the eighteen, with one branch being a small agent for the rest. The unpredictable pattern is then confined to the traffic that needs it."
          },
          {
            t: "p",
            text: "And I would treat reflection, reflexion and corrective retrieval as modifiers rather than alternatives — they compose with whichever base pattern the control question picked, and which one you add is decided by the failure you are actually seeing."
          }
        ]
      },
      {
        level: "advanced",
        q: "What do pattern catalogues usually leave out?",
        strong: "A strong answer names the guards and that they are universal.",
        answer: [
          {
            t: "p",
            text: "The guards, and the fact that they are identical regardless of which pattern you picked. A catalogue without them is a catalogue of half-built systems."
          },
          {
            t: "p",
            text: "There are six. An iteration budget in the router, so the graph returns rather than hitting the recursion limit. A progress check, because a budget bounds iterations and notices nothing about whether anything is advancing — I measured a refiner burning its full budget producing identical output. A give-up node, so exhaustion is a response rather than an exception and the user does not get a 500."
          },
          {
            t: "p",
            text: "A default branch on any router over model output, because the set of strings a model can emit is not enumerable — I have seen a year-old router start raising after a model upgrade changed how closely it followed a formatting instruction. Recording which exit fired, because 'good enough' and 'ran out of budget' produce the same output and a dead loop otherwise hides for months."
          },
          {
            t: "p",
            text: "And the recursion limit, which is the only one the framework gives you and the one that should fire least often — it firing means all the others failed."
          },
          {
            t: "p",
            text: "The second thing catalogues leave out is the cost comparison on one task. I measured the same question at one model call for a single tool-calling turn, two for a ReAct loop, and six for three rounds of reflection. Seeing those side by side changes which pattern looks reasonable."
          }
        ]
      },
      {
        level: "core",
        q: "How would you migrate an existing agent to a simpler pattern?",
        strong: "A strong answer measures the traffic before changing anything.",
        answer: [
          {
            t: "p",
            text: "By measuring what the agent actually does before changing anything, because the question is which of its freedoms are load-bearing and that is answerable from traces."
          },
          {
            t: "p",
            text: "So: log the sequence of tools each request used, and the step count. Then look at the distribution of distinct sequences. If ninety percent of requests use one tool once, chosen from five, the agent is a router with extra steps and the migration is mechanical."
          },
          {
            t: "p",
            text: "That measurement is also the risk assessment. The requests with long or unusual sequences are the ones a router would break, and counting them tells me whether to keep an agent branch for that traffic rather than guessing."
          },
          {
            t: "p",
            text: "I would migrate incrementally rather than rewrite: put a router in front, send the recognised intents to direct handlers, and leave the existing agent as the fallback branch. Then the change is additive and reversible, and the fallback rate is the metric that tells me how well the categories cover the traffic."
          },
          {
            t: "p",
            text: "What I would not do is lead with the architecture argument. 'This should be a router' is a position; 'ninety percent of requests make one tool call and here is the distribution' is a measurement, and only one of those settles a disagreement."
          },
          {
            t: "p",
            text: "And I would keep the guards either way, since they are identical across patterns and the router still needs a default branch."
          }
        ]
      }
    ]
  }
});
