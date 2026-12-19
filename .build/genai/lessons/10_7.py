from mk import *
p = Patch("10.7")
p.code("A tracer, complete", "A tracer, complete (executed)", '''
import contextlib
import itertools


class Tracer:
    """Spans, nesting and timing in 25 lines. A real exporter ships these as JSON."""

    def __init__(self, clock):
        self.clock = clock  # () -> milliseconds; time.perf_counter()*1000 in prod
        self.spans = []  # flat list, parents identified by id
        self.stack = []

    @contextlib.contextmanager
    def span(self, name, kind, **attrs):
        rec = {"id": len(self.spans), "name": name, "kind": kind, "parent": self.stack[-1] if self.stack else None,
               "depth": len(self.stack), "attrs": attrs, "start": self.clock(), "status": "OK"}
        self.spans.append(rec)
        self.stack.append(rec["id"])
        try:
            yield rec  # rec["attrs"] is writable inside
        except Exception as exc:  # an error is an attribute of a span
            rec["status"] = "ERROR: %s" % type(exc).__name__
            raise
        finally:
            rec["end"] = self.clock()
            self.stack.pop()


ticks = itertools.count(0, 7)                             # a fake clock: every reading is 7 ms later
t = Tracer(lambda: next(ticks))
with t.span("chat_request", "SERVER", user="u-17"):
    with t.span("retrieve", "RETRIEVER", k=4) as r:
        r["attrs"]["hits"] = 4
    with t.span("llm", "LLM", model="chat-default") as s:
        s["attrs"]["tokens_in"] = 1842
    try:
        with t.span("tool:get_order", "TOOL"):
            raise TimeoutError
    except TimeoutError:
        pass
for s in t.spans:
    print(f"{'  ' * s['depth']}{s['name']:16} parent={s['parent']!s:5} {s['end'] - s['start']:3} ms  {s['status']:22} {s['attrs']}")
''', "The four lines that carry the design: parent from the stack, push, yield, pop. The demonstration uses a fake clock so the durations are readable.")
p.save()
