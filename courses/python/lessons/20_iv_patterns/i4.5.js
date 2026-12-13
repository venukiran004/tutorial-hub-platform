/* ============================================================================
   INTERVIEW: DESIGN PATTERNS & SOLID i4.5 — Architectural Patterns
   ----------------------------------------------------------------------------
   Theory interview questions: the ones you answer out loud. Anything that
   asks for a program lives in the Coding Practice course instead.
   ========================================================================= */
EC.receiveLesson({
 "id": "i4.5",
 "lede": "**10 interview questions on architectural patterns**, with the answers folded away. Say your answer out loud first — recognising an answer and being able to give one are different skills, and only the second survives a follow-up.",
 "objectives": [
  "Answer 10 questions on architectural patterns without prompting",
  "Name the force each pattern resolves, not only its shape",
  "Say when the pattern is the wrong choice",
  "Give the Python-idiomatic form rather than the textbook one"
 ],
 "prerequisites": [
  "4.11",
  "4.12"
 ],
 "blocks": [

    {"kind": "layers", "title": "The architectural shape most questions assume", "caption": "Dependencies point **inward**: the domain knows nothing about the database or the web layer. That single rule is what makes the layers testable, and it is what an interviewer is checking you can state.", "items": [{"label": "the web layer", "sub": "HTTP, serialisation, status codes — no business rules", "tone": "teal", "side": "outermost"}, {"label": "application services", "sub": "use cases, transactions, orchestration", "tone": "accent", "side": "↓ depends"}, {"label": "the domain", "sub": "entities and rules — knows nothing below it", "tone": "good", "side": "the core"}, {"label": "infrastructure", "sub": "the database, queues, third parties — behind interfaces", "tone": "warn", "side": "injected"}], "t": "diagram", "id": "dg-i4_5-top-0"},























  {
   "t": "callout",
   "kind": "note",
   "title": "How to use this set",
   "body": [
    {
     "t": "ul",
     "items": [
      "**Answer out loud before revealing.** An answer you can only recognise is one you cannot give under pressure.",
      "**Name the force the pattern resolves.** \"It decouples things\" is not an answer; \"it stops the conditional growing every time we add a payment provider\" is.",
      "**Be willing to say \"none of them\".** The strongest answer to a pattern question is often a function, a dict, or a generator."
     ]
    }
   ]
  },
  {
   "t": "drill",
   "n": "1",
   "level": "intermediate",
   "q": "What is Dependency Injection and how does it improve testability?",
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
     "text": "DI means passing collaborators into an object rather than constructing them inside it."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "class Pipeline:\n    def __init__(self, loader, model): self.loader, self.model = loader, model",
     "numbered": false
    },
    {
     "t": "p",
     "text": "In tests you inject mocks/fakes for `loader` and `model` with no changes to `Pipeline`, isolating the unit under test."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** DI removes hard-coded dependencies, making components swappable and tests fast and deterministic."
    }
   ]
  },
  {
   "t": "drill",
   "n": "2",
   "level": "advanced",
   "q": "What is the Repository pattern, and how does Unit of Work extend it?",
   "terms": [
    "Answer",
    "Repository",
    "Unit of Work",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "A **Repository** exposes a collection-like interface (`find_by_id`, `find_all`, `save`, `delete`) over a data store, so business logic never touches SQL/ORM details and can be tested with an in-memory implementation."
    },
    {
     "t": "p",
     "text": "A **Unit of Work** sits alongside it: it tracks new/dirty/removed entities and flushes them in a single atomic `commit()` (or discards via `rollback()`)."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "uow = UnitOfWork()\nuow.register_new(User(name=\"Bob\"))\nuow.register_dirty(existing_user)\nuow.commit()      # one transactional batch: INSERTs then UPDATEs",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Repository decouples domain from persistence; Unit of Work groups multiple repository changes into one transaction."
    }
   ]
  },
  {
   "t": "drill",
   "n": "3",
   "level": "advanced",
   "q": "Explain the Circuit Breaker pattern and its three states.",
   "terms": [
    "Answer",
    "CLOSED",
    "OPEN",
    "HALF_OPEN",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "A Circuit Breaker guards calls to a failing dependency. It has three states: - **CLOSED:** calls pass through; failures are counted. - **OPEN:** after `failure_threshold` failures, calls fail fast (no call to the dependency) until `recovery_timeout` elapses. - **HALF_OPEN:** after the timeout, one probe call is allowed; success → CLOSED, failure → OPEN again."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "cb = CircuitBreaker(failure_threshold=3, recovery_timeout=5)\ncb.call(remote_api, payload)   # raises fast if the circuit is OPEN",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** It prevents cascading failures and lets a struggling dependency recover instead of being hammered with retries."
    }
   ]
  },
  {
   "t": "drill",
   "n": "4",
   "level": "expert",
   "q": "What is the Saga pattern and when do you use it?",
   "terms": [
    "Answer",
    "compensating action",
    "in reverse order",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "A Saga manages a distributed transaction as a sequence of local steps, each with a **compensating action**. If a step fails, the saga runs the compensations of the already-completed steps **in reverse order** — there is no global rollback."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "saga.add_step(\"charge\",  charge_fn,  refund_fn)\nsaga.add_step(\"ship\",    ship_fn,    cancel_fn)\nsaga.run(context)   # ship fails → refund runs automatically",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Use it across microservices/aggregates where a single ACID transaction isn't possible; correctness comes from compensations, and the system is eventually consistent."
    }
   ]
  },
  {
   "t": "drill",
   "n": "5",
   "level": "expert",
   "q": "What is CQRS, and how does it relate to Event Sourcing?",
   "terms": [
    "Answer",
    "CQRS",
    "applying/projecting events",
    "Event Sourcing",
    "replaying",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "**CQRS** (Command Query Responsibility Segregation) separates the write side (commands that mutate state, often emitting events) from the read side (a query-optimised model). The read model is built by **applying/projecting events** from the write side."
    },
    {
     "t": "p",
     "text": "**Event Sourcing** persists state as an append-only event log; current state is derived by **replaying** events. They pair naturally: events from event sourcing feed CQRS read models."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "for event in write_model.events:   # project onto the read model\n    read_model.apply(event)",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** CQRS optimises reads and writes independently; Event Sourcing gives a full audit trail and time-travel. Both introduce eventual consistency between write and read."
    }
   ]
  },
  {
   "t": "drill",
   "n": "6",
   "level": "advanced",
   "q": "How would you design an extensible Plugin System in Python?",
   "terms": [
    "Answer",
    "registers",
    "hooks",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "Define an abstract `Plugin` interface (`name`, `execute`), and a `PluginManager` that **registers** plugins into a dict and invokes them by name — optionally chaining them or firing **hooks** at named extension points. Plugins can be discovered dynamically with `importlib`."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "pm.register(UppercasePlugin())\npm.execute_chain([\"uppercase\", \"reverse\"], \"hello\")",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** It's the Factory/registry idea applied to extensibility — the core fires hooks; third parties add behaviour without editing the core (Open/Closed)."
    }
   ]
  },
  {
   "t": "drill",
   "n": "7",
   "level": "advanced",
   "q": "What does a Dependency Injection Container add over manual constructor injection?",
   "terms": [
    "Answer",
    "DI container",
    "singletons",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "Manual DI (passing collaborators into constructors) is simplest, but with deep graphs the wiring becomes tedious. A **DI container** maps names → factories, **resolves transitive dependencies recursively**, and manages lifetimes (cache **singletons** vs create per-resolve)."
    },
    {
     "t": "code",
     "lang": "python",
     "code": "c.register(\"logger\",   lambda c: Logger(), singleton=True)\nc.register(\"database\", lambda c: Database(c.resolve(\"logger\")), singleton=True)\nc.resolve(\"user_service\")   # wires the whole graph automatically",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** A container automates wiring and lifetime management for large graphs; for small apps, plain constructor injection is preferable."
    }
   ]
  },
  {
   "t": "drill",
   "n": "8",
   "level": "advanced",
   "q": "Pipeline vs Chain of Responsibility — how do they differ?",
   "terms": [
    "Answer",
    "Pipeline (pipes & filters)",
    "every",
    "Chain of Responsibility",
    "one handles it",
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
      "**Pipeline (pipes & filters):** runs **every** step in order, each transforming the data and passing the result on.",
      "**Chain of Responsibility:** passes a request along handlers until **one handles it** (or all decline); not primarily about transforming data."
     ]
    },
    {
     "t": "code",
     "lang": "python",
     "code": "pipeline | clean | tokenize | remove_stopwords   # all steps run, data flows\nauth.set_next(validate).set_next(handler)         # stops at first handler",
     "numbered": false
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Pipeline = transform-everything sequence; CoR = first-responsible-handler dispatch."
    }
   ]
  },
  {
   "t": "drill",
   "n": "9",
   "level": "intermediate",
   "q": "What is a circuit breaker and when would you use one?",
   "terms": [
    "Answer",
    "circuit breaker",
    "Closed",
    "Open",
    "Half-open",
    "Key takeaway"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "A **circuit breaker** stops sending requests to a dependency that is clearly failing, instead of retrying into a black hole. Like an electrical breaker it has three states:"
    },
    {
     "t": "ul",
     "items": [
      "**Closed:** calls flow normally; failures are counted.",
      "**Open:** after too many failures it \"trips\" — calls fail fast immediately (no network call) for a cooldown period.",
      "**Half-open:** after cooldown it lets a few trial calls through; success closes the circuit, failure re-opens it."
     ]
    },
    {
     "t": "p",
     "text": "This prevents a failing downstream service from tying up all your workers and gives it room to recover."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** Retries handle *transient* blips; circuit breakers handle a dependency that's *down* — fail fast and protect your own service from cascading failure."
    }
   ]
  },
  {
   "t": "drill",
   "n": "10",
   "level": "advanced",
   "q": "What is the Specification pattern, and what does it fix about filtering code?",
   "terms": [
    "Answer",
    "Specification",
    "composable",
    "predicate",
    "and or not",
    "reusable"
   ],
   "body": [
    {
     "t": "p",
     "text": "**Answer:**"
    },
    {
     "t": "p",
     "text": "Specification turns each business rule into a small object that can be combined with `&`, `|` and `~`. Rather than one tangled boolean expression copy-pasted across every query, you build filters out of named, reusable pieces: `high_quality = ScoreAbove(0.8) & ~FromSource(\"web\")`."
    },
    {
     "t": "p",
     "text": "Two things improve immediately. The rules acquire **names**, so `ScoreAbove(0.8)` documents itself where `d[\"score\"] >= 0.8` does not. And they become **testable in isolation** — a specification is a pure predicate with an obvious unit test, while an inline comprehension can only be tested through whatever contains it."
    },
    {
     "t": "p",
     "text": "It pairs naturally with Repository: the repository takes a specification rather than a growing set of `find_by_*` methods, which is what stops a data-access class acquiring forty near-identical query functions."
    },
    {
     "t": "p",
     "text": "In Python the idiomatic form is usually lighter than the GoF one — implement `__and__`, `__or__` and `__invert__` on a small base class, or compose plain predicate functions — but the discipline of naming each rule is what you are actually buying."
    },
    {
     "t": "p",
     "text": "**Key takeaway:** reach for it when the same conditions recombine across several queries. For one filter used once, a comprehension is clearer."
    }
   ]
  }
 ],
 "takeaways": []
});
