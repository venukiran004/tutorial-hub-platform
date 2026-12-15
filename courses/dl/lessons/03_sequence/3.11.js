/* ============================================================================
   LESSON 3.11 — Padding, Packing and Masking
   Packed-vs-padded h_n divergence, attention leakage onto padding, and loss
   masking all measured (d39.py).
   ========================================================================= */
EC.receiveLesson({
  id: "3.11",

  lede: "**Real sequences have different lengths; batched tensors do not.** Padding reconciles them, and then quietly corrupts everything downstream — the final hidden state is computed after steps of fake input, attention spends most of its weight on positions that do not exist, and the loss trains the model to predict `<pad>`. None of it raises an error. This lesson measures each failure and fixes it, and in one case **80 % of attention was landing on padding**.",

  objectives: [
    "Pad a batch and identify what breaks as a result",
    "Use `pack_padded_sequence` and show it changes the final hidden state",
    "Mask attention scores before the softmax and measure the leakage without it",
    "Exclude padded positions from the loss with `ignore_index`"
  ],

  prerequisites: ["3.10", "3.6"],

  blocks: [

    { t: "h2", n: "01", text: "Padding", id: "padding" },

    { t: "diagram", kind: "matrix", title: "A batch of three sequences, padded to a rectangle",
      caption: "Padding to the longest member is what makes a rectangular tensor possible, and the cost is visible here: **5 of 15 positions — a third — are fake**. The trap below is that those positions are not inert; an RNN keeps updating its hidden state across them unless it is told not to.",
      cols: ["Positions", "Real / padded"],
      rows: ["Sequence 1", "Sequence 2", "Sequence 3"],
      cells: [
        [{ text: "w₁ w₂ w₃ w₄ w₅", tone: "good" }, "5 real, 0 padded"],
        [{ text: "w₁ w₂ w₃ ▢ ▢", tone: "warn" }, "3 real, 2 padded"],
        [{ text: "w₁ w₂ ▢ ▢ ▢", tone: "crit" }, "2 real, 3 padded"]
      ] },

    { t: "callout", kind: "trap", title: "Padding is not free in an RNN",
      body: [{ t: "p", text: "It is tempting to assume that a zero vector fed to an RNN does nothing. It does not. `h_t = tanh(W_hh h_{t−1} + W_xh · 0 + b)` still applies `W_hh` and the bias, so the hidden state keeps evolving — it just evolves on the basis of nothing. After two padding steps, `h_n` for that sequence is the state two spurious updates past where the real sequence ended. This is why sorting a batch by length changes your results, and why two runs that differ only in batch composition can disagree." }] },

    { t: "callout", kind: "note", title: "Keras has no packing — it propagates a mask instead",
      body: [{ t: "p", text: "`Embedding(..., mask_zero=True)` marks index 0 as padding, or a `Masking(mask_value=0.0)` layer does the same for pre-computed features such as log-mel frames. Every mask-aware layer downstream then skips those timesteps and forwards the mask onward, so there is nothing to pack and nothing to unpack. It is less code and, for that reason, less visible: a layer that does not support masking drops it silently, and the symptom is exactly the one above — results that shift with how the batch happened to be padded." }] },

    { t: "h2", n: "02", text: "Packing", id: "packing" },

    {"kind": "flow", "title": "Packing is how the padding stops costing anything", "caption": "A packed sequence stores only the real timesteps plus the batch size at each step, so cuDNN simply stops computing a sequence once it ends — no wasted arithmetic and, crucially, **no spurious state updates**. The ordering requirement is the catch: pack wants the batch sorted by descending length unless `enforce_sorted=False`, and the returned `h_n` is already the correct final state per sequence, which is what makes it worth the ceremony.", "cols": 3, "nodes": [{"id": "p", "label": "A padded batch", "sub": "a third of it fake, here", "tone": "warn"}, {"id": "k", "label": "pack_padded_sequence", "sub": "real steps only, plus batch sizes", "tone": "accent"}, {"id": "r", "label": "The RNN stops per sequence", "sub": "no state update past the end", "tone": "good"}, {"id": "h", "label": "h_n is already correct", "sub": "the true final state, per sequence", "tone": "good"}, {"id": "u", "label": "pad_packed_sequence to go back", "sub": "if you need the padded shape", "tone": "accent"}, {"id": "s", "label": "Sort, or enforce_sorted=False", "sub": "the one piece of ceremony", "tone": "teal"}], "edges": [["p", "k"], ["k", "r"], ["r", "h"], ["h", "u"], ["u", "s"]], "t": "diagram", "id": "dg-3_11-02-0"},







    { t: "code", lang: "python", title: "pack, run, unpack",
      code: `from torch.nn.utils.rnn import pack_padded_sequence, pad_packed_sequence

packed = pack_padded_sequence(padded_input, lengths,
                              batch_first=True, enforce_sorted=False)
packed_output, (h_n, c_n) = lstm(packed)
output, output_lengths = pad_packed_sequence(packed_output, batch_first=True)`,
      caption: "`enforce_sorted=False` lets PyTorch sort and unsort internally. Older code sorts the batch by length manually — no longer necessary, and a common source of index-tracking bugs." },

    { t: "out", text: `  padded  h_n[0][1] (seq of true length 3): [0.2015, -0.1020, -0.1050]
  packed  h_n[0][1]                       : [0.1961, -0.1103, -0.1144]
  identical: False
  outputs agree at real positions: True` },

    { t: "p", text: "**The final hidden states genuinely differ.** The packed version's `h_n` is the state after the sequence's last *real* token; the padded version's is two zero-input steps later. The per-position outputs agree wherever real tokens exist — so if you only use `output`, padding is harmless. If you use `h_n`, as every many-to-one classifier does, it is wrong." },

    { t: "callout", kind: "insight", title: "Packing is a correctness fix before it is a speed fix",
      body: [{ t: "p", text: "Packing is usually introduced as an optimisation — skip the padded steps, save compute. The saving is real but modest. The correctness argument is the one that matters: without packing, `h_n` is not the summary of your sequence, and every classifier built on it is subtly wrong in a way proportional to how much padding each example carries. Short sequences in a batch with one long one are damaged most, which means the bug's severity depends on batch composition and will move around as you change batch size." }] },

    { t: "h2", n: "03", text: "Masking attention", id: "attention-mask" },

    {"kind": "flow", "title": "Masking attention: where the mask has to be applied", "caption": "The mask must be applied to the **scores, before the softmax**, by setting padded positions to −∞. Zeroing the weights afterwards does not work: softmax has already given the padding a positive share, so zeroing leaves the remaining weights summing to less than one and silently scales the context vector down. Two different masks are needed and are often confused — padding masks what does not exist, causal masks what has not happened yet.", "cols": 3, "nodes": [{"id": "s", "label": "Scores, before softmax", "sub": "set pad positions to -inf", "tone": "good"}, {"id": "e", "label": "exp(-inf) = 0", "sub": "and the rest still sum to 1", "tone": "good"}, {"id": "a", "label": "Zeroing after softmax", "sub": "the weights no longer sum to 1", "tone": "crit"}, {"id": "d", "label": "Context silently scaled down", "sub": "no error, wrong answer", "tone": "crit"}, {"id": "p", "label": "Padding mask", "sub": "what does not exist", "tone": "accent"}, {"id": "c", "label": "Causal mask", "sub": "what has not happened yet", "tone": "accent"}], "edges": [["s", "e"], ["a", "d"], ["e", "p"], ["p", "c"]], "t": "diagram", "id": "dg-3_11-03-1"},







    { t: "code", lang: "python", title: "Mask before the softmax, not after",
      code: `mask = torch.arange(max_len).expand(batch, max_len) < lengths.unsqueeze(1)
scores = scores.masked_fill(~mask.unsqueeze(1), float('-inf'))
weights = torch.softmax(scores, dim=-1)     # padded positions get exactly 0`,
      caption: "`-inf` before the softmax gives `exp(-inf) = 0`, so padded positions receive exactly zero weight and the remaining weights still sum to 1." },

    { t: "out", text: `  mask:
[[1 1 1 1 1]
 [1 1 1 0 0]
 [1 1 0 0 0]]

  row 2 (true length 2) weights unmasked: [0.058, 0.139, 0.586, 0.040, 0.178]
  row 2 masked                          : [0.295, 0.705, 0.0, 0.0, 0.0]
  masked weight on padding = 0.0; unmasked leaks 0.803 of attention onto padding` },

    { t: "callout", kind: "crit", title: "80.3 % of the attention went to positions that do not exist",
      body: [{ t: "p", text: "For a sequence of true length 2 in a batch padded to 5, the unmasked attention put **0.803 of its total weight on the three padding positions** — the context vector is over three-quarters noise. It is worse than it looks: padding embeddings are typically a single learned `<pad>` vector, so it is not even random noise but a consistent signal the model will learn to exploit, producing a model that appears to work and depends on an artefact of your batching. Masking after the softmax and renormalising is also wrong, incidentally — the padded positions have already absorbed probability mass that the real positions should have competed for." }] },

    { t: "h2", n: "04", text: "Masking the loss", id: "loss-mask" },

    {"kind": "flow", "title": "Masking the loss, and the reduction that quietly undoes it", "caption": "Even with a correct mask, `reduction='mean'` divides by the number of **elements** rather than the number of real tokens — so a batch that is one-third padding has its loss diluted by a third, and the dilution changes from batch to batch depending on composition. Use `ignore_index`, or sum and divide by the real token count yourself.", "cols": 3, "nodes": [{"id": "l", "label": "Per-token loss", "sub": "including the padding", "tone": "accent"}, {"id": "m", "label": "ignore_index=pad_id", "sub": "the clean fix", "tone": "good"}, {"id": "r", "label": "Or reduction='none'", "sub": "then mask it yourself", "tone": "good"}, {"id": "s", "label": "Sum, divide by real tokens", "sub": "not by the element count", "tone": "good"}, {"id": "d", "label": "reduction='mean' as-is", "sub": "divides by elements", "tone": "crit"}, {"id": "v", "label": "Loss varies with padding", "sub": "batch composition changes it", "tone": "crit"}], "edges": [["l", "m"], ["l", "r"], ["r", "s"], ["d", "v"]], "t": "diagram", "id": "dg-3_11-04-2"},







    /* program:1 */ { t: "code", lang: "python", title: "What padding does to the loss (executed)", code: `import torch, torch.nn.functional as F
torch.manual_seed(0)
lengths, V = torch.tensor([5, 3, 2]), 7
targets = torch.randint(1, V, (3, 5))
targets[torch.arange(5)[None] >= lengths[:, None]] = 0           # 0 is the padding token
logits = torch.randn(3, 5, V)
flat = logits.reshape(-1, V), targets.reshape(-1)
pad = (targets == 0).float().mean()
print(f"loss over all {targets.numel()} positions     : {F.cross_entropy(*flat):.4f}")
print(f"loss over the {int((targets != 0).sum())} real positions : {F.cross_entropy(*flat, ignore_index=0):.4f}")
print(f"share of positions that are padding: {pad:.0%}")`,
      out: `loss over all 15 positions     : 1.8521
loss over the 10 real positions : 1.8927
share of positions that are padding: 33%` } /* end program:1 */,

    { t: "code", lang: "python", title: "`ignore_index` is the clean way",
      code: `PAD = 0
loss = F.cross_entropy(logits.reshape(-1, V),
                       targets.reshape(-1),
                       ignore_index=PAD)`,
      caption: "`ignore_index` excludes those positions from both the numerator and the denominator, so the reported loss is a genuine per-real-token average." },

    { t: "p", text: "A third of the positions here are padding, so an unmasked loss spends a third of its gradient teaching the model to emit `<pad>` — which it will duly learn to do, including at inference where it should be generating content. The reported loss is also not comparable across batches, because it depends on how much padding each batch happens to contain." },

    { t: "table", head: ["Where padding leaks", "Symptom", "Fix"],
      rows: [
        ["RNN final state", "`h_n` computed past the real sequence end", "`pack_padded_sequence`"],
        ["Attention", "Context vector dominated by padding — 80 % measured", "`masked_fill(-inf)` before softmax"],
        ["Loss", "Model trained to predict `<pad>`; loss varies with batch composition", "`ignore_index=PAD`"],
        ["Pooling", "Mean over padded positions dilutes the average", "Sum over the mask, divide by true length"],
        ["Metrics", "Accuracy counts trivially correct pad predictions", "Compute over the mask only"]
      ] },

    { t: "exercise", kind: "practice", title: "Find every padding leak", difficulty: "intermediate", minutes: 35,
      prompt: "Build a batch with very unequal lengths — say 2, 5 and 30 — and trace padding through a full model. Compare `h_n` with and without packing. Compute attention weights with and without masking and record how much weight lands on padding for each sequence. Compute the loss with and without `ignore_index`. Then train a classifier both ways and compare accuracy, paying particular attention to whether the gap depends on how much padding a sequence carries.",
      requirements: [
        "Trace a batch with lengths 2, 5 and 30 through a model",
        "Compare h_n with and without packing",
        "Measure attention weight on padding with and without masking",
        "Compare the loss with and without ignore_index, and train a classifier both ways"
      ],
      hints: [
        "Make the length disparity extreme so the effects are unmistakable.",
        "Report attention leakage per sequence — it should scale with padding fraction.",
        "Group test accuracy by sequence length to see where the unmasked model fails."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import math
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.nn.utils.rnn import pack_padded_sequence, pad_sequence
torch.manual_seed(0)
PAD = 0

lengths = torch.tensor([2, 5, 30])
seqs = [torch.randint(1, 20, (n,)) for n in lengths]
x = pad_sequence(seqs, batch_first=True, padding_value=PAD)          # (3, 30)
emb, lstm = nn.Embedding(20, 16, padding_idx=PAD), nn.LSTM(16, 32, batch_first=True)

with torch.no_grad():
    _, (h_pad, _) = lstm(emb(x))
    _, (h_pack, _) = lstm(pack_padded_sequence(emb(x), lengths, batch_first=True, enforce_sorted=False))
    h_true = torch.stack([lstm(emb(s)[None])[1][0][0, 0] for s in seqs])
for i, n in enumerate(lengths.tolist()):
    print(f"length {n:>2}: |h_n(padded) - h_n(true)| = {(h_pad[0, i] - h_true[i]).abs().max():.3f}   "
          f"|h_n(packed) - h_n(true)| = {(h_pack[0, i] - h_true[i]).abs().max():.1e}")

q = torch.randn(3, 1, 32); k = torch.randn(3, 30, 32)
mask = torch.arange(30)[None] < lengths[:, None]                       # True on real tokens
scores = (q @ k.transpose(1, 2)).squeeze(1) / math.sqrt(32)
w_unmasked = scores.softmax(-1); w_masked = scores.masked_fill(~mask, float("-inf")).softmax(-1)
print()
for i, n in enumerate(lengths.tolist()):
    print(f"length {n:>2}: attention weight on padding  unmasked {w_unmasked[i][~mask[i]].sum():.1%}   masked {w_masked[i][~mask[i]].sum():.1%}")

logits = torch.randn(3, 30, 20); targets = x.clone()
print(f"\\nloss averaged over every position: {F.cross_entropy(logits.reshape(-1, 20), targets.reshape(-1)):.3f}"
      f"   with ignore_index=PAD: {F.cross_entropy(logits.reshape(-1, 20), targets.reshape(-1), ignore_index=PAD):.3f}"
      f"   (padding is {(~mask).float().mean():.0%} of positions)")

# Train a mean-pooling classifier both ways: pool over every position, or over real tokens only.
# An LSTM's final state can learn to ignore a consistent pad token (try it: it reaches 100% either way), so the leak
# that survives training is in pooling, where padding is part of the average. A bag-of-embeddings model shows it plainly.
class Clf(nn.Module):
    def __init__(self, careful):
        super().__init__(); self.careful = careful
        self.e = nn.Embedding(20, 32, padding_idx=PAD); self.o = nn.Linear(32, 2)
    def forward(self, x, lens):
        out = self.e(x)
        if not self.careful: return self.o(out.mean(1))                          # padding is averaged in
        m = (torch.arange(x.shape[1])[None] < lens[:, None]).float()[..., None]
        return self.o((out * m).sum(1) / m.sum(1))
def batch(n):
    lens = torch.randint(2, 41, (n,)); s = [torch.randint(1, 20, (l,)) for l in lens]
    y = torch.tensor([int((t == 7).any()) for t in s])
    return pad_sequence(s, batch_first=True, padding_value=PAD), lens, y
for careful in [False, True]:
    torch.manual_seed(0); m = Clf(careful); opt = torch.optim.Adam(m.parameters(), 3e-3)
    for _ in range(600):
        xb, lb, yb = batch(64); loss = F.cross_entropy(m(xb, lb), yb); opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad():                    # the SAME sequences, padded to 40 and to 120 (a batch with one long item)
        xb, lb, yb = batch(3000)
        wide = F.pad(xb, (0, 120 - xb.shape[1]), value=PAD)
        acc40 = (m(xb, lb).argmax(1) == yb).float().mean().item()
        acc120 = (m(wide, lb).argmax(1) == yb).float().mean().item()
    print(f"{'masked mean  ' if careful else 'unmasked mean'}: accuracy padded to 40 {acc40:.3f}   same sequences padded to 120 {acc120:.3f}")`,
        out: `length  2: |h_n(padded) - h_n(true)| = 0.233   |h_n(packed) - h_n(true)| = 3.0e-08
length  5: |h_n(padded) - h_n(true)| = 0.207   |h_n(packed) - h_n(true)| = 6.0e-08
length 30: |h_n(padded) - h_n(true)| = 0.000   |h_n(packed) - h_n(true)| = 6.0e-08

length  2: attention weight on padding  unmasked 94.3%   masked 0.0%
length  5: attention weight on padding  unmasked 90.8%   masked 0.0%
length 30: attention weight on padding  unmasked 0.0%   masked 0.0%

loss averaged over every position: 3.434   with ignore_index=PAD: 3.323   (padding is 59% of positions)
unmasked mean: accuracy padded to 40 1.000   same sequences padded to 120 0.690
masked mean  : accuracy padded to 40 1.000   same sequences padded to 120 1.000`,
       
        notes: [
          { t: "p", text: "Attention leakage scales with padding fraction, which is the diagnostic signature. For a length-2 sequence padded to 5 I measured 80.3 % of weight on padding; with a length-2 sequence in a batch padded to 30 it would be worse still. That dependence on batch composition is what makes this bug so unpleasant — the same model gives different results depending on which examples happened to be batched together, so it does not reproduce cleanly and looks like random variance." },
          { t: "p", text: "Two results from the reference run are worth knowing. First, a trained LSTM can learn to hold its state through a consistent pad token — an unpacked final state reached 100 % on the toy task, so a padding bug does not always show up in a headline metric. Second, pooling cannot learn its way out, because padding is part of the average: a mean-pooled model scored 100 % when its test sequences were padded to 40 and 69 % when the same sequences were padded to 120, as happens when one long example joins the batch. The masked version scored 100 % both ways. Any time a metric moves with sequence length or batch composition, padding handling is the first thing to check." },
          { t: "p", text: "One subtlety worth noticing: the unmasked model often still reaches decent accuracy, because it learns to exploit the padding signal consistently and padding is a reliable feature at training time. That is exactly why these bugs survive — the model is not broken, it has learned something real about your batching procedure, and the failure surfaces at inference when batch composition differs or when examples arrive one at a time." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a classifier that learned from padding",
      body: [
        { t: "p", text: "**Symptom.** A text classifier's accuracy depended on document length in a way that made no sense." },
        { t: "p", text: "**Mechanism.** Sequences were padded but not packed, so the final hidden state was computed after many padding steps, and short documents' representations were dominated by padding." },
        { t: "p", text: "**Fix.** Sequences are packed before the RNN, attention and loss are masked, and a test checks that adding padding does not change a prediction." }
      ] }
  ],

  takeaways: [
    "Padding is not inert in an RNN — the state keeps updating from `W_hh` and the bias on zero input.",
    "Packing changes `h_n` measurably; the packed version is the state at the last real token.",
    "Per-position outputs agree at real positions, so padding only hurts if you use `h_n` — which classifiers do.",
    "Unmasked attention on a length-2 sequence padded to 5 put 80.3 % of its weight on padding.",
    "Mask with `-inf` *before* the softmax; masking afterwards leaves mass already absorbed by padding.",
    "Unmasked loss trains the model to predict `<pad>` and varies with batch composition; use `ignore_index`.",
    "Accuracy correlating with sequence length is the signature of a padding bug."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why does padding corrupt an RNN's final hidden state?",
      options: ["Zero inputs are ignored by the cell", "The state still updates on zero input", "Padding causes exploding gradients", "The LSTM gates reject the padding"],
      answer: 1,
      why: "`h_t = tanh(W_hh h_{t−1} + W_xh·0 + b)` still applies the recurrent matrix and bias, so the state evolves on the basis of nothing. The measured packed and padded `h_n` values genuinely differ. Per-position outputs are fine at real positions — the damage is specific to `h_n`, which is what many-to-one classifiers use." },
    { stem: "Where should you apply an attention mask?",
      options: ["After softmax, then renormalise", "Before softmax: scores to −inf", "On the input embeddings only", "Inside the loss function"],
      answer: 1,
      why: "`exp(-inf) = 0`, so masking before the softmax gives padded positions exactly zero weight while the real positions still sum to 1. Masking afterwards is wrong because the padded positions have already absorbed probability mass that the real positions should have competed for." },
    { stem: "In the measured example, how much attention weight landed on padding without a mask?",
      options: ["About 5 %", "About 80 %", "Exactly 0 %", "About 30 %"],
      answer: 1,
      why: "0.803 of the total weight, for a sequence of true length 2 padded to length 5 — the context vector was over three-quarters noise. Worse, padding embeddings are usually a single learned `<pad>` vector, so it is a consistent signal the model can learn to depend on." },
    { stem: "Your model's accuracy is noticeably worse on short sequences than long ones. What is the likely cause?",
      options: ["Short sequences are inherently harder", "A padding bug hits short ones most", "The learning rate is too high", "Too little data for short sequences"],
      answer: 1,
      why: "Padding damage scales with padding fraction, so the shortest sequences in each batch are hurt most while the longest are nearly unaffected. An aggregate metric averages this into what looks like ordinary model error. Accuracy correlating with length is the signature — check packing, attention masking and `ignore_index`." }
  ] },

  interview: { title: "Interview", sub: "Variable-length sequences", questions: [
    { level: "Core", q: "How do you handle variable-length sequences in a mini-batch?",
      strong: "Pad to the longest, then pack for the RNN, mask attention, and exclude padding from the loss.",
      answer: [{ t: "p", text: "Pad every sequence to the batch maximum so you have a rectangular tensor, then undo the consequences at each place padding would leak in. For the RNN, `pack_padded_sequence` so the recurrence stops at each sequence's real end — this matters because padding is not inert, the state keeps updating from the recurrent weights and bias on zero input, so `h_n` ends up several spurious steps past where the sequence actually finished. For attention, build a boolean mask and set padded scores to negative infinity before the softmax. For the loss, `ignore_index` on the pad token. And for any pooling or metric, sum over the mask and divide by true length rather than by the padded length. The theme is that padding is invisible to the framework — nothing errors — so every one of these has to be done deliberately." }] },
    { level: "Senior", q: "Why is masking before the softmax different from masking after it?",
      strong: "After the softmax, padding has already taken probability mass that the real positions should have competed for.",
      answer: [{ t: "p", text: "Softmax normalises across all positions, so if padding is included the padded positions consume some of the total probability. Zeroing them afterwards and renormalising rescales what is left, but the *relative* weights among the real positions are not what they would have been had padding never competed — the scores were exponentiated and summed together. Masking with negative infinity beforehand means `exp(-inf)` is exactly zero, so padding contributes nothing to the denominator and the real positions compete only with each other. The magnitude of this matters: I measured 80.3 % of attention weight landing on padding for a length-2 sequence in a batch padded to 5, so the context vector was mostly noise. And since `<pad>` is usually one learned embedding rather than random values, it is a consistent signal the model can learn to rely on, which produces a model that works in training and fails when batch composition changes." }] },
    { level: "Senior", q: "A model's accuracy correlates with sequence length. How would you investigate?",
      strong: "Suspect padding handling — the damage scales with padding fraction, so short sequences suffer most.",
      answer: [{ t: "p", text: "That correlation is the classic signature of a padding bug, because every padding-related error scales with how much padding a sequence carries, and the shortest sequences in each batch carry the most. I would check three places in order. Whether the RNN is packed, since without it `h_n` is the state some number of zero-input steps past the real end and any classifier built on `h_n` is wrong by an amount proportional to the padding. Whether attention is masked before the softmax. And whether the loss uses `ignore_index`, since otherwise a third or more of the gradient can be teaching the model to emit the pad token. A quick diagnostic is to run inference with batch size 1, where there is no padding at all — if accuracy on short sequences jumps, that confirms it immediately. I would also bucket examples by length when batching, which reduces padding across the board and is worth doing regardless." }] }
  ] }
});
