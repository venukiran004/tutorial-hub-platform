from mk import *
p = Patch("10.9")
p.sub("MCP — the Model Context Protocol — standardises this. `langchain_mcp_adapters` is **not installed** in this environment, so what follows measures the **boundary itself** with a real subprocess rather than demonstrating that library's API.",
      "MCP — the Model Context Protocol — standardises this. The lesson first looks at the **boundary itself** with a ten-line server of our own, and then runs a real MCP server and connects it to an agent.")
p.sub("Measured against a real subprocess speaking JSON over stdio: a round trip cost **0.228 ms** against **0.000256 ms** for the same addition in-process — a ratio of about **890×**, irrelevant next to a model call and not irrelevant in a twenty-call agent loop.", "Measured against a real subprocess speaking JSON over stdio, a round trip costs a fraction of a millisecond, **hundreds of times** more than a function call: irrelevant next to a model call, and not irrelevant in a loop over thousands of documents.")
p.sub("0.228 ms disappears beside the hundreds of milliseconds a model call takes", "A fraction of a millisecond disappears beside the hundreds of milliseconds a model call takes")
p.code("A tool server in a separate process", "A tool server in a separate process, JSON over stdio (executed)", '''
import asyncio, json, os, subprocess, sys, tempfile, time

SERVER = r"""
import json, sys
for line in sys.stdin:
    q = json.loads(line)
    if q["tool"] == "add":       print(json.dumps({"result": q["args"]["a"] + q["args"]["b"]}), flush=True)
    elif q["tool"] == "garbage": print("not json at all", flush=True)
    elif q["tool"] == "crash":   sys.exit(1)
    else:                        print(json.dumps({"error": "unknown tool " + q["tool"]}), flush=True)
"""
folder = tempfile.mkdtemp()
path = os.path.join(folder, "toy_server.py")
with open(path, "w") as f: f.write(SERVER)

def start(): return subprocess.Popen([sys.executable, path], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def send(proc, tool, **args):
    proc.stdin.write(json.dumps({"tool": tool, "args": args}) + "\\n"); proc.stdin.flush()
    return proc.stdout.readline().strip()

server = start()
print("response:", send(server, "add", a=2, b=3))
t = time.perf_counter()
for _ in range(500): send(server, "add", a=2, b=3)
hop = (time.perf_counter() - t) / 500
t = time.perf_counter()
for _ in range(500): (lambda a, b: a + b)(2, 3)
local = (time.perf_counter() - t) / 500
print("one round trip is under 1 ms:", hop < 1e-3, "| over 100 times a local call:", hop > 100 * local)
''', "The exact numbers depend on the machine; the order of magnitude does not.")
p.code("Three ways it goes wrong", "Three ways it goes wrong (executed)", '''
print("unknown tool:", send(server, "nope"))
raw = send(server, "garbage")
try:
    json.loads(raw)
except json.JSONDecodeError as e:
    print("not JSON:    ", repr(raw), "->", type(e).__name__)
print("crash:       ", repr(send(server, "crash")), "| exit code", server.wait())
''', "The crash returns an **empty line**, not an error.")
p.code("And the adapter, for when", "A real MCP server, and an agent that uses it (executed)", '''
from langchain.agents import create_agent
from langchain_mcp_adapters.client import MultiServerMCPClient
from fake import FakeChatModel, ask, call, show

MCP_SERVER = r'''+"'''"+r'''
import sys
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("orders", log_level="ERROR")

@mcp.tool()
def order_status(order_id: str) -> str:
    """Look up the status of an order by its id."""
    print("looking up", order_id, file=sys.stderr)        # stdout belongs to the protocol
    if not order_id.startswith("A-"):
        raise ValueError("order ids start with A-")
    return f"{order_id}: shipped"

mcp.run("stdio")
'''+"'''"+'''
mcp_path = os.path.join(folder, "orders_server.py")
with open(mcp_path, "w") as f: f.write(MCP_SERVER)

async def main():
    client = MultiServerMCPClient({"orders": {"transport": "stdio", "command": sys.executable, "args": [mcp_path]}})
    tools = await client.get_tools()                        # discovery: the list comes from the server
    for t in tools:
        print("found:", t.name, "-", t.description, t.args)
    model = FakeChatModel([ask(call("order_status", order_id="A-7")), ask(call("order_status", order_id="7")), "A-7 has shipped."])
    out = await create_agent(model, tools).ainvoke({"messages": ["Where is A-7?"]})
    for m in out["messages"]:
        text = m.content if isinstance(m.content, str) else " ".join(b.get("text", "") for b in m.content)
        print(f"{m.type:6}", text or [c["args"] for c in m.tool_calls])
asyncio.run(main())
''', "The tools arrive as ordinary LangChain tools, so everything in module 3 applies to them. The error of the second call came back as a message. For a remote server the entry is `{\"transport\": \"http\", \"url\": ..., \"headers\": ...}`.")
p.code("Speaking MCP directly", "One session for many calls (executed)", '''
from langchain_mcp_adapters.tools import load_mcp_tools

async def session_demo():
    client = MultiServerMCPClient({"orders": {"transport": "stdio", "command": sys.executable, "args": [mcp_path]}})
    tools = await client.get_tools()                        # each call starts a new session, for stdio a new process
    t = time.perf_counter()
    for _ in range(3): await tools[0].ainvoke({"order_id": "A-1"})
    separate = time.perf_counter() - t
    async with client.session("orders") as session:         # one process for all calls in the block
        tools = await load_mcp_tools(session)
        t = time.perf_counter()
        for _ in range(3): await tools[0].ainvoke({"order_id": "A-1"})
        shared = time.perf_counter() - t
    print("the shared session is more than 5 times faster:", separate > 5 * shared)
    try:
        await tools[0].ainvoke({"order_id": "A-1"})         # outside the block
    except Exception as e:
        print("after the block:", type(e).__name__)
asyncio.run(session_demo())
''', "By default every tool call opens its own session. With stdio that means a new process each time. Open a session for the length of a request, and do not use its tools afterwards.")
p.sol("solution.py", '''
# a client for the toy server that survives all three failures
class ToolServerError(Exception): ...

class Client:
    def __init__(self, timeout=1.0):
        self.timeout, self.proc, self.restarts = timeout, start(), 0
    def _read(self):                                         # readline has no timeout, so read in a thread
        import concurrent.futures as cf
        with_pool = cf.ThreadPoolExecutor(1)
        try:
            return with_pool.submit(self.proc.stdout.readline).result(self.timeout).strip()
        except cf.TimeoutError:
            self.proc.kill(); raise ToolServerError("timeout") from None
        finally:
            with_pool.shutdown(wait=False)
    def call(self, tool, **args):
        if self.proc.poll() is not None:                     # dead since the last call: restart it
            self.proc, self.restarts = start(), self.restarts + 1
        self.proc.stdin.write(json.dumps({"tool": tool, "args": args}) + "\\n"); self.proc.stdin.flush()
        line = self._read()
        if not line:
            self.proc.wait(); raise ToolServerError("the server closed the pipe")
        try:
            out = json.loads(line)
        except json.JSONDecodeError:
            raise ToolServerError(f"not JSON: {line[:40]!r}") from None
        if "error" in out:
            raise ToolServerError(out["error"])
        return out["result"]

c = Client()
for tool, args in (("add", {"a": 2, "b": 3}), ("nope", {}), ("garbage", {}), ("crash", {}), ("add", {"a": 1, "b": 1})):
    try:
        print(f"{tool:8} ->", c.call(tool, **args))
    except ToolServerError as e:
        print(f"{tool:8} -> ToolServerError: {e}")
print("restarts:", c.restarts)
c.proc.kill()
''', ["An empty answer means that the pipe is closed. Check for it before you parse.", "The timeout belongs to the read. Without it a server that hangs blocks the whole run.", "One exception type for all failures, so the agent's error policy has one thing to handle.", "MCP adds discovery, schemas, request ids and versioning. It does not make a foreign server trustworthy: pin its version, and review its tool descriptions like code."],
      body=["Write a client for the toy server that turns every failure into one clear exception: an unknown tool, an answer that is not JSON, a server that crashes, a server that hangs. After a crash the next call must work again."],
      requirements=["One exception type for all failures", "An empty line is recognised as a dead server", "Reading has a timeout", "A dead server is restarted on the next call", "Say what MCP adds, and what risk it does not remove"], hint="`proc.poll()` is `None` while the process lives. `readline()` has no timeout, so read in a thread and wait for the future.")
p.save()
