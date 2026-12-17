# %% 1 | One text, one flag at a time (executed)
import re, string, unicodedata
text = "<b>Email</b> me at a@b.com or see https://x.co -- costs $30.50! Great…"
steps = [("unicode NFKD", lambda t: unicodedata.normalize("NFKD", t)),
         ("html", lambda t: re.sub(r"<[^>]+>", " ", t)),
         ("urls", lambda t: re.sub(r"https?://\S+|www\.\S+", " ", t)),
         ("emails", lambda t: re.sub(r"\S+@\S+\.\S+", " ", t)),
         ("lowercase", str.lower),
         ("punctuation", lambda t: t.translate(str.maketrans("", "", string.punctuation))),
         ("whitespace", lambda t: re.sub(r"\s+", " ", t).strip())]
print(f"{'raw':14s}{text!r}")
for name, step in steps:
    text = step(text)
    print(f"{'+' + name:14s}{text!r}")

# %% 2 | Porter and Snowball on seven words (executed)
from nltk.stem import PorterStemmer, SnowballStemmer
porter, snowball = PorterStemmer(), SnowballStemmer("english")
print(f"{'word':12s}{'porter':12s}{'snowball':12s}")
for w in "running studies better generously children was mice".split():
    print(f"{w:12s}{porter.stem(w):12s}{snowball.stem(w):12s}")

# %% 3 | WordNet lemmas, with and without the right part of speech (executed)
import nltk
nltk.download("wordnet", quiet=True)
from nltk.stem import WordNetLemmatizer
lemma = WordNetLemmatizer().lemmatize
for word, pos in (("better", "a"), ("running", "v"), ("studies", "v"), ("children", "n"), ("mice", "n"), ("was", "v"), ("running", "n")):
    print(f"{word:9s} pos={pos}    -> {lemma(word, pos=pos)}")
print(f"{'better':9s} (no pos) -> {lemma('better')}     the default is noun")
