"""Corrects, re-runs and annotates the 40 practice programs (p1.1, p1.2).
Run once from the repo root:  python -X utf8 .build/nlp/bank_practice.py"""
import json, re, subprocess, sys, os, tempfile
D = "courses/nlp/lessons/practice/01_nlp_programs/"
CODE = {}
CODE["704"] = '''import torch
import torch.nn as nn
import torch.nn.functional as F
torch.manual_seed(0)

corpus = ("the king rules the land . the queen rules the land . "
          "the dog chases the cat . the cat chases the mouse .").split()
vocab = sorted(set(corpus))
idx = {w: i for i, w in enumerate(vocab)}
pairs = [(idx[corpus[i]], idx[corpus[j]])
         for i in range(len(corpus)) for j in range(max(0, i - 2), min(len(corpus), i + 3)) if i != j]
centre, context = (torch.tensor(x) for x in zip(*pairs))

class SkipGram(nn.Module):
    def __init__(self, vocab_size, dim):
        super().__init__()
        self.centre = nn.Embedding(vocab_size, dim)
        self.context = nn.Embedding(vocab_size, dim)

    def forward(self, c, o):                       # one logit per (centre, context) pair
        return (self.centre(c) * self.context(o)).sum(-1)

model = SkipGram(len(vocab), 16)
opt = torch.optim.Adam(model.parameters(), lr=0.02)
for step in range(301):
    negatives = torch.randint(0, len(vocab), (len(centre), 5))          # 5 noise words per pair
    pos = F.logsigmoid(model(centre, context))
    neg = F.logsigmoid(-model(centre[:, None], negatives)).sum(1)
    loss = -(pos + neg).mean()
    opt.zero_grad(); loss.backward(); opt.step()
    if step % 100 == 0:
        print(f"step {step:3d}  loss {loss.item():.3f}")

v = F.normalize(model.centre.weight.detach(), dim=1)
for a, b in [("king", "queen"), ("king", "mouse"), ("dog", "cat")]:
    print(f"cos({a}, {b}) = {(v[idx[a]] @ v[idx[b]]).item():.2f}")'''
CODE["712"] = '''from collections import Counter
import math

def ngrams(tokens, n):
    return Counter(tuple(tokens[i:i+n]) for i in range(len(tokens) - n + 1))

def bleu(reference, candidate, max_n=4, smooth=False):
    ref, cand = reference.lower().split(), candidate.lower().split()
    bp = min(1.0, math.exp(1 - len(ref) / len(cand)))
    logs = []
    for n in range(1, max_n + 1):
        r, c = ngrams(ref, n), ngrams(cand, n)
        matched = sum((c & r).values())            # & takes the minimum count: clipping
        total = sum(c.values())
        if smooth and n > 1:                       # add-one smoothing for n > 1
            matched, total = matched + 1, total + 1
        print(f"   {n}-gram precision {matched}/{total}")
        if matched == 0:
            return 0.0
        logs.append(math.log(matched / total))
    return bp * math.exp(sum(logs) / max_n)

ref, cand = "the cat is on the mat", "the cat sits on the mat"
print(f"unsmoothed BLEU-4: {bleu(ref, cand):.4f}")
print(f"smoothed BLEU-4:   {bleu(ref, cand, smooth=True):.4f}")'''
CODE["713"] = '''from collections import Counter

def rouge_n(reference, hypothesis, n=1):
    def grams(text):
        t = text.lower().split()
        return Counter(tuple(t[i:i+n]) for i in range(len(t) - n + 1))
    ref, hyp = grams(reference), grams(hypothesis)
    overlap = sum((ref & hyp).values())            # clipped counts, not a set intersection
    p = overlap / max(sum(hyp.values()), 1)
    r = overlap / max(sum(ref.values()), 1)
    f = 2 * p * r / (p + r) if overlap else 0.0
    return p, r, f

ref = "the cat is sitting on the mat"
hyp = "the cat sat on the mat quietly"
for n in (1, 2):
    p, r, f = rouge_n(ref, hyp, n)
    print(f"ROUGE-{n}: P={p:.3f} R={r:.3f} F1={f:.3f}")'''
CODE["718"] = '''import random
random.seed(5)

def synonym_replace(text, synonyms, n=1):
    words = text.split()
    candidates = [i for i, w in enumerate(words) if w.lower() in synonyms]
    for i in random.sample(candidates, min(n, len(candidates))):    # only replaceable positions
        words[i] = random.choice(synonyms[words[i].lower()])
    return " ".join(words)

def random_swap(text):
    words = text.split()
    i, j = random.sample(range(len(words)), 2)
    words[i], words[j] = words[j], words[i]
    return " ".join(words)

def random_deletion(text, p=0.1):
    words = text.split()
    return " ".join(w for w in words if random.random() > p) or random.choice(words)

synonyms = {"good": ["great", "excellent", "nice"], "fast": ["quick", "rapid", "swift"]}
text = "this is not a good and fast model"
print(f"original:  {text}")
print(f"synonym:   {synonym_replace(text, synonyms)}")
print(f"swap:      {random_swap(text)}")
for _ in range(4):
    out = random_deletion(text, p=0.3)
    print(f"deletion:  {out}" + ("" if "not" in out.split() else "     <- 'not' is gone: the label may have flipped"))'''
CODE["719"] = '''import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer

docs = ["machine learning trains models on data", "deep learning trains neural models on data",
        "a neural network is a deep learning model", "statistical learning fits models to data",
        "the chef cooks pasta with tomato sauce", "bake the bread with flour and butter",
        "tomato soup and fresh bread", "the recipe needs butter and flour"]
tfidf = TfidfVectorizer(stop_words="english")
X = tfidf.fit_transform(docs)
svd = TruncatedSVD(n_components=2, random_state=0).fit(X)

def embed(text):
    return svd.transform(tfidf.transform([text]))[0]

def cos(a, b):
    return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12))

pairs = [("machine learning", "neural network"), ("machine learning", "bread and butter"), ("tomato pasta", "flour")]
for a, b in pairs:
    sparse = (tfidf.transform([a]) @ tfidf.transform([b]).T).toarray()[0, 0]
    print(f"{a!r:20} vs {b!r:20} TF-IDF {sparse:.2f}   LSA {cos(embed(a), embed(b)):.2f}")'''
CODE["720"] = '''import math

# P(next | current) for a tiny language model
P = {"<s>": {"the": 0.6, "a": 0.4},
     "the": {"dog": 0.4, "cat": 0.35, "nice": 0.25},
     "a":   {"nice": 0.9, "dog": 0.1},
     "nice": {"house": 0.9, "dog": 0.1},
     "dog": {"</s>": 1.0}, "cat": {"</s>": 1.0}, "house": {"</s>": 1.0}}

def beam_search(width, max_len=6):
    beams, finished = [(0.0, ["<s>"])], []
    for _ in range(max_len):
        grown = [(score + math.log(p), seq + [w]) for score, seq in beams for w, p in P[seq[-1]].items()]
        grown.sort(key=lambda b: -b[0])
        beams = []
        for score, seq in grown[:width]:
            (finished if seq[-1] == "</s>" else beams).append((score, seq))   # finished beams stop growing
        if not beams:
            break
    return max(finished)

for width in (1, 2, 3):
    score, seq = beam_search(width)
    print(f"width {width}: {' '.join(seq[1:-1]):15} probability {math.exp(score):.3f}")'''
CODE["727"] = '''import torch
torch.manual_seed(0)

def precompute_rope(dim, max_len=512, base=10000):
    freqs = 1.0 / base ** (torch.arange(0, dim, 2).float() / dim)
    angles = torch.outer(torch.arange(max_len).float(), freqs)
    angles = angles.repeat_interleave(2, dim=-1)       # dims (0,1) share an angle, (2,3) the next one
    return angles.cos(), angles.sin()

def apply_rope(x, cos, sin):                           # x: (..., seq, dim)
    x1, x2 = x[..., ::2], x[..., 1::2]
    rotated = torch.stack([-x2, x1], dim=-1).flatten(-2)
    return x * cos + rotated * sin

cos, sin = precompute_rope(64)
q, k = torch.randn(64), torch.randn(64)
def score(m, n):                                       # q at position m, k at position n
    return (apply_rope(q, cos[m], sin[m]) @ apply_rope(k, cos[n], sin[n])).item()

print(f"norm before {q.norm():.4f}, after {apply_rope(q, cos[7], sin[7]).norm():.4f}")
for m, n in [(5, 2), (105, 102), (400, 397), (5, 4)]:
    print(f"positions {m:3d},{n:3d}  distance {m-n}  score {score(m, n):.4f}")'''
CODE["728"] = '''import torch
import torch.nn as nn
import torch.nn.functional as F
torch.manual_seed(0)

class CachedSelfAttention(nn.Module):
    def __init__(self, d_model=64, heads=4):
        super().__init__()
        self.h, self.dk = heads, d_model // heads
        self.qkv, self.out = nn.Linear(d_model, 3 * d_model), nn.Linear(d_model, d_model)

    def forward(self, x, cache=None):
        B, T, D = x.shape
        q, k, v = (t.view(B, T, self.h, self.dk).transpose(1, 2) for t in self.qkv(x).chunk(3, -1))
        if cache is not None:                          # append the PROJECTED keys and values
            k, v = torch.cat([cache[0], k], 2), torch.cat([cache[1], v], 2)
        y = F.scaled_dot_product_attention(q, k, v, is_causal=cache is None)
        return self.out(y.transpose(1, 2).reshape(B, T, D)), (k, v)

attn = CachedSelfAttention().eval()
x = torch.randn(1, 11, 64)
with torch.no_grad():
    full, _ = attn(x)                                  # all 11 tokens at once
    _, cache = attn(x[:, :10])                         # prefill 10 tokens
    step, cache = attn(x[:, 10:], cache)               # decode 1 token
print("cached keys:", tuple(cache[0].shape))
print("same as the full pass:", torch.allclose(step[:, 0], full[:, 10], atol=1e-6))'''
NOTE = {l.split("|")[0]: l.split("|")[1:] for l in r'''701|beginner|The pattern `[^a-zA-Z\s]` deletes every accented letter, digit and non-Latin script, so `café` becomes `caf`. Use `\w` with Unicode, or keep the text and let a subword tokenizer handle it.
702|beginner|The vector length equals the vocabulary size and word order is lost: "dog bites man" and "man bites dog" give identical vectors.
703|beginner|Compare with scikit-learn before relying on it: `TfidfVectorizer` uses a smoothed IDF, `ln((1+N)/(1+df)) + 1`, and L2-normalises each row, so its numbers differ from the textbook formula.
704|intermediate|This trains with the negative-sampling loss. On a corpus of 24 tokens the cosines only show that the mechanism runs; Lesson 1.11 measures skip-gram on 4.6 million words.
705|beginner|An unseen n-gram gets probability zero without smoothing, and one zero makes the probability of the whole sentence zero.
712|intermediate|Five of the six words match and the sentence is close to the reference, yet unsmoothed BLEU-4 is **zero** because no 4-gram matches. This is why sentence-level BLEU needs smoothing and why BLEU is normally reported for a whole test set.
713|intermediate|`Counter & Counter` takes the minimum count, so the repeated "the" counts twice. A set intersection would count it once and give 0.571 in place of 0.714.
717|beginner|The profiles come from one sentence per language, so this only works on easy inputs. Real profiles use thousands of sentences and report a confidence.
718|beginner|Augmentation is safe only if the label survives. Deleting "not" reverses a sentiment label, so inspect a sample before training on augmented text.
719|intermediate|"machine learning" and "neural network" share no words, so TF-IDF scores them 0. LSA places them together because they occur with the same words across the documents. With only two components the space has room for about two topics, which is why the LSA scores come out as 0 or 1.
720|intermediate|Greedy search (width 1) takes "the" because 0.6 beats 0.4, and ends with a less probable sentence than width 2 finds.
727|advanced|The score depends only on the **distance** between the two positions, and the norm is unchanged. A common bug is pairing interleaved dimensions with `repeat(1, 2)` angles: the code still runs and the shapes still match, but this check fails.
728|advanced|The cache holds projected keys and values, not the raw inputs. The equality test is the one to keep: a wrong cache usually produces fluent but different text, not an error.
730|intermediate|The vectors are random, so the ranking means nothing here. The program shows only the retrieval mechanics; replace the random vectors with a sentence encoder (Lesson 5.11).
731|intermediate|WordPiece is greedy longest match from the left. The reference implementation returns a single `[UNK]` for the **whole word** if any part fails; this version keeps the pieces found before the failure.
732|intermediate|The decoder receives the target sequence (teacher forcing). At inference there is no target, so the model must feed back its own output. Lesson 3.10 builds that loop.
733|advanced|Viterbi keeps the best score per tag at each step, so it costs O(T·K²) rather than Kᵀ. The transitions are random here; a trained CRF learns them jointly with the emissions.
734|beginner|Overlap protects a sentence that falls on a boundary, at the cost of storing some words twice.
735|beginner|The list contains "not" and "no". For sentiment, removing them reverses the meaning of the sentence.
736|beginner|"running" becomes "runn" because nothing undoes the doubled consonant. The Porter stemmer has rules for that; a lemmatizer returns a dictionary word.
737|beginner|The loop stops at the last full window. If the stride does not line up with the length, the final tokens are dropped, so production code adds one last window.
738|intermediate|The encoder is untrained and its dropout is active, so the similarity is meaningless: call `model.eval()`, and mask padding before taking the mean.
739|advanced|Attention pooling happens twice: words to sentence, then sentences to document. The weights can be inspected, but a high weight is not proof that a word caused the prediction.
740|intermediate|The bi-encoder can store document vectors in advance; the cross-encoder must run once per query and document pair. Both are untrained here, so only the shapes are informative.'''.split("\n")}
LV = dict(x.split(":") for x in "706:beginner 707:intermediate 708:intermediate 709:intermediate 710:intermediate 711:advanced 714:intermediate 715:intermediate 716:intermediate 721:intermediate 722:advanced 723:advanced 724:advanced 725:advanced 726:advanced 729:intermediate".split())
def run(code):
    f = os.path.join(tempfile.mkdtemp(), "prog.py"); open(f, "w", encoding="utf8").write(code)
    r = subprocess.run([sys.executable, "-X", "utf8", f], capture_output=True, text=True, encoding="utf8")
    assert r.returncode == 0, r.stderr
    return r.stdout.rstrip()
for p in ("p1.1", "p1.2"):
    s = open(D + p + ".js", encoding="utf8").read(); i = s.index("EC.receiveLesson(") + 17
    L = json.loads(s[i:s.rindex(")")])
    for b in L["blocks"]:
        if b["t"] != "drill": continue
        n = b["n"]; b["level"] = (NOTE.get(n) or [LV.get(n)])[0]
        assert b["level"], (n, b["q"])
        if n in CODE:
            out = run(CODE[n]); print("==", n, b["q"]); print(out)
            b["body"] = [{"t": "code", "lang": "python", "code": CODE[n]}, {"t": "out", "label": "Output when run", "text": out}]
        b["body"] = [x for x in b["body"] if x["t"] != "p"]
        if n in NOTE: b["body"].append({"t": "p", "text": NOTE[n][1]})
    open(D + p + ".js", "w", encoding="utf8", newline="\n").write(s[:i] + json.dumps(L, ensure_ascii=False, indent=1) + ");\n")
