from mk import *
p = Patch("4.1")
p.code("Recording calls, sizes", "Recording calls, sizes and timings (executed)", '''
import time
from collections import Counter
from langchain_core.callbacks import BaseCallbackHandler, UsageMetadataCallbackHandler, get_usage_metadata_callback
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel

class Recorder(BaseCallbackHandler):
    def __init__(self): self.events, self.chars_in, self.chars_out, self.t0, self.took = Counter(), 0, 0, {}, []
    def on_chain_start(self, serialized, inputs, *, run_id, **kw): self.events["chain"] += 1
    def on_llm_start(self, serialized, prompts, *, run_id, **kw):
        self.events["llm"] += 1; self.chars_in += sum(map(len, prompts)); self.t0[run_id] = time.perf_counter()
    def on_llm_end(self, response, *, run_id, **kw):
        self.took.append(time.perf_counter() - self.t0.pop(run_id)); self.chars_out += len(response.generations[0][0].text)

prompt = ChatPromptTemplate.from_messages([("system", "Answer in one line"), ("human", "{q}")])
chain = prompt | FakeChatModel(["a fixed answer"]) | StrOutputParser()
rec = Recorder()
chain.invoke({"q": "explain"}, config={"callbacks": [rec]})
print("llm calls :", rec.events["llm"]); print("chars in  :", rec.chars_in); print("chars out :", rec.chars_out)
print("chain starts:", rec.events["chain"], "for", len(chain.steps), "steps")
''', "`run_id` is what pairs a start with its end — concurrent calls interleave.")
p.code("The two usage collectors", "Two usage collectors, and why the scope differs (executed)", '''
from langchain_core.messages import AIMessage
def priced(name): return FakeChatModel([AIMessage("ok", response_metadata={"model_name": name})])
handler = UsageMetadataCallbackHandler()                                  # you pass it on: only these calls
priced("small-model").invoke("refund policy?", config={"callbacks": [handler]})
print("handler:", {k: v["total_tokens"] for k, v in handler.usage_metadata.items()})

with get_usage_metadata_callback() as cb:                                 # everything inside the block
    for name in ("small-model", "large-model", "large-model"): priced(name).invoke("refund policy?")
print("block:  ", {k: v["total_tokens"] for k, v in cb.usage_metadata.items()})
''', "A context manager against a handler. Both count per model and work with every provider that reports usage. `get_openai_callback` from `langchain_community` is the older version, and it knows OpenAI only.")
p.put("blocks/16/text", "The context manager collects whatever runs inside the `with` block, which is convenient, and awkward the moment two requests share the block. The handler travels with the call. Both read `usage_metadata` and the model name from the response, so they count nothing if a provider sends neither. Neither of them knows prices: keep a price table in your own code (4.4).")
p.sol("solution.py", '''
# a recorder that stays correct under concurrency, with an error path, and one shared recorder that does not
import asyncio
class RunLog(BaseCallbackHandler):
    def __init__(self, rid): self.rid, self.open, self.rows = rid, {}, []
    def on_llm_start(self, s, prompts, *, run_id, **kw): self.open[run_id] = (time.perf_counter(), sum(map(len, prompts)))
    def on_llm_end(self, response, *, run_id, **kw):
        t, n = self.open.pop(run_id); g = response.generations[0][0]
        self.rows.append({"ok": True, "in": n, "out": len(g.text), "tokens": g.message.usage_metadata["total_tokens"], "ms": (time.perf_counter() - t) * 1000})
    def on_llm_error(self, error, *, run_id, **kw):
        t, n = self.open.pop(run_id); self.rows.append({"ok": False, "in": n, "error": type(error).__name__})

async def request(i, log):
    model = FakeChatModel([ConnectionError("503")] if i == 3 else ["word " * (i + 1)])
    try: await (prompt | model).ainvoke({"q": "x" * i}, config={"callbacks": [log]})
    except ConnectionError: pass
    return log
async def main():
    logs = await asyncio.gather(*(request(i, RunLog(f"r{i}")) for i in range(5)))
    for l in logs: print(l.rid, {k: v for k, v in l.rows[0].items() if k != "ms"})
    shared = RunLog("shared"); await asyncio.gather(*(request(i, shared) for i in range(5)))
    print("one recorder for all:", len(shared.rows), "rows, and nothing says which request a row belongs to")
    print("calls left open:", sum(len(l.open) for l in logs))
asyncio.run(main())
''', ["One recorder for each request. It is state of the request, like a database session.", "`on_llm_error` closes the call. Without it a failed call stays open, and the number of calls is wrong.", "Characters come from the prompt and need nobody else. Tokens come from the provider.", "Never let a recorder raise an exception in production. LangChain logs the error and continues, unless `raise_error = True`."],
      body=["Write a recorder that keeps one row per model call: characters, tokens, time, and the error if there was one. Run five requests at the same time, one of which fails. Then use one recorder for all five and explain what is lost."],
      requirements=["Start and end are paired by `run_id`", "Failed calls are recorded too", "One recorder for each request", "Show the problem of a shared recorder"], hint="`on_llm_error` has the same `run_id` as `on_llm_start`.")
p.save()
