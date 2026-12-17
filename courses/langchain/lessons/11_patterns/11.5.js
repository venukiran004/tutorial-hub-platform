EC.receiveLesson({
  id: "11.5",
  lede: "Reflexion is reflection plus memory **across** attempts — so the mechanism is 9.6's store rather than 9.5's thread state, because the memory has to outlive the conversation or there is nothing new here. The run wrote a real lesson: *“When asked about refunds, always state the destination of the money.”* Then a **different** task passed first time with that lesson in its prompt. That is “verbal reinforcement” — no weights change, the improvement is a sentence in the context. And it inherits 9.6's worst failure hardest: a lesson written by the model from a **single** failure is overfitted by construction, and it is injected into every future attempt.",
  objectives: [
    "Distinguish reflexion from reflection by where the memory lives",
    "Build an attempt loop that writes a lesson on failure",
    "Show a later task benefiting from the stored lesson",
    "Explain why a lesson is overfitted by construction",
    "Say what reflexion requires to work at all"
  ],
  prerequisites: ["11.4", "9.6"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "difference",
      text: "Reflection plus memory across attempts",
      sub: "So the store, not the thread"
    },
    {
      kind: "matrix",
      title: "Reflexion is reflection plus memory ACROSS attempts",
      caption: "So the mechanism is the **Store** (9.6) rather than thread state (9.5) — because the memory has to outlive the conversation or there is nothing new here. That one choice is the whole difference between the two patterns.",
      cols: ["reflection (11.4)", "reflexion"],
      rows: ["the critique lives in", "survives the thread?", "helps the NEXT task?", "the extra cost"],
      cells: [
        [{ text: "the message history", tone: "warn" }, { text: "the Store (9.6)", tone: "good" }],
        [false, true],
        [{ text: "no", tone: "crit" }, { text: "yes — that is the point", tone: "good" }],
        [{ text: "2 calls per round", tone: "warn" }, { text: "+ a write and a read", tone: "warn" }]
      ],
      t: "diagram",
      id: "dg-11_5-01-0"
    },
    {
      t: "p",
      text: "11.4's reflection critiques within one attempt. Reflexion writes the lesson down and carries it into the **next** attempt at a similar task — which means 9.6's store, because 9.5 showed the whole graph state is scoped to one `thread_id`. If the lesson lives in thread state there is nothing new here."
    },
    { t: "h2", n: "02", id: "loop", text: "The attempt loop", sub: "Recall, solve, judge, reflect" },
    {
      kind: "trace",
      title: "Two attempts, and the second one had a sentence the first did not",
      caption: "The judge's complaint — *“did not say where the money goes”* — became a lesson in the store, and the retry solved with **1 lesson** in its prompt and passed. **Nothing in the loop changed except the number of lessons available to it**, which is what makes the pattern cheap to try: no fine-tuning, no gradient, no new node — one `store.put` on the failure path and one read before solving.",
      left: "attempt",
      codeW: 140,
      vars: ["lessons in prompt", "answer", "judge"],
      steps: [
        { code: "1", state: ["0", "'30 days'", "FAIL"], tone: "crit", note: "where the money goes?" },
        { code: "reflect", state: ["written to the store", "-", "-"], changed: [0], tone: "violet" },
        {
          code: "2",
          state: ["1", "'30 days, to the original payment method'", "PASS"],
          changed: [0, 1, 2],
          tone: "good"
        }
      ],
      t: "diagram",
      id: "dg-11_5-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "The first task (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph
from langgraph.store.memory import InMemoryStore
from fake import FakeChatModel

class S(TypedDict, total=False):
    task: str
    answer: str
    verdict: str
    attempt: Annotated[int, operator.add]
    log: Annotated[list[str], operator.add]

store = InMemoryStore()
TOPIC = ("lessons", "refunds")

def solver(messages):  # stands for a model that follows a lesson if it has one
    text = " ".join(str(m.content) for m in messages)
    return (
        "30 days, to the original payment method"
        if "state the destination" in text
        else "30 days"
    )

def build(solve_model, reflect_model, budget=3):
    def solve(s):
        lessons = [i.value["text"] for i in store.search(TOPIC, limit=3)]
        a = solve_model.invoke(
            [("system", f"Lessons: {lessons}"), ("human", s["task"])]
        ).content
        return {
            "answer": a,
            "attempt": 1,
            "log": [f"solve with {len(lessons)} lesson(s) -> {a!r}"],
        }

    def judge(s):  # external and cheap: code, not a model
        v = (
            "PASS"
            if "payment method" in s["answer"]
            else "FAIL: did not say where the money goes"
        )
        return {"verdict": v, "log": [f"judge: {v}"]}

    def reflect(s):
        text = reflect_model.invoke(f"Why did this fail? {s['verdict']}").content
        store.put(
            TOPIC,
            f"lesson-{s['attempt']}",
            {"text": text, "because": s["verdict"], "task": s["task"]},
        )
        return {"log": ["wrote a lesson"]}

    g = StateGraph(S)
    for n, f in (("solve", solve), ("judge", judge), ("reflect", reflect)):
        g.add_node(n, f)
    g.add_edge(START, "solve")
    g.add_edge("solve", "judge")
    g.add_edge("reflect", "solve")
    g.add_conditional_edges(
        "judge",
        lambda s: (
            END if s["verdict"] == "PASS" or s["attempt"] >= budget else "reflect"
        ),
        ["reflect", END],
    )
    return g.compile()

LESSON = "When asked about refunds, always state the destination of the money."
app = build(FakeChatModel([solver]), FakeChatModel([LESSON]))
print(*app.invoke({"task": "How do refunds work?"})["log"], sep="\\n")`,
      out: `solve with 0 lesson(s) -> '30 days'
judge: FAIL: did not say where the money goes
wrote a lesson
solve with 1 lesson(s) -> '30 days, to the original payment method'
judge: PASS`,
      caption: "The lesson was written to the store, then injected into the retry."
    },
    {
      t: "code",
      lang: "python",
      title: "The reflect node writes to the store",
      code: `def reflect(s):
    text = reflect_model.invoke(f"Why did this fail? {s['verdict']}").content
    store.put(
        TOPIC,
        f"lesson-{s['attempt']}",
        {"text": text, "because": s["verdict"], "task": s["task"]},
    )
    return {"log": ["wrote a lesson"]}`,
      caption: "A namespace tuple (9.6), and the reason next to the text. Without the reason nobody can review it later."
    },
    { t: "h2", n: "03", id: "store", text: "What is in the store afterwards", sub: "A sentence" },
    {
      kind: "flow",
      title: "No weights change; the improvement is a sentence in the context",
      caption: "That is the whole idea, and it is why the pattern is **cheap to try and hard to evaluate**. The lesson is text, written by the model, stored outside the run, prepended to the next attempt. **Nothing about the mechanism distinguishes a generalisable lesson from a wrong one, because both are sentences that get prepended** — and the store has no notion of which kind it is holding.",
      cols: 3,
      nodes: [
        { id: "t", label: "The lesson is text", sub: "written by the model", tone: "violet" },
        { id: "s", label: "Stored outside the run", sub: "a namespace tuple (9.6)", tone: "accent" },
        { id: "n", label: "No weights change", sub: "'verbal reinforcement'", tone: "good" },
        { id: "c", label: "So: cheap to try", sub: "one put, one read", tone: "good" },
        { id: "h", label: "And hard to evaluate", sub: "a wrong lesson is also a sentence", tone: "crit" }
      ],
      edges: [["t", "s"], ["s", "n"], ["n", "c"], ["n", "h"]],
      t: "diagram",
      id: "dg-11_5-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "The lesson (executed)",
      code: `for item in store.search(TOPIC):
    print(item.key, item.value)`,
      out: "lesson-1 {'text': 'When asked about refunds, always state the destination of the money.', 'because': 'FAIL: did not say where the money goes', 'task': 'How do refunds work?'}",
      caption: "Written by the model, stored outside the run."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Verbal reinforcement",
      body: [
        {
          t: "p",
          text: "That is the whole idea: the lesson is **text**, written by the model, stored outside the run, and injected into the next attempt's prompt. No weights change — the improvement is a sentence in the context."
        },
        {
          t: "p",
          text: "Which is why it is cheap to try and hard to evaluate. Nothing about the mechanism distinguishes a generalisable lesson from a wrong one, because both are sentences that get prepended."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "transfer",
      text: "The second task",
      sub: "A different question, first time"
    },
    {
      kind: "flow",
      title: "The payoff and the measurement problem are the same event",
      caption: "A **different** question passed on the first attempt with the lesson in its prompt — which is transfer, and it is the point of the pattern. It is also where the evaluation gap is: **the judge confirmed the answer, not the lesson. Nothing in the loop checks that the lesson generalises**, so a lesson that happens to help on question two and misleads on question seven produces one visible success and one invisible failure.",
      cols: 3,
      nodes: [
        { id: "q", label: "A different question", sub: "with 1 lesson in the prompt", tone: "accent" },
        { id: "p", label: "Passed first time", sub: "transfer - the payoff", tone: "good" },
        { id: "j", label: "The judge confirmed the answer", sub: "not the lesson", tone: "warn" },
        { id: "n", label: "Nothing checks generalisation", sub: "there is no such test", tone: "crit" },
        {
          id: "i",
          label: "So a misleading lesson is invisible",
          sub: "one success, one silent failure",
          tone: "crit"
        }
      ],
      edges: [["q", "p"], ["p", "j"], ["j", "n"], ["n", "i"]],
      t: "diagram",
      id: "dg-11_5-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Another task, with the lesson in the prompt (executed)",
      code: "print(*app.invoke({\"task\": \"Refund for a broken mug?\"})[\"log\"], sep=\"\\n\")",
      out: `solve with 1 lesson(s) -> '30 days, to the original payment method'
judge: PASS`,
      caption: "A **different** question, passed on the first attempt."
    },
    {
      t: "trace",
      kind: "state",
      title: "First attempt, lesson, second attempt",
      caption: "The store is emptied first, so the first task has to learn again. The second run finds the lesson.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "solve", x: 182, y: 55, label: "solve" },
          { id: "judge", x: 320, y: 55, label: "judge" },
          { id: "reflect", x: 458, y: 55, label: "reflect" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "solve", "", false],
          ["judge", "__end__", "", true],
          ["judge", "reflect", "", true],
          ["reflect", "solve", "", false],
          ["solve", "judge", "", false]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "first task",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [
                ["task", null, "How do refunds work?", true],
                ["attempt", null, "0", true],
                ["log", null, "[]", true]
              ],
              next: ["solve"],
              note: ""
            },
            {
              label: "solve",
              active: ["solve"],
              done: [],
              ups: [["solve", "{answer: 30 days, attempt: 1, log: [solve with 0 lesson(s) -> '30 days']}"]],
              rows: [
                ["task", "How do refunds work?", "How do refunds work?", false],
                ["attempt", "0", "1", true],
                ["log", "[]", "[solve with 0 lesson(s) -> '30 days']", true],
                ["answer", null, "30 days", true]
              ],
              next: ["judge"],
              note: ""
            },
            {
              label: "judge",
              active: ["judge"],
              done: ["solve"],
              ups: [
                [
                  "judge",
                  "{verdict: FAIL: did not say where the money goes, log: [judge: FAIL: did not say where the money goes]}"
                ]
              ],
              rows: [
                ["task", "How do refunds work?", "How do refunds work?", false],
                ["answer", "30 days", "30 days", false],
                ["attempt", "1", "1", false],
                [
                  "log",
                  "[solve with 0 lesson(s) -> '30 days']",
                  "[solve with 0 lesson(s) -> '30 days', judge: FAIL: did not say where the money goes]",
                  true
                ],
                ["verdict", null, "FAIL: did not say where the money goes", true]
              ],
              next: ["reflect"],
              note: "The judge is code: it looks for the payment method."
            },
            {
              label: "reflect",
              active: ["reflect"],
              done: ["solve", "judge"],
              ups: [["reflect", "{log: [wrote a lesson]}"]],
              rows: [
                ["task", "How do refunds work?", "How do refunds work?", false],
                ["answer", "30 days", "30 days", false],
                [
                  "verdict",
                  "FAIL: did not say where the money goes",
                  "FAIL: did not say where the money goes",
                  false
                ],
                ["attempt", "1", "1", false],
                [
                  "log",
                  "[solve with 0 lesson(s) -> '30 days', judge: FAIL: did not say where the money goes]",
                  "[solve with 0 lesson(s) -> '30 days', judge: FAIL: did not say where the money goes, wrote a lesson]",
                  true
                ]
              ],
              next: ["solve"],
              note: "The lesson goes to the **store**, not to the state."
            },
            {
              label: "solve",
              active: ["solve"],
              done: ["solve", "judge", "reflect"],
              ups: [
                [
                  "solve",
                  "{answer: 30 days, to the original payment method, attempt: 1, log: [solve with 1 lesson(s) -> '30 days, to the original payment method']}"
                ]
              ],
              rows: [
                ["task", "How do refunds work?", "How do refunds work?", false],
                ["answer", "30 days", "30 days, to the original payment method", true],
                [
                  "verdict",
                  "FAIL: did not say where the money goes",
                  "FAIL: did not say where the money goes",
                  false
                ],
                ["attempt", "1", "2", true],
                [
                  "log",
                  "[solve with 0 lesson(s) -> '30 days', judge: FAIL: did not say where the money goes, wrote a lesson]",
                  "[solve with 0 lesson(s) -> '30 days', judge: FAIL: did not say where the money goes, wrote a lesson, solve with 1 lesson(s) -> '30 days, to the origi…",
                  true
                ]
              ],
              next: ["judge"],
              note: "The same task again, now with one sentence more in the prompt."
            },
            {
              label: "judge",
              active: ["judge"],
              done: ["solve", "judge", "reflect"],
              ups: [["judge", "{verdict: PASS, log: [judge: PASS]}"]],
              rows: [
                ["task", "How do refunds work?", "How do refunds work?", false],
                [
                  "answer",
                  "30 days, to the original payment method",
                  "30 days, to the original payment method",
                  false
                ],
                ["verdict", "FAIL: did not say where the money goes", "PASS", true],
                ["attempt", "2", "2", false],
                [
                  "log",
                  "[solve with 0 lesson(s) -> '30 days', judge: FAIL: did not say where the money goes, wrote a lesson, solve with 1 lesson(s) -> '30 days, to the origi…",
                  "[solve with 0 lesson(s) -> '30 days', judge: FAIL: did not say where the money goes, wrote a lesson, solve with 1 lesson(s) -> '30 days, to the origi…",
                  true
                ]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "second task",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [
                ["task", null, "Refund for a broken mug?", true],
                ["attempt", null, "0", true],
                ["log", null, "[]", true]
              ],
              next: ["solve"],
              note: ""
            },
            {
              label: "solve",
              active: ["solve"],
              done: [],
              ups: [
                [
                  "solve",
                  "{answer: 30 days, to the original payment method, attempt: 1, log: [solve with 1 lesson(s) -> '30 days, to the original payment method']}"
                ]
              ],
              rows: [
                ["task", "Refund for a broken mug?", "Refund for a broken mug?", false],
                ["attempt", "0", "1", true],
                ["log", "[]", "[solve with 1 lesson(s) -> '30 days, to the original payment method']", true],
                ["answer", null, "30 days, to the original payment method", true]
              ],
              next: ["judge"],
              note: "A new run with an empty state. The lesson came from the store."
            },
            {
              label: "judge",
              active: ["judge"],
              done: ["solve"],
              ups: [["judge", "{verdict: PASS, log: [judge: PASS]}"]],
              rows: [
                ["task", "Refund for a broken mug?", "Refund for a broken mug?", false],
                [
                  "answer",
                  "30 days, to the original payment method",
                  "30 days, to the original payment method",
                  false
                ],
                ["attempt", "1", "1", false],
                [
                  "log",
                  "[solve with 1 lesson(s) -> '30 days, to the original payment method']",
                  "[solve with 1 lesson(s) -> '30 days, to the original payment method', judge: PASS]",
                  true
                ],
                ["verdict", null, "PASS", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    {
      t: "p",
      text: "That is the payoff, and it is also the measurement problem: this only works if the lesson **generalises**, and nothing checks that it does. The judge confirmed the answer, not the lesson."
    },
    {
      t: "h2",
      n: "05",
      id: "failures",
      text: "The failure modes",
      sub: "9.6's, and the worst one applies hardest"
    },
    {
      kind: "flow",
      title: "A conclusion from one example, phrased as a general rule",
      caption: "9.6 listed *remember wrong* as the worst memory failure — a mistaken fact persisting across every future conversation with nobody looking, because the system is doing exactly what it was told. **Reflexion hits it hardest, because the lesson was written by the model from a single failure: it is overfitted by construction**, and then applied to everything. Hence the three requirements — and **nothing else removes a bad lesson.**",
      cols: 3,
      nodes: [
        { id: "o", label: "One failure -> one general rule", sub: "a sample of size one", tone: "crit" },
        { id: "e", label: "Overfitted by construction", sub: "then applied to everything", tone: "crit" },
        { id: "n", label: "Scope the namespace narrowly", sub: "9.6", tone: "good" },
        { id: "c", label: "Cap how many are injected", sub: "or the prompt fills with them", tone: "good" },
        { id: "x", label: "An expiry or review path", sub: "nothing else removes a bad one", tone: "good" }
      ],
      edges: [["o", "e"], ["e", "n"], ["e", "c"], ["e", "x"]],
      t: "diagram",
      id: "dg-11_5-05-4"
    },
    {
      t: "callout",
      kind: "trap",
      title: "A lesson from one failure is a sample of size one",
      body: [
        {
          t: "p",
          text: "9.6 listed *remember wrong* as the worst memory failure: a mistaken fact persists across every future conversation and nobody is looking, because the system is doing exactly what it was told."
        },
        {
          t: "p",
          text: "Reflexion hits it hardest, because the lesson was written **by the model, from a single failure**. It is overfitted by construction — a conclusion drawn from one example, phrased as a general rule, and then applied to everything."
        }
      ]
    },
    {
      t: "p",
      text: "So reflexion wants lessons scoped narrowly in the namespace (9.6), a **cap** on how many are injected or the prompt fills with them, and an expiry or review path — because nothing else removes a bad lesson."
    },
    { t: "h2", n: "06", id: "honest", text: "The honest note", sub: "What it requires" },
    {
      kind: "flow",
      title: "The judge is the requirement, and self-judging is measurably unsafe here",
      caption: "Without a reliable pass/fail signal there is nothing to reflect on — and 7.4 measured exactly where self-judging breaks: **a model scored a claim its own document contradicted at +5.293, strongly positive.** So **a self-judged reflexion loop can write lessons from failures it misdiagnosed, which is worse than not reflecting at all**, because the bad lesson then persists. Where it works: tests, schemas, status codes.",
      cols: 3,
      nodes: [
        {
          id: "s",
          label: "The signal is the difficulty",
          sub: "no judge, nothing to reflect on",
          tone: "accent"
        },
        { id: "f", label: "7.4: a contradiction scored +5.293", sub: "strongly positive", tone: "crit" },
        {
          id: "w",
          label: "Lessons from misdiagnosed failures",
          sub: "worse than not reflecting",
          tone: "crit"
        },
        {
          id: "e",
          label: "So: an external, cheap judge",
          sub: "tests, a schema, 200 or 400",
          tone: "good"
        },
        {
          id: "b",
          label: "Which is where the benchmarks come from",
          sub: "not a fuzzy quality bar",
          tone: "violet"
        }
      ],
      edges: [["s", "f"], ["f", "w"], ["w", "e"], ["e", "b"]],
      t: "diagram",
      id: "dg-11_5-06-5"
    },
    {
      t: "callout",
      kind: "warn",
      title: "It needs a reliable judge, and that is the hard part",
      body: [
        {
          t: "p",
          text: "This is a research pattern. It works in benchmarks with a clear pass/fail signal, and the **signal** is the difficulty: without a reliable judge there is nothing to reflect on."
        },
        {
          t: "p",
          text: "And 7.4 measured exactly where self-judging fails — a model scoring a claim its own document contradicts gave it **+5.293**, strongly positive. So a self-judged reflexion loop can write lessons from failures it misdiagnosed, which is worse than not reflecting at all."
        }
      ]
    },
    {
      t: "p",
      text: "Where reflexion is genuinely applicable is where the judge is **external and cheap**: tests pass or fail, a schema validates or does not, an API returns 200 or 400. Those are the settings where the pattern's benchmark results come from, and the resemblance to a production task with a fuzzy quality bar is superficial."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build reflexion with a real store",
      difficulty: "advanced",
      minutes: 34,
      body: [
        {
          t: "p",
          text: "A lesson that the model writes after one failure can make other answers worse. Build a book of lessons that accepts a new one only if it **improves the score on a small set of old cases**, and that never holds more than a few."
        }
      ],
      requirements: [
        "A set of cases with a check that is code",
        "A lesson that helps is kept",
        "A lesson that breaks an old case is refused",
        "A lesson without an effect is refused",
        "A cap on the number of active lessons"
      ],
      hint: "Compute the score before and after. Keep the lesson only if the score went up.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# lessons on probation: a new lesson must help on old cases before it is used everywhere
CASES = {
    "How do refunds work?": "payment method",
    "Is shipping free?": "yes",
    "Refund for a mug?": "payment method",
}

def answer(task, lessons):  # the scripted solver again
    text = " ".join(lessons)
    if "refund" in task.lower():
        return "30 days" + (", to the payment method" if "destination" in text else "")
    return "It depends on many factors." if "comprehensive" in text else "yes"

def score(lessons):
    return sum(want in answer(task, lessons) for task, want in CASES.items())

class Lessons:
    def __init__(self, cap=3):
        self.cap, self.active = cap, []

    def propose(self, text):
        before, after = score(self.active), score([*self.active, text])
        keep = after > before
        if keep:
            self.active = [*self.active, text][-self.cap :]
        return f"{'kept   ' if keep else 'refused'} {before}/{len(CASES)} -> {after}/{len(CASES)}: {text}"

book = Lessons()
print(book.propose("State the destination of the money."))
print(book.propose("Always give detailed, comprehensive answers."))
print(book.propose("Be polite."))
print("active:", book.active)`,
        out: `kept    1/3 -> 3/3: State the destination of the money.
refused 3/3 -> 2/3: Always give detailed, comprehensive answers.
refused 3/3 -> 3/3: Be polite.
active: ['State the destination of the money.']`,
        notes: [
          {
            t: "p",
            text: "A lesson from one failure is a sample of one. Testing it on old cases costs little and catches the worst ones."
          },
          { t: "p", text: "The second lesson sounds sensible and breaks an answer that was right." },
          {
            t: "p",
            text: "The cap keeps the prompt small. The namespace keeps a lesson about refunds away from other topics."
          },
          { t: "p", text: "All of this needs a judge that you trust: a test, a schema, a status code." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the lesson that made everything worse",
      body: [
        {
          t: "p",
          text: "A support assistant uses reflexion. One failure was a user complaining that an answer was too short. The model wrote the lesson *“always give detailed, comprehensive answers”*. Over the following weeks every answer grows, users complain about verbosity, and nobody connects it to a memory written once."
        },
        {
          t: "p",
          text: "The lesson is a reasonable conclusion from a sample of size one, phrased as a universal rule, and then applied to every question including the ones a sentence would answer. It is doing exactly what it was asked to do, which is why nothing flags it — 9.6's *remember wrong*, with the model as the author."
        },
        {
          t: "p",
          text: "Three defences, and they are structural rather than clever. Scope lessons narrowly in the namespace so a lesson about answer length for one topic does not reach all of them. Cap how many are injected, since an unbounded set of behavioural rules is a prompt nobody wrote. And keep provenance — when it was written and what failure produced it — because a bad lesson is otherwise unfindable, and the only thing that removes it is someone noticing."
        }
      ]
    }
  ],
  takeaways: [
    "**Reflexion is reflection plus memory across attempts**, so it needs the store, not thread state.",
    "**The lesson is text, written by the model, stored outside the run, injected into the next prompt.**",
    "**That is ‘verbal reinforcement’** — no weights change, the improvement is a sentence.",
    "**A measured lesson transferred**: a different task passed first time with it in the prompt.",
    "**And nothing checks that a lesson generalises** — the judge confirmed the answer, not the lesson.",
    "**A lesson is overfitted by construction**: written from a single failure, phrased as a general rule.",
    "**And injected into every future attempt**, which is 9.6's ‘remember wrong’ at its worst.",
    "**So scope lessons narrowly in the namespace** (9.6).",
    "**Cap how many are injected**, or the prompt fills with rules nobody wrote.",
    "**Keep provenance and an expiry**, because nothing else removes a bad lesson.",
    "**It needs a reliable judge, and the signal is the hard part.**",
    "**7.4 measured self-judging scoring a contradiction at +5.293**, so a self-judged loop misdiagnoses failures.",
    "**It is genuinely applicable where the judge is external and cheap** — tests, schemas, status codes.",
    "**Which is where its benchmark results come from**, and production quality bars rarely look like that."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What makes reflexion different from reflection?",
        options: [
          "It uses a separate critic model",
          "Lessons persist in a store across attempts",
          "It runs more rounds before giving up",
          "It writes critiques into message history"
        ],
        answer: 1,
        why: "Reflection critiques within a single attempt and the critique dies with it. Reflexion writes a lesson to a store so it can be injected into a later attempt at a similar task. That requires the store rather than graph state, since graph state is scoped to one thread — and if the lesson lives in thread state the pattern reduces to reflection."
      },
      {
        stem: "Why is a reflexion lesson overfitted by construction?",
        options: [
          "Models generalise poorly from text",
          "One failure becomes a rule for everything",
          "The store cannot weight lessons",
          "Lessons are injected before the question"
        ],
        answer: 1,
        why: "The sample size is one. A conclusion drawn from a single failed answer, expressed as a universal instruction, then prepended to every future prompt — as with 'always give detailed, comprehensive answers' written after one complaint about brevity. Nothing in the mechanism distinguishes a generalisable lesson from an overfitted one, since both are sentences."
      },
      {
        stem: "What does reflexion fundamentally require?",
        options: [
          "A large store and fast retrieval",
          "A reliable pass/fail judge",
          "A different model for reflecting",
          "Persistent threads across sessions"
        ],
        answer: 1,
        why: "The loop reflects on failures, so a misdiagnosed failure produces a lesson that encodes the misdiagnosis. Self-judging is measurably weak here — a model scoring a claim its own source contradicts rated it strongly positive — so a self-judged reflexion loop can be worse than not reflecting. The pattern's benchmark results come from settings with external, cheap judges."
      },
      {
        stem: "Which defence against a bad lesson is structural rather than hopeful?",
        options: [
          "Ask the model to write only general lessons",
          "Narrow scope, an injection cap and provenance",
          "Run more attempts before writing a lesson",
          "Have the same model review its own lessons"
        ],
        answer: 1,
        why: "A narrow namespace limits a lesson's reach to the topic it came from; a cap bounds how much of the prompt is model-authored behavioural rules; and provenance is what makes a bad lesson findable when someone eventually notices the symptom. Asking the model to self-restrict is a request, and reviewing with the same model shares the judgement that produced the lesson."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Reflexion",
    questions: [
      {
        level: "core",
        q: "What is reflexion and how does it work mechanically?",
        strong: "A strong answer says it is text in a store, not learning.",
        answer: [
          {
            t: "p",
            text: "Reflection with memory across attempts. On a failure, the model is asked why it failed, and that answer is stored as a lesson. The next attempt at a similar task gets the lesson injected into its prompt."
          },
          {
            t: "p",
            text: "Mechanically it is nothing more than that — the lesson is text, written by the model, kept in a store outside the run. No weights change, which is why it is sometimes called verbal reinforcement. The improvement is a sentence in the context."
          },
          {
            t: "p",
            text: "It needs the store rather than graph state, because graph state is scoped to one thread. If the lesson lives in the conversation it dies with it, and the pattern reduces to plain reflection."
          },
          {
            t: "p",
            text: "I built it and it worked: a task failed, the model wrote 'always state the destination of the money' as a lesson, the retry passed, and then a different refund question passed on its first attempt with that lesson present. So the transfer is real — and nothing in the mechanism checked that the lesson generalises. The judge confirmed the answer, not the lesson."
          }
        ]
      },
      {
        level: "advanced",
        q: "Would you put reflexion in production?",
        strong: "A strong answer is cautious and says why, specifically.",
        answer: [
          {
            t: "p",
            text: "Rarely, and only where the judge is external and cheap — tests passing, a schema validating, an API returning 200. That is where its benchmark results come from, and the resemblance to a production task with a fuzzy quality bar is superficial."
          },
          {
            t: "p",
            text: "The reason for caution is the asymmetry of the failure. A lesson is written by the model from a single failure, phrased as a general rule, and then applied to every future attempt. It is overfitted by construction."
          },
          {
            t: "p",
            text: "And it is unfindable, because the system is doing exactly what it was told. I have seen a lesson like 'always give detailed, comprehensive answers' written after one complaint about brevity, and every answer growing for weeks with nobody connecting it to a memory written once."
          },
          {
            t: "p",
            text: "The judge is the deeper problem. The loop reflects on failures, so a misdiagnosed failure encodes the misdiagnosis as a rule. Self-judging is measurably weak — a model scoring a claim its own source contradicted rated it strongly positive — so a self-judged reflexion loop can be worse than not reflecting at all."
          },
          {
            t: "p",
            text: "If I did deploy it, I would scope lessons narrowly in the namespace, cap how many are injected, keep provenance on each, and have an expiry — because nothing else removes a bad lesson, and the prompt is otherwise filling with behavioural rules nobody wrote."
          }
        ]
      },
      {
        level: "core",
        q: "What is the lightest version of reflexion you would actually ship?",
        strong: "A strong answer ships a human-curated version of it.",
        answer: [
          {
            t: "p",
            text: "Human-curated lessons rather than model-written ones — which keeps the mechanism and removes the failure mode."
          },
          {
            t: "p",
            text: "The valuable part of reflexion is the mechanism: a short, retrievable instruction injected into the prompt for a class of task, improving behaviour with no retraining. That part works and is cheap."
          },
          {
            t: "p",
            text: "The dangerous part is the authorship. A lesson written by the model from a single failure is overfitted by construction and injected into every future attempt, and nothing removes it because the system is doing exactly what it was told."
          },
          {
            t: "p",
            text: "So I would have the loop SURFACE candidate lessons rather than store them. On a failure, write the model's diagnosis to a review queue with the failing input and the verdict attached. A person promotes the ones that generalise."
          },
          {
            t: "p",
            text: "That keeps the benefit, bounds the set of injected rules to things someone chose, and gives every lesson provenance — which is what makes a bad one findable later."
          },
          {
            t: "p",
            text: "Fully automatic reflexion I would only run where the judge is external and cheap: tests passing, a schema validating, a status code. Those are the settings its benchmark results come from, and a production quality bar rarely looks like that."
          }
        ]
      }
    ]
  }
});
