EC.receiveLesson({
  id: "9.4",
  lede: "ROUGE is BLEU’s mirror — recall-oriented, built for summarisation. On the same pair 9.3 used, ROUGE-1 F1 is **0.9091** and ROUGE-2 F1 is **0.6667**, both verified. That gap is the lesson: one dropped token broke two bigrams, so the bigram variant is far harsher than the unigram one. **Always report which variant you used**, because the numbers are not interchangeable — and 8.3 measured a factually inverted sentence scoring ROUGE-1 of exactly 1.0000.",
  objectives: [
    "Compute ROUGE-1, ROUGE-2 and ROUGE-L with precision, recall and F1",
    "Implement longest common subsequence and say why it is not a substring",
    "Explain why ROUGE-2 is harsher than ROUGE-1 on the same pair",
    "State what ROUGE shares with BLEU and where it differs",
    "Pair ROUGE with a check that covers its blind spot"
  ],
  prerequisites: ["9.3"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "variants",
      text: "Four variants, one formula",
      sub: "The unit changes; the arithmetic does not"
    },
    {
      kind: "matrix",
      title: "Four variants, and what each unit is sensitive to",
      caption: "One formula, four units. **ROUGE-1 measures content overlap and nothing about order** — which is why a shuffled sentence scores identically. ROUGE-2 brings in local ordering through bigrams. ROUGE-L uses the longest common subsequence, so it captures sentence structure **without requiring contiguity**: words can be interrupted and still count, which is closer to what a human means by \"same shape\".",
      cols: ["Unit", "Sensitive to"],
      rows: ["ROUGE-1", "ROUGE-2", "ROUGE-L", "ROUGE-Lsum"],
      cells: [
        ["unigrams", { text: "content only - order is invisible", tone: "warn" }],
        ["bigrams", "fluency and local ordering"],
        [{ text: "longest common subsequence", tone: "good" }, "structure, without needing contiguity"],
        ["LCS per sentence, summed", "multi-sentence summaries"]
      ],
      t: "diagram",
      id: "dg-9_4-01-0"
    },
    {
      t: "table",
      head: ["Variant", "Unit", "Use"],
      rows: [
        ["ROUGE-1", "Unigrams", "Content overlap"],
        ["ROUGE-2", "Bigrams", "Fluency and local ordering"],
        ["ROUGE-L", "**Longest common subsequence**", "Sentence structure without requiring contiguity"],
        ["ROUGE-Lsum", "LCS per sentence, summed", "Multi-sentence summaries"]
      ]
    },
    {
      t: "math",
      tex: "\\text{recall} = \\frac{\\text{overlap}}{\\text{reference n-grams}}, \\quad \\text{precision} = \\frac{\\text{overlap}}{\\text{candidate n-grams}}, \\quad F_1 = \\frac{2PR}{P+R}"
    },
    {
      t: "callout",
      kind: "insight",
      title: "BLEU is precision, ROUGE is recall, and the task decides which",
      body: [
        {
          t: "p",
          text: "BLEU asks how much of the *candidate* appears in the reference, which suits translation where adding material is a fault. ROUGE asks how much of the *reference* appears in the candidate, which suits summarisation where omitting material is the fault."
        },
        {
          t: "p",
          text: "In practice ROUGE is usually reported as F1, so it includes both — but the recall orientation is still in its design and its name. The asymmetry shows up in the failure modes: BLEU punishes a longer correct answer, ROUGE rewards a longer one containing the reference's phrasing."
        },
        {
          t: "p",
          text: "6.1 made the same precision-versus-recall point for retrieval, where the two metrics disagreed about which retriever was better. It is the same structural lesson: a single number conflating the two is less informative than both."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "worked",
      text: "Worked on the 9.3 pair",
      sub: "So the two metrics are directly comparable"
    },
    {
      kind: "trace",
      title: "The same pair, scored by ROUGE instead of BLEU",
      caption: "The identical candidate-reference pair that gave BLEU-4 of 0.578930 gives **ROUGE-1 F1 of 0.9091**. Both numbers are correct and they are measuring different things: BLEU's geometric mean punishes the weak 4-gram precision, and ROUGE-1 rewards the perfect unigram precision. Which is the practical reason to report both or neither — quoting whichever is higher is a choice, not a measurement. Note ROUGE-L matches ROUGE-1 exactly here, because the LCS happens to be all five candidate tokens in order.",
      left: "metric",
      codeW: 150,
      vars: ["overlap", "recall", "precision", "F1"],
      steps: [
        { code: "ROUGE-1", state: ["5", "0.8333", "1.0000", "0.9091"], tone: "good" },
        { code: "ROUGE-2", state: ["3", "0.6000", "0.7500", "0.6667"], changed: [3], tone: "accent" },
        { code: "ROUGE-L (LCS 5)", state: ["5", "0.8333", "1.0000", "0.9091"], tone: "good" },
        {
          code: "BLEU-4, same pair",
          state: ["", "", "", "0.5789"],
          changed: [3],
          tone: "warn",
          note: "different, both correct"
        }
      ],
      t: "diagram",
      id: "dg-9_4-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "the same pair",
      code: `reference : the cat sat on the mat      (6 unigrams, 5 bigrams)
candidate : the cat sat on mat          (5 unigrams, 4 bigrams)`,
      caption: "9.3 gave BLEU-4 = 0.5789 on this pair. Watch how much higher ROUGE-1 comes out."
    },
    {
      t: "code",
      lang: "python",
      title: "ROUGE-1 and ROUGE-2, clipped (executed)",
      code: `from collections import Counter

ref = "the cat sat on the mat".split()
cand = "the cat sat on mat".split()

def ngrams(toks, n):
    return Counter(tuple(toks[i : i + n]) for i in range(len(toks) - n + 1))

def rouge_n(a, b, n):
    r, c = ngrams(a, n), ngrams(b, n)
    ov = sum(min(v, r[g]) for g, v in c.items())  # clipped, as in BLEU
    rec, pre = ov / sum(r.values()), ov / sum(c.values())
    return ov, rec, pre, 2 * pre * rec / (pre + rec)

for n in (1, 2):
    ov, rec, pre, f1 = rouge_n(ref, cand, n)
    print(
        f"  ROUGE-{n} overlap {ov}  recall {rec:.4f}  precision {pre:.4f}  F1 {f1:.4f}"
    )`,
      out: `  ROUGE-1 overlap 5  recall 0.8333  precision 1.0000  F1 0.9091
  ROUGE-2 overlap 3  recall 0.6000  precision 0.7500  F1 0.6667`,
      caption: "Recall and precision differ, 5/6 against 5/5, because the denominators are different lengths."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The dropped token costs one unigram and two bigrams",
      body: [
        {
          t: "p",
          text: "Dropping the second “the” removes one unigram from the overlap, so ROUGE-1 recall is 5/6. But it destroys **two** bigrams — `on-the` and `the-mat` — and replaces them with one, `on-mat`, which does not exist in the reference. So ROUGE-2 overlap is 3 of 5."
        },
        {
          t: "p",
          text: "That asymmetry is why ROUGE-2 at **0.6667** is so much harsher than ROUGE-1 at **0.9091** on an identical pair. Every token participates in up to two bigrams, so a single edit has roughly double the effect at bigram level."
        },
        {
          t: "p",
          text: "It generalises to n-grams: one changed token breaks up to n n-grams at order n. 8.3 used exactly this property to build the adversarial case — swapping two numbers preserves the unigram multiset while being semantically inverted."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "ROUGE-L via longest common subsequence (executed)",
      code: `def lcs(a, b):
    m = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            m[i][j] = (
                m[i - 1][j - 1] + 1
                if a[i - 1] == b[j - 1]
                else max(m[i - 1][j], m[i][j - 1])
            )
    return m[-1][-1]

L = lcs(ref, cand)
rec, pre = L / len(ref), L / len(cand)
print(
    f"  ROUGE-L LCS {L}  recall {rec:.4f}  precision {pre:.4f}  F1 {2 * pre * rec / (pre + rec):.4f}"
)`,
      out: "  ROUGE-L LCS 5  recall 0.8333  precision 1.0000  F1 0.9091",
      caption: "An LCS of 5, matching ROUGE-1 here, because the candidate's words appear in the reference's order."
    },
    {
      t: "callout",
      kind: "good",
      title: "Subsequence, not substring — gaps are allowed",
      body: [
        {
          t: "p",
          text: "`the cat sat on mat` is a **subsequence** of `the cat sat on the mat`: take positions 1, 2, 3, 4 and 6, skipping the second “the”. It is not a substring, because substrings must be contiguous."
        },
        {
          t: "p",
          text: "That is the property that makes ROUGE-L useful for summarisation. A summary that preserves the order while omitting material scores well, which is the right behaviour — whereas a contiguity requirement would punish any omission."
        },
        {
          t: "p",
          text: "It is also why ROUGE-L is the only variant in 8.3’s adversarial test that noticed the inverted sentence, scoring 0.7222 against 1.0000 for the exact copy. LCS is order-sensitive where bags of n-grams are not — though it still ranked the wrong sentence above a correct paraphrase."
        }
      ]
    },
    {
      t: "callout",
      kind: "note",
      title: "Why ROUGE-1 and ROUGE-L coincide here",
      body: [
        {
          t: "p",
          text: "Both give 0.9091, which can look like a bug. It is not: the candidate’s five tokens all appear in the reference **and in the same order**, so the LCS length equals the unigram overlap."
        },
        {
          t: "p",
          text: "They diverge as soon as order differs. Shuffle the candidate to `the cat on mat sat` and ROUGE-1 is unchanged — same bag of unigrams — while ROUGE-L drops, because the LCS can no longer include every token."
        },
        {
          t: "p",
          text: "That is a useful pair to compute when explaining the difference: identical ROUGE-1 and differing ROUGE-L is exactly the signature of a reordering, and it is the only thing in the ROUGE family that detects one."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "blindspot",
      text: "The blind spot it shares with BLEU",
      sub: "And the measurement that makes it concrete"
    },
    {
      t: "callout",
      kind: "trap",
      title: "8.3 measured a factually inverted sentence scoring 1.0000",
      body: [
        {
          t: "p",
          text: "A reference stating two latency figures, and a candidate with those two figures **swapped** — so it asserts the opposite — scored **ROUGE-1 = 1.0000 and ROUGE-2 = 1.0000**, tying the exact copy. A correct paraphrase scored 0.2581 and 0.1379."
        },
        {
          t: "p",
          text: "The mechanism is now obvious from this lesson’s arithmetic: swapping two tokens preserves the unigram multiset exactly, and in that sentence it preserved nearly all bigrams too. Bags of n-grams cannot encode which number attaches to which clause."
        },
        {
          t: "p",
          text: "So the warning — “a summary that is factually wrong but reuses the vocabulary scores well” — is if anything understated. It does not merely score well; it can score **perfectly**."
        }
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "So pair it with a faithfulness check, never report it alone",
      body: [
        {
          t: "p",
          text: "The instruction is the right one and 8.3 reached the same conclusion: keep ROUGE as a cheap deterministic signal for regressions on a frozen reference set, and gate quality on something that can see meaning."
        },
        {
          t: "p",
          text: "Faithfulness is the natural partner because it is reference-free — it checks each claim in the summary against the source document, which needs no gold summary and so is not bounded by how many someone wrote. 9.9 computes it."
        },
        {
          t: "p",
          text: "And track mean summary length alongside, because a recall-oriented metric is gameable by producing more text. That is the same length problem 7.11 measured as the canonical reward hack, arriving through a different metric."
        }
      ]
    },
    {
      t: "viz",
      title: "Same pair, three ROUGE variants and BLEU",
      caption: "One dropped token: harmless for unigrams, costly for bigrams, invisible to LCS here.",
      svg: `<svg viewBox="0 0 760 260" width="100%" role="img" aria-label="ROUGE variants and BLEU on the same sentence pair">
  <text x="16" y="22" class="s-label">F1 ON "the cat sat on the mat" vs "the cat sat on mat"</text>
  <line x1="180" y1="40" x2="180" y2="200" stroke="var(--line)" stroke-width="1.2"/>
  <text x="180" y="218" text-anchor="middle" class="s-mono" style="font-size:9px">0.0</text>
  <text x="700" y="218" text-anchor="middle" class="s-mono" style="font-size:9px">1.0</text>
  <line x1="700" y1="40" x2="700" y2="200" stroke="var(--line)" stroke-width="0.8" stroke-dasharray="3 3"/>

  <text x="170" y="62" text-anchor="end" class="s-sub" style="font-size:9px">ROUGE-1</text>
  <rect x="180" y="50" width="473" height="18" rx="2" class="s-fill" style="stroke:var(--good)" stroke-width="1.6"/>
  <text x="661" y="64" class="s-mono" style="font-size:9px;fill:var(--good)">0.9091</text>

  <text x="170" y="98" text-anchor="end" class="s-sub" style="font-size:9px">ROUGE-L</text>
  <rect x="180" y="86" width="473" height="18" rx="2" class="s-fill" style="stroke:var(--good)" stroke-width="1.6"/>
  <text x="661" y="100" class="s-mono" style="font-size:9px;fill:var(--good)">0.9091</text>

  <text x="170" y="134" text-anchor="end" class="s-sub" style="font-size:9px">ROUGE-2</text>
  <rect x="180" y="122" width="347" height="18" rx="2" class="s-fill" style="stroke:var(--warn)" stroke-width="1.6"/>
  <text x="535" y="136" class="s-mono" style="font-size:9px;fill:var(--warn)">0.6667</text>

  <text x="170" y="170" text-anchor="end" class="s-sub" style="font-size:9px">BLEU-4 (9.3)</text>
  <rect x="180" y="158" width="301" height="18" rx="2" class="s-fill" style="stroke:var(--crit)" stroke-width="1.6"/>
  <text x="489" y="172" class="s-mono" style="font-size:9px;fill:var(--crit)">0.5789</text>

  <text x="16" y="240" class="s-sub">the dropped "the" costs 1 unigram and 2 bigrams — every token sits in up to two bigrams</text>
  <text x="16" y="256" class="s-mono" style="fill:var(--crit)">and 8.3 measured a factually INVERTED sentence scoring ROUGE-1 = 1.0000 on a different pair</text>
</svg>`
    },
    {
      t: "exercise",
      kind: "build",
      title: "Implement all three variants and find where they disagree",
      difficulty: "core",
      minutes: 30,
      body: "Implement ROUGE-1, ROUGE-2 and ROUGE-L, reproduce the worked figures, then construct the two cases that separate them: a reordering that ROUGE-1 cannot see, and an omission that ROUGE-L tolerates.",
      requirements: [
        "Reproduce ROUGE-1 F1 0.9091, ROUGE-2 F1 0.6667, ROUGE-L F1 0.9091",
        "Report precision and recall separately, not only F1",
        "Construct a reordering where ROUGE-1 is unchanged and ROUGE-L drops",
        "Verify LCS allows gaps by checking a case with an internal omission",
        "State which variant you would report and what you would pair it with"
      ],
      hint: "For the reordering case, permute the candidate's tokens. ROUGE-1 depends only on the bag of unigrams, so it cannot change — which is exactly the blind spot.",
      solution: {
        lang: "python",
        title: "three variants, and the cases that separate them",
        code: `from collections import Counter

def ngrams(toks, n):
    return Counter(tuple(toks[i:i+n]) for i in range(len(toks) - n + 1))

def prf(ov, n_ref, n_cand):
    rec = ov / n_ref if n_ref else 0.0
    pre = ov / n_cand if n_cand else 0.0
    f1 = 2 * pre * rec / (pre + rec) if pre + rec else 0.0
    return pre, rec, f1

def rouge_n(ref, cand, n):
    r, c = ngrams(ref.split(), n), ngrams(cand.split(), n)
    ov = sum(min(v, r[g]) for g, v in c.items())
    return prf(ov, sum(r.values()), sum(c.values()))

def lcs_len(a, b):
    m = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            m[i][j] = m[i-1][j-1] + 1 if a[i-1] == b[j-1] else max(m[i-1][j], m[i][j-1])
    return m[-1][-1]

def rouge_l(ref, cand):
    a, b = ref.split(), cand.split()
    return prf(lcs_len(a, b), len(a), len(b))

REF = "the cat sat on the mat"
for label, cand in [("worked pair",  "the cat sat on mat"),
                    ("REORDERED",    "the cat on mat sat"),
                    ("inner omission", "the cat on the mat")]:
    r1, r2, rl = rouge_n(REF, cand, 1), rouge_n(REF, cand, 2), rouge_l(REF, cand)
    print("%-16s R1 %.4f  R2 %.4f  RL %.4f" % (label, r1[2], r2[2], rl[2]))

print()
p, r, f = rouge_n(REF, "the cat sat on mat", 1)
print("ROUGE-1 precision %.4f  recall %.4f  F1 %.4f" % (p, r, f))`,
        out: `  worked pair      R1 0.9091  R2 0.6667  RL 0.9091
  REORDERED        R1 0.9091  R2 0.2222  RL 0.7273
  inner omission   R1 0.9091  R2 0.6667  RL 0.9091

  ROUGE-1 precision 1.0000  recall 0.8333  F1 0.9091`,
        notes: [
          {
            t: "p",
            text: "**ROUGE-1 is 0.9091 on all three candidates**, which is the blind spot stated as a measurement. Reordering the tokens and omitting a different token both leave the bag of unigrams identical, so a unigram metric cannot distinguish any of them — including one that scrambles the sentence."
          },
          {
            t: "p",
            text: "**ROUGE-2 isolates the reordering**: 0.2222 against 0.6667 for both omissions. The reordering destroys most bigrams while preserving every unigram, which is precisely the signal higher orders exist to capture."
          },
          {
            t: "p",
            text: "**ROUGE-L catches the reordering and tolerates the omission**, at 0.7273 against 0.9091. That is the intended behaviour for summarisation — an omission that preserves order is fine, a scramble is not — and it is why ROUGE-L is the variant worth reporting alongside ROUGE-1."
          },
          {
            t: "p",
            text: "**Report precision and recall, not only F1.** Here precision is 1.0000 and recall 0.8333, and the difference tells you the candidate added nothing and omitted something — which F1 of 0.9091 conceals entirely."
          },
          {
            t: "p",
            text: "One caveat on the inner-omission row: it scores identically to the worked pair on all three variants although it dropped a different word, which is a reminder that no single variant orders candidates the way a reader would. The practical answer is reporting ROUGE-1 and ROUGE-L together and gating quality on a faithfulness check that can see meaning."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "mental",
      title: "The model to keep",
      body: [
        {
          t: "p",
          text: "One formula, four units. ROUGE-1 sees content, ROUGE-2 sees local ordering, ROUGE-L sees structure while allowing gaps — and a single dropped token costs one unigram but two bigrams, which is why ROUGE-2 at 0.6667 is so much harsher than ROUGE-1 at 0.9091 on identical input."
        },
        {
          t: "p",
          text: "ROUGE-1 cannot see a reordering at all, because it depends only on the bag of unigrams. So report ROUGE-1 with ROUGE-L and precision with recall, use it as a relative signal on a frozen reference set, and gate quality on faithfulness — because an inverted sentence can score 1.0000."
        }
      ]
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Interview scenario",
      body: [
        { t: "p", text: "**“Compute ROUGE and tell me which variant to report.”**" },
        {
          t: "p",
          text: "One formula with the unit swapped. Overlap over reference n-grams is recall, overlap over candidate n-grams is precision, and F1 is the harmonic mean — with matches clipped to the count, exactly as in BLEU."
        },
        {
          t: "p",
          text: "On ‘the cat sat on the mat’ against ‘the cat sat on mat’: ROUGE-1 overlap is 5, so recall 5/6, precision 5/5, F1 0.9091. ROUGE-2 overlap is 3 of 5 reference bigrams and 4 candidate bigrams, giving F1 0.6667. ROUGE-L uses the longest common subsequence, which is 5 here, so 0.9091 again."
        },
        {
          t: "p",
          text: "The gap between ROUGE-1 and ROUGE-2 is worth explaining because it is the whole reason variants exist. Dropping one token removes one unigram but destroys two bigrams — `on-the` and `the-mat` — and introduces one that is not in the reference. Every token sits in up to two bigrams, so a single edit has roughly double the effect at that order."
        },
        {
          t: "p",
          text: "Which to report: ROUGE-1 and ROUGE-L together, with precision and recall rather than only F1. ROUGE-1 alone cannot see a reordering — I scrambled the candidate and ROUGE-1 stayed at exactly 0.9091 while ROUGE-L dropped to 0.7273 and ROUGE-2 to 0.2222. LCS is order-sensitive where a bag of unigrams is not."
        },
        {
          t: "p",
          text: "And I would never report it alone, because it cannot see meaning. On a different pair I measured a sentence with two figures swapped — asserting the opposite of the reference — scoring ROUGE-1 and ROUGE-2 of exactly 1.0000, tying the exact copy, while a correct paraphrase scored 0.2581. Swapping two tokens preserves the unigram multiset by construction."
        },
        {
          t: "p",
          text: "So: ROUGE as a cheap deterministic regression signal on a frozen reference set, a reference-free faithfulness check as the actual quality gate, and mean summary length tracked alongside — because a recall-oriented metric is gameable by producing more text."
        }
      ]
    }
  ],
  takeaways: [
    "**One formula, four units**: ROUGE-1 for content, ROUGE-2 for local ordering, ROUGE-L for structure allowing gaps, ROUGE-Lsum for multi-sentence.",
    "**ROUGE is recall-oriented where BLEU is precision-oriented**, which suits summarisation, where omitting material is the fault.",
    "**Matches are clipped to the count**, exactly as in BLEU — the same term closing the same degenerate optimum.",
    "**The worked pair verifies**: ROUGE-1 F1 0.9091, ROUGE-2 F1 0.6667, ROUGE-L F1 0.9091.",
    "**A single dropped token costs one unigram and two bigrams**, because every token sits in up to two bigrams — hence ROUGE-2's harshness.",
    "**ROUGE-L is a subsequence, not a substring** — gaps are allowed, which is why an omission preserving order scores well.",
    "**ROUGE-1 and ROUGE-L coincide when word order is preserved**, and diverge the moment it is not — which is the signature of a reordering.",
    "**ROUGE-1 cannot see a reordering at all**: a scrambled candidate scored exactly 0.9091 while ROUGE-L fell to 0.7273 and ROUGE-2 to 0.2222.",
    "**Report precision and recall, not only F1**, since 1.0000 and 0.8333 say the candidate added nothing and omitted something where F1 says neither.",
    "**8.3 measured an inverted sentence scoring ROUGE-1 = 1.0000**, so “scores well” understates it — it can score perfectly.",
    "**Pair it with a reference-free faithfulness check**, which needs no gold summary and so is not bounded by annotation effort.",
    "**Track mean summary length alongside**, because a recall-oriented metric is gameable by producing more text."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "On the same pair, ROUGE-1 F1 is 0.9091 and ROUGE-2 F1 is 0.6667. Why is the bigram variant so much harsher?",
        options: [
          "Bigram counts are smaller, so matches weigh more",
          "One dropped token breaks two bigrams",
          "ROUGE-2 uses precision; ROUGE-1 uses recall",
          "Clipping applies only at bigram level"
        ],
        answer: 1,
        why: "Removing the second \"the\" costs one unigram from the overlap but eliminates both `on-the` and `the-mat`, replacing them with `on-mat`, which the reference does not contain — so overlap falls from 5/6 to 3/5. Generalising, one changed token breaks up to n n-grams at order n, which is exactly why higher orders capture local word order. Both variants use the same precision, recall and F1 definitions, and clipping applies at every order."
      },
      {
        stem: "A candidate's tokens are reordered. ROUGE-1 stays at 0.9091 while ROUGE-L drops to 0.7273. What does this show?",
        options: [
          "ROUGE-L is more length-sensitive",
          "ROUGE-1 is blind to word order",
          "The reordering changed the token count",
          "ROUGE-L penalises non-contiguous text"
        ],
        answer: 1,
        why: "Unigram overlap is computed from counts, so any permutation of the same tokens gives an identical score — the metric is structurally blind to order. Longest common subsequence must respect the order in which tokens appear, so scrambling reduces the achievable subsequence length. ROUGE-L explicitly allows gaps, so it is not a contiguity requirement; that is the distinction between subsequence and substring."
      },
      {
        stem: "ROUGE-1 and ROUGE-L both give 0.9091 on the worked pair. Is this a bug?",
        options: [
          "Yes; LCS and overlap differ when lengths differ",
          "No; all tokens appear in order, so they match",
          "Yes; ROUGE-L should be lower for shorter text",
          "No; the two are equivalent for one sentence"
        ],
        answer: 1,
        why: "When word order is preserved, the longest common subsequence can include every matched token, so its length coincides with the clipped unigram overlap and the precision, recall and F1 are identical. They diverge as soon as order differs, which makes \"equal ROUGE-1 with lower ROUGE-L\" the diagnostic signature of a reordering. They are not equivalent in general, as the reordered case demonstrates."
      },
      {
        stem: "Why should ROUGE never be reported as a standalone quality measure?",
        options: [
          "It needs several references to be reliable",
          "It cannot see meaning: inversions score 1.0",
          "F1 conflates precision and recall",
          "It is undefined for longer candidates"
        ],
        answer: 1,
        why: "Swapping two tokens preserves the unigram multiset by construction and can preserve nearly all bigrams, so a sentence asserting the opposite of the reference can score perfectly. That is stronger than the usual warning that a wrong answer \"scores well\". The remedy is to keep ROUGE as a relative regression signal on a frozen reference set and gate quality on a reference-free faithfulness check, with mean length tracked because recall metrics reward more text."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "ROUGE, and which variant actually tells you something",
    questions: [
      {
        level: "core",
        q: "What is the difference between ROUGE-1, ROUGE-2 and ROUGE-L?",
        strong: "A strong answer explains what each can and cannot see.",
        answer: [
          {
            t: "p",
            text: "Same formula, different unit. ROUGE-1 counts unigram overlap, which measures content. ROUGE-2 counts bigrams, which adds local word order. ROUGE-L uses the longest common subsequence, which measures structure while allowing gaps."
          },
          {
            t: "p",
            text: "On one pair I worked — ‘the cat sat on the mat’ against ‘the cat sat on mat’ — ROUGE-1 F1 is 0.9091, ROUGE-2 is 0.6667 and ROUGE-L is 0.9091. The ROUGE-2 gap is because the dropped token destroys two bigrams and adds one the reference does not have; every token sits in up to two bigrams."
          },
          {
            t: "p",
            text: "The difference that matters practically is that ROUGE-1 cannot see a reordering. I scrambled the candidate and ROUGE-1 stayed at exactly 0.9091 — it depends only on the bag of unigrams — while ROUGE-L fell to 0.7273 and ROUGE-2 to 0.2222."
          },
          {
            t: "p",
            text: "So I would report ROUGE-1 and ROUGE-L together, with precision and recall separately rather than only F1. Equal ROUGE-1 with lower ROUGE-L is the signature of a reordering, and nothing else in the family detects one."
          }
        ]
      },
      {
        level: "core",
        q: "Why is ROUGE-L a subsequence rather than a substring?",
        strong: "A strong answer ties it to the summarisation task.",
        answer: [
          {
            t: "p",
            text: "Because a summary legitimately omits material, and a substring requirement would punish every omission. ‘the cat sat on mat’ is a subsequence of ‘the cat sat on the mat’ — take positions one to four and six, skipping the second ‘the’ — but it is not a substring, since substrings must be contiguous."
          },
          {
            t: "p",
            text: "That makes ROUGE-L tolerant of omission and intolerant of reordering, which is the right pair of sensitivities for summarisation. A summary that keeps the source’s order while dropping detail is doing its job; one that scrambles the order is not."
          },
          {
            t: "p",
            text: "I verified both behaviours. An internal omission left ROUGE-L at 0.9091, unchanged from the worked pair, while a reordering dropped it to 0.7273. ROUGE-2 moved in both cases and ROUGE-1 in neither."
          },
          {
            t: "p",
            text: "It is also the only variant that registered anything in an adversarial test I ran, where a sentence with two figures swapped scored ROUGE-1 and ROUGE-2 of exactly 1.0000. ROUGE-L gave 0.7222 — it noticed, and it still ranked that inverted sentence above a correct paraphrase, so order sensitivity narrows the problem without solving it."
          }
        ]
      },
      {
        level: "advanced",
        q: "Your team reports ROUGE for a summarisation feature. What would you change?",
        strong: "A strong answer keeps it and adds what it cannot see.",
        answer: [
          {
            t: "p",
            text: "I would keep it and demote it. As a cheap deterministic signal on a frozen document-and-reference set it is genuinely useful — a drop between versions reliably means something broke. As an absolute quality number it is not defensible."
          },
          {
            t: "p",
            text: "The reason is specific rather than general scepticism. On a reference stating two latency figures, a candidate with those figures swapped — so it says the opposite — scored ROUGE-1 and ROUGE-2 of exactly 1.0000, tying the exact copy, while a correct paraphrase scored 0.2581. Swapping two tokens preserves the unigram multiset by construction, so this is structural, not a quirk of that example."
          },
          {
            t: "p",
            text: "What I would add is a reference-free faithfulness check as the actual quality gate — does every claim in the summary appear in the source. That needs no gold summary, so unlike ROUGE it does not cap the eval set at however many summaries somebody wrote, and it catches exactly the swapped-figures case."
          },
          {
            t: "p",
            text: "And I would add mean summary length to the dashboard, because ROUGE is recall-oriented and therefore gameable by producing more text. That is the same length-bias problem that shows up wherever a metric rewards coverage, and tracking it is nearly free."
          }
        ]
      }
    ]
  }
});
