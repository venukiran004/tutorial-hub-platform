from mk import *
p = Patch("4.5")
p.code("Ten acquisitions at five", "Ten acquisitions at five per second (executed)", '''
import time
from langchain_core.rate_limiters import InMemoryRateLimiter
def timed(f): t = time.perf_counter(); f(); return time.perf_counter() - t

limiter = InMemoryRateLimiter(requests_per_second=5, check_every_n_seconds=.01, max_bucket_size=5)
print(f"elapsed: {timed(lambda: [limiter.acquire() for _ in range(10)]):.1f} s")
''', "10 / 5 exactly. No request was free.")
p.code("Measured correctly", "Measured correctly: start the clock, idle, then burst (executed)", '''
for size in (1, 3, 5):
    lim = InMemoryRateLimiter(requests_per_second=5, check_every_n_seconds=.01, max_bucket_size=size)
    lim.acquire(); time.sleep(1.2)                                    # start the clock, then six tokens' worth of idle time
    print(f"max_bucket_size={size}    5 acquires took {timed(lambda: [lim.acquire() for _ in range(5)]):.1f} s")
''', "Now the burst allowance is exact: bucket size is how many go through instantly.")
p.prog("Measured correctly", "On a model: one argument, and what it does not do (executed)", '''
from langchain_core.caches import InMemoryCache
from fake import FakeChatModel
model = FakeChatModel(["ok"], rate_limiter=InMemoryRateLimiter(requests_per_second=10, check_every_n_seconds=.01), cache=InMemoryCache())
print(f"five different questions: {timed(lambda: [model.invoke(str(i)) for i in range(5)]):.1f} s")
print(f"the same five again:      {timed(lambda: [model.invoke(str(i)) for i in range(5)]):.1f} s, calls: {len(model.seen)}")
''', "Give the limiter to the model with `rate_limiter=`. Every call to the provider takes a token, and an answer from the cache takes none. It counts requests and not tokens, although most providers limit both.")
p.sol("solution.py", '''
# a limiter for what providers really limit: requests AND tokens per minute, shared by all workers of a process
import threading
class Budget:
    """Two buckets. The clock is an argument, so the test needs no waiting."""
    def __init__(self, rpm, tpm, clock=time.monotonic, sleep=time.sleep):
        self.rate, self.level, self.clock, self.sleep = {"r": rpm / 60, "t": tpm / 60}, {"r": 0.0, "t": 0.0}, clock, sleep
        self.cap, self.last, self.lock = {"r": rpm / 6, "t": tpm / 6}, clock(), threading.Lock()       # at most ten seconds of burst
    def acquire(self, tokens):
        if tokens > self.cap["t"]: raise ValueError(f"{tokens} tokens can never pass a bucket of {self.cap['t']:.0f}")
        need, waited = {"r": 1, "t": tokens}, 0.0
        while True:
            with self.lock:
                now = self.clock()
                for k in need: self.level[k] = min(self.cap[k], self.level[k] + (now - self.last) * self.rate[k])
                self.last = now
                wait = max((need[k] - self.level[k]) / self.rate[k] for k in need)
                if wait <= 1e-9:
                    for k in need: self.level[k] -= need[k]
                    return waited
            self.sleep(wait); waited += wait

class Clock:
    t = 0.0
    def now(self): return self.t
    def sleep(self, s): self.t += s
for title, tokens in (("short requests", 200), ("long requests", 5000)):
    c = Clock(); b = Budget(rpm=60, tpm=60_000, clock=c.now, sleep=c.sleep)
    for _ in range(20): b.acquire(tokens)
    print(f"{title}: 20 requests of {tokens} tokens take {c.t:.0f} s, the limit was", "requests" if 1 / b.rate["r"] > tokens / b.rate["t"] else "tokens")
try: b.acquire(50_000)
except ValueError as e: print("refused:", e)

def per_worker(quota, replicas, workers, safety=.8): return quota * safety / (replicas * workers)
print("quota 600 per minute: 2 replicas x 4 workers ->", per_worker(600, 2, 4), "| after scaling to 6 replicas ->", per_worker(600, 6, 4))
''', ["The long requests are limited by tokens and not by requests. A limiter that counts requests only would pass them and get a 429.", "The clock is an argument. Two minutes of behaviour are tested in a moment.", "A request that is larger than the bucket would wait for ever, so it is refused.", "The limit of each worker depends on the number of replicas. For a limit that stays right while you scale, keep the bucket in Redis."],
      body=["`InMemoryRateLimiter` counts requests. Providers also limit tokens per minute. Write a limiter with two buckets and test it with a clock that you control. Then calculate the limit for each worker from the quota and the number of replicas."],
      requirements=["Both limits hold", "Thread-safe", "No real waiting in the test", "A request that can never pass is refused"], hint="Pass `clock` and `sleep` as arguments. A fake `sleep` moves the fake clock forward.")
p.save()
