from mk import *
p = Patch("3.1")
p.code("A function becomes a tool", "A function becomes a tool (executed)", '''
import ast, operator
from langchain_core.tools import InjectedToolArg, StructuredTool, ToolException, tool
from pydantic import BaseModel, Field, ValidationError

OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
def evaluate(node):                                           # only numbers and + - * /, never eval() on a text from a model
    if isinstance(node, ast.Expression): return evaluate(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)): return node.value
    if isinstance(node, ast.BinOp) and type(node.op) in OPS: return OPS[type(node.op)](evaluate(node.left), evaluate(node.right))
    raise ValueError("only numbers and + - * / are allowed")

@tool
def calculate(expression: str) -> str:
    """Evaluate a mathematical expression. Use for any arithmetic."""
    return str(evaluate(ast.parse(expression, mode="eval")))

print(calculate.name, "|", calculate.description, "|", calculate.args)
print(calculate.invoke({"expression": "42*17"}))
try: calculate.invoke({"expression": "__import__('os').getcwd()"})
except ValueError as e: print("refused:", e)
''', "The docstring became the description. The type hints became the schema. Many tutorials use `eval` here. With an empty `__builtins__` it is still not safe, because the text comes from a model that reads foreign documents.")
p.code("args_schema with Pydantic", "args_schema with Pydantic (executed)", '''
class SearchArgs(BaseModel):
    query: str = Field(description="search terms")
    top_k: int = Field(default=5, ge=1, le=20, description="how many hits")
def _search(query, top_k=5): return [f"hit {i} for {query!r}" for i in range(top_k)]
search_tool = StructuredTool.from_function(_search, name="search", args_schema=SearchArgs,
    description="Search the docs. Use when the answer is likely to be in documentation rather than in an order record.")
print({k: v for k, v in search_tool.args["top_k"].items() if k != "title"})
print(search_tool.invoke({"query": "retry", "top_k": 2}))
try: search_tool.invoke({"query": "retry", "top_k": 99})
except ValidationError as e: print("ValidationError:", e.errors()[0]["msg"])
''', "The bounds appear in the schema the model sees and are checked on the way in.")
p.code("A recoverable failure", "A recoverable failure (executed)", '''
@tool
def get_user(user_id: str) -> str:
    """Look up a user by NUMERIC id."""
    if not user_id.isdigit(): raise ToolException(f"user_id must be numeric, got {user_id!r}. Call search_user to find the id.")
    return f"user {user_id}"
get_user.handle_tool_error = True                             # the text of a ToolException becomes the result
for x in ("42", "alice"): print(get_user.invoke({"name": "get_user", "args": {"user_id": x}, "id": "1", "type": "tool_call"}).content)
''', "The message is written for the model, because the model is what reads it. `handle_tool_error` is off by default, and it works for `ToolException` only.")
p.sub("Inside an agent, a `ToolException` is caught and returned", "Inside an agent, and with `handle_tool_error = True`, a `ToolException` is caught and returned")
p.norun("The prebuilt tools, and why", "The prebuilt tools, and why the search one is the usual first demo", '''
# pip install langchain-community ddgs
from langchain_community.tools import DuckDuckGoSearchResults, DuckDuckGoSearchRun

DuckDuckGoSearchRun().invoke("langgraph checkpointer")        # one text, without links
DuckDuckGoSearchResults(output_format="list", max_results=4).invoke("langgraph checkpointer")
# [{'snippet': ..., 'title': ..., 'link': ...}, ...]          # with links, so an answer can name its source
''', "**The `Run` variant returns prose with no links and the `Results` variant returns structured items with URLs.** Not executed here, because it needs the network. The free endpoint limits requests; a paid search API has the same shape of tool.")
p.code("Returning two things from one", "Two results from one tool, and arguments the model cannot see (executed)", '''
from typing import Annotated
ROWS = {"EU": [{"order": i, "amount": 2923} for i in range(412)]}

@tool(response_format="content_and_artifact")
def run_report(region: str):
    """Run the sales report for a region."""
    rows = ROWS[region]
    return f"{len(rows)} rows, total {sum(r['amount'] for r in rows):,}", rows      # for the model, for your code
m = run_report.invoke({"name": "run_report", "args": {"region": "EU"}, "id": "1", "type": "tool_call"})
print("the model reads:", m.content, "| your code gets:", len(m.artifact), "rows")

@tool
def refund(order_id: str, user_id: Annotated[str, InjectedToolArg]) -> str:
    """Refund an order."""
    return f"refunded {order_id} for {user_id}"
print("the model is shown:", list(refund.tool_call_schema.model_json_schema()["properties"]))
print(refund.invoke({"order_id": "A-1", "user_id": "u-17"}))             # your code adds the user from the session
''', "**`content_and_artifact` solves the conflict between what the model needs and what your code needs.** In an agent use `runtime: ToolRuntime` instead of `InjectedToolArg`; it gives access to state, context and store (9.2).")
p.sol("solution.py", '''
# a tool that a model can call correctly: when to use it, safe arguments, useful errors, short results
class Orders(BaseModel):
    """Arguments of find_orders."""
    customer: str = Field(pattern=r"^C-\\d+$", description="customer id such as C-17, not a name")
    status: str = Field(default="any", pattern="^(any|open|shipped)$")
    limit: int = Field(default=5, ge=1, le=10)
DB = [{"id": f"A-{i}", "customer": "C-17", "status": "open" if i % 3 else "shipped"} for i in range(1, 9)]

@tool(args_schema=Orders, response_format="content_and_artifact")
def find_orders(customer, status="any", limit=5):
    """List the orders of one customer. Use it for questions about several orders or if the order id is unknown. If you know the order id, use get_order."""
    hits = [o for o in DB if o["customer"] == customer and status in ("any", o["status"])]
    if not hits: raise ToolException(f"no {status} orders for {customer}. Try status='any'.")
    more = f" ({len(hits) - limit} more, raise limit)" if len(hits) > limit else ""
    return ", ".join(f"{o['id']} {o['status']}" for o in hits[:limit]) + more, hits
find_orders.handle_tool_error = True
find_orders.handle_validation_error = lambda e: f"invalid {e.errors()[0]['loc'][0]}: {e.errors()[0]['msg']}"

for args in ({"customer": "C-17", "limit": 3}, {"customer": "Ann"}, {"customer": "C-99", "status": "open"}):
    print(find_orders.invoke({"name": "find_orders", "args": args, "id": "1", "type": "tool_call"}).content)
''', ["The description says when to use the tool and when to use another one.", "Every error tells the model what to do next.", "The result is short, and it says that there is more. The complete rows are in the artifact.", "Patterns and limits are part of the schema, so the model sees them before it calls."],
      body=["Write `find_orders` for an agent: arguments with limits, a description that separates it from `get_order`, errors that lead to a better second call, and a result that stays short for a customer with many orders."],
      requirements=["*When* to use it is in the description", "Invalid arguments give a message and no crash", "A long result is cut and says so", "The full data is available to your code"], hint="`handle_tool_error` and `handle_validation_error` turn exceptions into text for the model.")
p.save()
