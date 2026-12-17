from mk import *
p = Patch("4.6")
p.code("The order that works", "The order that works (executed)", '''
import warnings
from langchain_core.caches import InMemoryCache
from langchain_core.messages import AIMessage
from langchain_core.rate_limiters import InMemoryRateLimiter
from langchain_core.runnables import RunnableLambda
from fake import FakeChatModel

class CountingLimiter(InMemoryRateLimiter):
    """Counts the tokens that were taken."""
    def __init__(self): super().__init__(requests_per_second=1000, check_every_n_seconds=.001); self.taken = 0
    def acquire(self, *, blocking=True): self.taken += 1; return super().acquire(blocking=blocking)

limiter = CountingLimiter()
primary = FakeChatModel([ConnectionError("503"), ConnectionError("503"), "from the primary"], rate_limiter=limiter, cache=InMemoryCache())
backup = FakeChatModel(["from the backup"])
app = primary.with_retry(stop_after_attempt=3, exponential_jitter_params={"initial": .01}).with_fallbacks([backup])
print(app.invoke("hello").content, "| requests", len(primary.seen), "| tokens taken", limiter.taken, "| backup", len(backup.seen))
print(app.invoke("hello").content, "| requests", len(primary.seen), "| tokens taken", limiter.taken, "| the second one came from the cache")
''', "Outward from the model: the limiter counts every request, the retry repeats, the fallback chooses. A chat model looks into its cache **before** it asks its limiter, so a hit costs nothing.")
for path, text in {
  "blocks/1/items/1/label": "circuit breaker", "blocks/1/items/1/sub": "refuses locally once the dependency is down", "blocks/1/items/1/side": "refuses",
  "blocks/1/items/2/label": "fallback", "blocks/1/items/2/sub": "chooses WHICH provider is attempted", "blocks/1/items/2/side": "chooses",
  "blocks/1/items/3/label": "retry", "blocks/1/items/3/sub": "attempts the one it was given again", "blocks/1/items/3/side": "attempts",
  "blocks/1/items/4/label": "rate limit", "blocks/1/items/4/sub": "innermost — every request takes a token, also a retry", "blocks/1/items/4/side": "counts",
  "blocks/3/rows/0/0": "rate limit", "blocks/3/rows/0/1": "around each request, because the provider counts each request, also a retry. Each provider has its own quota, so each model has its own limiter",
  "blocks/3/rows/1/0": "retry", "blocks/3/rows/1/1": "around the request and its limiter, close to the flaky thing (2.6)",
  "blocks/3/rows/2/0": "fallback", "blocks/3/rows/2/1": "outside retry, so the primary is exhausted first",
  "blocks/4/text": "Each placement has a reason that can be stated, which is the test for whether an ordering is designed or inherited. “The provider counts retries, so my limiter must count them too” is such a reason. A limiter that stands outside the retry sees one request where the provider sees three.",
  "blocks/6/items/1/label": "Rate limit outside retry", "blocks/6/items/1/sub": "retries bypass the limiter: up to three requests for one token",
  "blocks/6/items/2/sub": "harmless for hits, but the key must not depend on the attempt",
  "blocks/7/rows/1/0": "rate limit outside retry", "blocks/7/rows/1/1": "one token is taken and up to three requests are sent, in the moment when the provider is already overloaded",
  "blocks/7/rows/2/1": "harmless: a hit never fails, so it is never retried. It is how a chat model with `cache=` inside `with_retry` works",
  "blocks/20/solution/notes/0/text": "", }.items():
    if text: p.put(path, text)
p.code("A step that fails twice", "A step that fails twice then succeeds (executed)", '''
for run in (1, 2):
    main, backup = FakeChatModel([ConnectionError("503"), ConnectionError("503"), "ok after 3"]), FakeChatModel(["backup"])
    right = main.with_retry(stop_after_attempt=3, exponential_jitter_params={"initial": .01}).with_fallbacks([backup])
    print(f"run {run}, retry inside fallback ->", right.invoke("x").content, "| backup used", len(backup.seen))
main, backup = FakeChatModel([ConnectionError("503"), ConnectionError("503"), "ok after 3"]), FakeChatModel(["backup"])
print("inverted ->", main.with_fallbacks([backup]).with_retry(stop_after_attempt=3).invoke("x").content, "| attempts of the primary", len(main.seen))

limiter, main = CountingLimiter(), FakeChatModel([ConnectionError("503"), ConnectionError("503"), "ok"])
outside = RunnableLambda(lambda x: (limiter.acquire(), x)[1]) | main.with_retry(stop_after_attempt=3, exponential_jitter_params={"initial": .01})
outside.invoke("x"); print("limiter outside the retry: tokens", limiter.taken, "| requests", len(main.seen))
''', "The retry absorbed both failures. The fallback never ran. The last line is the wrong order: one token, three requests.")
p.code("And the provider errors", "Which errors to retry, tested with a real client and no network (executed)", '''
import httpx
from langchain_openai import ChatOpenAI
from openai import APIConnectionError, APITimeoutError, AuthenticationError, InternalServerError, RateLimitError
RETRYABLE = (RateLimitError, APITimeoutError, APIConnectionError, InternalServerError)

def client(*answers):                                              # an HTTP client that answers from a list
    seen = []
    def respond(request):
        status = answers[min(len(seen), len(answers) - 1)]; seen.append(status)
        if status == "timeout": raise httpx.ReadTimeout("too slow", request=request)
        ok = {"id": "1", "object": "chat.completion", "created": 0, "model": "m", "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": "ok"}}]}
        return httpx.Response(status, json=ok if status == 200 else {"error": {"message": "no"}})
    return httpx.Client(transport=httpx.MockTransport(respond)), seen

for answers in ((429, 200), ("timeout", 503, 200), (401,)):
    http, seen = client(*answers)
    model = ChatOpenAI(model="m", api_key="unused", http_client=http, max_retries=0)         # one place that retries, not two
    safe = model.with_retry(retry_if_exception_type=RETRYABLE, stop_after_attempt=3, exponential_jitter_params={"initial": .01})
    try: print(answers, "->", safe.invoke("hi").content, "| requests", len(seen))
    except AuthenticationError as e: print(answers, "->", type(e).__name__, "| requests", len(seen))
''', "**`max_retries=0` matters:** the OpenAI client retries twice by itself. With three attempts outside, one call can become nine requests.")
p.sub("And `httpx` exceptions have to be named explicitly, because a timeout raised by the transport is not the provider’s own error class.", "The OpenAI client turns a timeout of the transport into its own `APITimeoutError`, as the program shows. Check this for every provider, because other clients let the `httpx` error through.")
p.put("takeaways/0", "**The stack, outward from the model**: rate limit, retry, fallback, cache.")
p.put("takeaways/3", "**A rate limit outside the retry is blind**: it counts one request where the provider counts three.")
p.put("takeaways/4", "**A cache inside the retry is harmless**, because a hit never fails.")
p.put("quiz/questions/1/options/1", "rate limit, retry, fallback, cache")
p.put("quiz/questions/1/options/2", "retry, rate limit, cache, fallback")
p.put("quiz/questions/1/why", "The limiter stands around each single request, because the provider counts every request and a retry is one. The retry goes around it, close to the flaky thing. The fallback sits outside the retry, so the primary is exhausted before the backup is reached, and each provider has its own limiter. The cache is outermost so a hit costs nothing at all: no model call, no token, no retry budget.")
p.put("interview/questions/0/answer/0/text", "Outward from the model: rate limit, then retry, then fallback, then cache. The test for whether an ordering is designed rather than inherited is whether you can state a reason for each placement.")
p.put("interview/questions/0/answer/1/text", "The limiter goes around every single request, because the provider counts retries too, and each provider has its own quota. Retry goes around that, because that is where transient failures occur. Fallback outside it, so the primary is exhausted before the backup is reached — the inverted version gives the primary exactly one attempt, which I have measured. And cache outermost, because a hit should cost nothing at all.")
p.sol("solution.py", '''
# one function that builds the stack, with a breaker, and a test for every property
import time
class Breaker:
    def __init__(self, limit=3, pause=30, clock=time.monotonic): self.limit, self.pause, self.clock, self.fails, self.until = limit, pause, clock, 0, 0
    def wrap(self, runnable):
        def call(x):
            if self.clock() < self.until: raise ConnectionError("breaker open")
            try: out = runnable.invoke(x)
            except Exception:
                self.fails += 1
                if self.fails >= self.limit: self.until, self.fails = self.clock() + self.pause, 0
                raise
            self.fails = 0; return out
        return RunnableLambda(call)

def build(main, backup, breaker, attempts=3):
    return breaker.wrap(main.with_retry(retry_if_exception_type=(ConnectionError,), stop_after_attempt=attempts, exponential_jitter_params={"initial": .001})).with_fallbacks([backup])

def models(script, **kw): l = CountingLimiter(); return FakeChatModel(script, rate_limiter=l, **kw), FakeChatModel(["backup"]), l
down = ConnectionError("503")
m, b, l = models([down, "ok"]);              print("transient error :", build(m, b, Breaker()).invoke("x").content, "| backup", len(b.seen))
m, b, l = models([down]);                    print("provider down   :", build(m, b, Breaker()).invoke("x").content, "| attempts", len(m.seen), "| tokens", l.taken)
m, b, l = models(["ok"], cache=InMemoryCache()); s = build(m, b, Breaker()); [s.invoke("x") for _ in range(5)]; print("cache           : 5 questions, tokens", l.taken)
m, b, l = models([ValueError("400 bad request"), "ok"]); s = build(m, b, Breaker()); print("permanent error :", s.invoke("x").content, "| attempts", len(m.seen))
now = [0.0]; m, b, l = models([down]); s = build(m, b, Breaker(clock=lambda: now[0]))
for _ in range(10): s.invoke("x")
print("breaker         : 10 requests, attempts of the primary", len(m.seen), end=""); now[0] = 31; s.invoke("x"); print(", after the pause", len(m.seen))
''', ["Each printed line is one property of the stack. Turn the lines into assertions and the order cannot change unnoticed.", "Without the breaker the dead provider would get 30 attempts, and every user would wait for them.", "The permanent error is not retried. It goes to the backup here; decide for yourself whether a bad request should.", "The breaker is outside the retry, so it counts failed calls and not failed attempts."],
      body=["Write `build(main, backup, breaker)` that puts limiter, retry, breaker, fallback and cache into the right order. Then show five properties with a scripted model: transient error, provider down, cache hit, permanent error, and an open breaker."],
      requirements=["A retry takes a token of the limiter", "A cache hit takes none", "A permanent error is not retried", "An open breaker sends nothing to the primary", "Time is controlled by the test"], hint="Give the limiter and the cache to the model. Wrap the rest around it.")
p.save()
