"""new.py batch.txt [id ...]: builds complete lessons from a compact text format (see README.md). Programs are executed, like in mk.py."""
import json
import os
import re
import sys
from pathlib import Path

from mk import COURSE, CALLOUT, Cells, DIAGRAM, EX, H2, H3, IQ, N, P, Q, STATE, TABLE, TRACE, UL, emit, lesson
import lessonkit  # noqa: E402  (mk.py puts its folder on the path)

cut = lambda s, sep=";;": [x.strip() for x in s.split(sep) if x.strip()]


def build(head, text):
    id_, folder, title = cut(head, "|")
    C, top, meta, quiz, ivs, todo, ex, n, d = Cells(), [], {}, [], [], [], None, 0, 0
    blocks = top                                 # where the next block goes: the lesson, or an open drill
    for m in re.finditer(r"```(\w+) ?(.*)\n([\s\S]*?)\n```|((?:(?!```).+\n?)+)", text):
        if m[1]:
            kind, arg, src = m[1], cut(m[2], "|"), m[3]
            cap = arg[1] if len(arg) > 1 else None
            if kind == "run":
                blocks.append(C.code(arg[0] + " (executed)", src, cap))
            elif kind == "hidden":
                C.hidden(src)
            elif kind == "show":
                if (lang := arg[2] if len(arg) > 2 else "python") == "python":
                    compile(src, arg[0], "exec", flags=0x2000)
                blocks.append({"t": "code", "lang": lang, "title": arg[0], "code": src, **({"caption": cap} if cap else {})})
            elif kind == "trace":                                 # the program prints the whole trace: {"kind": ..., "frames": [...], ...}
                C.data(f"d{len(todo)}", src)
                blocks.append(None)
                todo.append((blocks, len(blocks) - 1, kind, f"d{len(todo)}", arg))
            elif kind in ("state", "grid"):
                C.data(f"d{len(todo)}", "import gtrace\nfrom gtrace import record, dump\n" + src if kind == "state" else src)
                blocks.append(None)
                todo.append((blocks, len(blocks) - 1, kind, f"d{len(todo)}", arg))
            elif kind == "sol":
                ex["sol"] = C.solution(arg[0], src, [])
                blocks.append(ex)
            continue
        for part in re.split(r"\n\s*\n", m[4].strip()):
            lines = part.strip().split("\n")
            if not lines[0]:
                continue
            first = lines[0]
            if first.startswith("%% "):                       # %% level | kind | question: opens a drill
                d += 1
                lv, kind, q = (x.strip() for x in first[3:].split("|", 2))
                drill = {"t": "drill", "n": f"{d:02}", "q": q, "level": lv, "kind": "", "terms": cut(kind, ","), "body": []}
                top.append(drill)
                blocks = drill["body"]
                continue
            if first == "%sol":                               # what came before stays visible as the task
                drill["prompt"], drill["body"] = drill["body"], []
                blocks = drill["body"]
                continue
            if (k := {"F": "Likely follow-up", "W": "Common wrong answer", "S": "Scenario"}.get(first[:1])) and first[1:3] == ": ":
                for l in lines:
                    a, _, b = l[3:].partition(" => ")
                    blocks.append(P(f"**{ {'F': 'Likely follow-up', 'W': 'Common wrong answer', 'S': 'Scenario'}[l[0]]}:** " + (f"*{a}* {b}" if b else a)))
                continue
            if first.startswith("@KIT"):                         # @KIT or @KIT file.py: the helper file the programs import
                kit = first[5:].strip() or os.environ.get("KIT", "fake.py")
                src = next(d / kit for d in (Path(__file__).parent, Path(__file__).parents[1] / COURSE) if (d / kit).exists())
                blocks.append({"t": "code", "lang": "python", "title": kit, "code": src.read_text(encoding="utf8").strip(), "caption": "Save this file. Every program of the course imports it."})
                continue
            if first.startswith("@json "):                    # any diagram block, as JSON on one line
                for l in lines:
                    b = json.loads(l[6:]); b.setdefault("t", "diagram"); blocks.append(b)
                continue
            if first.startswith("@"):
                for l in lines:
                    k, _, v = l.partition(" ")
                    k = k[1:]
                    if k == "flow":
                        t, c, nodes, edges = [x.strip() for x in v.split("|")]
                        ns = [N(*[y or None for y in x.split(":")]) for x in cut(nodes, ";")]
                        es = [[y.strip() for y in re.split(r">|:", x)] for x in cut(edges, ",")]
                        order = [x["id"] for x in ns]
                        plain = len(ns) <= 5 and all(order.index(e[1]) == order.index(e[0]) + 1 for e in es)
                        blocks.append(DIAGRAM("flow", t, c, nodes=ns, edges=es, **({} if plain else {"layout": "graph"})))
                    elif k == "layers":
                        t, c, items = [x.strip() for x in v.split("|")]
                        blocks.append(DIAGRAM("layers", t, c, items=[dict(zip(("label", "sub", "tone"), x.split(":"))) for x in cut(items, ";")]))
                    elif k == "ladder":
                        t, *rungs = cut(v, " | ")
                        blocks.append({"t": "ladder", "lang": "python", "title": t, "rungs": [dict(zip(("level", "label", "why", "code", "note"), (y.replace("\\n", "\n") for y in cut(r)))) for r in rungs]})
                    elif k == "ex":
                        t, diff, mins = cut(v, "|")
                        ex = {"title": t, "difficulty": diff, "minutes": int(mins), "notes": []}
                    elif k == "note":
                        ex["notes"].append(v)
                    elif ex and k in ("body", "req", "hint"):
                        ex[k] = v
                    else:
                        meta[k] = v
            elif first.startswith("## "):
                n, blocks = n + 1, top
                t, *sub = cut(first[3:], "|")
                blocks.append(H2(f"{n:02}", re.sub(r"\W+", "-", t.lower()).strip("-")[:28], t, sub[0] if sub else None))
            elif first.startswith("### "):
                blocks.append(H3(first[4:]))
            elif first.startswith("- "):
                blocks.append(UL(*[l[2:] for l in lines]))
            elif first.startswith("|"):
                rows = [[c.strip().replace("\0", "|") for c in l.replace("\\|", "\0").strip("|").split("|")] for l in lines]
                assert len({len(r) for r in rows}) == 1, (id_, first)
                blocks.append(TABLE(rows[0], rows[1:]))
            elif first.startswith("!"):
                k, _, rest = " ".join(lines)[1:].partition(" ")
                t, _, body = rest.partition(": ")
                blocks.append(CALLOUT(k, t, *cut(body, " // ")))
            elif first.startswith("Q: "):
                for l in lines:
                    qa, why = l[3:].split(" => ")
                    stem, *opts = cut(qa)
                    a = next(i for i, o in enumerate(opts) if o.startswith("*"))
                    quiz.append(Q(stem, [o.lstrip("*") for o in opts], a, why.strip()))
            elif first.startswith("I: "):
                for l in lines:
                    qa, ans = l[3:].split(" => ")
                    ivs.append(IQ(*cut(qa, "|"), *cut(ans, " // ")))
            else:
                blocks.append(P(" ".join(lines)))
    C.run()
    for where, i, kind, name, arg in todo:
        if kind == "trace":
            d = dict(C[name]); where[i] = TRACE(d.pop("kind"), arg[0], arg[1], d.pop("frames"), **d); continue
        where[i] = STATE(arg[0], arg[1], C[name], arg[2] if len(arg) > 2 else None) if kind == "state" else TRACE("grid", arg[0], arg[1], C[name])
    blocks = top
    for i, b in enumerate(blocks):
        if isinstance(b, dict) and "sol" in b:
            b["sol"]["notes"] = [P(x) for x in b["notes"]]
            blocks[i] = EX(b["title"], b["difficulty"], b["minutes"], cut(b["body"], " // "), cut(b["req"]), b["hint"], b["sol"])
    if id_[0] in "ip":                                   # interview and practice lessons consist of drills
        for q in quiz:
            o, a = [len(x) for x in q["options"]], q["answer"]
            if o[a] == max(o) and o.count(o[a]) == 1:
                print("QUIZ LENGTH", o, q["stem"][:70])
        L = {"id": id_, "lede": meta["lede"], "objectives": cut(meta["obj"]), "prerequisites": cut(meta.get("pre", ""), ","), "blocks": blocks, "takeaways": cut(meta.get("take", "")),
             "quiz": {"title": "Check yourself", "sub": meta.get("sub", ""), "questions": quiz} if quiz else None, "interview": None}
        lessonkit.check = lambda *_, **__: None
        emit(L, f"courses/{COURSE}/lessons/{folder}/{id_}.js", title)
        return
    L = lesson(id_, lede=meta["lede"], objectives=cut(meta["obj"]), prerequisites=cut(meta.get("pre", ""), ","), blocks=blocks, takeaways=cut(meta["take"]), quiz=quiz, interview=ivs,
               interview_sub=meta.get("sub", "Say what can go wrong, and what your design does about it."))
    emit(L, f"courses/{COURSE}/lessons/{folder}/{id_}.js", title)


if __name__ == "__main__":
    parts = re.split(r"^#### (.+)\n", Path(sys.argv[1]).read_text(encoding="utf8"), flags=re.M)
    for head, body in zip(parts[1::2], parts[2::2]):
        if len(sys.argv) < 3 or cut(head, "|")[0] in sys.argv[2:]:
            print("=== NEW", head)
            try:
                build(head, body)
            except SystemExit as e:
                print("FAILED", e)
