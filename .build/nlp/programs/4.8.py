# %% 0 | hidden
import collections
# %% 1 | Four words, split into characters (executed)
corpus = {"low": 5, "lowest": 2, "newer": 6, "wider": 3}
vocab = {tuple(w) + ("</w>",): n for w, n in corpus.items()}
for w, n in vocab.items(): print(n, "x", " ".join(w))

# %% use
counting pairs and merging
# %% after:counting pairs and merging | The first pair counts (executed)
for pair, n in pair_counts(vocab).most_common(): print(pair, n)

# %% 2 | Merge the most frequent pair, seven times (executed)
merges, words = [], vocab
for step in range(1, 8):
    pair, n = pair_counts(words).most_common(1)[0]
    words = merge(words, pair); merges.append(pair)
    print(f"merge {step}: {pair[0]} + {pair[1]} -> {pair[0] + pair[1]:9s} seen {n} times")
print([" ".join(w) for w in words])

# %% 3 | Encode words that were never in the corpus (executed)
def encode(word):
    """Replay the learned merges, in the order they were learned."""
    w = {tuple(word) + ("</w>",): 1}
    for pair in merges: w = merge(w, pair)
    return list(next(iter(w)))
for word in ("newer", "lower", "lowest", "widest"): print(f"{word:7s} {len(encode(word))} tokens  {encode(word)}")

# %% 4 | Three released tokenisers on one sentence (executed)
from transformers import AutoTokenizer
toks = {n: AutoTokenizer.from_pretrained(n) for n in ("bert-base-uncased", "gpt2", "roberta-base")}
text = "I love transformer models!"
for name, t in toks.items():
    ids = t(text)["input_ids"]
    print(f"{name:18s} {len(ids)} ids  {t.convert_ids_to_tokens(ids)}")
    print(f"{'':18s} {ids}")

# %% 5 | What the same characters cost (executed)
samples = {"plain English": "The quick brown fox jumps over the lazy dog.",
           "code": "def mean(xs): return sum(xs) / len(xs) if xs else 0.0",
           "numbers": "3.14159, 2.71828, 1.41421, 1.61803 and 0.57722.",
           "German": "Donaudampfschifffahrtsgesellschaftskapitän",
           "emoji": "Great job 🎉🎉🚀🔥",
           "Hindi": "मुझे चाय पसंद है"}
print(f"{'text':14s} characters   BERT   GPT-2   RoBERTa   [UNK] in BERT")
for name, s in samples.items():
    n = [len(t(s, add_special_tokens=False)["input_ids"]) for t in toks.values()]
    unknown = toks["bert-base-uncased"].tokenize(s).count("[UNK]")
    print(f"{name:14s} {len(s):10d}   {n[0]:4d}   {n[1]:5d}   {n[2]:7d}   {unknown:13d}")

# %% 6 | Vocabulary sizes, read from the tokenisers (executed)
import tiktoken
sizes = {"BERT (WordPiece)": toks["bert-base-uncased"].vocab_size, "GPT-2 (byte-level BPE)": toks["gpt2"].vocab_size,
         "T5 (SentencePiece Unigram)": AutoTokenizer.from_pretrained("t5-small").vocab_size,
         "GPT-4 (cl100k_base)": tiktoken.get_encoding("cl100k_base").n_vocab, "GPT-4o (o200k_base)": tiktoken.get_encoding("o200k_base").n_vocab}
for name, n in sizes.items(): print(f"{name:27s} {n:>7,}")
