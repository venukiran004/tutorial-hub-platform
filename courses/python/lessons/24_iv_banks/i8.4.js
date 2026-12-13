/* ============================================================================
   INTERVIEW: ALGORITHMS & QUESTION BANKS i8.4 — Senior-Level Interview Q&A
   ----------------------------------------------------------------------------
   Theory interview questions: the ones you answer out loud. Anything that
   asks for a program lives in the Coding Practice course instead.
   ========================================================================= */
EC.receiveLesson({
 "id": "i8.4",
 "lede": "**11 interview questions on senior-level interview q&a**, with the answers folded away. Say your answer out loud first — recognising an answer and being able to give one are different skills, and only the second survives a follow-up.",
 "objectives": [
  "Answer 11 questions on senior-level interview q&a without prompting",
  "State the trade-off behind each answer, not only the definition",
  "Recognise the follow-up each question is setting up",
  "Notice which answers you can recognise but not produce"
 ],
 "prerequisites": [],
 "blocks": [

    {"kind": "layers", "title": "What a senior interview is actually probing", "caption": "Eleven questions, and none of them are about syntax. The move from mid to senior is answering with a **trade-off and its cost** rather than a definition — and saying what you would measure.", "items": [{"label": "trade-offs, not definitions", "sub": "name the cost of the thing you recommend", "tone": "accent", "side": "the shift"}, {"label": "failure first", "sub": "what breaks, how you would see it, what you would do", "tone": "crit", "side": "always"}, {"label": "measurement", "sub": "the number you would check before and after", "tone": "good", "side": "evidence"}, {"label": "scope and blast radius", "sub": "who is affected, and how you would limit it", "tone": "warn", "side": "judgement"}, {"label": "the decision record", "sub": "why, written down, so the next person inherits the reasoning", "tone": "teal", "side": "seniority"}], "t": "diagram", "id": "dg-i8_4-top-0"},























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
   "level": "advanced",
   "q": "Python Internals",
   "terms": [
    "reference cycles",
    "multiprocessing",
    "C extensions",
    "asyncio",
    "PyPy / Jython",
    "Python 3.13+"
   ],
   "body": [
    {
     "t": "h4",
     "text": "How does Python memory management work?"
    },
    {
     "t": "p",
     "text": "Python manages memory through a private heap. All Python objects live in this heap, and the interpreter controls allocation/deallocation. The memory manager has several layers: the OS-level allocator, Python's raw allocator (`pymalloc`), the object allocator, and the type-specific allocators. `pymalloc` handles small objects (≤512 bytes) using memory pools organised into arenas (1 MiB since Python 3.10) → pools (16 KiB) → blocks (fixed size per pool). For large objects, Python delegates directly to `malloc`."
    },
    {
     "t": "h4",
     "text": "Explain reference counting."
    },
    {
     "t": "p",
     "text": "Every Python object has a `ob_refcnt` field. When a reference is created (assignment, passing to function, adding to container), it increments; when the reference goes away, it decrements. When `ob_refcnt` hits zero, the memory is immediately freed. `sys.getrefcount()` lets you inspect it (adds 1 temporarily for the function call argument)."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "import sys\nx = []\nprint(sys.getrefcount(x))  # 2 (x + the getrefcount arg)\ny = x\nprint(sys.getrefcount(x))  # 3",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "What is garbage collection in Python?"
    },
    {
     "t": "p",
     "text": "Python's GC handles **reference cycles** that reference counting alone can't clean up (e.g., two objects referencing each other). It is a generational *cycle detector*, not a classic mark-and-sweep: for the generation being collected it copies each container's refcount, subtracts the references coming from inside that generation, and whatever is still referenced from outside is reachable; everything else is cyclic garbage. There are three generations (0, 1, 2) on 3.13 and on 3.14.5+ (3.14.0–3.14.4 briefly used an incremental collector with two). New objects go into gen 0; surviving objects are promoted. Gen 0 is collected most frequently. You can interact with it via the `gc` module: `gc.collect()`, `gc.disable()`, `gc.get_threshold()`."
    },
    {
     "t": "h4",
     "text": "Difference between reference counting and garbage collection."
    },
    {
     "t": "table",
     "head": [
      "",
      "Reference Counting",
      "Garbage Collection"
     ],
     "rows": [
      [
       "Trigger",
       "Immediate (refcnt → 0)",
       "Periodic / manual"
      ],
      [
       "Handles cycles",
       "❌ No",
       "✅ Yes"
      ],
      [
       "Latency",
       "Predictable",
       "Occasional pause"
      ],
      [
       "Overhead",
       "Per-operation",
       "Batch"
      ]
     ]
    },
    {
     "t": "p",
     "text": "Reference counting is the primary mechanism; GC is a supplement for cycle detection."
    },
    {
     "t": "h4",
     "text": "How does the GIL work internally?"
    },
    {
     "t": "p",
     "text": "The Global Interpreter Lock (GIL) is a mutex that protects CPython's internal state. Only one thread can execute Python bytecode at a time. The handoff is time-based, not a bytecode count: a thread waiting for the GIL sets a \"drop request\" after the switch interval (`sys.getswitchinterval()`, default 0.005 s), and the running thread releases the GIL at its next check point. (Python 2 used a count of 100 \"ticks\"; that was replaced in 3.2.) For I/O operations, the GIL is released so other threads can run while waiting."
    },
    {
     "t": "h4",
     "text": "Why does Python have a GIL?"
    },
    {
     "t": "p",
     "text": "CPython's memory management (especially reference counting) is not thread-safe. The GIL was a pragmatic design choice to simplify the implementation and protect object internals from concurrent modification. It also made integrating C extensions simpler, as they don't need to be thread-safe internally."
    },
    {
     "t": "h4",
     "text": "How do you achieve true parallelism in Python?"
    },
    {
     "t": "ul",
     "items": [
      "**`multiprocessing`:** spawns separate processes, each with its own GIL. True CPU parallelism.",
      "**`concurrent.futures.ProcessPoolExecutor`:** higher-level abstraction over multiprocessing.",
      "**C extensions** that release the GIL (NumPy, Cython).",
      "**`asyncio`:** not parallel, but concurrent I/O via cooperative multitasking.",
      "**Jython / IronPython:** no GIL, but they target old Python versions (Jython is still 2.7). PyPy *does* have a GIL.",
      "**Free-threaded CPython:** experimental in 3.13, officially supported (still optional) from 3.14 as `python3.14t` (PEP 703/779). Since 3.14 there are also subinterpreters (`concurrent.interpreters`, `InterpreterPoolExecutor`), each with its own GIL."
     ]
    },
    {
     "t": "h4",
     "text": "What happens internally when you execute a Python file?"
    },
    {
     "t": "ol",
     "items": [
      "**Lexing:** source code → tokens.",
      "**Parsing:** tokens → Abstract Syntax Tree (AST).",
      "**Compilation:** AST → bytecode (`.pyc` files in `__pycache__`).",
      "**Execution:** CPython's eval loop (`ceval.c`) interprets bytecodes one by one using a stack-based virtual machine."
     ]
    },
    {
     "t": "h4",
     "text": "What is the difference between CPython, PyPy, Jython, and IronPython?"
    },
    {
     "t": "table",
     "head": [
      "Implementation",
      "Language",
      "JIT",
      "GIL",
      "Notes"
     ],
     "rows": [
      [
       "CPython",
       "C",
       "No",
       "Yes",
       "Reference implementation"
      ],
      [
       "PyPy",
       "Python/RPython",
       "Yes",
       "Yes",
       "3–10× faster for long-running code"
      ],
      [
       "Jython",
       "Java",
       "JVM JIT",
       "No",
       "Runs on JVM, Java interop"
      ],
      [
       "IronPython",
       "C#",
       ".NET JIT",
       "No",
       "Runs on .NET CLR"
      ]
     ]
    },
    {
     "t": "h4",
     "text": "How are Python objects stored in memory?"
    },
    {
     "t": "p",
     "text": "Every Python object starts with a common header: `ob_refcnt` (reference count) and `ob_type` (pointer to type object). Type-specific data follows. For example, an `int` stores its digit array for arbitrary precision. `id(obj)` returns the memory address of the object."
    },
    {
     "t": "h4",
     "text": "Mutable vs immutable objects."
    },
    {
     "t": "ul",
     "items": [
      "**Immutable:** `int`, `float`, `str`, `tuple`, `frozenset`, `bytes`. Their value cannot change after creation; Python may intern/cache them.",
      "**Mutable:** `list`, `dict`, `set`, `bytearray`, user-defined classes (by default). Their internal state can change without creating a new object."
     ]
    },
    {
     "t": "p",
     "text": "Immutability enables hashability and safe sharing between threads."
    },
    {
     "t": "h4",
     "text": "What is object interning?"
    },
    {
     "t": "p",
     "text": "Interning is the practice of reusing existing objects instead of creating new ones. Python automatically interns small integers (typically -5 to 256) and short strings that look like identifiers. You can manually intern strings via `sys.intern()`. CPython itself compares interned strings by identity internally (e.g. attribute names), but your code should still use `==`: whether a given string is interned is an implementation detail."
    },
    {
     "t": "h4",
     "text": "What are small integer caches?"
    },
    {
     "t": "p",
     "text": "CPython pre-allocates integer objects for values in the range **-5 to 256** at startup. Any reference to these values returns the cached object, so `a = 5; b = 5; a is b` is `True`. Outside this range, values built at run time are separate objects (`int(\"1000\") is int(\"1000\")` is `False`). Literals are trickier: `a = 1000; b = 1000` in one script usually gives `a is b == True`, because the compiler stores one constant for the whole code object; on separate REPL lines it is `False`. Never rely on either."
    },
    {
     "t": "h4",
     "text": "What happens internally when you do `a += 1`?"
    },
    {
     "t": "p",
     "text": "For **immutable** types like `int`: Python loads the value of `a`, creates a new int object `a + 1`, and rebinds the name `a` to the new object. The original object's refcnt decrements."
    },
    {
     "t": "p",
     "text": "For **mutable** types like `list`: `+=` calls `__iadd__` which modifies the list in-place and returns `self`. The name still points to the same object."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "a = 5\nprint(id(a))  # address of 5\na += 1\nprint(id(a))  # different address — new object",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "What is the difference between stack and heap memory in Python?"
    },
    {
     "t": "ul",
     "items": [
      "**Stack:** each function call gets a frame storing local variables, the instruction pointer and the value stack. Since 3.11 these frames live in a per-thread \"data stack\" that CPython manages itself; a full `PyFrameObject` is only created on demand (for tracebacks, `sys._getframe()`, debuggers).",
      "**Heap:** all Python objects live here, managed by `pymalloc` and the GC. Variable names are just references (pointers) to heap objects."
     ]
    },
    {
     "t": "p",
     "text": "Unlike C/C++, Python doesn't let you allocate objects on the stack — everything is heap-allocated."
    }
   ]
  },
  {
   "t": "drill",
   "n": "2",
   "level": "advanced",
   "q": "OOP — Senior-Level Python Interview Q&A",
   "terms": [
    "Encapsulation",
    "Abstraction",
    "Inheritance",
    "Polymorphism",
    "Composition",
    "C3 linearisation"
   ],
   "body": [
    {
     "t": "h4",
     "text": "Explain all four OOP principles."
    },
    {
     "t": "ol",
     "items": [
      "**Encapsulation:** bundling data and methods together; hiding internal state (private/protected members).",
      "**Abstraction:** exposing only essential interfaces; hiding implementation details (abstract classes, protocols).",
      "**Inheritance:** a class inherits attributes/methods from a parent, enabling code reuse.",
      "**Polymorphism:** different classes can be used interchangeably through a common interface; same method name behaves differently per class."
     ]
    },
    {
     "t": "h4",
     "text": "Composition vs inheritance."
    },
    {
     "t": "ul",
     "items": [
      "**Inheritance** (\"is-a\"): `Dog` inherits from `Animal`. Creates tight coupling; deep hierarchies are fragile.",
      "**Composition** (\"has-a\"): `Car` has an `Engine`. More flexible; prefer it when behaviour needs to vary at runtime."
     ]
    },
    {
     "t": "p",
     "text": "\"Favour composition over inheritance\" (GoF principle)."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "# Composition\nclass Engine:\n    def start(self): return \"vroom\"\n\nclass Car:\n    def __init__(self):\n        self.engine = Engine()  # composed\n    def drive(self):\n        return self.engine.start()",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Method Resolution Order (MRO)."
    },
    {
     "t": "p",
     "text": "MRO defines the order Python searches for a method in the class hierarchy. It uses the **C3 linearisation** algorithm, which guarantees that: (a) a class always precedes its parents, (b) the order of base classes is preserved. Use `ClassName.__mro__` or `ClassName.mro()` to inspect it."
    },
    {
     "t": "h4",
     "text": "Diamond problem and how Python solves it."
    },
    {
     "t": "p",
     "text": "When two parent classes share a common ancestor and both override its method, a child inheriting from both faces ambiguity. Python's C3 linearisation resolves this by creating a consistent, deterministic MRO. The common ancestor's method is only called once."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class A:\n    def method(self): return \"A\"\nclass B(A):\n    def method(self): return \"B\"\nclass C(A):\n    def method(self): return \"C\"\nclass D(B, C): pass\n\nprint(D.__mro__)  # D → B → C → A → object\nprint(D().method())  # \"B\"",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Difference between `@staticmethod`, `@classmethod`, and instance methods."
    },
    {
     "t": "table",
     "head": [
      "",
      "Receives",
      "Use case"
     ],
     "rows": [
      [
       "Instance method",
       "`self` (instance)",
       "Operates on instance state"
      ],
      [
       "`@classmethod`",
       "`cls` (class)",
       "Factory methods, alternative constructors"
      ],
      [
       "`@staticmethod`",
       "Nothing",
       "Utility functions logically grouped with the class"
      ]
     ]
    },
    {
     "t": "h4",
     "text": "What is polymorphism?"
    },
    {
     "t": "p",
     "text": "The ability for different types to be used through a common interface. In Python, polymorphism is achieved through duck typing — if an object has the right method, it works regardless of its type."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class Dog:\n    def speak(self): return \"Woof\"\nclass Cat:\n    def speak(self): return \"Meow\"\n\nfor animal in [Dog(), Cat()]:\n    print(animal.speak())  # Both work via same interface",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Method overriding."
    },
    {
     "t": "p",
     "text": "A subclass provides its own implementation of a method defined in the parent class. Python dispatches based on the actual type of the object (dynamic dispatch via MRO)."
    },
    {
     "t": "h4",
     "text": "Does Python support method overloading?"
    },
    {
     "t": "p",
     "text": "Not natively. Python uses the last definition if you define a method twice. Alternatives: default arguments, `*args`/`**kwargs`, `functools.singledispatch` for type-based dispatch, or `__init_subclass__` tricks."
    },
    {
     "t": "h4",
     "text": "Abstract classes and interfaces."
    },
    {
     "t": "p",
     "text": "Use `abc.ABC` and `@abstractmethod`. A class with abstract methods cannot be instantiated; subclasses must implement them. Python has no formal `interface` keyword, but ABCs serve the same purpose."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from abc import ABC, abstractmethod\nclass Shape(ABC):\n    @abstractmethod\n    def area(self) -> float: ...",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Difference between abstract class and protocol."
    },
    {
     "t": "table",
     "head": [
      "",
      "Abstract Class (`ABC`)",
      "Protocol (`typing.Protocol`)"
     ],
     "rows": [
      [
       "Inheritance required",
       "Yes",
       "No (structural subtyping)"
      ],
      [
       "Runtime check",
       "`isinstance` works",
       "Needs `@runtime_checkable`"
      ],
      [
       "Style",
       "Nominal typing",
       "Structural / duck typing"
      ]
     ]
    },
    {
     "t": "p",
     "text": "Protocols are better for defining interfaces without coupling to a class hierarchy."
    },
    {
     "t": "h4",
     "text": "What are mixins?"
    },
    {
     "t": "p",
     "text": "Mixins are small classes that provide specific behaviour to be mixed into other classes via multiple inheritance. They're not meant to be instantiated alone and don't represent a full entity."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class LogMixin:\n    def log(self, msg): print(f\"[{self.__class__.__name__}] {msg}\")\n\nclass Service(LogMixin):\n    def run(self): self.log(\"running\")",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "What is encapsulation in Python?"
    },
    {
     "t": "p",
     "text": "Bundling data and methods together, and restricting direct access to internals. Python uses naming conventions: `_protected` (single underscore) and `__private` (double underscore triggers name mangling to `_ClassName__attr`)."
    },
    {
     "t": "h4",
     "text": "Difference between private, protected, and public members."
    },
    {
     "t": "ul",
     "items": [
      "`name` → public: accessible everywhere.",
      "`_name` → protected: convention only; accessible but signals \"internal use.\"",
      "`__name` → private: name-mangled to `_ClassName__name`; harder to access externally (not impossible)."
     ]
    },
    {
     "t": "h4",
     "text": "What is duck typing?"
    },
    {
     "t": "p",
     "text": "\"If it walks like a duck and quacks like a duck, it's a duck.\" Python checks for the presence of methods/attributes at runtime rather than strict type checking. This enables flexible, loosely-coupled code."
    },
    {
     "t": "h4",
     "text": "Explain SOLID principles in Python."
    },
    {
     "t": "ul",
     "items": [
      "**S — Single Responsibility:** each class has one job. (`UserSerializer` only serialises.)",
      "**O — Open/Closed:** open for extension, closed for modification. (Extend via subclassing/composition, not editing.)",
      "**L — Liskov Substitution:** subclasses must be substitutable for parents.",
      "**I — Interface Segregation:** prefer many small interfaces over one large one. (Protocols/ABCs.)",
      "**D — Dependency Inversion:** depend on abstractions, not concretions. (Inject dependencies.)"
     ]
    }
   ]
  },
  {
   "t": "drill",
   "n": "3",
   "level": "advanced",
   "q": "Dunder / Magic Methods",
   "terms": [
    "not",
    "every"
   ],
   "body": [
    {
     "t": "h4",
     "text": "What are dunder methods?"
    },
    {
     "t": "p",
     "text": "Double-underscore methods (`__init__`, `__str__`, etc.) are Python's way to hook into built-in behaviour. They're called by the interpreter in response to operators and built-in functions, not directly by the user."
    },
    {
     "t": "h4",
     "text": "Difference between `__str__` and `__repr__`."
    },
    {
     "t": "ul",
     "items": [
      "`__repr__`: unambiguous, developer-facing representation; should ideally be `eval()`-able. Used in the REPL and `repr()`.",
      "`__str__`: human-readable, user-facing. Used by `print()` and `str()`. Falls back to `__repr__` if not defined."
     ]
    },
    {
     "t": "h4",
     "text": "Explain `__new__` vs `__init__`."
    },
    {
     "t": "ul",
     "items": [
      "`__new__`: static method; creates and returns the new instance. Called before `__init__`. Used to control object creation (singletons, immutable types like `tuple` subclasses).",
      "`__init__`: initialises the already-created instance. Most common customisation point."
     ]
    },
    {
     "t": "h4",
     "text": "What is `__call__`?"
    },
    {
     "t": "p",
     "text": "Makes an instance callable like a function. `obj()` calls `obj.__call__()`. Used for function objects, decorators, and callable classes."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class Adder:\n    def __init__(self, n): self.n = n\n    def __call__(self, x): return x + self.n\n\nadd5 = Adder(5)\nprint(add5(3))  # 8",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "What is `__getattr__`?"
    },
    {
     "t": "p",
     "text": "Called only when normal attribute lookup fails. Useful for lazy loading, proxies, and dynamic attributes. Does **not** intercept existing attributes."
    },
    {
     "t": "h4",
     "text": "What is `__getattribute__`?"
    },
    {
     "t": "p",
     "text": "Called on **every** attribute access, whether the attribute exists or not. More powerful but dangerous — must call `super().__getattribute__()` to avoid infinite recursion."
    },
    {
     "t": "h4",
     "text": "What is `__setattr__`?"
    },
    {
     "t": "p",
     "text": "Called on every attribute assignment: `obj.x = val`. Can intercept and validate/transform values. Must call `super().__setattr__()` or use `object.__setattr__()` to avoid infinite recursion."
    },
    {
     "t": "h4",
     "text": "What is `__slots__`?"
    },
    {
     "t": "p",
     "text": "Replaces the per-instance `__dict__` with a fixed list of slots. Reduces memory usage (no dict overhead) and slightly speeds up attribute access."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class Point:\n    __slots__ = ('x', 'y')\n    def __init__(self, x, y): self.x = x; self.y = y",
     "numbered": false
    },
    {
     "t": "p",
     "text": "Tradeoffs: no dynamic attributes, no `__dict__`, complicates multiple inheritance."
    },
    {
     "t": "h4",
     "text": "How would you implement custom comparison operators?"
    },
    {
     "t": "p",
     "text": "Implement `__eq__`, `__lt__`, `__le__`, `__gt__`, `__ge__`, `__ne__`. Use `@functools.total_ordering` to fill in the rest from just `__eq__` and one other."
    },
    {
     "t": "h4",
     "text": "How does operator overloading work?"
    },
    {
     "t": "p",
     "text": "Python maps operators to dunder methods. `a + b` calls `a.__add__(b)`; if it returns `NotImplemented`, Python tries `b.__radd__(a)`. You implement the relevant dunder to define behaviour."
    }
   ]
  },
  {
   "t": "drill",
   "n": "4",
   "level": "advanced",
   "q": "Functions",
   "body": [
    {
     "t": "h4",
     "text": "First-class functions."
    },
    {
     "t": "p",
     "text": "Functions are objects in Python — they can be assigned to variables, passed as arguments, returned from other functions, and stored in data structures."
    },
    {
     "t": "h4",
     "text": "Closures."
    },
    {
     "t": "p",
     "text": "A closure is a function that captures variables from its enclosing scope (free variables). The captured state lives in `func.__closure__`."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "def counter():\n    count = 0\n    def increment():\n        nonlocal count\n        count += 1\n        return count\n    return increment",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Decorators."
    },
    {
     "t": "p",
     "text": "A decorator is a callable that takes a function and returns a new function with modified behaviour. Syntactic sugar for `func = decorator(func)`."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from functools import wraps\ndef timer(func):\n    @wraps(func)\n    def wrapper(*args, **kwargs):\n        import time; t = time.time()\n        result = func(*args, **kwargs)\n        print(f\"{func.__name__} took {time.time()-t:.4f}s\")\n        return result\n    return wrapper",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Decorator with arguments."
    },
    {
     "t": "p",
     "text": "Add another layer of wrapping. The outermost callable receives the arguments, returns the actual decorator."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "def retry(times=3):\n    def decorator(func):\n        @wraps(func)\n        def wrapper(*args, **kwargs):\n            for attempt in range(times):\n                try:\n                    return func(*args, **kwargs)\n                except Exception:\n                    if attempt == times - 1:\n                        raise          # out of attempts: surface the real error\n        return wrapper\n    return decorator",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Chained decorators."
    },
    {
     "t": "p",
     "text": "Applied bottom-up: `@A @B def f()` is equivalent to `f = A(B(f))`."
    },
    {
     "t": "h4",
     "text": "How decorators work internally."
    },
    {
     "t": "p",
     "text": "Decorators leverage closures and first-class functions. The `@` syntax is syntactic sugar. `@wraps` preserves the original function's `__name__`, `__doc__`, and `__wrapped__`."
    },
    {
     "t": "h4",
     "text": "Lambda functions."
    },
    {
     "t": "p",
     "text": "Anonymous single-expression functions. `lambda x: x*2`. Limited: no statements, no multi-line. Useful for short callbacks."
    },
    {
     "t": "h4",
     "text": "Partial functions."
    },
    {
     "t": "p",
     "text": "`functools.partial(func, *args, **kwargs)` creates a new callable with some arguments pre-filled."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from functools import partial\ndouble = partial(pow, exp=2)  # partially applied",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Higher-order functions."
    },
    {
     "t": "p",
     "text": "Functions that take other functions as arguments or return functions. Built-ins: `map`, `filter`, `sorted(key=...)`, `functools.reduce`."
    },
    {
     "t": "h4",
     "text": "Difference between positional and keyword arguments."
    },
    {
     "t": "ul",
     "items": [
      "**Positional:** matched by order.",
      "**Keyword:** matched by name; can be in any order."
     ]
    },
    {
     "t": "h4",
     "text": "Explain `*args` and `**kwargs`."
    },
    {
     "t": "ul",
     "items": [
      "`*args`: collects extra positional arguments into a tuple.",
      "`**kwargs`: collects extra keyword arguments into a dict."
     ]
    },
    {
     "t": "h4",
     "text": "Explain positional-only arguments."
    },
    {
     "t": "p",
     "text": "Parameters before `/` in the signature can only be passed positionally. `def f(x, /, y)` — `x` is positional-only."
    },
    {
     "t": "h4",
     "text": "Explain keyword-only arguments."
    },
    {
     "t": "p",
     "text": "Parameters after `*` (or `*args`) can only be passed by keyword. `def f(*, key)` — `key` must be named."
    },
    {
     "t": "h4",
     "text": "Mutable default argument issue."
    },
    {
     "t": "p",
     "text": "Default argument values are evaluated once at function definition time. Using a mutable default (like `[]`) causes it to be shared across all calls."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "# Bug\ndef append(val, lst=[]):\n    lst.append(val); return lst\n\n# Fix\ndef append(val, lst=None):\n    if lst is None: lst = []\n    lst.append(val); return lst",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Function annotations."
    },
    {
     "t": "p",
     "text": "Type hints stored in `func.__annotations__`. Not enforced at runtime; used by type checkers and IDEs. `def f(x: int) -> str: ...`"
    }
   ]
  },
  {
   "t": "drill",
   "n": "5",
   "level": "advanced",
   "q": "Iterators & Generators",
   "body": [
    {
     "t": "h4",
     "text": "What is an iterator?"
    },
    {
     "t": "p",
     "text": "An object that represents a stream of data, returning items one at a time. Maintains internal state between `next()` calls."
    },
    {
     "t": "h4",
     "text": "Iterator protocol."
    },
    {
     "t": "p",
     "text": "An object must implement: `__iter__()` (returns itself) and `__next__()` (returns next value or raises `StopIteration`)."
    },
    {
     "t": "h4",
     "text": "What methods must an iterator implement?"
    },
    {
     "t": "p",
     "text": "`__iter__` and `__next__`."
    },
    {
     "t": "h4",
     "text": "Generator functions."
    },
    {
     "t": "p",
     "text": "Functions using `yield`. Calling them returns a generator object (lazy); code runs on each `next()` call, pausing at each `yield`."
    },
    {
     "t": "h4",
     "text": "Generator expressions."
    },
    {
     "t": "p",
     "text": "Lazy equivalents of list comprehensions: `(x*2 for x in range(10))`. Returns a generator object, not a list."
    },
    {
     "t": "h4",
     "text": "Difference between iterator and generator."
    },
    {
     "t": "p",
     "text": "All generators are iterators, but not vice versa. Generators are created with `yield` or generator expressions and automatically implement the iterator protocol. Custom iterators require explicit class implementation."
    },
    {
     "t": "h4",
     "text": "Difference between list comprehension and generator expression."
    },
    {
     "t": "ul",
     "items": [
      "`[x for x in range(10)]` → creates entire list in memory.",
      "`(x for x in range(10))` → lazy; one item at a time. Better for large datasets."
     ]
    },
    {
     "t": "h4",
     "text": "What does `yield` do internally?"
    },
    {
     "t": "p",
     "text": "Suspends the function, saving its entire execution frame (local variables, instruction pointer). Returns the yielded value to the caller. On next `next()`, resumes from where it left off."
    },
    {
     "t": "h4",
     "text": "What is `yield from`?"
    },
    {
     "t": "p",
     "text": "Delegates to a sub-generator, piping values through. Cleaner than manually iterating. Also passes `.send()` and `.throw()` correctly."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "def chain(*iterables):\n    for it in iterables:\n        yield from it",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "How do generators save memory?"
    },
    {
     "t": "p",
     "text": "They produce values lazily — only one value exists in memory at a time, regardless of dataset size. Processing a 10 GB file line by line with a generator uses O(1) memory."
    },
    {
     "t": "h4",
     "text": "Can a generator be reused?"
    },
    {
     "t": "p",
     "text": "No. Once exhausted, a generator object is done. You must create a new generator object to iterate again."
    }
   ]
  },
  {
   "t": "drill",
   "n": "6",
   "level": "advanced",
   "q": "Collections",
   "terms": [
    "Open addressing with probing",
    "Set",
    "Dict",
    "hashable",
    "both ends"
   ],
   "body": [
    {
     "t": "h4",
     "text": "Internal implementation of lists."
    },
    {
     "t": "p",
     "text": "A dynamic array (C array of pointers). When capacity is exceeded, Python over-allocates (grows by roughly 1.125×) to amortize the cost of `append()` to O(1) amortized. Insertions/deletions in the middle are O(n)."
    },
    {
     "t": "h4",
     "text": "Internal implementation of dictionaries."
    },
    {
     "t": "p",
     "text": "A hash table. Since Python 3.6, dicts are insertion-ordered. Uses open addressing with compact key-sharing for memory efficiency. Load factor threshold triggers resizing (doubles in size)."
    },
    {
     "t": "h4",
     "text": "How does hashing work?"
    },
    {
     "t": "p",
     "text": "`hash(key)` is called to get an integer. Python uses `hash % table_size` to find the slot. The hash of ints is the int itself (with a special case for -1). Strings use SipHash-1-3 (with a per-process seed to prevent hash collision attacks — `PYTHONHASHSEED`)."
    },
    {
     "t": "h4",
     "text": "How does Python resolve hash collisions?"
    },
    {
     "t": "p",
     "text": "**Open addressing with probing** (not chaining). If a slot is occupied, Python probes for the next free slot using a pseudo-random sequence derived from the hash."
    },
    {
     "t": "h4",
     "text": "Difference between list and tuple."
    },
    {
     "t": "table",
     "head": [
      "",
      "List",
      "Tuple"
     ],
     "rows": [
      [
       "Mutability",
       "Mutable",
       "Immutable"
      ],
      [
       "Memory",
       "More",
       "Less"
      ],
      [
       "Hashable",
       "No",
       "Yes (if elements are hashable)"
      ],
      [
       "Use case",
       "Dynamic sequences",
       "Fixed records"
      ]
     ]
    },
    {
     "t": "h4",
     "text": "Difference between set and dictionary."
    },
    {
     "t": "ul",
     "items": [
      "**Set:** unordered collection of unique hashable elements. No key-value pairs.",
      "**Dict:** unordered (ordered since 3.7) mapping of key → value. Keys must be hashable."
     ]
    },
    {
     "t": "h4",
     "text": "Why are sets faster than lists for lookups?"
    },
    {
     "t": "p",
     "text": "Sets use a hash table — `x in my_set` is O(1). Lists use linear scan — `x in my_list` is O(n)."
    },
    {
     "t": "h4",
     "text": "Can a list be a dictionary key?"
    },
    {
     "t": "p",
     "text": "No. Dictionary keys must be **hashable**, and lists are mutable and unhashable. Use a tuple instead."
    },
    {
     "t": "h4",
     "text": "Why must dictionary keys be hashable?"
    },
    {
     "t": "p",
     "text": "The hash is used to compute the bucket index. Mutable objects could change their hash after insertion, making the key unfindable."
    },
    {
     "t": "h4",
     "text": "Ordered dictionaries in modern Python."
    },
    {
     "t": "p",
     "text": "Since Python 3.7, the built-in `dict` maintains insertion order as a language guarantee. `collections.OrderedDict` still exists and adds `move_to_end()` and order-aware `__eq__`."
    },
    {
     "t": "h4",
     "text": "When would you use `deque` instead of list?"
    },
    {
     "t": "p",
     "text": "When you need O(1) appends and pops from **both ends**. `deque` is doubly-linked; `list.pop(0)` is O(n). Use for queues, sliding windows, BFS."
    },
    {
     "t": "h4",
     "text": "Explain `defaultdict`."
    },
    {
     "t": "p",
     "text": "Like a regular dict but calls a factory function to provide a default value when a missing key is accessed. `defaultdict(list)` auto-initialises missing keys to `[]`."
    },
    {
     "t": "h4",
     "text": "Explain `Counter`."
    },
    {
     "t": "p",
     "text": "A dict subclass for counting hashable items. `Counter(\"hello\")` → `{'l': 2, 'h': 1, 'e': 1, 'o': 1}`. Supports arithmetic (`+`, `-`, `&`, `|`) on counts."
    },
    {
     "t": "h4",
     "text": "Explain `namedtuple`."
    },
    {
     "t": "p",
     "text": "A tuple subclass with named fields. Memory-efficient (no `__dict__`) and immutable. `Point = namedtuple('Point', ['x', 'y'])`."
    }
   ]
  },
  {
   "t": "drill",
   "n": "7",
   "level": "advanced",
   "q": "Concurrency",
   "terms": [
    "same thread",
    "Identify",
    "Prevent",
    "Async",
    "Multithreading",
    "Multiprocessing"
   ],
   "body": [
    {
     "t": "h4",
     "text": "Multithreading vs multiprocessing."
    },
    {
     "t": "table",
     "head": [
      "",
      "Multithreading",
      "Multiprocessing"
     ],
     "rows": [
      [
       "GIL",
       "Bound by GIL",
       "Each process has own GIL"
      ],
      [
       "Parallelism",
       "I/O-bound tasks",
       "CPU-bound tasks"
      ],
      [
       "Memory",
       "Shared",
       "Separate (IPC needed)"
      ],
      [
       "Overhead",
       "Low",
       "High (process creation)"
      ]
     ]
    },
    {
     "t": "h4",
     "text": "What is a race condition?"
    },
    {
     "t": "p",
     "text": "When two or more threads access shared state concurrently and the outcome depends on the order of execution. Can corrupt data."
    },
    {
     "t": "h4",
     "text": "How do you prevent race conditions?"
    },
    {
     "t": "p",
     "text": "Use synchronisation primitives: `Lock`, `RLock`, `Semaphore`, `Queue` (thread-safe). Design with immutable data. Use thread-local storage."
    },
    {
     "t": "h4",
     "text": "What are Locks?"
    },
    {
     "t": "p",
     "text": "A mutex — only one thread can hold it at a time. `lock.acquire()` blocks if held; `lock.release()` frees it. Best used as context manager: `with lock:`."
    },
    {
     "t": "h4",
     "text": "RLock vs Lock."
    },
    {
     "t": "p",
     "text": "`RLock` (reentrant lock) can be acquired multiple times by the **same thread** without deadlocking. `Lock` cannot — acquiring it twice from the same thread will deadlock."
    },
    {
     "t": "h4",
     "text": "Semaphore."
    },
    {
     "t": "p",
     "text": "A counter-based lock. Allows up to N threads to enter a critical section simultaneously. Used for resource pooling (e.g., max 5 DB connections)."
    },
    {
     "t": "h4",
     "text": "Event."
    },
    {
     "t": "p",
     "text": "A threading primitive for signalling between threads. `event.wait()` blocks until `event.set()` is called. One thread signals; others wait."
    },
    {
     "t": "h4",
     "text": "Condition."
    },
    {
     "t": "p",
     "text": "Combines a lock with the ability to wait for a condition to become true. Used for producer-consumer patterns. `condition.wait()` releases the lock and blocks; `condition.notify()` wakes one waiter."
    },
    {
     "t": "h4",
     "text": "ThreadPoolExecutor."
    },
    {
     "t": "p",
     "text": "`concurrent.futures.ThreadPoolExecutor(max_workers=N)` manages a pool of threads. Submit tasks with `.submit(fn, *args)` or `.map(fn, iterable)`. Returns `Future` objects."
    },
    {
     "t": "h4",
     "text": "ProcessPoolExecutor."
    },
    {
     "t": "p",
     "text": "Same interface as `ThreadPoolExecutor` but uses processes. Bypasses GIL for CPU-bound work. Serialises arguments via `pickle`."
    },
    {
     "t": "h4",
     "text": "Deadlock."
    },
    {
     "t": "p",
     "text": "A situation where two or more threads are each waiting for a lock held by the other, causing all to block forever."
    },
    {
     "t": "h4",
     "text": "How do you identify and prevent deadlocks?"
    },
    {
     "t": "ul",
     "items": [
      "**Identify:** look for circular lock dependencies; use timeout on `lock.acquire(timeout=...)`.",
      "**Prevent:** acquire locks in a consistent global order; minimise lock scope; use `lock.acquire(timeout=...)` and back off on failure; use `RLock` only for the special case of a thread re-acquiring its own lock. (There is no `threading.Timeout`.)"
     ]
    },
    {
     "t": "h4",
     "text": "AsyncIO."
    },
    {
     "t": "p",
     "text": "Python's async framework for concurrent I/O-bound work using cooperative multitasking on a single thread. Based on coroutines, event loop, and non-blocking I/O."
    },
    {
     "t": "h4",
     "text": "Event loop."
    },
    {
     "t": "p",
     "text": "The core of `asyncio`. Continuously monitors for I/O events, timeouts, and runnable coroutines. Runs one coroutine at a time. Start it with `asyncio.run()`."
    },
    {
     "t": "h4",
     "text": "Coroutines."
    },
    {
     "t": "p",
     "text": "Functions declared with `async def`. They can `await` other awaitables (coroutines, Tasks, Futures), suspending without blocking the thread."
    },
    {
     "t": "h4",
     "text": "Async vs multithreading."
    },
    {
     "t": "ul",
     "items": [
      "**Async:** single-threaded; explicit yield points, so code between two `await`s cannot be interrupted, but races are still possible *across* an `await` (read, await, write); use `asyncio.Lock` for those. Best for many concurrent I/O operations.",
      "**Multithreading:** OS-scheduled; preemptive; can have race conditions; good for blocking I/O when you can't use async."
     ]
    },
    {
     "t": "h4",
     "text": "Async vs multiprocessing."
    },
    {
     "t": "ul",
     "items": [
      "**Async:** I/O-bound; single process; low overhead.",
      "**Multiprocessing:** CPU-bound; multiple processes; bypasses GIL; higher overhead."
     ]
    },
    {
     "t": "h4",
     "text": "What happens when you `await`?"
    },
    {
     "t": "p",
     "text": "The current coroutine suspends and returns control to the event loop. The event loop can then run other ready coroutines. When the awaited thing completes, the coroutine is scheduled to resume."
    },
    {
     "t": "h4",
     "text": "What is cooperative multitasking?"
    },
    {
     "t": "p",
     "text": "Each task voluntarily yields control (at `await` points). Unlike preemptive multitasking, the scheduler doesn't interrupt tasks. Requires well-behaved coroutines that don't block the loop."
    },
    {
     "t": "h4",
     "text": "How would you design a high-concurrency Python service?"
    },
    {
     "t": "ul",
     "items": [
      "Use `asyncio` + `uvicorn`/`FastAPI` for I/O-bound workloads.",
      "Use `ProcessPoolExecutor` for CPU-bound tasks offloaded from async.",
      "Use `asyncpg` for async PostgreSQL, `aiohttp` for HTTP.",
      "Rate-limit with `asyncio.Semaphore`.",
      "Use connection pooling.",
      "Deploy multiple processes behind a load balancer (e.g. `uvicorn --workers N`, or one process per container scaled by the orchestrator)."
     ]
    }
   ]
  },
  {
   "t": "drill",
   "n": "8",
   "level": "advanced",
   "q": "Memory & Performance",
   "terms": [
    "cProfile / profile",
    "line_profiler",
    "py-spy",
    "timeit",
    "tracemalloc",
    "memory_profiler"
   ],
   "body": [
    {
     "t": "h4",
     "text": "How do you profile Python code?"
    },
    {
     "t": "ul",
     "items": [
      "**cProfile / profile:** `python -m cProfile script.py`. Function-level timing.",
      "**line_profiler:** line-by-line timing with `@profile`.",
      "**py-spy:** sampling profiler, no code changes needed.",
      "**timeit:** micro-benchmarks."
     ]
    },
    {
     "t": "h4",
     "text": "Memory profiling techniques."
    },
    {
     "t": "ul",
     "items": [
      "**`tracemalloc`:** built-in; tracks memory allocations by location.",
      "**`memory_profiler`:** line-by-line memory usage with `@profile`.",
      "**`objgraph`:** visualises object references; finds leaks.",
      "**`sys.getsizeof()`:** size of a single object (not recursive)."
     ]
    },
    {
     "t": "h4",
     "text": "Time complexity of list operations."
    },
    {
     "t": "table",
     "head": [
      "Operation",
      "Complexity"
     ],
     "rows": [
      [
       "`append`",
       "O(1) amortized"
      ],
      [
       "`insert(i, v)`",
       "O(n)"
      ],
      [
       "`pop()`",
       "O(1)"
      ],
      [
       "`pop(0)`",
       "O(n)"
      ],
      [
       "`x in list`",
       "O(n)"
      ],
      [
       "`sort`",
       "O(n log n)"
      ],
      [
       "Index (`list[i]`)",
       "O(1)"
      ]
     ]
    },
    {
     "t": "h4",
     "text": "Time complexity of dictionary operations."
    },
    {
     "t": "table",
     "head": [
      "Operation",
      "Average",
      "Worst"
     ],
     "rows": [
      [
       "Get/Set/Delete",
       "O(1)",
       "O(n) (hash collision)"
      ],
      [
       "`x in dict`",
       "O(1)",
       "O(n)"
      ],
      [
       "Iteration",
       "O(n)",
       "O(n)"
      ]
     ]
    },
    {
     "t": "h4",
     "text": "Why is string concatenation inside loops expensive?"
    },
    {
     "t": "p",
     "text": "Strings are immutable. Each `+=` creates a new string object, copying the entire existing string. O(n²) overall. Use `\"\".join(list_of_strings)` instead — O(n)."
    },
    {
     "t": "h4",
     "text": "Deep copy vs shallow copy."
    },
    {
     "t": "ul",
     "items": [
      "**Shallow copy** (`copy.copy()`): creates a new container, but elements are references to the same objects.",
      "**Deep copy** (`copy.deepcopy()`): recursively copies all objects. Completely independent clone."
     ]
    },
    {
     "t": "h4",
     "text": "Explain copy module."
    },
    {
     "t": "p",
     "text": "`import copy`. `copy.copy(x)` for shallow, `copy.deepcopy(x)` for deep. `deepcopy` handles cycles and can be customised via `__copy__`/`__deepcopy__`."
    },
    {
     "t": "h4",
     "text": "How does Python optimise memory?"
    },
    {
     "t": "ul",
     "items": [
      "`pymalloc` arena/pool system for small objects.",
      "Object interning (small ints, strings).",
      "`__slots__` to avoid per-instance dicts.",
      "Generators for lazy evaluation.",
      "Memory-mapped files for large data."
     ]
    },
    {
     "t": "h4",
     "text": "What causes memory leaks in Python?"
    },
    {
     "t": "ul",
     "items": [
      "**Reference cycles** kept alive longer than expected (they wait for the cycle collector; since 3.4/PEP 442 even cycles with `__del__` are collected, but a disabled GC or C extensions can still leak them).",
      "**Global collections** growing unbounded.",
      "**Caches** without eviction (use `weakref` or `functools.lru_cache` with `maxsize`).",
      "**C extension leaks**.",
      "Callbacks/closures holding references longer than needed."
     ]
    },
    {
     "t": "h4",
     "text": "How would you debug a memory leak?"
    },
    {
     "t": "ol",
     "items": [
      "Use `tracemalloc` to find where allocations are growing.",
      "Use `objgraph.show_growth()` to identify which types are accumulating.",
      "Take snapshots over time and compare.",
      "Look for growing global dicts/lists.",
      "Run `gc.collect()` and inspect `gc.garbage` (objects the collector could not free); with `gc.set_debug(gc.DEBUG_SAVEALL)` it keeps everything it finds so you can examine the cycles."
     ]
    }
   ]
  },
  {
   "t": "drill",
   "n": "9",
   "level": "expert",
   "q": "Advanced Python",
   "terms": [
    "Class decorator",
    "Metaclass",
    "kw: original(a"
   ],
   "body": [
    {
     "t": "h4",
     "text": "What are metaclasses?"
    },
    {
     "t": "p",
     "text": "A metaclass is the class of a class. Just as instances are created by classes, classes are created by metaclasses. The default metaclass is `type`. You can customise class creation by inheriting from `type`."
    },
    {
     "t": "h4",
     "text": "How does a metaclass work internally?"
    },
    {
     "t": "p",
     "text": "`class Foo:` is syntactic sugar for `type('Foo', bases, namespace)`. The metaclass `__new__` and `__init__` are called. You can intercept this to modify the class (add methods, validate, register)."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class Meta(type):\n    def __new__(mcs, name, bases, namespace):\n        namespace['added'] = lambda self: \"added!\"\n        return super().__new__(mcs, name, bases, namespace)\n\nclass MyClass(metaclass=Meta): pass\nprint(MyClass().added())  # \"added!\"",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "When would you use a metaclass?"
    },
    {
     "t": "ul",
     "items": [
      "ORMs (Django models, SQLAlchemy): automatically register models.",
      "API frameworks: auto-discover routes.",
      "Enforcing class invariants (required methods, naming conventions).",
      "As a last resort — \"if you're wondering whether you need one, you don't\" (Tim Peters)."
     ]
    },
    {
     "t": "h4",
     "text": "Difference between metaclass and class decorator."
    },
    {
     "t": "ul",
     "items": [
      "**Class decorator:** applied after class creation; simpler; can't modify class hierarchy.",
      "**Metaclass:** involved in class creation itself; can modify bases, namespace; affects all subclasses."
     ]
    },
    {
     "t": "h4",
     "text": "What are descriptors?"
    },
    {
     "t": "p",
     "text": "Objects that customise attribute access when used as class attributes. They implement `__get__`, `__set__`, and/or `__delete__`. Properties, functions (bound methods), `classmethod`, and `staticmethod` are all descriptors."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class Validator:\n    def __set_name__(self, owner, name): self.name = name\n    def __get__(self, obj, objtype=None):\n        if obj is None: return self\n        return obj.__dict__.get(self.name)\n    def __set__(self, obj, value):\n        if not isinstance(value, int): raise TypeError\n        obj.__dict__[self.name] = value\n\nclass MyClass:\n    x = Validator()",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Explain property decorators."
    },
    {
     "t": "p",
     "text": "`@property` makes a method accessible as an attribute. `@x.setter` and `@x.deleter` define the set/delete behaviour. It's a clean way to add validation/computation without changing the interface."
    },
    {
     "t": "h4",
     "text": "How does `@property` work internally?"
    },
    {
     "t": "p",
     "text": "`property` is a descriptor (implements `__get__`, `__set__`, `__delete__`). When accessed on an instance, `__get__` calls the getter function. It's a data descriptor (has both `__get__` and `__set__`), so it takes priority over instance `__dict__`."
    },
    {
     "t": "h4",
     "text": "What is monkey patching?"
    },
    {
     "t": "p",
     "text": "Dynamically modifying a class or module at runtime: replacing or adding methods/attributes. Used in testing (mocking) and sometimes for hotfixes. Can make code hard to follow."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "import json\noriginal = json.dumps\njson.dumps = lambda *a, **kw: original(*a, **kw)  # monkey patched",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "What are context managers?"
    },
    {
     "t": "p",
     "text": "Objects that define `__enter__` and `__exit__` to set up and tear down resources. Used with `with`. `__exit__` receives exception info and can suppress exceptions."
    },
    {
     "t": "h4",
     "text": "How does the `with` statement work internally?"
    },
    {
     "t": "p",
     "text": "`with expr as var:` calls `expr.__enter__()`, assigns to `var`, runs the block, then calls `expr.__exit__(exc_type, exc_val, exc_tb)` — even if an exception occurs."
    },
    {
     "t": "h4",
     "text": "Difference between context manager and `try/finally`."
    },
    {
     "t": "p",
     "text": "Context managers are reusable and composable; `try/finally` is inline. `contextlib.contextmanager` lets you write a context manager as a generator."
    },
    {
     "t": "h4",
     "text": "Implement your own context manager."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from contextlib import contextmanager\n\n@contextmanager\ndef timer():\n    import time\n    start = time.time()\n    try:\n        yield\n    finally:\n        print(f\"Elapsed: {time.time() - start:.3f}s\")\n\nwith timer():\n    sum(range(10_000_000))",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "What is dynamic attribute lookup?"
    },
    {
     "t": "p",
     "text": "Python resolves attribute access in this order: 1. Data descriptors on the class (e.g., `property`). 2. Instance `__dict__`. 3. Non-data descriptors and other class attributes. 4. `__getattr__` (if defined, called on failure)."
    },
    {
     "t": "h4",
     "text": "Explain `__dict__`."
    },
    {
     "t": "p",
     "text": "Each instance has a `__dict__` (unless `__slots__` is used) storing its attributes. The class also has a `__dict__` (actually `mappingproxy`) storing class-level attributes and methods."
    },
    {
     "t": "h4",
     "text": "Explain `__slots__` in depth."
    },
    {
     "t": "p",
     "text": "`__slots__` replaces the instance `__dict__` with a fixed set of slot descriptors defined at the class level. Benefits: ~40–50% less memory per instance (no dict overhead), slightly faster attribute access. Drawbacks: no dynamic attributes, pickling works with the default protocol (2+), though very old protocols need `__getstate__`/`__setstate__`; you also lose `__weakref__` unless you list it, multiple inheritance with slots can be tricky. Use for value-object-like classes created in bulk (e.g., data records, nodes)."
    }
   ]
  },
  {
   "t": "drill",
   "n": "10",
   "level": "advanced",
   "q": "Python Coding Questions",
   "body": [
    {
     "t": "h4",
     "text": "Implement an LRU cache."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import OrderedDict\nfrom threading import Lock\n\nclass LRUCache:\n    def __init__(self, capacity: int):\n        self.cap = capacity\n        self.cache = OrderedDict()\n        self.lock = Lock()\n\n    def get(self, key):\n        with self.lock:\n            if key not in self.cache:\n                return -1\n            self.cache.move_to_end(key)\n            return self.cache[key]\n\n    def put(self, key, value):\n        with self.lock:\n            if key in self.cache:\n                self.cache.move_to_end(key)\n            self.cache[key] = value\n            if len(self.cache) > self.cap:\n                self.cache.popitem(last=False)",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Implement a custom iterator."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class Range:\n    def __init__(self, start, stop):\n        self.current = start\n        self.stop = stop\n\n    def __iter__(self):\n        return self\n\n    def __next__(self):\n        if self.current >= self.stop:\n            raise StopIteration\n        val = self.current\n        self.current += 1\n        return val",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Implement a custom context manager."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class ManagedFile:\n    def __init__(self, path, mode):\n        self.path = path\n        self.mode = mode\n\n    def __enter__(self):\n        self.file = open(self.path, self.mode)\n        return self.file\n\n    def __exit__(self, exc_type, exc_val, exc_tb):\n        self.file.close()\n        return False  # don't suppress exceptions",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Implement a singleton."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class Singleton:\n    _instance = None\n\n    def __new__(cls, *args, **kwargs):\n        if cls._instance is None:\n            cls._instance = super().__new__(cls)\n        return cls._instance\n\n# Thread-safe version\nfrom threading import Lock\nclass ThreadSafeSingleton:\n    _instance = None\n    _lock = Lock()\n\n    def __new__(cls):\n        with cls._lock:\n            if cls._instance is None:\n                cls._instance = super().__new__(cls)\n        return cls._instance",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Implement a thread-safe counter."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from threading import Lock\n\nclass Counter:\n    def __init__(self):\n        self._value = 0\n        self._lock = Lock()\n\n    def increment(self):\n        with self._lock:\n            self._value += 1\n\n    @property\n    def value(self):\n        with self._lock:\n            return self._value",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Find memory-efficient ways to process a 10GB file."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "# 1. Generator-based line processing\ndef process_lines(filepath):\n    with open(filepath, 'r') as f:\n        for line in f:  # file objects are iterators\n            yield line.strip()\n\n# 2. Chunked binary read\ndef read_chunks(filepath, chunk_size=1024*1024):\n    with open(filepath, 'rb') as f:\n        while chunk := f.read(chunk_size):\n            yield chunk\n\n# 3. Memory-mapped files (random access)\nimport mmap\nwith open(filepath, 'rb') as f:\n    with mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ) as mm:\n        # treat as a byte string, no full load\n        pass",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Reverse a string without slicing."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "def reverse(s):\n    chars = list(s)\n    l, r = 0, len(chars) - 1\n    while l < r:\n        chars[l], chars[r] = chars[r], chars[l]\n        l += 1; r -= 1\n    return ''.join(chars)",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Flatten a nested list."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "def flatten(lst):\n    for item in lst:\n        if isinstance(item, list):\n            yield from flatten(item)\n        else:\n            yield item\n\n# Usage\nlist(flatten([1, [2, [3, 4]], 5]))  # [1, 2, 3, 4, 5]",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Deep merge two dictionaries."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "def deep_merge(base: dict, override: dict) -> dict:\n    result = base.copy()\n    for key, val in override.items():\n        if key in result and isinstance(result[key], dict) and isinstance(val, dict):\n            result[key] = deep_merge(result[key], val)\n        else:\n            result[key] = val\n    return result",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Group anagrams."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from collections import defaultdict\n\ndef group_anagrams(words):\n    groups = defaultdict(list)\n    for word in words:\n        key = tuple(sorted(word))\n        groups[key].append(word)\n    return list(groups.values())",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Detect circular references."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "def has_cycle(obj, path=None):\n    \"\"\"True if obj can reach itself. Tracks only the CURRENT path, so an\n    object shared by two branches (a DAG, not a cycle) is not a false positive.\"\"\"\n    if path is None:\n        path = set()\n    if isinstance(obj, dict):\n        children = obj.values()\n    elif isinstance(obj, (list, tuple, set)):\n        children = obj\n    else:\n        return False\n    if id(obj) in path:\n        return True\n    path.add(id(obj))\n    found = any(has_cycle(child, path) for child in children)\n    path.discard(id(obj))          # backtrack\n    return found\n\nshared = [1]\nprint(has_cycle([shared, shared]))   # False: shared twice, no cycle\nloop = []; loop.append(loop)\nprint(has_cycle(loop))               # True",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Implement rate limiting."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "import time\nfrom threading import Lock\n\nclass RateLimiter:\n    def __init__(self, max_calls: int, period: float):\n        self.max_calls = max_calls\n        self.period = period\n        self.calls = []\n        self.lock = Lock()\n\n    def is_allowed(self) -> bool:\n        with self.lock:\n            now = time.monotonic()\n            self.calls = [t for t in self.calls if now - t < self.period]\n            if len(self.calls) < self.max_calls:\n                self.calls.append(now)\n                return True\n            return False",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Implement retry decorator."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "import time\nfrom functools import wraps\n\ndef retry(max_attempts=3, delay=1.0, exceptions=(Exception,)):\n    def decorator(func):\n        @wraps(func)\n        def wrapper(*args, **kwargs):\n            for attempt in range(1, max_attempts + 1):\n                try:\n                    return func(*args, **kwargs)\n                except exceptions as e:\n                    if attempt == max_attempts:\n                        raise\n                    time.sleep(delay * 2 ** (attempt - 1))  # exponential backoff: 1s, 2s, 4s...\n        return wrapper\n    return decorator",
     "numbered": false
    },
    {
     "t": "h4",
     "text": "Implement caching decorator."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "from functools import wraps\n\ndef memoize(func):\n    cache = {}\n    @wraps(func)\n    def wrapper(*args):\n        if args not in cache:\n            cache[args] = func(*args)\n        return cache[args]\n    return wrapper\n\n# Or use built-in:\nfrom functools import lru_cache\n@lru_cache(maxsize=128)\ndef fib(n):\n    return n if n < 2 else fib(n-1) + fib(n-2)",
     "numbered": false
    }
   ]
  },
  {
   "t": "drill",
   "n": "11",
   "level": "expert",
   "q": "Senior-Level Follow-ups",
   "terms": [
    "Dynamic typing",
    "GIL",
    "Interpreted bytecode",
    "Boxing",
    "Dynamic dispatch",
    "asyncio + asyncpg"
   ],
   "body": [
    {
     "t": "h4",
     "text": "Why is Python slow compared to Java/C++?"
    },
    {
     "t": "ol",
     "items": [
      "**Dynamic typing:** every operation requires type checks at runtime.",
      "**GIL:** prevents true CPU parallelism.",
      "**Interpreted bytecode:** no ahead-of-time native compilation.",
      "**Boxing:** every value is a heap-allocated object with overhead.",
      "**Dynamic dispatch:** attribute lookup is indirect (dict-based)."
     ]
    },
    {
     "t": "h4",
     "text": "What happens internally during import?"
    },
    {
     "t": "ol",
     "items": [
      "Check `sys.modules` cache — return if already imported.",
      "Find the module via `sys.path` (file finders/loaders).",
      "Create a module object and add to `sys.modules`.",
      "Compile source to bytecode (check `.pyc` cache).",
      "Execute the module's top-level code.",
      "Return the module object."
     ]
    },
    {
     "t": "h4",
     "text": "Explain Python namespaces."
    },
    {
     "t": "p",
     "text": "A namespace is a mapping from names to objects. Each module, function, class has its own namespace. `globals()` returns the module namespace; `locals()` returns the current scope's namespace."
    },
    {
     "t": "h4",
     "text": "LEGB rule."
    },
    {
     "t": "p",
     "text": "Python resolves names in this order: **Local → Enclosing → Global → Built-in**. The first matching scope wins."
    },
    {
     "t": "h4",
     "text": "Global vs nonlocal."
    },
    {
     "t": "ul",
     "items": [
      "`global x`: declares that `x` refers to the module-level variable.",
      "`nonlocal x`: declares that `x` refers to the nearest enclosing function scope (used in closures to rebind)."
     ]
    },
    {
     "t": "h4",
     "text": "How does Python module loading work?"
    },
    {
     "t": "p",
     "text": "Python uses a `Finder` + `Loader` system (`importlib`). Finders (in `sys.meta_path`) locate modules; loaders execute them. Custom importers can load from zip files, databases, or URLs by adding to `sys.meta_path` or `sys.path_hooks`."
    },
    {
     "t": "h4",
     "text": "Circular imports and solutions."
    },
    {
     "t": "p",
     "text": "Occur when module A imports B and B imports A. Partially-initialised modules can cause `ImportError` or missing attributes. Solutions: - Restructure code to remove the cycle. - Move imports inside functions (lazy import). - Use `importlib.import_module()` lazily. - Use `TYPE_CHECKING` guard for type-annotation-only imports."
    },
    {
     "t": "h4",
     "text": "How does pip work?"
    },
    {
     "t": "p",
     "text": "`pip` resolves package dependencies using a backtracking resolver, downloads sdist/wheel files from PyPI (or other indexes), verifies checksums, and installs them into `site-packages`. It uses `wheel` for binary distribution, falling back to building from source."
    },
    {
     "t": "h4",
     "text": "How does virtualenv work?"
    },
    {
     "t": "p",
     "text": "Creates an isolated Python environment with its own `site-packages`, `pip`, and Python binary. The `activate` script prepends the venv's `bin/` to `PATH` so the venv's Python and pip are used. The venv's `pyvenv.cfg` tells Python to ignore the system `site-packages`. `venv` is built-in since Python 3.3."
    },
    {
     "t": "h4",
     "text": "What Python features have you used recently and why?"
    },
    {
     "t": "p",
     "text": "*(Example answer for interviews)*"
    },
    {
     "t": "p",
     "text": "Recently I've heavily used: - **`asyncio` + `asyncpg`** for non-blocking PostgreSQL queries in a sports data pipeline, achieving high throughput without thread overhead. - **`dataclasses`** for structured data models (match records, momentum snapshots) — cleaner than namedtuples with mutation support. - **`functools.lru_cache`** for caching season/stage lookups that are frequently repeated. - **Generator pipelines** for processing large match datasets without loading all data into memory. - **`contextlib.asynccontextmanager`** for managing async DB connections cleanly. - **`typing.Protocol`** to define contracts for data fetchers without coupling to specific implementations."
    }
   ]
  }
 ],
 "takeaways": []
});
