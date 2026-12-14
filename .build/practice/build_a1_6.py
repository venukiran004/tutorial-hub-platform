"""Academy 1.6 — Pythonic code and OOP in practice."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, code, emit, solution  # noqa: E402

STAGES = ["lines()", "parse()", "big()", "consumer"]


def pipeline_frames():
    """Run a real three-stage generator pipeline with recording, one frame per event."""
    events = []
    src = ["3", "x", "12", "7", "40"]

    def lines():
        for s in src:
            events.append((0, f"lines() yields {s!r}", None))
            yield s

    def parse(it):
        for s in it:
            if s.isdigit():
                events.append((1, f"parse() turns {s!r} into {int(s)} and yields it", None))
                yield int(s)
            else:
                events.append((1, f"parse() drops {s!r}: not a number, so it asks lines() for the next value", None))

    def big(it):
        for n in it:
            if n >= 10:
                events.append((2, f"big() passes {n} on: it is at least 10", None))
                yield n
            else:
                events.append((2, f"big() drops {n} and pulls again", None))

    out = []
    gen = big(parse(lines()))
    events.append((3, "The consumer calls next(): big() asks parse(), which asks lines(). Nothing ran before this.", None))
    for n in gen:
        out.append(n)
        events.append((3, f"The consumer receives {n}. Only one item has been in flight at a time.", list(out)))
    events.append((3, "lines() is exhausted, so StopIteration flows up the chain and the for loop ends.", list(out)))

    fr = [{"cells": STAGES, "vars": "gen = big(parse(lines()))",
           "note": "Creating the pipeline runs no code at all: each call just builds a generator object, paused before its first line."}]
    got = []
    for stage, note, o in events:
        if o is not None:
            got = o
        fr.append({"cells": STAGES, "ptr": {"▶": stage}, "tone": {"accent": [stage]},
                   "rows": [{"label": "received", "items": got or ["—"]}], "note": note})
    return fr


T_PIPE = TRACE("array", "A generator pipeline, one value at a time",
               "Each box is a stage; the marker shows which one is running. Values are pulled from the right: the consumer asks big(), big() asks parse(), parse() asks lines(). Recorded from a real run.",
               pipeline_frames())

PYTHONIC = code("pythonic.py", '''
nums = [4, 7, 1, 8, 3, 8]
names = ["ana", "bo", "cy"]
scores = [88, 92, 75]

squares = [n * n for n in nums if n % 2 == 0]           # list comprehension with a filter
first_letter = {name: name[0].upper() for name in names}  # dict comprehension
unique_parity = {n % 2 for n in nums}                    # set comprehension
total = sum(n * n for n in nums)                         # generator expression: no list built
print(squares, first_letter, unique_parity, total)

for rank, (name, score) in enumerate(zip(names, scores), start=1):
    print(rank, name, score)
print(dict(zip(names, scores)), list(zip(*[(1, "a"), (2, "b")])))   # zip(*pairs) unzips

people = [("ana", 31, "eng"), ("bo", 25, "ops"), ("cy", 31, "eng")]
print(sorted(people, key=lambda p: (-p[1], p[0])))        # age descending, then name
print(any(n > 7 for n in nums), all(n > 0 for n in nums), max(people, key=lambda p: p[1])[0])
print(list(zip([1, 2, 3], "ab")))
try:
    list(zip([1, 2, 3], "ab", strict=True))
except ValueError as e:
    print("ValueError:", e)
''', caption="zip stops at the shortest input, silently. Since Python 3.10, strict=True turns a length mismatch into an error, which is usually what you want for data that should line up.")

GENS = code("generators.py", '''
import sys

def countdown(n):
    print("  (starting)")
    while n > 0:
        yield n                    # pause here; resume on the next next()
        n -= 1
    print("  (finished)")

g = countdown(3)
print("created, nothing printed yet")
print(next(g)); print(next(g)); print(list(g))

squares_list = [i * i for i in range(1_000_000)]
squares_gen = (i * i for i in range(1_000_000))
print(sys.getsizeof(squares_list), "bytes for the list,", sys.getsizeof(squares_gen), "for the generator")

def chunks(it, size):
    """Yield lists of up to `size` items from any iterable, lazily."""
    batch = []
    for x in it:
        batch.append(x)
        if len(batch) == size:
            yield batch
            batch = []
    if batch:
        yield batch
print(list(chunks(range(7), 3)))

gen = (n for n in range(3))
print(sum(gen), sum(gen))          # a generator is used up after one pass
''', caption="sys.getsizeof counts only the list object itself (its array of 1,000,000 pointers), not the int objects it points to; the true total is larger. The generator holds one frame regardless of n.")

OOP = code("bank_account.py", '''
from abc import ABC, abstractmethod

class InsufficientFunds(Exception):
    pass

class Account:
    interest_rate = 0.01                       # class variable: shared by every instance
    _next_id = 1

    def __init__(self, owner: str, balance: float = 0.0):
        if balance < 0:
            raise ValueError("opening balance cannot be negative")
        self.owner = owner                      # instance variables
        self._balance = balance                 # leading underscore: internal by convention
        self.id = Account._next_id
        Account._next_id += 1

    @property
    def balance(self):                          # read-only from outside
        return self._balance

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("deposit must be positive")
        self._balance += amount
        return self

    def withdraw(self, amount):
        if amount > self._balance:
            raise InsufficientFunds(f"balance {self._balance}, asked for {amount}")
        self._balance -= amount
        return self

    @classmethod
    def from_csv(cls, line: str):               # alternative constructor; cls is the subclass if called on one
        owner, bal = line.split(",")
        return cls(owner.strip(), float(bal))

    @staticmethod
    def valid_owner(name: str) -> bool:         # no self, no cls: a function that lives here
        return bool(name.strip())

    def __repr__(self):
        return f"{type(self).__name__}({self.owner!r}, {self._balance})"

    def __eq__(self, other):
        return isinstance(other, Account) and self.id == other.id

    def __hash__(self):
        return hash(self.id)

class Savings(Account):
    interest_rate = 0.03                        # overrides the class variable

    def withdraw(self, amount):                 # method overriding with super()
        if amount > 500:
            raise ValueError("savings withdrawals are limited to 500")
        return super().withdraw(amount)

a = Account("ana", 100).deposit(50)
s = Savings.from_csv("bo, 1000")
print(a, s, a.balance, s.interest_rate, Account.interest_rate, Account.valid_owner("  "))
for acct, amt in ((a, 500), (s, 600)):
    try:
        acct.withdraw(amt)
    except (InsufficientFunds, ValueError) as e:
        print(type(e).__name__, "-", e)
try:
    a.balance = 10**6
except AttributeError as e:
    print("AttributeError:", e)
print(Savings.__mro__)

class Shape(ABC):
    @abstractmethod
    def area(self) -> float: ...
    def describe(self):
        return f"{type(self).__name__} with area {self.area():.2f}"

class Circle(Shape):
    def __init__(self, r): self.r = r
    def area(self): return 3.141592653589793 * self.r ** 2

class Square(Shape):
    def __init__(self, s): self.s = s
    def area(self): return self.s ** 2

print([sh.describe() for sh in (Circle(1), Square(3))])       # polymorphism
try:
    Shape()
except TypeError as e:
    print("TypeError:", e)
''', caption="from_csv is a classmethod, so Savings.from_csv builds a Savings, not an Account. __eq__ and __hash__ are defined together: overriding __eq__ alone would make instances unhashable.")

DATACLASS = code("dataclasses_demo.py", '''
from dataclasses import dataclass, field, asdict
from functools import total_ordering

@dataclass(frozen=True, order=True)
class Version:
    major: int
    minor: int = 0
    patch: int = 0

    @classmethod
    def parse(cls, s: str) -> "Version":
        return cls(*map(int, s.split(".")))

    def __str__(self):
        return f"{self.major}.{self.minor}.{self.patch}"

vs = [Version.parse(s) for s in ["1.10.0", "1.2.3", "1.2", "0.9.9"]]
print(sorted(vs), max(vs), str(max(vs)), Version(1, 2) == Version.parse("1.2.0"))
print(sorted(["1.10.0", "1.2.3", "1.2", "0.9.9"]))       # string order is wrong for versions

@dataclass
class Cart:
    owner: str
    items: list[str] = field(default_factory=list)    # never items: list = []
    def add(self, item): self.items.append(item); return self

print(Cart("ana").add("pen"), Cart("bo"), asdict(Cart("cy", ["ink"])))
try:
    vs[0].major = 2
except Exception as e:
    print(type(e).__name__, "-", e)

class Matrix2:
    """Operator overloading: __matmul__ for @, __len__, __getitem__ and __iter__."""
    def __init__(self, rows): self.rows = rows
    def __matmul__(self, o):
        return Matrix2([[sum(a * b for a, b in zip(r, c)) for c in zip(*o.rows)] for r in self.rows])
    def __getitem__(self, ij): return self.rows[ij[0]][ij[1]]
    def __iter__(self): return iter(self.rows)
    def __len__(self): return len(self.rows)
    def __repr__(self): return f"Matrix2({self.rows})"
m = Matrix2([[1, 1], [1, 0]])
print(m @ m @ m, (m @ m)[0, 1], len(m), list(m))
''', caption="order=True compares fields in declaration order as a tuple, which is exactly right for versions. Sorting the strings puts \"1.10.0\" before \"1.2\", because '1' < '2' character by character.")

DRILLS = [
    DRILL("P1", "Rewrite this loop as one readable expression", "beginner", [
        code("loop.py", '''
result = []
for w in ["Apple", "kiwi", "Banana", "fig"]:
    if len(w) > 3:
        result.append(w.lower())
print(result)
'''),
        DISCLOSE("**Solution**", code("comprehension.py", '''
words = ["Apple", "kiwi", "Banana", "fig"]
print([w.lower() for w in words if len(w) > 3])
'''), P("A comprehension reads as \"what, from where, under which condition\". Keep it to one for and one if; past that, a loop is clearer.")),
    ]),
    DRILL("P2", "What does this print?", "intermediate", [
        code("class_var_trap.py", '''
class Team:
    members = []
    def __init__(self, name): self.name = name
    def join(self, who): self.members.append(who)

a, b = Team("a"), Team("b")
a.join("ana"); b.join("bo")
print(a.members, Team.members is b.members)
''', out=False),
        DISCLOSE("**Answer**", code("class_var_trap_answer.py", '''
class Team:
    members = []
    def __init__(self, name): self.name = name
    def join(self, who): self.members.append(who)

a, b = Team("a"), Team("b")
a.join("ana"); b.join("bo")
print(a.members, Team.members is b.members)
'''), P("`members` is a class variable, one list shared by every Team. `self.members.append` mutates it rather than creating an instance attribute. Fix: `self.members = []` in __init__.")),
    ], prompt=[P("Predict the output before opening the answer.")], kind="predict"),
    DRILL("P3", "Make a class iterable and usable with len() and in", "intermediate", [
        HINTS("`for` uses __iter__; `len` uses __len__; `in` uses __contains__ if present, otherwise it iterates."),
        DISCLOSE("**Solution**", code("playlist.py", '''
class Playlist:
    def __init__(self, *songs): self._songs = list(songs)
    def __iter__(self): return iter(self._songs)
    def __len__(self): return len(self._songs)
    def __contains__(self, song): return song.casefold() in (s.casefold() for s in self._songs)
    def __repr__(self): return f"Playlist{tuple(self._songs)}"

p = Playlist("Intro", "Blue", "Outro")
print(len(p), "blue" in p, [s.upper() for s in p], p, bool(Playlist()))
'''), P("An empty Playlist is falsy because Python falls back to __len__ when there is no __bool__.")),
    ]),
]

EX_SOL = solution("inventory.py", '''
from dataclasses import dataclass, field

class OutOfStock(Exception):
    pass

@dataclass(frozen=True)
class Product:
    sku: str
    name: str
    price_cents: int                       # money as integer cents, never float

    def __post_init__(self):
        if self.price_cents < 0:
            raise ValueError("price cannot be negative")

@dataclass
class Inventory:
    _stock: dict[str, int] = field(default_factory=dict)
    _products: dict[str, Product] = field(default_factory=dict)

    def add(self, product: Product, qty: int = 1) -> None:
        if qty <= 0:
            raise ValueError("qty must be positive")
        self._products[product.sku] = product
        self._stock[product.sku] = self._stock.get(product.sku, 0) + qty

    def remove(self, sku: str, qty: int = 1) -> None:
        have = self._stock.get(sku, 0)
        if qty > have:
            raise OutOfStock(f"{sku}: have {have}, need {qty}")
        self._stock[sku] = have - qty

    def value_cents(self) -> int:
        return sum(self._products[s].price_cents * q for s, q in self._stock.items())

    def __len__(self):
        return sum(self._stock.values())

    def __contains__(self, sku):
        return self._stock.get(sku, 0) > 0

inv = Inventory()
pen, ink = Product("P1", "pen", 150), Product("I1", "ink", 899)
inv.add(pen, 10); inv.add(ink, 2); inv.remove("P1", 3)
print(len(inv), "P1" in inv, "Z9" in inv, f"${inv.value_cents() / 100:.2f}")
for bad in (lambda: inv.remove("I1", 5), lambda: Product("X", "x", -1), lambda: inv.add(pen, 0)):
    try:
        bad()
    except (OutOfStock, ValueError) as e:
        print(type(e).__name__, "-", e)
inv.remove("I1", 2); print("I1" in inv, len(inv))

import random
rng = random.Random(0)
model, inv2 = {}, Inventory()                 # oracle: a plain dict of counts
for _ in range(5000):
    sku = rng.choice("ABC"); q = rng.randint(1, 4)
    if rng.random() < 0.5:
        inv2.add(Product(sku, sku, 100), q); model[sku] = model.get(sku, 0) + q
    else:
        try:
            inv2.remove(sku, q); model[sku] -= q
        except OutOfStock:
            assert model.get(sku, 0) < q
    assert len(inv2) == sum(model.values())
print("5,000 random operations agree with a dict of counts")
''', [
    P("**Design choices.** Product is a frozen dataclass: a value object that can be a dict key. Money is integer cents, because 0.1 + 0.2 != 0.3 in floats. Inventory keeps its dicts private and exposes behaviour (add, remove, value) plus `len` and `in`."),
    P("**Validation.** Bad input raises at the boundary: a negative price in __post_init__, a non-positive quantity in add, too few items in remove with a domain-specific OutOfStock exception that callers can catch separately from ValueError."),
    P("**Testing.** Besides the examples, 5,000 random add and remove calls run against a plain dict of counts, checking the total after every operation and that OutOfStock is raised exactly when the model says stock is short."),
])

lesson = {
    "id": "a1.6",
    "lede": "Pythonic code says what it computes and lets the language do the bookkeeping: **comprehensions, generators, enumerate, zip, sort keys, any and all**. Object-oriented code groups data with the rules that keep it valid: **classes, properties, class and static methods, inheritance, abstract base classes, magic methods and dataclasses**. This lesson practises both, with a step-through of a generator pipeline recorded from a real run.",
    "objectives": [
        "Replace accumulate-in-a-loop code with comprehensions and generator expressions where it reads better",
        "Explain lazy evaluation and use generators to process data one item at a time",
        "Design a class with validation, a read-only property, class and static methods and useful dunders",
        "Use inheritance, super() and abstract base classes, and read an MRO",
        "Choose a dataclass (frozen, ordered, with default_factory) for plain data",
    ],
    "prerequisites": ["a1.5"],
    "blocks": [
        H2("01", "pythonic", "Pythonic code", "Comprehensions, enumerate, zip, sort keys"),
        PYTHONIC,
        TABLE(["Instead of", "Write", "Why"], [
            ["`for i in range(len(xs)): x = xs[i]`", "`for i, x in enumerate(xs)`", "No index arithmetic to get wrong"],
            ["`result = []` + loop + append", "`[f(x) for x in xs if p(x)]`", "One expression, no mutation"],
            ["`sum([x * x for x in xs])`", "`sum(x * x for x in xs)`", "No temporary list"],
            ["`if len(xs) == 0:`", "`if not xs:`", "Works for any empty container"],
            ["sort then reverse", "`sorted(xs, key=..., reverse=True)` or a negated key", "One stable sort"],
            ["`flag = False` + loop + break", "`any(p(x) for x in xs)`", "Stops at the first True"],
        ]),

        H2("02", "generators", "Iterators and generators", "Lazy, one item at a time"),
        P("A generator function contains `yield`. Calling it returns a generator object without running any of its code; each `next()` runs until the next `yield` and pauses there with all its local variables intact. Chained generators form a pipeline in which only one item is in flight at a time, whatever the size of the input."),
        T_PIPE,
        GENS,
        CALLOUT("trap", "A generator can only be consumed once",
                "`sum(gen)` then `sum(gen)` gives the total, then 0: the second call finds the generator exhausted and raises no error. If you need two passes, make a list, or call the generator function again to get a fresh generator."),

        H2("03", "oop", "Classes in practice", "Validation, properties, class methods, inheritance, ABCs"),
        OOP,
        TABLE(["Kind", "First parameter", "Use for"], [
            ["instance method", "self", "Behaviour that reads or changes one object"],
            ["@classmethod", "cls", "Alternative constructors; anything that should respect subclasses"],
            ["@staticmethod", "none", "A helper that belongs with the class but needs no object"],
            ["@property", "self", "A computed or read-only attribute, with validation in a setter"],
        ]),
        DATACLASS,
        CALLOUT("insight", "Composition before inheritance",
                "Inherit when the subclass truly is a kind of the parent and can be used anywhere the parent is (Savings is an Account). When one object merely uses another, give it an attribute instead: an Inventory has products, it is not a dict. Deep inheritance trees make behaviour hard to trace; the MRO tells you the lookup order when you must."),

        H2("04", "practice", "Practice", "Three more with graded hints"),
        *DRILLS,

        {"t": "exercise", "kind": "Design", "title": "An inventory with validation and tests", "difficulty": "intermediate", "minutes": 40,
         "body": [P("Model products and an inventory. Products have a SKU, name and price; the inventory adds and removes stock, reports total value, supports `len(inv)` (items in stock) and `sku in inv`, and refuses invalid operations with clear exceptions.")],
         "requirements": [
             "Make Product an immutable value (a frozen dataclass) and store money as integer cents",
             "Raise a custom OutOfStock exception when removing more than is held",
             "Reject negative prices and non-positive quantities",
             "Implement __len__ and __contains__",
             "Test with thousands of random operations against a plain dict",
         ],
         "hint": "Keep two dicts inside Inventory: SKU to Product and SKU to count.",
         "solution": EX_SOL},

        CALLOUT("scenario", "Every user shared one shopping cart",
                "**Symptom.** In a small web app, items added by one user appeared in every other user's cart, but only after the server had been running a while; tests, which created one cart each, passed.",
                "**Mechanism.** The Cart class declared `items = []` at class level, so all instances appended to the same list. A second version used `def __init__(self, items=[])`, the mutable-default trap, with the same result.",
                "**Fix.** A dataclass with `items: list[str] = field(default_factory=list)` (dataclasses refuse a bare `= []` default for exactly this reason), and a test that creates two carts and checks that adding to one leaves the other empty."),
    ],
    "takeaways": [
        "A comprehension is **what, from where, under which condition**; past one for and one if, use a loop.",
        "**enumerate** and **zip** replace index arithmetic; use `zip(strict=True)` when lengths must match.",
        "Sort with a **key**, and negate numeric parts for mixed directions.",
        "Generators are **lazy** and **single-use**; chain them to process unbounded data in constant memory.",
        "Validate in **__init__** or **__post_init__** and expose read-only state with **@property**.",
        "**@classmethod** constructors respect subclasses; **@staticmethod** needs no object.",
        "Override **__eq__** and **__hash__** together; use **ABC** to require methods in subclasses.",
        "Use **dataclasses** for plain data, with `default_factory` for mutable fields.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "What happens when you call a generator function?",
         "options": ["Its body runs up to the first yield and pauses", "It returns a generator and runs none of its code", "Its body runs to completion and returns a list", "It raises StopIteration at once when it is empty"], "answer": 1,
         "why": "The body only starts on the first next(). That is why the pipeline in this lesson does no work until the consumer asks for a value."},
        {"stem": "Why does `Savings.from_csv(...)` return a Savings rather than an Account?",
         "options": ["Savings overrides from_csv", "from_csv is a classmethod, so cls is Savings", "Python always constructs the most derived class", "Because of the class variable interest_rate"], "answer": 1,
         "why": "A classmethod receives the class it was called on as cls, and from_csv calls cls(...). A staticmethod hard-coding Account(...) would lose the subclass."},
        {"stem": "A class defines __eq__ but not __hash__. What happens when you put an instance in a set?",
         "options": ["It uses id() as the hash", "TypeError: unhashable type", "It works, comparing with __eq__ only", "It hashes all the attributes"], "answer": 1,
         "why": "Defining __eq__ sets __hash__ to None, so instances become unhashable. Define __hash__ from the same fields __eq__ compares, or use a frozen dataclass."},
        {"stem": "`sorted([\"1.10.0\", \"1.2\"])` gives?",
         "options": ["[\"1.2\", \"1.10.0\"]", "[\"1.10.0\", \"1.2\"]", "A TypeError", "[\"1.2\", \"1.10\"]"], "answer": 1,
         "why": "Strings compare character by character, and at the third character '1' < '2'. Parse into tuples or an ordered dataclass to compare versions numerically."},
    ]},
    "interview": {"title": "In an interview", "sub": "These questions separate syntax from design.", "questions": [
        {"level": "core", "q": "List comprehension or generator expression: how do you choose?",
         "strong": "Memory and number of passes.",
         "answer": [P("A list comprehension builds every item now, so it costs O(n) memory but can be indexed and iterated many times. A generator expression produces items on demand in O(1) memory but only once. Feed a generator straight into sum, any, max or a for loop; build a list when you need len, indexing or a second pass.")]},
        {"level": "core", "q": "What is the difference between a class variable and an instance variable, and what goes wrong?",
         "strong": "Shared vs per-object; mutable class variables leak state.",
         "answer": [P("A class variable lives on the class and is shared; an instance variable is set on self, usually in __init__. Reading self.x falls back to the class. Assigning self.x = ... creates an instance variable that shadows it, but mutating a shared list (self.items.append) changes it for everyone.")]},
        {"level": "advanced", "q": "Explain the MRO and what super() does in multiple inheritance.",
         "strong": "C3 linearisation; super() calls the next class in the MRO, not the parent.",
         "answer": [P("The method resolution order is a single list of classes computed by C3 linearisation: each class appears before its bases, and the order of bases is respected. super() calls the next class in the instance's MRO, which in a diamond may be a sibling rather than the parent, so cooperative classes all call super() and accept `**kwargs`.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/01_worked/a1.6.js", "Pythonic Code and OOP")
