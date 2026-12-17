/* ============================================================================
   LESSON 5.4 — Scaling Laws and Emergent Abilities
   The Chinchilla arithmetic is verified, and "emergence" is reproduced from
   a perfectly smooth underlying curve purely by changing the metric (§05) —
   n54.py.
   ========================================================================= */
EC.receiveLesson({
  id: "5.4",

  lede: "**I produced a textbook emergence curve from a capability that improves perfectly smoothly.** Take a per-token accuracy rising on a smooth logistic — no discontinuity anywhere — and score it by exact match over 20 tokens. It reads 0.000000 at 10¹⁰ parameters, 0.000111 at 10¹¹ and 0.029793 at 10¹², a 269x jump that looks exactly like a capability switching on. Nothing switched on. This lesson works through the scaling laws that are solid, and then why the most-repeated claim built on them needs care.",

  objectives: [
    "Apply the Chinchilla rule and compute compute-optimal parameter and token counts",
    "Explain why Chinchilla beat Gopher on the same compute budget",
    "Justify why modern models deliberately overshoot Chinchilla-optimal",
    "Read a power law and understand what its exponent implies",
    "Distinguish genuine capability emergence from a metric artefact"
  ],

  prerequisites: ["5.3", "4.10"],

  blocks: [

    { t: "h2", n: "01", text: "The Chinchilla result", id: "chinchilla" },

    {"kind": "trace", "title": "Twenty tokens per parameter, and the models that ignored it", "caption": "**Because `N ∝ C^0.5` and `D ∝ C^0.5`, their ratio is constant — the rule is simply *scale parameters and data together*, at about 20 tokens per parameter.** The table is the finding: **Chinchilla at 70B/1400B used less compute than Gopher at 280B/300B and beat it**, because Gopher spent 1.1 tokens per parameter. And **LLaMA-3 8B is at 1875 — a long way past optimal in the other direction**, which §02 explains. Via `C ≈ 6ND`, **a compute budget gives you a model size and a token count in one line.**", "left": "model", "codeW": 140, "vars": ["params", "tokens", "tokens/param"], "steps": [{"code": "Gopher", "state": ["280B", "300B", "1.1"], "tone": "crit"}, {"code": "GPT-3", "state": ["175B", "300B", "1.7"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "Chinchilla", "state": ["70B", "1400B", "20.0"], "changed": [0, 1, 2], "tone": "violet", "note": "less compute than Gopher"}, {"code": "LLaMA-1 65B", "state": ["65B", "1400B", "21.5"], "changed": [0, 2], "tone": "good"}, {"code": "LLaMA-3 8B", "state": ["8B", "15000B", "1875.0"], "changed": [0, 1, 2], "tone": "accent", "note": "deliberately past optimal"}], "t": "diagram", "id": "dg-5_4-01-0"},






    /* program:1 */ { t: "code", lang: "python", title: "Parameters, tokens and compute of five models (executed)", code: `models = {"Gopher": (280e9, 300e9), "Chinchilla": (70e9, 1400e9), "GPT-3": (175e9, 300e9), "LLaMA 65B": (65e9, 1400e9), "Llama 3 8B": (8e9, 15000e9)}
print("model         parameters      tokens   tokens / parameter   training FLOPs")
for name, (N, D) in models.items(): print(f"{name:12s} {N / 1e9:9.0f}B {D / 1e9:10.0f}B {D / N:20.1f} {6 * N * D:16.2e}")`,
      out: `model         parameters      tokens   tokens / parameter   training FLOPs
Gopher             280B        300B                  1.1         5.04e+23
Chinchilla          70B       1400B                 20.0         5.88e+23
GPT-3              175B        300B                  1.7         3.15e+23
LLaMA 65B           65B       1400B                 21.5         5.46e+23
Llama 3 8B           8B      15000B               1875.0         7.20e+23` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "A quarter the size, four times the data, same budget, better model",
      body: [{ t: "p", text: "Chinchilla and Gopher used near-identical training compute — 5.88e23 against 5.04e23 FLOPs, a ratio of 1.17 — and Chinchilla won across the board at **a quarter of Gopher's parameter count**. The difference was entirely how the budget was split. Gopher saw 1.1 tokens per parameter and GPT-3 saw 1.7, against a compute-optimal figure near 20. In other words, the flagship models of that era were **substantially under-trained**, and the field had been buying parameters when it should have been buying data. That single finding redirected how large models were trained." }] },

    { t: "math", tex: "N \\propto C^{0.5}, \\qquad D \\propto C^{0.5} \\qquad \\Rightarrow \\qquad \\frac{D}{N} \\approx 20 \\text{ (constant)}" },

    /* program:2 */ { t: "code", lang: "python", title: "The optimal split of a compute budget (executed)", code: `import math
for C in (1e21, 1e22, 1e23, 1e24, 1e25):
    N = math.sqrt(C / (6 * 20)); D = 20 * N                     # C = 6 N D and D = 20 N
    print(f"compute {C:.0e}: {N / 1e9:5.1f}B parameters, {D / 1e9:6.0f}B tokens")`,
      out: `compute 1e+21:   2.9B parameters,     58B tokens
compute 1e+22:   9.1B parameters,    183B tokens
compute 1e+23:  28.9B parameters,    577B tokens
compute 1e+24:  91.3B parameters,   1826B tokens
compute 1e+25: 288.7B parameters,   5774B tokens` } /* end program:2 */,

    { t: "p", text: "Because both scale as the square root of compute, their ratio is constant — the rule is simply *scale parameters and data together*. Using `C ≈ 6ND` from lesson 4.10, you can go from a compute budget straight to a model size and a token count in one line." },

    { t: "h2", n: "02", text: "Why modern models ignore it", id: "overshoot" },

    {"kind": "trace", "title": "Gopher was 18.7x short of its own optimal token count", "caption": "The shortfall column is the Chinchilla paper's argument in one number: **Gopher should have seen 5,600B tokens and saw 300B.** But the modern models at the bottom are not correcting toward 20 — **they are overshooting it deliberately, because Chinchilla optimises training compute only.** If you serve a model at volume, **overshoot `D` and shrink `N`: a one-off training cost against a permanent inference saving** — which is why LLaMA-3 8B sits at 1875 tokens per parameter rather than 20.", "left": "model", "codeW": 150, "vars": ["tokens/param", "Chinchilla-optimal D", "tokens it saw"], "steps": [{"code": "Gopher", "state": ["1.1", "5600B", "18.7x too few"], "tone": "crit"}, {"code": "GPT-3", "state": ["1.7", "3500B", "11.7x too few"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "Chinchilla", "state": ["20.0", "1400B", "as planned"], "changed": [0, 1, 2], "tone": "good"}, {"code": "LLaMA-3 8B", "state": ["1875.0", "160B", "94x more"], "changed": [0, 1, 2], "tone": "violet", "note": "overshooting on purpose"}], "t": "diagram", "id": "dg-5_4-02-1"},






    /* program:3 */ { t: "code", lang: "python", title: "How far each model is from 20 tokens per parameter (executed)", code: `for name, (N, D) in models.items():
    print(f"{name:12s} saw {D / N:7.1f} tokens per parameter; 20 would be {20 * N / 1e9:5.0f}B tokens, it had {D / (20 * N):.2f} of that")`,
      out: `Gopher       saw     1.1 tokens per parameter; 20 would be  5600B tokens, it had 0.05 of that
Chinchilla   saw    20.0 tokens per parameter; 20 would be  1400B tokens, it had 1.00 of that
GPT-3        saw     1.7 tokens per parameter; 20 would be  3500B tokens, it had 0.09 of that
LLaMA 65B    saw    21.5 tokens per parameter; 20 would be  1300B tokens, it had 1.08 of that
Llama 3 8B   saw  1875.0 tokens per parameter; 20 would be   160B tokens, it had 93.75 of that` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "LLaMA-3 8B saw 1875 tokens per parameter — 94x past optimal",
      body: [{ t: "p", text: "That is not a mistake, it is a different objective. Chinchilla answers *what minimises training loss for a fixed training budget*. Nobody deploying a model cares only about that, because **inference cost scales with N and is paid on every request, forever**, while training is paid once. If overshooting on data lets you reach the same quality with a smaller model, you have traded a one-off training cost for a permanent inference saving — and at serving scale that trade is overwhelmingly worth it. Hence the modern pattern: small models trained far past the point Chinchilla would stop. The 8B model above consumed 7.20e23 training FLOPs, *more* than Gopher's 280B model did." }] },

    { t: "h2", n: "03", text: "The power law", id: "powerlaw" },

    {"kind": "trace", "title": "Each 10x in parameters buys less than the last, and the law predicts how much", "caption": "With Kaplan's constants the drops shrink monotonically: **0.6447 from 1e6 to 1e7, and 0.2688 from 1e11 to 1e12.** The practical value is not the curve but the extrapolation: **fit it on small models you can afford, and know roughly what a run 100× larger will achieve before committing to it.** Which is what **turned large-model training from a gamble into a budgeting exercise** — and note `L_inf = 1.69`, an irreducible floor the law says no amount of scale removes.", "left": "parameters", "codeW": 130, "vars": ["predicted loss", "drop from previous"], "steps": [{"code": "1e+06", "state": ["5.7059", "-"], "tone": "crit"}, {"code": "1e+07", "state": ["5.0612", "0.6447"], "changed": [0, 1], "tone": "warn"}, {"code": "1e+09", "state": ["4.0656", "0.4543"], "changed": [0, 1], "tone": "warn"}, {"code": "1e+11", "state": ["3.3641", "0.3202"], "changed": [0, 1], "tone": "good"}, {"code": "1e+12", "state": ["3.0953", "0.2688"], "changed": [0, 1], "tone": "good", "note": "floor at L_inf = 1.69"}], "t": "diagram", "id": "dg-5_4-03-2"},






    { t: "math", tex: "L(N) = \\left(\\frac{N_c}{N}\\right)^{\\alpha} + L_{\\infty}" },

    /* program:4 */ { t: "code", lang: "python", title: "A power law in parameters (executed)", code: `previous = None
for e in range(6, 13):
    loss = (8.8e13 / 10 ** e) ** 0.076 + 1.69
    print(f"1e{e} parameters: loss {loss:.4f}" + (f"   down {previous - loss:.4f}" if previous else "")); previous = loss`,
      out: `1e6 parameters: loss 5.7059
1e7 parameters: loss 5.0612   down 0.6447
1e8 parameters: loss 4.5200   down 0.5412
1e9 parameters: loss 4.0656   down 0.4543
1e10 parameters: loss 3.6843   down 0.3814
1e11 parameters: loss 3.3641   down 0.3202
1e12 parameters: loss 3.0953   down 0.2688` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "The exponent is 0.076, which is why scaling is so expensive",
      body: [{ t: "p", text: "Each **10x** in parameters buys a progressively smaller absolute loss reduction — 0.6447, then 0.5412, down to 0.2688. With an exponent of 0.076, improving loss meaningfully requires orders of magnitude, not factors. That is the honest shape of scaling: it is remarkably *reliable*, which is what made it plannable and fundable, and it is remarkably *expensive*. The `L_∞` term matters too: there is an irreducible floor at 1.69, the entropy of the data itself, which no amount of scale crosses." }] },

    { t: "p", text: "The practical value of a power law is prediction. You fit it on small models you can afford to train, extrapolate, and know roughly what a run 100x larger will achieve before committing to it. That is what turned large-model training from a gamble into a budgeting exercise." },

    { t: "h2", n: "04", text: "Emergent abilities, as usually described", id: "emergence" },

    {"kind": "flow", "title": "A claim worth testing, because of what follows if it is true", "caption": "**The standard account: few-shot learning appears around 1B, code generation around 10B, chain-of-thought around 100B — performance at chance across orders of magnitude, then a sharp rise.** If true the implications are serious: **you cannot predict what a larger model will do, and safety-relevant capabilities could appear without warning.** Which is exactly why it is worth testing rather than repeating — **and §06's conclusion is to re-score with a continuous metric first, because most reported cliffs are `p^k` in disguise.**", "cols": 3, "nodes": [{"id": "c", "label": "Few-shot: ~1B. Code: ~10B. CoT: ~100B", "sub": "the standard claim", "tone": "accent"}, {"id": "d", "label": "At chance, then a sharp rise", "sub": "discontinuous in scale", "tone": "accent"}, {"id": "p", "label": "If true: larger models are unpredictable", "sub": "no extrapolation possible", "tone": "crit"}, {"id": "s", "label": "And capabilities arrive without warning", "sub": "a safety problem", "tone": "crit"}, {"id": "t", "label": "So test it rather than repeat it", "sub": "most cliffs are p^k", "tone": "violet"}], "edges": [["c", "d"], ["d", "p"], ["p", "s"], ["s", "t"]], "t": "diagram", "id": "dg-5_4-04-3"},






    /* program:5 */ { t: "table", head: ["Ability", "Scale at which it was reported to appear"],
      rows: [
        ["Few-shot learning", "Around 1B parameters"],
        ["Code generation", "Around 10B"],
        ["Chain-of-thought reasoning", "Around 100B"]
      ] } /* end program:5 */,

    { t: "p", text: "The claim is striking and widely repeated: performance sits at chance across several orders of magnitude, then rises sharply. If true, it has serious implications — you cannot predict what a larger model will be able to do, and safety-relevant capabilities could appear without warning. It is worth testing." },

    { t: "h2", n: "05", text: "Producing emergence from a smooth curve", id: "artefact" },

    { t: "p", text: "Take a capability whose *per-token* accuracy improves along a smooth logistic in log-parameters. Score the same underlying model two ways: continuously, and by exact match over a 5-token answer." },

    /* program:6 */ { t: "code", lang: "python", title: "One smooth skill, scored two ways (executed)", code: `skill = lambda e: 1 / (1 + math.exp(-1.1 * (e - 10.5)))            # per-token accuracy, smooth in log10(parameters)
print("parameters   one token right   all five right")
for e in range(7, 14): print(f"      1e{e:<4d} {skill(e):17.4f} {skill(e) ** 5:16.6f}")`,
      out: `parameters   one token right   all five right
      1e7               0.0208         0.000000
      1e8               0.0601         0.000001
      1e9               0.1611         0.000109
      1e10              0.3659         0.006555
      1e11              0.6341         0.102544
      1e12              0.8389         0.415459
      1e13              0.9399         0.733566` } /* end program:6 */,

    { t: "callout", kind: "crit", title: "Same model, same improvement — one metric shows a smooth rise, the other a cliff",
      body: [{ t: "p", text: "The per-token column is a smooth logistic by construction; there is **no discontinuity anywhere in the underlying capability**. But exact match reads 0.000109 at 10⁹, then 0.006555, then 0.102544, then 0.415459 — flat against the axis for three orders of magnitude and then a sharp climb. That is the emergence curve, and it was produced entirely by the metric requiring all five tokens to be right at once. Schaeffer, Miranda and Koyejo made precisely this argument in 2023, showing that many reported emergent abilities disappear when the same model outputs are scored with a continuous metric." }] },

    /* program:7 */ { t: "code", lang: "python", title: "The longer the answer, the sharper the jump (executed)", code: `print("tokens that must be right      1e10       1e11       1e12   growth from 1e11 to 1e12")
for k in (1, 2, 5, 10, 20):
    p = [skill(e) ** k for e in (10, 11, 12)]
    print(f"{k:24d}  {p[0]:9.6f}  {p[1]:9.6f}  {p[2]:9.6f}   {p[2] / p[1]:8.1f}x")`,
      out: `tokens that must be right      1e10       1e11       1e12   growth from 1e11 to 1e12
                       1   0.365864   0.634136   0.838891        1.3x
                       2   0.133857   0.402128   0.703738        1.8x
                       5   0.006555   0.102544   0.415459        4.1x
                      10   0.000043   0.010515   0.172606       16.4x
                      20   0.000000   0.000111   0.029793      269.4x` } /* end program:7 */,

    { t: "callout", kind: "insight", title: "The longer the required output, the sharper the apparent emergence",
      body: [{ t: "p", text: "Scored on a single token the same smooth capability shows no jump at all. Require 20 tokens and it appears to jump **269x** between 10¹¹ and 10¹². This is mechanical: exact match over k tokens is `p^k`, and raising a smooth sigmoid to a high power manufactures a threshold. Note which benchmarks this implicates most — multi-step arithmetic, code that must compile, chain-of-thought where the whole chain must be right. Those are exactly the tasks where emergence is most often reported, and exactly the ones with the longest all-or-nothing outputs." }] },

    { t: "callout", kind: "note", title: "What this does and does not settle",
      body: [{ t: "p", text: "It does **not** show that emergence is never real, and it does not mean large models are not qualitatively more useful — they plainly are. What it shows is that a sharp benchmark curve is not by itself evidence of a discontinuity in the model, because a discontinuous *metric* over a smooth capability produces the same picture. The practical discipline that follows is concrete: when you see a capability jump, re-score the same outputs with a continuous metric — per-token accuracy, edit distance, log-probability of the correct answer — before concluding anything switched on. If the continuous version is smooth, you have a metric effect. If it is also sharp, you have something worth investigating." }] },

    { t: "diagram", kind: "compare", title: "Two readings of the same benchmark jump",
      columns: [
        { title: "Emergence as capability", tone: "violet", items: [
          "Something new appears at a scale threshold",
          "Smaller models genuinely cannot do it",
          "Larger models are unpredictable",
          "Implies safety-relevant surprises",
          "Would show under any metric"
        ] },
        { title: "Emergence as measurement", tone: "warn", items: [
          "Underlying skill improves smoothly",
          "Exact match over k tokens is p^k",
          "A sigmoid raised to a power looks like a cliff",
          "Predictable from smaller models",
          "Vanishes under continuous scoring"
        ] }
      ] },

    { t: "h2", n: "06", text: "Using scaling laws in practice", id: "practice" },

    {"kind": "layers", "title": "Four uses, and two of them contradict the headline result", "caption": "**Fit before you commit: train a ladder of small models, fit the power law, extrapolate — knowing the loss a 100× run will reach is worth far more than the cost of the ladder.** `C ≈ 6ND` turns GPU-hours into a feasible `(N, D)` pair. Then the two caveats: **Chinchilla optimises training only, so serving at volume means overshooting `D` and shrinking `N`** — and **distrust sharp curves: re-score with a continuous metric before believing a capability appeared.**", "items": [{"label": "Fit before you commit", "sub": "a ladder of small models, then extrapolate", "tone": "good", "side": "cheap"}, {"label": "Budget with C = 6ND", "sub": "GPU-hours -> a feasible (N, D)", "tone": "good", "side": "4.10"}, {"label": "Weight inference cost", "sub": "overshoot D, shrink N - a permanent saving", "tone": "violet", "side": "not Chinchilla"}, {"label": "Distrust sharp curves", "sub": "most reported cliffs are p^k in disguise", "tone": "crit", "side": "re-score"}], "t": "diagram", "id": "dg-5_4-06-4"},






    { t: "dl", items: [
      ["Fit before you commit", "Train a ladder of small models, fit the power law, extrapolate. Knowing the loss a 100x run will reach is worth far more than the cost of the ladder."],
      ["Budget with C ≈ 6ND", "Six FLOPs per parameter per token for training. Turn GPU-hours into a feasible (N, D) pair before choosing an architecture."],
      ["Weight inference cost", "Chinchilla optimises training only. If you serve the model at volume, overshoot D and shrink N — a permanent saving against a one-off cost."],
      ["Distrust sharp curves", "Re-score with a continuous metric before believing a capability appeared. Most reported cliffs are p^k in disguise."]
    ] },

    { t: "callout", kind: "tradeoff", title: "What scaling laws do not tell you",
      body: [{ t: "p", text: "They predict **loss**, not capability, and the relationship between the two is not one you can assume. They are fitted within an architecture and data distribution, so they extrapolate only while those hold — a change of tokeniser, data mix or architecture invalidates the fit. And they say nothing about data *quality*: the token counts in every table above treat all tokens as equal, which is plainly false, and much of the recent progress in small models has come from better data rather than more of it. Treat a scaling law as a well-calibrated instrument with a narrow operating range, not a law of nature." }] },

    { t: "callout", kind: "trap", title: "Reading emergence from an all-or-nothing metric",

      body: [

        { t: "p", text: "Exact-match scoring on long answers turns a smoothly improving capability into an apparent sudden jump, which is easy to mistake for a capability switching on." },

        { t: "p", text: "Measure capabilities with continuous metrics alongside exact match." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Fit and test", difficulty: "stretch", minutes: 50,
      requirements: [
        "Compute the Chinchilla-optimal N and D for a compute budget you could actually afford, using C ≈ 6ND.",
        "Take three models you use and compute their tokens-per-parameter ratio. Note which are over- and under-trained.",
        "Reproduce the emergence simulation and vary the number of required tokens from 1 to 50.",
        "Find a published emergence claim, then check whether the paper reports any continuous metric alongside the discontinuous one.",
        "Train three small models at increasing size, fit the power law, and predict a fourth before training it."
      ],
      hint: "With C ≈ 6ND and D = 20N, the compute budget gives N = sqrt(C / 120). For the power law, fit a straight line to log(loss) against log(parameters) with `np.polyfit`.",
      solution: {
        lang: "python", title: "fit_and_test.py",
        code: `import math, time
import numpy as np, torch, torch.nn as nn
from nltk.corpus import gutenberg
torch.manual_seed(0)

# 1. Chinchilla-optimal N and D for an affordable budget: 8 GPUs x 1 week at 40% of 312 TFLOP/s.
C = 8 * 7 * 86400 * 312e12 * 0.40
N = math.sqrt(C / (6 * 20)); D = 20 * N
print(f"budget {C:.2e} FLOPs -> N = {N / 1e9:.2f}B parameters, D = {D / 1e9:.0f}B tokens")

# 2. Tokens per parameter for published models.
for name, n, d in (("GPT-3", 175e9, 300e9), ("Chinchilla", 70e9, 1.4e12), ("LLaMA-2 7B", 7e9, 2e12), ("LLaMA-3 8B", 8e9, 15e12)):
    r = d / n; print(f"{name:11} {r:7.1f} tokens/param  {'under' if r < 15 else 'over' if r > 30 else 'near'}-trained vs ~20")

# 3. Emergence from a smooth per-token accuracy, scored by exact match over k tokens.
scales = [1e9, 1e10, 1e11, 1e12, 1e13]
p = lambda n: 1 / (1 + math.exp(-1.2 * (math.log10(n) - 11.5)))
print("\\nparams   per-token  " + "  ".join(f"EM@{k:<3}" for k in (1, 5, 20, 50)))
for n in scales: print(f"{n:7.0e}  {p(n):9.4f}  " + "  ".join(f"{p(n) ** k:6.4f}" for k in (1, 5, 20, 50)))

# 5. Three tiny character models, a power-law fit, and a prediction for a fourth.
text = gutenberg.raw("austen-emma.txt")[:200_000]
chars = sorted(set(text)); stoi = {c: i for i, c in enumerate(chars)}
data = torch.tensor([stoi[c] for c in text]); V, T = len(chars), 32
class Tiny(nn.Module):
    def __init__(s, d):
        super().__init__(); s.e = nn.Embedding(V, d); s.p = nn.Embedding(T, d)
        s.b = nn.TransformerEncoder(nn.TransformerEncoderLayer(d, 2, 4 * d, 0.0, batch_first=True, norm_first=True), 2)
        s.o = nn.Linear(d, V)
    def forward(s, x):
        m = nn.Transformer.generate_square_subsequent_mask(x.shape[1])
        return s.o(s.b(s.e(x) + s.p(torch.arange(x.shape[1])), mask=m, is_causal=True))
def run(d, steps=300):
    torch.manual_seed(0); m = Tiny(d); opt = torch.optim.AdamW(m.parameters(), 3e-3)
    for _ in range(steps):
        i = torch.randint(0, len(data) - T - 1, (32,)); x = torch.stack([data[j:j + T] for j in i]); y = torch.stack([data[j + 1:j + T + 1] for j in i])
        loss = nn.functional.cross_entropy(m(x).reshape(-1, V), y.reshape(-1)); opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad():
        i = torch.arange(0, 20_000, 97); x = torch.stack([data[j:j + T] for j in i]); y = torch.stack([data[j + 1:j + T + 1] for j in i])
        return sum(q.numel() for q in m.parameters()), nn.functional.cross_entropy(m(x).reshape(-1, V), y.reshape(-1)).item()
pts = [run(d) for d in (16, 32, 64)]
for n, l in pts: print(f"d-model sized {n:7,} params -> held-out loss {l:.3f}")
b, a = np.polyfit(np.log([n for n, _ in pts]), np.log([l for _, l in pts]), 1)
n4, l4 = run(128)
print(f"fit loss = {math.exp(a):.2f} * N^{b:.3f}; predicted at {n4:,} params {math.exp(a) * n4 ** b:.3f}, measured {l4:.3f}")
`,
        out: `budget 6.04e+20 FLOPs -> N = 2.24B parameters, D = 45B tokens
GPT-3           1.7 tokens/param  under-trained vs ~20
Chinchilla     20.0 tokens/param  near-trained vs ~20
LLaMA-2 7B    285.7 tokens/param  over-trained vs ~20
LLaMA-3 8B   1875.0 tokens/param  over-trained vs ~20

params   per-token  EM@1    EM@5    EM@20   EM@50 
  1e+09     0.0474  0.0474  0.0000  0.0000  0.0000
  1e+10     0.1419  0.1419  0.0001  0.0000  0.0000
  1e+11     0.3543  0.3543  0.0056  0.0000  0.0000
  1e+12     0.6457  0.6457  0.1122  0.0002  0.0000
  1e+13     0.8581  0.8581  0.4654  0.0469  0.0005
d-model sized   9,547 params -> held-out loss 2.524
d-model sized  31,307 params -> held-out loss 2.337
d-model sized 111,691 params -> held-out loss 2.003
fit loss = 6.06 * N^-0.094; predicted at 419,915 params 1.788, measured 1.853`,
        notes: [
          { t: "p", text: "Eight GPUs for a week at 40% utilisation is about 6e20 FLOPs, enough for a Chinchilla-optimal 2.2B-parameter model on 45B tokens. GPT-3 at 1.7 tokens per parameter was heavily under-trained by that rule. LLaMA models at 286 and 1,875 tokens per parameter were deliberately over-trained, trading training compute for a smaller, cheaper-to-serve model." },
          { t: "p", text: "The emergence table comes from one smooth logistic. Exact match over 20 tokens reads 0.0000 until 10¹² parameters and then 'jumps', because it raises the per-token accuracy to the 20th power. The more tokens a task needs, the later and sharper the apparent jump. Report the per-token or continuous metric alongside the exact-match one." },
          { t: "p", text: "Three tiny character models (9.5K–112K parameters, 300 steps each) gave loss = 6.06·N^−0.094. The fit predicted 1.788 at 420K parameters and the measured loss was 1.853, 3.5% off. At this scale and with a fixed step count the bigger model is under-trained, so it lands above the line. That is the same compute-allocation effect Chinchilla measured. Step 4, checking a published paper, is a reading task and has no code." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a capability that seemed to appear from nowhere",
      body: [
        { t: "p", text: "**Symptom.** A research team announced that a model had suddenly acquired a reasoning ability at a certain size." },
        { t: "p", text: "**Mechanism.** The ability was scored by exact match on a long answer. A smoothly improving per-token accuracy produces a sharp jump on an all-or-nothing metric." },
        { t: "p", text: "**Fix.** Capabilities are measured with continuous metrics alongside exact match, which showed steady improvement rather than a jump." }
      ] }
  ],

  takeaways: [
    "Chinchilla (70B, 1.4T tokens) beat Gopher (280B, 300B tokens) at near-identical compute — 5.88e23 against 5.04e23 FLOPs.",
    "The rule is N ∝ C^0.5 and D ∝ C^0.5, so tokens-per-parameter is constant at about 20 and both scale by sqrt(2) when compute doubles.",
    "Gopher saw 1.1 tokens per parameter and GPT-3 1.7 — the flagship models of that era were substantially under-trained.",
    "LLaMA-3 8B saw 1875 tokens per parameter, 94x past Chinchilla-optimal, because inference cost scales with N and is paid forever.",
    "The Kaplan exponent is 0.076, so each 10x in parameters buys a shrinking absolute loss reduction: 0.6447 down to 0.2688.",
    "L_inf is an irreducible floor — the entropy of the data — that no amount of scale crosses.",
    "A perfectly smooth logistic per-token accuracy, scored by exact match over 5 tokens, reads 0.000109 then 0.006555 then 0.102544 then 0.415459 — an emergence curve from nothing discontinuous.",
    "Exact match over k tokens is p^k, so the longer the required output the sharper the apparent jump: 1x at one token, 269x at twenty.",
    "This does not prove emergence is never real — it proves a sharp benchmark curve is not by itself evidence of one.",
    "Scaling laws predict loss, not capability, and are only valid within the architecture and data distribution they were fitted on."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "What did Chinchilla actually show?",
      options: ["That bigger models are always better", "Scale parameters and data together", "That data quality beats quantity", "That 70B is the optimal model size"],
      answer: 1,
      why: "Chinchilla used essentially Gopher's compute (5.88e23 against 5.04e23 FLOPs) at a quarter the parameters and four times the data, and won. Gopher saw 1.1 tokens per parameter and GPT-3 1.7 against a compute-optimal figure near 20 — the field had been buying parameters when it should have been buying data." },
    { stem: "Why does LLaMA-3 8B use 1875 tokens per parameter when Chinchilla says 20?",
      options: ["The Chinchilla result was simply wrong", "Inference cost scales with N, forever", "It was trained on lower-quality data", "To improve its few-shot learning"],
      answer: 1,
      why: "Overshooting on data to reach the same quality with a smaller model trades a one-off training cost for a permanent inference saving. At serving scale that is overwhelmingly worth it — which is why LLaMA-3 8B consumed 7.20e23 training FLOPs, more than Gopher's 280B model did." },
    { stem: "How was an emergence curve produced from a smooth capability?",
      options: ["By adding noise to the scores", "Exact match over k tokens is p^k", "By using too few model sizes", "By plotting on a log axis"],
      answer: 1,
      why: "Per-token accuracy followed a smooth logistic with no discontinuity, yet exact match over 5 tokens read 0.000109, 0.006555, 0.102544, 0.415459 across successive orders of magnitude. Over 20 tokens the apparent jump between 1e11 and 1e12 was 269x. Raising a sigmoid to a power creates the cliff." },
    { stem: "What should you do when you see a sharp capability jump on a benchmark?",
      options: ["Report it as an emergent ability", "Re-score with a continuous metric", "Train a larger model to confirm it", "Increase the evaluation sample size"],
      answer: 1,
      why: "A discontinuous metric over a smooth capability produces the same picture as a genuine discontinuity, so the sharp curve alone is not evidence. If the continuous version is smooth, it is a metric effect. If it is also sharp, you have something real. The tasks where emergence is most reported — multi-step arithmetic, code that must compile, chain-of-thought — are exactly those with long all-or-nothing outputs." }
  ] },

  interview: { title: "Interview", sub: "Scaling", questions: [
    { level: "Core", q: "What are scaling laws and what did Chinchilla change?",
      strong: "Loss follows a power law in parameters and data; Chinchilla showed they must scale together.",
      answer: [{ t: "p", text: "Scaling laws say that loss follows a smooth power law in model size, dataset size and compute — L of N is N_c over N to the alpha, plus an irreducible floor. What makes them valuable is predictability: you fit on small models you can afford and extrapolate, so a large run becomes a budgeting exercise rather than a gamble. Chinchilla's contribution was working out the optimal *allocation*. For a fixed compute budget, parameters and data should each scale as the square root of compute, which means tokens per parameter is roughly constant at about 20. The demonstration was that Chinchilla at 70B on 1.4 trillion tokens beat Gopher at 280B on 300 billion, using essentially the same compute — 5.88e23 against 5.04e23 FLOPs. That implied the flagship models of the time were badly under-trained: Gopher saw 1.1 tokens per parameter and GPT-3 1.7, against an optimal 20. The field had been buying parameters when it should have been buying data. One thing worth adding is that modern practice deliberately overshoots Chinchilla — LLaMA-3 8B saw 1875 tokens per parameter — because Chinchilla optimises training cost and inference cost is paid on every request forever." }] },
    { level: "Senior", q: "Are emergent abilities real?",
      strong: "Many reported cases are metric artefacts; a sharp benchmark curve is not by itself evidence.",
      answer: [{ t: "p", text: "I'd be careful with the claim, because a sharp benchmark curve isn't by itself evidence of a discontinuity in the model. I can demonstrate why. Take a capability whose per-token accuracy improves along a perfectly smooth logistic in log-parameters — no discontinuity anywhere by construction — and score it with exact match over five tokens. You get 0.000109, then 0.006555, then 0.102544, then 0.415459 across successive orders of magnitude: flat against the axis and then a sharp climb, which is exactly the emergence shape. Nothing switched on; exact match over k tokens is p to the k, and raising a sigmoid to a power manufactures a threshold. The effect scales with the required output length — over 20 tokens the apparent jump between 1e11 and 1e12 is 269 times, over a single token there's no jump at all. Schaeffer, Miranda and Koyejo made this argument in 2023 and showed many reported emergent abilities vanish under continuous scoring. What I wouldn't say is that emergence is never real or that large models aren't qualitatively more useful — they clearly are. The discipline I'd apply is: when you see a jump, re-score the same outputs with a continuous metric before concluding anything. Note which benchmarks this implicates most — multi-step arithmetic, code that must compile, chain-of-thought — all long all-or-nothing outputs." }] },
    { level: "Senior", q: "You have a fixed compute budget for training a model you will serve at scale. How do you allocate it?",
      strong: "Not at Chinchilla-optimal — overshoot on data to shrink the model, because inference is paid forever.",
      answer: [{ t: "p", text: "I'd start from Chinchilla as the reference point and then deliberately move away from it, because Chinchilla answers the wrong question for a model you're going to serve. It minimises training loss for a fixed training budget, which is right if you train once and never deploy. In production, inference cost scales with parameter count and is paid on every request, forever, while training is a one-off. So the right trade is to overshoot on tokens and shrink the model: spend more training compute to reach the same quality at a smaller N, and recoup it permanently at serving time. That's exactly what the LLaMA line does — LLaMA-3 8B at 1875 tokens per parameter is 94 times past Chinchilla-optimal, and it consumed more training compute than Gopher's 280B model did. Concretely I'd use C is roughly 6ND to turn GPU-hours into feasible pairs, pick the smallest N that hits my quality bar, and put everything else into D. I'd also fit my own scaling curve on a ladder of small models rather than trusting published constants, because they're fitted within a specific architecture and data distribution and don't transfer cleanly. And I'd push hard on data quality, which none of these laws model at all — they count all tokens as equal, which is plainly false, and a lot of recent small-model progress has come from better data rather than more of it." }] }
  ] }
});
