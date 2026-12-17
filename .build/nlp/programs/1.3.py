# %% 1 | table
[["Scheme", "Typical vocabulary", "A word never seen in training"],
 ["Word-level", "Very large", "Lost: it becomes `[UNK]`"],
 ["Character-level", "A few hundred symbols", "Fine, unless the character itself is new"],
 ["BPE", "30,000 to 50,000", "Split into known pieces"],
 ["WordPiece", "About 30,000", "Split into known pieces; a new character gives `[UNK]`"],
 ["Unigram (SentencePiece)", "32,000 to 64,000", "Split into known pieces"],
 ["Byte-level BPE", "50,000 to 200,000", "Always representable, since every text is bytes"]]

# %% 2 | Three merges, with every pair count (executed)
from collections import Counter
corpus = {"hug": 10, "pug": 5, "pun": 12, "bun": 4, "hugs": 5}
words = {w: list(w) for w in corpus}
merges = []
print("base vocabulary:", sorted({c for w in corpus for c in w}))

def pair_counts():
    counts = Counter()
    for w, freq in corpus.items():
        for pair in zip(words[w], words[w][1:]):
            counts[pair] += freq                          # weighted by how often the word occurs
    return counts

for step in range(1, 4):
    counts = pair_counts()
    (a, b), n = counts.most_common(1)[0]
    print(f"\nround {step}:", "  ".join(f"({x},{y})={c}" for (x, y), c in counts.most_common(4)))
    for w, s in words.items():
        i = 0
        while i < len(s) - 1:
            if (s[i], s[i + 1]) == (a, b): s[i:i + 2] = [a + b]
            i += 1
    merges.append((a, b))
    print(f"  merge {a} + {b} -> {a + b}:", "  ".join(f"{'·'.join(s)}({corpus[w]})" for w, s in words.items()))

# %% 3 | What the tokeniser has learned (executed)
vocab = sorted({c for w in corpus for c in w} | {a + b for a, b in merges})
print("merges, in order:", merges)
print("vocabulary:", vocab)

# %% 4 | Encode words, seen and unseen (executed)
def encode(word):
    s = list(word)
    for a, b in merges:                                   # the rules, in the order they were learned
        i = 0
        while i < len(s) - 1:
            if (s[i], s[i + 1]) == (a, b): s[i:i + 2] = [a + b]
            else: i += 1
    return s
for w in ("hugs", "bug", "pun", "mug"):
    pieces = encode(w)
    print(f"{w:5s} -> {pieces}   not in the vocabulary: {[p for p in pieces if p not in vocab]}")

# %% 5 | The same idea, starting from bytes (executed)
text = "Müller 😀"
print(len(text), "characters,", len(text.encode("utf-8")), "bytes:", list(text.encode("utf-8")))

# %% 6 | The first merge, by BPE's rule and by WordPiece's (executed)
words = {w: list(w) for w in corpus}
counts, single = pair_counts(), Counter()
for w, freq in corpus.items():
    for c in w: single[c] += freq
score = {p: n / (single[p[0]] * single[p[1]]) for p, n in counts.items()}
for p, n in counts.most_common():
    print(f"({p[0]},{p[1]})  count {n:2d}   count / (count({p[0]}) x count({p[1]})) = {n}/{single[p[0]] * single[p[1]]} = {score[p]:.4f}")
print("BPE merges", max(counts, key=counts.get), "  WordPiece merges", max(score, key=score.get))

# %% 7 | Two real tokenisers on the same words (executed)
from transformers import AutoTokenizer
bert, gpt2 = AutoTokenizer.from_pretrained("bert-base-uncased"), AutoTokenizer.from_pretrained("gpt2")
for name, tok in (("BERT, WordPiece", bert), ("GPT-2, byte-level BPE", gpt2)):
    print(f"{name:22s} vocabulary {tok.vocab_size:,}   {tok.tokenize('unbelievably transformative')}")
ids = bert("Hello, world!")["input_ids"]
print("\nBERT ids:", ids, "=", bert.convert_ids_to_tokens(ids))
print("decoded :", bert.decode(ids))

# %% 8 | Spaces, emoji and Chinese in GPT-2 (executed)
for t in ("Hello world", " Hello world", "Müller 😀 你好"):
    ids = gpt2(t)["input_ids"]
    print(f"{t!r:18} {len(t):2d} characters -> {len(ids):2d} tokens  {gpt2.convert_ids_to_tokens(ids)}")
