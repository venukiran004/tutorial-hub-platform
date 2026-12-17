# %% 1 | N-grams and the probabilities they give (executed)
from collections import Counter
tokens = "the cat sat on the mat".split()
ngrams = lambda t, n: list(zip(*(t[i:] for i in range(n))))
for n in (1, 2, 3): print(f"{n}-grams ({len(ngrams(tokens, n))}): {ngrams(tokens, n)[:3]} ...")
bi = Counter(ngrams(tokens, 2)); contexts = Counter(a for a, _ in bi.elements())
for w in ("cat", "mat"): print(f"P({w} | the) = {bi['the', w]}/{contexts['the']} = {bi['the', w] / contexts['the']}")

# %% 2 | A bigram model on four sentences (executed)
train = ["the cat sat on the mat", "the dog sat on the rug", "the cat chased the mouse", "the cat sat on the sofa"]
unigram, bigram = Counter(), Counter()
for s in train:
    t = s.split(); unigram.update(t); bigram.update(zip(t, t[1:]))
for w in ("sat", "chased", "flew"): print(f"P({w:6s} | cat) = {bigram['cat', w]}/{unigram['cat']} = {bigram['cat', w] / unigram['cat']:.4f}")

# %% after:The implementation | Add-one smoothing on the same counts (executed)
V = len(unigram)
def prob(word, context):
    """P(word | context) with add-1 smoothing."""
    return (bigram[context, word] + 1) / (unigram[context] + V)
for w in ("sat", "chased", "flew"): print(f"P({w:6s} | cat) = ({bigram['cat', w]}+1)/({unigram['cat']}+{V}) = {prob(w, 'cat'):.4f}")
seen = prob("sat", "cat") + prob("chased", "cat")
print(f"the two continuations that were seen keep {seen:.3f} of the probability, down from 1.000")

# %% 3 | Perplexity on seen and unseen sentences (executed)
import math
def perplexity(sentences, p):
    logs = [math.log2(p(b, a)) for s in sentences for a, b in zip(s.split(), s.split()[1:])]
    return 2 ** (-sum(logs) / len(logs))
held_out = ["the dog chased the cat", "the mouse sat on the rug"]
print(f"training sentences: {perplexity(train, prob):.2f}")
print(f"held-out sentences: {perplexity(held_out, prob):.2f}")
print(f"uniform guessing over {V} words: {V}")

# %% 4 | How many n-grams are possible, and how many does a real corpus contain? (executed)
import nltk
nltk.download("brown", quiet=True)
words = [w.lower() for w in nltk.corpus.brown.words()]
vocabulary = len(set(words))
print(f"Brown corpus: {len(words):,} words, {vocabulary:,} distinct")
for n in (1, 2, 3, 4):
    found = Counter(ngrams(words, n))
    once = sum(c == 1 for c in found.values())
    print(f"{n}-grams: {vocabulary ** n:.1e} possible, {len(found):,} found, {once / len(found):.0%} of those only once")
