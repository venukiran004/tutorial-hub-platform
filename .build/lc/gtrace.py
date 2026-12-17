"""Record a real LangGraph execution as frames for the `state` step-through in assets/js/trace.js."""
import json

from langchain_core.messages import BaseMessage
from langgraph.types import Command, Interrupt


def txt(v, n=150):
    def f(x):
        if isinstance(x, BaseMessage):
            c = "; ".join(f"{t['name']}({', '.join(f'{k}={a!r}' for k, a in t['args'].items())})" for t in getattr(x, "tool_calls", []) or [])
            return f"{x.type}: " + " ".join(p for p in (str(x.content), "→ " + c if c else "") if p)
        if isinstance(x, Interrupt): return f(x.value)
        if hasattr(x, "model_dump"): return f(x.model_dump())
        if isinstance(x, dict): return "{" + ", ".join(f"{k}: {f(a)}" for k, a in x.items()) + "}"
        if isinstance(x, (list, tuple)): return "[" + ", ".join(f(a) for a in x) + "]"
        return str(x) if not isinstance(x, str) else x or '""'
    if v == "": return '""'
    s = f(v) if not (isinstance(v, list) and v and isinstance(v[0], BaseMessage)) else "\n".join(f(x) for x in v)
    return s if len(s) <= n else s[: n - 1] + "…"


def record(app, inputs, label="", notes=None, config=None, context=None, hide=(), width=150):
    """inputs: one input, or a list of them run one after the other on the same thread (a Command resumes)."""
    notes = notes or {}
    runs = inputs if isinstance(inputs, list) else [inputs]
    frames, prev, done = [], {}, []
    cfg = config or {"configurable": {"thread_id": "t"}}
    def rows(before, after, ups=None):
        keys = [k for k in {**before, **after} if k not in hide]
        return [[k, txt(before[k], width) if k in before else None, txt(after[k], width) if k in after else None,
                 txt(before.get(k), 10**6) != txt(after.get(k), 10**6)] for k in keys]
    for inp in runs:
        active, ups, step0 = [], {}, True
        first = "resume" if isinstance(inp, Command) else "input"
        kw = {"context": context} if context is not None else {}
        err = None
        try:
            for mode, e in app.stream(inp, cfg, stream_mode=["values", "tasks"], **kw):
                if mode == "tasks" and "input" in e:
                    active.append(e["name"])
                elif mode == "tasks":
                    ups.setdefault(e["name"], []).append(("error: " + str(e["error"])) if e.get("error") else ("pauses: " + txt(e["interrupts"][0]["value"] if isinstance(e["interrupts"][0], dict) else e["interrupts"][0], width)) if e.get("interrupts") else txt(e["result"], width))
                else:
                    vals = {k: v for k, v in e.items() if k != "__interrupt__"}
                    if not active:
                        frames.append({"label": first, "active": ["__start__"] if first == "input" else [], "done": list(done), "ups": [], "rows": rows(prev, vals)})
                    else:
                        frames.append({"label": " + ".join(dict.fromkeys(active)), "active": list(dict.fromkeys(active)), "done": list(done), "ups": [[n, u] for n, us in ups.items() for u in us], "rows": rows(prev, vals)})
                        done += [a for a in active if a not in done]
                    prev, active, ups = vals, [], {}
        except Exception as x:
            err = f"{type(x).__name__}: {str(x)[:140]}"
        if active or err:
            frames.append({"label": " + ".join(dict.fromkeys(active)) or "stopped", "active": list(dict.fromkeys(active)), "done": list(done), "ups": [[n, u] for n, us in ups.items() for u in us] + ([["raises", err]] if err else []), "rows": rows(prev, prev), "stop": True})
    last = not frames[-1].get("stop")
    for i, f in enumerate(frames):
        nx = frames[i + 1]["active"] if i + 1 < len(frames) else (["__end__"] if last else [])
        f["next"] = nx
        f["note"] = notes.get(i, notes.get(f["label"], ""))
    return {"label": label, "frames": frames}


def layout(app, pos=None, w=640):
    """Nodes in layers by distance from the start; pos overrides {name: (x, y)}."""
    g = app.get_graph()
    nodes, edges = list(g.nodes), [(e.source, e.target, e.data if isinstance(e.data, str) else None, bool(e.conditional)) for e in g.edges]
    depth = {"__start__": 0}
    q = ["__start__"]
    while q:
        a = q.pop(0)
        for s, t, *_ in edges:
            if s == a and t not in depth:
                depth[t] = depth[a] + 1; q.append(t)
    for n in nodes: depth.setdefault(n, 1)
    if "__end__" in depth: depth["__end__"] = max([d for n, d in depth.items() if n != "__end__"] + [0]) + 1
    layers = {}
    for n in nodes: layers.setdefault(depth[n], []).append(n)
    L, H = max(layers), max(len(v) for v in layers.values())
    h = max(110, H * 62 + 20)
    out = []
    for d, ns in layers.items():
        for i, n in enumerate(ns):
            x, y = 45 + d * (w - 90) / max(L, 1), (i + 1) * h / (len(ns) + 1)
            if pos and n in pos: x, y = pos[n]
            out.append({"id": n, "x": round(x), "y": round(y), "label": {"__start__": "START", "__end__": "END"}.get(n, n)})
    return {"nodes": out, "edges": [[s, t, lab if lab not in (t, None) else "", c] for s, t, lab, c in edges], "width": w, "height": round(max(h, max(n["y"] for n in out) + 40))}


def dump(app, *runs, pos=None, w=640):
    print(json.dumps({"graph": layout(app, pos, w), "runs": list(runs)}, ensure_ascii=False))
