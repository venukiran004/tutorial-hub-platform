EC.receiveLesson({
  id: "6.8",
  lede: "Assembling hybrid retrieval, fusion, diversity and reranking in order and measuring at each step produces three results I did not expect. **Reranking on top of dense made natural queries worse** (0.964 → 0.845). **Adding hybrid fusion on top of reranking changed nothing at all** — identical to three decimal places on all four metrics, for an extra 0.05 s per query. And the full pipeline is **twice as fast** as dense-plus-rerank (0.717 s against 1.456 s) while beating it on every metric, because inserting MMR narrows 20 candidates to 8 *before* the expensive stage runs. A cheap stage placed in front of an expensive one halved the total latency.",
  objectives: [
    "Assemble a full retrieval pipeline in the correct order",
    "Ablate it so each stage has to justify itself",
    "Identify a stage that adds nothing and one that is actively harmful",
    "Explain why adding a stage can reduce total latency",
    "State the method for deciding what belongs in a pipeline"
  ],
  prerequisites: ["6.5", "6.6", "6.7"],
  blocks: [
    { t: "h2", n: "01", id: "order", text: "The pipeline, in order", sub: "Each stage narrows" },
    {
      kind: "trace",
      title: "Four narrowings, and the arithmetic matters more than any accuracy figure",
      caption: "**That ordering is 5.1's principle applied four times: never let an expensive stage see more documents than it must.** 41 documents enter, fusion keeps 20, diversification narrows to 8, reranking scores those 8 and returns 5. And the claim at the end of the lesson is that **the arithmetic of that narrowing turns out to matter more than any accuracy figure in the lesson** — which §03 demonstrates by making the pipeline *faster* by adding a stage to it.",
      left: "stage",
      codeW: 170,
      vars: ["documents in", "documents out"],
      steps: [
        { code: "retrieve (wide)", state: ["41", "20"], tone: "accent" },
        { code: "fuse", state: ["20", "20"], tone: "accent" },
        { code: "diversify (MMR)", state: ["20", "8"], changed: [1], tone: "violet" },
        { code: "rerank (expensive)", state: ["8", "5"], tone: "good", note: "8 pairs, not 20" }
      ],
      t: "diagram",
      id: "dg-6_8-01-1"
    },
    {
      t: "code",
      lang: "text",
      title: "Four stages (recorded earlier)",
      code: `retrieve (wide)  ->  fuse  ->  diversify  ->  rerank  ->  k=5
   41 docs           20        20 -> 8       8 -> 5`,
      caption: "Each stage is more expensive per document than the one before it. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "The pipeline as functions, and the ablation (executed)",
      code: `from rank_bm25 import BM25Okapi
from ragkit import (
    BY_ID,
    EXACT,
    NATURAL,
    PUBLIC,
    Meaning,
    PairScore,
    ids,
    make_store,
    score,
    words,
)

store, e, pair, bm = (
    make_store(),
    Meaning(),
    PairScore(),
    BM25Okapi([words(d.page_content) for d in PUBLIC]),
)
vec = {d.id: e.embed_query(d.page_content) for d in PUBLIC}

def dot(a, b):
    return sum(x * y for x, y in zip(a, b))

def dense(q, _, k=20):
    return ids(store.similarity_search(q, k=k))

def hybrid(q, _, k=20):
    s = bm.get_scores(words(q))
    kw = [
        PUBLIC[i].id for i in sorted(range(len(s)), key=lambda i: -s[i])[:k] if s[i] > 0
    ]
    total = {}
    for ranked in (dense(q, _), kw):
        for place, i in enumerate(ranked, 1):
            total[i] = total.get(i, 0) + 1 / (60 + place)
    return sorted(total, key=lambda i: -total[i])[:k]

def diversify(q, found, k=8, lam=0.7):
    qv, rest, out = e.embed_query(q), list(found), []
    while rest and len(out) < k:
        b = max(
            rest,
            key=lambda i: lam * dot(qv, vec[i])
            - (1 - lam) * max((dot(vec[i], vec[j]) for j in out), default=0),
        )
        out.append(b)
        rest.remove(b)
    return out

def rerank(q, found):
    s = pair.score([(q, BY_ID[i].page_content) for i in found])
    return [i for _, i in sorted(zip(s, found), key=lambda x: -x[0])]

def pipe(*stages):
    def run(q):
        found = None
        for s in stages:
            found = s(q, found)
        return found[:5]

    return run

for stages in (
    (dense,),
    (hybrid,),
    (dense, rerank),
    (hybrid, rerank),
    (hybrid, diversify, rerank),
    (dense, diversify, rerank),
):
    pair.pairs = 0
    a, b = score(pipe(*stages), NATURAL), score(pipe(*stages), EXACT)
    print(
        f"{' + '.join(s.__name__ for s in stages):28} ordinary {a}   exact {b}   pairs {pair.pairs / 22:.0f}"
    )`,
      out: `dense                        ordinary (1.0, 1.0)   exact (0.75, 0.41)   pairs 0
hybrid                       ordinary (0.786, 0.505)   exact (1.0, 1.0)   pairs 0
dense + rerank               ordinary (1.0, 0.893)   exact (1.0, 1.0)   pairs 20
hybrid + rerank              ordinary (1.0, 0.871)   exact (1.0, 1.0)   pairs 20
hybrid + diversify + rerank  ordinary (1.0, 0.893)   exact (0.875, 0.875)   pairs 8
dense + diversify + rerank   ordinary (1.0, 0.893)   exact (0.875, 0.875)   pairs 8`,
      caption: "Each pair is recall@5 and MRR. Every stage is a function with the same signature, so a configuration is a tuple. Compare the last column: a cheap stage in front makes the expensive one cheaper. Here it also costs something: diversify removed one exact term before the second stage could see it."
    },
    {
      t: "p",
      text: "That ordering is 5.1's principle applied four times: never let an expensive stage see more documents than it must. The arithmetic of that turns out to matter more than any accuracy figure in this lesson."
    },
    {
      t: "h2",
      n: "02",
      id: "ablation",
      text: "The ablation",
      sub: "Each addition has to justify itself"
    },
    {
      kind: "timeline",
      title: "Three results I did not expect",
      caption: "Assembled in order and measured at every step. Reranking on top of dense made natural queries **worse** — 0.964 down to 0.845 — which is the opposite of the advertised effect, and why every stage has to be measured on **your** queries rather than adopted.",
      span: 1,
      tick: 0.2,
      unit: "MRR on the 14 natural queries",
      lanes: [
        { label: "dense alone", bars: [[0, 0.964, "0.964 — the baseline", "good"]] },
        { label: "+ rerank", bars: [[0, 0.845, "0.845 — WORSE", "crit"]] },
        { label: "+ hybrid fusion", bars: [[0, 0.88, "helps keyword only", "warn"]] },
        { label: "+ MMR", bars: [[0, 0.88, "coverage, not relevance", "warn"]] }
      ],
      t: "diagram",
      id: "dg-6_8-02-0"
    },
    {
      t: "table",
      head: ["config", "nat MRR", "exact MRR", "nat R@5", "exact R@5", "s/query"],
      rows: [
        ["dense k=5", "**0.964**", "0.781", "1.000", "0.875", "**0.076**"],
        ["hybrid RRF", "0.393", "1.000", "0.429", "1.000", "0.098"],
        ["dense + rerank", "0.845", "1.000", "0.929", "1.000", "1.456"],
        ["hybrid + rerank", "0.845", "1.000", "0.929", "1.000", "1.506"],
        ["hybrid + mmr + rerank", "0.871", "**1.000**", "**1.000**", "**1.000**", "0.717"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Three findings, none of them the expected one",
      body: [
        {
          t: "p",
          text: "**One.** `hybrid + rerank` is *identical* to `dense + rerank` — 0.845, 1.000, 0.929, 1.000 on all four metrics — for an extra 0.05 s per query. The fusion stage bought literally nothing once a reranker was present, because the reranker had already recovered what hybrid was for."
        },
        {
          t: "p",
          text: "**Two.** `dense + rerank` is worse than dense alone on natural queries (0.845 against 0.964), which is 6.7's regression showing up in the pipeline."
        },
        {
          t: "p",
          text: "**Three.** The full pipeline runs at 0.717 s against `dense + rerank`'s 1.456 s — roughly **half** — while scoring better on every metric, and it is the only configuration reaching R@5 = 1.000 on both query classes."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "faster",
      text: "Why adding a stage made it faster",
      sub: "The arithmetic"
    },
    {
      kind: "flow",
      title: "Adding a stage made the pipeline faster",
      caption: "`dense + rerank` cross-encodes **20** candidates. The full pipeline inserts MMR, which **narrows those 20 to 8 before the reranker runs** — so the expensive stage does **8 forward passes instead of 20**. At 6.1's measured ~68 ms per pair that is a saving of roughly **0.8 s**, and MMR itself is a handful of dot products over 20 vectors. Which is the counter-intuitive result worth keeping: **a stage that filters before an expensive stage can pay for itself in latency alone**, independently of whether it improves anything.",
      cols: 3,
      nodes: [
        { id: "a", label: "dense + rerank", sub: "20 pairs cross-encoded", tone: "warn" },
        { id: "m", label: "Insert MMR", sub: "a few dot products", tone: "violet" },
        { id: "n", label: "20 narrowed to 8", sub: "before the reranker", tone: "good" },
        { id: "s", label: "8 forward passes, not 20", sub: "about 0.8 s saved", tone: "good" },
        {
          id: "r",
          label: "A filter can pay in latency alone",
          sub: "regardless of accuracy",
          tone: "teal"
        }
      ],
      edges: [["a", "m"], ["m", "n"], ["n", "s"], ["s", "r"]],
      t: "diagram",
      id: "dg-6_8-03-2"
    },
    {
      t: "p",
      text: "`dense + rerank` cross-encodes **20** candidates. The full pipeline inserts MMR, which narrows those 20 to **8** before the reranker runs — so the expensive stage does 8 forward passes instead of 20. At 6.1's measured ~68 ms per pair that is a saving of roughly 0.8 s, and MMR itself is a handful of dot products over 20 vectors."
    },
    {
      t: "callout",
      kind: "mental",
      title: "A cheap filter in front of an expensive stage can pay for itself many times over",
      body: [
        {
          t: "p",
          text: "The instinct is that every pipeline stage adds latency. That holds only for stages that do not **narrow**. A stage that reduces the input to a more expensive stage has negative marginal cost whenever its own cost is below the saving it creates downstream."
        },
        {
          t: "p",
          text: "Here the ratio makes it overwhelming: MMR costs microseconds per candidate and the reranker costs 68 milliseconds, so removing one candidate before reranking pays for MMR's entire run many times over. The general rule is to order stages by cost per document ascending, and to let each one narrow as much as it safely can."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "reading",
      text: "Reading the ablation",
      sub: "And what the table cannot tell you"
    },
    {
      kind: "layers",
      title: "Three stages, three different verdicts",
      caption: "**Not every stage pays for itself, and the ablation is the only way to know which.** One stage is pure cost, one helps a class and harms another, and one improves **both latency and accuracy — for reasons unrelated to the diversity it was designed for.** And what the table cannot show is answer quality, which is what the diversity was for in the first place. Both limitations point the same way: **a pipeline measured only on ranking metrics is a pipeline whose stages you partly do not understand.**",
      items: [
        {
          label: "Hybrid, after reranking",
          sub: "pure cost - it contributed nothing once reranking existed",
          tone: "crit"
        },
        { label: "Reranking", sub: "helps one class, harms another - a trade", tone: "warn" },
        { label: "MMR", sub: "improves latency AND accuracy, for the wrong reason", tone: "good" }
      ],
      t: "diagram",
      id: "dg-6_8-04-3"
    },
    {
      t: "p",
      text: "The honest reading is that not every stage pays for itself, and the ablation is the only way to know which. Here one stage (hybrid, after reranking) is pure cost, one (reranking) helps one class and harms another, and one (MMR) improves both latency and accuracy — for reasons unrelated to the diversity it was designed for."
    },
    {
      t: "callout",
      kind: "trap",
      title: "MMR helped here for the wrong reason",
      body: [
        {
          t: "p",
          text: "6.6 established that MMR's diversity benefit is invisible to these metrics. So the natural-MRR improvement from 0.845 to 0.871 and the recall recovery from 0.929 to 1.000 are not diversity working — they are the consequence of giving the reranker a smaller, pre-filtered candidate set, which limits how many documents it can wrongly promote."
        },
        {
          t: "p",
          text: "That is worth stating plainly because it inverts the usual justification. MMR is earning its place in this pipeline as a **brake on the reranker**, not as a diversity mechanism, and if the reranker were removed its contribution would likely vanish. An ablation tells you a stage helps; it does not tell you why, and acting on the assumed reason will mislead you on the next corpus."
        }
      ]
    },
    {
      t: "p",
      text: "What the table also cannot show is answer quality, which is what the diversity was for in the first place. Both limitations point the same way: a pipeline measured only on ranking metrics is a pipeline whose stages you partly do not understand."
    },
    { t: "h2", n: "05", id: "method", text: "The method", sub: "Which generalises past this corpus" },
    {
      kind: "flow",
      title: "A stage's value is a property of the pipeline, not of the stage",
      caption: "Step four is what this lesson adds to the usual method. **`hybrid` genuinely helped before reranking existed and contributed nothing after** — so you cannot evaluate a technique in isolation and carry the result forward. **A stage's value is not a property of the stage; it is a property of the pipeline it sits in.** Which gives the closing line its force: **a pipeline assembled from a blog post is a pipeline nobody has ablated.**",
      cols: 3,
      nodes: [
        { id: "h", label: "hybrid helped, before reranking", sub: "measurably", tone: "good" },
        { id: "a", label: "And contributed nothing after", sub: "same stage, same corpus", tone: "crit" },
        { id: "p", label: "So value belongs to the pipeline", sub: "not to the stage", tone: "violet" },
        {
          id: "c",
          label: "You cannot carry a result forward",
          sub: "from someone else's pipeline",
          tone: "crit"
        },
        { id: "b", label: "A pipeline from a blog post", sub: "is one nobody has ablated", tone: "teal" }
      ],
      edges: [["h", "a"], ["a", "p"], ["p", "c"], ["c", "b"]],
      t: "diagram",
      id: "dg-6_8-05-4"
    },
    {
      t: "ol",
      items: [
        "Build the baseline and measure it per query class.",
        "Add **one** stage.",
        "Measure both classes and the latency.",
        "Keep it only if it earns its cost — and check whether it is still needed after a later stage is added.",
        "When a stage helps one class and harms another, treat it as a routing decision rather than a pipeline stage."
      ]
    },
    {
      t: "p",
      text: "Step four is the one this lesson adds. `hybrid` genuinely helped before reranking existed and contributed nothing after, so a stage's value is not a property of the stage — it is a property of the pipeline it sits in. A pipeline assembled from a blog post is a pipeline nobody has ablated."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Assemble and ablate the full pipeline",
      difficulty: "advanced",
      minutes: 34,
      body: [
        {
          t: "p",
          text: "Leave each stage out of the full pipeline, one at a time. Report MRR, the number of questions that got better and worse, and the cost. Then write a rule that says which stage can go."
        }
      ],
      requirements: [
        "One stage less in each variant",
        "Single questions, not only the average",
        "Cost in pairs",
        "A rule with a limit"
      ],
      hint: "A configuration is a tuple of functions.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# which stage earns its place? leave each one out, and look at single questions too
CASES = NATURAL + EXACT

def rr(f, q, good):
    return next((1 / i for i, x in enumerate(f(q), 1) if x in good), 0)

full = (hybrid, diversify, rerank)
variants = {
    "nothing": full,
    "hybrid": (dense, diversify, rerank),
    "diversify": (hybrid, rerank),
    "rerank": (hybrid, diversify),
}
base = {q: rr(pipe(*full), q, g) for q, g in CASES}
print(f"{'left out':17} MRR    better  worse  pairs")
for name, stages in variants.items():
    pair.pairs = 0
    now = {q: rr(pipe(*stages), q, g) for q, g in CASES}
    print(
        f"{name:17} {sum(now.values()) / len(now):.3f}  {sum(now[q] > base[q] for q in now):6}  {sum(now[q] < base[q] for q in now):5}  {pair.pairs / len(CASES):5.0f}"
    )

def keep(name, allowed=0.01):
    now = sum(rr(pipe(*variants[name]), q, g) for q, g in CASES) / len(CASES)
    return sum(base.values()) / len(base) - now > allowed

print(
    {
        name: "stage earns its place" if keep(name) else "can go"
        for name in variants
        if name != "nothing"
    }
)`,
        out: `left out          MRR    better  worse  pairs
nothing           0.886       0      0      8
hybrid            0.886       0      0      8
diversify         0.918       1      1     20
rerank            0.768       3      5      0
{'hybrid': 'can go', 'diversify': 'can go', 'rerank': 'stage earns its place'}`,
        notes: [
          {
            t: "p",
            text: "Leaving one stage out of the full pipeline answers the practical question: what would I lose?"
          },
          {
            t: "p",
            text: "The result holds for this pipeline only. After a stage has gone, the others must be measured again."
          },
          {
            t: "p",
            text: "With 22 questions one question moves the average by almost 0.05. Read the columns “better” and “worse” before you decide."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the pipeline nobody could simplify",
      body: [
        {
          t: "p",
          text: "A mature RAG service has six retrieval stages added over two years, each justified at the time. Latency is high, nobody can say which stages matter, and every proposal to remove one is blocked because it might be load-bearing."
        },
        {
          t: "p",
          text: "The thing that makes this tractable is the finding above: a stage's value depends on the stages added after it. Hybrid fusion was genuinely useful until a reranker arrived, after which it was 0.05 s per query for no measurable gain. Several of those six stages are probably in the same position, and they became redundant without anyone doing anything wrong."
        },
        {
          t: "p",
          text: "The practical route out is a leave-one-out ablation — measure the pipeline with each stage individually removed — rather than rebuilding from scratch. That directly answers “is this stage still earning its cost” for each one, and should be re-run whenever a stage is added, since adding a stage is exactly what makes earlier ones redundant."
        }
      ]
    }
  ],
  takeaways: [
    "**Order stages by cost per document ascending**, letting each narrow as much as it safely can.",
    "**`hybrid + rerank` was identical to `dense + rerank`** on all four metrics, at +0.05 s per query.",
    "**So a stage's value is a property of the pipeline, not of the stage.**",
    "**`dense + rerank` was worse than dense alone on natural queries** — 0.845 against 0.964.",
    "**The full pipeline ran in 0.717 s against dense+rerank's 1.456 s** while beating it on every metric.",
    "**Because MMR narrowed 20 candidates to 8 before the reranker ran** — 8 forward passes instead of 20.",
    "**At ~68 ms per pair that saves ~0.8 s, and MMR costs microseconds.**",
    "**A cheap stage in front of an expensive one can have negative marginal cost.**",
    "**But MMR helped for the wrong reason** — as a brake on the reranker, not as a diversity mechanism.",
    "**An ablation tells you a stage helps and not why**, and the assumed reason will mislead you elsewhere.",
    "**Only the full pipeline reached R@5 = 1.000 on both query classes.**",
    "**Method**: baseline, add one stage, measure both classes and latency, keep only if it earns its cost.",
    "**Re-check earlier stages after adding a new one** — adding a stage is what makes earlier ones redundant.",
    "**A stage helping one class and harming another is a routing decision, not a pipeline stage.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Adding hybrid fusion in front of a reranker changed no metric but cost 0.05 s per query. What does that establish?",
        options: [
          "Hybrid retrieval simply does not work",
          "A stage's value depends on later stages",
          "The fusion weights needed retuning first",
          "The measurement was too coarse to see gains"
        ],
        answer: 1,
        why: "Hybrid fusion genuinely improved the exact-term class when measured against dense alone. Once a reranker was present, that class was already at a perfect 1.000, so there was nothing left for fusion to contribute. The stage became redundant without anyone doing anything wrong, which is why earlier stages need re-checking each time a new one is added."
      },
      {
        stem: "Why was the five-stage pipeline faster than the three-stage one?",
        options: [
          "The stages ran in parallel with each other",
          "MMR cut 20 candidates to 8 before reranking",
          "The hybrid stage cached its results",
          "Fewer documents were retrieved overall"
        ],
        answer: 1,
        why: "At roughly 68 ms per query-document pair, removing twelve candidates before reranking saves about 0.8 s, while MMR itself is a handful of dot products costing microseconds. A stage that narrows the input to a more expensive stage has negative marginal cost whenever its own cost is below the downstream saving — so adding stages does not necessarily add latency."
      },
      {
        stem: "MMR improved natural MRR in the full pipeline although 6.6 showed its benefit is invisible to these metrics. What is the likely explanation?",
        options: [
          "The earlier measurement in 6.6 was wrong",
          "It limits how many the reranker can misplace",
          "Diversity helps ranking metrics with fusion",
          "The lambda value differed enough to matter"
        ],
        answer: 1,
        why: "With one relevant document per query, ranking metrics cannot reward removing redundant non-relevant results, so the gain is not diversity. What changed is that the reranker — which demoted three relevant documents when given 20 candidates — now sees 8. The stage is earning its place for a different reason than it was designed for, and assuming otherwise would mislead you on a corpus where the reranker behaved well."
      },
      {
        stem: "A mature pipeline has six stages and nobody can say which matter. What is the most practical next step?",
        options: [
          "Rebuild the pipeline from scratch with a baseline",
          "Ablate: remove each stage in turn and measure",
          "Remove the slowest stage and compare results",
          "Add tracing to see which stages change results"
        ],
        answer: 1,
        why: "Leave-one-out directly answers the question being asked of each stage — is it still earning its cost in the pipeline as it exists now — without discarding working infrastructure. It also catches the specific failure that stages become redundant when later stages are added, which is how a pipeline accumulates components nobody dares remove."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Pipeline assembly",
    questions: [
      {
        level: "core",
        q: "How would you order the stages of a retrieval pipeline?",
        strong: "A strong answer orders by cost per document and explains the consequence.",
        answer: [
          {
            t: "p",
            text: "By cost per document, cheapest first, with each stage narrowing the candidate set as much as it safely can. So wide retrieval, then fusion, then a cheap diversity or filtering pass, then the cross-encoder, then the final k."
          },
          {
            t: "p",
            text: "The reason is that the expensive stage's cost is proportional to how many documents reach it, so every document you remove earlier is multiplied by the per-document cost of everything after."
          },
          {
            t: "p",
            text: "That has a counterintuitive consequence I measured: adding a stage made the pipeline about twice as fast. Dense plus reranking cross-encoded 20 candidates at roughly 68 ms each. Inserting MMR to narrow 20 down to 8 first meant the reranker did 8 passes instead of 20 — saving around 0.8 s — while MMR itself cost microseconds. Total latency went from 1.46 s to 0.72 s, and every metric improved."
          },
          {
            t: "p",
            text: "So I would reject the general claim that each stage adds latency. It holds for stages that do not narrow. A cheap stage in front of an expensive one can have negative marginal cost."
          }
        ]
      },
      {
        level: "advanced",
        q: "How do you decide what belongs in a retrieval pipeline?",
        strong: "A strong answer ablates, and knows a stage's value is contextual.",
        answer: [
          {
            t: "p",
            text: "Build the baseline, add one stage, measure both query classes and the latency, and keep it only if it earns its cost. The part people skip is re-checking the earlier stages afterwards."
          },
          {
            t: "p",
            text: "I measured a case that makes the point. Hybrid fusion genuinely helped the exact-term query class when compared against dense alone. Then I added a reranker, and hybrid-plus-rerank came out identical to dense-plus-rerank — the same numbers to three decimal places on all four metrics — for an extra 0.05 s per query. The reranker had already recovered everything fusion was there for."
          },
          {
            t: "p",
            text: "So a stage's value is a property of the pipeline, not of the stage. Which explains how teams end up with six-stage pipelines nobody can simplify: each stage was justified when added, and later additions quietly made earlier ones redundant. The way out is a leave-one-out ablation rather than a rebuild."
          },
          {
            t: "p",
            text: "The other discipline I would insist on is being honest about what an ablation does not tell you. In my pipeline MMR improved the metrics — but I had already established its diversity benefit was invisible to those metrics, so the gain had to be coming from somewhere else. It was limiting how many documents the reranker could wrongly promote. The stage was earning its place as a brake on the reranker, not as a diversity mechanism, and acting on the stated reason would have misled me on the next corpus."
          }
        ]
      },
      {
        level: "core",
        q: "A pipeline stage was justified when it was added. Can it stop being worth it?",
        strong: "A strong answer says yes, with the mechanism and the remedy.",
        answer: [
          {
            t: "p",
            text: "Yes, and nobody has to do anything wrong for it to happen. A later stage can make an earlier one redundant."
          },
          {
            t: "p",
            text: "The case I measured: hybrid fusion genuinely improved the exact-term query class against a dense baseline. Then I added a cross-encoder reranker, and hybrid-plus-rerank came out identical to dense-plus-rerank — the same numbers to three decimal places on all four metrics — for an extra 0.05 seconds per query. The reranker had already pushed that class to a perfect 1.000, so there was nothing left for fusion to contribute."
          },
          {
            t: "p",
            text: "So a stage's value is a property of the pipeline, not of the stage. Which explains how you end up with a six-stage retrieval pipeline nobody dares simplify: each stage was measured and justified at the time, and the justifications expired silently."
          },
          {
            t: "p",
            text: "The remedy is a leave-one-out ablation — measure the pipeline with each stage individually removed — rather than a rebuild, because it answers the actual question for each stage without discarding working infrastructure. And I would re-run it whenever a stage is added, since adding a stage is precisely the event that makes earlier ones redundant."
          }
        ]
      }
    ]
  }
});
