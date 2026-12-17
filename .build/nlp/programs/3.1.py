# %% 1 | Load a pipeline and list it (executed)
import spacy
nlp = spacy.load("en_core_web_sm")
print(f"spaCy {spacy.__version__}, model {nlp.meta['version']}")
for name, component in nlp.pipeline:
    print(f"  {name:16s} {type(component).__name__}")

# %% out:the sentence
# %% 2 | Views, not copies (executed)
token, span = doc[3], doc[0:2]
print(type(doc).__name__, type(token).__name__, type(span).__name__)
print("token.doc is doc:", token.doc is doc, "  span.doc is doc:", span.doc is doc)
print(f"token.i = {token.i}, token.idx = {token.idx}, text[17:19] = {doc.text[17:19]!r}")

# %% 3 | Two levers, timed (executed)
import time
texts = ["Apple is looking at buying U.K. startup for $1 billion"] * 500
list(nlp.pipe(texts[:50]))                                     # warm up
for off in ([], ["parser"], ["parser", "ner"], ["parser", "ner", "tagger", "lemmatizer", "attribute_ruler"]):
    with nlp.select_pipes(disable=off):
        start = time.perf_counter()
        for t in texts[:200]: nlp(t)
        print(f"200 documents, {len(off)} components off: {time.perf_counter() - start:.2f} s")
start = time.perf_counter(); _ = [nlp(t) for t in texts]; loop = time.perf_counter() - start
start = time.perf_counter(); _ = list(nlp.pipe(texts)); pipe = time.perf_counter() - start
print(f"500 documents: one at a time {loop:.2f} s, nlp.pipe {pipe:.2f} s  ({loop / pipe:.1f}x faster)")

# %% use
a custom component
# %% after:a custom component | Running the component (executed)
print(nlp.pipe_names)
for text in ("This is a great product with amazing features", "This is the worst thing I have ever bought",
             "The product arrived on Tuesday", "This is not good at all"):
    print(f"{text:48s} {nlp(text)._.sentiment}")

# %% out:Matcher: token-level patterns
# %% 4 | 5,000 patterns, both matchers (executed)
terms = [f"term{i} phrase{i}" for i in range(4999)] + ["machine learning"]
doc = nlp("The team used machine learning to sort the incoming support tickets today")
a = Matcher(nlp.vocab); b = PhraseMatcher(nlp.vocab, attr="LOWER")
for i, t in enumerate(terms): a.add(str(i), [[{"LOWER": w} for w in t.split()]])
b.add("TERMS", [nlp.make_doc(t) for t in terms])
for name, m, runs in (("Matcher", a, 200), ("PhraseMatcher", b, 20000)):
    start = time.perf_counter()
    for _ in range(runs): found = m(doc)
    print(f"{name:14s} {(time.perf_counter() - start) / runs * 1000:8.4f} ms per document, {len(found)} match")
