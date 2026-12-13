/* ============================================================================
   INTERVIEW: CRAFT & TOOLING i5.2 — Modern Features
   ----------------------------------------------------------------------------
   Theory interview questions: the ones you answer out loud. Anything that
   asks for a program lives in the Coding Practice course instead.
   ========================================================================= */
EC.receiveLesson({
 "id": "i5.2",
 "lede": "**30 interview questions on modern features**, with the answers folded away. Say your answer out loud first — recognising an answer and being able to give one are different skills, and only the second survives a follow-up.",
 "objectives": [
  "Answer 30 questions on modern features without prompting",
  "State the trade-off behind each answer, not only the definition",
  "Recognise the follow-up each question is setting up",
  "Notice which answers you can recognise but not produce"
 ],
 "prerequisites": [],
 "blocks": [

    {"kind": "timeline", "title": "What each version added", "caption": "Interviewers ask this to find out whether you have kept up. The two that change how you *write* code are the **walrus operator** (3.8) and **structural pattern matching** (3.10); the rest mostly change what you can express in a type — built-in generics in 3.9, `X | Y` unions in 3.10, the `type` alias syntax in 3.12. 3.11 added `ExceptionGroup` and `tomllib`, and 3.13 added free-threading as a build option.", "span": 14, "tick": 2, "unit": "Python 3.x", "lanes": [{"label": "f-strings", "bars": [[6, 14, "3.6", "good"]]}, {"label": "dataclasses", "bars": [[7, 14, "3.7", "good"]]}, {"label": "walrus :=", "bars": [[8, 14, "3.8", "accent"]]}, {"label": "dict | merge", "bars": [[9, 14, "3.9", "accent"]]}, {"label": "match / case", "bars": [[10, 14, "3.10", "violet"]]}, {"label": "ExceptionGroup", "bars": [[11, 14, "3.11", "teal"]]}, {"label": "type aliases", "bars": [[12, 14, "3.12", "warn"]]}], "t": "diagram", "id": "dg-i5_2-top-0"},























  {
   "t": "callout",
   "kind": "note",
   "title": "How to use this set",
   "body": [
    {
     "t": "ul",
     "items": [
      "**Answer out loud before revealing.** An answer you can only recognise is one you cannot give under pressure.",
      "**Say the trade-off, not just the definition.** Interviewers are listening for judgement, and the follow-up is where it shows.",
      "Coding problems live in the **Coding Practice** course — these are the ones you answer in conversation."
     ]
    }
   ]
  },
  {
   "t": "drill",
   "n": "1",
   "level": "intermediate",
   "q": "What is the walrus operator and when should you use it?",
   "terms": [
    "Answer",
    "assignment expression",
    "test",
    "capture",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "The walrus operator `:=` (PEP 572, Python 3.8) is an **assignment expression** — it assigns *and* returns a value inside a larger expression. Use it when you must both **test** and **capture** the same value."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "import re\ntexts = [\"error: disk full\", \"info: ok\", \"error: timeout\"]\n\n# search once, filter AND capture in a single pass\nerrors = [m.group() for t in texts if (m := re.search(r\"error: \\w+\", t))]\nprint(errors)   # ['error: disk', 'error: timeout']\n\n# common loop idiom\n# while (line := input()) != \"quit\": ...",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** It removes redundant computation in `while`/`if`/comprehensions. Don't overuse it for cosmetic line-saving. It can't be a standalone statement — `x := 5` is a `SyntaxError`."
    }
   ]
  },
  {
   "t": "drill",
   "n": "2",
   "level": "intermediate",
   "q": "What is structural pattern matching and how does it differ from a C/Java `switch`?",
   "terms": [
    "Answer",
    "structural",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`match`/`case` (PEP 634, 3.10) is **structural** — it inspects the *shape* of data, not just a scalar value. A `switch` only compares one value; `match` can destructure sequences, mappings, and objects, bind variables, and apply guards."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "def handle(event):\n    match event:\n        case {\"type\": \"click\", \"x\": x, \"y\": y}:\n            return f\"click {x},{y}\"\n        case [\"go\", direction, *rest]:\n            return f\"go {direction} {rest}\"\n        case _:\n            return \"other\"",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** It excels at dispatching on data shape (API payloads, AST nodes, config dicts) where an `if`/`elif` chain with manual unpacking would be verbose."
    }
   ]
  },
  {
   "t": "drill",
   "n": "3",
   "level": "intermediate",
   "q": "In `match`/`case`, what is the difference between a capture pattern and a value pattern?",
   "terms": [
    "Answer",
    "bare name",
    "dotted name",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "A **bare name** is a *capture* — it always matches and binds the value. To compare against a constant, use a **dotted name** or a literal; a bare name will silently shadow it."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from enum import Enum\nclass Color(Enum): RED = 1; GREEN = 2\n\ndef f(c, RED=Color.RED):\n    match c:\n        case Color.RED:   # value pattern (dotted) — compares\n            return \"red\"\n        case other:       # capture — matches ANYTHING, binds 'other'\n            return f\"got {other}\"",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** `case RED:` (bare) matches everything and binds `RED`. Followed by another case it is a compile-time `SyntaxError` (\"makes remaining patterns unreachable\"); as the last case it is a silent catch-all — the classic bug. Use `Color.RED` or string/number literals for constants."
    }
   ]
  },
  {
   "t": "drill",
   "n": "4",
   "level": "intermediate",
   "q": "How do mapping patterns and sequence patterns differ in match semantics?",
   "terms": [
    "Answer",
    "Mapping patterns",
    "subset",
    "Sequence patterns",
    "whole length",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ul",
     "items": [
      "**Mapping patterns** match a **subset:** `case {\"type\": \"click\"}` matches any dict containing that key; extra keys are ignored.",
      "**Sequence patterns** match the **whole length** unless you use a star: `case [a, b]` requires exactly two items; `case [a, *rest]` captures the remainder."
     ]
    },
    {
     "t": "code",
     "lang": "python",
     "code": "match {\"type\": \"click\", \"extra\": 1}:\n    case {\"type\": \"click\"}: print(\"matched\")   # matched (extra ignored)\n\nmatch [1, 2, 3]:\n    case [a, b]: print(\"no\")        # does NOT match (length 3 != 2)\n    case [a, *rest]: print(rest)    # [2, 3]",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Strings are *not* treated as sequences in pattern matching, which avoids accidental character-by-character matches."
    }
   ]
  },
  {
   "t": "drill",
   "n": "5",
   "level": "intermediate",
   "q": "What changed about context managers in Python 3.10?",
   "terms": [
    "Answer",
    "parenthesized",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "The new PEG parser allows **parenthesized** multi-line `with` statements, removing the need for backslash continuations."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "with (\n    open(\"a.txt\") as a,\n    open(\"b.txt\") as b,\n    open(\"c.txt\", \"w\") as c,\n):\n    c.write(a.read() + b.read())",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Purely syntactic — runtime behaviour is unchanged, but multi-resource blocks are far cleaner."
    }
   ]
  },
  {
   "t": "drill",
   "n": "6",
   "level": "advanced",
   "q": "Explain `ExceptionGroup` and `except*`. When do you need them?",
   "terms": [
    "Answer",
    "Production use",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`ExceptionGroup` (PEP 654, 3.11) bundles multiple exceptions raised concurrently; `except*` catches a specific type from the group while letting the rest propagate."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "try:\n    raise ExceptionGroup(\"errs\", [ValueError(\"v\"), TypeError(\"t\")])\nexcept* ValueError as eg:\n    print(\"values:\", [str(e) for e in eg.exceptions])\nexcept* TypeError as eg:\n    print(\"types:\", [str(e) for e in eg.exceptions])",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Production use:** an inference server running models via `TaskGroup` — if some fail with `TimeoutError` and others with `ValueError`, handle each kind independently without losing information."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** You cannot mix `except` and `except*` in the same `try`. Each `except*` matches a subset; unmatched exceptions re-raise as a residual group."
    }
   ]
  },
  {
   "t": "drill",
   "n": "7",
   "level": "advanced",
   "q": "How does `asyncio.TaskGroup` improve on `asyncio.gather()`?",
   "terms": [
    "Answer",
    "Key takeaway",
    "structured concurrency"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "table",
     "head": [
      "",
      "`gather()`",
      "`TaskGroup`"
     ],
     "rows": [
      [
       "Errors",
       "`return_exceptions=True` silently returns them",
       "raises `ExceptionGroup`"
      ],
      [
       "Cancellation",
       "manual",
       "auto-cancels siblings on first failure"
      ],
      [
       "Lifetime",
       "tasks can outlive the caller",
       "bound to the `async with` block"
      ]
     ]
    },
    {
     "t": "code",
     "lang": "python",
     "code": "async def main():\n    async with asyncio.TaskGroup() as tg:\n        a = tg.create_task(work1())\n        b = tg.create_task(work2())\n    return a.result(), b.result()   # all done here",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** `TaskGroup` gives **structured concurrency** — no leaked \"fire and forget\" tasks, no swallowed errors. `gather()` remains useful when you genuinely want all results regardless of failures."
    }
   ]
  },
  {
   "t": "drill",
   "n": "8",
   "level": "intermediate",
   "q": "What is `tomllib` and what is its main limitation?",
   "terms": [
    "Answer",
    "read-only",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`tomllib` (PEP 680, 3.11) is a **read-only** TOML parser in the standard library — no third-party dependency needed for reading `pyproject.toml` or config files."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "import tomllib\ncfg = tomllib.loads('name = \"app\"\\nversion = 1')\nprint(cfg)   # {'name': 'app', 'version': 1}\n# files must be opened in BINARY mode: open(path, \"rb\")",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** It cannot *write* TOML — use `tomli-w` for that. Input to `load()` must be bytes, not text."
    }
   ]
  },
  {
   "t": "drill",
   "n": "9",
   "level": "intermediate",
   "q": "What problem does `typing.Self` solve?",
   "terms": [
    "Answer",
    "including through inheritance",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`Self` (PEP 673, 3.11) annotates methods that return the current instance, so fluent/builder APIs type-check correctly **including through inheritance** — without the old `TypeVar(\"T\", bound=...)` workaround."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from typing import Self\nclass Builder:\n    def add(self, x) -> Self: ...; return self\nclass Sub(Builder):\n    def extra(self) -> Self: ...; return self\n# Sub().add(1).extra()  — type checker keeps it as Sub",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Before `Self`, returning `self` in a base class made the type \"stick\" to the base, hiding subclass methods after chaining."
    }
   ]
  },
  {
   "t": "drill",
   "n": "10",
   "level": "intermediate",
   "q": "What is `StrEnum` and why prefer it over a plain `Enum` of strings?",
   "terms": [
    "Answer",
    "are",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`StrEnum` (3.11) members **are** real strings (`isinstance(x, str)` is `True`), so you skip `.value` and get free comparison/serialization, while still getting validation on construction."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from enum import StrEnum\nclass Env(StrEnum): DEV = \"dev\"; PROD = \"prod\"\nprint(Env.PROD == \"prod\")   # True\nprint(Env(\"dev\"))           # dev\n# Env(\"stage\")              # ValueError",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Cleaner than `Enum` for config/string values that flow into JSON, TOML, or string comparisons."
    }
   ]
  },
  {
   "t": "drill",
   "n": "11",
   "level": "advanced",
   "q": "How do the Python 3.11 speedups work, and what code benefits most?",
   "terms": [
    "Answer",
    "Specialising Adaptive Interpreter",
    "Quickening",
    "Inline caching",
    "Zero-cost exceptions",
    "Benefits most"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "The **Specialising Adaptive Interpreter** (Shannon Plan): 1. **Quickening** — bytecode is rewritten into type-specialised forms after a few runs. 2. **Inline caching** — attribute/method lookups cache type + offset. 3. **Zero-cost exceptions** — `try`/`except` is free when nothing raises. 4. **Cheaper frames & frozen stdlib imports** — faster calls and startup."
    },
    {
     "t": "p",
     "text": "**Benefits most:** tight numeric loops, attribute-heavy OOP, call-heavy code, code wrapped in `try`/`except`. **Doesn't help:** I/O-bound code, time already spent inside C extensions (NumPy)."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** ~25% average speedup with **no code changes**."
    }
   ]
  },
  {
   "t": "drill",
   "n": "12",
   "level": "intermediate",
   "q": "What restrictions on f-strings did Python 3.12 remove?",
   "terms": [
    "Answer",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "PEP 701 reparsed f-strings with the real grammar, allowing: - Reusing the same quote type inside the expression: `f\"{\"x\" + y}\"` - Backslashes inside expressions: `f\"{s.split(\"\\t\")}\"` - Multi-line expressions and comments - Arbitrarily deep nesting"
    },
    {
     "t": "code",
     "lang": "python",
     "code": "print(f\"{\", \".join(f\"[{x}]\" for x in [1, 2])}\")   # [1], [2]",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** All the old \"can't use the same quotes / no backslash\" workarounds are gone in 3.12+."
    }
   ]
  },
  {
   "t": "drill",
   "n": "13",
   "level": "advanced",
   "q": "Explain the `type` statement (PEP 695). Why is lazy evaluation important?",
   "terms": [
    "Answer",
    "lazily",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "The `type` statement (3.12) replaces `TypeAlias` and supports generics inline:"
    },
    {
     "t": "code",
     "lang": "python",
     "code": "type Vector = list[float]\ntype Cache[K, V] = dict[K, V]",
     "numbered": false
    },
    {
     "t": "p",
     "text": "It evaluates its right-hand side **lazily**, so forward references work without string quotes:"
    },
    {
     "t": "code",
     "lang": "python",
     "code": "type Tree = list[Tree]   # self-reference, no quotes needed",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Zero imports, native generic aliases, and lazy evaluation that sidesteps forward-reference headaches."
    }
   ]
  },
  {
   "t": "drill",
   "n": "14",
   "level": "advanced",
   "q": "What is the new generic class/function syntax in 3.12 and how does it compare to `TypeVar`?",
   "terms": [
    "Answer",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "PEP 695 lets you declare type parameters in brackets, scoped to the class/function — no module-level `TypeVar`:"
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class Stack[T]:\n    def push(self, x: T) -> None: ...\ndef first[T](xs: list[T]) -> T: return xs[0]\ndef mean[T: (int, float)](xs: list[T]) -> float: ...   # constrained",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Less boilerplate, no risk of accidentally sharing a `TypeVar` across unrelated definitions, and clearer scoping."
    }
   ]
  },
  {
   "t": "drill",
   "n": "15",
   "level": "intermediate",
   "q": "What does the `@override` decorator do?",
   "terms": [
    "Answer",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`@override` (PEP 698, 3.12) marks a method as overriding a base-class method. A type checker errors if no matching base method exists — catching typos and signature drift at check time, not runtime."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from typing import override\nclass Base:\n    def predict(self): ...\nclass Sub(Base):\n    @override\n    def predct(self): ...   # ERROR: doesn't override anything",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** It's a *static* safety net for inheritance-heavy code; it has no runtime effect."
    }
   ]
  },
  {
   "t": "drill",
   "n": "16",
   "level": "expert",
   "q": "What is the per-interpreter GIL (PEP 684) and how does it differ from multiprocessing?",
   "terms": [
    "Answer",
    "separate GIL",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "Sub-interpreters can each own a **separate GIL**, enabling true parallelism inside one process. The C API landed in 3.12; the Python API, `concurrent.interpreters`, arrived in 3.14."
    },
    {
     "t": "table",
     "head": [
      "",
      "multiprocessing",
      "per-interpreter GIL"
     ],
     "rows": [
      [
       "Memory",
       "separate address space",
       "shared process memory"
      ],
      [
       "Startup",
       "high",
       "low"
      ],
      [
       "Data sharing",
       "pickle/pipes",
       "queues, with most objects copied"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Lower startup cost and cheaper data sharing than processes, and a stepping stone toward no-GIL CPython."
    }
   ]
  },
  {
   "t": "drill",
   "n": "17",
   "level": "expert",
   "q": "Explain free-threaded (no-GIL) Python in 3.13. What are the trade-offs?",
   "terms": [
    "Answer",
    "experimental",
    "How it works",
    "biased reference counting",
    "Trade-offs",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "PEP 703 ships an **experimental** build (`python3.13t`) without the GIL, so CPU-bound pure-Python threads run truly in parallel."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "import sys\nprint(sys._is_gil_enabled())   # False on the 't' build",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**How it works:** reference counting switches to atomic operations, with a **biased reference counting** scheme that minimises overhead for single-threaded objects; garbage collection is redesigned for thread safety."
    },
    {
     "t": "p",
     "text": "**Trade-offs:** a single-threaded cost from atomic refcounting (roughly 5–10% by 3.14, larger in 3.13); many C extensions aren't thread-safe yet. `PYTHON_GIL=1` restores the GIL."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Long term it removes the need for `multiprocessing` in CPU-bound workloads, but it is opt-in: experimental in 3.13, and a supported, still optional build from 3.14 (PEP 779)."
    }
   ]
  },
  {
   "t": "drill",
   "n": "18",
   "level": "expert",
   "q": "What is the copy-and-patch JIT in 3.13? How does it differ from PyPy's JIT?",
   "terms": [
    "Answer",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "It stitches together pre-compiled machine-code templates (\"stencils\") at runtime, adding a JIT tier above the specialising interpreter."
    },
    {
     "t": "table",
     "head": [
      "",
      "CPython 3.13 JIT",
      "PyPy JIT"
     ],
     "rows": [
      [
       "Compile speed",
       "very fast",
       "slow (trace + optimise)"
      ],
      [
       "Code quality",
       "moderate",
       "high"
      ],
      [
       "Warmup",
       "minimal",
       "significant"
      ],
      [
       "C-API compat",
       "full",
       "limited"
      ]
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Modest gains in 3.13 (0–9%), off by default (`PYTHON_JIT=1`); it's a foundation for bigger 3.14+ optimisations."
    }
   ]
  },
  {
   "t": "drill",
   "n": "19",
   "level": "intermediate",
   "q": "Which modules were removed in 3.13 and how do you migrate off the common ones?",
   "terms": [
    "Answer",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "PEP 594 removed 19 \"dead battery\" modules. The high-impact ones: - `imghdr` → use Pillow / `filetype`, or check magic bytes. - `telnetlib` → `paramiko` / sockets; `cgi`/`cgitb` → a real web framework. (`distutils` went earlier, in 3.12, under PEP 632.)"
    },
    {
     "t": "code",
     "lang": "python",
     "code": "# imghdr replacement\ndef kind(path):\n    h = open(path, \"rb\").read(8)\n    return \"png\" if h.startswith(b\"\\x89PNG\") else \"jpeg\" if h[:2] == b\"\\xff\\xd8\" else None",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Audit imports *before* upgrading — a removed module fails at import, often in a dependency you did not write."
    }
   ]
  },
  {
   "t": "drill",
   "n": "20",
   "level": "advanced",
   "q": "You maintain a 3.10 codebase and must reach 3.13. What's your migration strategy?",
   "terms": [
    "Answer",
    "Incremental hops",
    "Per hop",
    "Compatibility",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "ol",
     "items": [
      "**Incremental hops:** 3.10 → 3.11 → 3.12 → 3.13, not a single jump.",
      "**Per hop:** 3.11: low risk, free ~25% speedup; adopt `TaskGroup`, `StrEnum`. - 3.12: migrate `TypeAlias` → `type`; drop `distutils`. - 3.13: audit removed modules (PEP 594); test all C extensions; keep free-threaded mode out of prod.",
      "**CI:** test current + next version; pin `requires-python`.",
      "**Compatibility:** use `sys.version_info` guards or `typing_extensions` to backport new typing features."
     ]
    },
    {
     "t": "p",
     "text": "**Key takeaway:** The risk concentrates at the 3.12→3.13 hop (module removals, C-extension thread-safety) — front-load that testing.\n**Follow-up the interviewer will ask today:** 3.10 reached end of life in October 2026, so the real target is 3.14 (or 3.15). The extra 3.13→3.14 hop brings lazy annotations (PEP 649: code that reads `__annotations__` directly or relies on eager evaluation can change), `forkserver` as the Linux default start method for `multiprocessing` (unpicklable targets and missing `__main__` guards now fail on Linux too), and `SyntaxWarning` for `return`/`break`/`continue` in `finally` (PEP 765)."
    }
   ]
  },
  {
   "t": "drill",
   "n": "21",
   "level": "advanced",
   "q": "Did the walrus operator's scope change in 3.12?",
   "terms": [
    "Answer",
    "inside a comprehension",
    "enclosing",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "No. A walrus assignment **inside a comprehension** has bound in the **enclosing** scope since it was introduced in 3.8 (PEP 572), on purpose. What changed in 3.12 is comprehension inlining (PEP 709), which is invisible to this behaviour."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "# Since 3.8: 'last' is visible after the comprehension\nresult = [last := x * 2 for x in range(5)]\nprint(last)   # 8",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** The loop variable stays private to the comprehension; the walrus target does not, and that is by design."
    }
   ]
  },
  {
   "t": "drill",
   "n": "22",
   "level": "advanced",
   "q": "What is `ParamSpec` and what problem does it solve?",
   "terms": [
    "Answer",
    "preserve",
    "k: P.kwargs) -> R: return f(a",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`ParamSpec` (PEP 612, 3.10) captures a callable's full parameter list so a decorator can **preserve** the wrapped function's signature for type checkers — previously impossible."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from typing import ParamSpec, TypeVar, Callable\nP = ParamSpec(\"P\"); R = TypeVar(\"R\")\ndef deco(f: Callable[P, R]) -> Callable[P, R]:\n    def w(*a: P.args, **k: P.kwargs) -> R: return f(*a, **k)\n    return w",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Without `ParamSpec`, decorated functions lost their typed signature (`(*args, **kwargs)`), breaking autocomplete and type safety."
    }
   ]
  },
  {
   "t": "drill",
   "n": "23",
   "level": "expert",
   "q": "What is `TypeVarTuple` used for?",
   "terms": [
    "Answer",
    "variadic generics",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`TypeVarTuple` (PEP 646, 3.11) enables **variadic generics** — generics parameterised by an arbitrary number of types, the basis for shape-typed tensors/arrays."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from typing import TypeVarTuple, Generic, Unpack\nTs = TypeVarTuple(\"Ts\")\nclass Array(Generic[Unpack[Ts]]):\n    def __init__(self, *shape: Unpack[Ts]): self.shape = shape\na: Array[int, int] = Array(28, 28)",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** It lets the type system express and check dimensionality — powering libraries like `jaxtyping`."
    }
   ]
  },
  {
   "t": "drill",
   "n": "24",
   "level": "intermediate",
   "q": "How did tracebacks improve in 3.11, and why does it matter?",
   "terms": [
    "Answer",
    "fine-grained error locations",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "3.11 added **fine-grained error locations** — carets underline the exact failing sub-expression, not just the line."
    },
    {
     "t": "code",
     "lang": "text",
     "code": "result = a[\"x\"][\"y\"] / total\n         ~~~~~~~^^^^\nKeyError: 'y'",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** In deeply nested data access or chained method calls, it immediately pinpoints which part failed, cutting debugging time substantially."
    }
   ]
  },
  {
   "t": "drill",
   "n": "25",
   "level": "advanced",
   "q": "What are template strings (t-strings) in Python 3.14, and why are they safer than f-strings for SQL or HTML?",
   "terms": [
    "Answer",
    "Template",
    "Interpolation",
    "consumer decides",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "A `t\"...\"` literal (PEP 750) evaluates its expressions exactly like an f-string but returns a `string.templatelib.Template` instead of a `str`. The template keeps the literal parts and the `Interpolation` values separate, so the code that receives it can parameterise SQL, escape HTML or quote shell arguments per value."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from string.templatelib import Interpolation\n\nuser_id = \"1 OR 1=1\"\nquery = t\"SELECT * FROM users WHERE id = {user_id}\"\n\nsql = \"\".join(\"%s\" if isinstance(p, Interpolation) else p for p in query)\nprint(sql, query.values)   # SELECT * FROM users WHERE id = %s ('1 OR 1=1',)",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Follow-up trap:** a `Template` is not a `str` and does not render itself; conversions like `!r` and specs like `:>8` are stored on the `Interpolation`, not applied. Safety comes from the consumer, so joining the parts by hand recreates the f-string bug."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** f-strings decide how to join immediately; t-strings hand that decision to code that still knows which parts were data."
    }
   ]
  },
  {
   "t": "drill",
   "n": "26",
   "level": "advanced",
   "q": "How did Python 3.14 change the evaluation of annotations (PEP 649), and what happens to `from __future__ import annotations`?",
   "terms": [
    "Answer",
    "lazy",
    "annotationlib",
    "Format.STRING",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "Annotations are no longer evaluated when the function or class is defined. The compiler stores a small function that computes them, and they are evaluated on first access, so a forward reference to a class defined later no longer raises `NameError`. The new `annotationlib` module can fetch them as values, as forward references, or as strings."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "import annotationlib\n\ndef f(x: Later) -> None: ...     # no NameError on 3.14, no __future__ import\n\nclass Later: ...\n\nprint(annotationlib.get_annotations(f, format=annotationlib.Format.STRING))\n# {'x': 'Later', 'return': 'None'}",
     "numbered": false
    },
    {
     "t": "p",
     "text": "`from __future__ import annotations` still works and still turns annotations into strings. Keep it while you support 3.13 or earlier; on a 3.14+ floor it is no longer needed for forward references."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** 3.14 made annotations lazy by default; code that reads `__annotations__` directly should move to `annotationlib.get_annotations` or `typing.get_type_hints`."
    }
   ]
  },
  {
   "t": "drill",
   "n": "27",
   "level": "intermediate",
   "q": "What changed about `return`, `break` and `continue` inside `finally` in Python 3.14?",
   "terms": [
    "Answer",
    "PEP 765",
    "SyntaxWarning",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "They became a compile-time `SyntaxWarning` (PEP 765). Leaving a `finally` block that way silently discards any exception in flight and any pending return value, so the pattern is almost always a bug."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "def f():\n    try:\n        return int(\"x\")\n    finally:\n        return -1      # SyntaxWarning: 'return' in a 'finally' block (3.14+)\n\nprint(f())            # -1 -- the ValueError was swallowed",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** it is still legal and still runs; the warning fires once at compile time, so linters (`ruff` B012) remain the reliable guard."
    }
   ]
  },
  {
   "t": "drill",
   "n": "28",
   "level": "intermediate",
   "q": "What is `frozendict` in Python 3.15, and how does it differ from `MappingProxyType`?",
   "terms": [
    "Answer",
    "PEP 814",
    "hashable",
    "not a dict subclass",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`frozendict` (PEP 814) is a built-in immutable mapping. It is hashable when its values are, so it can be a dict key, a set member or an `lru_cache` argument. `types.MappingProxyType` is only a read-only *view*: whoever holds the underlying dict can still change it, and the proxy is not hashable."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "cfg = frozendict(region=\"eu\", retries=3)\ncache = {cfg: \"pool\"}           # works: hashable\nprint(cfg | {\"retries\": 5})       # a new frozendict; cfg is unchanged\nprint(isinstance(cfg, dict))       # False -- not a dict subclass",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** reach for `frozendict` for configuration and cache keys on 3.15+, and type read-only parameters as `collections.abc.Mapping` so both kinds are accepted."
    }
   ]
  },
  {
   "t": "drill",
   "n": "29",
   "level": "advanced",
   "q": "What does `lazy import` do in Python 3.15, and what is the risk?",
   "terms": [
    "Answer",
    "PEP 810",
    "first use",
    "startup time",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "`lazy import x` (PEP 810) binds the name immediately but defers loading the module until the name is first used. Heavy dependencies that a given run never touches cost nothing at startup, which matters most for CLIs and short-lived workers."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "import sys\nlazy import json\n\nprint(\"json\" in sys.modules)   # False\njson.dumps({})                  # the real import happens here\nprint(\"json\" in sys.modules)   # True",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**The risk:** an `ImportError` moves from startup, where a deploy check catches it, to the first use, which may be deep inside a request. Use it for optional or heavy imports and make sure tests exercise each lazily imported name."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** lazy imports trade early failure for fast startup; choose that trade per import, not per project."
    }
   ]
  },
  {
   "t": "drill",
   "n": "30",
   "level": "expert",
   "q": "Python 3.14.0 shipped an incremental garbage collector. Why does `gc.get_threshold()` on 3.14.5+ look like 3.13 again?",
   "terms": [
    "Answer",
    "incremental GC",
    "reverted",
    "3.14.5",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "3.14.0 replaced the three-generation cycle collector with an incremental one: two generations, young and old, with each pass collecting the young objects plus a slice of the old ones. Production reports of much higher memory use led the core team to revert it in 3.14.5, back to the 3.13 generational collector, with any return requiring a PEP and not landing before 3.16."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "import gc\nprint(gc.get_threshold())   # (2000, 10, 10) on 3.13, 3.14.5+ and 3.15\n                            # third value 0 on 3.14.0-3.14.4 (incremental GC)",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** GC behaviour can change in a patch release; when memory behaviour differs between two machines on \"the same\" Python, compare the full version, not just the minor."
    }
   ]
  }
 ],
 "takeaways": []
});
