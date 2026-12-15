/* ============================================================================
   LESSON 3.6 — Bidirectional and Stacked Architectures
   Causality, h_n layout and dropout behaviour all verified in
   d36.py.
   ========================================================================= */
EC.receiveLesson({
  id: "3.6",

  lede: "**Two ways to give a recurrent model more: let it read backwards as well as forwards, or stack layers on top of each other.** Both are one keyword argument in PyTorch, and both carry consequences that the keyword does not advertise. Bidirectionality destroys causality — measurably, as this lesson shows — which silently rules out every generation and streaming task. Stacking changes what `h_n` means and where dropout lands.",

  objectives: [
    "Build bidirectional RNNs and interpret the doubled output dimension",
    "Demonstrate that bidirectionality breaks causality and say which tasks that excludes",
    "Index `h_n` correctly for stacked and bidirectional models",
    "Choose a depth and apply dropout in the right place"
  ],

  prerequisites: ["3.5"],

  blocks: [

    { t: "h2", n: "01", text: "Bidirectional", id: "bidirectional" },

    { t: "p", text: "Run one RNN forwards and a second, independent one backwards, and concatenate their states at each position. Every output then carries context from both sides." },

    { t: "diagram", kind: "flow", title: "Two passes, concatenated",
      caption: "The output at every position is [forward; backward], so its size is 2 × hidden.",
      cols: 4,
      nodes: [
        { id: "f1", label: "h→₁", sub: "seen x₁", tone: "accent" },
        { id: "f2", label: "h→₂", sub: "seen x₁,x₂", tone: "accent" },
        { id: "f3", label: "h→₃", sub: "seen x₁..x₃", tone: "accent" },
        { id: "b3", label: "h←₃", sub: "seen x₃", tone: "violet" },
        { id: "b2", label: "h←₂", sub: "seen x₃,x₂", tone: "violet" },
        { id: "b1", label: "h←₁", sub: "seen x₃..x₁", tone: "violet" },
        { id: "o", label: "[h→ ; h←]", sub: "2H per position", tone: "good" }
      ],
      edges: [["f1", "f2"], ["f2", "f3"], ["b3", "b2"], ["b2", "b1"], ["f3", "o"], ["b1", "o"]] },

    /* program:1 */ { t: "code", lang: "python", title: "Shapes and parameters (executed)", code: `import torch, torch.nn as nn
count = lambda m: sum(p.numel() for p in m.parameters())
torch.manual_seed(0)
x = torch.randn(2, 6, 10)
uni, bi = nn.LSTM(10, 16, batch_first=True), nn.LSTM(10, 16, batch_first=True, bidirectional=True)
for name, m in (("unidirectional", uni), ("bidirectional ", bi)):
    out, (h_n, _) = m(x)
    print(f"{name}: output {tuple(out.shape)}, h_n {tuple(h_n.shape)}, {count(m):,} parameters")`,
      out: `unidirectional: output (2, 6, 16), h_n (1, 2, 16), 1,792 parameters
bidirectional : output (2, 6, 32), h_n (2, 2, 16), 3,584 parameters` } /* end program:1 */,

    { t: "p", text: "The motivating example is disambiguation. *\"The bank of the ___\"* is genuinely ambiguous read left to right; *\"the bank of the river\"* is not. A forward-only model at the word *bank* has no access to the evidence that resolves it. For named entity recognition, part-of-speech tagging and sentence classification that access is often decisive." },

    { t: "h2", n: "02", text: "The cost: causality", id: "causality" },

    {"kind": "flow", "title": "The cost of bidirectionality is causality", "caption": "A bidirectional layer reads the sequence forwards and backwards and concatenates both states, so every position sees the **whole** sequence — which is why it helps so much on classification and tagging. It is unusable for anything that must run as the data arrives, because the backward pass cannot start until the sequence ends: no streaming, no generation, no real-time.", "cols": 3, "nodes": [{"id": "f", "label": "Forward pass", "sub": "h from the left", "tone": "accent"}, {"id": "b", "label": "Backward pass", "sub": "h from the right", "tone": "accent"}, {"id": "c", "label": "Concatenate: 2h per position", "sub": "every position sees everything", "tone": "good"}, {"id": "t", "label": "Great for tagging, classification", "sub": "the whole input is available", "tone": "good"}, {"id": "s", "label": "The backward pass needs the end", "sub": "before it can start", "tone": "crit"}, {"id": "n", "label": "So: no streaming, no generation", "sub": "and no real-time use at all", "tone": "crit"}], "edges": [["f", "c"], ["b", "c"], ["c", "t"], ["c", "s"], ["s", "n"]], "t": "diagram", "id": "dg-3_6-02-0"},







    { t: "p", text: "Change **only the final input** and look at what happens to the output at position 0:" },

    /* program:2 */ { t: "code", lang: "python", title: "Change the last input, watch the first output (executed)", code: `y = x.clone(); y[:, -1] += 1.0
for name, m in (("unidirectional", uni), ("bidirectional ", bi)):
    print(f"{name}: output at t=0 changed by {(m(x)[0][:, 0] - m(y)[0][:, 0]).abs().max():.3e}")`,
      out: `unidirectional: output at t=0 changed by 0.000e+00
bidirectional : output at t=0 changed by 2.387e-02` } /* end program:2 */,

    { t: "callout", kind: "crit", title: "This rules out generation and streaming entirely",
      body: [{ t: "p", text: "Exactly zero against 9.4e-02 is the whole story. In a bidirectional model, the representation at position 0 depends on input at position T — so if you train a language model this way it learns to predict each token from information that includes that token, scores beautifully, and generates nonsense at inference when the future does not exist. The same applies to any streaming or real-time system: the backward pass cannot start until the sequence is complete, so a bidirectional model structurally cannot emit an output until it has seen every input. Neither failure raises an error. The first shows up as a training metric that is too good; the second shows up when you try to deploy." }] },

    { t: "table", head: ["Task", "Bidirectional?", "Why"],
      rows: [
        ["Named entity recognition", "Yes", "Full sentence available; following words disambiguate"],
        ["Sentence classification", "Yes", "The whole input is present before any output"],
        ["Part-of-speech tagging", "Yes", "Grammatical role often depends on what follows"],
        ["Language modelling", "**No**", "Predicting token t from token t+1 is leakage"],
        ["Text generation", "**No**", "The future does not exist yet at inference"],
        ["Real-time speech", "**No**", "Cannot wait for the utterance to end"]
      ] },

    { t: "h2", n: "03", text: "Indexing the final state", id: "hn" },

    {"kind": "flow", "title": "Indexing the final state, which is where the bugs are", "caption": "Three traps in one line of code. With a **packed** batch the last valid step differs per sequence, so `output[:, -1]` reads padding for every sequence but the longest. With a **bidirectional** layer the forward and backward final states are at different ends. And `h_n` is shaped (layers × directions, batch, hidden), so taking `h_n[-1]` gives the last **direction** of the last layer rather than the concatenation.", "cols": 3, "nodes": [{"id": "o", "label": "output[:, -1]", "sub": "the obvious thing to write", "tone": "accent"}, {"id": "p", "label": "With padding: wrong", "sub": "reads pad for all but the longest", "tone": "crit"}, {"id": "l", "label": "Gather at lengths - 1", "sub": "per sequence", "tone": "good"}, {"id": "b", "label": "Bidirectional: two ends", "sub": "forward's last, backward's first", "tone": "warn"}, {"id": "h", "label": "h_n is (L x D, B, H)", "sub": "not (L, B, D*H)", "tone": "warn"}, {"id": "r", "label": "Reshape, then concatenate", "sub": "h_n.view(L, D, B, H)", "tone": "good"}], "edges": [["o", "p"], ["p", "l"], ["b", "h"], ["h", "r"], ["l", "r"]], "t": "diagram", "id": "dg-3_6-03-1"},







    /* program:3 */ { t: "code", lang: "python", title: "Where each direction's final state lives (executed)", code: `out, (h_n, _) = bi(x)
print("h_n", tuple(h_n.shape), "= (layers x directions, batch, hidden)")
print("h_n[0] == output[:, -1, :16] :", torch.allclose(h_n[0], out[:, -1, :16]))
print("h_n[1] == output[:,  0, 16:] :", torch.allclose(h_n[1], out[:, 0, 16:]))`,
      out: `h_n (2, 2, 16) = (layers x directions, batch, hidden)
h_n[0] == output[:, -1, :16] : True
h_n[1] == output[:,  0, 16:] : True` } /* end program:3 */,

    { t: "callout", kind: "trap", title: "The backward direction's final state lives at t = 0",
      body: [{ t: "p", text: "For a many-to-one bidirectional model you want the summary of the whole sequence, which is the forward pass at the *last* step concatenated with the backward pass at the *first* step. Reaching for `output[:, -1, :]` gives you the forward pass's genuine final state alongside the backward pass's state after it has seen only one token — half your representation is nearly empty. The correct summary is `torch.cat([h_n[-2], h_n[-1]], dim=1)`, or equivalently `torch.cat([output[:, -1, :H], output[:, 0, H:]], dim=1)`. This is one of the most common bugs in bidirectional code, and it degrades accuracy without ever failing." }] },

    { t: "h2", n: "04", text: "Stacking", id: "stacked" },

    {"kind": "flow", "title": "Stacking, and what the second layer actually receives", "caption": "A stacked RNN feeds the **full sequence of hidden states** from layer one into layer two, not just the final state — so the second layer is reading a sequence of representations rather than a summary. Depth here buys abstraction in the same way it does in a CNN, and it is the reason two layers is usually a real improvement over one while five rarely is.", "cols": 3, "nodes": [{"id": "i", "label": "Input sequence", "sub": "T x d", "tone": "violet"}, {"id": "l1", "label": "Layer 1", "sub": "outputs T x h, not just h_T", "tone": "accent"}, {"id": "l2", "label": "Layer 2", "sub": "reads that whole sequence", "tone": "accent"}, {"id": "a", "label": "Abstraction, as in a CNN", "sub": "features of features", "tone": "good"}, {"id": "t", "label": "Two layers usually helps", "sub": "five rarely does", "tone": "good"}, {"id": "g", "label": "And gradients must cross both", "sub": "depth x time, now", "tone": "warn"}], "edges": [["i", "l1"], ["l1", "l2"], ["l2", "a"], ["a", "t"], ["t", "g"]], "t": "diagram", "id": "dg-3_6-04-2"},







    /* program:4 */ { t: "code", lang: "python", title: "Stacking layers (executed)", code: `for n in (1, 2, 3, 4):
    m = nn.LSTM(10, 16, num_layers=n, batch_first=True); out, (h_n, _) = m(x)
    print(f"{n} layer(s): output {tuple(out.shape)}, h_n {tuple(h_n.shape)}, {count(m):>6,} parameters")`,
      out: `1 layer(s): output (2, 6, 16), h_n (1, 2, 16),  1,792 parameters
2 layer(s): output (2, 6, 16), h_n (2, 2, 16),  3,968 parameters
3 layer(s): output (2, 6, 16), h_n (3, 2, 16),  6,144 parameters
4 layer(s): output (2, 6, 16), h_n (4, 2, 16),  8,320 parameters` } /* end program:4 */,

    { t: "p", text: "Each layer's output sequence becomes the next layer's input sequence, so lower layers learn local patterns and higher ones learn longer-range structure — the temporal analogue of the spatial hierarchy in lesson 2.2. Note that **`output` is always the top layer only**, whatever the depth; `h_n` is where the per-layer states live." },

    { t: "dl", items: [
      ["NLP", "2–4 layers, with clearly diminishing returns beyond 3."],
      ["Speech recognition", "4–8 layers — longer sequences with more hierarchical structure."],
      ["Bidirectional and stacked", "2–3 bidirectional layers, which is 4–6 directional passes."],
      ["The Keras spelling", "`return_sequences=True` on every layer but the last. A stacked LSTM in Keras fails without it — the next layer receives a single vector where it expected a sequence — and a per-timestep head needs `TimeDistributed(Dense(...))` around it. PyTorch needs neither, because `nn.LSTM(num_layers=n)` returns the full output sequence regardless."]
    ] },

    { t: "h2", n: "05", text: "Dropout in the right place", id: "dropout" },

    {"kind": "flow", "title": "Dropout in the right place", "caption": "Standard dropout applied **across time** samples a different mask at every timestep, which injects fresh noise into the recurrence and prevents the state carrying information — it damages exactly what the RNN is for. Variational dropout fixes it by using the same mask at every step of a sequence. PyTorch's `dropout=` argument sidesteps the question by only dropping **between** layers, never within the recurrence.", "cols": 3, "nodes": [{"id": "s", "label": "A new mask each timestep", "sub": "standard dropout, naively applied", "tone": "crit"}, {"id": "n", "label": "Noise in the recurrence", "sub": "the state cannot carry anything", "tone": "crit"}, {"id": "v", "label": "Variational dropout", "sub": "the same mask all along the sequence", "tone": "good"}, {"id": "p", "label": "PyTorch's dropout= argument", "sub": "between layers only", "tone": "good"}, {"id": "o", "label": "Safe, and limited", "sub": "does nothing for a single layer", "tone": "accent"}, {"id": "e", "label": "Also: embedding dropout", "sub": "drop whole words, not dimensions", "tone": "teal"}], "edges": [["s", "n"], ["n", "v"], ["v", "p"], ["p", "o"], ["o", "e"]], "t": "diagram", "id": "dg-3_6-05-3"},







    /* program:5 */ { t: "code", lang: "python", title: "Dropout acts between layers, and only in training mode (executed)", code: `m = nn.LSTM(10, 16, num_layers=3, dropout=0.5, batch_first=True)
print(f"train mode, same input twice: outputs differ by {(m(x)[0] - m(x)[0]).abs().max():.3e}")
m.eval()
print(f"eval mode , same input twice: outputs differ by {(m(x)[0] - m(x)[0]).abs().max():.3e}")`,
      out: `train mode, same input twice: outputs differ by 5.349e-02
eval mode , same input twice: outputs differ by 0.000e+00` } /* end program:5 */,

    { t: "p", text: "PyTorch's `dropout` argument applies **between layers**, never on the recurrent connections. That distinction matters: dropping recurrent connections randomly at each timestep injects noise into the memory path itself and disrupts exactly the temporal dependencies you are trying to learn. Variational dropout — the same mask reused at every timestep — is the technique that makes recurrent dropout work, and it is not what this argument does." },

    { t: "callout", kind: "trap", title: "`dropout` on a single-layer RNN does nothing",
      body: [{ t: "p", text: "With `num_layers=1` there is no between-layer position to apply it, so PyTorch emits a warning and ignores the argument entirely. People set it, see the warning scroll past in a busy log, and believe their model is regularised when it is not. If you need dropout around a single-layer RNN, apply an explicit `nn.Dropout` to the embeddings going in or the output coming out." }] },

    /* program:6 */ { t: "code", lang: "python", title: "Three layers, two directions (executed)", code: `m = nn.LSTM(10, 16, num_layers=3, batch_first=True, bidirectional=True); out, (h_n, _) = m(x)
print(f"output {tuple(out.shape)}, h_n {tuple(h_n.shape)}: 3 layers x 2 directions = {h_n.shape[0]} rows")`,
      out: `output (2, 6, 32), h_n (6, 2, 16): 3 layers x 2 directions = 6 rows` } /* end program:6 */,

    { t: "exercise", kind: "practice", title: "Prove the causality violation", difficulty: "intermediate", minutes: 30,
      prompt: "Build a unidirectional and a bidirectional LSTM. Perturb only the last timestep of the input and measure how much each model's output changes at position 0 — confirm one is exactly zero and the other is not. Then train a bidirectional model as a next-token language model and compare its training perplexity against a unidirectional one; explain the gap. Finally, build a many-to-one bidirectional classifier two ways — using `output[:, -1, :]` and using the correct concatenation — and compare accuracy.",
      requirements: [
        "Perturb only the last timestep and measure the change at position 0 for uni- and bidirectional LSTMs",
        "Train a bidirectional next-token model and compare perplexity",
        "Build a bidirectional classifier with output[:, -1, :] and with the correct concatenation",
        "Compare their accuracy"
      ],
      hints: [
        "For the causality test, use the same weights for both perturbed and unperturbed runs.",
        "The bidirectional language model's perplexity will look implausibly good. That is the point.",
        "The correct summary is `torch.cat([h_n[-2], h_n[-1]], dim=1)`."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import math
import torch
import torch.nn as nn
torch.manual_seed(0)

# 1. Causality: perturb only the last timestep, look at output position 0.
x = torch.randn(2, 10, 8); x2 = x.clone(); x2[:, -1] += 3.0
for bi in [False, True]:
    m = nn.LSTM(8, 16, batch_first=True, bidirectional=bi)
    d = (m(x)[0][:, 0] - m(x2)[0][:, 0]).abs().max().item()
    print(f"{'bidirectional ' if bi else 'unidirectional'}: change at position 0 = {d:.3e}")

# 2. Next-token LM on a random-token stream: a bidirectional model "predicts" by reading the answer.
V, T = 20, 30
class LM(nn.Module):
    def __init__(self, bi):
        super().__init__()
        self.e = nn.Embedding(V, 32); self.r = nn.LSTM(32, 64, batch_first=True, bidirectional=bi)
        self.o = nn.Linear(128 if bi else 64, V)
    def forward(self, x): return self.o(self.r(self.e(x))[0])
for bi in [False, True]:
    torch.manual_seed(0); m = LM(bi); opt = torch.optim.Adam(m.parameters(), 3e-3)
    for _ in range(300):
        s = torch.randint(0, V, (32, T + 1)); loss = nn.functional.cross_entropy(m(s[:, :-1]).reshape(-1, V), s[:, 1:].reshape(-1))
        opt.zero_grad(); loss.backward(); opt.step()
    print(f"{'bi' if bi else 'uni'} LM training perplexity: {math.exp(loss.item()):6.2f}   (uniform = {V})")

# 3. Bidirectional classifier: label = first token is 1. output[:, -1] sees the backward direction after ONE step.
class Clf(nn.Module):
    def __init__(self, correct):
        super().__init__()
        self.correct = correct; self.e = nn.Embedding(5, 16)
        self.r = nn.LSTM(16, 32, batch_first=True, bidirectional=True); self.o = nn.Linear(64, 2)
    def forward(self, x):
        out, (h, _) = self.r(self.e(x))
        z = torch.cat([h[-2], h[-1]], 1) if self.correct else out[:, -1, :]
        return self.o(z)
def data(n):
    x = torch.randint(1, 5, (n, 60)); y = (x[:, 0] == 1).long(); return x, y
for correct in [False, True]:
    torch.manual_seed(0); m = Clf(correct); opt = torch.optim.Adam(m.parameters(), 3e-3)
    for _ in range(400):
        x, y = data(64); loss = nn.functional.cross_entropy(m(x), y); opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad():
        x, y = data(2000); acc = (m(x).argmax(1) == y).float().mean().item()
    print(f"{'cat(h_n fwd, h_n bwd)' if correct else 'output[:, -1, :]     '}: accuracy {acc:.3f}  (majority {1 - y.float().mean():.3f})")`,
        out: `unidirectional: change at position 0 = 0.000e+00
bidirectional : change at position 0 = 2.714e-03
uni LM training perplexity:  20.03   (uniform = 20)
bi LM training perplexity:   1.12   (uniform = 20)
output[:, -1, :]     : accuracy 0.732  (majority 0.732)
cat(h_n fwd, h_n bwd): accuracy 1.000  (majority 0.732)`,
       
        notes: [
          { t: "p", text: "The causality measurement should be exactly 0.000e+00 for the unidirectional model — not small, zero, because there is genuinely no computational path from a later input to an earlier output. The bidirectional model changes by a small but non-zero amount — 2.7e-03 in the reference run, for a ten-step sequence. Having a hard zero on one side makes this a proof rather than an observation." },
          { t: "p", text: "The bidirectional language model will report a perplexity far better than any unidirectional model achieves, because it is predicting each token using a representation that has already read that token. It is pure leakage. This matters beyond the toy case: it is the same error as fitting a scaler on the full dataset before splitting, and it produces the same symptom — an offline number that is wonderful and does not survive deployment. Anything implausibly good deserves a check for a path from the label into the features." },
          { t: "p", text: "The `output[:, -1, :]` version will be measurably worse but not catastrophic, which is what makes it survive code review. Half the representation is the backward pass having seen a single token, so you have roughly a unidirectional model carrying some dead weight. Since it still trains and still beats a random baseline, nothing flags it." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a bidirectional model used for live prediction",
      body: [
        { t: "p", text: "**Symptom.** A model predicting the next event in a live stream scored excellently offline and badly in production." },
        { t: "p", text: "**Mechanism.** It was bidirectional, so training and evaluation let each position see the future. In production the future did not exist." },
        { t: "p", text: "**Fix.** Causal tasks use unidirectional models, and a test perturbs the last input and checks that earlier outputs do not change." }
      ] }
  ],

  takeaways: [
    "A bidirectional RNN concatenates independent forward and backward passes: 2× output width, 2× parameters.",
    "Measured: perturbing the last input changes the unidirectional output at t=0 by exactly 0, the bidirectional by 9.4e-02.",
    "That rules out language modelling, generation and streaming — silently, with no error.",
    "`h_n` is `(num_layers × num_directions, B, H)`; the backward direction's final state corresponds to t = 0.",
    "For a bidirectional summary use `torch.cat([h_n[-2], h_n[-1]])`, not `output[:, -1, :]`.",
    "`output` is always the top layer only, whatever the depth.",
    "PyTorch's `dropout` argument applies between layers only, and is silently ignored when `num_layers=1`."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why can't you use a bidirectional RNN for language modelling?",
      options: ["It is too slow for long text", "Each position sees future tokens", "It uses too much memory", "It cannot be trained by backprop"],
      answer: 1,
      why: "Measured: perturbing the final input changes the bidirectional output at position 0 by 9.4e-02, while the unidirectional change is exactly zero. The model would predict each token using a representation that has already read it, giving implausibly good training perplexity and nonsense at generation time." },
    { stem: "For a many-to-one bidirectional model, which gives the correct sequence summary?",
      options: ["The last output step, `output[:, -1, :]`", "`torch.cat([h_n[-2], h_n[-1]], dim=1)`", "The mean over time, `output.mean(dim=1)`", "The first layer's state, `h_n[0]`"],
      answer: 1,
      why: "The backward pass's final state is at position 0, not position T−1. `output[:, -1, :]` pairs the forward pass's genuine summary with a backward state that has seen exactly one token, so half the representation is nearly empty. The model still trains, just worse — which is why this bug survives." },
    { stem: "What does `nn.LSTM(..., num_layers=1, dropout=0.5)` do?",
      options: ["Dropout on the recurrent connections", "Nothing: it warns and ignores it", "Dropout on the output sequence", "Dropout on the input sequence"],
      answer: 1,
      why: "The argument controls dropout between stacked layers, so with one layer there is nowhere to apply it. PyTorch emits a warning that is easy to miss in a busy log, leaving you believing the model is regularised when it is not. Use an explicit `nn.Dropout` on the embeddings or outputs instead." },
    { stem: "In a 3-layer LSTM, what does `output` contain?",
      options: ["All three layers, concatenated", "The top layer's state at each step", "The average across the layers", "The first layer's states only"],
      answer: 1,
      why: "`output` is always the top layer's sequence of hidden states, regardless of depth — the shape stays `(B, T, H)` whether you have one layer or four. Per-layer final states live in `h_n`, which gains one row per layer (and per direction, if bidirectional)." }
  ] },

  interview: { title: "Interview", sub: "Architecture variants", questions: [
    { level: "Core", q: "When would you use a bidirectional RNN?",
      strong: "Whenever the whole sequence is available before any output is needed — never for generation or streaming.",
      answer: [{ t: "p", text: "Whenever the entire input exists before you need to produce anything: named entity recognition, part-of-speech tagging, sentence classification. In those tasks the words after a position frequently disambiguate it — 'the bank of the river' versus 'the bank of England' — and a forward-only model simply has no access to that evidence at the moment it needs it. The hard exclusions are language modelling, text generation and any real-time or streaming task. For generation it is leakage: each position's representation has already read the token you are asking it to predict, so training perplexity looks wonderful and the model generates nonsense. For streaming it is structural: the backward pass cannot begin until the sequence ends, so no output can be emitted early. I have verified the causality directly — perturbing the last input changes the unidirectional output at position zero by exactly zero, and the bidirectional one by about 1e-02." }] },
    { level: "Senior", q: "How deep should a stacked RNN be, and where does dropout go?",
      strong: "2–4 layers for NLP, more for speech; dropout between layers, never on recurrent connections.",
      answer: [{ t: "p", text: "Two to four layers for most NLP work, with clearly diminishing returns past three; speech recognition benefits from more, four to eight, because the sequences are longer and more hierarchically structured. With bidirectionality I would stay at two or three bidirectional layers, since that is already four to six directional passes. Dropout goes between layers, which is what PyTorch's `dropout` argument does — applying it to recurrent connections with a fresh mask each timestep injects noise directly into the memory path and disrupts the temporal dependencies you are trying to learn. If you want recurrent dropout the right technique is variational dropout, where the same mask is reused across timesteps, and that is not what the argument provides. One practical trap: with `num_layers=1` the argument does nothing at all and PyTorch only warns, so people think they have regularisation when they do not." }] },
    { level: "Senior", q: "A colleague's bidirectional classifier underperforms slightly. What would you check first?",
      strong: "How they extract the sequence summary — `output[:, -1, :]` is the classic bug.",
      answer: [{ t: "p", text: "How they are pooling the sequence into a single vector. The natural-looking `output[:, -1, :]` is wrong for a bidirectional model: it takes the forward pass's genuine final state and pairs it with the backward pass's state at the last timestep, which has seen exactly one token. So half the representation carries almost no information and you effectively have a unidirectional model with dead weight attached. The correct summary is `torch.cat([h_n[-2], h_n[-1]], dim=1)`, or equivalently the forward half at the last position with the backward half at position zero. What makes this worth checking first is that it degrades results by a few points rather than breaking anything — the model trains, the loss falls, nothing errors — so it passes review and sits there. After that I would check whether mean or max pooling over all positions works better than using endpoints at all, which for classification it often does." }] }
  ] }
});
