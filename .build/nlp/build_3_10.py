"""Lesson 3.10 — Sequence to Sequence: Teacher Forcing, Attention and Beam Search."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden('''
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
''')
DATA = C.code("A task with a right answer: rewrite dates (executed)", '''
import math, random, time, torch, torch.nn as nn, torch.nn.functional as F
from datetime import date, timedelta
random.seed(0)
MONTHS = "january february march april may june july august september october november december".split()
def one():
    d = date(1950, 1, 1) + timedelta(days=random.randrange(27_000)); m = MONTHS[d.month - 1]
    src = random.choice([f"{m} {d.day}, {d.year}", f"{d.day} {m[:3]} {d.year}", f"{m[:3]} {d.day} {d.year}", f"{d.day}.{d.month}.{d.year}"])
    return src, d.isoformat()
def pair(k): ps = [one() for _ in range(k)]; return "; ".join(p[0] for p in ps), " ".join(p[1] for p in ps)     # k dates in one string
chars = ["<pad>", "<s>", "</s>"] + sorted(set("abcdefghijklmnopqrstuvwxyz0123456789,.;- ")); cx = {c: i for i, c in enumerate(chars)}
enc = lambda s: [cx[c] for c in s] + [2]
dec = lambda ids: "".join(chars[i] for i in ids if i > 2)
for _ in range(3): print(pair(1))
print(pair(2))
def make(n, k): return [pair(random.randint(1, k)) for _ in range(n)]
train, test = make(24_000, 3), make(900, 3)
def batch(ps):
    pad = lambda L: nn.utils.rnn.pad_sequence([torch.tensor(x) for x in L], batch_first=True)
    return pad([enc(a) for a, _ in ps]), pad([[1] + enc(b) for _, b in ps])
''')
MODEL = C.code("Encoder, decoder, and attention as an option (executed)", '''
class Seq2Seq(nn.Module):
    def __init__(self, attention, d=48, h=128):
        super().__init__(); self.attention = attention; self.e = nn.Embedding(len(chars), d, padding_idx=0)
        self.encoder = nn.GRU(d, h // 2, batch_first=True, bidirectional=True); self.decoder = nn.GRUCell(d + (h if attention else 0), h)
        self.q = nn.Linear(h, h, bias=False); self.out = nn.Linear(h + (h if attention else 0), len(chars))
    def encode(self, x):
        H, last = self.encoder(nn.utils.rnn.pack_padded_sequence(self.e(x), (x != 0).sum(1), batch_first=True, enforce_sorted=False))
        return nn.utils.rnn.pad_packed_sequence(H, batch_first=True)[0], torch.cat([last[0], last[1]], -1), x != 0
    def step(self, prev, s, ctx, memory):                       # one output character
        H, _, mask = memory; e = self.e(prev)
        if not self.attention: s = self.decoder(e, s); return self.out(s), s, ctx, None
        s = self.decoder(torch.cat([e, ctx], -1), s)
        a = (H @ self.q(s)[:, :, None]).squeeze(2).masked_fill(~mask, -1e9).softmax(-1)      # one weight per input character
        ctx = (a[:, :, None] * H).sum(1); return self.out(torch.cat([s, ctx], -1)), s, ctx, a
    def forward(self, x, y, force=1.0):
        mem = self.encode(x); s, ctx, prev, outs = mem[1], torch.zeros_like(mem[1]), y[:, 0], []
        for t in range(1, y.shape[1]):
            o, s, ctx, _ = self.step(prev, s, ctx, mem); outs.append(o)
            prev = y[:, t] if random.random() < force else o.argmax(-1)      # teacher forcing: feed the correct character
        return torch.stack(outs, 1)
x, y = batch(train[:2]); m = Seq2Seq(True)
print("input", tuple(x.shape), " target", tuple(y.shape), " memory", tuple(m.encode(x)[0].shape), " logits", tuple(m(x, y).shape))
''')
TRAIN = C.code("Train with and without attention (executed; your times will differ)", '''
@torch.no_grad()
def greedy(m, ps, limit=50):
    x, _ = batch(ps); mem = m.encode(x); s, ctx = mem[1], torch.zeros_like(mem[1]); prev = torch.ones(len(ps), dtype=torch.long); out = []
    for _ in range(limit): o, s, ctx, _ = m.step(prev, s, ctx, mem); prev = o.argmax(-1); out.append(prev)
    res = []
    for row in torch.stack(out, 1).tolist(): res.append(dec(row[:row.index(2)] if 2 in row else row))
    return res
def score(m, ps): return sum(a == b for a, (_, b) in zip(greedy(m, ps), ps)) / len(ps)
def fit(attention, force=1.0, epochs=5, data=train):
    torch.manual_seed(0); random.seed(1); m = Seq2Seq(attention); opt = torch.optim.Adam(m.parameters(), lr=2e-3); t0 = time.time(); log = []
    for ep in range(epochs):
        order = sorted(range(len(data)), key=lambda i: len(data[i][0]) + random.random()); bs = [order[k:k + 64] for k in range(0, len(order), 64)]; random.shuffle(bs)
        for b in bs:
            x, y = batch([data[i] for i in b]); loss = F.cross_entropy(m(x, y, force).flatten(0, 1), y[:, 1:].flatten(), ignore_index=0)
            opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(m.parameters(), 1); opt.step()
        log.append(score(m, test))
    print(f"{'attention' if attention else 'no attention':13} whole string right after each epoch: {' '.join(f'{v:.3f}' for v in log)}   ({time.time() - t0:.0f} s)"); return m
plain, att = fit(False), fit(True)
by = {k: [pair(k) for _ in range(300)] for k in (1, 2, 3, 4)}
for name, m in (("no attention", plain), ("attention", att)): print(f"{name:13}", "  ".join(f"{k} dates {score(m, v):.3f}" for k, v in by.items()), "  (never saw 4 in training)")
''')
SHOW = C.code("Where the decoder looks (executed)", '''
@torch.no_grad()
def look(m, src):
    x = torch.tensor([enc(src)]); mem = m.encode(x); s, ctx, prev, rows, out = mem[1], torch.zeros_like(mem[1]), torch.tensor([1]), [], ""
    while len(out) < 12:
        o, s, ctx, a = m.step(prev, s, ctx, mem); prev = o.argmax(-1)
        if prev.item() == 2: break
        out += chars[prev.item()]; rows.append(a[0].tolist())
    return out, rows
src = "march 5, 2024"; out, rows = look(att, src); print(src, "->", out)
for c, r in zip(out, rows):
    top = sorted(range(len(r)), key=lambda i: -r[i])[:3]; print(f"writing {c!r}: " + ", ".join(f"{(src + '$')[i]!r} at {i} ({r[i]:.2f})" for i in top))
''')
C.data("att", 'print(json.dumps({"src": src, "out": out, "rows": [[round(v, 2) for v in r] for r in rows]}))')
TF = C.code("Teacher forcing hides a mistake the model will make alone (executed)", '''
@torch.no_grad()
def both(m, ps):
    x, y = batch(ps); forced = m(x, y).argmax(-1); keep = y[:, 1:] != 0
    per_char = ((forced == y[:, 1:]) & keep).sum().item() / keep.sum().item(); return per_char, score(m, ps)
small = train[:3000]
weak = fit(True, epochs=6, data=small); mixed = fit(True, force=.7, epochs=6, data=small)
for name, m in (("always forced", weak), ("forced 70%", mixed)): f, s = both(m, test); print(f"{name:14} next character right when fed the truth {f:.3f}   whole string right when running alone {s:.3f}")
''')
BEAM = C.code("Greedy search can miss the best sentence (executed)", '''
P = {"": {"the": .5, "a": .4, "</s>": .1}, "the": {"dog": .4, "cat": .35, "</s>": .25}, "a": {"dog": .9, "cat": .05, "</s>": .05},
     "the dog": {"</s>": 1.0}, "the cat": {"</s>": 1.0}, "a dog": {"</s>": 1.0}, "a cat": {"</s>": 1.0}}
def beam(k):
    beams, done = [("", 0.0)], []
    while beams:
        new = [((b + " " + w).strip(), s + math.log(p)) for b, s in beams for w, p in P[b].items()]
        new.sort(key=lambda t: -t[1]); new = new[:k]
        done += [(b.removesuffix("</s>").strip(), s) for b, s in new if b.endswith("</s>")]; beams = [(b, s) for b, s in new if not b.endswith("</s>")]
    return max(done, key=lambda t: t[1])
for k in (1, 2): b, s = beam(k); print(f"beam {k}: {b!r} with probability {math.exp(s):.2f}")
''')
REAL = C.code("Beam size on a real translation model (executed; your times will differ)", '''
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
name = "Helsinki-NLP/opus-mt-en-fr"; tok = AutoTokenizer.from_pretrained(name); mt = AutoModelForSeq2SeqLM.from_pretrained(name).eval()
srcs = ["Once the dust settled, nobody could say for certain who had started the argument.", "They were about to call it a day when a faint knock came from behind the wall.",
        "What struck me most was how little anyone seemed to care that the lights had been left on all night.", "He kicked the bucket last spring, leaving a mountain of unpaid bills.",
        "Having run out of excuses, the minister finally admitted that the figures she had quoted were years out of date.", "Nobody expected the old bridge to hold."]
b = tok(srcs, return_tensors="pt", padding=True)
for k in (1, 2, 4, 8, 32):
    t0 = time.time()
    with torch.no_grad():
        g = mt.generate(**b, num_beams=k, max_new_tokens=40, length_penalty=1.0); dt = time.time() - t0
        lab = g[:, 1:].masked_fill(g[:, 1:] == tok.pad_token_id, -100)
        lp = mt(**b, decoder_input_ids=g[:, :-1]).logits.log_softmax(-1).gather(2, g[:, 1:, None]).squeeze(2).masked_fill(lab == -100, 0).sum(1)
    print(f"beam {k:2d}: mean log-probability {lp.mean():6.2f}   mean length {(lab != -100).sum(1).float().mean():4.1f}   {dt:5.2f} s   {tok.decode(g[1], skip_special_tokens=True)}")
''')
SOL = C.solution("solution.py", '''
@torch.no_grad()
def beam_decode(m, src, k=4, alpha=0.7, limit=50):
    mem = m.encode(torch.tensor([enc(src)])); beams = [([1], 0.0, mem[1], torch.zeros_like(mem[1]))]; done = []
    for _ in range(limit):
        new = []
        for ids, sc, s, ctx in beams:
            o, s2, c2, _ = m.step(torch.tensor([ids[-1]]), s, ctx, mem); lp, ix = o.log_softmax(-1)[0].topk(k)
            new += [(ids + [i], sc + p, s2, c2) for p, i in zip(lp.tolist(), ix.tolist())]
        new.sort(key=lambda b: -b[1])
        done += [(dec(b[0]), b[1] / len(b[0]) ** alpha) for b in new[:k] if b[0][-1] == 2]; beams = [b for b in new[:k] if b[0][-1] != 2]
        if not beams or len(done) >= k: break
    return max(done, key=lambda t: t[1])[0] if done else dec(beams[0][0])
sample = test[:300]
for name, m in (("small-data model", weak), ("full model", att)):
    g = score(m, sample); b = sum(beam_decode(m, a) == t for a, t in sample) / len(sample); print(f"{name:17} greedy {g:.3f}   beam 4 {b:.3f}")
bad = [(a, t, o) for (a, t), o in zip(test, greedy(att, test)) if o != t][:3]
print("remaining errors of the full model:", bad if bad else "none on these 900")
''', ["Beam search did not help here. The small-data model stays at 0.950, and for the full model two of 300 correct answers became wrong. A date has one right answer and the model is already sure of each character, so there is little to search for. Beam search is worth its cost when several outputs are plausible, as in translation.", "Dividing the score by a power of the length matters. Every extra character multiplies the probability by a number below 1, so without it the search prefers short outputs. The power 0.7 is a setting to tune on validation data, not a law."])
C.run()

A_ = C["att"]
src_c, out_c = list(A_["src"].replace(" ", "␣")) + ["end"], list(A_["out"])
def att_frame(k, note):
    cells = [[f"{v:.1f}" if i <= k else "" for v in A_["rows"][i]] for i in range(len(out_c))]
    top = [[i, max(range(len(src_c)), key=lambda j: A_["rows"][i][j])] for i in range(k + 1)]
    return {"label": f"writing {out_c[k]}", "rowLabels": out_c, "colLabels": src_c, "cells": cells, "good": top[:-1], "cur": top[-1], "dim": [[i, j] for i in range(k + 1) for j in range(len(src_c)) if A_["rows"][i][j] < .05], "note": note}
steps = GRID("Attention while a date is rewritten", "Rows are the output characters, from top to bottom. Columns are the input *march 5, 2024*. Real weights from the trained model, rounded to one decimal.", [
    att_frame(0, "**The year comes first in the output and last in the input.** The decoder looks straight at the first digit of 2024."),
    att_frame(3, "**It walks along the year**, one input character per output character. Here the weights act like a copy instruction."),
    att_frame(4, "**The dash is not in the input.** The decoder looks at the end marker: nothing has to be copied."),
    att_frame(6, "**The month is translated.** To write 03 it reads *a* and then *m* of *march*. The encoder state at a letter already knows its neighbours, so one position is enough to tell March from May."),
    att_frame(9, "**The day.** For the 0 it looks at the space before the 5, which tells it that the day has one digit. Then it copies the 5.")], hint="Five steps")
blocks = [
    H2("01", "task", "One sequence in, another out"),
    P("Translation, summarisation and spelling correction share one form: the input is a sequence, the output is another one, and the lengths differ. A **sequence-to-sequence (seq2seq)** model has an **encoder** that reads the input and a **decoder** that writes the output one piece at a time. To see clearly what works, we use a task with exactly one right answer: rewrite dates in a standard format."),
    DATA,
    P("One string can hold up to three dates. Both sides are read character by character. The marker `<s>` starts the output and `</s>` ends it, which is how the model decides its own length."),
    DIAGRAM("flow", "Encoder, memory, decoder", "Without attention the decoder gets only the last state. With attention it can read every state at every step.", cols=4,
            nodes=[N("i", "input characters", "14 of them"), N("e", "encoder", "bidirectional GRU"), N("m", "memory", "one state per character", tone="accent"), N("d", "decoder", "one output character per step", tone="good")], edges=[["i", "e"], ["e", "m"], ["m", "d", "attention"], ["d", "d", "previous character"]]),
    H2("02", "attention", "The bottleneck, and the way around it"),
    P("In the first seq2seq models the last encoder state had to carry the whole input. That vector has the same size for one date or three. **Attention** removes the limit: at each step the decoder compares its state with every encoder state and takes a weighted average."),
    MATH("a_{t,i} = \\mathrm{softmax}_i\\left(s_t^\\top W h_i\\right), \\qquad c_t = \\sum_i a_{t,i}\\, h_i", "s is the decoder state at step t, h the encoder state at input position i, and c the context vector that helps choose the next character."),
    MODEL, TRAIN,
    P("This is the result that made attention famous, on a small scale. Without it the model gets 88% of single dates right and almost none with two. With it, every string of up to three dates is right, and most of that is learned in the first epoch. Training took about twice as long."),
    P("Now read the last column. **With four dates both models score 0.** Neither saw four in training. Attention gives access to the whole input, but it does not teach the model to continue a pattern beyond the lengths it knows. Put the lengths you expect in production into the training data."),
    steps, SHOW,
    H2("03", "forcing", "Teacher forcing"),
    P("During training the decoder is given the correct previous character, even if it would have written something else. This is **teacher forcing**. It makes training stable, because one early mistake does not spoil the rest of the sequence. At inference there is no teacher: the model reads its own output."),
    TF,
    P("The two numbers for the first model measure different things. Given the truth, it picks the next character correctly 99.8% of the time. Working alone, it gets 95.7% of whole strings right, because a string needs all its characters right and one slip is fed back in. That gap is **exposure bias**. Report the score of the full output, never only the next-token accuracy."),
    P("A known remedy is **scheduled sampling**: during training, sometimes feed the model its own prediction. In this run it was worse, 0.816 against 0.957 after the same number of epochs, because the model learned more slowly. It may catch up with more training. It is a setting to test, not an improvement to assume."),
    H2("04", "beam", "Beam search"),
    P("The decoder gives a probability for each next piece. **Greedy search** takes the best one each time. **Beam search** keeps the k best partial outputs and extends all of them."),
    BEAM,
    P("Greedy search takes *the* (0.5) and can then reach at most 0.5 × 0.4 = 0.20. Starting with the less likely *a* (0.4) leads to *a dog* with 0.4 × 0.9 = 0.36. A beam of two keeps both starts alive long enough to see this."),
    REAL,
    P("With a real translation model a beam of 2 finds outputs that are slightly more probable than greedy ones, and sizes 4, 8 and 32 give the same text here while the time grows from about 2 to 18 seconds. The mean even drops a little, because the search divides by the length and may prefer a longer output with a lower total. Now look at the translation itself: *to call it a day* means to stop working, and the model translates it word by word. **A better search cannot repair what the model does not know.**"),
    CALLOUT("trap", "A larger beam is not a better model", "Beam search returns outputs the model considers likely, which can be short, repetitive or wrong. Test beam sizes of 1 to 5 against the metric you care about. For open-ended text such as chat, sampling usually gives better results than beam search."),
    EX("Write the beam search", "advanced", 40, [
        "Write beam search for the date model, with a length-normalised score. Compare it with greedy decoding on the model trained with little data and on the full one, and list the errors that remain."],
       ["Each beam must carry its own decoder state", "Finished beams leave the search", "Report the result even if beam search does not help"],
       "Keep a list of tuples: the output so far, its log-probability, the state and the context. Extend each, sort, and keep k.", SOL),
    CALLOUT("scenario", "The subtitles that stopped early", "A team adds beam search to its subtitle translator, and viewers report missing half-sentences. The beam favours outputs that end early, since every extra word lowers the total probability. The team adds length normalisation, tunes its power on 500 checked subtitles, and starts to track the ratio of output to input length as a warning signal."),
]
L = lesson("3.10",
    lede="**Without attention, our model rewrites 88% of single dates and 0.3% of pairs. With attention it gets every string of up to three dates right.** This lesson builds an encoder-decoder, shows what teacher forcing hides, and tests beam search on a real translation model.",
    objectives=["Build an encoder-decoder with and without attention", "Explain the fixed-vector bottleneck with evidence", "Read an attention matrix", "Separate next-token accuracy from whole-output accuracy", "Implement beam search and judge whether it helps"],
    prerequisites=["3.9"], blocks=blocks,
    takeaways=["The encoder reads the input; the decoder writes the output piece by piece.", "Without attention one fixed vector must hold the whole input.", "Attention lets each output step read every input position.", "It does not make a model work on lengths it never saw.", "Teacher forcing feeds the correct previous token during training.", "Score the output the model writes alone, not its next-token accuracy.", "Beam search follows several partial outputs and needs a length correction.", "Search cannot fix an error that the model itself prefers."],
    quiz=[Q("Why does the model without attention fail on strings with two dates?", ["Its vocabulary lacks the semicolon between dates", "One vector of fixed size must carry the whole input", "Its decoder is not allowed to write more than ten characters", "It was never shown strings with two dates in training"], 1, "Training contained strings with one, two and three dates. The last encoder state has the same size for all of them, and two dates are too much for it."),
          Q("Next-character accuracy is 99.8% and whole strings are right 95.7% of the time. Why the difference?", ["The test set contains a different kind of date", "The accuracy was measured on the training set", "The whole-string test uses a larger beam size", "Small errors add up and are fed back in"], 3, "A string is right only if every character is. When the model runs alone, a wrong character also becomes the input of the next step."),
          Q("What does beam search keep at each step?", ["Several partial outputs with the best scores", "Only the single most likely next token of all", "A random sample of the tokens above a threshold", "The attention weights of the previous output steps"], 0, "It extends all k partial outputs and keeps the best k of the results."),
          Q("The model translates an idiom literally. What will a beam of 32 do?", ["Find the idiomatic translation after a longer search", "Replace the idiom with a synonym from the source", "Most likely return the same literal translation", "Skip the sentence, because all scores are low"], 2, "Search looks for outputs that the model scores highly. If the model prefers the literal translation, more search confirms it.")],
    interview=[IQ("Beginner", "What do the encoder and the decoder do?", "Describes both roles and the stop token.", "The encoder turns the input into a set of vectors, one per token. The decoder writes the output one token at a time, reading those vectors and what it has written so far, until it produces the end token.", "**Likely follow-up:** *How does it choose the output length?* By producing the end token. **Misconception:** that input and output tokens must line up one to one."),
               IQ("Intermediate", "What problem did attention solve in seq2seq models?", "Names the bottleneck and gives a symptom.", "The decoder had only the last encoder state, a vector of fixed size, so quality dropped on long inputs. With attention it computes a weighted average of all encoder states at each step, so nothing has to be squeezed into one vector.", "**Likely follow-up:** *Does that solve generalisation to longer inputs?* No. In our test a model that was perfect on three dates got no string with four dates right. **Misconception:** that attention replaced the recurrent network at once. It was first added on top of it."),
               IQ("Advanced", "How would you diagnose a large gap between training loss and generation quality?", "Separates exposure bias from overfitting and search errors.", "I compare three numbers on validation data: next-token accuracy with the correct history, quality of the free-running output, and the probability the model gives to the reference against its own output. If the reference is more probable, it is a search error and a better search helps. If the model's own output is more probable, the model is wrong and needs data or training.", "**Likely follow-up:** *What about scheduled sampling?* I would test it. It can slow learning."),
               IQ("Expert", "Why can a wider beam lower translation quality?", "Explains model error against search error.", "A wider beam gets closer to the most probable output under the model, and that is often too short or generic. A small beam hides this error by failing to find it. Length normalisation, a coverage term or choosing among candidates with a quality model address the cause.", "**Likely follow-up:** *What would you report?* Quality and length ratio against beam size, with latency.")])
emit(L, "courses/nlp/lessons/03_tooling/3.10.js", "Sequence to Sequence: Teacher Forcing, Attention and Beam Search")
