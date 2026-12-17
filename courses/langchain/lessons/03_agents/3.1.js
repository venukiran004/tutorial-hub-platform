EC.receiveLesson({
  id: "3.1",
  lede: "A tool is a function the model is allowed to call, and the `@tool` decorator turns one into a name, a description and an argument schema — all three of which are sent to the model. The description is the field that decides whether the tool gets called at all, which makes it **prompt rather than documentation**, and the difference is concrete: “Looks up an order” says what the function does and nothing about when to use it, which is accurate and useless. Argument constraints work the same way as 1.5's schemas: `Field(ge=1, le=20)` is both communicated and enforced. And a `ToolException` is the **right** way to fail, because an agent catches it and hands it back to the model to fix.",
  objectives: [
    "Describe what @tool builds and which parts the model receives",
    "Write a description that says when to use a tool rather than what it does",
    "Use args_schema to constrain and document arguments",
    "Raise ToolException so a model can recover from a bad argument",
    "Explain why an unhandled exception in a tool is worse than a ToolException"
  ],
  prerequisites: ["1.6", "2.9"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "builds",
      text: "What @tool builds",
      sub: "Three things, all sent to the model"
    },
    {
      kind: "tree",
      title: "What the decorator sends to the model",
      caption: "All three parts are sent. The **description** is the field that decides whether the tool gets called at all — which makes it prompt, written in a docstring, and the only part of a tool that is tuned rather than implemented.",
      root: {
        label: "@tool",
        sub: "def lookup_order(order_id: str) -> str",
        tone: "accent",
        children: [
          { label: "name", sub: "the function name", tone: "good", edge: "sent" },
          {
            label: "description",
            sub: "the docstring — decides IF it is called",
            tone: "crit",
            edge: "sent"
          },
          { label: "argument schema", sub: "from the type hints", tone: "good", edge: "sent" }
        ]
      },
      t: "diagram",
      id: "dg-3_1-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "A function becomes a tool (executed)",
      code: `import ast, operator
from langchain_core.tools import InjectedToolArg, StructuredTool, ToolException, tool
from pydantic import BaseModel, Field, ValidationError

OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
}

def evaluate(node):  # only numbers and + - * /, never eval() on a text from a model
    if isinstance(node, ast.Expression):
        return evaluate(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.BinOp) and type(node.op) in OPS:
        return OPS[type(node.op)](evaluate(node.left), evaluate(node.right))
    raise ValueError("only numbers and + - * / are allowed")

@tool
def calculate(expression: str) -> str:
    """Evaluate a mathematical expression. Use for any arithmetic."""
    return str(evaluate(ast.parse(expression, mode="eval")))

print(calculate.name, "|", calculate.description, "|", calculate.args)
print(calculate.invoke({"expression": "42*17"}))
try:
    calculate.invoke({"expression": "__import__('os').getcwd()"})
except ValueError as e:
    print("refused:", e)`,
      out: `calculate | Evaluate a mathematical expression. Use for any arithmetic. | {'expression': {'title': 'Expression', 'type': 'string'}}
714
refused: only numbers and + - * / are allowed`,
      caption: "The docstring became the description. The type hints became the schema. Many tutorials use `eval` here. With an empty `__builtins__` it is still not safe, because the text comes from a model that reads foreign documents."
    },
    {
      t: "p",
      text: "All three travel to the model as part of the tool definition. The name and the schema are mechanical; the description is the part you write, and it is the part that does the work."
    },
    {
      t: "h2",
      n: "02",
      id: "description",
      text: "The description is prompt",
      sub: "Not documentation, and the difference is measurable in behaviour"
    },
    {
      kind: "trace",
      title: "Three descriptions of the same tool, and what the model can tell from each",
      caption: "The description is the only part of a tool definition that answers **when to use this**, and the third row is the only one that does. An empty description leaves the model guessing from the function name; an accurate one-liner says what the tool *is* and nothing about *when*. The other half of the same problem is overlap: **if `search_docs` and `search_tickets` both say \"search for information\", the model is choosing at random**, and no amount of instruction in the system prompt fixes a specification problem.",
      left: "description",
      codeW: 230,
      vars: ["what the model can tell"],
      steps: [
        { code: "(empty)", state: ["only the name - it is guessing"], tone: "crit" },
        { code: "'Looks up an order.'", state: ["accurate, and silent on WHEN"], tone: "warn" },
        {
          code: "'...by its id. Use for any question about a specific order...'",
          state: ["which questions this answers"],
          changed: [0],
          tone: "good"
        },
        {
          code: "two tools, overlapping",
          state: ["it chooses at random"],
          tone: "crit",
          note: "a specification problem"
        }
      ],
      t: "diagram",
      id: "dg-3_1-02-1"
    },
    {
      t: "table",
      head: ["Description", "What the model can tell"],
      rows: [
        ["*(empty)*", "only the name — it is guessing from `lookup_order`"],
        ["“Looks up an order.”", "accurate, and says nothing about **when**"],
        [
          "“Look up an order by its id. Use for any question about a specific order, including status, delivery date or contents.”",
          "which questions this tool answers"
        ]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Write the trigger, not the behaviour",
      body: [
        {
          t: "p",
          text: "A docstring written for a colleague says what the function does, because the reader already knows why they are looking at it. A tool description is read by something that is **choosing**, so it has to say what kind of question this answers — and ideally what it does not."
        },
        {
          t: "p",
          text: "This is the single most common reason an agent ignores a tool that would have answered the question perfectly. Before suspecting the model, read the description and ask whether it tells you when to reach for this rather than something else."
        }
      ]
    },
    {
      t: "p",
      text: "Two tools with overlapping descriptions is the other half of the same problem. If `search_docs` and `search_tickets` both say “search for information”, the model is choosing at random, and no amount of instruction in the system prompt fixes a specification problem."
    },
    {
      t: "h2",
      n: "03",
      id: "schema",
      text: "Rich signatures",
      sub: "Constraints that are communicated and enforced"
    },
    {
      kind: "flow",
      title: "A constraint in the schema is a request and a guarantee",
      caption: "Exactly 1.5's argument in a different place. `top_k` declared with `ge=1, le=20` appears **in the schema the model sees**, so it is told the range — and is **validated on the way back**, so a model asking for 500 results gets a `ValidationError` rather than an expensive query. The prompt-text version of the same constraint does only the first half and gives you no signal when it was ignored.",
      cols: 3,
      nodes: [
        { id: "s", label: "top_k: ge=1, le=20", sub: "one declaration", tone: "violet" },
        { id: "m", label: "In the schema the model reads", sub: "so it is told the range", tone: "good" },
        { id: "v", label: "Validated on the way back", sub: "so it cannot exceed it", tone: "good" },
        { id: "e", label: "top_k=99 -> ValidationError", sub: "not an expensive query", tone: "good" },
        {
          id: "p",
          label: "The prompt version does only the first",
          sub: "and never tells you it failed",
          tone: "crit"
        }
      ],
      edges: [["s", "m"], ["s", "v"], ["v", "e"], ["m", "p"]],
      t: "diagram",
      id: "dg-3_1-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "args_schema with Pydantic (executed)",
      code: `class SearchArgs(BaseModel):
    query: str = Field(description="search terms")
    top_k: int = Field(default=5, ge=1, le=20, description="how many hits")

def _search(query, top_k=5):
    return [f"hit {i} for {query!r}" for i in range(top_k)]

search_tool = StructuredTool.from_function(
    _search,
    name="search",
    args_schema=SearchArgs,
    description="Search the docs. Use when the answer is likely to be in documentation rather than in an order record.",
)
print({k: v for k, v in search_tool.args["top_k"].items() if k != "title"})
print(search_tool.invoke({"query": "retry", "top_k": 2}))
try:
    search_tool.invoke({"query": "retry", "top_k": 99})
except ValidationError as e:
    print("ValidationError:", e.errors()[0]["msg"])`,
      out: `{'default': 5, 'description': 'how many hits', 'maximum': 20, 'minimum': 1, 'type': 'integer'}
["hit 0 for 'retry'", "hit 1 for 'retry'"]
ValidationError: Input should be less than or equal to 20`,
      caption: "The bounds appear in the schema the model sees and are checked on the way in."
    },
    {
      t: "p",
      text: "Exactly 1.5's argument in a different place: a constraint in the prompt is a request, a constraint in the schema is a request **and** a guarantee. A model asking for 500 results gets a validation error rather than an expensive query."
    },
    {
      t: "h2",
      n: "04",
      id: "errors",
      text: "Failing usefully",
      sub: "ToolException is a message, not a crash"
    },
    {
      kind: "flow",
      title: "A tool's error message is prompt, because the model reads it",
      caption: "`ToolException: user_id must be numeric, got 'alice'` goes back into the transcript, **so the model reads it** — and either fixes its argument or explains the problem to the user. Which makes the wording of a tool's failure a prompt-engineering decision rather than a logging one: **\"invalid input\" tells the model nothing it can act on, and naming the constraint and the offending value tells it exactly what to change.**",
      cols: 3,
      nodes: [
        { id: "r", label: "The tool raises", sub: "ToolException with a message", tone: "accent" },
        { id: "t", label: "The message enters the transcript", sub: "as a ToolMessage", tone: "violet" },
        { id: "m", label: "So the model reads it", sub: "and can act on it", tone: "good" },
        { id: "g", label: "'must be numeric, got alice'", sub: "it fixes the argument", tone: "good" },
        { id: "b", label: "'invalid input'", sub: "it has nothing to change", tone: "crit" }
      ],
      edges: [["r", "t"], ["t", "m"], ["m", "g"], ["m", "b"]],
      t: "diagram",
      id: "dg-3_1-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "A recoverable failure (executed)",
      code: `@tool
def get_user(user_id: str) -> str:
    """Look up a user by NUMERIC id."""
    if not user_id.isdigit():
        raise ToolException(
            f"user_id must be numeric, got {user_id!r}. Call search_user to find the id."
        )
    return f"user {user_id}"

get_user.handle_tool_error = True  # the text of a ToolException becomes the result
for x in ("42", "alice"):
    print(
        get_user.invoke(
            {"name": "get_user", "args": {"user_id": x}, "id": "1", "type": "tool_call"}
        ).content
    )`,
      out: `user 42
user_id must be numeric, got 'alice'. Call search_user to find the id.`,
      caption: "The message is written for the model, because the model is what reads it. `handle_tool_error` is off by default, and it works for `ToolException` only."
    },
    {
      t: "callout",
      kind: "good",
      title: "Error messages are prompt too",
      body: [
        {
          t: "p",
          text: "Inside an agent, and with `handle_tool_error = True`, a `ToolException` is caught and returned to the model as a `ToolMessage`, so the model sees the text and can correct its own argument and try again. That makes the message a prompt: “user_id must be numeric, got 'alice'” tells it what to fix; “invalid input” does not."
        },
        {
          t: "p",
          text: "An unhandled exception does the opposite — it propagates out of the loop and kills the run. 3.7 shows both, and the difference between a self-correcting agent and a 500 is which kind of exception a tool raises."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The prebuilt tools, and why the search one is the usual first demo",
      code: `# pip install langchain-community ddgs
from langchain_community.tools import DuckDuckGoSearchResults, DuckDuckGoSearchRun

DuckDuckGoSearchRun().invoke("langgraph checkpointer")  # one text, without links
DuckDuckGoSearchResults(output_format="list", max_results=4).invoke(
    "langgraph checkpointer"
)
# [{'snippet': ..., 'title': ..., 'link': ...}, ...]          # with links, so an
# answer can name its source`,
      caption: "**The `Run` variant returns prose with no links and the `Results` variant returns structured items with URLs.** Not executed here, because it needs the network. The free endpoint limits requests; a paid search API has the same shape of tool."
    },
    {
      t: "p",
      text: "**The failure mode in production is the one to know before it happens: the free endpoint rate-limits by returning nothing rather than an error**, which is indistinguishable from a search that found no results — so an agent reports “I could not find anything” and the logs show a successful tool call. A paid search API is the fix, and the tool interface is identical, so it is a one-line swap."
    },
    {
      t: "code",
      lang: "python",
      title: "Two results from one tool, and arguments the model cannot see (executed)",
      code: `from typing import Annotated

ROWS = {"EU": [{"order": i, "amount": 2923} for i in range(412)]}

@tool(response_format="content_and_artifact")
def run_report(region: str):
    """Run the sales report for a region."""
    rows = ROWS[region]
    return (
        f"{len(rows)} rows, total {sum(r['amount'] for r in rows):,}",
        rows,
    )  # for the model, for your code

m = run_report.invoke(
    {"name": "run_report", "args": {"region": "EU"}, "id": "1", "type": "tool_call"}
)
print("the model reads:", m.content, "| your code gets:", len(m.artifact), "rows")

@tool
def refund(order_id: str, user_id: Annotated[str, InjectedToolArg]) -> str:
    """Refund an order."""
    return f"refunded {order_id} for {user_id}"

print(
    "the model is shown:",
    list(refund.tool_call_schema.model_json_schema()["properties"]),
)
print(
    refund.invoke({"order_id": "A-1", "user_id": "u-17"})
)  # your code adds the user from the session`,
      out: `the model reads: 412 rows, total 1,204,276 | your code gets: 412 rows
the model is shown: ['order_id']
refunded A-1 for u-17`,
      caption: "**`content_and_artifact` solves the conflict between what the model needs and what your code needs.** In an agent use `runtime: ToolRuntime` instead of `InjectedToolArg`; it gives access to state, context and store (9.2)."
    },
    {
      t: "p",
      text: "**`InjectedToolArg` is an authorisation control, not a convenience.** A tool whose `user_id` is an ordinary parameter is a tool that asks the model who it is acting as, and a prompt-injected document can answer. Injected arguments are stripped from the schema the model sees and filled in by your code, which is the only way a refund tool can be safe to expose at all. `InjectedState` does the same for graph state."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A description that says what the tool does and not when to use it",
      body: [
        {
          t: "p",
          text: "'Looks up an order' tells the model what happens inside the function. It does not say that the tool is the way to answer questions about delivery dates, refunds or order status, so the model answers those from its own knowledge and never calls it."
        },
        {
          t: "p",
          text: "Write each description as a trigger: the questions it answers, what it needs, and what to use instead for nearby questions. Then test tool selection with a handful of real phrasings."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Write a tool the model will actually call",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Write `find_orders` for an agent: arguments with limits, a description that separates it from `get_order`, errors that lead to a better second call, and a result that stays short for a customer with many orders."
        }
      ],
      requirements: [
        "*When* to use it is in the description",
        "Invalid arguments give a message and no crash",
        "A long result is cut and says so",
        "The full data is available to your code"
      ],
      hint: "`handle_tool_error` and `handle_validation_error` turn exceptions into text for the model.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a tool that a model can call correctly: when to use it, safe arguments, useful
# errors, short results
class Orders(BaseModel):
    """Arguments of find_orders."""

    customer: str = Field(
        pattern=r"^C-\\d+$", description="customer id such as C-17, not a name"
    )
    status: str = Field(default="any", pattern="^(any|open|shipped)$")
    limit: int = Field(default=5, ge=1, le=10)

DB = [
    {"id": f"A-{i}", "customer": "C-17", "status": "open" if i % 3 else "shipped"}
    for i in range(1, 9)
]

@tool(args_schema=Orders, response_format="content_and_artifact")
def find_orders(customer, status="any", limit=5):
    """List the orders of one customer. Use it for questions about several orders or if the order id is unknown. If you know the order id, use get_order."""
    hits = [
        o for o in DB if o["customer"] == customer and status in ("any", o["status"])
    ]
    if not hits:
        raise ToolException(f"no {status} orders for {customer}. Try status='any'.")
    more = f" ({len(hits) - limit} more, raise limit)" if len(hits) > limit else ""
    return ", ".join(f"{o['id']} {o['status']}" for o in hits[:limit]) + more, hits

find_orders.handle_tool_error = True
find_orders.handle_validation_error = (
    lambda e: f"invalid {e.errors()[0]['loc'][0]}: {e.errors()[0]['msg']}"
)

for args in (
    {"customer": "C-17", "limit": 3},
    {"customer": "Ann"},
    {"customer": "C-99", "status": "open"},
):
    print(
        find_orders.invoke(
            {"name": "find_orders", "args": args, "id": "1", "type": "tool_call"}
        ).content
    )`,
        out: `A-1 open, A-2 open, A-3 shipped (5 more, raise limit)
invalid customer: String should match pattern '^C-\\d+$'
no open orders for C-99. Try status='any'.`,
        notes: [
          { t: "p", text: "The description says when to use the tool and when to use another one." },
          { t: "p", text: "Every error tells the model what to do next." },
          {
            t: "p",
            text: "The result is short, and it says that there is more. The complete rows are in the artifact."
          },
          {
            t: "p",
            text: "Patterns and limits are part of the schema, so the model sees them before it calls."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the tool nobody calls",
      body: [
        {
          t: "p",
          text: "An agent has a `search_knowledge_base` tool and keeps answering policy questions from its own knowledge, confidently and sometimes wrongly. The tool works when called directly. The team adds “always use your tools when possible” to the system prompt and the rate barely moves."
        },
        {
          t: "p",
          text: "The description is `\"Searches the knowledge base.\"` The model has no way to know that a question about refund policy is a knowledge-base question rather than something it already knows. The instruction treats a specification problem as a motivation problem, which is why it did not help."
        },
        {
          t: "p",
          text: "Rewriting it to name the triggers — “use for any question about company policy, including refunds, returns, warranties and escalation; prefer this over answering from memory” — is usually the entire fix. The general habit: when an agent misbehaves around tools, read what the model was told about them before touching the system prompt."
        }
      ]
    }
  ],
  takeaways: [
    "**`@tool` builds a name, a description and an argument schema**, and all three are sent to the model.",
    "**The description is the only part you write**, and it is what decides whether the tool is called.",
    "**Write the trigger, not the behaviour** — what kind of question this answers, and ideally what it does not.",
    "**“Looks up an order” is accurate and useless to a chooser.**",
    "**Overlapping descriptions make the model choose at random**, and a system-prompt instruction cannot fix a specification problem.",
    "**`args_schema` constraints are communicated and enforced** — the same guarantee as 1.5's structured output.",
    "**A `ToolException` is caught by an agent and returned as a ToolMessage**, so the model can correct its own argument.",
    "**Which makes the error message prompt**: say what to fix, not that something was invalid.",
    "**An unhandled exception propagates out of the loop and kills the run.**",
    "**When an agent misbehaves around tools, read the descriptions before touching the system prompt.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "An agent never calls a tool that would answer the question. Where do you look first?",
        options: [
          "The system prompt, to push it towards tools",
          "The tool's description, which the model reads",
          "The temperature, which affects decisiveness",
          "The argument schema, which may reject the call"
        ],
        answer: 1,
        why: "The description is sent to the model and is what it weighs when choosing between tools or answering directly. The usual defects are a description that says what the function does rather than when to use it, or two tools whose descriptions overlap. Adding “always use your tools” to the system prompt treats a specification problem as a motivation problem — if the model cannot tell the tool is relevant, urging it to try harder supplies no missing information."
      },
      {
        stem: "Why is `Field(ge=1, le=20)` better than writing “keep top_k under 20” in the description?",
        options: [
          "It is shorter and keeps the description focused",
          "It is both shown in the schema and enforced",
          "Most providers truncate long descriptions",
          "Pydantic clamps values into the valid range"
        ],
        answer: 1,
        why: "The constraint is in the JSON schema the model receives, so it does everything the sentence would, and it is validated when the arguments arrive, so a model asking for 500 results gets a validation error rather than an expensive query. Nothing is clamped — out of range raises, which is the behaviour you want. This is 1.5's point about schema constraints, in a different place."
      },
      {
        stem: "A tool raises ToolException instead of a plain exception. What changes inside an agent?",
        options: [
          "Nothing; both propagate and end the run",
          "It returns to the model as a ToolMessage to retry",
          "The agent retries with the same arguments",
          "The run is logged as a warning, not an error"
        ],
        answer: 1,
        why: "A ToolException becomes a ToolMessage the model reads, which turns the error text into prompt — “user_id must be numeric, got 'alice'” tells it exactly what to fix, while “invalid input” does not. An unhandled exception propagates out of the loop and kills the run. The difference between a self-correcting agent and a 500 is often which kind of exception a tool raises."
      },
      {
        stem: "Two tools are described as “search for information” and “find relevant content”. What is the consequence?",
        options: [
          "The model will call both and merge results",
          "It picks at random; no prompt wording fixes it",
          "LangChain raises at bind time on ambiguity",
          "The first registered tool always wins"
        ],
        answer: 1,
        why: "The descriptions are the only basis for choosing, so interchangeable descriptions mean an arbitrary choice. Nothing validates this at bind time and there is no deterministic tie-break. It is a specification problem, so the fix is to make the descriptions distinguish the cases — which sources each covers, which question types belong to each — rather than to add instructions about being careful."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Defining tools",
    questions: [
      {
        level: "core",
        q: "What makes a good tool definition?",
        strong: "A strong answer treats the description as prompt.",
        answer: [
          {
            t: "p",
            text: "The decorator gives you three things — a name, a description and an argument schema — and all three go to the model. Only the description is something you write rather than derive, and it is the one that decides whether the tool gets called."
          },
          {
            t: "p",
            text: "So I write it as prompt, not documentation. A docstring for a colleague says what the function does, because they already know why they are reading it. A tool description is read by something that is choosing, so it has to say what kind of question this answers and ideally what it does not. 'Looks up an order' is accurate and tells a chooser nothing."
          },
          {
            t: "p",
            text: "On the arguments, I put constraints in Field rather than in the description text. Field with ge and le appears in the schema the model sees and is enforced when the arguments arrive, so it is a request and a guarantee. A model asking for five hundred results gets a validation error rather than an expensive query."
          },
          {
            t: "p",
            text: "And I raise ToolException rather than letting exceptions escape, with a message written for the model. Inside an agent that comes back as a ToolMessage, so the model can fix its own argument — 'user_id must be numeric, got alice' is recoverable and 'invalid input' is not."
          }
        ]
      },
      {
        level: "core",
        q: "Your agent ignores a tool that would answer the question. Diagnose it.",
        strong: "A strong answer reads the description before touching the prompt.",
        answer: [
          {
            t: "p",
            text: "I would read the tool's description before anything else, because that is what the model actually sees when deciding. The usual finding is a description that says what the function does rather than when to use it."
          },
          {
            t: "p",
            text: "The second thing I would check is whether two tools overlap. If search-docs and search-tickets both say something like 'search for information', the model is choosing at random and there is no tie-break anywhere — nothing validates that at bind time."
          },
          {
            t: "p",
            text: "The third is what was actually bound, because that is easy to get wrong silently: a tool list built conditionally, or a bound model that got rebuilt somewhere and lost its tools."
          },
          {
            t: "p",
            text: "What I would push back on is the instinctive fix, which is adding 'always use your tools when possible' to the system prompt. That treats a specification problem as a motivation problem. If the model cannot tell from the description that this tool answers this question, telling it to try harder does not supply the missing information — and in my experience the rate barely moves."
          }
        ]
      },
      {
        level: "advanced",
        q: "How should a tool fail?",
        strong: "A strong answer makes the error message part of the prompt.",
        answer: [
          {
            t: "p",
            text: "With a ToolException whose message is written for the model, because inside an agent that is exactly who reads it — it comes back as a ToolMessage and the model gets another turn."
          },
          {
            t: "p",
            text: "That makes the error text prompt. 'user_id must be numeric, got alice' tells the model what to change, and it will usually retry correctly on the next step. 'Invalid input' or a bare ValueError tells it nothing actionable, so it either gives up or guesses again the same way."
          },
          {
            t: "p",
            text: "An unhandled exception is the bad case: it propagates out of the loop and kills the run, so a recoverable argument mistake becomes a 500. That is the difference between a self-correcting agent and an incident, and it comes down to which exception type a tool raises."
          },
          {
            t: "p",
            text: "The caveat is that not everything should be recoverable. If a tool fails because a downstream service is down, handing that back to the model invites it to retry in a loop until the iteration cap. So I would use ToolException for things the model can fix — arguments, scope, permissions it could route around — and let infrastructure failures escape to the orchestrator, which is what module 14 is about."
          }
        ]
      }
    ]
  }
});
