from mk import *
p = Patch("2.6")
p.code("Retry a flaky step", "Retry a flaky step (executed)", '''
from langchain_core.runnables import RunnableLambda
FAST = {"initial": .001, "max": .01}                         # short waits for the examples
class Step:
    """Fails `failures` times, then answers."""
    def __init__(self, name, failures=0, error=ConnectionError): self.name, self.left, self.error, self.calls = name, failures, error, 0
    def __call__(self, x):
        self.calls += 1
        if self.left > 0: self.left -= 1; raise self.error(f"{self.name} failed")
        return f"{self.name}, attempt {self.calls}"
def runnable(step): return RunnableLambda(lambda x: step(x))
flaky = Step("primary", failures=2)
print(runnable(flaky).with_retry(stop_after_attempt=4, exponential_jitter_params=FAST).invoke("x"))
''', "Failed twice, succeeded on the third attempt, returned normally.")
p.code("Fall back to something else", "Fall back to something else (executed)", '''
print(runnable(Step("primary", 99)).with_fallbacks([runnable(Step("backup"))]).invoke("x"))
''', "The primary raised; the fallback ran with the same input.")
p.prog("Fall back to something else", "The same two calls in both orders (executed)", '''
for order in ("retry inside fallback", "fallback inside retry"):
    a, b = Step("primary", 99), Step("backup")
    primary, backup = runnable(a), runnable(b)
    r = (primary.with_retry(stop_after_attempt=3, exponential_jitter_params=FAST).with_fallbacks([backup]) if order.startswith("retry")
         else primary.with_fallbacks([backup]).with_retry(stop_after_attempt=3, exponential_jitter_params=FAST))
    r.invoke("x"); print(f"{order}: primary {a.calls} time(s), backup {b.calls} time(s)")
''', "Two lines that read almost the same, and only one of them retries the primary.")
p.sol("solution.py", '''
# retry what may pass, fall back on what may not, and never hide a bug
class RateLimited(Exception): pass
class ContextTooLong(Exception): pass
def build(primary, long_context, backup):
    p = runnable(primary).with_retry(retry_if_exception_type=(RateLimited, ConnectionError), stop_after_attempt=3, exponential_jitter_params=FAST)
    return (p.with_fallbacks([runnable(long_context)], exceptions_to_handle=(ContextTooLong,))
             .with_fallbacks([runnable(backup)], exceptions_to_handle=(RateLimited, ConnectionError)))

for error, failures in ((RateLimited, 1), (ConnectionError, 99), (ContextTooLong, 99), (KeyError, 99)):
    main, long, backup = Step("main", failures, error), Step("long context"), Step("backup")
    try: result = build(main, long, backup).invoke("x")
    except KeyError as e: result = f"raised KeyError"
    print(f"{error.__name__:15} {failures:2}x -> {result:25} main was called {main.calls} time(s)")
''', ["A rate limit is retried and passes.", "A dead service is tried three times, then the backup answers.", "A prompt that is too long fails in the same way every time. So it goes to the model with the larger window after one call.", "`KeyError` is a bug. Nothing catches it, and it was called once."],
      body=["Combine retry and two different fallbacks, chosen by the type of the error: a temporary error is retried, a prompt that is too long goes to another model at once, a dead service goes to the backup, and a bug is raised."],
      requirements=["An explicit list of errors to retry", "`exceptions_to_handle` for each fallback", "The number of calls for every case", "A `KeyError` is not hidden"], hint="Retry belongs inside, next to the primary. The fallbacks stand around it.")
p.save()
