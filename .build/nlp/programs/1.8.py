# %% 1 | Every word with its two tags (executed)
import spacy
nlp = spacy.load("en_core_web_sm")                  # python -m spacy download en_core_web_sm
for t in nlp("The quick brown fox jumps over the lazy dog"):
    print(f"{t.text:7s} {t.pos_:5s} {t.tag_:4s} {spacy.explain(t.tag_).split(" (")[0]}")

# %% 2 | The same word with two tags (executed)
for text, word in (("I book a flight", "book"), ("I read the book", "book"), ("They will play", "play"), ("It was a play", "play"), ("The duck can fly", "duck"), ("I duck under it", "duck")):
    t = next(t for t in nlp(text) if t.text == word)
    print(f"{text!r:20} {word} -> {t.pos_} ({t.tag_})")

# %% 3 | A dependency tree (executed)
for t in nlp("The cat chased the mouse across the garden"):
    print(f"{t.text:7s} --{t.dep_:6s}--> {t.head.text}")

# %% 4 | Two sentences with the same words (executed)
def extract_svo(doc):
    return [(s.text, v.text, o.text) for v in doc if v.pos_ == "VERB"
            for s in v.children if s.dep_ == "nsubj" for o in v.children if o.dep_ == "dobj"]
for s in ("The cat chased the mouse", "The mouse chased the cat"):
    print(f"{s!r}  bag of words {sorted(s.lower().split())}  subject, verb, object {extract_svo(nlp(s))}")

# %% 5 | How far apart are subject and verb? (executed)
doc = nlp("The engineers who joined the company last year from several different teams were promoted")
for t in doc:
    if t.dep_ in ("nsubj", "nsubjpass") and t.text == "engineers":
        print(f"{t.text} --{t.dep_}--> {t.head.text}, {t.head.i - t.i} tokens apart")

# %% 6 | Noun chunks (executed)
for c in nlp("Machine learning engineers at Google build large-scale recommendation systems").noun_chunks:
    print(f"{c.text:36s} head {c.root.text:10s} role {c.root.dep_}")
