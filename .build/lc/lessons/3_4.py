from mk import *
p = Patch("3.4")
p.put("lede", "The loop in 3.3 is the easy part; everything around it is why you should not ship it. `create_agent` from `langchain.agents` supplies tool handling for the model's mistakes, parallel calls, state, step streaming and a pause point, from a two-line construction that produces exactly the four messages the hand-written version did. The older name is `create_react_agent` from `langgraph.prebuilt`. It is **deprecated**, and most tutorials still use it. The current API also takes **middleware**: hooks around every model call and every tool call. This lesson runs all of it.")
p.put("blocks/1/cols/1", "create_agent")
p.put("blocks/1/cells/0/1/text", "call limit middleware")
p.put("blocks/2/rows/1/1", "`ModelCallLimitMiddleware`; the built-in recursion limit is 9,999 steps, far too high to save you")
p.put("blocks/2/rows/2/1", "wrong names and arguments go back to the model; other errors need `ToolErrorMiddleware` or `ToolRetryMiddleware`")
p.put("blocks/16/title", "Versions matter here more than anywhere else")
p.put("blocks/16/body/0/text", "Everything on this page ran with `langchain` 1.7, `langchain-core` 1.9 and `langgraph` 1.3. Middleware arrived with `langchain` 1.0. If `from langchain.agents import create_agent` fails in your project, an older `langchain` package is installed next to a newer core.")
p.put("blocks/16/body/1/text", "Install the three packages together, pin them in one lock file, and print the versions at the start of a bug report. A traceback from a mixed set leads you in the wrong direction.")
p.put("blocks/18/text", "This is the answer to “what do I do when the prebuilt is almost right”. `before_model` is where a step budget or a permission check goes, and it can end the loop with `jump_to` rather than raising. `wrap_model_call` sits around the call, so retries, a smaller model and fallbacks live there. The graph of 9.2 is still worth knowing, because a middleware hook is a place to put code and the graph is what the code is doing.")
p.put("blocks/20/text", "**Context management belongs in a hook**, because a hook runs before every model call and not once at the start. Trimming before `invoke` fixes the first turn and nothing after it, which is exactly the failure that looks like a context overflow appearing at random.")
p.put("takeaways/9", "**Middleware runs around every call**: `before_model` and `after_model` change the state, `wrap_model_call` and `wrap_tool_call` stand around the call.")
p.put("takeaways/10", "**Set a call limit yourself.** The recursion limit of an agent is 9,999 steps by default.")
p.put("quiz/questions/1/why", "The function moved packages at LangGraph 1.0 and got a new name. The old import still works until 2.0, so both names are in circulation, and nearly all existing tutorials use the older one. New code should use `create_agent`, which is also the only one that accepts middleware.")
p.put("quiz/questions/3/stem", "An agent keeps calling tools. Which default stops it first?")
p.put("quiz/questions/3/options/0", "The model notices the repetition and stops")
p.put("quiz/questions/3/options/1", "A recursion limit of 9,999 steps, so in practice none")
p.put("quiz/questions/3/options/2", "A limit of 25 steps, which then raises an exception")
p.put("quiz/questions/3/options/3", "The tool node refuses a third identical tool call")
p.put("quiz/questions/3/why", "`create_agent` sets its recursion limit to 9,999. A looping agent reaches the context window or your budget long before that. Add `ModelCallLimitMiddleware` with a small number, such as ten calls per run, and decide whether the run should end or raise.")
p.put("interview/questions/0/answer/1/text", "Specifically: an unknown tool or wrong arguments come back to the model as a message and not as a KeyError, several calls in one turn run in parallel, and a call limit is one line of middleware. I would add that line, because the default recursion limit is 9,999 steps.")
p.put("interview/questions/1/answer/2/text", "If the new import fails, the cause is a mixed installation: an old langchain package next to a newer core. I would look at the three versions first, install them together and pin them in the lock file.")
p.code("The prebuilt agent", "The prebuilt agent (executed)", '''
import warnings
from langchain.agents import create_agent
from langchain.agents.middleware import AgentMiddleware, ModelCallLimitMiddleware, wrap_model_call, wrap_tool_call
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call, show

@tool
def lookup_order(order_id: str) -> str:
    """Look up an order by its id."""
    return f"{order_id}: shipped, arrives on 12 October"

def script(): return FakeChatModel([ask(call("lookup_order", order_id="A-1")), "Order A-1 has shipped and arrives on the 12th."])
agent = create_agent(script(), [lookup_order], system_prompt="You are terse.")
out = agent.invoke({"messages": [HumanMessage("where is order A-1?")]})
show(out["messages"])
print("nodes:", list(agent.get_graph().nodes))
''', "The same four messages the hand-written loop produced. The system prompt is sent to the model, but it is not stored in the state.")
p.prog("The prebuilt agent", "What is handled, and what is not (executed)", '''
@tool
def flaky(x: int) -> str:
    """Ask another service."""
    raise ConnectionError("service is down")
def run(*calls, middleware=()):
    a = create_agent(FakeChatModel([ask(*calls), "I could not do that."]), [lookup_order, flaky], middleware=middleware)
    try: return next(m.content.splitlines()[0] for m in a.invoke({"messages": ["hi"]})["messages"] if m.type == "tool")
    except Exception as e: return f"RAISED {type(e).__name__}: {e}"
print("unknown tool:   ", run(call("teleport")))
print("wrong arguments:", run(call("lookup_order", id="A-1")))
print("service down:   ", run(call("flaky", x=1)))

from langchain.agents.middleware import ToolRetryMiddleware
print("with middleware:", run(call("flaky", x=1), middleware=[ToolRetryMiddleware(max_retries=1, initial_delay=.01)]))
''', "The mistakes of the **model** go back to the model. A failing service ends the run, until you decide something else.")
p.code("And where the hooks go", "Where the hooks go (executed)", '''
class Trace(AgentMiddleware):
    def before_model(self, state, runtime): print("  before_model, messages:", len(state["messages"]))
    def after_model(self, state, runtime): print("  after_model, wants tools:", bool(state["messages"][-1].tool_calls))

@wrap_tool_call
def only_orders_of_this_shop(request, handler):               # a permission check around each tool call
    if not request.tool_call["args"]["order_id"].startswith("A-"):
        return ToolMessage("error: this order belongs to another shop", tool_call_id=request.tool_call["id"], status="error")
    return handler(request)

@wrap_model_call
def small_model_first(request, handler):                      # a cheaper model for the first step
    return handler(request.override(model=small) if len(request.messages) == 1 else request)

small, large = FakeChatModel([ask(call("lookup_order", order_id="B-7"))]), FakeChatModel(["I cannot show you that order."])
agent = create_agent(large, [lookup_order], middleware=[Trace(), only_orders_of_this_shop, small_model_first])
show(agent.invoke({"messages": ["where is B-7?"]})["messages"])
print("calls: small", len(small.seen), "| large", len(large.seen))
''', "Hooks before and after the model see the state. The `wrap` hooks stand **around** a call and can change it, replace it or refuse it.")
p.code("The current create_react_agent options", "The options of create_agent, and the older names (executed)", '''
from pydantic import BaseModel
from langgraph.checkpoint.memory import InMemorySaver
class Answer(BaseModel):
    """The final answer."""
    verdict: str
    confidence: float
structured = FakeChatModel([ask(call("lookup_order", order_id="A-1")), ask(call("Answer", verdict="shipped", confidence=.9))])
agent = create_agent(structured, [lookup_order], system_prompt="Use a tool or answer.", checkpointer=InMemorySaver(), response_format=Answer, name="orders",
                     middleware=[ModelCallLimitMiddleware(run_limit=10)])
print(agent.invoke({"messages": ["where is A-1?"]}, {"configurable": {"thread_id": "1"}})["structured_response"])

from langgraph.prebuilt import create_react_agent
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always"); create_react_agent(script(), [lookup_order], prompt="You are terse.")
print(w[0].category.__name__, "-", str(w[0].message)[:118])
''', "**The system text is called `system_prompt` here, `prompt` in `create_react_agent`, and `state_modifier` or `messages_modifier` in older tutorials.** `pre_model_hook` and `post_model_hook` became middleware.")
p.sol("solution.py", '''
# the hand-written loop against the prebuilt one, and a production setup in five lines of middleware
from langchain.agents.middleware import ModelFallbackMiddleware, PIIMiddleware
def by_hand(model, question):
    messages, b = [HumanMessage(question)], model.bind_tools([lookup_order])
    while True:
        ai = b.invoke(messages); messages.append(ai)
        if not ai.tool_calls: return messages
        messages += [lookup_order.invoke(c) for c in ai.tool_calls]
a = by_hand(script(), "where is order A-1?")
b = create_agent(script(), [lookup_order]).invoke({"messages": [HumanMessage("where is order A-1?")]})["messages"]
print("same messages:", [(m.type, m.content) for m in a] == [(m.type, m.content) for m in b])

def production(model, backup):
    return create_agent(model, [lookup_order, flaky], middleware=[
        ModelCallLimitMiddleware(run_limit=5),                                  # an agent that loops
        PIIMiddleware("email", strategy="redact", apply_to_input=True),         # personal data
        ModelFallbackMiddleware(backup),                                        # a provider that is down
        ToolRetryMiddleware(max_retries=1, initial_delay=.01)])                 # a service that is down
looping = FakeChatModel([lambda m: ask(call("lookup_order", order_id="A-1"))])
print("looping:", production(looping, script()).invoke({"messages": ["x"]})["messages"][-1].content, "| calls", len(looping.seen))
main, backup = FakeChatModel([ConnectionError("503")]), FakeChatModel(["Hello from the backup."])
out = production(main, backup).invoke({"messages": ["I am ann@example.com"]})
print("fallback:", out["messages"][-1].content, "| it was sent:", backup.seen[0][-1].content)
''', ["Both loops return the same four messages. The loop is the cheap part.", "Each line of middleware answers one way to fail. Remove one and the matching line of the output changes.", "The address was replaced before any model saw it.", "The order matters: the first middleware in the list is the outermost one."],
      body=["Show that `create_agent` produces the same messages as the loop of 3.3. Then build a production version with middleware against four problems: an endless loop, personal data, a model that is down, and a tool that fails."],
      requirements=["Compare the two message lists", "One middleware for each problem", "Prove that the address never reached the model", "The looping model is stopped after five calls"], hint="`ModelCallLimitMiddleware`, `PIIMiddleware`, `ModelFallbackMiddleware` and `ToolRetryMiddleware` are all in `langchain.agents.middleware`.")
p.save()
