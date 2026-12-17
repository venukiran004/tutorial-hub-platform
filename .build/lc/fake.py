"""fake.py: a chat model that reads its answers from a list. No key, no network, no download.

Everything around it (messages, tools, graphs, checkpoints) is the real library.
Save this file next to your programs.
"""
from itertools import count

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult
from langchain_core.utils.function_calling import convert_to_openai_tool

_ids = count(1)


def call(name, /, **args):
    """One tool call, as a model would request it."""
    return {"name": name, "args": args, "id": f"call_{next(_ids)}", "type": "tool_call"}


def ask(*calls, text=""):
    """An AI message that asks for tools."""
    return AIMessage(content=text, tool_calls=list(calls))


class FakeChatModel(BaseChatModel):
    """script: strings, AIMessages, exceptions to raise, or functions of the message list."""

    script: list = []
    seen: list = []             # every message list the model was given
    tools: list = []            # the names of the tools offered in the last call
    model_name: str = "fake"

    @property
    def _llm_type(self):
        return "fake"

    def bind_tools(self, tools, *, tool_choice=None, **kw):
        return self.bind(tools=[convert_to_openai_tool(t) for t in tools], **kw)

    def _next(self, messages, kw):
        step = min(len(self.seen), len(self.script) - 1)        # the last entry repeats
        self.seen.append(list(messages))
        self.tools[:] = [t["function"]["name"] for t in kw.get("tools", [])]
        out = self.script[step]
        if callable(out) and not isinstance(out, (type, BaseException)):
            out = out(messages)
        if isinstance(out, BaseException):
            raise out
        msg = out.model_copy() if isinstance(out, AIMessage) else AIMessage(content=str(out))
        n_in, n_out = sum(len(str(m.content)) for m in messages) // 4 + 1, len(str(msg.content)) // 4 + 1
        msg.usage_metadata = {"input_tokens": n_in, "output_tokens": n_out, "total_tokens": n_in + n_out}
        return msg

    def __init__(self, script=(), **kw):
        super().__init__(script=list(script), **{"seen": [], "tools": [], **kw})

    def _generate(self, messages, stop=None, run_manager=None, **kw):
        return ChatResult(generations=[ChatGeneration(message=self._next(messages, kw))])

    def _stream(self, messages, stop=None, run_manager=None, **kw):
        msg = self._next(messages, kw)
        words = str(msg.content).split(" ") if msg.content else [""]
        for i, w in enumerate(words):
            last = i == len(words) - 1
            chunk = AIMessageChunk(content=w if last else w + " ", id=msg.id,
                                   tool_call_chunks=[{"name": t["name"], "args": __import__("json").dumps(t["args"]), "id": t["id"], "index": k}
                                                     for k, t in enumerate(msg.tool_calls)] if last else [],
                                   usage_metadata=msg.usage_metadata if last else None, chunk_position="last" if last else None)
            if run_manager:
                run_manager.on_llm_new_token(str(chunk.content), chunk=ChatGenerationChunk(message=chunk))
            yield ChatGenerationChunk(message=chunk)


def show(messages):
    """Print a message list, one line each."""
    for m in messages:
        calls = " ".join(f"{t['name']}({', '.join(f'{k}={v!r}' for k, v in t['args'].items())})" for t in getattr(m, "tool_calls", []))
        print(f"{m.type:7}", " ".join(x for x in (str(m.content), "-> " + calls if calls else "") if x))
