from mk import *
p = Patch("7.9")
p.norun("What teams actually do under", "What teams actually do under pressure, in order", '''
1. lower fetch_k      -> 6.7: exact-term MRR falls
2. drop the reranker  -> exact terms are lost again
3. loosen the cache   -> 7.7: more wrong answers
4. shorten context    -> 7.3: the effective k falls
''', "Every one is a quality decision taken for a latency reason.", lang="text")
p.rec("Reordering, not reducing", REC)
p.sol("solution.py", '''
# a latency budget as a model: where does the time go, what does each measure save, and what happens under load
import random
STEPS = {"embed the question": 104, "vector search": 1, "rerank 20 pairs": 1362, "first token of the answer": 600}      # ms, recorded in module 6; the last one is an assumption
def total(steps): return sum(steps.values())
options = {"as it is": {}, "three times the servers": {}, "cache embeddings (40% hits)": {"embed the question": 104 * .6}, "rerank 8 instead of 20": {"rerank 20 pairs": 1362 * 8 / 20},
           "rerank on a GPU": {"rerank 20 pairs": 25}, "search index 10x faster": {"vector search": .1}}
for name, change in options.items(): t = total({**STEPS, **change}); print(f"{name:28} {t:6.0f} ms  {t / total(STEPS) - 1:+.0%}")

def p95(servers, per_second, ms, seed=0, n=4000):                                # requests wait for the first free server
    rng, free, t, waits = random.Random(seed), [0.0] * servers, 0.0, []
    for _ in range(n):
        t += rng.expovariate(per_second); i = min(range(servers), key=free.__getitem__); start = max(t, free[i])
        free[i] = start + ms / 1000 * rng.uniform(.8, 1.2); waits.append(free[i] - t)
    return sorted(waits)[int(.95 * n)]
print("p95 in seconds       1 request/s   3 requests/s")
for name, servers, ms in (("4 servers", 4, total(STEPS)), ("12 servers", 12, total(STEPS)), ("4 servers, rerank 8", 4, total({**STEPS, **options["rerank 8 instead of 20"]}))):
    a, b = p95(servers, 1, ms), p95(servers, 3, ms); print(f"{name:20} {a:11.1f}   {b if b < 60 else float('inf'):12.1f}")
''', ["The table says where to work. A ten times faster index saves nothing that anybody can feel.", "More servers do not change the time of one request. They help only while requests wait for each other, and then they help a lot.", "`inf` means that requests arrive faster than four servers can answer them, so the queue grows without end.", "Less work per request helps in both cases, because every server is free again sooner.", "The times were recorded on one CPU, and the first token is an assumption. Put in your own numbers."],
      body=["Build a small model of the latency: the steps of one request, six possible measures and their effect. Then simulate requests that wait for a free server, and show when more servers help and when they do not."],
      requirements=["Effect of each measure in percent", "p95 with a queue, for low and high load", "More servers against less work"], hint="A request starts when it has arrived and a server is free.")
p.save()
