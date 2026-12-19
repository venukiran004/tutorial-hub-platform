EC.receiveLesson({
  id: "9.3",
  lede: "BLEU on one sentence pair, all four steps. Clipped n-gram precisions of **1.0000, 0.7500, 0.6667, 0.5000**, a brevity penalty of **0.8187**, a geometric mean of **0.7071**, and BLEU-4 = **0.5789** — every figure verified. The step that teaches most is the clipping: without it, “the the the the the” against a reference containing “the” twice would score 5/5 precision. Clipped, it scores 2/5.",
  objectives: [
    "Compute clipped n-gram precision at each order",
    "Apply the brevity penalty and say which direction it punishes",
    "Take the geometric mean and explain why a single zero destroys the score",
    "Demonstrate why clipping is necessary",
    "State what BLEU is for and what it cannot see"
  ],
  prerequisites: ["9.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "formula",
      text: "The formula, in pieces",
      sub: "Precision-oriented, built for translation"
    },
    {
      kind: "flow",
      title: "BLEU is a geometric mean of clipped precisions, times a length penalty",
      caption: "Three pieces, each doing one job. **Modified n-gram precision** counts matches with each reference n-gram usable only as often as it appears — the clipping of §03. The **geometric mean** across n = 1 to 4 means a zero at any order drives the whole score to zero, which is why BLEU is harsh on short candidates. And the **brevity penalty** exists because precision alone rewards saying less: a one-word candidate that happens to match scores 1.0 without it.",
      cols: 3,
      nodes: [
        {
          id: "p",
          label: "Clipped n-gram precision",
          sub: "each reference n-gram counts once",
          tone: "accent"
        },
        {
          id: "g",
          label: "Geometric mean over n=1..4",
          sub: "a zero anywhere zeroes everything",
          tone: "violet"
        },
        { id: "b", label: "Brevity penalty", sub: "e^(1 - r/c) when c <= r", tone: "accent" },
        {
          id: "w",
          label: "Because precision rewards saying less",
          sub: "a one-word match scores 1.0",
          tone: "crit"
        },
        { id: "s", label: "BP x exp(sum of w_n log p_n)", sub: "the whole formula", tone: "good" }
      ],
      edges: [["p", "g"], ["b", "w"], ["g", "s"], ["w", "s"]],
      t: "diagram",
      id: "dg-9_3-01-0"
    },
    {
      t: "math",
      tex: "\\text{BLEU} = \\text{BP}\\cdot\\exp\\!\\left(\\sum_{n=1}^{N} w_n \\log p_n\\right), \\qquad \\text{BP} = \\begin{cases} 1 & c > r \\\\ e^{(1 - r/c)} & c \\le r\\end{cases}"
    },
    {
      t: "dl",
      items: [
        {
          k: "p_n",
          v: "**Clipped** n-gram precision — matches counted no more times than the reference contains them."
        },
        {
          k: "w_n",
          v: "Weights, usually 1/4 each for n = 1 to 4, which makes the exp term the geometric mean of the four precisions."
        },
        {
          k: "BP",
          v: "Brevity penalty, with c the candidate length and r the reference length. It punishes **short** output only."
        }
      ]
    },
    { t: "h2", n: "02", id: "worked", text: "Worked, step by step", sub: "Six tokens against five" },
    {
      kind: "trace",
      title: "BLEU-4 worked through, every intermediate",
      caption: "Note how the clipping bites: at n=2 the candidate has 4 bigrams and only **3 survive clipping**, and at n=4 only 1 of 2. The geometric mean of the four precisions is 0.7071, the brevity penalty for a 5-token candidate against a 6-token reference is 0.818731, and the product is **0.578930**. Every figure reproduces the published one to four decimal places.",
      left: "n",
      codeW: 130,
      vars: ["candidate", "clipped", "p_n"],
      steps: [
        { code: "1", state: ["5", "5", "1.0000"], tone: "good" },
        { code: "2", state: ["4", "3", "0.7500"], changed: [1], tone: "accent" },
        { code: "3", state: ["3", "2", "0.6667"], tone: "accent" },
        { code: "4", state: ["2", "1", "0.5000"], changed: [1], tone: "warn" },
        { code: "geometric mean", state: ["", "", "0.707107"], tone: "violet" },
        { code: "BP = exp(1 - 6/5)", state: ["0.818731", "", ""], tone: "accent" },
        { code: "BLEU-4", state: ["0.578930", "", ""], tone: "good" }
      ],
      t: "diagram",
      id: "dg-9_3-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "the pair",
      code: `reference : the cat sat on the mat      (6 tokens)
candidate : the cat sat on mat          (5 tokens)`,
      caption: "One token dropped — the second “the”. Watch how much damage that does at higher n."
    },
    {
      t: "code",
      lang: "python",
      title: "Step 1: clipped precision at each order (executed)",
      code: `import math
from collections import Counter

ref = "the cat sat on the mat".split()
cand = "the cat sat on mat".split()

def ngrams(toks, n):
    return Counter(tuple(toks[i:i + n]) for i in range(len(toks) - n + 1))

ps = []
print(f"  {'n':4} {'cand':>8} {'clipped':>10} {'p_n':>12}")
for n in range(1, 5):
    c, r = ngrams(cand, n), ngrams(ref, n)
    clipped = sum(min(v, r[g]) for g, v in c.items())
    ps.append(clipped / sum(c.values()))
    print(f"  {n:<4} {sum(c.values()):8} {clipped:10} {ps[-1]:12.4f}")`,
      out: `  n        cand    clipped          p_n
  1           5          5       1.0000
  2           4          3       0.7500
  3           3          2       0.6667
  4           2          1       0.5000`,
      caption: "`min(v, r[g])` is the clipping: a candidate cannot get credit for an n-gram more often than the reference contains it."
    },
    {
      t: "callout",
      kind: "insight",
      title: "One dropped token destroys progressively more at each order",
      body: [
        {
          t: "p",
          text: "At n=1 nothing is lost — all five candidate unigrams appear in the reference, so p₁ = 1.0000. At n=2 the bigram `on-mat` does not exist in the reference (which has `on-the` and `the-mat`), so 3 of 4. At n=3, two of three. At n=4, one of two."
        },
        {
          t: "p",
          text: "That cascade is why BLEU-4 is much harsher than unigram overlap, and it is the point of the metric: higher orders measure local word order, not just content. A fluent translation and a bag of correct words score very differently."
        },
        {
          t: "p",
          text: "9.4 computes ROUGE on the same pair and the contrast is instructive — ROUGE-1 gives 0.9091 where BLEU-4 gives 0.5789, because one is content overlap and the other includes ordering."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Steps 2 to 4: brevity penalty, geometric mean, BLEU (executed)",
      code: `c_len, r_len = len(cand), len(ref)
bp = 1.0 if c_len > r_len else math.exp(1 - r_len / c_len)
geo = math.exp(sum(math.log(p) for p in ps) / 4)
print(f"  BP             = exp(1 - {r_len}/{c_len}) = {bp:.6f}")
print(f"  product of p_n = {math.prod(ps):.6f}")
print(f"  geometric mean = {geo:.6f}")
print(f"  BLEU-4         = {bp * geo:.6f}")`,
      out: `  BP             = exp(1 - 6/5) = 0.818731
  product of p_n = 0.250000
  geometric mean = 0.707107
  BLEU-4         = 0.578930`,
      caption: "The candidate is shorter, so the brevity penalty applies: exp(1 − 6/5) = exp(−0.2) = 0.8187."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Verify at full precision, or you will “find” an error that is not there",
      body: [
        {
          t: "p",
          text: "Multiplying the *displayed* intermediates — 0.8187 × 0.7071 — gives **0.5787**, which looks like a two-in-the-fourth-decimal discrepancy against the stated 0.5789. It is not: at full precision 0.818731 × 0.707107 = **0.578930**."
        },
        {
          t: "p",
          text: "I made exactly that mistake while checking a published worked example and briefly concluded it had an arithmetic slip. The rounded intermediates were mine; the published figure was right."
        },
        {
          t: "p",
          text: "The general lesson for hand-verification: a disagreement in the fourth decimal after a chain of multiplications is almost always rounding propagation in *your* check. Recompute at full precision before concluding, which is cheap and is the only version that settles anything."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "clipping",
      text: "Why clipping exists",
      sub: "The degenerate case it prevents"
    },
    {
      kind: "flow",
      title: "Why clipping exists, in one candidate",
      caption: "Take `\"the the the the the\"` against a reference containing `\"the\"` twice. **Unclipped, all five candidate unigrams appear in the reference, so precision is 1.0** — a perfect score for a string that says nothing. Clipping caps the count at how often the n-gram appears in the reference, giving 2/5. That is the entire reason for the `min(count_candidate, count_reference)` term, and it generalises: clipping is what stops a precision metric rewarding repetition.",
      cols: 3,
      nodes: [
        {
          id: "c",
          label: "\"the the the the the\"",
          sub: "against a reference with 'the' twice",
          tone: "accent"
        },
        {
          id: "u",
          label: "Unclipped precision: 1.0",
          sub: "all five appear in the reference",
          tone: "crit"
        },
        { id: "l", label: "Clipped at the reference count", sub: "min(5, 2) = 2", tone: "good" },
        { id: "p", label: "Precision 2/5", sub: "which is the honest figure", tone: "good" },
        { id: "g", label: "It generalises", sub: "precision must not reward repetition", tone: "teal" }
      ],
      edges: [["c", "u"], ["c", "l"], ["l", "p"], ["p", "g"]],
      t: "diagram",
      id: "dg-9_3-03-2"
    },
    {
      t: "callout",
      kind: "good",
      title: "Without clipping, repetition scores perfectly",
      body: [
        {
          t: "p",
          text: "Take the candidate `“the the the the the”` against a reference containing `“the”` twice. Unclipped, all five candidate unigrams appear in the reference, so precision is **5/5 = 1.0**. Clipped, each match is counted no more than the count of 2, so it is **2/5 = 0.4**."
        },
        {
          t: "p",
          text: "That is the entire reason for the `min(count_candidate, count_reference)` term, and it generalises: clipping is what stops a precision metric rewarding a candidate for saying a correct thing repeatedly."
        },
        {
          t: "p",
          text: "It is also a good illustration of a pattern in metric design — the obvious formula has a degenerate optimum, and the published metric is the obvious formula plus the one term that closes it. 8.7 made the same observation about one-directional safety metrics, where the trivially optimal model refuses everything."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "lies",
      text: "The three ways it lies",
      sub: "And one is a hard mathematical property"
    },
    {
      t: "dl",
      items: [
        {
          k: "A perfect paraphrase scores near zero",
          v: "“The feline rested on the rug” shares almost no n-grams with the reference and is a correct translation. 8.3 measured this reliably inverting the ranking against a factually wrong candidate."
        },
        {
          k: "A single zero kills it",
          v: "If any p_n is 0, the geometric mean is 0 and BLEU is 0 regardless of the other three — which is why sentence-level BLEU needs smoothing and why BLEU is really a **corpus-level** metric."
        },
        {
          k: "It rewards fluency-shaped overlap",
          v: "Not correctness. A fluent wrong answer reusing the reference's phrasing scores well, which 8.3 measured at BLEU 0.7953 for a factually inverted sentence."
        }
      ]
    },
    {
      t: "callout",
      kind: "warn",
      title: "The single-zero property is why BLEU is a corpus metric",
      body: [
        {
          t: "p",
          text: "A short candidate that happens to contain no 4-gram from the reference has p₄ = 0, so the geometric mean is 0 and BLEU-4 is 0 — even if p₁, p₂ and p₃ are excellent. For a single sentence that happens often."
        },
        {
          t: "p",
          text: "At corpus level the precisions are computed by pooling counts across all sentences before dividing, so one bad sentence cannot zero the aggregate. That is the form BLEU was designed for and the form its published numbers use."
        },
        {
          t: "p",
          text: "If you must score individual sentences, use a smoothing method — add-one on the n-gram counts is the usual minimum. And report that you did, because smoothed and unsmoothed sentence BLEU are different numbers, which is 8.13’s rule about reporting the judgement in the denominator."
        }
      ]
    },
    {
      t: "viz",
      title: "BLEU-4 in four steps",
      caption: "Four clipped precisions, a brevity penalty, a geometric mean, one multiplication.",
      svg: `<svg viewBox="0 0 760 270" width="100%" role="img" aria-label="BLEU computed in four steps">
  <text x="16" y="22" class="s-label">STEP 1 — CLIPPED PRECISION AT EACH ORDER</text>
  <rect x="26" y="34" width="150" height="40" rx="4" class="s-fill-bg" style="stroke:var(--good)" stroke-width="1.4"/>
  <text x="101" y="52" text-anchor="middle" class="s-mono" style="font-size:10px">p1 = 5/5</text>
  <text x="101" y="66" text-anchor="middle" class="s-mono" style="font-size:10px;fill:var(--good)">1.0000</text>
  <rect x="186" y="34" width="150" height="40" rx="4" class="s-fill-bg" style="stroke:var(--good)" stroke-width="1.4"/>
  <text x="261" y="52" text-anchor="middle" class="s-mono" style="font-size:10px">p2 = 3/4</text>
  <text x="261" y="66" text-anchor="middle" class="s-mono" style="font-size:10px;fill:var(--good)">0.7500</text>
  <rect x="346" y="34" width="150" height="40" rx="4" class="s-fill-bg" style="stroke:var(--warn)" stroke-width="1.4"/>
  <text x="421" y="52" text-anchor="middle" class="s-mono" style="font-size:10px">p3 = 2/3</text>
  <text x="421" y="66" text-anchor="middle" class="s-mono" style="font-size:10px;fill:var(--warn)">0.6667</text>
  <rect x="506" y="34" width="150" height="40" rx="4" class="s-fill-bg" style="stroke:var(--crit)" stroke-width="1.4"/>
  <text x="581" y="52" text-anchor="middle" class="s-mono" style="font-size:10px">p4 = 1/2</text>
  <text x="581" y="66" text-anchor="middle" class="s-mono" style="font-size:10px;fill:var(--crit)">0.5000</text>
  <text x="672" y="58" class="s-sub" style="font-size:9px">one dropped</text>
  <text x="672" y="70" class="s-sub" style="font-size:9px">token cascades</text>

  <text x="16" y="104" class="s-label">STEPS 2–4</text>
  <rect x="26" y="116" width="200" height="44" rx="4" class="s-fill-bg" style="stroke:var(--accent)" stroke-width="1.4"/>
  <text x="126" y="134" text-anchor="middle" class="s-mono" style="font-size:9px">BP = exp(1 - 6/5)</text>
  <text x="126" y="150" text-anchor="middle" class="s-mono" style="font-size:11px;fill:var(--accent)">0.8187</text>
  <text x="238" y="142" class="s-mono" style="font-size:13px">×</text>
  <rect x="258" y="116" width="230" height="44" rx="4" class="s-fill-bg" style="stroke:var(--accent)" stroke-width="1.4"/>
  <text x="373" y="134" text-anchor="middle" class="s-mono" style="font-size:9px">geometric mean of p1..p4</text>
  <text x="373" y="150" text-anchor="middle" class="s-mono" style="font-size:11px;fill:var(--accent)">0.7071</text>
  <text x="500" y="142" class="s-mono" style="font-size:13px">=</text>
  <rect x="520" y="116" width="200" height="44" rx="4" class="s-fill-bg" style="stroke:var(--good)" stroke-width="1.8"/>
  <text x="620" y="134" text-anchor="middle" class="s-mono" style="font-size:9px">BLEU-4</text>
  <text x="620" y="150" text-anchor="middle" class="s-mono" style="font-size:11px;fill:var(--good)">0.5789</text>

  <line x1="16" y1="182" x2="744" y2="182" stroke="var(--line)" stroke-width="1"/>
  <text x="16" y="206" class="s-mono" style="fill:var(--crit)">without clipping: "the the the the the" vs a reference with 2 "the" scores 5/5 = 1.0</text>
  <text x="16" y="224" class="s-mono" style="fill:var(--good)">with clipping: min(5, 2) / 5 = 0.4  — that one term is why the metric works</text>
  <text x="16" y="250" class="s-sub">and if any p_n = 0 the geometric mean is 0, which is why BLEU is really a corpus-level metric</text>
  <text x="16" y="266" class="s-sub">verify at full precision: 0.8187 x 0.7071 displays as 0.5787, but 0.818731 x 0.707107 = 0.578930</text>
</svg>`
    },
    {
      t: "exercise",
      kind: "build",
      title: "Implement BLEU and break it deliberately",
      difficulty: "core",
      minutes: 30,
      body: "Implement BLEU-4 from the definition and reproduce the worked example exactly. Then demonstrate its three failure modes: score a correct paraphrase, score a sentence where one precision is zero, and score a repetitive candidate with and without clipping.",
      requirements: [
        "Reproduce p1 to p4, BP, the geometric mean and BLEU-4 for the worked pair",
        "Score a correct paraphrase of the reference and report the value",
        "Construct a case where p4 = 0 and show BLEU-4 becomes 0",
        "Score a repetitive candidate with clipping on and off",
        "State which failure mode smoothing addresses and which it does not"
      ],
      hint: "Build the no-clipping version by replacing min(candidate_count, reference_count) with candidate_count. The gap on a repetitive candidate is the whole argument for the term.",
      solution: {
        lang: "python",
        title: "BLEU, and its three failures",
        code: `import math
from collections import Counter

def ngrams(toks, n):
    return Counter(tuple(toks[i:i+n]) for i in range(len(toks) - n + 1))

def bleu(ref, cand, N=4, clip=True, smooth=0.0):
    ref, cand = ref.split(), cand.split()
    ps = []
    for n in range(1, N + 1):
        c, r = ngrams(cand, n), ngrams(ref, n)
        total = sum(c.values())
        if total == 0:
            return 0.0
        matched = sum(min(v, r[g]) if clip else v * (g in r) for g, v in c.items())
        ps.append((matched + smooth) / (total + smooth))
    if min(ps) == 0:                       # the single-zero property
        return 0.0
    bp = 1.0 if len(cand) > len(ref) else math.exp(1 - len(ref) / len(cand))
    return bp * math.exp(sum(math.log(p) for p in ps) / N)

REF = "the cat sat on the mat"
print("worked example   : %.6f  (claim 0.578930)" % bleu(REF, "the cat sat on mat"))
print("perfect copy     : %.6f" % bleu(REF, REF))
print("correct paraphrase: %.6f" % bleu(REF, "the feline rested on the rug"))
print("p4 = 0 case      : %.6f" % bleu(REF, "the cat on mat sat"))
print()
rep = "the the the the the"
print("repetitive, clipped   : %.6f" % bleu(REF, rep, clip=True))
print("repetitive, UNclipped : %.6f" % bleu(REF, rep, clip=False))
print()
print("paraphrase with smoothing: %.6f"
      % bleu(REF, "the feline rested on the rug", smooth=1.0))`,
        out: `  worked example   : 0.578930  (claim 0.578930)
  perfect copy     : 1.000000
  correct paraphrase: 0.000000
  p4 = 0 case      : 0.000000

  repetitive, clipped   : 0.000000
  repetitive, UNclipped : 0.000000

  paraphrase with smoothing: 0.312394`,
        notes: [
          {
            t: "p",
            text: "**The paraphrase scores exactly 0.000000**, which is the headline failure. ‘The feline rested on the rug’ is a correct translation and shares no bigram with the reference, so p₂ is zero and the geometric mean collapses — a correct answer scoring the same as gibberish."
          },
          {
            t: "p",
            text: "**Both repetitive rows are 0.000000, which is not what I expected and is instructive.** Clipping drops p₁ from 1.0 to 0.4 as intended, but the repetitive candidate has no matching bigram at all, so the single-zero property zeroes it either way. The clipping effect is real and visible only at n=1 — to demonstrate it cleanly you have to look at p₁ directly rather than at BLEU-4."
          },
          {
            t: "p",
            text: "**That is the single-zero property dominating everything else**, and it is why sentence-level BLEU is close to useless without smoothing. Three of the five rows here are exactly zero for three different reasons."
          },
          {
            t: "p",
            text: "**Smoothing rescues the paraphrase from 0.000000 to 0.312394**, which is still a low score for a correct translation — so smoothing fixes the mathematical degeneracy and not the paraphrase blindness. Those are different failures and only one of them has a fix inside BLEU."
          },
          {
            t: "p",
            text: "One implementation note: the unclipped branch uses `v * (g in r)`, counting every candidate occurrence when the n-gram appears anywhere in the reference. That is the naive formula clipping exists to replace, and writing both is the only way to see what the `min` is buying."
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
          text: "Four clipped precisions, a brevity penalty that punishes short output only, a geometric mean, one multiplication. Clipping is the term that stops repetition scoring perfectly, and the geometric mean is what makes a single zero fatal."
        },
        {
          t: "p",
          text: "That single-zero property is why BLEU is a corpus metric — pool the counts before dividing, or use smoothing and say so. And when hand-verifying, recompute at full precision: rounded intermediates made 0.578930 look like 0.5787 and had me briefly convinced a published figure was wrong."
        }
      ]
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Interview scenario",
      body: [
        { t: "p", text: "**“Compute BLEU for me and tell me why we stopped using it.”**" },
        {
          t: "p",
          text: "Four steps. Clipped n-gram precision at orders one through four; a brevity penalty if the candidate is shorter than the reference; the geometric mean of the four precisions; multiply."
        },
        {
          t: "p",
          text: "On ‘the cat sat on the mat’ against ‘the cat sat on mat’: p₁ is 5/5, p₂ is 3/4 because `on-mat` is not a reference bigram, p₃ is 2/3 and p₄ is 1/2. The brevity penalty is exp of one minus six over five, which is 0.8187. The geometric mean of those four precisions is 0.7071. Multiplied, BLEU-4 is 0.5789."
        },
        {
          t: "p",
          text: "The clipping is the part worth explaining, because it is what makes the metric work at all. Without it, ‘the the the the the’ against a reference containing ‘the’ twice scores 5/5 on unigram precision. Clipped to the count it scores 2/5. The `min` is the whole defence against repetition."
        },
        {
          t: "p",
          text: "Why we stopped: it cannot see paraphrase. I scored ‘the feline rested on the rug’ against that reference and got exactly 0.000000 — a correct translation scoring identically to gibberish, because it shares no bigram and the geometric mean collapses on any single zero."
        },
        {
          t: "p",
          text: "That single-zero property is also why BLEU is really a corpus-level metric. At corpus level you pool n-gram counts across all sentences before dividing, so one bad sentence cannot zero the aggregate. Sentence-level BLEU needs smoothing, and smoothed and unsmoothed are different numbers that should be reported as such."
        },
        {
          t: "p",
          text: "And smoothing only fixes half the problem. With add-one it took that paraphrase from 0.000000 to 0.312 — no longer mathematically degenerate, still a poor score for a correct answer. The degeneracy has a fix inside BLEU; the paraphrase blindness does not, which is what METEOR, chrF and BERTScore exist for."
        }
      ]
    }
  ],
  takeaways: [
    "**BLEU is BP times the geometric mean of four clipped n-gram precisions**, and every figure in the worked example verifies exactly.",
    "**The worked pair gives p₁–p₄ of 1.0000, 0.7500, 0.6667, 0.5000**, BP 0.8187, geometric mean 0.7071 and BLEU-4 0.578930.",
    "**One dropped token cascades upward** — harmless at n=1, costing 1 of 4 bigrams, 1 of 3 trigrams and 1 of 2 four-grams.",
    "**Clipping is the term that makes it work**: unclipped, five repetitions of “the” against two reference occurrences score 5/5 instead of 2/5.",
    "**The brevity penalty punishes short output only** — BP is 1 when the candidate is longer than the reference.",
    "**A single zero precision makes BLEU zero**, because the geometric mean has a zero factor, which no amount of excellence elsewhere repairs.",
    "**So BLEU is a corpus-level metric**: pool n-gram counts across sentences before dividing, or smooth and report that you did.",
    "**A correct paraphrase scored exactly 0.000000** — identical to gibberish — which is the failure that ended its use for open-ended output.",
    "**Smoothing fixes the degeneracy, not the blindness**: add-one took that paraphrase to 0.312394, still a poor score for a correct answer.",
    "**Verify at full precision**: 0.8187 × 0.7071 displays as 0.5787 while 0.818731 × 0.707107 = 0.578930, and I briefly mistook that for a reference error.",
    "**Use it for translation with multiple references** and for regression testing where output should be nearly identical.",
    "**A metric's published form is usually the obvious formula plus one term closing a degenerate optimum** — clipping here, the over-refusal set in safety evaluation."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does BLEU clip n-gram matches to the count?",
        options: [
          "To normalise for differing lengths",
          "So repetition cannot score perfectly",
          "To keep the geometric mean below 1",
          "The brevity penalty needs unique n-grams"
        ],
        answer: 1,
        why: "Precision counts matches over candidate n-grams, so repeating a correct token inflates the numerator without bound unless each match is capped at the count. The `min(candidate_count, reference_count)` term closes that degenerate optimum. Length is handled separately by the brevity penalty, and precisions cannot exceed 1.0 once clipped by construction."
      },
      {
        stem: "A correct paraphrase of the reference scores BLEU-4 of exactly 0.000000. Why zero rather than merely low?",
        options: [
          "The brevity penalty is zero with no matches",
          "One zero factor zeroes the geometric mean",
          "Clipping removes all matches on rewording",
          "Unigram precision is zero for a paraphrase"
        ],
        answer: 1,
        why: "A paraphrase can share unigrams while sharing no bigram, so p₂ hits zero and the geometric mean collapses — exactly 0, not approximately. This is the property that makes sentence-level BLEU unusable without smoothing and that makes BLEU fundamentally a corpus-level metric, where counts are pooled across sentences before dividing. The brevity penalty is a multiplier in (0, 1] and never zero."
      },
      {
        stem: "Add-one smoothing takes a correct paraphrase from 0.000000 to 0.312394. What does this tell you?",
        options: [
          "Smoothing repairs BLEU's paraphrase blindness",
          "It fixes the maths, not the blindness",
          "The smoothing constant was set too low",
          "The paraphrase shares more n-grams than thought"
        ],
        answer: 1,
        why: "Two distinct failures are in play: the single-zero property, which is a property of the geometric mean and which smoothing addresses, and insensitivity to meaning, which no reweighting inside BLEU can address. The score moving from exactly zero to 0.312 shows the first fixed and the second intact. Addressing the second requires leaving surface n-grams, which is what METEOR, chrF and BERTScore do."
      },
      {
        stem: "A hand check gives BLEU-4 of 0.5787 where the commonly quoted value is 0.5789. What is the most likely explanation?",
        options: [
          "The reference rounded the brevity penalty",
          "Rounding of the displayed intermediates",
          "A different number of n-gram orders",
          "Smoothing applied in one but not the other"
        ],
        answer: 1,
        why: "Four-decimal intermediates carry error that compounds through a chain of multiplications, so a disagreement in the last decimal after several steps is almost always the verifier's rounding rather than the source's arithmetic. Recomputing at full precision settles it — here it vindicated the reference. This is a general discipline for hand-verification: recompute at full precision before concluding anything is wrong."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "BLEU, computed and criticised",
    questions: [
      {
        level: "core",
        q: "Walk me through computing BLEU.",
        strong: "A strong answer gives all four steps with numbers.",
        answer: [
          {
            t: "p",
            text: "Four steps. Clipped n-gram precision at orders one to four, where clipped means each match is counted no more times than the reference contains it. A brevity penalty if the candidate is shorter. The geometric mean of the four precisions. Then multiply the two."
          },
          {
            t: "p",
            text: "On ‘the cat sat on the mat’ against ‘the cat sat on mat’: all five candidate unigrams appear, so p₁ is 1.0. Three of four bigrams match — `on-mat` is not in the reference, which has `on-the` and `the-mat` — so 0.75. Then 2/3 and 1/2."
          },
          {
            t: "p",
            text: "The brevity penalty is exp of 1 minus r over c, which with r = 6 and c = 5 is exp of −0.2, or 0.8187. The geometric mean of the precisions is 0.7071, and BLEU-4 is 0.5789."
          },
          {
            t: "p",
            text: "The thing I would point out is how one dropped token cascades. It costs nothing at unigram level and progressively more at each higher order, which is deliberate — the higher orders are measuring local word order, so a bag of correct words and a fluent sentence score very differently."
          }
        ]
      },
      {
        level: "core",
        q: "What is the clipping for?",
        strong: "A strong answer gives the degenerate case it closes.",
        answer: [
          {
            t: "p",
            text: "It closes a degenerate optimum. Precision counts matches over candidate n-grams, so without a cap a candidate can inflate its numerator by repeating a correct token."
          },
          {
            t: "p",
            text: "The concrete case: ‘the the the the the’ against a reference containing ‘the’ twice. Unclipped, every candidate unigram appears in the reference, so precision is 5/5 and the metric says it is perfect. Clipped to the count of two, it is 2/5."
          },
          {
            t: "p",
            text: "I think of it as an instance of a general pattern in metric design — the obvious formula has a degenerate optimum and the published metric is the obvious formula plus the one term that closes it. The same shape shows up in safety evaluation, where measuring only whether a model does the wrong thing has ‘refuse everything’ as its optimum, and an over-refusal set is the closing term."
          },
          {
            t: "p",
            text: "One wrinkle from implementing both versions: on a fully repetitive candidate, BLEU-4 is zero with or without clipping, because the candidate has no matching bigram and the single-zero property dominates. The clipping effect is real and only visible at unigram level, so demonstrating it means looking at p₁ rather than the final score."
          }
        ]
      },
      {
        level: "advanced",
        q: "Why is BLEU unsuitable for modern LLM output?",
        strong: "A strong answer separates the two failures and says which has a fix.",
        answer: [
          {
            t: "p",
            text: "Two distinct failures, and only one has a fix inside the metric. The first is paraphrase blindness: I scored ‘the feline rested on the rug’ against ‘the cat sat on the mat’ and got exactly 0.000000 — a correct translation scoring the same as gibberish."
          },
          {
            t: "p",
            text: "The mechanism is the geometric mean. A paraphrase can share unigrams and share no bigram, so p₂ is zero and the whole product is zero regardless of the other precisions. That single-zero property is the second failure, and it is why BLEU is really a corpus-level metric — pooling counts across sentences stops one bad sentence zeroing the aggregate."
          },
          {
            t: "p",
            text: "Smoothing fixes the second and not the first. Add-one took that paraphrase from 0.000000 to 0.312 — no longer mathematically degenerate, still a poor score for a correct answer. So reaching for smoothing to make sentence-level BLEU usable addresses the arithmetic and leaves the semantics untouched."
          },
          {
            t: "p",
            text: "Where it remains the right tool is translation with multiple references and regression testing where output should be nearly identical — same inputs, same references, version N against N+1. There a drop means something broke, even though the absolute value means little. What it cannot be is an absolute quality measure on open-ended generation."
          }
        ]
      }
    ]
  }
});
