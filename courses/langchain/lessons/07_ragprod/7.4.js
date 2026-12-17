EC.receiveLesson({
  id: "7.4",
  lede: "5.7 argued the citation is the one verifiable part of the grounding. This lesson collects on that, and the collection has a sharp edge. Checking whether a cited id was actually retrieved costs **a regex** and catches a fabricated citation with certainty. Checking whether the document *supports the claim* is a different problem, and the obvious proxy fails at it: scoring a claim against its cited document with a cross-encoder gives **+10.094** for a supported claim and **+5.293** for one the document flatly **contradicts** — both strongly positive — while correctly rejecting an off-topic claim at −9.245. A relevance model detects wrong *topics* and cannot detect wrong *facts*.",
  objectives: [
    "Distinguish the three ways a citation can be wrong",
    "Implement the free check and say exactly what it catches",
    "Show why a relevance model is not an entailment check",
    "Count what a per-claim faithfulness check costs",
    "Layer checks by cost against coverage"
  ],
  prerequisites: ["5.7", "6.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "threeways",
      text: "Three ways a citation goes wrong",
      sub: "Only one is free to catch"
    },
    {
      kind: "trace",
      title: "Three ways a citation goes wrong, and only two are catchable for free",
      caption: "The first is correct. The second cites `data-policy`, **a document that was never retrieved — caught by a regex against the context, for nothing.** The third is the hard one: it cites `auth-session`, which **was** retrieved, and the claim it supports is not in it. **A structural check passes it**, because the id is real and present — so detecting it requires reading the document, which is §02's model call.",
      left: "answer",
      codeW: 200,
      vars: ["cited id", "verdict"],
      steps: [
        {
          code: "'...90 days. [data-retention]'",
          state: ["retrieved, supports it", "CORRECT"],
          tone: "good"
        },
        {
          code: "'...180 days. [data-policy]'",
          state: ["never retrieved", "caught by a regex"],
          changed: [1],
          tone: "good",
          note: "free"
        },
        {
          code: "'...90 days. [auth-session]'",
          state: ["retrieved, unrelated", "passes the regex"],
          changed: [1],
          tone: "crit",
          note: "needs a model"
        }
      ],
      t: "diagram",
      id: "dg-7_4-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "The same context, three answers (executed)",
      code: `import re
from ragkit import BY_ID

context = {
    i: BY_ID[i].page_content
    for i in ("data-retention", "data-deletion", "auth-session")
}

def check_ids(answer):
    cited = set(re.findall(r"\\[([a-z-]+)\\]", answer))
    return cited - set(context), cited

for a in (
    "Retention defaults to 90 days. [data-retention]",
    "Retention is 180 days by default. [data-policy]",
    "Retention defaults to 90 days. [auth-session]",
):
    invented, cited = check_ids(a)
    print(f"{a:52} {'invented: ' + str(invented) if invented else 'ids are fine'}")`,
      out: `Retention defaults to 90 days. [data-retention]      ids are fine
Retention is 180 days by default. [data-policy]      invented: {'data-policy'}
Retention defaults to 90 days. [auth-session]        ids are fine`,
      caption: "The second and third answers are both wrong and only one is detectable cheaply."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The free check is worth having anyway",
      body: [
        {
          t: "p",
          text: "Extracting cited ids and testing membership in the retrieved set is a regex and a set lookup. It catches a **fabricated** citation — an id the model invented — with certainty rather than probabilistically, which is rare in this field."
        },
        {
          t: "p",
          text: "It also catches the loudest failure, because a fabricated citation usually accompanies an answer the model produced from training data rather than from the context — 5.7's *correct ungrounded answer*, which is otherwise undetectable. So run it on every response: it costs nothing and it is exact."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "entailment",
      text: "Does the document support the claim?",
      sub: "And why the obvious proxy fails"
    },
    {
      kind: "flow",
      title: "The proxy does not work, which is more useful than if it had",
      caption: "The proper check is natural-language inference — does the document **entail** the sentence. No NLI model was available, so the lesson uses the cross-encoder as a relevance proxy **and labels it as such.** The result is that **the proxy does not work**, and that is a more useful outcome than a success would have been: it establishes that **relevance and entailment are different questions**, so the component you would reach for does not do the job. A real check needs an entailment model or a model prompted to judge support with the document in front of it — **either way a model call.**",
      cols: 3,
      nodes: [
        { id: "p", label: "Use the cross-encoder as a proxy", sub: "labelled as a proxy", tone: "accent" },
        { id: "f", label: "It does not work", sub: "measured", tone: "crit" },
        { id: "d", label: "Relevance is not entailment", sub: "which is the finding", tone: "violet" },
        {
          id: "n",
          label: "So: an NLI model, or a prompted judge",
          sub: "with the document present",
          tone: "good"
        },
        { id: "c", label: "Either way, a model call", sub: "which brings the cost question", tone: "teal" }
      ],
      edges: [["p", "f"], ["f", "d"], ["d", "n"], ["n", "c"]],
      t: "diagram",
      id: "dg-7_4-02-2"
    },
    {
      t: "p",
      text: "The proper check is natural-language inference — does the document **entail** the sentence. No NLI model is installed in this environment, so what follows uses the cross-encoder as a relevance proxy and is labelled as such. The result is that the proxy does not work, which is more useful than if it had."
    },
    {
      t: "code",
      lang: "text",
      title: "Claim against its cited document (recorded earlier)",
      code: `  +10.094   supported                     'Retention defaults to 90 days and enterprise...'
   +5.293   CONTRADICTED by the document  'Retention is 180 days by default.'
   -9.245   unrelated to this document    'Sessions expire after inactivity.'`,
      caption: "The contradiction scores **strongly positive**. Recorded with a cross-encoder model when this lesson was written, and not run again. The next program shows the same trap with word overlap."
    },
    {
      t: "code",
      lang: "python",
      title: "Similar is not supported (executed)",
      code: `def overlap(claim, text):
    a, b = set(re.findall(r"\\w+", claim.lower())), set(re.findall(r"\\w+", text.lower()))
    return len(a & b) / len(a)

def numbers_fit(claim, text):
    return set(re.findall(r"\\d+", claim)) <= set(re.findall(r"\\d+", text))

for title, claim in (
    ("supported", "Retention defaults to 90 days."),
    ("contradicted", "Retention defaults to 180 days."),
    ("unrelated", "Sessions end after inactivity."),
):
    t = context["data-retention"]
    print(
        f"{title:13} overlap {overlap(claim, t):.2f}   all numbers in the source: {numbers_fit(claim, t)}"
    )`,
      out: `supported     overlap 1.00   all numbers in the source: True
contradicted  overlap 0.80   all numbers in the source: False
unrelated     overlap 0.00   all numbers in the source: True`,
      caption: "The contradiction has almost the same overlap as the truth. A simple comparison of the numbers finds it at once, and it needs no model."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Relevance and entailment are different questions",
      body: [
        {
          t: "p",
          text: "A sentence that contradicts a document is **topically very close** to it — *“retention is 180 days”* is about exactly what the retention document is about. So a relevance model scores it highly, and it is doing its job correctly."
        },
        {
          t: "p",
          text: "This is 5.4's similarity-against-relevance distinction one level up: relevance is not entailment, in the same way similarity was not relevance. A cross-encoder detects claims about the wrong **topic** and cannot detect claims with the wrong **facts** — which is the half that matters, because an off-topic claim is usually obvious to the reader and a wrong number is not."
        }
      ]
    },
    {
      t: "p",
      text: "So the component you would reach for does not do the job. A real faithfulness check needs a model trained on entailment, or a model prompted specifically to judge support with the document in front of it — and either way it is a model call, which brings the cost question."
    },
    {
      t: "h2",
      n: "03",
      id: "cost",
      text: "What a faithfulness check costs",
      sub: "Per claim, not per answer"
    },
    {
      kind: "matrix",
      title: "One grounding check is certain, the rest are judgement",
      caption: "Checking whether a cited id was actually retrieved costs a **regex** and catches a fabricated citation with **certainty**. Everything else — whether the claim is supported by the cited text — needs a model, and inherits that model's judgement.",
      cols: ["cost", "certainty"],
      rows: [
        "was the cited id retrieved?",
        "does it support the claim?",
        "is anything uncited?",
        "is the answer complete?"
      ],
      cells: [
        [{ text: "a regex", tone: "good" }, { text: "CERTAIN", tone: "good" }],
        [{ text: "a model call", tone: "warn" }, { text: "judgement", tone: "warn" }],
        [{ text: "a regex", tone: "good" }, { text: "certain, but noisy", tone: "warn" }],
        [{ text: "a model call", tone: "crit" }, { text: "judgement, unreliable", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-7_4-03-0"
    },
    {
      t: "code",
      lang: "text",
      title: "A four-sentence answer",
      code: `- Retention defaults to 90 days
- Enterprise tenants can configure between 30 and 730 days
- Deletion requests complete within 30 days
- Backups are retained separately for 35 days

claims to verify : 4
at 1 call each   : 4x the generation cost of the answer itself`,
      caption: "Checking at the answer level passes if **any** part is grounded."
    },
    {
      t: "p",
      text: "That is the trap in a cheap implementation: a single check over the whole answer against the whole context will pass an answer whose first sentence is grounded and whose fourth is invented. Faithfulness is a property of each claim, so the check has to decompose the answer — which is itself a model call."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "Which is why it is sampled",
      body: [
        {
          t: "p",
          text: "At several calls per response, verifying everything can cost more than generating everything. So faithfulness checking in production is usually either **sampled** — a percentage of traffic, for monitoring rather than blocking — or **targeted** at responses another signal already flagged."
        },
        {
          t: "p",
          text: "7.1's guard is the natural trigger: it measured AUC 0.943 at identifying queries where retrieval was weak, and those are exactly the responses most likely to be ungrounded. Spending the expensive check there rather than uniformly is the same routing argument that 7.2 reached about query transformation."
        }
      ]
    },
    { t: "h2", n: "04", id: "layer", text: "The layering", sub: "By cost against coverage" },
    {
      kind: "matrix",
      title: "Four checks, three of them free or cheap",
      caption: "The layering is the practical answer to §02's cost problem: **run the free checks on every answer and the expensive one on a sample or on the ones the free checks flagged.** The first two cost a regex. The third — every sentence making a factual claim carries a citation — is cheap and catches the common case of a grounded first paragraph followed by three ungrounded ones. Only per-claim entailment needs a model, and it is the only one that catches §01's third row.",
      cols: ["Cost", "Coverage"],
      rows: [
        "Cited ids were retrieved",
        "At least one citation",
        "Every claim carries one",
        "Per-claim entailment"
      ],
      cells: [
        [{ text: "free", tone: "good" }, "every answer"],
        [{ text: "free", tone: "good" }, "every answer"],
        [{ text: "cheap", tone: "good" }, "every answer"],
        [{ text: "expensive", tone: "crit" }, { text: "sampled or flagged", tone: "warn" }]
      ],
      t: "diagram",
      id: "dg-7_4-04-3"
    },
    {
      t: "table",
      head: ["cost", "coverage", "check"],
      rows: [
        ["free", "every answer", "cited ids exist in the retrieved context"],
        ["free", "every answer", "the answer contains at least one citation"],
        ["cheap", "every answer", "every sentence making a factual claim carries a citation"],
        ["expensive", "sampled or flagged", "per-claim entailment against the cited document"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "5.7's principle, one layer on",
      body: [
        {
          t: "p",
          text: "When you cannot enforce a behaviour, ask for an output that makes it auditable — and then **audit the cheap part always and the expensive part sometimes**."
        },
        {
          t: "p",
          text: "The citation requirement is what makes any of this possible. Without it there is nothing to check: you cannot determine from an answer alone whether the model confined itself to the context. With it, three of the four checks above are free, and the fourth has a well-defined target."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Check an answer against its sources",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Check an answer claim by claim: no source, invented source, a number that is not in the source, and at last a judge. The judge is called only if the cheap checks found nothing."
        }
      ],
      requirements: [
        "One verdict for each claim",
        "Cheap checks first",
        "The number of judge calls",
        "A sample for production"
      ],
      hint: "Split the answer after each citation.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# four checks, cheap ones first; the expensive one only for a sample, and on single
# claims
from langchain_core.messages import HumanMessage
from pydantic import BaseModel
from fake import FakeChatModel, ask, call

class Verdict(BaseModel):
    """Does the source support the claim?"""

    supported: bool

def claims(answer):
    return [
        (s.strip(), re.findall(r"\\[([a-z-]+)\\]", s))
        for s in re.split(r"(?<=\\])\\s*", answer)
        if s.strip()
    ]

def audit(answer, judge=None):
    report = []
    for text, cited in claims(answer):
        body = re.sub(r"\\s*\\[.*?\\]", "", text)
        sources = " ".join(context.get(c, "") for c in cited)
        if not cited:
            report.append((body, "no source"))
        elif any(c not in context for c in cited):
            report.append((body, "invented source"))
        elif not numbers_fit(body, sources):
            report.append((body, "number not in the source"))
        elif (
            judge
            and not judge.with_structured_output(Verdict)
            .invoke([HumanMessage(f"Source: {sources}\\nClaim: {body}")])
            .supported
        ):
            report.append((body, "not supported"))
    return report

def scripted(m):
    return ask(
        call("Verdict", supported="Backups are never" not in m[-1].content)
    )  # a stand-in for a judge model

judge = FakeChatModel([scripted])
answer = (
    "Retention defaults to 90 days. [data-retention] Enterprise tenants can choose up to 900 days. [data-retention] "
    "Erasure takes 30 days. [data-deletion] Backups are never deleted. [data-deletion] Sessions end after 12 hours. [auth-sessions]"
)
print("without a judge:")
[print("  ", *x, sep=" | ") for x in audit(answer)]
print("with a judge:")
[print("  ", *x, sep=" | ") for x in audit(answer, judge)]
print("judge calls:", len(judge.seen), "for", len(claims(answer)), "claims")
sampled = [i for i in range(1000) if hash((i, 7)) % 20 == 0]
print("sample of 5%:", 40 < len(sampled) < 60)`,
        out: `without a judge:
   | Enterprise tenants can choose up to 900 days. | number not in the source
   | Sessions end after 12 hours. | invented source
with a judge:
   | Enterprise tenants can choose up to 900 days. | number not in the source
   | Backups are never deleted. | not supported
   | Sessions end after 12 hours. | invented source
judge calls: 3 for 5 claims
sample of 5%: True`,
        notes: [
          { t: "p", text: "The cheap checks find two of the three errors, and they save judge calls." },
          {
            t: "p",
            text: "Every claim is checked alone. One check for the whole answer passes if any part of it is right."
          },
          {
            t: "p",
            text: "The judge is a scripted stand-in here. Measure a real one against labels written by people, before you trust it (14.7)."
          },
          { t: "p", text: "The cheap checks run for every answer, the judge for a sample." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the faithfulness score that was always high",
      body: [
        {
          t: "p",
          text: "A team adds a faithfulness check: embed the answer, embed the retrieved context, and flag anything below a similarity threshold. The score is high on nearly every response, including ones support has confirmed were wrong."
        },
        {
          t: "p",
          text: "The check measures whether the answer is **about** the context, which it always is — the answer was generated from it. A wrong number in a correct sentence about the right topic is maximally similar to the source document, so the mechanism cannot see the error. This lesson's measurement is the same effect: a flat contradiction scored +5.293, strongly positive."
        },
        {
          t: "p",
          text: "The usable replacement has two parts. The free, exact part: check that cited ids were actually retrieved, which catches fabrication outright. The expensive part: a model asked specifically whether a given document supports a given sentence, run per claim and sampled rather than on every response. A similarity score is not a smaller version of that check — it is measuring a different thing and will look healthy indefinitely."
        }
      ]
    }
  ],
  takeaways: [
    "**Three ways a citation goes wrong**: fabricated id, real id that does not support the claim, or correct.",
    "**Checking a cited id against the retrieved set is a regex**, and catches fabrication with certainty.",
    "**It also catches 5.7's correct ungrounded answer**, which is otherwise undetectable.",
    "**A cross-encoder is not a faithfulness check**: +10.094 supported, **+5.293 contradicted**, −9.245 off-topic.",
    "**Because a contradicting sentence is topically close to the document** — the model is behaving correctly.",
    "**Relevance is not entailment**, which is 5.4's similarity-against-relevance distinction one level up.",
    "**So the proxy detects wrong topics and cannot detect wrong facts** — the half that matters.",
    "**Faithfulness is per claim, not per answer** — an answer-level check passes if any part is grounded.",
    "**At several calls per response it can cost more than generation**, so it is sampled or targeted.",
    "**7.1's guard is the natural trigger**, at AUC 0.943 for identifying weak retrieval.",
    "**Layer by cost against coverage**: free checks always, the expensive one sampled.",
    "**An answer-to-context similarity score will look healthy indefinitely** — it measures a different thing.",
    "**None of it is possible without the citation requirement** — there would be nothing to check."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A claim the cited document flatly contradicts scored +5.293 on a cross-encoder, against +10.094 for a supported claim. Why?",
        options: [
          "It is miscalibrated for short claims",
          "It measures relevance, not entailment",
          "The contradiction shares more vocabulary",
          "Logits are not comparable between pairs"
        ],
        answer: 1,
        why: "'Retention is 180 days' is about precisely what the retention document is about, so a relevance model scores it highly and is doing its job. Entailment — does this document support this sentence — is a different question, and the gap is the same one 5.4 drew between similarity and relevance. The practical consequence is that the proxy catches wrong topics and misses wrong facts."
      },
      {
        stem: "Which citation failure can be caught for free, and with certainty?",
        options: [
          "A claim the cited document does not support",
          "A cited id that was never retrieved",
          "A claim that carries no citation at all",
          "A citation attached to the wrong sentence"
        ],
        answer: 1,
        why: "Extracting ids with a regex and testing membership in the retrieved set is exact, not probabilistic — either the id was there or it was not. It also catches the most important failure indirectly, because a fabricated citation usually accompanies an answer produced from training data rather than from the context, which 5.7 identified as otherwise undetectable."
      },
      {
        stem: "Why must a faithfulness check operate per claim rather than per answer?",
        options: [
          "Models cite per sentence, not per answer",
          "Grounded sentences can hide an invented one",
          "Per-answer checks overflow the context",
          "Claims carry different confidence levels"
        ],
        answer: 1,
        why: "Faithfulness is a property of each individual assertion, and a single judgement over a whole answer against a whole context is satisfied by partial grounding. A four-sentence answer therefore needs four checks — which is what makes the check expensive, and why it is typically sampled or targeted at responses another signal has already flagged."
      },
      {
        stem: "A team measures faithfulness as similarity between the answer and the retrieved context. What will they observe?",
        options: [
          "Low scores on hallucinated answers",
          "High scores, even on wrong answers",
          "Scores that track retrieval quality",
          "High variance needing a larger sample"
        ],
        answer: 1,
        why: "The answer was generated from the context, so it is topically aligned with it by construction. A wrong number inside a correct sentence about the right topic is maximally similar to the source. This lesson measured the same effect directly — a flat contradiction scored strongly positive — so the metric will look healthy indefinitely while missing exactly the errors it was added to find."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Grounding and faithfulness",
    questions: [
      {
        level: "core",
        q: "How would you check whether an answer is grounded in its sources?",
        strong: "A strong answer separates the free exact check from the expensive one.",
        answer: [
          {
            t: "p",
            text: "In two layers, because the cheap half is exact and the expensive half is the one that matters."
          },
          {
            t: "p",
            text: "The cheap layer: require the model to cite document ids, then extract them with a regex and check they were actually in the retrieved set. That is exact rather than probabilistic — either the id was there or it was not — and it catches fabrication outright. It also catches the failure where the model answered from training data instead of the context, which is otherwise invisible because the answer can be fluent and even correct."
          },
          {
            t: "p",
            text: "The expensive layer is whether the cited document actually supports the claim. That needs a model asked specifically to judge support, and it has to run per claim, because an answer-level check is satisfied by partial grounding — three grounded sentences will hide one invented one."
          },
          {
            t: "p",
            text: "Which makes it several calls per response, potentially more than generation costs. So I would sample it for monitoring rather than block on it, and target the sample at responses where the retrieval guard already said the context was weak."
          }
        ]
      },
      {
        level: "advanced",
        q: "Someone proposes measuring faithfulness as answer-to-context similarity. What do you say?",
        strong: "A strong answer knows it measures the wrong thing and has evidence.",
        answer: [
          {
            t: "p",
            text: "That it will look healthy indefinitely while missing the errors it was added to find, because it measures topical alignment rather than support."
          },
          {
            t: "p",
            text: "The answer was generated from the context, so it is about the context by construction. A wrong number inside an otherwise correct sentence on the right topic is maximally similar to the source document."
          },
          {
            t: "p",
            text: "I measured this with a cross-encoder, which is the strongest relevance model I had. A claim the document supported scored +10.1. A claim the document flatly contradicted — saying 180 days where the document said 90 — scored +5.3, strongly positive. An off-topic claim scored −9.2. So the model distinguishes wrong topics perfectly and cannot distinguish wrong facts at all."
          },
          {
            t: "p",
            text: "And it is not that the model is broken. A contradicting sentence genuinely is topically close to what it contradicts. Relevance and entailment are different questions, in exactly the way similarity and relevance are different questions — it is the same confusion one level up."
          },
          {
            t: "p",
            text: "So I would replace it with the citation check, which is free and exact, plus a proper entailment judgement sampled per claim. And I would be explicit that a similarity score is not a cheaper version of that check — it is measuring something else."
          }
        ]
      },
      {
        level: "core",
        q: "What would you require of an answer so that you can audit it later?",
        strong: "A strong answer names citations and what each becomes possible.",
        answer: [
          {
            t: "p",
            text: "A citation of the document id behind each factual claim — and I would require it even for answers nobody intends to audit, because of how much it unlocks downstream."
          },
          {
            t: "p",
            text: "The immediate use is the free grounding check: extract the ids with a regex and confirm they were in the retrieved context. That is exact rather than probabilistic, and it catches the case where the model answered from training data instead of the context — which is otherwise invisible, because such an answer can be fluent and even correct."
          },
          {
            t: "p",
            text: "It makes two other things possible that are not about grounding at all. Cache invalidation: if a cache entry records which documents its answer cited, then editing a document invalidates exactly the entries that depended on it — which is the staleness condition almost nobody implements. And injection detection: an answer citing documents the query had no business touching is a computable signal."
          },
          {
            t: "p",
            text: "So one output requirement serves grounding, caching and security. That is the general shape worth internalising: when you cannot enforce a behaviour, require an output that makes it auditable — and then the audits you did not plan for become cheap too."
          }
        ]
      }
    ]
  }
});
