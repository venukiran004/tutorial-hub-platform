/* ============================================================================
   LESSON 5.8 — A Prompt, Traced End to End
   "The capital of France is" is pushed through gpt2 with every shape and
   distribution captured — and the model does NOT say Paris (§05) —
   n58.py.
   ========================================================================= */
EC.receiveLesson({
  id: "5.8",

  lede: "**Given \"The capital of France is\", GPT-2's most likely next token is ` the` at 0.0846. ` Paris` is fifth, at 0.0322.** Greedy decoding continues \"the capital of the French Republic\" and never reaches the answer. The same model family got this right in lesson 5.1 — BERT filled the mask with *paris* at 0.417 — and the difference is instructive. This lesson traces one prompt through every stage of a real model, with the actual tensors, and uses that trace to show what each decoding strategy does to one concrete distribution.",

  objectives: [
    "Follow a prompt through tokenisation, embedding, the stack, logits and sampling",
    "Read the shape at every stage and say why it is that shape",
    "Watch the residual stream grow and see what the final LayerNorm does to it",
    "Compare temperature, top-k, top-p and beam search on the same distribution",
    "Explain why a causal model can fail a question a masked model answers"
  ],

  prerequisites: ["5.7", "5.5"],

  blocks: [

    { t: "h2", n: "01", text: "Tokenisation", id: "tokenise" },

    {"kind": "trace", "title": "Twenty-four characters, five tokens, no special tokens at all", "caption": "**GPT-2 is a causal LM, so there is no `[CLS]` or `[SEP]` to mark** — which is why the shape is (1, 5) rather than (1, 7), and why slicing `[1:-1]` off a GPT-2 sequence removes real words. The `Ġ` is byte-level BPE's printable stand-in for a leading space, from 4.8 — **so `Ġcapital` is a different token from `capital`, and the space is carried by the word that follows it.**", "left": "property", "codeW": 160, "vars": ["value"], "steps": [{"code": "text", "state": ["'The capital of France is' - 24 chars"], "tone": "accent"}, {"code": "input_ids", "state": ["[464, 3139, 286, 4881, 318]"], "changed": [0], "tone": "good"}, {"code": "tokens", "state": ["['The', 'Ġcapital', 'Ġof', 'ĠFrance', 'Ġis']"], "changed": [0], "tone": "good"}, {"code": "shape / special tokens", "state": ["(1, 5) / none"], "changed": [0], "tone": "violet"}], "t": "diagram", "id": "dg-5_8-01-0"},





    /* program:1 */ { t: "code", lang: "python", title: "Text to ids (executed)", code: `prompt = "The capital of France is"
ids = tok(prompt, return_tensors="pt")["input_ids"]
print(f"{prompt!r}: {len(prompt)} characters -> {tuple(ids.shape)} ids")
print(ids[0].tolist()); print(tok.convert_ids_to_tokens(ids[0])); print(f"vocabulary {len(tok):,}")`,
      out: `'The capital of France is': 24 characters -> (1, 5) ids
[464, 3139, 286, 4881, 318]
['The', 'Ġcapital', 'Ġof', 'ĠFrance', 'Ġis']
vocabulary 50,257` } /* end program:1 */,

    { t: "p", text: "Five words, five tokens, no special tokens added — GPT-2 is a causal LM with no `[CLS]` or `[SEP]` to mark. The `Ġ` is byte-level BPE's printable stand-in for a leading space, from lesson 4.8." },

    { t: "h2", n: "02", text: "Embedding", id: "embed" },

    {"kind": "trace", "title": "The positional signal is twice the token signal at the input", "caption": "**Token embeddings come in at RMS 0.1077 and position embeddings at 0.2176 — so in a trained GPT-2 the positional contribution is about 2× the token contribution, summing to 0.2418.** Which is the measured answer to the question 4.2 §06 raised from the other side: **the original paper scaled embeddings up by `sqrt(d_model)` to stop position dominating, and here, after training, position dominates anyway** — because learned tables find their own scale and this one chose a larger one.", "left": "tensor", "codeW": 170, "vars": ["shape", "RMS"], "steps": [{"code": "token embeddings", "state": ["(5, 768)", "0.1077"], "tone": "good"}, {"code": "position embeddings", "state": ["(5, 768)", "0.2176"], "changed": [0, 1], "tone": "violet", "note": "2x the tokens"}, {"code": "summed", "state": ["(5, 768)", "0.2418"], "changed": [1], "tone": "accent"}], "t": "diagram", "id": "dg-5_8-02-1"},





    /* program:2 */ { t: "code", lang: "python", title: "Ids to vectors (executed)", code: `wte, wpe = model.transformer.wte, model.transformer.wpe
token, position = wte(ids)[0], wpe(torch.arange(5))
print("tables:", tuple(wte.weight.shape), tuple(wpe.weight.shape))
for name, t in (("token vectors", token), ("position vectors", position), ("their sum", token + position)): print(f"{name:17s} {tuple(t.shape)}   RMS {rms(t):.4f}")`,
      out: `tables: (50257, 768) (1024, 768)
token vectors     (5, 768)   RMS 0.1077
position vectors  (5, 768)   RMS 0.2176
their sum         (5, 768)   RMS 0.2418` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "Here the positional signal is twice the token signal",
      body: [{ t: "p", text: "For these five tokens at these five positions, the positional embedding's RMS is **0.2176** against the token embedding's **0.1077** — position is the *louder* input. That is the situation lesson 4.2's `sqrt(d_model)` scaling was supposedly invented to prevent, and GPT-2 applies no scaling at all. Two caveats keep this honest: this is five specific tokens at the first five positions, not a whole-table average, and early positions carry unusually large learned embeddings. But it makes the point that the tidy story about embedding magnitudes does not describe real models — GPT-2 leans on the LayerNorm at the start of block 1 to fix the scale, and clearly does not need position to be quiet." }] },

    { t: "h2", n: "03", text: "Through the stack", id: "stack" },

    {"kind": "trace", "title": "One token accounts for most of the growth", "caption": "**Averaged over all five tokens, the RMS goes from 0.24 at the embedding output to 50.96 at state 11. Without the first token it goes from 0.20 to 9.65.** The first position carries a huge vector from about layer 2 onwards, a known habit of GPT-2 that goes with the attention sink: **the last token puts 61% of its first head's layer-0 attention on the first token.** The others still grow about fifty times. Over all 144 heads the largest weight on a later token is exactly 0.", "left": "layer", "codeW": 130, "vars": ["RMS, all tokens", "RMS, without the first"], "steps": [{"code": "0 (embedding output)", "state": ["0.2418", "0.1992"], "tone": "good"}, {"code": "1", "state": ["2.8246", "2.0568"], "changed": [0, 1], "tone": "good"}, {"code": "4", "state": ["44.4031", "2.4562"], "changed": [0, 1], "tone": "crit", "note": "the first token explodes"}, {"code": "11", "state": ["50.9625", "9.6494"], "changed": [0, 1], "tone": "warn"}, {"code": "12 (final LayerNorm)", "state": ["6.8346", "7.5101"], "changed": [0, 1], "tone": "violet", "note": "back to one scale"}], "t": "diagram", "id": "dg-5_8-03-2"},





    /* program:3 */ { t: "code", lang: "python", title: "The size of the stream, layer by layer (executed)", code: `with torch.no_grad(): out = model(ids, output_hidden_states=True, output_attentions=True)
h = out.hidden_states
print(len(h), "states: the embedding output and one after each of 12 layers, each", tuple(h[0].shape))
for i in (0, 1, 4, 8, 11, 12): print(f"state {i:2d}   RMS {rms(h[i]):8.4f}   without the first token {rms(h[i][:, 1:]):8.4f}")`,
      out: `13 states: the embedding output and one after each of 12 layers, each (1, 5, 768)
state  0   RMS   0.2418   without the first token   0.1992
state  1   RMS   2.8246   without the first token   2.0568
state  4   RMS  44.4031   without the first token   2.4562
state  8   RMS  49.8286   without the first token   3.9130
state 11   RMS  50.9625   without the first token   9.6494
state 12   RMS   6.8346   without the first token   7.5101` } /* end program:3 */,

    { t: "callout", kind: "crit", title: "An average over tokens hid one enormous vector",
      body: [{ t: "p", text: "The mean RMS jumps to 44 by state 4 and stays near 50, which looks like a stream growing two-hundredfold. The second column shows what happened: without the first token it is 2.46 at state 4 and reaches 9.65 by state 11. So there are two effects. Every token's vector grows, about fifty times over the stack, because the Pre-LN residual path is never rescaled. And the first position is special: GPT-2 turns it into a very large vector that many heads use as a place to park attention. Entry 12 is the output *after* `ln_f`, which puts every position back on one scale for the output projection. **When you inspect activations, look at them per position before you quote a mean.**" }] },

    /* program:4 */ { t: "code", lang: "python", title: "The attention maps (executed)", code: `A = torch.stack(out.attentions)[:, 0]
print("layers, heads, queries, keys:", tuple(A.shape))
print("layer 0, head 0, what the last token looks at:", dict(zip(tok.convert_ids_to_tokens(ids[0]), [round(v, 3) for v in A[0, 0, -1].tolist()])))
print("largest weight on a later token, anywhere:", A.triu(1).max().item())`,
      out: `layers, heads, queries, keys: (12, 12, 5, 5)
layer 0, head 0, what the last token looks at: {'The': 0.61, 'Ġcapital': 0.152, 'Ġof': 0.063, 'ĠFrance': 0.094, 'Ġis': 0.081}
largest weight on a later token, anywhere: 0.0` } /* end program:4 */,

    { t: "p", text: "The attention matrix is square in sequence length, and every future weight across all 144 head-layer combinations is **exactly zero** — the causal mask from lesson 4.5 doing its job. The final token puts 61% of its layer-0 attention on the first token, which is the attention-sink behaviour lesson 4.4 found in BERT appearing here too." },

    { t: "h2", n: "04", text: "Logits", id: "logits" },

    {"kind": "trace", "title": "All the logits are large and negative, and it does not matter", "caption": "**The raw logit range is [−129.868, −100.250] — every value negative, and softmax is shift-invariant, so only their differences matter.** Which is worth knowing before debugging a model by printing logits: **their absolute level is meaningless.** And the shape is (1, 5, 50257): **one distribution per position from a single pass, of which generation uses only the last, because it is the only position that has attended to the whole prompt.**", "left": "property", "codeW": 170, "vars": ["value", "note"], "steps": [{"code": "logits shape", "state": ["(1, 5, 50257)", "one per position"], "tone": "good"}, {"code": "used for generation", "state": ["(50257,)", "the last position only"], "changed": [0, 1], "tone": "violet"}, {"code": "raw logit range", "state": ["[-129.868, -100.250]", "all negative"], "changed": [0, 1], "tone": "warn"}, {"code": "why that is fine", "state": ["softmax is shift-invariant", "only differences matter"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-5_8-04-3"},





    /* program:5 */ { t: "code", lang: "python", title: "Vectors to scores (executed)", code: `logits = out.logits; last = logits[0, -1]
print("logits", tuple(logits.shape), "  last position", tuple(last.shape), f"  range {last.min():.1f} to {last.max():.1f}")
print("same as the last state times the token table:", torch.allclose(h[-1] @ wte.weight.T, logits, atol=1e-3))`,
      out: `logits (1, 5, 50257)   last position (50257,)   range -129.9 to -100.2
same as the last state times the token table: True` } /* end program:5 */,

    { t: "p", text: "One distribution per position, all from a single forward pass — during training every one is scored, and during generation only the last is used, because it is the only position that has attended to the whole prompt. Note the logits are all large and negative; softmax is shift-invariant, so only their differences matter." },

    { t: "h2", n: "05", text: "What the model actually predicts", id: "predicts" },

    {"kind": "trace", "title": "Paris is fifth, at 0.0322, behind “the” at 0.0846", "caption": "**The model's top candidate is `' the'` and `' Paris'` is fifth — and entropy is 5.9985 nats against a maximum of 10.8249, so the distribution is genuinely uncertain rather than wrong.** `'The capital of France is the capital of...'` is a perfectly good continuation. Greedy decoding then shows the consequence: **it takes `' the'`, and from there `' capital'` at 0.1697 and `' of'` at 0.9271** — **each step is locally confident and the path never reaches Paris.**", "left": "step / candidate", "codeW": 170, "vars": ["token", "p"], "steps": [{"code": "top candidate", "state": ["' the'", "0.0846"], "tone": "warn"}, {"code": "5th candidate", "state": ["' Paris'", "0.0322"], "changed": [0, 1], "tone": "crit"}, {"code": "greedy step 1", "state": ["' capital'", "0.1697"], "changed": [0, 1], "tone": "warn"}, {"code": "greedy step 2", "state": ["' of'", "0.9271"], "changed": [0, 1], "tone": "crit", "note": "locally certain"}, {"code": "entropy", "state": ["5.9985 nats", "max 10.8249"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-5_8-05-4"},





    /* program:6 */ { t: "code", lang: "python", title: "Scores to probabilities (executed)", code: `p = last.softmax(-1); top = p.topk(10)
for v, i in zip(top.values, top.indices): print(f"{tok.decode([i])!r:10s} {v:.4f}")
print(f"entropy {-(p * p.log()).sum():.4f} of at most {math.log(len(p)):.4f};  the ten together {top.values.sum():.1%}")`,
      out: `' the'     0.0846
' now'     0.0479
' a'       0.0462
' France'  0.0324
' Paris'   0.0322
' in'      0.0266
' also'    0.0264
' not'     0.0238
' home'    0.0233
' still'   0.0155
entropy 5.9985 of at most 10.8249;  the ten together 35.9%` } /* end program:6 */,

    { t: "callout", kind: "crit", title: "The right answer is fifth, at 3.2%",
      body: [{ t: "p", text: "GPT-2 is not confident and does not prefer *Paris*. Entropy is **5.9985** of a possible 10.8249 — better than uniform, but genuinely uncertain, and the top ten candidates span only 36% of the mass. Compare lesson 5.1, where BERT filled `The capital of France is [MASK].` with *paris* at **0.417**. The difference is not knowledge, it is the **constraint**. BERT sees a full stop after the mask, so exactly one token must complete a sentence — and only a city fits. GPT-2 sees an open continuation and every grammatical continuation competes: *is the capital of…*, *is now…*, *is a…* are all fluent English. The model is not failing to know the answer; it is being asked a different question." }] },

    /* program:7 */ { t: "code", lang: "python", title: "Greedy decoding, one step at a time (executed)", code: `seq = ids
for step in range(6):
    with torch.no_grad(): q = model(seq).logits[0, -1].softmax(-1)
    best = q.argmax(); print(f"{tok.decode(seq[0])!r} + {tok.decode([best])!r}   p = {q[best]:.4f}")
    seq = torch.cat([seq, best.view(1, 1)], 1)`,
      out: `'The capital of France is' + ' the'   p = 0.0846
'The capital of France is the' + ' capital'   p = 0.1697
'The capital of France is the capital' + ' of'   p = 0.9271
'The capital of France is the capital of' + ' the'   p = 0.2828
'The capital of France is the capital of the' + ' French'   p = 0.1367
'The capital of France is the capital of the French' + ' Republic'   p = 0.3006` } /* end program:7 */,

    { t: "callout", kind: "insight", title: "One weak first choice determines everything after it",
      body: [{ t: "p", text: "The first token was chosen at 0.0846 — barely preferred over four alternatives within a percentage point. Everything downstream conditions on it, and by step 2 the model is at 0.9271 confidence, locked into a phrasing that cannot reach *Paris*. This is **exposure bias** from lesson 4.5 in its purest form: a near-arbitrary early decision becomes unquestionable context. It is also the argument for beam search, which keeps several first tokens alive — though here even beam 4 produced *'the capital of France, and the capital of France is the'*, because the whole region of the distribution is weak." }] },

    { t: "h2", n: "06", text: "Decoding strategies on this one distribution", id: "decoding" },

    {"kind": "trace", "title": "Top-p at 0.9 keeps 1,503 tokens; top-k at 50 covers 55% of the mass", "caption": "The two truncations are not comparable settings. **`k=50` keeps 50 tokens covering 0.5495 of the mass; `p=0.90` keeps 1,503 tokens** — because this distribution has a long tail and a fixed `k` cannot know that. Which is the argument for nucleus sampling: **it adapts its size to the shape.** Temperature is orthogonal and does not change the ranking: **at `T=0.1` the top token holds 0.994 and sampling is effectively greedy; at `T=2.0` entropy is 9.4254 against a uniform maximum of 10.8249.**", "left": "setting", "codeW": 140, "vars": ["tokens kept", "mass covered", "entropy"], "steps": [{"code": "T=0.1", "state": ["all", "-", "0.0409"], "tone": "crit", "note": "effectively greedy"}, {"code": "T=2.0", "state": ["all", "-", "9.4254"], "changed": [2], "tone": "crit", "note": "near-uniform"}, {"code": "k=50", "state": ["50", "0.5495", "-"], "changed": [0, 1, 2], "tone": "good"}, {"code": "p=0.90", "state": ["1503", "0.90", "-"], "changed": [0, 1], "tone": "violet", "note": "30x more tokens"}, {"code": "p=0.99", "state": ["9144", "0.99", "-"], "changed": [0, 1], "tone": "warn"}], "t": "diagram", "id": "dg-5_8-06-5"},





    /* program:8 */ { t: "code", lang: "python", title: "Temperature on the first step (executed)", code: `for T in (0.1, 0.5, 1.0, 1.5, 2.0):
    q = (last / T).softmax(-1); t = q.topk(3)
    print(f"T = {T}: entropy {-(q * q.clamp_min(1e-30).log()).sum():7.4f}   " + ", ".join(f"{tok.decode([i])!r} {v:.3f}" for v, i in zip(t.values, t.indices)))`,
      out: `T = 0.1: entropy  0.0409   ' the' 0.994, ' now' 0.003, ' a' 0.002
T = 0.5: entropy  2.2773   ' the' 0.397, ' now' 0.128, ' a' 0.118
T = 1.0: entropy  5.9985   ' the' 0.085, ' now' 0.048, ' a' 0.046
T = 1.5: entropy  8.4797   ' the' 0.016, ' now' 0.011, ' a' 0.011
T = 2.0: entropy  9.4254   ' the' 0.005, ' now' 0.004, ' a' 0.004` } /* end program:8 */,

    { t: "p", text: "Temperature divides the logits before the softmax. At `T = 0.1` the distribution is effectively one-hot at 0.994 — sampling becomes greedy. At `T = 2.0` entropy is 9.4254, approaching the uniform maximum of 10.8249, and the top token holds half a percent. Temperature does not change the *ranking*, only how sharply the ranking is expressed." },

    /* program:9 */ { t: "code", lang: "python", title: "Top-k and top-p on the first step (executed)", code: `s = p.sort(descending=True).values.cumsum(0)
for k in (1, 5, 10, 50, 500): print(f"top-k {k:4d} keeps {k:5,} tokens holding {s[k - 1]:.1%} of the probability")
for q in (0.5, 0.8, 0.9, 0.95, 0.99): print(f"top-p {q:.2f} keeps {(s < q).sum().item() + 1:5,} tokens")`,
      out: `top-k    1 keeps     1 tokens holding 8.5% of the probability
top-k    5 keeps     5 tokens holding 24.3% of the probability
top-k   10 keeps    10 tokens holding 35.9% of the probability
top-k   50 keeps    50 tokens holding 54.9% of the probability
top-k  500 keeps   500 tokens holding 80.0% of the probability
top-p 0.50 keeps    32 tokens
top-p 0.80 keeps   502 tokens
top-p 0.90 keeps 1,503 tokens
top-p 0.95 keeps 3,119 tokens
top-p 0.99 keeps 9,144 tokens` } /* end program:9 */,

    { t: "callout", kind: "insight", title: "On this flat distribution, top-k 50 is far more aggressive than top-p 0.9",
      body: [{ t: "p", text: "`k=50` keeps 50 tokens covering **55%** of the probability mass. `p=0.9` needs **1503** tokens to reach 90% — thirty times as many. That gap is the whole argument for nucleus sampling: `k` is a fixed count applied regardless of shape, so on a peaked distribution 50 tokens is absurdly permissive and on a flat one like this it is severely restrictive. Top-p asks for a fixed amount of *probability* and lets the count follow, so it truncates hard when the model is confident and stays open when it is not. On a distribution where the model genuinely does not know the answer, that is the behaviour you want." }] },

    /* program:10 */ { t: "code", lang: "python", title: "Four strategies on one prompt (executed)", code: `for name, kw in (("greedy", dict(do_sample=False)), ("T=0.7, top-p 0.9", dict(do_sample=True, temperature=0.7, top_p=0.9, top_k=0)),
                 ("T=1.5, top-k 50", dict(do_sample=True, temperature=1.5, top_k=50)), ("beam search, 4", dict(num_beams=4, do_sample=False))):
    torch.manual_seed(0)
    g = model.generate(ids, attention_mask=torch.ones_like(ids), max_new_tokens=14, pad_token_id=50256, **kw)
    print(f"{name:17s} {tok.decode(g[0, 5:])!r}")`,
      out: `greedy            ' the capital of the French Republic, and the capital of the French Republic'
T=0.7, top-p 0.9  ' a place that has never had much of a progressive left, but it'
T=1.5, top-k 50   " a place that's pretty close...<|endoftext|>"
beam search, 4    ' the capital of France, and the capital of France is the capital of'` } /* end program:10 */,

    { t: "callout", kind: "trap", title: "Greedy and beam both loop",
      body: [{ t: "p", text: "Greedy produces *the capital of… the capital of*, and beam 4 produces *the capital of France, and the capital of France is*. Both repeat, and beam repeats *more* — because beam search optimises total sequence log-probability, and as lesson 3.4 measured with perplexity, **repetition is high-probability**. The sampled outputs do not loop. This is the standard finding that likelihood-maximising decoding is a poor objective for open-ended generation, and it is why chat models sample rather than beam-search despite beam being \"better\" by log-probability." }] },

    { t: "h2", n: "07", text: "Detokenisation and the full shape table", id: "shapes" },

    {"kind": "trace", "title": "Four strategies, four different texts, one prompt", "caption": "**Greedy and beam-4 both loop — `'the capital of France, and the capital of France is the'` — which is 3.4's finding that perplexity rewards repetition, arriving as output.** Sampling escapes the loop and pays for it: **`T=0.7, p=0.9` invents a claim about French culture, and `T=1.5, k=50` runs into `<|endoftext|>` mid-sentence.** The decoded ids are the same eleven integers the whole lesson has been tracking, **so the only thing that differed between these four outputs was how one distribution was sampled.**", "left": "strategy", "codeW": 160, "vars": ["output", "failure mode"], "steps": [{"code": "greedy", "state": ["'...the capital of the French Republic...'", "repetition"], "tone": "warn"}, {"code": "beam 4", "state": ["'...and the capital of France is the'", "repetition, worse"], "changed": [0, 1], "tone": "crit"}, {"code": "T=0.7, top-p 0.9", "state": ["'...never had much of a French culture'", "invention"], "changed": [0, 1], "tone": "warn"}, {"code": "T=1.5, top-k 50", "state": ["'...pretty close...<|endoftext|>'", "early stop"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-5_8-07-6"},





    /* program:11 */ { t: "code", lang: "python", title: "Ids back to text (executed)", code: `print(seq[0].tolist()); print(repr(tok.decode(seq[0])))`,
      out: `[464, 3139, 286, 4881, 318, 262, 3139, 286, 262, 4141, 2066]
'The capital of France is the capital of the French Republic'` } /* end program:11 */,

    { t: "table",
      head: ["Stage", "Shape", "Why"],
      rows: [
        ["input text", "'The capital of France is'", "24 characters"],
        ["input_ids", "(1, 5)", "Byte-level BPE, no special tokens"],
        ["token embeddings", "(1, 5, 768)", "Lookup in a (50257, 768) table"],
        ["+ positional", "(1, 5, 768)", "Added, not concatenated"],
        ["Q, K, V per block", "(1, 12, 5, 64)", "12 heads × 64 dims = 768"],
        ["attention scores", "(1, 12, 5, 5)", "Square in sequence length, causally masked"],
        ["attention output", "(1, 5, 768)", "Heads concatenated and projected"],
        ["after 12 blocks", "(1, 5, 768)", "Shape preserved — that is what lets it stack"],
        ["final LayerNorm", "(1, 5, 768)", "RMS 50.96 → 6.83 (9.65 → 7.51 without the first token)"],
        ["logits", "(1, 5, 50257)", "Tied to the embedding matrix"],
        ["last position only", "(50257,)", "The only position that saw the whole prompt"],
        ["sampled token", "(1,)", "Appended, and the loop repeats"]
      ] },

    { t: "code", lang: "python", title: "The three lines this whole lesson traced",
      code: 'from transformers import AutoTokenizer, AutoModelForCausalLM\n\ntok = AutoTokenizer.from_pretrained("gpt2")\nmodel = AutoModelForCausalLM.from_pretrained("gpt2", attn_implementation="eager")\n\nout = model(**tok("The capital of France is", return_tensors="pt"),\n            output_hidden_states=True, output_attentions=True)\n\nout.logits.shape          # (1, 5, 50257)\nlen(out.hidden_states)    # 13 - the embedding output plus 12 layers\nlen(out.attentions)       # 12, each (1, 12, 5, 5)',
      caption: "`AutoModelForCausalLM` adds the LM head; `AutoModel` would return only `last_hidden_state`." },
    { t: "p", text: "The two `output_*` flags are what made §03 possible, and they are off by default for a reason: **`output_hidden_states=True` returns 13 tensors and `output_attentions=True` returns 12 more, so a long sequence materialises every attention matrix at once** — which is exactly the `O(n²)` memory FlashAttention exists to avoid. Useful for inspection, and not something to leave on in a serving path." },
    { t: "exercise", kind: "Challenge", title: "Trace your own prompt", difficulty: "core", minutes: 35,
      requirements: [
        "Push a prompt through a model with `output_hidden_states=True` and plot residual-stream RMS against layer depth.",
        "Find the layer where RMS grows fastest, and check what the final LayerNorm reduces it to.",
        "Print the top-10 next tokens for a factual prompt and check whether the model actually prefers the right answer.",
        "For the same distribution, compute how many tokens top-k 50 and top-p 0.9 each keep. Repeat on a prompt the model is confident about.",
        "Generate with greedy, beam and nucleus sampling and count repeated n-grams in each."
      ],
      hint: "With `output_hidden_states=True`, GPT-2 returns 13 tensors: the embedding output, then each block's output, and the last one already has `ln_f` applied. Run the final block yourself on `hidden_states[-2]` to see the stream before normalisation.",
      solution: {
        lang: "python", title: "trace_prompt.py",
        code: `import os, collections
import torch
from transformers import GPT2LMHeadModel, GPT2TokenizerFast
tok = GPT2TokenizerFast.from_pretrained("gpt2"); lm = GPT2LMHeadModel.from_pretrained("gpt2").eval()

def trace(prompt):
    ids = tok(prompt, return_tensors="pt")["input_ids"]
    with torch.no_grad(): out = lm(ids, output_hidden_states=True)
    return ids, out

# 1-2. Residual-stream RMS by layer at the last position, and what ln_f does to it.
ids, out = trace("The capital of France is")
rms = [h[0, -1].pow(2).mean().sqrt().item() for h in out.hidden_states]
print("layer RMS: " + "  ".join(f"{i}:{r:.1f}" for i, r in enumerate(rms)))
jumps = [rms[i + 1] / rms[i] for i in range(len(rms) - 1)]
i = max(range(len(jumps)), key=jumps.__getitem__)
print(f"fastest growth: layer {i} -> {i + 1} ({jumps[i]:.1f}x)")
# hidden_states[-1] already has ln_f applied in HF's GPT-2; recompute the pre-norm stream for comparison.
with torch.no_grad():
    res = lm.transformer.h[-1](out.hidden_states[-2])
    last = (res[0] if isinstance(res, tuple) else res)[0, -1]
    normed = lm.transformer.ln_f(last)
print(f"last block output RMS {last.pow(2).mean().sqrt():.2f} -> after ln_f {normed.pow(2).mean().sqrt():.2f}")

# 3. Does it prefer the right answer?
p = out.logits[0, -1].softmax(-1); top = p.topk(10)
print("\\ntop-10:", [(tok.decode(i), round(v.item(), 3)) for v, i in zip(top.values, top.indices)])
print(f"P(' Paris') = {p[tok.encode(' Paris')[0]]:.4f}, rank {int((p > p[tok.encode(' Paris')[0]]).sum()) + 1}")

# 4. How many tokens top-k 50 and top-p 0.9 keep, on an uncertain and a confident prompt.
for prompt in ("The capital of France is", "The United States of"):
    _, o = trace(prompt); q = o.logits[0, -1].softmax(-1).sort(descending=True).values
    keep_p = int((q.cumsum(0) < 0.9).sum()) + 1
    print(f"{prompt!r:28} top-k keeps 50, top-p 0.9 keeps {keep_p}; top-1 prob {q[0]:.3f}")

# 5. Repeated 4-grams under greedy, beam and nucleus decoding.
def repeats(t):
    w = t.split(); grams = collections.Counter(tuple(w[i:i + 4]) for i in range(len(w) - 3))
    return sum(c - 1 for c in grams.values() if c > 1)
start = tok("The city council met on Tuesday to discuss", return_tensors="pt")["input_ids"]
torch.manual_seed(0)
for name, kw in (("greedy", dict(do_sample=False)), ("beam 5", dict(num_beams=5, do_sample=False)),
                 ("nucleus p=0.9", dict(do_sample=True, top_p=0.9, top_k=0))):
    with torch.no_grad(): g = lm.generate(start, max_new_tokens=120, pad_token_id=50256, **kw)
    text = tok.decode(g[0, start.shape[1]:])
    print(f"\\n{name:14} repeated 4-grams: {repeats(text):3}   {text[:90]!r}")
`,
        out: `layer RMS: 0:0.2  1:2.0  2:2.0  3:2.1  4:2.3  5:2.6  6:2.7  7:3.1  8:3.6  9:4.6  10:6.0  11:10.5  12:9.2
fastest growth: layer 0 -> 1 (11.4x)
last block output RMS 15.50 -> after ln_f 9.21

top-10: [(' the', 0.085), (' now', 0.048), (' a', 0.046), (' France', 0.032), (' Paris', 0.032), (' in', 0.027), (' also', 0.026), (' not', 0.024), (' home', 0.023), (' still', 0.016)]
P(' Paris') = 0.0322, rank 5
'The capital of France is'   top-k keeps 50, top-p 0.9 keeps 1503; top-1 prob 0.085
'The United States of'       top-k keeps 50, top-p 0.9 keeps 1; top-1 prob 0.966

greedy         repeated 4-grams:  42   ' the issue.\\n\\nThe council voted to approve a $1.5 million bond for the project, which will '

beam 5         repeated 4-grams:  69   ' the issue.\\n\\n"I think it\\'s important for us to have a conversation about this issue," said'

nucleus p=0.9  repeated 4-grams:   0   ' a new pilot project that would use park land at Fort Wayne State University to replace a '`,
        notes: [
          { t: "p", text: "At the last position the residual stream grew from RMS 0.2 after embedding to 15.5 after the final block. The biggest jump was through block 1 (11×), and growth sped up again in the last three blocks. `ln_f` brought it back to 9.2, a scale the tied output head can use." },
          { t: "p", text: "GPT-2 small does not prefer the right answer. ' Paris' ranked fifth at 0.032, behind ' the', ' now', ' a' and ' France'. The prompt is ambiguous as a continuation: 'is the most…' and 'is now…' are both natural English. Asking 'does it know the capital' and 'what does it predict next' are different questions." },
          { t: "p", text: "How many candidates the two truncation methods keep depends heavily on the prompt. On the uncertain prompt, top-p 0.9 kept 1,503 tokens, far more than top-k's fixed 50. On 'The United States of' it kept 1, while top-k still kept 50. Top-p adapts to the model's confidence and top-k does not." },
          { t: "p", text: "Over 120 tokens, greedy decoding repeated 42 four-grams and beam search 69, because beam search picks the most probable continuation, and repetition is highly probable. Nucleus sampling repeated none. Beam search suits short, constrained outputs such as translation, not open-ended text." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: greedy decoding that never reached the answer",
      body: [
        { t: "p", text: "**Symptom.** A factual-completion feature using greedy decoding answered fluently and wrongly." },
        { t: "p", text: "**Mechanism.** The most likely first token led away from the answer, and greedy decoding committed to it. The correct token was ranked fifth at the first step." },
        { t: "p", text: "**Fix.** The feature scores candidate answers by their full sequence probability, and generation settings were chosen by evaluation on a factual set." }
      ] }
  ],

  takeaways: [
    "'The capital of France is' tokenises to 5 tokens with no special tokens added.",
    "For these tokens the positional embedding RMS (0.2176) was twice the token embedding RMS (0.1077) — GPT-2 applies no sqrt(d_model) scaling and does not need position to be quiet.",
    "The residual stream grows from layer to layer because Pre-LN never rescales it, but most of the average comes from one place: the first token's vector is enormous.",
    "Leave out the first token and the stream grows from RMS 0.20 to 9.65 before the final LayerNorm brings it to 7.51: always look per position, not only at the mean.",
    "Future attention weights were exactly 0.00e+00 across all 144 head-layer combinations.",
    "GPT-2's top token is ' the' at 0.0846 and ' Paris' is fifth at 0.0322, with entropy 5.9985 of a possible 10.8249.",
    "BERT answered the same question at 0.417 because a following full stop constrains the answer to one token; GPT-2's open continuation lets every fluent phrasing compete.",
    "A first token chosen at 0.0846 locked greedy decoding into a phrasing that reached 0.9271 confidence two steps later and could never produce Paris.",
    "On this flat distribution top-k 50 kept 55% of the mass while top-p 0.9 needed 1503 tokens — k is a fixed count, p adapts to shape.",
    "Greedy and beam both looped; beam repeated more, because likelihood-maximising decoding rewards repetition."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why did BERT answer 'paris' at 0.417 where GPT-2 gave it 0.0322 and ranked it fifth?",
      options: ["BERT is the larger of the two models", "BERT's mask is pinned to one token", "GPT-2 lacks the knowledge entirely", "The two use different tokenisers"],
      answer: 1,
      why: "It is a difference in the question, not in knowledge. 'The capital of France is [MASK].' admits only a city. 'The capital of France is' admits 'the capital of...', 'now...', 'a...' — all fluent English, all competing. GPT-2's entropy was 5.9985 of a possible 10.8249: genuinely uncertain about how to continue, not about the fact." },
    { stem: "The average RMS of GPT-2's residual stream was 50.96 at state 11, but only 9.65 without the first token. What does that tell you?",
      options: ["The final layer shrinks every activation", "One token's vector dwarfs all the others", "A numerical overflow occurred in layer 11", "Dropout was still active at evaluation"],
      answer: 1,
      why: "A mean over five tokens is dominated by a single enormous one. The other tokens grow too, about fifty times over the stack, because Pre-LN never normalises the residual path, but the size of the average comes from the first position, which many heads use as a place to park attention. Look at activations per position before quoting a mean." },
    { stem: "On this distribution, top-k 50 kept 55% of the mass while top-p 0.9 kept 1503 tokens. What does that show?",
      options: ["Top-p is always more permissive", "k is a fixed count; p a fixed mass", "The model was miscalibrated", "Top-k breaks on large vocabularies"],
      answer: 1,
      why: "On a flat distribution 50 tokens is severely restrictive; on a peaked one the same k would be absurdly permissive. Top-p truncates hard when the model is confident and stays open when it is not, which is why it is the better default — especially on exactly the distributions where the model genuinely does not know." },
    { stem: "Why did beam search repeat more than sampling?",
      options: ["A bug in the implementation", "Repetition is high-probability", "The beam width was too small", "Beam search ignores the prompt"],
      answer: 1,
      why: "Beam 4 produced 'the capital of France, and the capital of France is'. Lesson 3.4 measured the underlying fact directly: repeated tokens score the best perplexity of any text tested. Likelihood-maximising decoding therefore drifts toward loops, which is why chat models sample instead of beam-searching despite beam being better by log-probability." }
  ] },

  interview: { title: "Interview", sub: "End to end", questions: [
    { level: "Core", q: "Walk me through what happens when you send a prompt to an LLM.",
      strong: "Tokenise, embed with position, N blocks, final norm, logits, sample the last position, append, repeat.",
      answer: [{ t: "p", text: "The text is tokenised into subword ids — 'The capital of France is' becomes five tokens for GPT-2, with no special tokens since it's a causal model. Each id looks up a vector in the embedding table, positional embeddings are added, and that's the input to the stack. Then twelve identical blocks, each doing masked multi-head self-attention followed by a feed-forward network, with residual connections and pre-norm LayerNorms. The shape never changes — batch by sequence by d_model throughout — which is what lets the block repeat. After the last block a final LayerNorm, then a projection to vocabulary size giving logits at every position. For generation you take only the last position, because it's the only one that has attended to the whole prompt. Softmax it, apply your decoding strategy, sample a token, append it, and run the whole thing again. One number I find clarifying: I traced the residual stream's size through GPT-2. Leaving out the first token, its RMS grew from 0.20 at the embedding to 9.65 before the final LayerNorm, since Pre-LN never rescales the residual path. The first token is a special case: its vector is many times larger than the others, so a plain average over positions is misleading." }] },
    { level: "Core", q: "Explain temperature, top-k and top-p.",
      strong: "Temperature reshapes the distribution; top-k and top-p truncate it, by count and by mass respectively.",
      answer: [{ t: "p", text: "Temperature divides the logits before the softmax, so below 1 sharpens toward the argmax and above 1 flattens toward uniform. On a real distribution I traced, temperature 0.1 put 0.994 on the top token — effectively greedy — and temperature 2.0 dropped it to 0.005 with entropy near the uniform maximum. It changes how sharply the ranking is expressed, never the ranking itself. Top-k and top-p both truncate, and the difference between them is the whole point. Top-k keeps a fixed number of tokens regardless of shape. Top-p keeps the smallest set whose cumulative probability reaches p, so the count adapts. On the distribution I measured — a genuinely uncertain one — k equals 50 kept just 55% of the mass while p equals 0.9 needed 1503 tokens to reach 90%. Thirty times as many. On a peaked distribution the comparison inverts and k equals 50 would be absurdly permissive. That's why top-p is the better default: it truncates hard when the model is confident and stays open when it isn't. In practice you compose them — a temperature around 0.7 with top-p 0.9 is a common setting — and they're applied in that order, reshape then truncate." }] },
    { level: "Senior", q: "A model gives a wrong answer to a factual question. How do you diagnose it?",
      strong: "Look at the distribution, not the output — the answer may be present but outranked.",
      answer: [{ t: "p", text: "I'd look at the probability distribution rather than the generated string, because those tell you different things. I have a good example: GPT-2 asked to continue 'The capital of France is' generates 'the capital of the French Republic' and never says Paris. That looks like a knowledge failure. But inspecting the distribution, ' Paris' is there at 0.0322, fifth — the model has the fact, it just prefers fluent continuations like ' the', ' now' and ' a', each within a percentage point of each other. Entropy was 5.9985 of a possible 10.8249, so it's uncertain about phrasing, not about France. And the same knowledge scored 0.417 when BERT was asked with a trailing full stop, which constrains the answer to a single sentence-completing token. So the diagnosis has three branches. If the right answer is absent from the top of the distribution, it's a knowledge or retrieval problem and the fix is context, retrieval or fine-tuning. If it's present but outranked, it's a prompting or decoding problem — constrain the format, use few-shot examples, or restrict the output space. If it's ranked first but not generated, it's a decoding problem, and I'd check whether an early weak choice locked in a bad continuation, which is what happened here: a first token chosen at 0.0846 became unquestionable context, and two steps later the model was at 0.9271 confidence in a phrasing that could never reach the answer." }] }
  ] }
});
