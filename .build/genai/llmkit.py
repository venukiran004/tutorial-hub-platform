"""llmkit.py: a scripted stand-in for an OpenAI-compatible server, so the real SDK can run without a model.

The client you get is the real openai.OpenAI (or AzureOpenAI). It builds real HTTP requests, retries,
parses and streams as it would in production. Only the server is replaced: it answers from a script.
No language model runs anywhere, so answers are as good as the script, and the numbers that come out
describe your code (retries, tokens, latency), not the quality of a model.
"""

import asyncio
import hashlib
import json
import math
import re
import time
import httpx
import openai
import tiktoken

ENC = tiktoken.get_encoding("o200k_base")

def tokens(text):
    return len(ENC.encode(text or ""))

def tool(name, /, **args):
    """A scripted tool call."""
    return {"tool": name, "args": args}

def error(status, message="scripted error", retry_after=None):
    """A scripted HTTP error, such as 429 (rate limit) or 503 (overloaded)."""
    return {"error": status, "message": message, "retry_after": retry_after}

class Server:
    """Answers requests from a script. Each item is a string, tool(...), error(...), a list of tool calls,
    or a function of the request body that returns one of these. The last item repeats when the script ends.
    """

    def __init__(self, script=("ok",), *, delay=0.0, name="fake"):
        self.script, self.delay, self.name = list(script), delay, name
        self.requests, self.calls = [], 0
        self.model_name = None  # if set, responses report this model, as a provider reports the snapshot behind an alias

    def _next(self, body):
        item = self.script[min(self.calls, len(self.script) - 1)]
        self.calls += 1
        return item(body) if callable(item) else item

    def _usage(self, body, text):
        prompt = (
            sum(
                tokens(
                    m.get("content")
                    if isinstance(m.get("content"), str)
                    else json.dumps(m.get("content"))
                )
                + 3
                for m in body.get("messages", [])
            )
            + 3
        )
        return {
            "prompt_tokens": prompt,
            "completion_tokens": tokens(text),
            "total_tokens": prompt + tokens(text),
        }

    def respond(self, request):
        body = json.loads(request.content or b"{}")
        self.requests.append(
            {
                "method": request.method,
                "url": str(request.url),
                "headers": dict(request.headers),
                "body": body,
            }
        )
        path = request.url.path
        if path.endswith("/embeddings"):
            inputs = (
                body["input"] if isinstance(body["input"], list) else [body["input"]]
            )
            data = [
                {"object": "embedding", "index": i, "embedding": embed(t)}
                for i, t in enumerate(inputs)
            ]
            return httpx.Response(
                200,
                json={
                    "object": "list",
                    "data": data,
                    "model": body["model"],
                    "usage": {
                        "prompt_tokens": sum(map(tokens, inputs)),
                        "total_tokens": sum(map(tokens, inputs)),
                    },
                },
            )
        if path.endswith("/models"):
            return httpx.Response(
                200,
                json={
                    "object": "list",
                    "data": [
                        {
                            "id": self.name,
                            "object": "model",
                            "created": 0,
                            "owned_by": "llmkit",
                        }
                    ],
                },
            )
        item = self._next(body)
        if isinstance(item, dict) and "error" in item:
            headers = (
                {"retry-after": str(item["retry_after"])}
                if item["retry_after"] is not None
                else {}
            )
            return httpx.Response(
                item["error"],
                headers=headers,
                json={
                    "error": {
                        "message": item["message"],
                        "type": "scripted",
                        "code": str(item["error"]),
                    }
                },
            )
        calls = (
            item if isinstance(item, list) else [item] if isinstance(item, dict) else []
        )
        text = item if isinstance(item, str) else None
        tool_calls = [
            {
                "id": f"call_{self.calls}_{i}",
                "type": "function",
                "function": {"name": c["tool"], "arguments": json.dumps(c["args"])},
            }
            for i, c in enumerate(calls)
        ]
        message = {
            "role": "assistant",
            "content": text,
            **({"tool_calls": tool_calls} if tool_calls else {}),
        }
        finish = "tool_calls" if tool_calls else "stop"
        limit = body.get("max_completion_tokens") or body.get("max_tokens")
        if text and limit and tokens(text) > limit:
            message["content"], finish = ENC.decode(ENC.encode(text)[:limit]), "length"
        usage = self._usage(body, message["content"] or json.dumps(tool_calls))
        model = self.model_name or body.get("model", self.name)
        if body.get("stream"):
            return httpx.Response(
                200,
                headers={"content-type": "text/event-stream"},
                content=_sse(
                    message,
                    finish,
                    model,
                    (
                        usage
                        if (body.get("stream_options") or {}).get("include_usage")
                        else None
                    ),
                ),
            )
        return httpx.Response(
            200,
            json={
                "id": f"chatcmpl-{self.calls}",
                "object": "chat.completion",
                "created": 0,
                "model": model,
                "choices": [{"index": 0, "message": message, "finish_reason": finish}],
                "usage": usage,
            },
        )

    def __call__(self, request):  # for httpx.MockTransport with a sync client
        if self.delay:
            time.sleep(self.delay)
        return self.respond(request)

    async def handle_async(
        self, request
    ):  # for an async client: the delay does not block other requests
        if self.delay:
            await asyncio.sleep(self.delay() if callable(self.delay) else self.delay)
        return self.respond(request)

def _sse(message, finish, model, usage):
    def chunk(delta, finish_reason=None, **extra):
        return (
            "data: "
            + json.dumps(
                {
                    "id": "chatcmpl-s",
                    "object": "chat.completion.chunk",
                    "created": 0,
                    "model": model,
                    "choices": [
                        {"index": 0, "delta": delta, "finish_reason": finish_reason}
                    ],
                    **extra,
                }
            )
            + "\n\n"
        )

    out = [chunk({"role": "assistant", "content": ""})]
    for piece in re.findall(r"\S+\s*", message["content"] or ""):
        out.append(chunk({"content": piece}))
    out.append(chunk({}, finish))
    if usage:
        out.append(
            "data: "
            + json.dumps(
                {
                    "id": "chatcmpl-s",
                    "object": "chat.completion.chunk",
                    "created": 0,
                    "model": model,
                    "choices": [],
                    "usage": usage,
                }
            )
            + "\n\n"
        )
    out.append("data: [DONE]\n\n")
    return "".join(out).encode()

def client(server=None, *, base_url="https://llm.example.com/v1", **kw):
    """A real openai.OpenAI whose HTTP requests go to the scripted server."""
    server = server if isinstance(server, Server) else Server(server or ["ok"])
    c = openai.OpenAI(
        base_url=base_url,
        api_key=kw.pop("api_key", "sk-test"),
        http_client=httpx.Client(transport=httpx.MockTransport(server)),
        **kw,
    )
    c.server = server
    return c

def async_client(server=None, *, base_url="https://llm.example.com/v1", **kw):
    server = server if isinstance(server, Server) else Server(server or ["ok"])
    c = openai.AsyncOpenAI(
        base_url=base_url,
        api_key=kw.pop("api_key", "sk-test"),
        http_client=httpx.AsyncClient(
            transport=httpx.MockTransport(server.handle_async)
        ),
        **kw,
    )
    c.server = server
    return c

def azure_client(
    server=None,
    *,
    endpoint="https://contoso-eu.openai.azure.com",
    api_version="2024-10-21",
    **kw,
):
    """A real openai.AzureOpenAI. Azure puts the deployment name in the path and the API version in the query."""
    server = server if isinstance(server, Server) else Server(server or ["ok"])
    c = openai.AzureOpenAI(
        azure_endpoint=endpoint,
        api_version=api_version,
        api_key=kw.pop("api_key", "azure-key"),
        http_client=httpx.Client(transport=httpx.MockTransport(server)),
        **kw,
    )
    c.server = server
    return c

# ---- an embedding without a model
# ------------------------------------------------------------
# A table of related words plays the part of a trained encoder: texts that share a
# meaning group
# share dimensions. It is enough to show how retrieval code behaves, and nothing about
# model quality.
GROUPS = [
    "refund refunds reimburse money back repay chargeback",
    "cancel cancelling stop end terminate quit",
    "invoice invoices bill billing receipt statement",
    "charge charged payment pay paid debit card",
    "password login sign signin credential locked lock account",
    "delivery shipment shipping parcel package courier deliver",
    "late delay delayed overdue slow",
    "damaged broken defect defective faulty",
    "price cost costs fee fees expensive cheap",
    "loan mortgage credit interest rate",
    "fraud scam suspicious unauthorised unauthorized stolen",
    "patient clinic doctor hospital medical",
    "dose dosage medication drug tablet",
    "allergy allergic reaction",
    "return returns exchange swap",
    "size fit fits small large",
    "shoe shoes sneaker trainer boots",
    "jacket coat parka raincoat",
    "waterproof rain water",
    "warm winter cold insulated",
    "leave holiday vacation absence",
    "expense expenses travel reimbursement",
    "laptop computer device hardware",
    "vpn remote network access",
    "security secure breach attack",
    "contract agreement clause terms",
]
_WORD = {w: i for i, g in enumerate(GROUPS) for w in g.split()}
DIM = 64

def words(text):
    return re.findall(r"[a-z0-9]+", text.lower())

def embed(text, dim=DIM):
    """A unit vector. Words from the same group land on the same dimension; other words are hashed."""
    v = [0.0] * dim
    for w in words(text):
        i = (
            _WORD[w]
            if w in _WORD
            else len(GROUPS)
            + int(hashlib.md5(w.encode()).hexdigest(), 16) % (dim - len(GROUPS))
        )
        v[i] += 1.0
    n = math.sqrt(sum(x * x for x in v)) or 1.0
    return [round(x / n, 6) for x in v]

def concepts(text):
    """The words of a text, with words from the same group of related words merged into one concept."""
    return {f"group{_WORD[w]}" if w in _WORD else w for w in words(text)}


def cosine(a, b):
    return sum(x * y for x, y in zip(a, b))

def last_user(body):
    """The text of the last user message of a request body: handy in scripted answers."""
    return next(m["content"] for m in reversed(body["messages"]) if m["role"] == "user")
