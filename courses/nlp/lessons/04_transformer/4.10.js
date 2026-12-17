/* ============================================================================
   LESSON 4.10 — Parameter Count
   ========================================================================= */
EC.receiveLesson({
  id: "4.10",

  lede: "**The GPT-2 total comes to 124,356,864 and the actual checkpoint holds 124,439,808 — a gap of exactly 82,944, which is precisely the bias vectors.** Predicting that number to the digit is the point of this lesson. If you can derive a model's parameter count from its configuration you can size a GPU before renting one, spot a misconfigured architecture from its total alone, and understand why doubling width costs four times as much as you might expect.",

  objectives: [
    "Derive a transformer's parameter count from its configuration",
    "Account for every term, including the biases and norms most formulas omit",
    "Apply and justify the `12·L·d²` rule of thumb",
    "Explain why width costs quadratically and depth only linearly",
    "Judge when the embedding matrix dominates the budget"
  ],

  prerequisites: ["4.9", "4.7"],

  blocks: [

    { t: "h2", n: "01", text: "GPT-2 small, term by term", id: "gpt2" },

    {"kind": "trace", "title": "Twelve blocks of 7,080,960, and the arithmetic reproduces exactly", "caption": "**The attention block is `4d²` — three projections plus the output — and the FFN is `2·d·d_ff`, which at `d_ff = 4d` is `8d²`. Twice the attention, as 4.6 established, and here it is in real numbers: 2,359,296 against 4,718,592.** Two LayerNorms add 3,072, which is 0.04% of the block. Then the embeddings: **38,597,376 for tokens and 786,432 for positions — the token embedding alone is nearly half of what the twelve blocks cost together.**", "left": "term", "codeW": 190, "vars": ["parameters", "formula"], "steps": [{"code": "W_Q, W_K, W_V (3 x 768^2)", "state": ["1,769,472", "3d^2"], "tone": "good"}, {"code": "W_O", "state": ["589,824", "d^2"], "changed": [0, 1], "tone": "good"}, {"code": "FFN (W1 + W2)", "state": ["4,718,592", "2 d d_ff = 8d^2"], "changed": [0, 1], "tone": "violet", "note": "2x attention"}, {"code": "per block, x 12", "state": ["7,080,960 -> 84,971,520", "-"], "changed": [0, 1], "tone": "good"}, {"code": "token + position embeddings", "state": ["38,597,376 + 786,432", "V d + L d", "-"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-4_10-01-0"},







    /* program:1 */ { t: "code", lang: "python", title: "GPT-2 small, from its configuration (executed)", code: `d, layers, d_ff, vocab, positions = 768, 12, 3072, 50257, 1024
attention, ffn, norms = 4 * d * d, 2 * d * d_ff, 2 * 2 * d
block = attention + ffn + norms
total = layers * block + vocab * d + positions * d + 2 * d
for name, n in (("attention, 4 x d x d", attention), ("feed-forward, 2 x d x d_ff", ffn), ("two LayerNorms", norms), ("one block", block),
                ("twelve blocks", layers * block), ("token embedding", vocab * d), ("position embedding", positions * d), ("final LayerNorm", 2 * d), ("total", total)):
    print(f"{name:27s} {n:>12,}")`,
      out: `attention, 4 x d x d           2,359,296
feed-forward, 2 x d x d_ff     4,718,592
two LayerNorms                     3,072
one block                      7,080,960
twelve blocks                 84,971,520
token embedding               38,597,376
position embedding               786,432
final LayerNorm                    1,536
total                        124,356,864` } /* end program:1 */,

    { t: "p", text: "Every line checks out exactly. Note that the attention block is `4·d²` — three projections plus the output — and the FFN is `2·d·d_ff`, which at `d_ff = 4d` is `8·d²`. Twice the attention, as lesson 4.6 established." },

    { t: "h2", n: "02", text: "Against the real checkpoint", id: "actual" },

    {"kind": "trace", "title": "The two MLP matrices are 45% of the model, and the largest single tensor is not a layer", "caption": "The checkpoint is **124,439,808 against the arithmetic's 124,356,864 — a difference of 82,944, which is the biases the formula omitted.** Then the breakdown: **`c_fc` and `c_proj` together hold 56.6M, 45% of the entire model, against attention's 28.3M. And the single largest tensor is `wte.weight` at 38.6M, which is not a computation layer at all — it is a lookup table.** **Where the parameters are is not where most of the explanation goes.**", "left": "tensor", "codeW": 190, "vars": ["parameters", "share of 124.4M"], "steps": [{"code": "wte.weight (token embedding)", "state": ["38,597,376", "31.0%"], "tone": "violet", "note": "a lookup table"}, {"code": "mlp.c_fc + mlp.c_proj", "state": ["56,623,104", "45.5%"], "changed": [0, 1], "tone": "violet"}, {"code": "attn.c_attn + attn.c_proj", "state": ["28,311,552", "22.8%"], "changed": [0, 1], "tone": "good"}, {"code": "wpe.weight (position)", "state": ["786,432", "0.6%"], "changed": [0, 1], "tone": "good"}, {"code": "all biases and LayerNorms", "state": ["~121,000", "0.1%"], "changed": [0, 1], "tone": "accent", "note": "the 82,944 gap"}], "t": "diagram", "id": "dg-4_10-02-1"},







    /* program:2 */ { t: "code", lang: "python", title: "Against the real model (executed)", code: `import torch
from transformers import GPT2Config, GPT2Model, LlamaConfig, LlamaForCausalLM
with torch.device("meta"): gpt2 = GPT2Model(GPT2Config())          # the shapes only: nothing is downloaded or allocated
real = sum(p.numel() for p in gpt2.parameters())
print(f"transformers {real:,}   arithmetic {total:,}   difference {real - total:,}")
print(f"biases: 12 x (3d + d + d_ff + d) = {12 * (4 * d + d_ff + d):,}")`,
      out: `transformers 124,439,808   arithmetic 124,356,864   difference 82,944
biases: 12 x (3d + d + d_ff + d) = 82,944` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "The gap is the biases, exactly",
      body: [{ t: "p", text: "Per block, attention carries `3d + d = 3,072` bias terms (one for the fused QKV projection, one for the output) and the FFN carries `d_ff + d = 3,840`. That is 6,912 per block, times 12 blocks, is **82,944** — the discrepancy to the unit. Most parameter formulas quote weights only, which is fine for the 0.07% it represents here, but it is worth knowing the omission is deliberate rather than an error. Some architectures remove biases entirely: LLaMA has none in its linear layers, which simplifies the arithmetic and costs nothing in quality." }] },

    /* program:3 */ { t: "code", lang: "python", title: "Every tensor, grouped and sorted (executed)", code: `import re
from collections import Counter
size = Counter()
for name, p in gpt2.named_parameters(): size[re.sub(r"h\\.\\d+\\.", "blocks.", name)] += p.numel()
for name, n in size.most_common(): print(f"{name:27s} {n:>12,}   {n / real:6.1%}")`,
      out: `wte.weight                    38,597,376    31.0%
blocks.mlp.c_fc.weight        28,311,552    22.8%
blocks.mlp.c_proj.weight      28,311,552    22.8%
blocks.attn.c_attn.weight     21,233,664    17.1%
blocks.attn.c_proj.weight      7,077,888     5.7%
wpe.weight                       786,432     0.6%
blocks.mlp.c_fc.bias              36,864     0.0%
blocks.attn.c_attn.bias           27,648     0.0%
blocks.ln_1.weight                 9,216     0.0%
blocks.ln_1.bias                   9,216     0.0%
blocks.attn.c_proj.bias            9,216     0.0%
blocks.ln_2.weight                 9,216     0.0%
blocks.ln_2.bias                   9,216     0.0%
blocks.mlp.c_proj.bias             9,216     0.0%
ln_f.weight                          768     0.0%
ln_f.bias                            768     0.0%` } /* end program:3 */,

    { t: "p", text: "The two MLP matrices together hold 56.6M — **45%** of the entire model — against attention's 28.3M. And the single largest tensor is the token embedding at 38.6M, which is not a computation layer at all. Where the parameters are is not where most of the explanation goes." },

    { t: "h2", n: "03", text: "The rule of thumb", id: "rule" },

    { t: "math", tex: "\\text{params}_{\\text{non-embedding}} \\approx 12 \\cdot L \\cdot d_{\\text{model}}^2" },

    /* program:4 */ { t: "code", lang: "python", title: "The rule of thumb (executed)", code: `rule, actual = 12 * layers * d ** 2, sum(p.numel() for n, p in gpt2.named_parameters() if n[0] in "hl")
print(f"12 x L x d^2 = {rule:,}   actual without embeddings {actual:,}   ratio {actual / rule:.4f}")`,
      out: `12 x L x d^2 = 84,934,656   actual without embeddings 85,056,000   ratio 1.0014` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "Accurate to 0.14%, and easy to derive",
      body: [{ t: "p", text: "The rule is not a fitted approximation, it is the exact leading term. Attention is `4d²` — `W_Q`, `W_K`, `W_V`, `W_O`, each `d × d`. The FFN with the standard `d_ff = 4d` is `d × 4d + 4d × d = 8d²`. Together `12d²` per layer, times `L` layers. Everything it omits — biases at `O(d)` and LayerNorms at `O(d)` — is one order smaller, which is why the ratio comes out at 1.0014. You can do this arithmetic in your head from a model card, and it is the fastest sanity check there is on a configuration." }] },

    { t: "diagram", kind: "matrix", title: "Where 12d² per layer comes from",
      caption: "Six weight matrices per block. Attention contributes four of d² each; the feed-forward network expands to 4d and back, contributing 4d² twice — so **two thirds of a transformer's parameters are in the MLP, not the attention**. The total is 12d² per layer, which is the number every scaling estimate starts from.",
      cols: ["Parameters", "Part"],
      rows: ["W_Q", "W_K", "W_V", "W_O", "W_1 (d → 4d)", "W_2 (4d → d)"],
      cells: [
        [{ text: "d²", tone: "accent" }, "attention"],
        [{ text: "d²", tone: "accent" }, "attention"],
        [{ text: "d²", tone: "accent" }, "attention"],
        [{ text: "d²", tone: "accent" }, "attention output"],
        [{ text: "4d²", tone: "violet" }, "feed-forward up"],
        [{ text: "4d²", tone: "violet" }, "feed-forward down"]
      ] },

    { t: "h2", n: "04", text: "Width costs quadratically, depth linearly", id: "scaling" },

    {"kind": "trace", "title": "Four changes, and only one of them is free", "caption": "**Doubling layers doubles the parameters — cheap capacity, at the risk of training instability at depth. Doubling width quadruples them, and also widens every activation and the KV cache**, which is the part a parameter count hides. Doubling `d_ff` alone is 1.67× of the block, **targeted FFN capacity, common in MoE designs.** And **doubling heads at fixed `d_model` changes nothing at all** — it is the reshape from 4.4.", "left": "change", "codeW": 180, "vars": ["parameter effect", "what it also costs"], "steps": [{"code": "double layers L", "state": ["2x", "instability at depth"], "tone": "good"}, {"code": "double width d_model", "state": ["4x", "every activation + the KV cache"], "changed": [0, 1], "tone": "crit"}, {"code": "double d_ff only", "state": ["1.67x of the block", "targeted - MoE designs"], "changed": [0, 1], "tone": "good"}, {"code": "double heads, d_model fixed", "state": ["no change", "nothing - it is a reshape"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-4_10-04-2"},







    { t: "callout", kind: "crit", title: "Doubling d_model quadruples the parameters per layer",
      body: [{ t: "p", text: "Because the count is `12·L·d²`, `d` enters squared and `L` only linearly. Double the depth and you double the parameters; double the width and you **quadruple** them. That asymmetry shapes every architecture decision downstream — it is why models grow deep faster than they grow wide, why width is usually chosen first and held, and why a seemingly modest change from `d_model = 4096` to `8192` is a four-times parameter increase per layer, not a doubling. It also drives the compute cost: attention and FFN FLOPs scale with `d²` too." }] },

    { t: "table",
      head: ["Change", "Parameter effect", "Typical use"],
      rows: [
        ["Double layers L", "2x", "Cheap capacity; risks training instability at depth"],
        ["Double width d_model", "4x", "Expensive; also widens every activation and the KV cache"],
        ["Double d_ff only", "1.67x of the block", "Targeted FFN capacity, common in MoE designs"],
        ["Double heads, d_model fixed", "No change", "A reshape — see lesson 4.4"]
      ] },

    { t: "h2", n: "05", text: "When embeddings dominate", id: "embeddings" },

    {"kind": "trace", "title": "Thirty-one percent of GPT-2 small is its token table, and two percent of Llama 2 7B", "caption": "**At small scale, vocabulary size is an architecture decision with real weight; at large scale it costs much less.** The share falls from **31.0% to 5.2% across the GPT-2 family and to 1.9% at Llama 2 7B.** That is why the vocabularies in 4.8 could grow over time: **shorter sequences on code and non-English text became worth a few percent of the parameters.** Llama 3's 6.5% is that decision, taken.", "left": "model", "codeW": 150, "vars": ["d_model", "12 L d^2", "token table share"], "steps": [{"code": "GPT-2 small", "state": ["768", "84.9M", "31.0%"], "tone": "crit"}, {"code": "GPT-2 medium", "state": ["1024", "302.0M", "14.5%"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "GPT-2 xl", "state": ["1600", "1.47B", "5.2%"], "changed": [0, 1, 2], "tone": "good"}, {"code": "Llama 2 7B (32k vocabulary)", "state": ["4096", "6.44B", "1.9%"], "changed": [0, 1, 2], "tone": "good"}, {"code": "Llama 3 8B (128k vocabulary)", "state": ["4096", "6.44B", "6.5%"], "changed": [2], "tone": "violet", "note": "four times the vocabulary"}], "t": "diagram", "id": "dg-4_10-05-3"},







    /* program:5 */ { t: "code", lang: "python", title: "Six models, counted exactly (executed)", code: `configs = {f"GPT-2 {n}": GPT2Config(n_embd=w, n_layer=l, n_head=h) for n, w, l, h in (("small", 768, 12, 12), ("medium", 1024, 24, 16), ("large", 1280, 36, 20), ("xl", 1600, 48, 25))}
configs["Llama 2 7B"] = LlamaConfig(hidden_size=4096, num_hidden_layers=32, intermediate_size=11008, vocab_size=32000)
configs["Llama 3 8B"] = LlamaConfig(hidden_size=4096, num_hidden_layers=32, intermediate_size=14336, num_key_value_heads=8, vocab_size=128256)
print("model          total           12 L d^2        embedding table   share of total")
for name, c in configs.items():
    with torch.device("meta"): m = (GPT2Model if "GPT" in name else LlamaForCausalLM)(c)
    n = sum(p.numel() for p in m.parameters()); emb = m.get_input_embeddings().weight.numel()
    print(f"{name:13s} {n:>13,}   {12 * c.num_hidden_layers * c.hidden_size ** 2:>13,}   {emb:>13,}   {emb / n:14.1%}")`,
      out: `model          total           12 L d^2        embedding table   share of total
GPT-2 small     124,439,808      84,934,656      38,597,376            31.0%
GPT-2 medium    354,823,168     301,989,888      51,463,168            14.5%
GPT-2 large     774,030,080     707,788,800      64,328,960             8.3%
GPT-2 xl      1,557,611,200   1,474,560,000      80,411,200             5.2%
Llama 2 7B    6,738,415,616   6,442,450,944     131,072,000             1.9%
Llama 3 8B    8,030,261,248   6,442,450,944     525,336,576             6.5%` } /* end program:5 */,

    { t: "callout", kind: "insight", title: "The share falls with scale — then LLaMA-3 reversed it",
      body: [{ t: "p", text: "The embedding table is **31.0%** of GPT-2 small and only **1.9%** of Llama 2 7B, because `vocab × d` grows linearly in width while the body grows quadratically. Then Llama 3 took the vocabulary from 32,000 to 128,256 at the *same* `d_model` and pushed the share back up to **6.5%**: 525M parameters for the embedding table. It was a deliberate trade, since a larger vocabulary means fewer tokens per sequence, which lesson 4.8 showed matters most for code and non-English text. Note also that GPT-2 **ties** its input embedding to its output projection and these two Llama models do **not**: they store a second matrix of the same size, so the vocabulary costs Llama 3 8B about 1.05 billion parameters, 13% of the model. Check `tie_word_embeddings` in the configuration rather than assuming." }] },

    { t: "p", text: "The practical consequence is that at small scale, decisions about vocabulary size are architecture decisions with real weight, while at large scale they are close to free. A 30k-vocabulary model and a 128k one differ by a third of GPT-2 small and by a rounding error at 70B." },

    { t: "h2", n: "06", text: "What the count does not tell you", id: "limits" },

    {"kind": "layers", "title": "Four things the count does not tell you, and the last one is the important one", "caption": "**Training memory is roughly 4× the parameter memory before activations — weights, gradients and two Adam moments — so a 7B model in fp16 is about 14GB of weights and around 56GB before you store a single activation.** Compute has a usable rule: **forward is about `2 × params` FLOPs per token and training about `6 × params`.** And the honest last row: **parameter count correlates with capability only within an architecture family, and even then data and training compute matter more.**", "items": [{"label": "Inference memory", "sub": "params x bytes, plus activations and the KV cache", "tone": "good", "side": "2B at fp16"}, {"label": "Training memory", "sub": "~4x params: weights, grads, two Adam moments", "tone": "crit", "side": "7B -> 56GB"}, {"label": "Compute", "sub": "~2x params FLOPs forward, ~6x for training", "tone": "good", "side": "per token"}, {"label": "The KV cache", "sub": "grows with batch and sequence - often dominates", "tone": "warn", "side": "long context"}, {"label": "Capability", "sub": "only within a family, and data matters more", "tone": "violet", "side": "the caveat"}], "t": "diagram", "id": "dg-4_10-06-4"},







    { t: "dl", items: [
      ["Memory at inference", "Parameters times bytes per parameter — 2 for fp16, 1 for int8 — plus activations and the KV cache, which grows with batch and sequence and often dominates at long context."],
      ["Memory at training", "Roughly 4x the parameter memory before activations: weights, gradients, and two Adam moments. A 7B model in fp16 is about 14GB of weights and around 56GB before you store a single activation."],
      ["Compute", "Forward FLOPs are roughly `2 × params` per token, backward about twice that, so training is near `6 × params` per token. That is the number to use for a training budget."],
      ["Capability", "Parameter count correlates with capability only within an architecture family, and even then data and training compute matter more. A well-trained 7B beats a badly-trained 70B routinely."]
    ] },

    { t: "callout", kind: "tradeoff", title: "Parameters are the wrong headline number",
      body: [{ t: "p", text: "Chinchilla's finding was that most large models of its era were substantially *under-trained* for their size — the compute would have been better spent on more tokens through a smaller model. Since then the trend has run toward smaller models trained far longer, because inference cost scales with parameters and is paid on every request forever, while training cost is paid once. So when you see a parameter count, the useful follow-up question is how many tokens it saw, not how big it is." }] },

    { t: "callout", kind: "trap", title: "Sizing hardware for the weights alone",

      body: [

        { t: "p", text: "Training memory includes gradients, optimiser state and activations, several times the weights. A GPU that holds the model may not hold its training." },

        { t: "p", text: "Estimate memory for every component from the parameter count before choosing hardware." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Predict before you measure", difficulty: "core", minutes: 30,
      requirements: [
        "Take a model card's configuration, compute 12·L·d² plus embeddings, then load the model and compare. Aim to be within 1%.",
        "Account for the residual exactly, as this lesson did for GPT-2's 82,944 biases.",
        "Compute the parameter count for the same budget spent on twice the depth against twice the width, and note the difference.",
        "Work out the embedding share for three models at different scales and find where it crosses 10%.",
        "Estimate training memory for a 7B model in fp16 with Adam, then check it against a real configuration."
      ],
      hint: "Count only the weight matrices for the prediction: 4d² for attention and 2·d·d_ff for the FFN, plus vocab × d and positions × d. Then sum the one-dimensional tensors separately; they are the biases and norm weights.",
      solution: {
        lang: "python", title: "predict_params.py",
        code: `import os
from transformers import AutoModel

def predict(L, d, vocab, pos, d_ff=None):
    d_ff = d_ff or 4 * d
    blocks = L * (4 * d * d + 2 * d * d_ff)
    return blocks, vocab * d + pos * d

# 1-2. Predict, load, account for the residual.
for name in ("bert-base-uncased", "gpt2", "distilbert-base-uncased"):
    m = AutoModel.from_pretrained(name); c = m.config
    L = getattr(c, "num_hidden_layers", None) or getattr(c, "n_layer", None) or c.n_layers
    d = getattr(c, "hidden_size", None) or getattr(c, "n_embd", None) or c.dim
    dff = getattr(c, "intermediate_size", None) or getattr(c, "n_inner", None) or getattr(c, "hidden_dim", None) or 4 * d
    pos = getattr(c, "max_position_embeddings", None) or c.n_positions
    blocks, emb = predict(L, d, c.vocab_size, pos, dff)
    actual = sum(p.numel() for p in m.parameters())
    resid = actual - blocks - emb
    print(f"{name:24} predicted {blocks + emb:>12,}  actual {actual:>12,}  ratio {actual / (blocks + emb):.4f}  residual {resid:,}")
    biases_norms = sum(p.numel() for n, p in m.named_parameters() if p.dim() == 1)
    print(f"{'':24} 1-D tensors (biases and norm weights): {biases_norms:,}; other residual: {resid - biases_norms:,}")

# 3. Twice the depth against twice the width for a 12-layer, 768-wide base.
L, d = 12, 768
print(f"\\nbase 12·L·d² = {12 * L * d * d:,}; 2x depth = {12 * 2 * L * d * d:,} (2x); 2x width = {12 * L * (2 * d) ** 2:,} (4x)")

# 4. Embedding share across scales (vocab 50,257).
for name, L, d in (("GPT-2 small", 12, 768), ("GPT-2 XL", 48, 1600), ("7B-class", 32, 4096), ("70B-class", 80, 8192)):
    blocks, emb = 12 * L * d * d, 50257 * d
    print(f"{name:12} embedding share {emb / (blocks + emb):6.1%}")

# 5. Training memory for 7B in mixed precision with Adam: fp16 weights and grads, fp32 master, two fp32 moments.
N = 7e9
print(f"\\n7B training state: weights {2 * N / 1e9:.0f} GB + grads {2 * N / 1e9:.0f} GB + fp32 master {4 * N / 1e9:.0f} GB "
      f"+ Adam m,v {8 * N / 1e9:.0f} GB = {16 * N / 1e9:.0f} GB before activations")
`,
        out: `bert-base-uncased        predicted  108,768,768  actual  109,482,240  ratio 1.0066  residual 713,472
                         1-D tensors (biases and norm weights): 122,112; other residual: 591,360
gpt2                     predicted  124,318,464  actual  124,439,808  ratio 1.0010  residual 121,344
                         1-D tensors (biases and norm weights): 121,344; other residual: 0
distilbert-base-uncased  predicted   66,301,440  actual   66,362,880  ratio 1.0009  residual 61,440
                         1-D tensors (biases and norm weights): 61,440; other residual: 0

base 12·L·d² = 84,934,656; 2x depth = 169,869,312 (2x); 2x width = 339,738,624 (4x)
GPT-2 small  embedding share  31.2%
GPT-2 XL     embedding share   5.2%
7B-class     embedding share   3.1%
70B-class    embedding share   0.6%

7B training state: weights 14 GB + grads 14 GB + fp32 master 28 GB + Adam m,v 56 GB = 112 GB before activations`,
        notes: [
          { t: "p", text: "All three predictions land within 1% (ratios 1.0066, 1.0010, 1.0009). For GPT-2 and DistilBERT the residual is exactly the one-dimensional tensors, biases and norm weights, with nothing left over. BERT has 591,360 more, which is precisely its pooler weight matrix (768 × 768 = 589,824) plus the two token-type embeddings (2 × 768 = 1,536); the pooler's bias is already among the one-dimensional tensors. Accounting for the residual to the parameter is what tells you the prediction is understood, not just close." },
          { t: "p", text: "Doubling depth doubles the parameter count; doubling width quadruples it, because every matrix is d × d. The embedding share falls from 31% at GPT-2 small to 0.6% at 70B scale, so it crosses 10% between GPT-2 small and XL. For small models the vocabulary is a large part of the budget." },
          { t: "p", text: "Mixed-precision Adam needs 16 bytes per parameter before activations: 2 for fp16 weights, 2 for gradients, 4 for the fp32 master copy, and 8 for Adam's two moments. A 7B model therefore needs 112 GB, which is why it does not train on one 80 GB GPU without sharding or 8-bit optimiser states." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a model that did not fit on the GPU it was bought for",
      body: [
        { t: "p", text: "**Symptom.** A team rented GPUs for fine-tuning and ran out of memory on the first step." },
        { t: "p", text: "**Mechanism.** They had sized for the weights only. Training also stores gradients and optimiser state, several times the weights' size." },
        { t: "p", text: "**Fix.** Memory is estimated from the parameter count for weights, gradients, optimiser state and activations before hardware is chosen." }
      ] }
  ],

  takeaways: [
    "The GPT-2 arithmetic is exact for weights: 124,356,864 against the checkpoint's 124,439,808.",
    "The 82,944 gap is precisely the bias vectors — 3,072 attention plus 3,840 FFN per block, times 12 blocks.",
    "Attention is 4d² per layer, the FFN with d_ff = 4d is 8d², so 12d² per layer in total.",
    "The 12·L·d² rule matched actual non-embedding parameters to a ratio of 1.0014 — it is the exact leading term, not a fit.",
    "The two MLP matrices hold 45% of GPT-2 small; the single largest tensor is the token embedding at 38.6M.",
    "Doubling depth doubles parameters; doubling width quadruples them, which is why models grow deep faster than wide.",
    "Head count does not change the parameter count at all — it is a reshape.",
    "The token table falls from 31.0% of GPT-2 small to 1.9% of Llama 2 7B, then rises to 6.5% in Llama 3 8B with its 128,256-word vocabulary. Both Llama models store a second, separate output matrix of the same size.",
    "Training memory is roughly 4x parameter memory before activations; training compute is about 6 × params per token.",
    "Parameter count is a poor headline — how many tokens a model saw usually matters more."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why did the total differ from the checkpoint by 82,944?",
      options: ["A rounding error in the arithmetic", "Biases were left out of the count", "The checkpoint stores optimiser state", "The vocabulary sizes differ"],
      answer: 1,
      why: "6,912 bias parameters per block times 12 blocks is exactly 82,944. Most parameter formulas quote weights only, which here is a 0.07% omission. Some architectures drop biases altogether — LLaMA has none in its linear layers — which makes the arithmetic exact." },
    { stem: "Where does the 12·L·d² rule come from?",
      options: ["An empirical fit to model sizes", "4d² attention plus 8d² FFN", "It counts the embedding matrix", "It approximates the LayerNorms"],
      answer: 1,
      why: "It is the exact leading term, not an approximation. Everything omitted — biases and LayerNorms, both O(d) — is one order smaller, which is why it matched actual non-embedding parameters at a ratio of 1.0014 for GPT-2 small." },
    { stem: "You double d_model. What happens to parameters per layer?",
      options: ["They double", "They quadruple", "They stay the same", "They grow by 12d"],
      answer: 1,
      why: "d enters squared and L only linearly. That asymmetry is why architectures tend to grow deeper faster than wider, and why moving d_model from 4096 to 8192 is a four-times increase per layer rather than a doubling. It widens every activation and the KV cache too." },
    { stem: "Why did LLaMA-3's embedding share rise to 6.5% when LLaMA-2's was 1.9%?",
      options: ["It is a larger model overall", "Same d_model, a 4× vocabulary", "It untied the embeddings", "It added positional embeddings"],
      answer: 1,
      why: "Embedding cost is vocab × d, so quadrupling the vocabulary at fixed width quadrupled that term to 525M while the body was unchanged. It was a deliberate trade — a larger vocabulary means fewer tokens per sequence, which matters a great deal for non-English text and context efficiency." }
  ] },

  interview: { title: "Interview", sub: "Model sizing", questions: [
    { level: "Core", q: "How do you estimate a transformer's parameter count from its config?",
      strong: "12·L·d² for the body, plus vocab × d for embeddings.",
      answer: [{ t: "p", text: "The body is 12 times layers times d_model squared. That's not a fitted approximation, it's the exact leading term: attention is four d-by-d projections for Q, K, V and the output, so 4d squared, and the feed-forward network with the standard d_ff of 4d is d by 4d plus 4d by d, so 8d squared. Twelve d squared per layer. Then add the embeddings, vocab times d_model, and positional embeddings if the model uses a learned table. I checked this on GPT-2 small: the rule gives 84,934,656 against an actual non-embedding count of 85,056,000, a ratio of 1.0014. Everything it omits is one order smaller — biases and LayerNorms are both O(d). If you want the exact figure you add those back: for GPT-2 the biases are 3,072 in attention and 3,840 in the FFN per block, which across 12 blocks is 82,944, and that accounts for the difference between the weights-only total of 124,356,864 and the checkpoint's 124,439,808 to the unit. Worth knowing that some architectures drop biases entirely — LLaMA has none in its linear layers — which makes the arithmetic clean." }] },
    { level: "Senior", q: "You have a fixed parameter budget. Deeper or wider?",
      strong: "Depth is cheaper per parameter, but the real constraints are the KV cache and training stability.",
      answer: [{ t: "p", text: "The arithmetic first: since the count is 12 L d squared, depth is linear and width is quadratic, so a fixed budget buys much more depth than width. Doubling d_model quadruples parameters per layer. But parameter count isn't the whole decision. Width has costs the parameter count hides — it widens every activation, so activation memory during training grows with it, and it widens the KV cache, which at long context and large batch is often the binding memory constraint at inference rather than the weights. Depth has its own costs: it's sequential, so it doesn't parallelise across layers and it adds latency per token in a way width doesn't, and deep stacks are harder to train, which is why Pre-LN and careful residual scaling matter more as you go deeper. Empirically the scaling-laws work found performance fairly insensitive to the aspect ratio across a broad middle range, so extreme choices in either direction are worse than something conventional. In practice I'd take the width from a similar published model at my scale, since that's a well-explored space, and spend any remaining budget on depth — and I'd hold back a lot of that budget for training tokens, because since Chinchilla the evidence is that most models are under-trained for their size, and inference cost is paid on every request forever while training is paid once." }] },
    { level: "Senior", q: "How much GPU memory do you need to train a 7B model?",
      strong: "About 4x the parameter memory before activations — roughly 56GB in fp16 with Adam.",
      answer: [{ t: "p", text: "Start from the weights: 7 billion parameters at 2 bytes in fp16 is about 14GB. Then gradients, same size, 14GB. Then the optimiser: Adam keeps two moments per parameter, and they're typically held in fp32 for stability, so that's another 56GB in the naive case, or 28GB if kept in fp16. Mixed-precision training usually also keeps an fp32 master copy of the weights, another 28GB. So depending on the exact recipe you're somewhere between 56 and 112GB before a single activation is stored — and activations are substantial, scaling with batch size, sequence length and depth, though gradient checkpointing trades compute to cut them dramatically. So a 7B model doesn't fit on a single 80GB card for full fine-tuning in most configurations. The ways out are the standard ones: ZeRO or FSDP to shard optimiser state, gradients and parameters across devices; gradient checkpointing for activations; and parameter-efficient methods like LoRA, which train a small number of low-rank adapters and leave the base weights frozen, dropping optimiser state to almost nothing. For compute rather than memory, the rule is about 6 FLOPs per parameter per token for training — 2 forward and roughly 4 backward — which is what I'd use to turn a token budget into a GPU-hour estimate." }] }
  ] }
});
