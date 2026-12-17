EC.receiveLesson({
  id: "4.3",
  lede: "An exact-match cache is exactly exact: a trailing space is a different key, and on ten real-looking queries all asking the same thing it got a **20% hit rate**. Loosening the match buys hits — up to 80% at a permissive threshold — and buys a new failure that has no error attached to it. The asymmetry is the whole lesson: **a cache miss costs one model call; a wrong cache hit costs a wrong answer, served fast, to every user who asks that question until the entry expires.** So the threshold is a risk setting rather than a tuning parameter, and the number to measure is not hit rate but wrong-hit rate — which needs a labelled sample, which is why almost nobody measures it.",
  objectives: [
    "Measure the hit rate of an exact-match cache on realistic traffic",
    "Explain what a looser similarity threshold buys and costs",
    "State the asymmetry between a miss and a wrong hit",
    "Identify query pairs that a similarity cache will wrongly merge",
    "List what must never be cached"
  ],
  prerequisites: ["4.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "exact",
      text: "Exact means exact",
      sub: "A trailing space is a different question"
    },
    {
      kind: "matrix",
      title: "An exact-match cache is exactly exact",
      caption: "A trailing space is a different key. On ten real-looking queries all asking the same thing, exact matching got a **20%** hit rate; loosening the match bought up to **80%** — and bought a new failure that has no analogue in an exact cache (7.7).",
      cols: ["hit rate", "the new failure"],
      rows: ["exact match", "normalised key", "semantic, strict", "semantic, permissive"],
      cells: [
        [{ text: "20%", tone: "crit" }, { text: "none — it cannot be wrong", tone: "good" }],
        [{ text: "higher, still exact", tone: "warn" }, { text: "none", tone: "good" }],
        [{ text: "moderate", tone: "warn" }, { text: "a near-miss answered wrongly", tone: "warn" }],
        [{ text: "80%", tone: "good" }, { text: "confidently wrong answers", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-4_3-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Setting a cache and hitting it (executed)",
      code: `import os, re, tempfile
from langchain_core.caches import InMemoryCache
from langchain_core.globals import set_llm_cache
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel

model = FakeChatModel(["an answer"])
chain = (
    ChatPromptTemplate.from_messages([("system", "You are terse."), ("human", "{q}")])
    | model
    | StrOutputParser()
)
set_llm_cache(InMemoryCache())
for q in ("what is LCEL?", "what is LCEL?", "what is LCEL? "):
    chain.invoke({"q": q})
    print(f"{q!r:18} model calls so far: {len(model.seen)}")`,
      out: `'what is LCEL?'    model calls so far: 1
'what is LCEL?'    model calls so far: 1
'what is LCEL? '   model calls so far: 2`,
      caption: "The key is the full prompt together with the model and its parameters, so anything that changes them changes the key."
    },
    {
      t: "p",
      text: "That includes things you did not think of as part of the question: a different system prompt, a different retrieved context, one more turn of history. In a conversational application, **exact-match caching almost never hits**, because the history makes every prompt unique."
    },
    {
      t: "h2",
      n: "02",
      id: "rate",
      text: "Hit rate on realistic traffic",
      sub: "Ten queries about one thing"
    },
    {
      kind: "trace",
      title: "Hit rate is free to compute and points the wrong way",
      caption: "Ten queries about the same thing: **exact match gets 2 hits and a 0.5 similarity threshold gets 8.** So lowering the threshold quadruples the hit rate, which looks like a straightforward win and is the number every dashboard carries. It is also **the number that rewards exactly the behaviour §03 shows is dangerous** — because a looser threshold increases hits by joining queries that are not the same question.",
      left: "matching",
      codeW: 190,
      vars: ["hits", "rate"],
      steps: [
        { code: "exact match", state: ["2", "20%"], tone: "good" },
        { code: "semantic, threshold 0.9", state: ["5", "50%"], tone: "accent" },
        { code: "semantic, threshold 0.7", state: ["6", "60%"], tone: "warn" },
        {
          code: "semantic, threshold 0.5",
          state: ["8", "80%"],
          changed: [0, 1],
          tone: "crit",
          note: "and see section 03"
        }
      ],
      t: "diagram",
      id: "dg-4_3-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "The same question, ten ways (executed)",
      code: `QUERIES = [
    "how do I reset my password",
    "how do I reset my password",
    "How do I reset my password?",
    "how do i reset my password ",
    "How do I reset my password?",
    "HOW DO I RESET MY PASSWORD",
    "how do I reset my old password",
    "how can I reset my password please",
    "how to reset my password",
    "I forgot my login details",
]

def words(s):
    return set(re.findall(r"[a-z]+", s.lower()))

def similar(a, b):
    return len(words(a) & words(b)) / len(words(a) | words(b))

def hits(same):
    seen, n = [], 0
    for q in QUERIES:
        if any(same(q, s) for s in seen):
            n += 1
        else:
            seen.append(q)
    return n

print("exact match  :", f"{hits(lambda a, b: a == b) / len(QUERIES):.0%}")
for t in (0.9, 0.7, 0.5):
    print(
        "threshold",
        t,
        ":",
        f"{hits(lambda a, b: similar(a, b) >= t) / len(QUERIES):.0%}",
    )`,
      out: `exact match  : 20%
threshold 0.9 : 50%
threshold 0.7 : 60%
threshold 0.5 : 80%`,
      caption: "Looser matching buys hits, monotonically. That is the attractive half. The similarity here is word overlap; a semantic cache uses embeddings and has the same problem."
    },
    { t: "h2", n: "03", id: "wrong", text: "What the hits cost", sub: "Demonstrated, not asserted" },
    {
      kind: "trace",
      title: "Three pairs that are different questions with high word overlap",
      caption: "**\"reset my password\" and \"reset my username\" score 0.50.** So does *cancel my order* against *cancel my account* — a pair where serving one answer for the other is a support incident. The measurement that actually matters is therefore **wrong-hit rate**, which needs a labelled sample of query pairs and a judgement about which differences change the answer. **That is real work, which is why hit rate is what most teams track.**",
      left: "query A vs query B",
      codeW: 230,
      vars: ["similarity", "same answer?"],
      steps: [
        { code: "reset my password / username", state: ["0.50", "no"], tone: "crit" },
        { code: "cancel my order / account", state: ["0.50", "no - an incident"], tone: "crit" },
        { code: "add a user / a payment method", state: ["0.62", "no"], changed: [0], tone: "crit" },
        { code: "so measure wrong-hit rate", state: ["needs labels", "and judgement"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-4_3-03-2"
    },
    {
      t: "p",
      text: "At those thresholds nothing in that particular query set joined wrongly, so the risk was real and undemonstrated. Here it is demonstrated — three pairs that are **different questions** with high word overlap."
    },
    {
      t: "table",
      head: ["Query A", "Query B", "Similarity"],
      rows: [
        ["reset my password", "reset my username", "0.50"],
        ["cancel my order", "cancel my account", "0.50"],
        ["how do I add a user", "how do I add a payment method", "0.62"]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The asymmetry is the whole argument",
      body: [
        {
          t: "p",
          text: "A **miss** costs one model call — a few cents and some latency, and the user gets a correct answer. A **wrong hit** costs a wrong answer, served fast, with no error raised, to every user who asks that question until the entry expires."
        },
        {
          t: "p",
          text: "Cancelling an order and cancelling an account are not the same request, and a cache that serves one answer for both is doing something far worse than being slow. So the threshold is a risk setting, not a performance dial, and raising it to improve a hit-rate dashboard is optimising the wrong number."
        }
      ]
    },
    {
      t: "p",
      text: "The measurement that matters is therefore **wrong-hit rate**, which requires a labelled sample of query pairs and a judgement about which differences change the answer. That is real work, which is why hit rate — which is free to compute and points the wrong way — is what most teams actually track."
    },
    { t: "h2", n: "04", id: "never", text: "What must never be cached", sub: "Four categories" },
    {
      kind: "layers",
      title: "Four things that must never be cached",
      caption: "The first row is the one with a security consequence rather than a quality one: **a cached answer for user A served to user B.** The third is the one that is easy to forget because the cache key looks right — the question is identical and **the index may have changed underneath it**, so a RAG answer cached yesterday is an answer about yesterday's corpus with today's confidence.",
      items: [
        {
          label: "Anything personalised",
          sub: "a cached answer for user A served to user B",
          tone: "crit"
        },
        { label: "Anything time-sensitive", sub: "balances, stock, status, prices" },
        { label: "Anything retrieved", sub: "the index may have changed (7.5)", tone: "crit" },
        { label: "Anything meant to vary", sub: "a creative task should vary" }
      ],
      t: "diagram",
      id: "dg-4_3-04-3"
    },
    {
      t: "table",
      head: ["Never cache", "Because"],
      rows: [
        ["anything personalised", "a cached answer for user A served to user B"],
        ["anything time-sensitive", "balances, stock, status, prices"],
        ["anything with retrieved context", "the index may have changed (7.5)"],
        ["anything non-deterministic by design", "a creative task should vary"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "The retrieved-context row is the subtle one",
      body: [
        {
          t: "p",
          text: "A RAG answer looks like a good caching candidate: the same question, the same answer. But the answer was grounded in documents that can change, so a cached response is correct until the index is updated and silently stale afterwards — with no mechanism to notice."
        },
        {
          t: "p",
          text: "If you cache RAG answers, the cache key has to include something that changes when the index does, which is 7.5's freshness problem arriving a lesson early. The simplest version is an index version in the key, which makes a reindex invalidate everything — blunt, correct, and usually right."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "One cache for this process, one for this machine, and no cache at all (executed)",
      code: `from langchain_core.caches import BaseCache
from langchain_community.cache import SQLiteCache

path = os.path.join(tempfile.mkdtemp(), "cache.db")
a, b = FakeChatModel(["an answer"]), FakeChatModel(["an answer"])
set_llm_cache(SQLiteCache(database_path=path))
a.invoke("hello")
set_llm_cache(SQLiteCache(database_path=path))
b.invoke("hello")  # a second process would see the same file
print("SQLite:", len(a.seen), "call, then", len(b.seen))

private = FakeChatModel(
    ["an answer"], cache=False
)  # never cached, whatever the global says
own = FakeChatModel(
    ["an answer"], cache=InMemoryCache()
)  # its own cache, not the global one
for m in (private, own):
    m.invoke("hello")
    m.invoke("hello")
print("cache=False:", len(private.seen), "calls | its own cache:", len(own.seen))
set_llm_cache(None)
# several machines: langchain_redis.RedisCache (exact) and RedisSemanticCache (by
# similarity)`,
      out: `SQLite: 1 call, then 0
cache=False: 2 calls | its own cache: 1`,
      caption: "**The global cache applies to every model in the process.** Set `cache=` on the model instead, so that a personal or a creative call is never cached by accident."
    },
    {
      t: "p",
      text: "`set_llm_cache` is a **global**, which is worth saying out loud after §04: a cache set once at import time applies to every model call in the process, including the ones whose results should not be shared. And `RedisSemanticCache` is a different mechanism wearing the same name — it answers from a *similar* prompt rather than an identical one, so it inherits 7.7’s two failure modes, and its `score_threshold` is the dial between serving a stale answer and serving none."
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure a cache honestly",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Write an answer cache that cannot give one tenant the answer of another, that forgets old answers when the documents change, and that expires. Then measure the wrong hits of a similarity cache on labelled pairs."
        }
      ],
      requirements: [
        "Scope and versions are in the key",
        "Safe normalisation only",
        "An expiry time that you can test without waiting",
        "Wrong hits **and** right hits for three thresholds"
      ],
      hint: "Pass `now` as an argument. Then the test needs no clock.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a cache for answers that is safe by construction: the scope is part of the key,
# entries expire, wrong hits are measured
import hashlib, json, time

class AnswerCache:
    def __init__(self, ttl):
        self.ttl, self.data, self.stats = ttl, {}, {"hit": 0, "miss": 0}

    def key(self, question, *, tenant, user=None, index_version, prompt_version):
        parts = {
            "q": " ".join(question.lower().split()).rstrip("?!. "),
            "t": tenant,
            "u": user,
            "i": index_version,
            "p": prompt_version,
        }
        return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()

    def get(self, make, question, now=None, **scope):
        now, k = now if now is not None else time.time(), self.key(question, **scope)
        if k in self.data and now - self.data[k][0] < self.ttl:
            self.stats["hit"] += 1
            return self.data[k][1]
        self.stats["miss"] += 1
        self.data[k] = (now, make())
        return self.data[k][1]

cache, made = AnswerCache(ttl=3600), []

def ask(q, now=0, **scope):
    return cache.get(
        lambda: made.append(q) or f"answer {len(made)}",
        q,
        now,
        **{"tenant": "acme", "index_version": 7, "prompt_version": 3, **scope},
    )

for title, kw in (
    ("first", {}),
    ("other spelling", {"q": "Refund  policy"}),
    ("other tenant", {"tenant": "globex"}),
    ("new documents", {"index_version": 8}),
    ("after two hours", {"now": 7200}),
):
    print(f"{title:16}", ask(kw.pop("q", "refund policy?"), **kw))
print(
    cache.stats,
    f"| normalised hit rate on the ten queries: {hits(lambda a, b: cache.key(a, tenant='', index_version=0, prompt_version=0) == cache.key(b, tenant='', index_version=0, prompt_version=0)):}0%",
)

PAIRS = [
    ("reset my password", "reset my username", False),
    ("cancel my order", "cancel my account", False),
    ("how do I add a user", "how do I add a payment method", False),
    ("refund policy", "what is the refund policy", True),
    ("reset my password", "how do I reset my password", True),
]
for t in (0.4, 0.5, 0.7):
    print(
        f"threshold {t}: wrong hits {sum(similar(a, b) >= t and not same for a, b, same in PAIRS)} of 3, right hits {sum(similar(a, b) >= t and same for a, b, same in PAIRS)} of 2"
    )`,
        out: `first            answer 1
other spelling   answer 1
other tenant     answer 2
new documents    answer 3
after two hours  answer 4
{'hit': 1, 'miss': 4} | normalised hit rate on the ten queries: 50%
threshold 0.4: wrong hits 3 of 3, right hits 2 of 2
threshold 0.5: wrong hits 3 of 3, right hits 1 of 2
threshold 0.7: wrong hits 0 of 3, right hits 0 of 2`,
        notes: [
          {
            t: "p",
            text: "Tenant, index version and prompt version are part of the key. A new version of the documents needs no deletion."
          },
          {
            t: "p",
            text: "Normalising upper case, spaces and the final question mark is safe, and it already finds the five repeats of the ten."
          },
          {
            t: "p",
            text: "At 0.5 all three dangerous pairs match and only one of the two good ones. No threshold separates them."
          },
          { t: "p", text: "Measure wrong hits with labelled pairs before you turn on a semantic cache." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the cache that answered the wrong question",
      body: [
        {
          t: "p",
          text: "A support assistant adds semantic caching and the hit rate reaches 40%, which is reported as a success. Weeks later, a pattern emerges in complaints: users asking to cancel a subscription are given instructions for cancelling an order, and vice versa."
        },
        {
          t: "p",
          text: "The similarity threshold was tuned to maximise hit rate, and the two questions share almost every word. There is no error, no exception and no signal — the cache did exactly what it was configured to do, quickly."
        },
        {
          t: "p",
          text: "Two changes. Tighten the threshold, accepting a lower hit rate, because the correct target is wrong-hit rate near zero rather than hit rate high. And build the labelled pair set that makes wrong-hit rate measurable — which is the work that was skipped when hit rate was adopted as the metric, and the reason the regression ran for weeks."
        }
      ]
    }
  ],
  takeaways: [
    "**Exact-match caching is exactly exact**: a trailing space, a different system prompt or one more turn of history is a different key.",
    "**So in conversational applications it almost never hits**, because history makes every prompt unique.",
    "**Measured: 20% hit rate on ten paraphrases of the same question.**",
    "**Looser thresholds buy hits monotonically** — 50%, 60%, 80% — which is why hit rate is a misleading dashboard.",
    "**They also merge different questions**: reset-my-password against reset-my-username scores 0.50.",
    "**A miss costs one model call. A wrong hit costs a wrong answer, served fast, with no error, to everyone**, until the entry expires.",
    "**So the threshold is a risk setting, not a performance dial.**",
    "**Measure wrong-hit rate, not hit rate** — it needs a labelled sample, which is why it is rarely done.",
    "**Never cache**: anything personalised, time-sensitive, grounded in retrieved context, or deliberately non-deterministic.",
    "**A RAG answer is correct until the index changes and silently stale afterwards** — put an index version in the key."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does exact-match caching rarely hit in a conversational application?",
        options: [
          "Higher temperatures bypass the cache",
          "History makes every full prompt unique",
          "Caches expire between turns by default",
          "Chat models do not support caching"
        ],
        answer: 1,
        why: "The cache key is the resolved prompt, so anything in it changes the key — including the conversation history, which grows every turn. Even the identical question asked twice in one session produces two different prompts. That is before considering a trailing space, a changed system prompt, or different retrieved context, each of which is also a miss."
      },
      {
        stem: "Hit rate went from 20% to 80% as the similarity threshold loosened. What does that tell you?",
        options: [
          "The looser threshold is strictly better",
          "Almost nothing about whether hits are correct",
          "80% is the natural ceiling for the cache",
          "The exact-match cache was misconfigured"
        ],
        answer: 1,
        why: "Any threshold relaxation increases hits by definition, so the metric improves regardless of whether the merges are correct. That makes hit rate attractive as a dashboard and useless as a decision input. The number that matters is wrong-hit rate, which requires a labelled sample and a judgement about which differences change the answer — real work, which is why it is usually skipped."
      },
      {
        stem: "What does a wrong cache hit cost compared with a miss?",
        options: [
          "About the same: one request's worth of error",
          "A fast, silent wrong answer to everyone, until expiry",
          "A little more latency from the similarity check",
          "Nothing, provided the entries have a short TTL"
        ],
        answer: 1,
        why: "A miss costs one model call and the user still gets a correct answer. A wrong hit produces an incorrect response, quickly, with nothing raised, and repeats for every subsequent matching query until expiry — so one bad entry scales across users. That asymmetry is why the threshold is a risk setting rather than a performance dial."
      },
      {
        stem: "Why is a RAG answer a dangerous thing to cache?",
        options: [
          "Retrieved context makes prompts too long to key",
          "Its sources can change, leaving it silently stale",
          "Retrievers are non-deterministic anyway",
          "Embedding costs make caching uneconomical"
        ],
        answer: 1,
        why: "The question and the answer both look stable, which is what makes it tempting — but the answer's correctness depends on the index, and nothing notices when that changes. The cache key has to include something that moves when the index does, typically an index version, which makes a reindex invalidate everything. Blunt, correct, and usually the right trade."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Caching",
    questions: [
      {
        level: "core",
        q: "Would you add semantic caching to an LLM application?",
        strong: "A strong answer leads with the asymmetry, not the hit rate.",
        answer: [
          { t: "p", text: "Carefully, and with a different metric than the one people usually reach for." },
          {
            t: "p",
            text: "The case for it is real. Exact-match caching almost never hits in a conversational application, because the key is the full prompt and accumulated history makes every prompt unique. I measured 20 per cent on ten paraphrases of one question, and loosening the match took that to 80."
          },
          {
            t: "p",
            text: "But hit rate rises monotonically with looseness, so it improves whether or not the merges are correct — which makes it an attractive dashboard and a useless decision input. And the failure it hides is asymmetric: a miss costs one model call and the user still gets a correct answer, while a wrong hit costs a wrong answer served fast, with no error, to everyone asking that question until the entry expires."
          },
          {
            t: "p",
            text: "I built the adversarial pairs to check: reset my password against reset my username scores 0.5 on word overlap, as does cancel my order against cancel my account. Those are genuinely different requests. So I would treat the threshold as a risk setting, target wrong-hit rate near zero rather than hit rate high, and accept a lower hit rate as the price."
          }
        ]
      },
      {
        level: "advanced",
        q: "A semantic cache is serving order-cancellation answers to account-cancellation questions. What happened?",
        strong: "A strong answer identifies the metric as the root cause.",
        answer: [
          {
            t: "p",
            text: "The threshold was tuned to maximise hit rate, and those two questions share almost every word. There is no exception, no error and no signal — the cache did exactly what it was configured to do, and quickly."
          },
          {
            t: "p",
            text: "The root cause is the metric rather than the threshold. Hit rate always improves as the threshold loosens, so optimising it drives you toward exactly this failure, and nothing in the system pushes back because the failure is silent."
          },
          {
            t: "p",
            text: "The immediate fix is tightening the threshold and accepting fewer hits. The real fix is building the labelled pair set that makes wrong-hit rate measurable — pairs of queries with a judgement about whether they should share an answer. That is the work that was skipped when hit rate was adopted, and it is why the regression ran for weeks before anyone connected the complaints."
          },
          {
            t: "p",
            text: "I would also look at what else is in that cache, because the same reasoning applies to the exclusions. Anything personalised, anything time-sensitive, and anything grounded in retrieved documents are all candidates for the same class of silent staleness."
          }
        ]
      },
      {
        level: "core",
        q: "What should never be cached?",
        strong: "A strong answer gives four categories and explains the subtle one.",
        answer: [
          {
            t: "p",
            text: "Four categories. Anything personalised, because a cached answer for one user gets served to another. Anything time-sensitive — balances, stock levels, order status, prices. Anything deliberately non-deterministic, where a creative task is supposed to vary. And anything grounded in retrieved context."
          },
          {
            t: "p",
            text: "The last one is the subtle one, because a RAG answer looks like an ideal caching candidate: a stable question with a stable answer. But the answer's correctness depends on the documents it was grounded in, and nothing notices when the index changes."
          },
          {
            t: "p",
            text: "So a cached RAG response is correct right up until a reindex and silently stale afterwards, with no mechanism to detect it. If you cache them, the key has to include something that moves when the index does — an index version is the simple version, which makes a reindex invalidate everything."
          },
          {
            t: "p",
            text: "That is blunt and usually right. The alternative is per-document invalidation, which is more precise and requires tracking which documents contributed to which cached answer, and in my experience that bookkeeping is not worth it unless reindexing is both frequent and partial."
          }
        ]
      }
    ]
  }
});
