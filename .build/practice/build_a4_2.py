"""Academy 4.2 — Reliability tools: retry, rate limit, cache, concurrency, safe files, scraping."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, PYTEST, TABLE, TRACE, code, emit, solution  # noqa: E402


def bucket_frames():
    """Token bucket, capacity 3, refilling 1 token per second, driven by a fake clock."""
    cap, rate = 3, 1.0
    tokens, last = 3.0, 0.0
    requests = [0.0, 0.1, 0.2, 0.3, 0.9, 1.4, 1.5, 3.6, 3.7]
    fr = [{"cells": [f"t={t}" for t in requests], "vars": "tokens = 3.0 (capacity 3, refill 1/s)",
           "note": "Each request needs one token. Tokens refill continuously at 1 per second up to the capacity, so short bursts of 3 are allowed but the long-run rate is 1 per second."}]
    ok, no = [], []
    for i, t in enumerate(requests):
        tokens = min(cap, tokens + (t - last) * rate)
        last = t
        if tokens >= 1:
            tokens -= 1; ok.append(i)
            note = f"At t = {t}s the bucket holds {tokens + 1:.1f} after refilling: allow, leaving {tokens:.1f}."
        else:
            no.append(i)
            note = f"At t = {t}s the bucket holds only {tokens:.1f}: reject (HTTP 429), or wait {(1 - tokens) / rate:.1f}s."
        fr.append({"cells": [f"t={x}" for x in requests], "ptr": {"now": i}, "tone": {"good": list(ok), "crit": list(no)},
                   "vars": f"tokens = {tokens:.1f}", "note": note})
    fr.append({"cells": [f"t={x}" for x in requests], "tone": {"good": ok, "crit": no},
               "vars": f"{len(ok)} allowed, {len(no)} rejected",
               "note": "The burst at the start used the stored capacity; after that requests pass at about the refill rate. The idle gap before t = 3.6 refilled the bucket, so another short burst is allowed."})
    return fr


T_BUCKET = TRACE("array", "A token bucket rate limiter on a fake clock",
                 "Each cell is a request arriving at the time shown. Green requests were allowed, red ones rejected.",
                 bucket_frames())

RETRY = code("retry.py", '''
import functools, random, time

def retry(on=(ConnectionError, TimeoutError), attempts=4, base=0.1, cap=2.0,
          sleep=time.sleep, rng=random.random):
    """Retry transient errors with exponential backoff and full jitter."""
    def deco(fn):
        @functools.wraps(fn)                         # keep fn's name and docstring
        def wrapper(*args, **kwargs):
            for attempt in range(attempts):
                try:
                    return fn(*args, **kwargs)
                except on as e:
                    if attempt == attempts - 1:
                        raise                        # out of attempts: the original error
                    delay = rng() * min(cap, base * 2 ** attempt)   # full jitter
                    print(f"  attempt {attempt + 1} failed ({e}); sleeping {delay:.3f}s")
                    sleep(delay)
        return wrapper
    return deco

calls = {"n": 0}
@retry(sleep=lambda s: None, rng=random.Random(1).random)
def flaky_fetch(url):
    """Fails twice, then succeeds."""
    calls["n"] += 1
    if calls["n"] < 3:
        raise ConnectionError("connection reset")
    return f"200 OK from {url}"

print(flaky_fetch("https://example.test/items"), "| name kept:", flaky_fetch.__name__, "| doc:", flaky_fetch.__doc__)

@retry(sleep=lambda s: None, rng=lambda: 1.0)
def always_down():
    raise TimeoutError("timed out")
try:
    always_down()
except TimeoutError as e:
    print("gave up:", repr(e))

@retry(sleep=lambda s: None)
def bad_request():
    raise ValueError("400 Bad Request")              # not transient: no retry
try:
    bad_request()
except ValueError as e:
    print("not retried:", e)
''', caption="Three decisions in one decorator: which errors are transient (a 400 never gets better by retrying), how long to wait (exponential, capped), and jitter, so a thousand clients that failed together do not all retry at the same instant. sleep and the random source are parameters so the test runs instantly and deterministically.")

LIMITER = code("token_bucket.py", '''
import threading, time

class TokenBucket:
    def __init__(self, rate: float, capacity: int, clock=time.monotonic):
        self.rate, self.capacity, self.clock = rate, capacity, clock
        self.tokens, self.last = float(capacity), clock()
        self.lock = threading.Lock()                 # safe to share between threads

    def try_acquire(self, n: int = 1) -> bool:
        with self.lock:
            now = self.clock()
            self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
            self.last = now
            if self.tokens >= n:
                self.tokens -= n
                return True
            return False

class FakeClock:
    def __init__(self): self.t = 0.0
    def __call__(self): return self.t

clock = FakeClock()
b = TokenBucket(rate=1, capacity=3, clock=clock)
results = []
for t in [0.0, 0.1, 0.2, 0.3, 0.9, 1.4, 1.5, 3.6, 3.7]:
    clock.t = t
    results.append("ok" if b.try_acquire() else "429")
print(results)

real = TokenBucket(rate=50, capacity=5)
start, allowed = time.monotonic(), 0
while time.monotonic() - start < 0.5:
    allowed += real.try_acquire()
print(f"real clock, 0.5 s of hammering at rate 50/s with a burst of 5: {allowed} allowed")
''', caption="time.monotonic, never time.time, for measuring intervals: the wall clock can jump when the system clock is corrected. With the real clock the count is about 5 + 0.5 × 50 = 30.")

CACHE = code("ttl_lru_cache.py", '''
import functools, time
from collections import OrderedDict

def ttl_lru_cache(maxsize=128, ttl=60.0, clock=time.monotonic):
    """Like functools.lru_cache, but entries also expire after ttl seconds."""
    def deco(fn):
        store = OrderedDict()                        # key -> (expires_at, value)
        stats = {"hits": 0, "misses": 0}
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            key = (args, tuple(sorted(kwargs.items())))
            now = clock()
            if key in store and store[key][0] > now:
                store.move_to_end(key); stats["hits"] += 1
                return store[key][1]
            stats["misses"] += 1
            value = fn(*args, **kwargs)
            store[key] = (now + ttl, value); store.move_to_end(key)
            if len(store) > maxsize:
                store.popitem(last=False)            # evict least recently used
            return value
        wrapper.stats, wrapper.clear = stats, store.clear
        return wrapper
    return deco

now = [0.0]
@ttl_lru_cache(maxsize=2, ttl=10, clock=lambda: now[0])
def price(sku):
    return {"A": 100, "B": 250, "C": 75}[sku]

for t, sku in [(0, "A"), (1, "A"), (2, "B"), (3, "C"), (4, "A"), (5, "C"), (20, "C")]:
    now[0] = t
    price(sku)
print(price.stats)

@functools.lru_cache(maxsize=None)
def slow_square(n):
    time.sleep(0.01); return n * n
t = time.perf_counter(); [slow_square(i % 10) for i in range(100)]
print(f"functools.lru_cache: 100 calls in {time.perf_counter() - t:.2f}s; {slow_square.cache_info()}")
''', caption="Trace of the first block: A miss, A hit, B miss, C miss (evicts A, the least recent), A miss again, C hit, then at t = 20 C has expired: miss. Cached values are shared objects, so cache only immutable results or copy on the way out.")

CONCURRENCY = code("concurrency.py", '''
import asyncio, time
from concurrent.futures import ThreadPoolExecutor, as_completed

def fetch(i):                                        # I/O-bound stand-in: waits, uses no CPU
    time.sleep(0.1)
    if i == 7:
        raise ConnectionError(f"item {i} failed")
    return i * 10

t = time.perf_counter()
seq = []
for i in range(10):
    try: seq.append(fetch(i))
    except ConnectionError: pass
print(f"sequential: {len(seq)} ok in {time.perf_counter() - t:.2f}s")

t = time.perf_counter()
results, errors = {}, {}
with ThreadPoolExecutor(max_workers=5) as pool:     # bounded: at most 5 at once
    futures = {pool.submit(fetch, i): i for i in range(10)}
    for fut in as_completed(futures):
        i = futures[fut]
        try:
            results[i] = fut.result()
        except ConnectionError as e:
            errors[i] = str(e)                       # one failure does not stop the rest
print(f"5 threads:  {len(results)} ok, errors {errors} in {time.perf_counter() - t:.2f}s")

async def afetch(i, sem):
    async with sem:                                  # bounded concurrency
        await asyncio.sleep(0.1)
        if i == 7:
            raise ConnectionError(f"item {i} failed")
        return i * 10

async def main():
    sem = asyncio.Semaphore(5)
    out = await asyncio.gather(*(afetch(i, sem) for i in range(10)), return_exceptions=True)
    return [r for r in out if not isinstance(r, Exception)], [r for r in out if isinstance(r, Exception)]

t = time.perf_counter()
ok, bad = asyncio.run(main())
print(f"asyncio:    {len(ok)} ok, {len(bad)} failed in {time.perf_counter() - t:.2f}s; results in order: {ok[:3]}...")

def cpu(n):
    return sum(i * i for i in range(n))
def best_of_3(job):
    times = []
    for _ in range(3):
        t = time.perf_counter(); job(); times.append(time.perf_counter() - t)
    return min(times)                              # the least-disturbed run

def in_turn():
    [cpu(1_000_000) for _ in range(4)]
def threaded():
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(cpu, [1_000_000] * 4))
cpu(1_000_000)                                     # warm-up
print(f"CPU-bound, best of 3: in turn {best_of_3(in_turn):.2f}s, 4 threads {best_of_3(threaded):.2f}s")
''', caption="Ten 0.1 s waits take about 1 s in sequence and about 0.2 s with five workers, two rounds of five. The last line is the counterpoint: pure-Python CPU work does not speed up with threads on a standard build, because the GIL lets one thread run Python bytecode at a time. Use multiprocessing (or ProcessPoolExecutor) for CPU-bound work, threads or asyncio for waiting.")

FILES = code("safe_files.py", '''
import hashlib, json, os, tempfile
from collections import defaultdict
from contextlib import contextmanager
from pathlib import Path

def atomic_write_text(path: Path, text: str, encoding="utf-8"):
    """Write to a temp file in the same folder, then rename over the target.
    Readers see the old file or the new one, never half of one."""
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.name + ".", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding=encoding) as f:
            f.write(text)
            f.flush(); os.fsync(f.fileno())
        os.replace(tmp, path)                        # atomic on POSIX and Windows
    except BaseException:
        os.unlink(tmp)
        raise

@contextmanager
def changed_dir(path):
    old = os.getcwd(); os.chdir(path)
    try:
        yield
    finally:
        os.chdir(old)                                # runs even if the body raises

root = Path(tempfile.mkdtemp(dir="."))
with changed_dir(root):
    for name, body in {"a.txt": "hello", "b.txt": "world", "copy_of_a.txt": "hello",
                       "photo.JPG": "jpegdata", "notes.md": "# notes", "sub/deep_a.txt": "hello"}.items():
        Path(name).parent.mkdir(exist_ok=True)
        Path(name).write_text(body, encoding="utf-8")

    cfg = Path("config.json")
    atomic_write_text(cfg, json.dumps({"v": 1}))
    atomic_write_text(cfg, json.dumps({"v": 2}))
    print("config:", cfg.read_text(), "| temp files left:", [p.name for p in Path(".").glob("*.tmp")])

    def file_hash(p, chunk=1 << 16):
        h = hashlib.sha256()
        with open(p, "rb") as f:
            for block in iter(lambda: f.read(chunk), b""):   # constant memory for big files
                h.update(block)
        return h.hexdigest()

    by_size = defaultdict(list)                      # cheap filter first: only same-size files can match
    for p in Path(".").rglob("*"):
        if p.is_file():
            by_size[p.stat().st_size].append(p)
    dupes = defaultdict(list)
    for same in by_size.values():
        if len(same) > 1:
            for p in same:
                dupes[file_hash(p)].append(p.as_posix())
    print("duplicates:", sorted(sorted(g) for g in dupes.values() if len(g) > 1))

    plan = []
    for p in sorted(Path(".").glob("*.*")):
        if p.suffix.lower() in {".jpg", ".png"}:
            plan.append((p.name, f"images/{p.name}"))
        elif p.suffix.lower() in {".md", ".txt"}:
            plan.append((p.name, f"docs/{p.name}"))
    print("dry run, nothing moved:")
    for src, dst in plan:
        print(f"  {src:15} -> {dst}")
''', caption="The organiser prints a plan first; a --apply flag would then perform it. Grouping by size before hashing means most files are never read. A context manager's finally clause is what makes changed_dir safe: the working directory is restored even if the body raises.")

SCRAPE = code("scrape.py", '''
from html.parser import HTMLParser
from urllib.parse import urljoin

PAGE = """<html><body>
<h1>Catalogue</h1>
<div class="item"><a href="/p/1">Pen</a> <span class="price">$1.50</span></div>
<div class="item"><a href="/p/2">Ink &amp; nib</a> <span class="price">$8.99</span></div>
<div class="item"><a href="https://other.test/x">Paper</a></div>
<a href="/next?page=2">Next</a>
</body></html>"""

class ItemParser(HTMLParser):
    def __init__(self, base):
        super().__init__(convert_charrefs=True)       # &amp; -> &
        self.base, self.items, self.next_url = base, [], None
        self._in_item = self._in_link = self._in_price = False
        self._href = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "div" and a.get("class") == "item":
            self._in_item = True; self.items.append({"name": "", "price": None, "url": None})
        elif tag == "a":
            self._in_link, self._href = True, urljoin(self.base, a.get("href", ""))
        elif tag == "span" and "price" in (a.get("class") or ""):
            self._in_price = True

    def handle_endtag(self, tag):
        if tag == "div": self._in_item = False
        elif tag == "a": self._in_link = False
        elif tag == "span": self._in_price = False

    def handle_data(self, data):
        if self._in_item and self._in_link:
            self.items[-1]["name"] += data; self.items[-1]["url"] = self._href
        elif self._in_item and self._in_price:
            self.items[-1]["price"] = data.strip()
        elif self._in_link and data.strip() == "Next":
            self.next_url = self._href

p = ItemParser("https://shop.test/catalogue")
p.feed(PAGE)
for item in p.items:
    print(item)
print("next page:", p.next_url)
''', caption="The parser is fed a string here; for a real page, fetch it with urllib.request or httpx, setting a timeout and a User-Agent, check robots.txt and the site's terms, and rate-limit your requests. BeautifulSoup makes selection shorter, but the standard library shows what any scraper does: walk tags, keep state, resolve relative URLs.")

DRILLS = [
    DRILL("W1", "A timing decorator that keeps the function's name", "beginner", [
        HINTS("Wrap with functools.wraps(fn); measure with time.perf_counter; return the result."),
        DISCLOSE("**Solution**", code("timed.py", '''
import functools, time

def timed(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        try:
            return fn(*args, **kwargs)
        finally:                                  # report even if fn raises
            wrapper.last_ms = (time.perf_counter() - start) * 1e3
    wrapper.last_ms = None
    return wrapper

@timed
def work(n):
    """Sum of squares."""
    return sum(i * i for i in range(n))

print(work(10_000), work.__name__, work.__doc__, work.last_ms is not None)
'''), P("Without functools.wraps, work.__name__ would be 'wrapper' and its docstring lost, which confuses logs, debuggers and documentation tools.")),
    ]),
    DRILL("W2", "A context manager that times a block and survives exceptions", "intermediate", [
        HINTS("contextlib.contextmanager: code before yield is __enter__, code after is __exit__; put it in finally."),
        DISCLOSE("**Solution**", code("timer_cm.py", '''
import time
from contextlib import contextmanager

@contextmanager
def timer(label, out):
    start = time.perf_counter()
    try:
        yield
    finally:
        out.append((label, round(time.perf_counter() - start, 1)))

log = []
with timer("ok", log):
    time.sleep(0.1)
try:
    with timer("boom", log):
        raise RuntimeError("failed")
except RuntimeError:
    pass
print(log)
'''), P("The exception still propagates (the context manager does not swallow it), but the timing is recorded either way because of finally.")),
    ]),
    DRILL("W3", "Why does this counter lose increments?", "advanced", [
        code("race.py", '''
import threading, time
count = 0
def work():
    global count
    for _ in range(2_000):
        c = count          # read
        time.sleep(0)      # widen the gap: let another thread run here
        count = c + 1      # write: overwrites any increment made in between
threads = [threading.Thread(target=work) for _ in range(4)]
for t in threads: t.start()
for t in threads: t.join()
print(count, "expected", 8_000)
'''),
        DISCLOSE("**Answer**", code("race_fixed.py", '''
import threading, time
count = 0
lock = threading.Lock()
def work():
    global count
    for _ in range(2_000):
        with lock:                    # the whole read-modify-write is one step
            c = count
            time.sleep(0)
            count = c + 1
threads = [threading.Thread(target=work) for _ in range(4)]
for t in threads: t.start()
for t in threads: t.join()
print(count, "expected", 8_000)
'''), P("Read-modify-write is not atomic: a thread can be switched out between reading count and writing it back, and its write then overwrites another thread's increment. The GIL does not prevent this; a lock does. Better still, give each thread its own counter and add them up at the end."),
                 P("**About the sleep(0).** Without it, the gap between read and write is so short that a run on a standard CPython build often gives the right total by luck; ours did, at 800,000 out of 800,000. The bug is still there, and a free-threaded build or a busier machine exposes it. Deliberately widening the window is a standard way to make a race reproducible in a test.")),
    ], prompt=[P("Will it print 8,000? The output above is a real run.")]),
]

EX_SOL = solution("test_retry_and_limiter.py", PYTEST('''
import functools, pytest

def retry(on, attempts, base, cap, sleep, rng):
    def deco(fn):
        @functools.wraps(fn)
        def wrapper(*a, **k):
            for attempt in range(attempts):
                try:
                    return fn(*a, **k)
                except on:
                    if attempt == attempts - 1:
                        raise
                    sleep(rng() * min(cap, base * 2 ** attempt))
        return wrapper
    return deco

class TokenBucket:
    def __init__(self, rate, capacity, clock):
        self.rate, self.capacity, self.clock = rate, capacity, clock
        self.tokens, self.last = float(capacity), clock()
    def try_acquire(self):
        now = self.clock()
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1; return True
        return False

def make_flaky(failures, exc=ConnectionError):
    state = {"calls": 0}
    def fn():
        state["calls"] += 1
        if state["calls"] <= failures:
            raise exc("transient")
        return "ok"
    return fn, state

@pytest.mark.parametrize("failures, ok", [(0, True), (1, True), (3, True), (4, False)])
def test_retry_gives_up_after_the_last_attempt(failures, ok):
    fn, state = make_flaky(failures)
    waits = []
    wrapped = retry((ConnectionError,), 4, 0.1, 2.0, waits.append, lambda: 1.0)(fn)
    if ok:
        assert wrapped() == "ok" and state["calls"] == failures + 1
    else:
        with pytest.raises(ConnectionError):
            wrapped()
        assert state["calls"] == 4
    assert waits == [0.1, 0.2, 0.4][:min(failures, 3)]

def test_backoff_is_capped():
    fn, _ = make_flaky(5)
    waits = []
    retry((ConnectionError,), 6, 1.0, 2.5, waits.append, lambda: 1.0)(fn)()
    assert waits == [1.0, 2.0, 2.5, 2.5, 2.5]

def test_non_transient_errors_are_not_retried():
    fn, state = make_flaky(1, ValueError)
    with pytest.raises(ValueError):
        retry((ConnectionError,), 4, 0.1, 2.0, lambda s: None, lambda: 1.0)(fn)()
    assert state["calls"] == 1

def test_jitter_stays_within_the_bound():
    import random
    rng = random.Random(0)
    fn, _ = make_flaky(3)
    waits = []
    retry((ConnectionError,), 4, 0.1, 2.0, waits.append, rng.random)(fn)()
    assert all(0 <= w <= 0.1 * 2 ** i for i, w in enumerate(waits))

def test_bucket_allows_a_burst_then_the_rate():
    t = [0.0]
    b = TokenBucket(rate=2, capacity=3, clock=lambda: t[0])
    assert [b.try_acquire() for _ in range(4)] == [True, True, True, False]
    t[0] = 0.5                                  # half a second refills one token
    assert [b.try_acquire(), b.try_acquire()] == [True, False]
    t[0] = 100                                  # a long idle period refills only to capacity
    assert sum(b.try_acquire() for _ in range(10)) == 3
'''), [
    P("**Inject time and randomness.** Both components take their clock, sleep and random source as arguments, so the tests run in milliseconds and give the same answer every time. Real callers pass time.monotonic, time.sleep and random.random."),
    P("**Test the boundaries.** Retry: zero failures, the last allowed failure (3 of 4 attempts) and one too many, plus the cap, the jitter bound and a non-transient error. Bucket: the initial burst, partial refill and the capacity ceiling after a long idle period."),
    P("**What is not tested here** is behaviour under real threads; the TokenBucket in the lesson takes a lock for that, and a concurrency test would start many threads and check that the total allowed never exceeds the capacity plus rate × elapsed time."),
])

lesson = {
    "id": "a4.2",
    "lede": "The small tools that keep real systems up: **a retry decorator with exponential backoff and jitter, a token-bucket rate limiter, a cache with expiry and LRU eviction, bounded concurrency with threads and asyncio, atomic file writes, a duplicate-file finder, a dry-run file organiser, and an HTML scraper**. Each takes its clock or sleep as a parameter, so the tests are instant and deterministic, and the rate limiter is traced request by request.",
    "objectives": [
        "Write decorators with functools.wraps, and a retry decorator that retries only transient errors",
        "Implement a token-bucket rate limiter and a cache with TTL and LRU eviction",
        "Run I/O-bound work concurrently with a bounded thread pool or asyncio, and explain why threads do not speed up CPU-bound Python",
        "Write files atomically, use context managers for cleanup, and process large files in chunks",
        "Make time-dependent code testable by injecting the clock, sleep and randomness",
    ],
    "prerequisites": ["a4.1", "a1.5"],
    "blocks": [
        H2("01", "retry", "Retry with backoff", "Decorators that know which errors are worth retrying"),
        RETRY,
        H2("02", "limit", "Rate limiting", "Bursts allowed, average enforced"),
        T_BUCKET,
        LIMITER,
        H2("03", "cache", "Caching with expiry", "TTL plus LRU"),
        CACHE,
        CALLOUT("trap", "Caching without a bound or an expiry",
                "`@lru_cache(maxsize=None)` on a function called with user-supplied arguments is a memory leak: every distinct argument is kept forever. Bound the size, add a TTL if the data can change, and remember that lru_cache on a method also keeps every `self` alive."),
        H2("04", "concurrency", "Concurrency", "Threads, asyncio and the GIL"),
        CONCURRENCY,
        TABLE(["Work", "Use", "Why"], [
            ["Waiting on network or disk (many tasks)", "ThreadPoolExecutor or asyncio", "Waiting releases the GIL; tasks overlap"],
            ["Thousands of concurrent connections", "asyncio", "One thread, cheap tasks, explicit await points"],
            ["CPU-heavy pure Python", "ProcessPoolExecutor / multiprocessing", "Separate processes, each with its own GIL"],
            ["CPU-heavy numeric work", "NumPy or other C extensions", "Vectorised code runs in C, often releasing the GIL"],
        ], caption="Python 3.13+ also ships an optional free-threaded build without the GIL; it is still experimental, and most code should assume the GIL is there."),
        H2("05", "files", "Safe file work", "Atomic writes, cleanup and large files"),
        FILES,
        H2("06", "scrape", "Scraping fundamentals", "Parse, keep state, resolve URLs, be polite"),
        SCRAPE,

        H2("07", "practice", "Practice", "Three more with graded hints"),
        *DRILLS,

        {"t": "exercise", "kind": "Test", "title": "Test a retry decorator and a rate limiter without waiting", "difficulty": "advanced", "minutes": 40,
         "body": [P("Write pytest tests for a retry decorator (attempts, base delay, cap, jitter) and a token bucket (rate, capacity). The whole suite must run in well under a second and give the same result every time.")],
         "requirements": [
             "Inject sleep, the random source and the clock instead of patching time",
             "Cover zero failures, the last allowed failure and one failure too many",
             "Check the backoff sequence, the cap and the jitter bound",
             "Check that non-transient errors are not retried",
             "Check the bucket's burst, partial refill and capacity ceiling",
         ],
         "hint": "Pass `waits.append` as sleep, and `lambda: 1.0` as the random source so delays are the maximum.",
         "solution": EX_SOL},

        CALLOUT("scenario", "Retries that took the service down",
                "**Symptom.** A downstream API had a 30-second blip. Afterwards it stayed down for 20 minutes, flooded with requests.",
                "**Mechanism.** Every client retried immediately, in a tight loop, with no limit and no jitter. When the API came back, all of the queued retries hit it at the same instant, it overloaded again, and every client retried again: a retry storm.",
                "**Fix.** Exponential backoff with full jitter and a cap, a limit on attempts, retrying only connection errors, 429 and 5xx (honouring Retry-After), and a client-side token bucket so no single client can exceed its share. The tests in this lesson's exercise were added to the client library."),
    ],
    "takeaways": [
        "Decorators need **functools.wraps** to keep the wrapped function's identity.",
        "Retry **only transient errors**, with **exponential backoff, a cap, jitter and a limit**.",
        "A **token bucket** allows bursts up to its capacity and enforces an average rate.",
        "Measure intervals with **time.monotonic**; inject the clock to test.",
        "Bound every cache by **size and age**.",
        "Threads and asyncio speed up **waiting**; processes speed up **pure-Python CPU work**.",
        "**Write to a temp file and os.replace** for atomic updates; clean up in **finally** or a context manager.",
        "Hash large files **in chunks**, filter by size first, and **dry-run** destructive operations.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Which error should a retry decorator usually NOT retry?",
         "options": ["ConnectionError", "HTTP 400 Bad Request", "HTTP 503 Service Unavailable", "TimeoutError"], "answer": 1,
         "why": "A 400 means the request itself is wrong; sending it again gives the same answer. The others are often transient."},
        {"stem": "A token bucket has capacity 3 and refills 1 token per second. It has been idle for a minute. How many requests can pass at once?",
         "options": ["60", "3", "1", "0"], "answer": 1,
         "why": "Tokens refill only up to the capacity, so a long idle period still allows a burst of at most 3."},
        {"stem": "Four threads each run a pure-Python CPU loop on a standard CPython build. Compared with running them one after another, the total time is roughly?",
         "options": ["About a quarter of the time", "About the same as in turn", "About twice as long overall", "Unpredictable between runs"], "answer": 1,
         "why": "The GIL lets one thread execute Python bytecode at a time, so CPU-bound threads take turns. The measurement in this lesson shows it."},
        {"stem": "Why write to a temporary file and then os.replace it over the target?",
         "options": ["It is faster than writing in place", "No reader sees a half-written file", "It compresses the file as it writes", "It avoids needing write permission"], "answer": 1,
         "why": "os.replace swaps the name in one step, so the target is always either the complete old file or the complete new one, even if the writer crashes midway."},
    ]},
    "interview": {"title": "In an interview", "sub": "Engineering rounds look for failure modes, not just happy paths.", "questions": [
        {"level": "core", "q": "Implement a retry decorator. What would you make configurable?",
         "strong": "Exceptions, attempts, backoff base and cap, jitter, injectable sleep; functools.wraps.",
         "answer": [P("Which exceptions count as transient, the number of attempts, the base delay and cap for exponential backoff, and jitter. I would make sleep and the random source injectable for testing, preserve the function's metadata with functools.wraps, and re-raise the original error after the last attempt. Optionally a hook to log each retry.")]},
        {"level": "core", "q": "Threads, processes or asyncio for downloading 10,000 URLs?",
         "strong": "I/O-bound: asyncio or threads with a bound; processes add nothing.",
         "answer": [P("The work is waiting on the network, so asyncio (with an async HTTP client) or a thread pool both work; asyncio scales to more concurrent connections cheaply. Either way, bound concurrency (a semaphore or max_workers), set timeouts, rate-limit per host and collect errors per URL rather than letting one failure stop the batch.")]},
        {"level": "advanced", "q": "Design a rate limiter for an API used by many clients across several servers.",
         "strong": "Token bucket per client key in shared storage, atomic updates, 429 with Retry-After.",
         "answer": [P("A token bucket (or sliding-window counter) per API key, stored in shared state such as Redis so all servers agree, updated atomically (a Lua script or atomic increment with expiry). Return 429 with Retry-After when empty. Allow bursts via capacity, and consider separate limits per endpoint cost. Local in-process buckets are a cheap first line in front of the shared one.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/04_engineering/a4.2.js", "Reliability Tools")
