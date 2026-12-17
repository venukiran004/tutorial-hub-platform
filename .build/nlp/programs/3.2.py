# %% out:the worked example
# %% 1 | The same sentence through spaCy (executed)
import spacy
nlp = spacy.load("en_core_web_sm")
for e in nlp(text).ents: print(e.text, e.label_)

# %% 2 | Two stemmers and a lemmatiser (executed)
from nltk.stem import PorterStemmer, SnowballStemmer, WordNetLemmatizer
porter, snowball, wn = PorterStemmer(), SnowballStemmer("english"), WordNetLemmatizer()
print(f"{'word':12s}{'porter':12s}{'snowball':12s}{'as noun':12s}{'as verb':12s}")
for w in "running runs ran better studies studying caresses ponies was universal university universe".split():
    print(f"{w:12s}{porter.stem(w):12s}{snowball.stem(w):12s}{wn.lemmatize(w, 'n'):12s}{wn.lemmatize(w, 'v'):12s}")

# %% 3 | Senses, distances and relations (executed)
from nltk.corpus import wordnet
bank = wordnet.synsets("bank")
print(f"bank has {len(bank)} synsets, run has {len(wordnet.synsets('run'))}")
for s in bank[:3]: print(f"  {s.name():38s} {s.definition()[:60]}")
dog, cat, car = (wordnet.synset(n) for n in ("dog.n.01", "cat.n.01", "car.n.01"))
print(f"path similarity: dog/cat {dog.path_similarity(cat):.4f}, dog/car {dog.path_similarity(car):.4f}")
print(" -> ".join(s.name().split(".")[0] for s in dog.hypernym_paths()[-1]))
good = wordnet.synset("good.a.01").lemmas()[0]
print("antonym of good:", good.antonyms()[0].name())

# %% use
PMI over a real corpus
# %% after:PMI over a real corpus | PMI against raw frequency (executed)
print(f"{len(words):,} alphabetic tokens")
print("by PMI      :", ", ".join(" ".join(p) for p in finder.nbest(BigramAssocMeasures.pmi, 8)))
print("by frequency:", ", ".join(" ".join(p) for p in finder.nbest(BigramAssocMeasures.raw_freq, 8)))

# %% 4 | Timing the same work in both (executed)
import time
docs = ["The committee approved the new budget after a long and difficult debate on Tuesday evening."] * 300
def timed(f):
    f(); start = time.perf_counter(); f(); return time.perf_counter() - start
only_tagger = spacy.load("en_core_web_sm", exclude=["parser", "ner", "lemmatizer", "attribute_ruler"])
for name, f, g in (("tokenise", lambda: [word_tokenize(d) for d in docs], lambda: [nlp.make_doc(d) for d in docs]),
                   ("tokenise and tag", lambda: [pos_tag(word_tokenize(d)) for d in docs], lambda: list(only_tagger.pipe(docs)))):
    a, b = timed(f), timed(g)
    print(f"{name:17s} NLTK {a:.3f} s   spaCy {b:.3f} s")
