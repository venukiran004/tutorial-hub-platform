# %% 1 | One sentence through the classical pipeline (executed)
import re
raw = "  The CEO of OpenAI didn't visit NYC's offices in 2024 -- he e-mailed instead!  "
STOP = {"the", "of", "in", "he", "instead", "a", "is", "this", "not", "who"}     # a short list; NLTK's has about 200

stripped = raw.strip()
lower = stripped.lower()
tokens = re.findall(r"[a-z0-9']+", lower)
content = [t for t in tokens if t not in STOP]
for name, value in (("raw", raw), ("strip", stripped), ("lowercase", lower), ("tokenize", tokens), ("stopwords out", content)):
    print(f"{name:14s}: {value!r}")
print(f"{len(tokens)} tokens -> {len(content)} after stopword removal ({1 - len(content) / len(tokens):.0%} discarded)")

# %% 2 | The same character class on the difficult words (executed)
for word in ("CEO", "NYC's", "didn't", "e-mailed", "2024", "--", "instead!"):
    print(f"{word!r:11} -> {re.findall(r"[a-z0-9']+", word.lower())}")

# %% 3 | Stopword removal on two tasks (executed)
def remove_stopwords(text):
    return " ".join(w for w in text.split() if w not in STOP)
for task, text in (("sentiment", "this movie is not good"), ("sentiment", "this movie is good"), ("question answering", "who is the ceo of openai")):
    print(f"{task:18s} {text!r:27} -> {remove_stopwords(text)!r}")

# %% 4 | Distinct words before and after lowercasing (executed)
corpus = ["The cat Sat on the mat", "A CAT is sitting on a Mat", "Cats sat on mats", "a cat sat on the mat"]
types = lambda texts: sorted({w for t in texts for w in t.split()})
before, after = types(corpus), types([t.lower() for t in corpus])
print(len(before), "types:", before)
print(len(after), "types:", after)
print(f"lowercasing removed {1 - len(after) / len(before):.0%} of the vocabulary")

# %% 5 | table
[["Group", "What goes in and out", "Tasks"],
 ["Understanding (NLU)", "Text in, a label or structure out", "Text classification, sentiment analysis, NER, part-of-speech tagging, parsing"],
 ["Generation (NLG)", "Something in, text out", "Summarisation, machine translation, text generation, paraphrasing"],
 ["Both", "The model must understand an input and then write", "Question answering, conversational AI, information extraction into prose"]]
