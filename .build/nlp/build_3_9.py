"""Lesson 3.9 — Recurrent Networks for Text."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden('''
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
''')
DATA = C.code("Words to ids, and sentences to a padded batch (executed)", '''
import time, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from collections import Counter
from datasets import load_dataset
from torch.nn.utils.rnn import pack_padded_sequence, pad_packed_sequence, pad_sequence
ds = load_dataset("cornell-movie-review-data/rotten_tomatoes")
count = Counter(w for t in ds["train"]["text"] for w in t.split())
vocab = ["<pad>", "<unk>"] + [w for w, c in count.items() if c >= 2]; ix = {w: i for i, w in enumerate(vocab)}
def encode(t): return torch.tensor([ix.get(w, 1) for w in t.split()][:60] or [1])
data = {s: ([encode(t) for t in ds[s]["text"]], torch.tensor(ds[s]["label"])) for s in ds}
batch = [encode(t) for t in ("a wonderful film", "not a wonderful film at all")]
padded = pad_sequence(batch, batch_first=True); lengths = torch.tensor([len(b) for b in batch])
print("vocabulary", len(vocab)); print(padded.tolist(), " lengths", lengths.tolist())
''')
CELL = C.code("One recurrent step is one line of arithmetic (executed)", '''
torch.manual_seed(0)
rnn = nn.RNN(input_size=4, hidden_size=3, batch_first=True)
x = torch.randn(1, 5, 4)                                        # 1 sentence, 5 words, 4 numbers per word
h = torch.zeros(3); mine = []
for t in range(5):
    h = torch.tanh(rnn.weight_ih_l0 @ x[0, t] + rnn.bias_ih_l0 + rnn.weight_hh_l0 @ h + rnn.bias_hh_l0)
    mine.append(h)
out, last = rnn(x)
print("all states", tuple(out.shape), " last state", tuple(last.shape), " matches by hand:", torch.allclose(out[0], torch.stack(mine), atol=1e-6))
for name, m in (("RNN", nn.RNN), ("GRU", nn.GRU), ("LSTM", nn.LSTM)): print(f"{name:5} 100 -> 128: {sum(p.numel() for p in m(100, 128).parameters()):,} parameters")
''')
PAD = C.code("Padding changes the answer unless you pack (executed)", '''
torch.manual_seed(0); emb = nn.Embedding(len(vocab), 16); gru = nn.GRU(16, 16, batch_first=True)
alone = gru(emb(batch[0][None]))[1][0, 0]                       # the short sentence on its own
naive = gru(emb(padded))[1][0, 0]                               # last state after reading the padding too
packed = gru(pack_padded_sequence(emb(padded), lengths, batch_first=True, enforce_sorted=False))[1][0, 0]
print(f"distance from the true state: naive {(alone - naive).norm():.4f}   packed {(alone - packed).norm():.1e}")
''')
TRAIN = C.code("Five models on 8,530 reviews, same budget (executed; your times will differ)", '''
class Net(nn.Module):
    def __init__(self, kind, d=100, h=128, p=.5):
        super().__init__(); self.kind = kind; self.emb = nn.Embedding(len(vocab), d, padding_idx=0); self.drop = nn.Dropout(p)
        two = kind.startswith("Bi")
        if kind != "Average": self.rnn = {"RNN": nn.RNN, "GRU": nn.GRU, "LSTM": nn.LSTM}[kind.removeprefix("Bi").split("+")[0]](d, h, batch_first=True, bidirectional=two)
        width = d if kind == "Average" else h * (2 if two else 1); self.score = nn.Linear(width, 1); self.out = nn.Linear(width, 2)
    def forward(self, x, n):
        e = self.drop(self.emb(x)); mask = (x != 0)[..., None]
        if self.kind == "Average": z = (e * mask).sum(1) / mask.sum(1)
        else:
            o, hn = self.rnn(pack_padded_sequence(e, n, batch_first=True, enforce_sorted=False)); o = pad_packed_sequence(o, batch_first=True)[0]
            hn = hn[0] if isinstance(hn, tuple) else hn
            if self.kind.endswith("+attention"): self.a = self.score(o).masked_fill(~mask, -1e9).softmax(1); z = (self.a * o).sum(1)
            else: z = torch.cat(list(hn), -1)                   # last forward state, and last backward state if there is one
        return self.out(self.drop(z))
def batches(split, size=64, shuffle=False):
    X, y = data[split]; order = torch.randperm(len(y)) if shuffle else torch.arange(len(y))
    for k in order.split(size): xs = [X[i] for i in k]; yield pad_sequence(xs, batch_first=True), torch.tensor([len(a) for a in xs]), y[k]
@torch.no_grad()
def accuracy(m, split): m.eval(); return sum((m(x, n).argmax(1) == y).sum().item() for x, n, y in batches(split)) / len(data[split][1])
def fit(kind, seed=0, epochs=8):
    torch.manual_seed(seed); m = Net(kind); opt = torch.optim.Adam(m.parameters(), lr=1e-3); best, keep = 0, None; t0 = time.time()
    for _ in range(epochs):
        m.train()
        for x, n, y in batches("train", shuffle=True):
            loss = F.cross_entropy(m(x, n), y); opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step()
        v = accuracy(m, "validation")
        if v > best: best, keep = v, {k: t.clone() for k, t in m.state_dict().items()}
    m.load_state_dict(keep); return m, best, time.time() - t0
nets = {}
for kind in ("Average", "RNN", "LSTM", "BiLSTM", "BiLSTM+attention"):
    runs = [fit(kind, s) for s in range(3)]; nets[kind] = runs[0][0]; te = [accuracy(r[0], "test") for r in runs]
    print(f"{kind:17} test accuracy {np.mean(te):.3f} (from {min(te):.3f} to {max(te):.3f} over 3 seeds)   {np.mean([r[2] for r in runs]):4.0f} s")
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
lr = make_pipeline(TfidfVectorizer(token_pattern=r"\\S+", ngram_range=(1, 2), sublinear_tf=True), LogisticRegression(C=10, max_iter=2000)).fit(ds["train"]["text"], ds["train"]["label"])
print(f"{'TF-IDF + logistic':17} test accuracy {lr.score(ds['test']['text'], ds['test']['label']):.3f}")
''')
GRAD = C.code("How far back does the gradient reach? (executed)", '''
def reach(kind, T=40):
    torch.manual_seed(0); r = {"RNN": nn.RNN, "LSTM": nn.LSTM, "GRU": nn.GRU}[kind](32, 64, batch_first=True)
    if kind == "LSTM":
        with torch.no_grad(): r.bias_ih_l0[64:128] = 1.0        # start with the forget gate open
    x = torch.randn(64, T, 32, requires_grad=True); r(x)[0][:, -1].pow(2).sum().backward()
    g = x.grad.norm(dim=-1).mean(0); return (g / g[-1]).tolist()
reachs = {k: reach(k) for k in ("RNN", "GRU", "LSTM")}
print("gradient at a word k steps back, relative to the last word")
for k in (1, 5, 10, 20, 39): print(f"{k:3d} steps back  " + "  ".join(f"{n} {g[-1 - k]:.1e}" for n, g in reachs.items()))
''')
C.data("reach", "print(json.dumps(reachs))")
ATT = C.code("Which words did the attention pooling use? (executed)", '''
m = nets["BiLSTM+attention"].eval()
for s in ("the plot is thin but the acting is superb", "it is not a good film"):
    x = encode(s)[None]
    with torch.no_grad(): p = m(x, torch.tensor([x.shape[1]])).softmax(-1)[0, 1].item()
    print(f"P(positive) = {p:.2f}  " + "  ".join(f"{w} {a:.2f}" for w, a in zip(s.split(), m.a[0, :, 0].tolist())))
''')
TAG = C.code("The same network with one label per word (executed)", '''
from nltk.corpus import brown
sents = brown.tagged_sents(categories=["news", "reviews", "editorial"], tagset="universal"); cut = int(.9 * len(sents))
w2 = {w: i + 2 for i, w in enumerate(sorted({w.lower() for s in sents[:cut] for w, _ in s}))}; tagset = sorted({t for s in sents for _, t in s})
enc = [(torch.tensor([w2.get(w.lower(), 1) for w, _ in s]), torch.tensor([tagset.index(t) for _, t in s])) for s in sents]
class Tagger(nn.Module):
    def __init__(self, two): super().__init__(); self.e = nn.Embedding(len(w2) + 2, 64, padding_idx=0); self.r = nn.LSTM(64, 64, batch_first=True, bidirectional=two); self.o = nn.Linear(128 if two else 64, len(tagset))
    def forward(self, x): return self.o(self.r(F.dropout(self.e(x), .3, self.training))[0])
def tag(two):
    torch.manual_seed(0); m = Tagger(two); opt = torch.optim.Adam(m.parameters(), lr=3e-3)
    for _ in range(4):
        m.train()
        for k in torch.randperm(cut).split(32):
            x = pad_sequence([enc[i][0] for i in k], batch_first=True); y = pad_sequence([enc[i][1] for i in k], batch_first=True, padding_value=-100)
            loss = F.cross_entropy(m(x).flatten(0, 1), y.flatten(), ignore_index=-100); opt.zero_grad(); loss.backward(); opt.step()
    m.eval(); ok = unk = n = nu = 0
    with torch.no_grad():
        for x, y in enc[cut:]: p = m(x[None])[0].argmax(-1) == y; ok += p.sum().item(); n += len(y); u = x == 1; unk += p[u].sum().item(); nu += u.sum().item()
    return ok / n, unk / nu, nu / n
for two in (False, True): a, u, r = tag(two); print(f"{'BiLSTM' if two else 'LSTM':7} tag accuracy {a:.3f}, on words never seen in training ({r:.1%}) {u:.3f}")
''')
SOL = C.solution("solution.py", '''
def swap_order(split):                                          # shuffle the words inside each review
    g = torch.Generator().manual_seed(0); X, y = data[split]; return [x[torch.randperm(len(x), generator=g)] for x in X], y
real = data["test"]
for kind in ("Average", "LSTM", "BiLSTM+attention"):
    data["test"] = real; a = accuracy(nets[kind], "test"); data["test"] = swap_order("test"); b = accuracy(nets[kind], "test"); data["test"] = real
    print(f"{kind:17} test accuracy {a:.3f}, with the words shuffled {b:.3f}")
probe = [("a good film", "not a good film"), ("the acting is funny", "the acting is never funny"), ("it works", "nothing works")]
for kind in ("Average", "BiLSTM+attention"):
    print(kind, [tuple(round(nets[kind](encode(t)[None], torch.tensor([len(encode(t))])).softmax(-1)[0, 1].item(), 2) for t in p) for p in probe])
''', ["Averaging ignores order, so its score cannot change. The LSTM loses 2.3 points and the attention model 3.6 when the words are shuffled. Most of the signal in these reviews is in which words occur, not in their order, and that is why TF-IDF is so hard to beat here.", "Both models lower the score when a negation is added, but neither turns *a good film* into a negative. The attention model still gives *not a good film* 0.81. With 8,530 training sentences it has seen *not* followed by *good* too rarely to learn the rule. A pretrained encoder has."])
C.run()

import math  # noqa: E402
R_ = C["reach"]
back = lambda k, n: [[i, round(math.log10(R_[k][-1 - i]), 3)] for i in range(0, n + 1)]
plot = PLOT("How much the last state depends on an earlier word", "Size of the gradient at a word k steps back, relative to the last word. The vertical axis is a power of ten: −6 is one millionth. Untrained networks, one seed.", [
    {"series": [S(back("RNN", 39), "crit", label="RNN", width=3)], "note": "**Plain RNN.** Ten steps back the gradient is 0.0005 of its starting size. Twenty steps back it is 0.0000003. A word that far away has practically no influence on learning."},
    {"series": [S(back("RNN", 39), "crit", label="RNN", width=3), S(back("GRU", 39), "warn", label="GRU", width=3)], "note": "**GRU.** Its gate lets part of the state pass unchanged. The slope is gentler: 0.004 at ten steps."},
    {"series": [S(back("RNN", 39), "crit", label="RNN", width=3), S(back("GRU", 39), "warn", label="GRU", width=3), S(back("LSTM", 39), "good", label="LSTM, forget gate open", width=3)], "note": "**LSTM with the forget gate started open.** 0.08 at ten steps and 0.01 at twenty. Much better, and still falling: gates slow the decay down but do not remove it."}],
    xlim=[0, 39.5], ylim=[-13, .5], xlabel="words back from the end", ylabel="log10 of relative gradient", hint="Three steps")
steps = GRID("A recurrent network reads a sentence", "One state, updated word by word. The same weights are used at every step.", [
    {"label": "start", "cells": [["not", "a", "good", "film"], ["", "", "", ""]], "rowLabels": ["word", "state"], "note": "**Before reading**, the state is all zeros."},
    {"label": "word 1", "cells": [["not", "a", "good", "film"], ["h₁(not)", "", "", ""]], "rowLabels": ["word", "state"], "note": "**h₁** is computed from *not* and the empty state."},
    {"label": "word 2", "cells": [["not", "a", "good", "film"], ["h₁(not)", "h₂(not a)", "", ""]], "rowLabels": ["word", "state"], "note": "**h₂** uses *a* and h₁. It cannot be computed before h₁, so the steps cannot run in parallel."},
    {"label": "word 4", "cells": [["not", "a", "good", "film"], ["h₁(not)", "h₂(not a)", "h₃(not a good)", "h₄(not a good film)"]], "rowLabels": ["word", "state"], "note": "**h₄** has seen the whole sentence. Its size is fixed, so a long sentence must fit into the same number of values as a short one."},
    {"label": "both ways", "cells": [["not", "a", "good", "film"], ["→ not", "→ not a", "→ not a good", "→ not a good film"], ["← not a good film", "← a good film", "← good film", "← film"]], "rowLabels": ["word", "forward", "backward"], "note": "**A bidirectional network** runs a second network from right to left and joins the two states. Now *good* knows what comes before and after it."}], hint="Five steps")
blocks = [
    H2("01", "why", "A model that reads in order"),
    P("A bag of words gives *dog bites man* and *man bites dog* the same vector. A **recurrent neural network (RNN)** reads the words one at a time and keeps a **hidden state**: a vector that summarises what it has read so far. Transformers have replaced RNNs for most text work, but the ideas here explain why attention was invented, and small recurrent models are still used on devices and for streaming input."),
    DATA,
    P("Each word becomes a number, unknown words become 1, and the shorter sentence is filled with zeros (**padding**) so both fit in one tensor."),
    H2("02", "step", "One step"),
    MATH("h_t = \\tanh\\left(W_x x_t + W_h h_{t-1} + b\\right)", "x is the vector of the current word, h the state. The same three parameters W_x, W_h and b are used for every word."),
    steps, CELL,
    P("The loop by hand gives the same five states as `nn.RNN`. A GRU has three sets of these weights and an LSTM four, which is exactly the ratio of the parameter counts: 29,440, then 88,320, then 117,760."),
    CALLOUT("trap", "Reading the padding", "The last state of a padded batch is the state after the padding, not after the last word. In the next program the short sentence gets a clearly different vector depending on its neighbours in the batch. `pack_padded_sequence` stops each sentence at its own length. Nothing crashes if you forget it; the model is only worse."),
    PAD,
    H2("03", "gates", "Why gates are needed"),
    P("To learn that word 1 matters for the answer at word 40, the gradient must travel back through 39 steps. In a plain RNN each step multiplies it by the weight matrix and the slope of tanh. If that factor is below 1, the gradient shrinks exponentially. This is the **vanishing gradient** problem."),
    GRAD, plot,
    MATH("f_t = \\sigma(W_f[h_{t-1}, x_t]), \\quad i_t = \\sigma(W_i[h_{t-1}, x_t]), \\quad c_t = f_t \\odot c_{t-1} + i_t \\odot \\tilde{c}_t", "The LSTM keeps a second vector, the cell state c. The forget gate f decides how much to keep, the input gate i how much to add. Bias terms are left out."),
    P("The cell state is changed by multiplying and adding element by element. When the forget gate is close to 1, the old value passes through almost unchanged, and so does its gradient. A **GRU** merges the two gates into one and has no separate cell state: fewer parameters, usually similar quality."),
    H2("04", "classify", "Sentence classification"),
    P("The task is the sentiment of 8,530 one-sentence film reviews. Each network starts from random word vectors, trains for 8 epochs with three seeds, and keeps the epoch with the best validation score. *Average* ignores order and just averages the word vectors."),
    TRAIN,
    P("Order helps: the LSTM is about five points above the average, and reading in both directions adds about one more. The plain RNN is the worst of all, as the gradient plot predicts. The differences among the last three are no larger than the spread between seeds. And **TF-IDF with logistic regression wins with 0.792**. From random vectors, 8,530 sentences are not enough to learn what words mean. Pretraining is what changes that: compare with the fine-tuned encoder in Lesson 10.1."),
    ATT,
    P("**Attention pooling** takes a weighted average of all the states rather than only the last one. The first sentence goes wrong even though *superb* gets the largest weight. The second one also goes wrong: *good* and *film* get most of the weight, *not* gets little, and the model says positive. A large weight shows where the model looked, not that it understood."),
    H2("05", "tagging", "One label per word"),
    P("The same network can give an output at every step. With the state of each word as input to a classifier it becomes a **tagger**, here for parts of speech. A left-to-right model must tag a word before it sees the next one."),
    TAG,
    P("Reading both directions lifts the accuracy from 0.898 to 0.925. The gain is four times as large for words never seen in training, 0.594 to 0.699, because for those the neighbours are the only evidence."),
    TABLE(["", "RNN", "LSTM or GRU", "Transformer encoder"], [
        ["Steps in parallel", "no", "no", "yes"], ["Distance between two words", "number of words between them", "same, with gates", "one step"], ["Memory while streaming", "one state", "one or two states", "grows with length"], ["Word order", "built in", "built in", "must be added"]]),
    EX("Does it really use word order?", "intermediate", 25, [
        "(a) Shuffle the words inside each test review and measure each trained model again. (b) Test pairs of sentences that differ only by a negation, and say whether the model reacts enough to change its answer."],
       ["Use the trained models; do not train again", "Predict the result for *Average* before you run it", "Draw a conclusion about the data set, not only the models"],
       "`torch.randperm(len(x))` gives a random order. Fix the generator so that every model sees the same shuffled text.", SOL),
    CALLOUT("scenario", "The keyboard that had 5 MB", "A phone keyboard must suggest the next word after every key press, offline, in a few megabytes. A Transformer would have to store and attend to all earlier tokens. A small LSTM keeps one state, updates it in a fixed time per word, and compresses well. The team chooses the LSTM and measures two things: the share of words accepted, and the time per key press on the oldest supported phone."),
]
L = lesson("3.9",
    lede="**A plain recurrent network loses the signal from a word 20 steps back by a factor of about three million.** This lesson builds recurrent networks for text, shows why gates are needed, and compares five models with a simple baseline that beats them all.",
    objectives=["Compute a recurrent step by hand", "Batch sentences of different lengths correctly", "Explain vanishing gradients with measured numbers", "Classify sentences and tag words with a BiLSTM", "Test whether a model uses word order"],
    prerequisites=["1.6", "2.10"], blocks=blocks,
    takeaways=["A recurrent network keeps one state and updates it word by word.", "The same weights are used at every step.", "Without packing, the last state has read the padding.", "Gradients shrink with distance; gates slow this down but do not stop it.", "A bidirectional network sees both sides, and cannot be used to predict the next word.", "Tagging uses every state; classification pools them into one.", "Attention pooling shows where the model looked, not whether it understood.", "On small data, a linear model on TF-IDF can beat networks trained from scratch."],
    quiz=[Q("A batch holds sentences of 3 and 6 words. You take the last state of a GRU without packing. What is wrong?", ["The longer sentence loses its last three words when it is cut to length", "The shorter sentence's state includes three padding steps", "Both states are averaged over the batch", "Nothing, because padding vectors are zero"], 1, "Even with a zero input vector the state is multiplied by the recurrent weights and changes. Pack the batch, or pick the state at each sentence's true last word."),
          Q("Why does a plain RNN struggle with a word 30 steps back?", ["Its vocabulary is too small for long text", "Its state is reset after each batch", "The gradient shrinks by some factor at every step", "Its word embeddings stay fixed while the weights are trained"], 2, "Thirty factors below 1 multiply to almost zero, so the early word hardly changes the weights."),
          Q("Which task can a bidirectional LSTM not do directly?", ["Predict the next word as a person types", "Tag the parts of speech in a stored text", "Classify the sentiment of a review", "Find names in a finished document"], 0, "The backward network needs the words to the right. While someone is typing, they do not exist yet."),
          Q("Shuffling the words of each review lowers an LSTM's accuracy from 0.729 to 0.706. What does this tell you?", ["The LSTM ignores word order completely", "The shuffling was done incorrectly", "The LSTM is better than every bag-of-words model", "Most of the signal here is in which words occur"], 3, "The model does use order, but only a little of its accuracy depends on it, on this data set.")],
    interview=[IQ("Beginner", "What is a hidden state?", "Describes its role, its size and the shared weights.", "It is a vector that summarises everything the network has read so far. At each step the network combines it with the next word to produce a new one, always with the same weights. Its size is fixed, so long inputs have to be compressed.", "**Likely follow-up:** *Why can an RNN take any length?* Because the same step is repeated; the number of parameters does not depend on the length. **Misconception:** that each word position has its own weights."),
               IQ("Intermediate", "How does an LSTM reduce the vanishing gradient?", "Names the additive cell update and the forget gate.", "It has a cell state that is updated by addition: old value times forget gate, plus new information. If the forget gate is near 1, the gradient passes back almost unchanged. A plain RNN multiplies by a weight matrix and a tanh slope at every step.", "**Likely follow-up:** *Why start the forget bias at 1?* So that the gate is open at the start and early training can use long distances. **Misconception:** that the problem is gone. The gradient still decays by the product of the gates."),
               IQ("Advanced", "Your LSTM loses to TF-IDF with logistic regression. What do you conclude?", "Checks for bugs, then explains through data size.", "First I rule out mistakes: packing, learning rate, unknown words. Then I look at the data. With a few thousand short texts and random embeddings the network cannot learn word meanings, while TF-IDF needs to learn only one weight per word. I would move to pretrained embeddings or a pretrained encoder, not to a larger LSTM.", "**Likely follow-up:** *How do you know order matters at all?* Shuffle the words in the test set and compare."),
               IQ("Expert", "When would you choose a recurrent model in a new system?", "Gives constraints, not fashion.", "For streaming with a fixed memory budget: on-device speech, keyboards, sensor text. The state has constant size and each step costs the same. I would also look at state-space models, which keep that property and train in parallel. For offline text with a GPU available I would use a pretrained encoder.", "**Likely follow-up:** *What do you give up?* Pretrained checkpoints, parallel training, and exact access to earlier tokens.")])
emit(L, "courses/nlp/lessons/03_tooling/3.9.js", "Recurrent Networks for Text: RNN, LSTM, GRU and BiLSTM")
