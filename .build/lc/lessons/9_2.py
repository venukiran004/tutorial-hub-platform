from mk import *
p = Patch("9.2")
p.put("blocks/10/caption", "By default `ToolNode` turns only the **model's own mistakes** into a message: a tool name that does not exist, or arguments that do not match the schema. The model reads the message and can correct itself. An exception **inside** your tool is re-raised and stops the graph. With `handle_tool_errors=True` it becomes a message as well, and then a tool that always fails turns into a loop that only a step limit ends.")
p.put("blocks/10/nodes/0/label", "With handle_tool_errors=True, the tool raises")
p.put("blocks/12/title", "So you have to decide what a failing tool means")
p.put("blocks/12/body/0/text", "With `handle_tool_errors=True` the agent loop continues and the model gets to react: it can apologise, try a different tool, or ask the user. The `status: 'error'` field makes the failure readable for your code too. You can also pass a function or an exception type, to handle `TimeoutError` and let everything else through.")
p.put("blocks/12/body/1/text", "It is also a trap. A tool that fails every time produces a loop of model calls reading error messages, bounded only by the recursion limit (8.9), so a hard failure becomes an expensive soft one. Older versions did this by default. Since LangGraph 1.0 the default re-raises.")
p.put("blocks/14/nodes/4/label", "So pass a path map when the node has another name")
p.put("blocks/17/body/0/text", "Which means it assumes your tool node is **named** `tools`. Rename the node, and `compile()` refuses the graph, because the function has a `Literal` return type (8.7). In older versions the same mistake appeared only when the first tool was called.")
p.put("blocks/25/solution/notes/3/text", "**By default an exception in a tool is re-raised.** With `handle_tool_errors=True` it becomes a `ToolMessage` with `status: 'error'`, and the model reacts to the failure.")
p.put("blocks/25/solution/notes/4/text", "**Handling every error has a price**: a tool that always fails then produces a loop of model calls reading error messages, bounded only by the recursion limit.")
p.put("blocks/26/title", "Scenario: the error message that cost 400 model calls")
p.put("blocks/26/body/0/text", "A team sets `handle_tool_errors=True`, because an exception from a tool once showed the user an error page. Weeks later the order service is down for an hour. The bill for that hour is forty times the usual one, and no alert fired.")
p.put("blocks/26/body/1/text", "Each failure became a message, the model read it and tried again, and again. Every run went on until its recursion limit. Nothing was raised, so nothing was counted as an error.")
p.put("blocks/26/body/2/text", "The fix has two parts. Handle only the errors that the model can do something about (`handle_tool_errors=ValueError`), and let an outage stop the run or go to a fallback. And put a limit on the number of tool calls in the state or in a middleware, so the end of the loop does not depend on the model.")
p.put("takeaways/6", "**By default only the model's own mistakes become messages**: an unknown tool or wrong arguments. An exception inside a tool is re-raised.")
p.put("takeaways/7", "**With `handle_tool_errors=True`, a tool that always fails loops until the limit**, so combine it with a budget.")
p.put("takeaways/10", "**It returns the literal string `'tools'`**. If your node has another name, `compile()` refuses the graph until you pass a path map.")
p.put("quiz/questions/1/stem", "A tool raises an exception inside a ToolNode with default settings. What happens?")
p.put("quiz/questions/1/options", ["The model gets a ToolMessage with status 'error'", "The exception stops the run", "The call is repeated up to three times", "The node returns an empty message list"])
p.put("quiz/questions/1/answer", 1)
p.put("quiz/questions/1/why", "The default handles only what the model got wrong: an unknown tool name or arguments that do not fit the schema. An exception from your own code is re-raised. With `handle_tool_errors=True`, a type or a function you choose which errors the model may see.")
p.put("quiz/questions/2/stem", "A tool node is renamed from 'tools' to 'execute_tools', and the router is still `tools_condition` without a path map. What happens?")
p.put("quiz/questions/2/options", ["The graph compiles and the first tool call fails", "compile() raises a ValueError", "The run ends silently after the agent node", "The condition looks up the new name by itself"])
p.put("quiz/questions/2/answer", 1)
p.put("quiz/questions/2/why", "`tools_condition` returns the string 'tools' and its return type says so, as a `Literal`. The compiler reads the annotation, finds no node of that name and refuses. The path map {'tools': 'execute_tools', END: END} connects the two names.")
p.put("interview/questions/0/answer/2/text", "The first hidden thing is that tools_condition returns the literal string 'tools', so it assumes your node is named that. Rename the node and compile() refuses the graph, because the return type is a Literal. I pass the path map explicitly even when the names match, so the connection is visible in my code.")
p.put("interview/questions/1/answer/1/text", "A step budget goes in the router, because tools_condition has no notion of one and the recursion limit is the wrong backstop for a paid loop. Per-tool approval goes inside the tool node, because the interrupt has to happen per call rather than per step. An error policy per tool goes there too: handle_tool_errors is one rule for the whole node, and a lookup that timed out needs another rule than a payment that failed.")
p.put("interview/questions/2/answer/2/text", "The tool node is the awkward one. ToolNode raised on every direct invocation I tried — no config, empty configurable, a thread_id — so exercising it means a throwaway three-line graph. I would keep that as a fixture, because the behaviours worth pinning are real: several calls in one message producing one ToolMessage each with the right tool_call_id, and which failures become a message and which are raised.")
p.code("Three ways of invoking it directly", "Invoking it directly (executed)", '''
from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from fake import FakeChatModel, ask, call, show

@tool
def lookup_policy(topic: str) -> str:
    """Look up a company policy."""
    return "Refunds are available within 30 days."

@tool
def stock(item: str) -> str:
    """Read the stock of an item."""
    raise RuntimeError("upstream is down")

msg = ask(call("lookup_policy", topic="refunds"))
for config in (None, {"configurable": {}}, {"configurable": {"thread_id": "1"}}):
    try:
        ToolNode([lookup_policy]).invoke({"messages": [msg]}, config)
    except ValueError as e:
        print("ValueError:", e)
''', "No config you construct by hand satisfies it.")
p.code("The smallest graph that exercises it", "The smallest graph that exercises it (executed)", '''
def run_tools(message, **options):
    g = StateGraph(MessagesState)
    g.add_node("tools", ToolNode([lookup_policy, stock], **options))
    g.add_edge(START, "tools")
    return g.compile().invoke({"messages": [message]})["messages"][1:]

result = run_tools(msg)
show(result)
print("id preserved:", result[0].tool_call_id == msg.tool_calls[0]["id"])
''', "Worth keeping as a test fixture.")
p.code("Two tool calls in one message", "Two tool calls in one message (executed)", '''
two = ask(call("lookup_policy", topic="refunds"), call("lookup_policy", topic="shipping"))
for m in run_tools(two):
    print(m.tool_call_id == two.tool_calls[0]["id"], m.tool_call_id == two.tool_calls[1]["id"], m.content)
''', "They run in parallel. Each result carries the id of the request it answers.")
p.code("A tool that always fails", "Three kinds of failure (executed)", '''
def attempt(title, message, **options):
    try:
        m = run_tools(message, **options)[0]
        print(f"{title}: status={m.status}\\n   {m.content!r}")
    except Exception as e:
        print(f"{title}: RAISED {type(e).__name__}: {e}")

attempt("unknown tool   ", ask(call("delete_all")))
attempt("wrong arguments", ask(call("lookup_policy", subject="refunds")))
attempt("tool raises    ", ask(call("stock", item="mug")))
attempt("handled        ", ask(call("stock", item="mug")), handle_tool_errors=True)
attempt("own text       ", ask(call("stock", item="mug")), handle_tool_errors=lambda e: "The stock service is down. Do not try again.")
''', "The default repairs what the model got wrong, and lets your own exceptions through.")
p.code("Unlike ToolNode, this one", "Unlike ToolNode, this one works standalone (executed)", '''
print(tools_condition({"messages": [msg]}), tools_condition({"messages": [AIMessage("done")]}))
''', "A plain function of state.")
p.code("9.1's behaviour, collapsed", "9.1's behaviour, collapsed (executed)", '''
def build(model, name="tools", path_map=None):
    bound = model.bind_tools([lookup_policy])
    g = StateGraph(MessagesState)
    g.add_node("agent", lambda state: {"messages": [bound.invoke(state["messages"])]})
    g.add_node(name, ToolNode([lookup_policy]))
    g.add_edge(START, "agent")
    g.add_conditional_edges("agent", tools_condition, path_map)
    g.add_edge(name, "agent")
    return g.compile()

script = [msg, "You have 30 days."]
show(build(FakeChatModel(script)).invoke({"messages": ["refund policy?"]})["messages"])

try:
    build(FakeChatModel(script), name="execute_tools")
except ValueError as e:
    print("renamed:", e)
build(FakeChatModel(script), name="execute_tools", path_map={"tools": "execute_tools", END: END})
print("renamed, with a path map: compiles")
''', "Same run, same messages. And the renamed node is refused until the path map names it.")
p.sol("solution.py", '''
# a tool node with one policy per tool: what ToolNode's single option cannot express
from langchain_core.messages import ToolMessage

POLICY = {"lookup_policy": "tell the model", "stock": "stop the run"}
tools = {t.name: t for t in (lookup_policy, stock)}

def my_tool_node(state):
    out = []
    for c in state["messages"][-1].tool_calls:
        if c["name"] not in tools:
            out.append(ToolMessage(f"no tool {c['name']!r}; choose from {sorted(tools)}", tool_call_id=c["id"], status="error"))
            continue
        try:
            out.append(tools[c["name"]].invoke(c))               # a tool given a whole call returns a ToolMessage
        except Exception as e:
            if POLICY[c["name"]] == "stop the run":
                raise
            out.append(ToolMessage(f"{type(e).__name__}: {e}", tool_call_id=c["id"], status="error"))
    return {"messages": out}

# a plain function: no graph needed for the tests
good = my_tool_node({"messages": [ask(call("lookup_policy", topic="x"), call("nope"))]})["messages"]
print([(m.status, m.content[:40]) for m in good])
try:
    my_tool_node({"messages": [ask(call("stock", item="mug"))]})
except RuntimeError as e:
    print("stopped:", e)
assert len(good) == 2                                             # every request has an answer
''', ["`ToolNode` cannot be called without a graph. A hand-written node can, so its error policy is easy to test.", "`tool.invoke(tool_call)` returns a finished `ToolMessage` with the id. You do not have to copy ids by hand.", "Every request gets an answer, also the unknown one. A missing answer makes the next model call invalid."],
      body=["Probe `ToolNode`: an unknown tool, wrong arguments, a tool that raises. Then write your own tool node that has one error policy **per tool**, and test it without building a graph."],
      requirements=["Show which failures ToolNode turns into messages by default", "One policy per tool: tell the model, or stop the run", "Every tool call gets exactly one ToolMessage", "The tests call the node as a function"], hint="`my_tool.invoke(tool_call)` accepts the whole request and returns a `ToolMessage` with the right id.")
p.save()
