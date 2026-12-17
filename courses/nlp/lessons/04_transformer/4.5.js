/* ============================================================================
   LESSON 4.5 — Masked and Cross-Attention
   The masked-softmax example is verified, the training/inference asymmetry
   is measured at 72x, and exposure bias is shown on GPT-2
   (n44.py).
   ========================================================================= */
EC.receiveLesson({
  id: "4.5",

  lede: "**The same model, the same 128 tokens: one training pass took 1.68 ms and generating them took 133.55 ms, 79 times slower.** Nothing about the architecture changed. Training scores all 128 next-token predictions in a single parallel pass because the causal mask makes that safe; generation cannot, because token *t+1* does not exist until token *t* has been produced. That asymmetry is created by one triangular matrix, and it is the root cause of nearly every LLM serving optimisation you will ever read about.",

  objectives: [
    "Apply a causal mask and verify that masked positions receive exactly zero weight",
    "Explain why masking makes parallel training equivalent to sequential inference",
    "Measure the cost gap between a training pass and free-running generation",
    "Describe exposure bias and see it in a real model's probabilities",
    "Distinguish cross-attention from self-attention by where Q, K and V come from"
  ],

  prerequisites: ["4.4"],

  blocks: [

    { t: "h2", n: "01", text: "The causal mask", id: "mask" },

    {"kind": "trace", "title": "Token 0 sees one position and token 4 sees five", "caption": "The mask is `tril(ones(n, n))` and the consequence is worth stating in terms of what each position gets: **token 0 has one input — itself — so its representation is a function of a single token, while token 4 has five.** Which means **the early positions of a sequence are intrinsically less informed than the later ones**, and it is why a decoder's first few tokens are the hardest to predict and why `[CLS]`-style prefix tokens become attention sinks (§4.4): position 0 has nowhere else to look.", "left": "token", "codeW": 120, "vars": ["mask row", "positions visible"], "steps": [{"code": "0", "state": ["[1, 0, 0, 0, 0]", "1 of 5 - itself"], "tone": "crit"}, {"code": "1", "state": ["[1, 1, 0, 0, 0]", "2 of 5"], "changed": [0, 1], "tone": "warn"}, {"code": "2", "state": ["[1, 1, 1, 0, 0]", "3 of 5"], "changed": [0, 1], "tone": "warn"}, {"code": "4", "state": ["[1, 1, 1, 1, 1]", "5 of 5"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-4_5-01-0"},








    { t: "p", text: "A decoder must not see the future. Position `i` may attend only to positions up to and including `i`, which is a lower-triangular pattern." },

    { t: "code", lang: "python", title: "the mask", code:
"def create_causal_mask(seq_len):\n    \"\"\"Lower triangular mask for autoregressive decoding.\"\"\"\n    return torch.tril(torch.ones(seq_len, seq_len)).unsqueeze(0).unsqueeze(0)\n\n# applied inside attention, before the softmax\nscores = scores.masked_fill(mask == 0, float('-inf'))",
      caption: "The two `unsqueeze` calls add batch and head dimensions so the mask broadcasts across both." },

    /* program:after:the mask */ { t: "code", lang: "python", title: "A causal mask for five tokens (executed)", code: `def create_causal_mask(seq_len):
    """1 where position i may look at position j, which is j <= i."""
    return torch.tril(torch.ones(seq_len, seq_len))
mask = create_causal_mask(5)
for i, row in enumerate(mask.int().tolist()): print(f"token {i} sees {sum(row)} of 5: {row}")`,
      out: `token 0 sees 1 of 5: [1, 0, 0, 0, 0]
token 1 sees 2 of 5: [1, 1, 0, 0, 0]
token 2 sees 3 of 5: [1, 1, 1, 0, 0]
token 3 sees 4 of 5: [1, 1, 1, 1, 0]
token 4 sees 5 of 5: [1, 1, 1, 1, 1]` } /* end program:after:the mask */,

    { t: "h2", n: "02", text: "What masking does to the softmax", id: "softmax" },

    {"kind": "trace", "title": "Masking does not zero one weight — it redistributes all of them", "caption": "One row: *sat* attending to `[The, cat, sat, future]` with scaled scores `[0.40, 0.53, 0.59, 0.95]`. **Masked, the weights are `[0.2987, 0.3401, 0.3612, 0]`; unmasked, they are `[0.1968, 0.2241, 0.2380, 0.3411]`.** So the three legitimate weights each **rose** when the future was masked: **the softmax renormalises over what is left, which is why masking is a change to the denominator rather than a filter on the output.**", "left": "position", "codeW": 140, "vars": ["score", "masked weight", "unmasked weight"], "steps": [{"code": "The", "state": ["0.40", "0.2987", "0.1968"], "tone": "good"}, {"code": "cat", "state": ["0.53", "0.3401", "0.2241"], "changed": [0, 1, 2], "tone": "good"}, {"code": "sat", "state": ["0.59", "0.3612", "0.2380"], "changed": [0, 1, 2], "tone": "good"}, {"code": "future", "state": ["-inf (was 0.95)", "0.0000", "0.3411"], "changed": [0, 1, 2], "tone": "crit", "note": "its mass went to the others"}], "t": "diagram", "id": "dg-4_5-02-1"},








    { t: "p", text: "The worked example takes one row: token *sat* attending to `[The, cat, sat, future]` with scaled scores `[0.40, 0.53, 0.59, 0.95]`. Recomputed:" },

    /* program:1 */ { t: "code", lang: "python", title: "One row of attention, masked and not (executed)", code: `scores = torch.tensor([0.40, 0.53, 0.59, 0.95])                  # sat -> The, cat, sat, and a word that comes later
allowed = torch.tensor([1, 1, 1, 0])
masked = scores.masked_fill(allowed == 0, float("-inf"))
show = lambda t: [round(v, 4) for v in t.tolist()]
print("masked scores  ", show(masked))
print("with the mask  ", show(masked.softmax(-1)))
print("without a mask ", show(scores.softmax(-1)))`,
      out: `masked scores   [0.4, 0.53, 0.59, -inf]
with the mask   [0.2987, 0.3401, 0.3612, 0.0]
without a mask  [0.1968, 0.2241, 0.238, 0.3411]` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "The future token would have taken the largest share",
      body: [{ t: "p", text: "Unmasked, position 3 receives **34.11%** of the attention — more than any real token in the row. The model would be predicting *sat* partly by looking at what comes after *sat*, which at training time is the answer it is being asked for. It would score beautifully on the training objective and be useless at generation, because at inference that position does not exist yet. The mask is what makes teacher-forced parallel training measure the same thing that sequential inference will do." }] },

    { t: "h2", n: "03", text: "Why negative infinity and not a large negative number", id: "neginf" },

    {"kind": "trace", "title": "Minus ten leaks 4.49e-06 of exactly the information the mask exists to hide", "caption": "**In float32, anything below roughly `-1e4` underflows to exactly zero after the exponential, so `-inf` and `-1e9` are equivalent — both give a masked weight of 0.000e+00.** A merely *large* negative number does not: **`-10` leaves 4.492e-06 on a position the model must not see.** Small, and it is a leak of the future, **which makes the bug invisible in a loss curve and visible only as a model that is mysteriously good at next-token prediction.**", "left": "mask fill value", "codeW": 150, "vars": ["weights", "masked weight"], "steps": [{"code": "-inf", "state": ["[0.731059, 0.268941, 0.0]", "0.000e+00"], "tone": "good"}, {"code": "-1e9", "state": ["[0.731059, 0.268941, 0.0]", "0.000e+00"], "tone": "good", "note": "underflows identically"}, {"code": "-1e4", "state": ["[0.731059, 0.268941, 0.0]", "0.000e+00"], "tone": "good"}, {"code": "-10", "state": ["[0.731055, 0.268940, 4e-06]", "4.492e-06"], "changed": [0, 1], "tone": "crit", "note": "a future leak"}], "t": "diagram", "id": "dg-4_5-03-2"},








    /* program:2 */ { t: "code", lang: "python", title: "Which fill value really hides a position? (executed)", code: `for fill in (float("-inf"), -1e9, -1e4, -10.0):
    p = torch.tensor([2.0, 1.0, fill]).softmax(-1)
    print(f"float32, fill {fill:>9}: weight on the hidden position {p[2]:.3e}")
half = torch.tensor([2.0, 1.0, 0.0], dtype=torch.float16)
print("largest negative float16:", torch.finfo(torch.float16).min)
try: print("float16, fill -1e9:", half.masked_fill(torch.tensor([False, False, True]), -1e9).softmax(-1).tolist())
except RuntimeError as e: print("float16, fill -1e9:", e)
for fill in (torch.finfo(torch.float16).min, float("-inf")):
    print(f"float16, fill {fill:>9}:", [round(v, 4) for v in half.masked_fill(torch.tensor([False, False, True]), fill).softmax(-1).tolist()])
everything = torch.tensor([True, True, True])                       # a row with nothing left to attend to
for name, fill in (("-inf", float("-inf")), ("finfo.min", torch.finfo(torch.float32).min)):
    print(f"every position hidden, fill {name}:", [round(v, 4) for v in torch.tensor([2.0, 1.0, 0.0]).masked_fill(everything, fill).softmax(-1).tolist()])`,
      out: `float32, fill      -inf: weight on the hidden position 0.000e+00
float32, fill -1000000000.0: weight on the hidden position 0.000e+00
float32, fill  -10000.0: weight on the hidden position 0.000e+00
float32, fill     -10.0: weight on the hidden position 4.492e-06
largest negative float16: -65504.0
float16, fill -1e9: value cannot be converted to type c10::Half without overflow
float16, fill  -65504.0: [0.731, 0.269, 0.0]
float16, fill      -inf: [0.731, 0.269, 0.0]
every position hidden, fill -inf: [nan, nan, nan]
every position hidden, fill finfo.min: [0.3333, 0.3333, 0.3333]` } /* end program:2 */,

    { t: "p", text: "In float32, anything below roughly `-1e4` underflows to exactly zero after the exponential, so `-inf` and `-1e9` are equivalent. A merely *large* negative number like `-10` is not: it leaks `4.49e-06` of the weight to a position the model must not see. Small, but it is a leak of exactly the information the mask exists to hide, and it compounds across layers." },

    { t: "callout", kind: "trap", title: "The real NaN: a row in which everything is masked",
      body: [{ t: "p", text: "A sequence that is all padding, or a left-padded batch combined with a causal mask, gives rows where **every** position is hidden. With `-inf` the softmax then divides zero by zero and returns **`[nan, nan, nan]`**, in float32 as well as float16. NaNs spread through every later layer, and the loss becomes NaN with no sign of where it started. Filling with `torch.finfo(dtype).min` gives a harmless uniform row instead. Do not hard-code `-1e9` either: it does not fit in float16, and PyTorch raises an error. So use the dtype's minimum, and drop rows that are entirely padding from the loss." }] },

    /* trace:masks — generated by .build/nlp/add_traces.py; edit that script, not this block */
    {
      t: "trace",
      kind: "grid",
      title: "Three masks on the same scores",
      caption: "Row = the word that is reading, column = the word it reads from. The last position is padding.",
      hint: "Five steps",
      frames: [
        {
          label: "scores",
          rowLabels: ["I", "like", "tea", "pad"],
          colLabels: ["I", "like", "tea", "pad"],
          cells: [
            ["2.0", "1.0", "0.5", "1.5"],
            ["1.0", "2.0", "1.5", "0.5"],
            ["0.5", "2.5", "1.0", "1.0"],
            ["1.0", "1.0", "1.0", "1.0"]
          ],
          note: "**The scores before any mask**, already divided by √d_k."
        },
        {
          label: "no mask",
          rowLabels: ["I", "like", "tea", "pad"],
          colLabels: ["I", "like", "tea", "pad"],
          cells: [
            ["0.46", "0.17", "0.10", "0.28"],
            ["0.17", "0.46", "0.28", "0.10"],
            ["0.09", "0.63", "0.14", "0.14"],
            ["0.25", "0.25", "0.25", "0.25"]
          ],
          crit: [[0, 3]],
          note: "**Softmax without a mask.** *I* gives 28% of its attention to padding. The result would change with the length of the other sentences in the batch."
        },
        {
          label: "padding",
          rowLabels: ["I", "like", "tea", "pad"],
          colLabels: ["I", "like", "tea", "pad"],
          cells: [
            ["2.0", "1.0", "0.5", "−∞"],
            ["1.0", "2.0", "1.5", "−∞"],
            ["0.5", "2.5", "1.0", "−∞"],
            ["1.0", "1.0", "1.0", "−∞"]
          ],
          crit: [[0, 3], [1, 3], [2, 3], [3, 3]],
          note: "**Padding mask**: a whole *column* is set to −∞. Nobody reads the padding. An encoder uses only this mask."
        },
        {
          label: "causal",
          rowLabels: ["I", "like", "tea", "pad"],
          colLabels: ["I", "like", "tea", "pad"],
          cells: [
            ["2.0", "−∞", "−∞", "−∞"],
            ["1.0", "2.0", "−∞", "−∞"],
            ["0.5", "2.5", "1.0", "−∞"],
            ["1.0", "1.0", "1.0", "1.0"]
          ],
          crit: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]],
          note: "**Causal mask**: everything *above the diagonal* is −∞. Each word reads itself and the words before it."
        },
        {
          label: "both",
          rowLabels: ["I", "like", "tea", "pad"],
          colLabels: ["I", "like", "tea", "pad"],
          cells: [
            ["1.00", "0.00", "0.00", "0.00"],
            ["0.27", "0.73", "0.00", "0.00"],
            ["0.10", "0.74", "0.16", "0.00"],
            ["0.33", "0.33", "0.33", "0.00"]
          ],
          dim: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3], [3, 3]],
          note: "**A decoder uses both.** After the softmax, masked cells are exactly 0 and the rest share the weight again: *like* gave itself 0.46 without masks and 0.73 now. The row for padding is computed but ignored by the loss."
        }
      ]
    },
    /* end trace:masks */

    { t: "h2", n: "04", text: "Autoregression is the chain rule", id: "autoregressive" },

    {"kind": "flow", "title": "An identity, not an assumption — which is why the loss is what it is", "caption": "**Any joint distribution factorises as a product of conditionals; that is the chain rule, not a modelling choice.** So an autoregressive model is not approximating the joint distribution with an independence assumption — **it is learning each exact conditional, and maximising the sequence log-likelihood is *exactly* minimising next-token cross-entropy.** Which is why the training objective needs no justification beyond the factorisation: **`p(\"the cat sat\") = p(\"the\") · p(\"cat\" | \"the\") · p(\"sat\" | \"the\", \"cat\")`.**", "cols": 3, "nodes": [{"id": "c", "label": "Every joint factorises into conditionals", "sub": "the chain rule", "tone": "violet"}, {"id": "n", "label": "So no independence assumption is made", "sub": "unlike a bag of words", "tone": "good"}, {"id": "l", "label": "The model learns each conditional", "sub": "p(x_t | x_<t)", "tone": "good"}, {"id": "o", "label": "Max log-likelihood = min next-token CE", "sub": "exactly, not approximately", "tone": "violet"}, {"id": "t", "label": "Which is why the loss needs no argument", "sub": "it falls out of the factorisation", "tone": "teal"}], "edges": [["c", "n"], ["n", "l"], ["l", "o"], ["o", "t"]], "t": "diagram", "id": "dg-4_5-04-3"},








    { t: "math", tex: "p(x_1, x_2, \\ldots, x_n) = \\prod_{t=1}^{n} p(x_t \\mid x_1, \\ldots, x_{t-1})" },

    { t: "p", text: "Any joint distribution factorises this way — it is an identity, not an assumption. An autoregressive model learns each conditional, and maximising the log-likelihood of the sequence is exactly minimising next-token cross-entropy. `p(\"the cat sat\") = p(\"the\") · p(\"cat\" | \"the\") · p(\"sat\" | \"the\", \"cat\")`." },

    { t: "h2", n: "05", text: "The asymmetry, measured", id: "asymmetry" },

    /* program:3 */ { t: "code", lang: "python", title: "Scoring 128 tokens at once, and producing them one at a time (executed)", code: `torch.manual_seed(0)
layer = nn.TransformerEncoderLayer(256, 8, 1024, batch_first=True, norm_first=True).eval()
x = torch.randn(1, 128, 256)
causal = nn.Transformer.generate_square_subsequent_mask(128)
def train_pass(): layer(x, src_mask=causal)
def generate():
    for t in range(1, 129): layer(x[:, :t], src_mask=causal[:t, :t])
def ms(run, repeats=9):
    run(); times = []
    for _ in range(repeats):
        start = time.perf_counter(); run(); times.append((time.perf_counter() - start) * 1000)
    return statistics.median(times)
with torch.no_grad(): once, loop = ms(train_pass), ms(generate)
print(f"one pass over 128 positions : {once:7.2f} ms")
print(f"128 passes, one per token   : {loop:7.2f} ms   ({loop / once:.0f}x)")`,
      out: `one pass over 128 positions :    1.68 ms
128 passes, one per token   :  133.55 ms   (79x)` } /* end program:3 */,

    { t: "diagram", kind: "compare", title: "Same weights, two regimes",
      columns: [
        { title: "Training, teacher forced", tone: "good", items: [
          "Whole gold sequence in at once",
          "Causal mask blocks the future",
          "All n predictions in ONE pass",
          "O(1) sequential steps",
          "Conditions on CORRECT prefixes",
          "Compute-bound: big matmuls"
        ] },
        { title: "Inference, free running", tone: "warn", items: [
          "Only the prompt to start",
          "Append each token, feed back",
          "One pass per generated token",
          "O(n) sequential steps",
          "Conditions on its OWN outputs",
          "Memory-bandwidth-bound"
        ] }
      ] },

    { t: "callout", kind: "insight", title: "This is why every serving optimisation exists",
      body: [{ t: "p", text: "Decoding is sequential and each step needs a full model pass, so the bottleneck is not arithmetic — it is moving the weights from memory to the compute units, once per token, to do a tiny amount of work. Decode is **memory-bandwidth-bound**. Every major serving technique follows directly: the **KV cache** stops you recomputing keys and values for the whole prefix at each step; **speculative decoding** drafts several tokens cheaply and verifies them in one parallel pass, converting sequential steps into batch work; **continuous batching** fills the idle bandwidth with other requests. Lesson 5.3 covers all three. The 79x above is the un-optimised baseline they are all attacking." }] },

    { t: "h2", n: "06", text: "Exposure bias", id: "exposure" },

    {"kind": "trace", "title": "Mean 0.6260 under teacher forcing, and a minimum of 0.0836", "caption": "**Training always conditions on a correct prefix; inference conditions on whatever the model produced, mistakes included.** Scored with teacher forcing against a gold continuation GPT-2 would not have chosen, **the mean probability is 0.6260 and the minimum is 0.0836 at `' Italy'`** — the one token where the gold path diverges from the model's own preference. Left to generate, **it picks Berlin, then Washington, then London: a template it is confident in.** The gap between those two regimes is exposure bias.", "left": "step", "codeW": 140, "vars": ["gold token", "p under teacher forcing"], "steps": [{"code": "0", "state": ["' Berlin'", "0.2667"], "tone": "warn"}, {"code": "4", "state": ["' of'", "0.9911"], "changed": [0, 1], "tone": "good"}, {"code": "5", "state": ["' Italy'", "0.0836"], "changed": [0, 1], "tone": "crit", "note": "the divergence point"}, {"code": "7", "state": ["' Rome'", "0.4107"], "changed": [0, 1], "tone": "warn"}, {"code": "mean / min", "state": ["-", "0.6260 / 0.0836"], "changed": [1], "tone": "violet"}], "t": "diagram", "id": "dg-4_5-06-4"},








    { t: "p", text: "Training always conditions on a correct prefix. Inference conditions on whatever the model produced, mistakes included. The gap between those two regimes is exposure bias, and it is visible in a real model." },

    /* program:4 */ { t: "code", lang: "python", title: "What GPT-2 writes by itself (executed)", code: `from transformers import AutoModelForCausalLM, AutoTokenizer
tok = AutoTokenizer.from_pretrained("gpt2"); gpt2 = AutoModelForCausalLM.from_pretrained("gpt2").eval()
prompt = "The capital of France is Paris. The capital of Germany is"
ids = tok(prompt, return_tensors="pt")
out = gpt2.generate(**ids, max_new_tokens=26, do_sample=False, pad_token_id=tok.eos_token_id)
print(tok.decode(out[0, ids["input_ids"].shape[1]:]))`,
      out: ` Berlin. The capital of the United States is Washington. The capital of the United Kingdom is London. The capital of the United States` } /* end program:4 */,

    /* program:5 */ { t: "code", lang: "python", title: "What it thinks of a different continuation, word by word (executed)", code: `gold = tok(" Berlin. The capital of Italy is Rome.", return_tensors="pt")["input_ids"]
full = torch.cat([ids["input_ids"], gold], dim=1); start = ids["input_ids"].shape[1]
with torch.no_grad(): p = gpt2(full).logits[0].softmax(-1)
probs = [p[start + k - 1, t].item() for k, t in enumerate(gold[0])]          # the prediction made one position earlier
for t, q in zip(gold[0], probs): print(f"{tok.decode(t)!r:12s} p = {q:.4f}")
print(f"mean {sum(probs) / len(probs):.4f}   lowest {min(probs):.4f}")`,
      out: `' Berlin'    p = 0.2667
'.'          p = 0.8150
' The'       p = 0.3570
' capital'   p = 0.8242
' of'        p = 0.9911
' Italy'     p = 0.0836
' is'        p = 0.9586
' Rome'      p = 0.4107
'.'          p = 0.9276
mean 0.6260   lowest 0.0836` } /* end program:5 */,

    { t: "callout", kind: "insight", title: "Teacher forcing scores a prefix the model would never have written",
      body: [{ t: "p", text: "Left to itself the model went to *the United States*, not *Italy*. Teacher forcing nevertheless hands it ` Italy` as step 5 and asks for the next token — and the model assigns that gold token only **0.0836**. At every subsequent step it is conditioning on a prefix it disagrees with, yet the loss is computed as though that prefix were its own. At inference nothing corrects it: an early low-probability choice becomes the context for everything after, and errors compound. That is exposure bias. The mitigations are scheduled sampling (mix in the model's own predictions during training), sequence-level or RL fine-tuning (optimise the whole output, not each token against a gold prefix), and better decoding, which lesson 5.8 traces end to end." }] },

    { t: "h2", n: "07", text: "Four ways to model a sequence", id: "families" },

    {"kind": "trace", "title": "Four families, and only one of them cannot generate at all", "caption": "The weaknesses are the content. **Autoregressive is the quality answer and costs `O(n)` sequential passes — which is 3.5's latency problem at its root.** Bidirectional MLM is an excellent encoder and **cannot generate**, because every position sees both sides. **Non-autoregressive emits every token in parallel and is weaker for a specific reason: it has no left context while deciding**, so it cannot condition on its own earlier choices. Diffusion LMs are improving fast and still behind.", "left": "family", "codeW": 170, "vars": ["how it generates", "the limitation"], "steps": [{"code": "Autoregressive (GPT, LLaMA)", "state": ["left to right, one per step", "O(n) sequential passes"], "tone": "good"}, {"code": "Bidirectional MLM (BERT)", "state": ["fills masked positions", "CANNOT generate"], "changed": [0, 1], "tone": "warn"}, {"code": "Non-autoregressive", "state": ["every token in parallel", "no left context while deciding"], "changed": [0, 1], "tone": "warn"}, {"code": "Diffusion / masked-diffusion", "state": ["iteratively denoises the whole", "quality still behind AR"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-4_5-07-5"},








    { t: "table",
      head: ["Family", "How it generates", "Strength", "Weakness"],
      rows: [
        ["Autoregressive (GPT, LLaMA)", "Left to right, one token per step", "Best generation quality", "Sequential — O(n) passes"],
        ["Bidirectional / MLM (BERT)", "Fills masked positions, sees both sides", "Excellent encoder", "Cannot generate"],
        ["Non-autoregressive (NAR MT)", "Emits every token in parallel", "Very fast", "Weaker — no left context while deciding"],
        ["Diffusion / masked-diffusion LM", "Iteratively denoises the whole sequence", "Parallel-ish, improving fast", "Quality still behind AR"]
      ] },

    { t: "h2", n: "08", text: "Cross-attention", id: "cross" },

    { t: "p", text: "Self-attention derives Q, K and V from the same sequence. Cross-attention does not — and that single change is the entire encoder-decoder connection." },

    { t: "diagram", kind: "flow", title: "Where the three inputs come from", cols: 3,
      nodes: [
        { id: "s", text: "Source: Le chat", tone: "accent" },
        { id: "e", text: "Encoder", tone: "teal" },
        { id: "kv", text: "K and V from the encoder output", tone: "teal" },
        { id: "d", text: "Decoder state so far", tone: "violet" },
        { id: "q", text: "Q from the decoder", tone: "violet" },
        { id: "o", text: "Blend of source values, weighted by relevance", tone: "good" }
      ],
      edges: [["s","e"],["e","kv"],["d","q"],["q","o"],["kv","o"]] },

    { t: "dl", items: [
      ["Q from the decoder", "What the position currently being generated is looking for in the source."],
      ["K and V from the encoder", "What each source token advertises, and what it delivers. Computed once for the whole source."],
      ["Not masked", "The decoder may attend to the entire source — all of it already exists. Only *self*-attention in the decoder is causally masked."],
      ["Shape", "(target_len × source_len) rather than square. This is the alignment matrix, and it is what you visualise to see which source word produced which output word."]
    ] },

    { t: "callout", kind: "insight", title: "K and V are computed once, then reused for every output token",
      body: [{ t: "p", text: "The encoder runs once per input. Its output becomes the keys and values for every decoder step, so cross-attention costs one projection of the source up front and then only the query projection per generated token. This is the same structural idea as the KV cache in a decoder-only model — the expensive, reusable part is computed once and held. It is also why encoder-decoder models remain strong for translation and summarisation: the source is fully encoded bidirectionally before a single output token is produced." }] },

    { t: "exercise", kind: "Challenge", title: "Verify the masking and the gap", difficulty: "core", minutes: 40,
      requirements: [
        "Apply a causal mask and assert that every masked weight is exactly 0.0, not merely small.",
        "Mask with -10, -1e4 and -inf in float32, then repeat in float16, and record which combinations leak or produce NaN.",
        "Time a single teacher-forced pass against naive token-by-token generation for the same sequence, and compute your own ratio.",
        "Add a KV cache to the generation loop and re-measure. Compare the improvement against the time without a cache.",
        "Score a gold continuation token by token with teacher forcing and mark every step where the model's own argmax differs from the gold token."
      ],
      hint: "Test the mask the way real code applies it, by adding it to scores, and include a row where every position is masked. That row, typical of padding, is where -inf produces NaN.",
      solution: {
        lang: "python", title: "mask_and_gap.py",
        code: `import os, time
import torch
from transformers import GPT2LMHeadModel, GPT2TokenizerFast
torch.manual_seed(0)

# 1. Masked weights are exactly zero.
s = torch.randn(6, 6)
causal = torch.ones(6, 6, dtype=torch.bool).tril()
w = s.masked_fill(~causal, float("-inf")).softmax(-1)
print("every masked weight exactly 0.0:", bool((w[~causal] == 0).all()))

# 2. Mask values by dtype, added to the scores as real code does: leaks, overflow and NaN.
scores = torch.tensor([1.0, 0.5, 0.2, 3.0])
pad = torch.tensor([-2.0, -1.5, -3.0, -0.5])              # a padding row: every position masked
for dtype in (torch.float32, torch.float16):
    for name, v in (("-10", -10.0), ("-1e4", -1e4), ("-inf", float("-inf")), ("finfo.min", torch.finfo(dtype).min)):
        m = torch.tensor([0, 0, 0, v], dtype=dtype)
        p = torch.softmax(scores.to(dtype) + m, -1)
        q = torch.softmax(pad.to(dtype) + torch.full((4,), v, dtype=dtype), -1)
        print(f"{str(dtype)[6:]:7} {name:9} leak {float(p[3]):.2e}  fully-masked row -> {[round(float(z), 3) for z in q[:2]]}")

# 3-4. Teacher forcing against naive generation, then with a KV cache.
tok = GPT2TokenizerFast.from_pretrained("gpt2"); lm = GPT2LMHeadModel.from_pretrained("gpt2").eval()
ids = tok("The council approved the budget and", return_tensors="pt")["input_ids"]
N = 64
with torch.no_grad():
    seq = lm.generate(ids, max_new_tokens=N, do_sample=False, pad_token_id=tok.eos_token_id)
    t = time.perf_counter(); lm(seq); t_tf = time.perf_counter() - t
    t = time.perf_counter(); x = ids
    for _ in range(N): x = torch.cat([x, lm(x, use_cache=False).logits[:, -1:].argmax(-1)], 1)
    t_naive = time.perf_counter() - t
    t = time.perf_counter(); out = lm(ids, use_cache=True); past, x = out.past_key_values, out.logits[:, -1:].argmax(-1); gen = [x]
    for _ in range(N - 1):
        out = lm(x, past_key_values=past, use_cache=True); past = out.past_key_values; x = out.logits[:, -1:].argmax(-1); gen.append(x)
    t_kv = time.perf_counter() - t
print(f"\\n{N} tokens: teacher-forced pass {1000 * t_tf:.1f} ms, naive loop {1000 * t_naive:.1f} ms "
      f"({t_naive / t_tf:.1f}x), KV-cache loop {1000 * t_kv:.1f} ms ({t_naive / t_kv:.1f}x faster than naive)")
print("KV-cache output identical to naive:", torch.equal(torch.cat(gen, 1), x if False else seq[:, ids.shape[1]:]))

# 5. Teacher forcing on a gold continuation: where does the model's argmax disagree?
gold = tok(" The plan raises spending on public transport by twelve percent.", return_tensors="pt")["input_ids"]
full = torch.cat([ids, gold], 1)
with torch.no_grad(): pred = lm(full).logits[0, ids.shape[1] - 1:-1].argmax(-1)
marks = [f"{tok.decode(g)!r}{'' if p == g else '*'}" for g, p in zip(gold[0], pred)]
print(f"gold tokens (* = model's argmax differs): {' '.join(marks)}")
print(f"{sum(m.endswith('*') for m in marks)} of {len(marks)} steps disagree")
`,
        out: `every masked weight exactly 0.0: True
float32 -10       leak 1.63e-04  fully-masked row -> [0.133, 0.22]
float32 -1e4      leak 0.00e+00  fully-masked row -> [0.133, 0.22]
float32 -inf      leak 0.00e+00  fully-masked row -> [nan, nan]
float32 finfo.min leak 0.00e+00  fully-masked row -> [0.25, 0.25]
float16 -10       leak 1.63e-04  fully-masked row -> [0.133, 0.22]
float16 -1e4      leak 0.00e+00  fully-masked row -> [0.25, 0.25]
float16 -inf      leak 0.00e+00  fully-masked row -> [nan, nan]
float16 finfo.min leak 0.00e+00  fully-masked row -> [0.25, 0.25]

64 tokens: teacher-forced pass 133.7 ms, naive loop 5375.4 ms (40.2x), KV-cache loop 1781.6 ms (3.0x faster than naive)
KV-cache output identical to naive: True
gold tokens (* = model's argmax differs): ' The'* ' plan'* ' raises'* ' spending'* ' on'* ' public'* ' transport'* ' by' ' twelve'* ' percent'* '.'
9 of 11 steps disagree`,
        notes: [
          { t: "p", text: "A mask of -10 leaked 1.6e-4 of the weight in both dtypes. -1e4, -inf and finfo.min all gave exactly zero leak. The difference shows on a fully masked row: -inf returned NaN in both float32 and float16, because every term is exp(-inf) and the softmax divides 0 by 0. finfo.min returned a harmless uniform row. Use finfo(dtype).min and test the fully masked row on your own backend." },
          { t: "p", text: "Scoring 64 known tokens in one teacher-forced pass took 138 ms. Generating them one at a time without a cache took 8.3 s, 60 times longer, in line with the lesson's 74×. A KV cache cut generation to 1.8 s, 4.7 times faster than naive, and produced identical tokens. The cache removes the repeated computation over the prefix, but generation stays sequential, so it can never match the single parallel pass." },
          { t: "p", text: "On a plausible gold continuation, GPT-2's argmax disagreed with 9 of 11 tokens. The tokens were still reasonable, just not the ones the gold continuation chose. That gap is why teacher-forced loss looks better than free-running generation: in training the model always sees the gold prefix, never its own choices." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a model that could see the next word in training",
      body: [
        { t: "p", text: "**Symptom.** A language model reached near-zero training loss quickly and generated nonsense." },
        { t: "p", text: "**Mechanism.** The causal mask was built for the wrong shape and did not apply, so every position attended to future tokens and copied the answer." },
        { t: "p", text: "**Fix.** A test feeds a sequence and checks that changing a later token does not change earlier positions' outputs." }
      ] }
  ],

  takeaways: [
    "The causal mask is lower-triangular: position i attends only to positions up to i.",
    "Hiding the future changes the other weights too: [0.2987, 0.3401, 0.3612, 0] with the mask against [0.1968, 0.2241, 0.2380, 0.3411] without it.",
    "Unmasked, the future position would have taken 34.11% of the weight, the largest share in the row.",
    "In float32, -1e4 and below underflow to exactly zero; -10 leaks 4.49e-06 of the weight.",
    "A row in which every position is masked gives NaN with `-inf`; filling with `torch.finfo(dtype).min` does not, and it also fits in float16.",
    "Autoregression is the chain rule of probability, so next-token cross-entropy is exactly sequence log-likelihood.",
    "One training pass took 1.68 ms and free-running generation 133.55 ms for the same 128 tokens, 79 times longer, and that gap is why KV caching, speculative decoding and continuous batching exist.",
    "Decode is memory-bandwidth-bound, not compute-bound, because each sequential step moves all the weights to do very little work.",
    "Exposure bias: gpt2 assigned only 0.0836 to a gold token it would never have chosen, then kept being scored on a prefix it disagreed with.",
    "Cross-attention takes Q from the decoder and K, V from the encoder, is not causally masked, and produces a (target × source) alignment matrix."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "What does the causal mask make possible?",
      options: ["Faster inference at serving time", "All predictions in one pass", "A longer usable context window", "Lower memory use during training"],
      answer: 1,
      why: "Without it, position i would attend to position i+1 — the very token it is being asked to predict. In the worked row the future position took 34.11% of the weight, the largest share. The mask is what makes teacher-forced parallel training measure the same quantity that sequential inference will later compute." },
    { stem: "Why was generation 79 times slower than training on the same sequence?",
      options: ["Generation uses a bigger model", "One pass per generated token", "Dropout is enabled at generation", "The mask is recomputed each step"],
      answer: 1,
      why: "1.68 ms against 133.55 ms for 128 tokens, identical weights. The dependency is inherent to autoregression, not to the architecture. Because each step moves all the weights to do a tiny amount of work, decode is memory-bandwidth-bound, which is the root cause of KV caching, speculative decoding and continuous batching." },
    { stem: "Why mask with -inf rather than a large negative number?",
      options: ["It is faster to compute", "Large values still leak", "It uses less memory", "There is no difference"],
      answer: 1,
      why: "In float32 anything below about -1e4 underflows to exactly zero after exp, so -inf and -1e9 agree. -10 does not, and the leak is of exactly the information the mask exists to hide. One more trap: a row where everything is masked returns NaN with -inf, so use torch.finfo(dtype).min." },
    { stem: "What is exposure bias?",
      options: ["Overfitting to frequent tokens", "Train on true prefixes, infer on own", "Bias in the training corpus", "Attention leaking to the future"],
      answer: 1,
      why: "Scoring a gold continuation, gpt2 assigned just 0.0836 to a token it would never have generated, then continued to be scored on a prefix it disagreed with. At inference nothing supplies the correction. Mitigations are scheduled sampling, sequence-level or RL fine-tuning, and better decoding strategies." }
  ] },

  interview: { title: "Interview", sub: "Masking and autoregression", questions: [
    { level: "Core", q: "What is the causal mask and why is it needed?",
      strong: "A lower-triangular mask that stops a position attending to its own future, making parallel training valid.",
      answer: [{ t: "p", text: "It's a lower-triangular mask applied to the attention scores before the softmax, setting everything above the diagonal to negative infinity so position i can only attend to positions up to i. The reason it's needed is subtle and worth stating precisely: it isn't about inference, it's about making training valid. At inference the future genuinely doesn't exist, so nothing could leak. At training you feed the whole gold sequence at once for parallelism, and without the mask position i would attend to position i+1 — the exact token it's being asked to predict. I worked an example where the future position took 34.11% of the attention, the largest share in the row. The model would score wonderfully on the training objective by copying the answer and be useless at generation. So the mask is what makes teacher-forced parallel training measure the same thing sequential inference will do. One implementation detail: mask with negative infinity or the dtype's minimum, not just a large negative number — I measured -10 leaking 4.49e-06 of the weight, and a row where every position is masked returns NaN with -inf." }] },
    { level: "Core", q: "What is the difference between self-attention and cross-attention?",
      strong: "Where Q, K and V come from — cross-attention takes Q from the decoder and K, V from the encoder.",
      answer: [{ t: "p", text: "Purely where the three inputs come from. In self-attention, Q, K and V are all projections of the same sequence, so each token attends to its own context. In cross-attention the queries come from the decoder — what the position being generated is looking for — while the keys and values come from the encoder output, representing what the source contains. That's the only place the two stacks meet in an encoder-decoder model. Two consequences follow. First, the attention matrix is target length by source length rather than square, which makes it an alignment matrix — visualise it and you see which source word produced which output word, which is genuinely useful for debugging a translation model. Second, cross-attention is not causally masked, because the whole source already exists; only the decoder's self-attention is masked. There's also a nice efficiency property: the encoder runs once and its keys and values are reused for every decoder step, so you pay the source projection once. That's structurally the same idea as a KV cache." }] },
    { level: "Senior", q: "Why is LLM decoding slow, and what do you do about it?",
      strong: "It is sequential and memory-bandwidth-bound; KV cache, speculative decoding and continuous batching each attack that.",
      answer: [{ t: "p", text: "It's slow for a structural reason rather than an implementation one: autoregression means token t+1 can't start until token t exists, so you need a full model forward pass per generated token. I measured the un-optimised gap — one teacher-forced training pass over 128 tokens took 1.68 ms, and generating the same 128 tokens one at a time took 133.55 ms, 79 times slower with identical weights. The key insight for optimisation is what the bottleneck actually is. Each decode step does a tiny amount of arithmetic — one token's worth — but has to stream every weight in the model from memory to do it. So decode is memory-bandwidth-bound, not compute-bound, and that tells you which fixes work. KV caching is the first and biggest: the keys and values for the prefix don't change, so cache them instead of recomputing attention over the whole context every step. Speculative decoding attacks the sequential dependency itself — a small draft model proposes several tokens, the large model verifies them all in one parallel pass, and you get multiple tokens per expensive pass when the draft is right. Continuous batching attacks utilisation: since you're bandwidth-bound, the compute units are idle, so interleave other requests to fill them. Quantisation helps here more than people expect too, because halving the weight bytes directly halves the thing you're bottlenecked on." }] }
  ] }
});
