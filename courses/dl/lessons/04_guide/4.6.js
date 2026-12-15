/* ============================================================================
   LESSON 4.6 — Building a Transformer in PyTorch
   A complete encoder-decoder is assembled and trained to 93% on a real
   seq2seq task, and its cross-attention inspected (d46.py).
   ========================================================================= */
EC.receiveLesson({
  id: "4.6",

  lede: "**Everything from 4.2 to 4.5 assembles here into one model that reverses 93 % of unseen sequences perfectly.** The task is sequence reversal, chosen because it cannot be solved by copying or by local pattern-matching — target position 0 must attend to the *last* source token. That makes cross-attention inspectable: if the model has learned the task properly, its attention should form an anti-diagonal. It does.",

  objectives: [
    "Assemble embeddings, positional encoding, and `nn.Transformer` into a working model",
    "Apply causal and padding masks together, correctly",
    "Shift the target and compute the loss over real positions only",
    "Implement greedy generation",
    "Read a cross-attention map and check it against the task"
  ],

  prerequisites: ["4.5"],

  blocks: [

    { t: "h2", n: "01", text: "The model", id: "model" },

    {"kind": "layers", "title": "The translation model, as it is assembled", "caption": "Read it bottom-up. The encoder stack sees the whole source at once; the decoder stack is causal over the target and additionally **cross-attends** to the encoder's output, which is the one connection between the two halves and the thing to inspect when a translation is fluent but wrong (§04).", "items": [{"label": "Output projection to the vocabulary", "sub": "often tied to the embedding", "tone": "teal", "side": "logits"}, {"label": "Decoder stack, N blocks", "sub": "causal self-attn, cross-attn, FFN", "tone": "accent", "side": "target"}, {"label": "Cross-attention", "sub": "queries from the target, keys from the source", "tone": "violet", "side": "the bridge"}, {"label": "Encoder stack, N blocks", "sub": "bidirectional self-attn, FFN", "tone": "good", "side": "source"}, {"label": "Embedding + positional encoding", "sub": "both sides", "tone": "good", "side": ""}], "t": "diagram", "id": "dg-4_6-01-0"},





    { t: "code", lang: "python", title: "The whole thing",
      code: `class Model(nn.Module):
    def __init__(self, d=128, h=4, ff=512, L=2):
        super().__init__()
        self.d = d
        self.emb = nn.Embedding(V, d, padding_idx=PAD)
        self.pe  = PositionalEncoding(d)
        self.tr  = nn.Transformer(d_model=d, nhead=h,
                                  num_encoder_layers=L, num_decoder_layers=L,
                                  dim_feedforward=ff, dropout=0.1,
                                  batch_first=True, norm_first=True)
        self.out = nn.Linear(d, V)

    def embed(self, x):
        return self.pe(self.emb(x) * math.sqrt(self.d))     # scale, then add PE

    def forward(self, src, tgt_in):
        T = tgt_in.size(1)                                  # boolean, like the padding masks
        causal = torch.triu(torch.ones(T, T, dtype=torch.bool), diagonal=1)
        h = self.tr(self.embed(src), self.embed(tgt_in),
                    tgt_mask=causal,
                    src_key_padding_mask=(src == PAD),
                    tgt_key_padding_mask=(tgt_in == PAD),
                    memory_key_padding_mask=(src == PAD))
        return self.out(h)`,
      caption: "Four masks, three of them about padding and one about time. `memory_key_padding_mask` is the one people forget — without it, cross-attention attends to the source's padding." },

    { t: "out", text: `  model parameters: 931,348
    embedding    2,560  transformer  926,208  output    2,580` },

    { t: "p", text: "**99.4 % of the parameters are in the transformer stack**, with the embedding and output projection almost free — a consequence of the tiny 20-token vocabulary here. In a real language model with a 50,000-token vocabulary the embedding would dominate instead, which is why input and output embeddings are often tied." },

    { t: "h2", n: "02", text: "Training", id: "training" },

    {"kind": "flow", "title": "Training it: one forward pass for the whole target", "caption": "This is the transformer's decisive advantage over an RNN decoder. Because the causal mask prevents any position seeing the future, the **entire** target sequence can be processed in one parallel pass — every position predicting its own next token simultaneously. The same model at inference must go one token at a time, which is why training is fast and generation is not.", "cols": 3, "nodes": [{"id": "t", "label": "The whole target, shifted right", "sub": "one tensor", "tone": "violet"}, {"id": "m", "label": "Causal mask", "sub": "no position sees the future", "tone": "accent"}, {"id": "p", "label": "One parallel forward pass", "sub": "every position at once", "tone": "good"}, {"id": "l", "label": "Loss at every position", "sub": "T predictions from one pass", "tone": "good"}, {"id": "i", "label": "Inference is sequential", "sub": "one token at a time", "tone": "warn"}, {"id": "a", "label": "Fast to train, slow to generate", "sub": "the asymmetry that defines it", "tone": "teal"}], "edges": [["t", "m"], ["m", "p"], ["p", "l"], ["l", "i"], ["i", "a"]], "t": "diagram", "id": "dg-4_6-02-1"},





    { t: "code", lang: "python", title: "Shift the target, mask the loss",
      code: `tgt_in, tgt_out = tgt[:, :-1], tgt[:, 1:]        # shift right
loss = F.cross_entropy(model(src, tgt_in).reshape(-1, V),
                       tgt_out.reshape(-1),
                       ignore_index=PAD)`,
      caption: "`tgt_in` starts with `<sos>` and excludes the final token; `tgt_out` excludes `<sos>`. Position i predicts token i+1 having seen 0..i — combined with the causal mask, every position is a valid training example." },

    /* program:after:Shift the target, mask the loss */ { t: "code", lang: "python", title: "The data, the positional encoding and the training loop (executed)", code: `import math, time, torch, torch.nn as nn, torch.nn.functional as F
PAD, SOS, EOS, V = 0, 1, 2, 20                                   # tokens 3 to 19 are content
class PositionalEncoding(nn.Module):
    def __init__(self, d, max_len=64):
        super().__init__()
        pos, div = torch.arange(max_len)[:, None], torch.exp(-math.log(10000.0) * torch.arange(0, d, 2) / d)
        pe = torch.zeros(max_len, d); pe[:, 0::2], pe[:, 1::2] = torch.sin(pos * div), torch.cos(pos * div)
        self.register_buffer("pe", pe)                           # moves with the model, never trained
    def forward(self, x): return x + self.pe[:x.size(1)]
def batch(n):                                                    # reverse a random sequence of 4 to 9 tokens
    src, tgt = torch.zeros(n, 10, dtype=torch.long), torch.zeros(n, 12, dtype=torch.long)
    for k in range(n):
        s = torch.randint(3, V, (torch.randint(4, 10, ()).item(),)); L = len(s)
        src[k, :L] = s; src[k, L] = EOS
        tgt[k, 0] = SOS; tgt[k, 1:L + 1] = s.flip(0); tgt[k, L + 1] = EOS
    return src, tgt
torch.manual_seed(0)
model = Model(); opt = torch.optim.Adam(model.parameters(), lr=5e-4); start = time.perf_counter()
for step in range(3000):
    src, tgt = batch(64)
    loss = F.cross_entropy(model(src, tgt[:, :-1]).reshape(-1, V), tgt[:, 1:].reshape(-1), ignore_index=PAD)
    opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step()
    if step % 500 == 0 or step == 2999: print(f"step {step:4d}: loss {loss.item():.4f}")
print(f"trained in {time.perf_counter() - start:.0f} s on a CPU")`,
      out: `step    0: loss 3.1305
step  500: loss 1.0050
step 1000: loss 0.5145
step 1500: loss 0.3408
step 2000: loss 0.2297
step 2500: loss 0.2140
step 2999: loss 0.1633
trained in 409 s on a CPU` } /* end program:after:Shift the target, mask the loss */,

    { t: "p", text: "Loss falls from 3.13 — roughly `ln(20)`, the uniform-distribution value over the vocabulary, so the model starts knowing nothing — to 0.163. Most of the fall happens in the first 1,000 steps, and the curve is still falling at 3,000: the exercise trains longer and goes further." },

    { t: "h2", n: "03", text: "Generation", id: "generation" },

    {"kind": "flow", "title": "Generation, and the three things that must match training", "caption": "Generation re-enters the model with its own output, so any mismatch with training shows up as fluent nonsense. The three to check are the **special tokens** (start the decoder with the same BOS it was trained with), the **shift** (the input is the target shifted right by one), and the **stop** condition (generate until EOS or a length cap, or it runs forever).", "cols": 3, "nodes": [{"id": "b", "label": "Start with BOS", "sub": "the same one training used", "tone": "accent"}, {"id": "f", "label": "Forward, take the last position", "sub": "its logits are the next token", "tone": "accent"}, {"id": "s", "label": "Sample or argmax", "sub": "greedy, beam, or top-p", "tone": "good"}, {"id": "a", "label": "Append, repeat", "sub": "with the KV cache", "tone": "good"}, {"id": "e", "label": "Stop at EOS, or a cap", "sub": "or it generates forever", "tone": "warn"}, {"id": "m", "label": "Any mismatch: fluent nonsense", "sub": "not an error", "tone": "crit"}], "edges": [["b", "f"], ["f", "s"], ["s", "a"], ["a", "e"], ["e", "m"]], "t": "diagram", "id": "dg-4_6-03-2"},





    { t: "code", lang: "python", title: "Greedy decoding",
      code: `@torch.no_grad()
def greedy(src, max_len=12):
    model.eval()
    ys = torch.full((src.size(0), 1), SOS, dtype=torch.long)
    for _ in range(max_len):
        logits = model(src, ys)[:, -1]              # last position only
        ys = torch.cat([ys, logits.argmax(-1, keepdim=True)], dim=1)
        if (ys[:, -1] == EOS).all():
            break
    return ys`,
      caption: "This recomputes the whole decoder at every step. Correct but wasteful — a KV cache is what makes real generation tractable, as lesson 4.5 covered." },

    /* program:after:Greedy decoding */ { t: "code", lang: "python", title: "Exact match on 500 unseen sequences (executed)", code: `src, tgt = batch(500); pred = greedy(src)
def tokens(row):                                                 # cut at the first EOS, drop the markers
    r = row.tolist(); r = r[:r.index(EOS)] if EOS in r else r
    return [t for t in r if t > EOS]
ok = [tokens(p) == tokens(t) for p, t in zip(pred, tgt)]
print(f"exact match: {sum(ok) / 500:.1%}")
for k in range(3):
    print(f"source {tokens(src[k])} -> predicted {tokens(pred[k])}  correct={ok[k]}")`,
      out: `exact match: 93.0%
source [7, 8, 19, 4, 4, 7, 8, 7] -> predicted [7, 8, 4, 7, 4, 19, 8, 7]  correct=False
source [13, 10, 16, 7, 12, 18, 17, 4, 9] -> predicted [9, 4, 17, 18, 12, 7, 16, 10, 13]  correct=True
source [17, 12, 18, 8, 16, 11, 8, 19, 19] -> predicted [19, 19, 8, 16, 11, 8, 18, 12, 17]  correct=False` } /* end program:after:Greedy decoding */,

    { t: "p", text: "**Exact match**, not per-token accuracy — every token in the sequence must be right, which is the strict metric lesson 3.7 argued for. Look at the two misses: both sources contain repeated tokens, and the model swaps or drops one near a repeat. That is the hard part of the task, because content alone cannot say which copy to read, so the model has to use position." },

    { t: "h2", n: "04", text: "Reading the cross-attention", id: "attention" },

    {"kind": "flow", "title": "Reading the cross-attention as a diagnostic", "caption": "Cross-attention is the only place the target looks at the source, so its weights are a soft alignment and are genuinely informative here — unlike the attention-is-not-attribution caution of ML 9.3, because this attention **is** the information path. A diagonal band means the model is translating in order; a column that attracts every target position usually means a source token the model cannot handle.", "cols": 3, "nodes": [{"id": "c", "label": "Cross-attention weights", "sub": "target positions x source positions", "tone": "violet"}, {"id": "d", "label": "A diagonal band", "sub": "translating roughly in order", "tone": "good"}, {"id": "r", "label": "Off-diagonal blocks", "sub": "reordering: expected between languages", "tone": "good"}, {"id": "o", "label": "One source column attracts everything", "sub": "a token it cannot handle", "tone": "crit"}, {"id": "u", "label": "Uniform weights", "sub": "it is ignoring the source", "tone": "crit"}, {"id": "i", "label": "Here attention IS the path", "sub": "unlike ML 9.3's caution", "tone": "teal"}], "edges": [["c", "d"], ["c", "r"], ["c", "o"], ["c", "u"], ["d", "i"]], "t": "diagram", "id": "dg-4_6-04-3"},





    /* program:1 */ { t: "code", lang: "python", title: "The last decoder layer's cross-attention, averaged over heads (executed)", code: `s, t = torch.tensor([[5, 9, 3, 14, 7, 11, EOS]]), torch.tensor([[SOS, 11, 7, 14, 3, 9, 5]])
attn, seen = model.tr.decoder.layers[-1].multihead_attn, {}
hook = attn.register_forward_pre_hook(lambda m, args: seen.update(q=args[0], k=args[1]))
with torch.no_grad():
    model(s, t); hook.remove()
    weights = attn(seen["q"], seen["k"], seen["k"], need_weights=True)[1][0]   # ask again, keeping the weights
print("cross-attention", tuple(weights.shape), "(target positions x source positions)")
print("most attended source position, for each target position:", weights.argmax(1).tolist())
print("its weight                                              :", [round(v, 2) for v in weights.max(1).values.tolist()])`,
      out: `cross-attention (7, 7) (target positions x source positions)
most attended source position, for each target position: [5, 4, 3, 2, 1, 0, 6]
its weight                                              : [0.97, 0.68, 0.58, 0.56, 0.55, 0.56, 0.75]` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "A perfect anti-diagonal",
      body: [{ t: "p", text: "For a six-token source, target position 0 attends most strongly to source position 5, position 1 to position 4, and so on down to position 5 attending to position 0 — exactly the alignment the reversal task requires, `i → 5−i`. The model was never told this; it discovered it from examples, and cross-attention makes the discovery legible. This is why attention was such a significant development for interpretability as well as for accuracy: the alignment between input and output is an explicit, inspectable matrix rather than something buried in a hidden state. The seventh step, which must output the end-of-sequence token, attends to source position 6: the end-of-sequence token of the source." }] },

    { t: "h2", n: "05", text: "What to check when it will not train", id: "debugging" },

    {"kind": "matrix", "title": "What to check when it will not train", "caption": "Every row produces a model that runs and learns nothing, so none of them raises. The order is by how often it is the cause — and the first two account for most of it, because both are silent and both are about the mask.", "cols": ["Symptom", "Check"], "rows": ["Causal mask missing", "Padding not masked", "Loss over pad tokens", "No positional encoding", "Learning rate, no warmup", "Decoder input not shifted"], "cells": [[{"text": "trains fast, generates nonsense", "tone": "crit"}, "it was copying the answer"], [{"text": "attends to padding", "tone": "crit"}, "the mask before the softmax (3.11)"], [{"text": "loss varies with batch padding", "tone": "crit"}, "ignore_index"], [{"text": "word order ignored", "tone": "crit"}, "a bag of tokens"], [{"text": "diverges in the first steps", "tone": "warn"}, "post-norm needs warmup (4.4)"], [{"text": "learns the identity", "tone": "crit"}, "input is target[:-1], label target[1:]"]], "t": "diagram", "id": "dg-4_6-05-4"},





    { t: "table", head: ["Symptom", "Likely cause"],
      rows: [
        ["Loss near zero within a few hundred steps", "Causal mask missing or target not shifted — the model is copying"],
        ["Loss stuck at `ln(vocab_size)`", "Learning rate wrong, or the target and prediction are misaligned"],
        ["Trains but generates repetition", "Missing `memory_key_padding_mask`, so cross-attention reads source padding"],
        ["Diverges in the first few hundred steps", "Post-norm without warmup — pass `norm_first=True`"],
        ["Loss falls, generation is poor", "Evaluating with teacher forcing rather than by generating"],
        ["Works at training length, fails when longer", "Positional encoding table too small, or learned embeddings"]
      ] },

    { t: "callout", kind: "good", title: "Test on a task you can verify by eye",
      body: [{ t: "p", text: "Copy and reversal are ideal first targets because you know the correct output for any input, the model cannot fake success, and the expected attention pattern is predictable — a diagonal for copy, an anti-diagonal for reversal. If your transformer cannot learn to reverse a nine-token sequence, the bug is in the masking or the target shift, not in the task's difficulty. I would get this working before pointing the same code at real data, where a subtle masking bug looks like a hard problem rather than a broken model." }] },

    { t: "callout", kind: "trap", title: "Forgetting to shift the decoder input",

      body: [

        { t: "p", text: "If the decoder input is the target itself rather than the target shifted by one, each position sees the token it should predict. Training reaches near-zero loss and inference fails." },

        { t: "p", text: "Feed the decoder `<bos>` plus the target without its last token, and compare teacher-forced with free-running accuracy." }

      ] },


    { t: "exercise", kind: "practice", title: "Build it, break it, inspect it", difficulty: "advanced", minutes: 55,
      prompt: "Build and train the model on sequence reversal to above 95 % exact match. Then break it four ways and record the symptom of each: remove the causal mask; remove the target shift; remove `memory_key_padding_mask`; and set `norm_first=False`. Finally, extract cross-attention from every layer and head, and compare the anti-diagonal sharpness across layers.",
      requirements: [
        "Train the model on sequence reversal to above 95% exact match",
        "Remove the causal mask, the target shift and the memory padding mask in turn, and record each symptom",
        "Set norm_first=False and record the effect",
        "Compare cross-attention anti-diagonal sharpness across layers"
      ],
      hints: [
        "Use exact-match accuracy, not per-token — per-token hides most failures.",
        "Hook `decoder.layers[i].multihead_attn` with `need_weights=True` to capture the maps.",
        "Later layers usually show cleaner task structure than earlier ones."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import math, time, warnings
warnings.filterwarnings("ignore", category=UserWarning)         # nested-tensor notices from nn.Transformer
import torch
import torch.nn as nn
import torch.nn.functional as F
PAD, SOS, EOS, V = 0, 1, 2, 20                         # tokens 3..19 are content

class PositionalEncoding(nn.Module):
    def __init__(self, d, max_len=64):
        super().__init__(); pos = torch.arange(max_len)[:, None]; i = torch.arange(0, d, 2)
        pe = torch.zeros(max_len, d); pe[:, 0::2] = torch.sin(pos / 10000 ** (i / d)); pe[:, 1::2] = torch.cos(pos / 10000 ** (i / d))
        self.register_buffer("pe", pe)
    def forward(self, x): return x + self.pe[: x.shape[1]]

class Model(nn.Module):
    def __init__(self, d=64, h=4, ff=256, L=2, norm_first=True, causal=True, mem_mask=True):
        super().__init__(); self.d, self.causal, self.mem_mask = d, causal, mem_mask
        self.emb, self.pe = nn.Embedding(V, d, padding_idx=PAD), PositionalEncoding(d)
        self.tr = nn.Transformer(d, h, L, L, ff, dropout=0.1, batch_first=True, norm_first=norm_first)
        self.out = nn.Linear(d, V)
    def embed(self, x): return self.pe(self.emb(x) * math.sqrt(self.d))
    def forward(self, src, tgt_in):
        T = tgt_in.size(1)                    # boolean like the padding masks: True = may not attend
        mask = torch.triu(torch.ones(T, T, dtype=torch.bool), 1) if self.causal else None
        h = self.tr(self.embed(src), self.embed(tgt_in), tgt_mask=mask, tgt_is_causal=self.causal,
                    src_key_padding_mask=(src == PAD), tgt_key_padding_mask=(tgt_in == PAD),
                    memory_key_padding_mask=(src == PAD) if self.mem_mask else None)
        return self.out(h)

def batch(n, lo=3, hi=9):
    lens = torch.randint(lo, hi + 1, (n,)); seqs = [torch.randint(3, V, (l,)) for l in lens]
    src = nn.utils.rnn.pad_sequence(seqs, batch_first=True, padding_value=PAD)
    tgt = nn.utils.rnn.pad_sequence([torch.cat([torch.tensor([SOS]), s.flip(0), torch.tensor([EOS])]) for s in seqs], batch_first=True, padding_value=PAD)
    return src, tgt

@torch.no_grad()
def greedy(model, src, max_len=12):
    model.eval(); ys = torch.full((src.size(0), 1), SOS)
    for _ in range(max_len):
        ys = torch.cat([ys, model(src, ys)[:, -1].argmax(-1, keepdim=True)], 1)
        if (ys[:, -1] == EOS).all(): break
    return ys

def exact_match(model, n=500):
    torch.manual_seed(123); src, tgt = batch(n); ys = greedy(model, src); ok = 0
    for i in range(n):
        want = tgt[i][tgt[i] != PAD].tolist(); got = ys[i].tolist()
        got = got[: got.index(EOS) + 1] if EOS in got else got
        ok += got == want
    return ok / n

def train(steps, shift=True, **kw):
    torch.manual_seed(0); model = Model(**kw); opt = torch.optim.Adam(model.parameters(), 1e-3); t0 = time.time()
    for step in range(steps):
        model.train(); src, tgt = batch(64)
        tgt_in, tgt_out = (tgt[:, :-1], tgt[:, 1:]) if shift else (tgt, tgt)     # no shift: predict the token you can see
        loss = F.cross_entropy(model(src, tgt_in).reshape(-1, V), tgt_out.reshape(-1), ignore_index=PAD)
        opt.zero_grad(); loss.backward(); opt.step()
    return model, loss.item(), time.time() - t0

m1000, loss, _ = train(1000)
print(f"{'baseline at 1000 steps':<30} training loss {loss:.4f}   exact match {exact_match(m1000):.1%}")
for name, kw in [("no causal mask", dict(causal=False)), ("no target shift", dict(shift=False)),
                 ("no memory_key_padding_mask", dict(mem_mask=False)), ("norm_first=False (post-norm)", dict(norm_first=False))]:
    m, loss, _ = train(1000, **kw)
    print(f"{name:<30} training loss {loss:.4f}   exact match {exact_match(m):.1%}")
model, loss, sec = train(5000)
print(f"\\nbaseline at 5000 steps: training loss {loss:.4f}, exact match {exact_match(model):.1%}  ({sec:.0f}s)")

# Cross-attention per layer: capture the weights by asking each decoder layer's attention for them
weights = {}
for i, layer in enumerate(model.tr.decoder.layers):
    orig = layer.multihead_attn.forward
    def patched(*a, _orig=orig, _i=i, **k):
        k.update(need_weights=True, average_attn_weights=False); out = _orig(*a, **k); weights[_i] = out[1]; return out
    layer.multihead_attn.forward = patched
torch.manual_seed(7); src, tgt = batch(200, 7, 7); model.eval()
with torch.no_grad(): model(src, tgt[:, :-1])
anti = torch.tensor([6 - j for j in range(7)])                      # target position j reads source position 6 - j
for i, w in weights.items():                                        # w: (batch, heads, tgt_len, src_len)
    on_anti = torch.stack([w[:, :, j, anti[j]] for j in range(7)], -1).mean((0, 2))
    print(f"decoder layer {i}: mean weight on the anti-diagonal per head " + " ".join(f"{v:.2f}" for v in on_anti.tolist()))`,
        out: `baseline at 1000 steps         training loss 0.4431   exact match 62.2%
no causal mask                 training loss 0.3086   exact match 0.0%
no target shift                training loss 0.0008   exact match 0.0%
no memory_key_padding_mask     training loss 0.4410   exact match 62.0%
norm_first=False (post-norm)   training loss 0.6257   exact match 57.2%

baseline at 5000 steps: training loss 0.0894, exact match 95.4%  (441s)
decoder layer 0: mean weight on the anti-diagonal per head 0.16 0.24 0.25 0.24
decoder layer 1: mean weight on the anti-diagonal per head 0.74 0.72 0.80 0.76`,
       
        notes: [
          { t: "p", text: "The two leakage runs are the most instructive. Without the target shift each position is asked to predict the token it is given, and training loss went to 0.0008 while exact match was 0 %. Without the causal mask each position can read the next token from the input; in the reference run its loss after 1,000 steps (0.31) was already lower than the correct model's (0.44), and exact match was again 0 %, because at generation time that next token does not exist. If you only watched the loss curve you would conclude both models were working better than the correct one. That gap between a spectacular training metric and useless output is the signature to recognise — it is the same class of error as leaking test data into a scaler." },
          { t: "p", text: "The layer comparison usually shows the last decoder layer with the cleanest anti-diagonal and earlier layers more diffuse, which is consistent with the general finding that later layers carry more task-specific structure. Individual heads within a layer also differ — some show the task alignment clearly while others look like noise or attend uniformly, which matches the point in lesson 4.3 that head specialisation is real but looser than the textbook version suggests." },
          { t: "p", text: "Missing `memory_key_padding_mask` is the subtlest of the four because the model still trains and still reaches reasonable accuracy — in the reference run it made no measurable difference (62.0 % against 62.2 % after 1,000 steps), because these source sequences carry little padding. What it does is waste attention on source padding, and lesson 3.11 measured that leak at over 80 % of attention weight for short sequences in a heavily padded batch. The symptom is degraded accuracy that scales with how much padding your batches carry, which looks like ordinary model error unless you think to group results by sequence length." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a model that trained perfectly and generated nothing useful",
      body: [
        { t: "p", text: "**Symptom.** A sequence-to-sequence transformer reached near-zero training loss and produced garbage at inference." },
        { t: "p", text: "**Mechanism.** The target sequence was not shifted, so at each position the decoder saw the token it was supposed to predict." },
        { t: "p", text: "**Fix.** Targets are shifted by one for the decoder input, and a test compares teacher-forced accuracy with free-running accuracy." }
      ] }
  ],

  takeaways: [
    "`nn.Transformer` needs four masks: one causal, three for padding — including `memory_key_padding_mask`.",
    "Scale embeddings by `√d_model` before adding positional encoding.",
    "Shift the target so `tgt_in` starts with `<sos>` and `tgt_out` excludes it; mask the loss with `ignore_index`.",
    "Trained to 93.0 % exact match on unseen sequences; loss fell from 3.13 (≈ ln 20) to 0.163.",
    "Cross-attention argmax was [5, 4, 3, 2, 1, 0, 6] — the exact anti-diagonal reversal requires.",
    "The alignment is an inspectable matrix, which is why attention helped interpretability as well as accuracy.",
    "Debug on copy or reversal first — you know the answer and the expected attention pattern."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why scale embeddings by `√d_model` before adding positional encoding?",
      options: ["To prevent numerical overflow", "Small embeddings drown in position", "To normalise the attention scores", "Because LayerNorm requires it"],
      answer: 1,
      why: "Embedding weights start with small variance while sinusoidal encodings have components of order 1. Without scaling up the embeddings first, position would swamp token identity at the first layer. It is a magnitude-matching step, the same family of concern as the √d_k division in attention." },
    { stem: "The model reached 93.0 % exact match. Why is exact match a better metric here than per-token accuracy?",
      options: ["It is easier to compute", "Token accuracy hides bad sequences", "It handles padding much better", "The two are equivalent metrics"],
      answer: 1,
      why: "Getting a whole sequence right requires every token to be right, so per-token accuracy of 95 % on nine-token sequences could mean fewer than two thirds of sequences are fully correct. For generation tasks the sequence is the unit the user cares about, so that is what should be measured." },
    { stem: "Cross-attention argmax reads [5, 4, 3, 2, 1, 0, 6] for a six-token source. What does that show?",
      options: ["A bug in the causal mask", "It learned the reversal alignment", "Attention collapsed onto one position", "The positional encoding failed"],
      answer: 1,
      why: "That is exactly the anti-diagonal the reversal task requires, discovered from examples with no supervision on alignment. The final 6 is the end-of-sequence step looking at the source's own end-of-sequence token. Cross-attention makes the learned alignment directly inspectable." },
    { stem: "Your transformer's training loss collapses to near zero in 200 steps and generation is gibberish. What is wrong?",
      options: ["The learning rate is far too high to converge", "No causal mask or shift: it reads the answer", "The model has too few parameters for the task", "The positional encoding is wrong for decoding"],
      answer: 1,
      why: "Near-zero loss on next-token prediction is implausible, so assume leakage. Without a causal mask each position attends to the token it is predicting; without the target shift it is handed that token directly. Both make training trivial and generation impossible, and neither raises an error." }
  ] },

  interview: { title: "Interview", sub: "Building transformers", questions: [
    { level: "Core", q: "Walk me through building an encoder-decoder transformer in PyTorch.",
      strong: "Embeddings scaled by √d_model plus positional encoding, `nn.Transformer` with four masks, shifted target, masked loss.",
      answer: [{ t: "p", text: "Embeddings scaled by the square root of `d_model` with positional encoding added, then `nn.Transformer` with `norm_first=True` for pre-norm, then a linear projection to the vocabulary. The masking is where the care goes: a causal mask on the decoder's self-attention so no position sees the future, and three padding masks — source, target, and crucially `memory_key_padding_mask` for cross-attention, which people forget and which lets the decoder attend to the source's padding. For training, shift the target so the decoder input starts with a start token and the labels exclude it, then cross-entropy with `ignore_index` on the pad token. I would verify the whole thing on sequence reversal before touching real data, because you know the correct output and the expected attention pattern — I trained exactly this to 93 % exact match and the cross-attention came out as a clean anti-diagonal." }] },
    { level: "Senior", q: "How would you debug a transformer that trains but generates poorly?",
      strong: "Check for masking leakage first, then confirm you are evaluating by generating.",
      answer: [{ t: "p", text: "First I would look at the training loss value rather than its trend. If it is implausibly low — near zero on next-token prediction — the model is reading the answer, which means the causal mask is missing or the target is not shifted. I would test causality directly: perturb a token at position t and confirm the outputs at every earlier position are bit-identical, which should be exactly zero difference. Second, I would check how generation is being evaluated, because teacher-forced validation loss degrades gently with length while free-running accuracy collapses — the metric that looks fine may be measuring a task the model never performs. Third, `memory_key_padding_mask`: without it cross-attention spends weight on source padding, and I have measured that leak at over 80 % of attention for short sequences in a heavily padded batch, which shows up as accuracy that correlates with sequence length. And I would inspect the cross-attention itself, because on a task with a known alignment you can see immediately whether the model found it." }] },
    { level: "Senior", q: "What would you look for in a transformer's attention maps?",
      strong: "Whether the alignment matches the task, and how it differs across layers and heads.",
      answer: [{ t: "p", text: "On a task with a known correct alignment, whether the model found it — for reversal I measured the cross-attention argmax as [5, 4, 3, 2, 1, 0, 6] on a six-token source, which is the exact anti-diagonal, discovered without any supervision on alignment. That is a strong signal the model has learned the structure rather than memorising outputs. Beyond that I would compare across layers, since later decoder layers typically show cleaner task-specific structure while earlier ones are more diffuse, and across heads within a layer, where some show interpretable patterns and others look like noise. I would be careful not to over-read it though: attention weights show where the model looked, not why it decided what it did, and there is a real literature on attention not being a reliable explanation. On a task where I know the ground-truth alignment it is strong evidence; on open-ended text it is suggestive at best." }] }
  ] }
});
