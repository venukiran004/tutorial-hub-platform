/* ============================================================================
   LESSON 3.1 — NLP with spaCy
   The pipeline, the Doc/Token/Span object model, a custom component and
   both matchers are run and timed (n31.py).
   ========================================================================= */
EC.receiveLesson({
  id: "3.1",

  lede: "**PhraseMatcher matched 5,000 terms about 1,200 times faster than Matcher, finding exactly the same match.** 0.83 ms per document against 0.0007 ms. That gap is the whole lesson in miniature: spaCy gives you several ways to do the same thing and they are not interchangeable at scale. This lesson takes the pipeline apart: what the components are, what `Doc`, `Token` and `Span` hold, how to add your own component and how to make it fast.",

  objectives: [
    "Read `nlp.pipe_names` and explain what each component contributes",
    "Describe the Doc/Token/Span object model and why tokens are views, not strings",
    "Disable components and batch with `nlp.pipe`, and know what each buys",
    "Write and register a custom pipeline component with a custom attribute",
    "Choose between Matcher and PhraseMatcher from the pattern count"
  ],

  prerequisites: ["2.8", "1.2"],

  blocks: [

    { t: "h2", n: "01", text: "The pipeline is a list", id: "pipeline" },

    {"kind": "layers", "title": "Six components, one shared encoder, and the order is a dependency graph", "caption": "**`tok2vec` computes the token vectors every downstream component reads — shared, so the encoder runs once rather than per component**, which is why §04's timings behave the way they do. And the order is not arbitrary: **the lemmatiser needs the POS tag, which is why it runs after the tagger**, and `attribute_ruler` sits between them applying rule-based fixes over the statistical output. **Nothing here is hidden — you can print the list, reorder it, remove from it and add to it.**", "items": [{"label": "tok2vec", "sub": "the token vectors everything else reads", "tone": "violet", "side": "shared"}, {"label": "tagger", "sub": "token.tag_, the fine Penn Treebank tag", "tone": "good", "side": "statistical"}, {"label": "parser", "sub": "token.dep_, token.head - and doc.sents", "tone": "good", "side": "expensive"}, {"label": "attribute_ruler", "sub": "rule fixes, and tag_ -> pos_", "tone": "accent", "side": "rules"}, {"label": "lemmatiser", "sub": "needs the POS tag - hence the order", "tone": "accent", "side": "dependent"}, {"label": "ner", "sub": "doc.ents, as spans", "tone": "good", "side": "expensive"}], "t": "diagram", "id": "dg-3_1-01-0"},











    { t: "p", text: "`spacy.load` returns a `Language` object, and calling it runs the text through an ordered list of components. Each one annotates the same `Doc` in place and passes it along. Nothing here is hidden — you can print the list, reorder it, remove from it and add to it." },

    /* program:1 */ { t: "code", lang: "python", title: "Load a pipeline and list it (executed)", code: `import spacy
nlp = spacy.load("en_core_web_sm")
print(f"spaCy {spacy.__version__}, model {nlp.meta['version']}")
for name, component in nlp.pipeline:
    print(f"  {name:16s} {type(component).__name__}")`,
      out: `spaCy 3.8.21, model 3.8.0
  tok2vec          Tok2Vec
  tagger           Tagger
  parser           DependencyParser
  attribute_ruler  AttributeRuler
  lemmatizer       EnglishLemmatizer
  ner              EntityRecognizer` } /* end program:1 */,

    { t: "dl", items: [
      ["tok2vec", "Computes the token vectors every downstream component reads. Shared, so the encoder runs once rather than per component."],
      ["tagger", "Part-of-speech tags. Fills `token.tag_`, the fine-grained Penn Treebank tag."],
      ["parser", "Dependency parse. Fills `token.dep_` and `token.head`, and it is what makes `doc.sents` available."],
      ["attribute_ruler", "Rule-based fixes over the statistical output, and the mapping from fine tags to coarse `token.pos_`."],
      ["lemmatiser", "Dictionary lemmas, which need the POS tag — which is why it runs after the tagger."],
      ["ner", "Named entity spans. Fills `doc.ents`."]
    ] },

    { t: "callout", kind: "note", title: "Tokenisation is not in that list",
      body: [{ t: "p", text: "The tokeniser is not a pipeline component — it runs first, always, and produces the `Doc` that the components then annotate. That is why you cannot disable it and why `nlp.make_doc(text)` gives you a tokenised `Doc` without running anything else. It is also the fastest path when all you need is tokens." }] },

    { t: "h2", n: "02", text: "One sentence, fully annotated", id: "annotated" },

    {"kind": "trace", "title": "Two details in one annotated sentence", "caption": "**`U.K.` survived as a single token, full stops included — the tokeniser carries exception lists for abbreviations, so it neither splits on that full stop nor treats it as a sentence boundary.** And **`$1 billion` is one entity span covering three tokens**, which is why `doc.ents` yields spans rather than tokens: an entity's boundaries do not have to line up with anything you can read off a single token.", "left": "token or span", "codeW": 150, "vars": ["POS", "dep", "note"], "steps": [{"code": "Apple", "state": ["PROPN", "nsubj", "ORG, chars 0:5"], "tone": "good"}, {"code": "U.K.", "state": ["PROPN", "dobj", "ONE token, full stops kept"], "changed": [1, 2], "tone": "violet", "note": "an abbreviation exception"}, {"code": "$ / 1 / billion", "state": ["SYM NUM NUM", "quantmod compound pobj", "three tokens"], "changed": [0, 1, 2], "tone": "accent"}, {"code": "'$1 billion'", "state": ["-", "-", "ONE entity: MONEY 44:54"], "changed": [2], "tone": "violet", "note": "spans, not tokens"}], "t": "diagram", "id": "dg-3_1-02-1"},











    { t: "code", lang: "python", title: "the sentence", code:
"import spacy\n\nnlp = spacy.load(\"en_core_web_sm\")     # sm: fast. md/lg: vectors. trf: most accurate\ndoc = nlp(\"Apple is looking at buying U.K. startup for $1 billion\")\n\nfor token in doc:\n    print(f\"{token.text:10} {token.pos_:6} {token.dep_:10} \"\n          f\"{token.is_stop} {token.lemma_}\")\n\nfor ent in doc.ents:\n    print(f\"{ent.text:20} {ent.label_:10} ({ent.start_char}:{ent.end_char})\")",
      caption: "Four model sizes ship: `sm` has no word vectors, `md` and `lg` do, and `trf` wraps a transformer. `doc.similarity()` silently degrades on `sm` because there are no vectors to compare." },

    { t: "out", text:
`Apple      PROPN  nsubj      False Apple
is         AUX    aux        True be
looking    VERB   ROOT       False look
at         ADP    prep       True at
buying     VERB   pcomp      False buy
U.K.       PROPN  nsubj      False U.K.
startup    VERB   ccomp      False startup
for        ADP    prep       True for
$          SYM    quantmod   False $
1          NUM    compound   False 1
billion    NUM    pobj       False billion
Apple                ORG        (0:5)
U.K.                 GPE        (27:31)
$1 billion           MONEY      (44:54)` },

    { t: "p", text: "Two details worth noticing. `U.K.` survived as a single token, full stops included — the tokeniser carries exception lists for abbreviations, so it does not split on that full stop or treat it as a sentence boundary. And `$1 billion` is one entity span covering three tokens: entities are spans, not tokens, which is why `doc.ents` is a separate iterator rather than a token attribute." },

    { t: "h2", n: "03", text: "Doc, Token and Span are views", id: "objects" },

    {"kind": "flow", "title": "A Token stores an index, not a string", "caption": "`token.i = 3` and `token.idx = 17`, and `doc.text[17:19]` is `'at'` — **so every attribute you read is a lookup into the parent `Doc`'s arrays, and nothing is copied.** Slicing gives a `Span`, which is likewise a pair of indices. **Which is why `doc[0].doc is doc` returns `True`**: the views keep a reference to the document, so passing a `Span` around costs nothing and **keeps the whole `Doc` alive**, which is the one practical consequence.", "cols": 3, "nodes": [{"id": "d", "label": "Doc owns the arrays", "sub": "text, tags, heads, vectors", "tone": "violet"}, {"id": "t", "label": "Token = an index into them", "sub": "token.i = 3, token.idx = 17", "tone": "good"}, {"id": "s", "label": "Span = a pair of indices", "sub": "doc[0:2]", "tone": "good"}, {"id": "n", "label": "Nothing is copied", "sub": "span.doc is doc -> True", "tone": "good"}, {"id": "k", "label": "So a Span keeps the whole Doc alive", "sub": "the one practical consequence", "tone": "warn"}], "edges": [["d", "t"], ["d", "s"], ["t", "n"], ["s", "n"], ["n", "k"]], "t": "diagram", "id": "dg-3_1-03-2"},











    { t: "p", text: "A `Token` is not a string. It holds an index into the parent `Doc`, and every attribute you read is looked up from the `Doc`'s underlying arrays. Slicing gives a `Span`, which is likewise a pair of indices. Nothing is copied." },

    /* program:2 */ { t: "code", lang: "python", title: "Views, not copies (executed)", code: `token, span = doc[3], doc[0:2]
print(type(doc).__name__, type(token).__name__, type(span).__name__)
print("token.doc is doc:", token.doc is doc, "  span.doc is doc:", span.doc is doc)
print(f"token.i = {token.i}, token.idx = {token.idx}, text[17:19] = {doc.text[17:19]!r}")`,
      out: `Doc Token Span
token.doc is doc: True   span.doc is doc: True
token.i = 3, token.idx = 17, text[17:19] = 'at'` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "Why the two indices are different",
      body: [{ t: "p", text: "`token.i` is the token's position in the document — 3 here — and `token.idx` is its **character** offset in the original text — 17. You need the character offset whenever you report a result back to something that holds the raw string: highlighting in a UI, writing an annotation back to a database, citing a source. This is the same offset mapping you used for extractive QA in lesson 2.8, and it is the reason spaCy never destroys the original text. `doc.text` reconstructs the input exactly, whitespace included." }] },

    { t: "h2", n: "04", text: "Making it fast", id: "fast" },

    {"kind": "trace", "title": "The parser and NER are the cost; everything after that is tok2vec", "caption": "**Dropping the parser and NER cut the time from 0.84 s to 0.34 s, and dropping everything else after that only took it to 0.26 s, because `tok2vec` is still running and it is the shared cost underneath.** So the lever is those two components, not the component count. The second measurement compounds with it: **`nlp.pipe` on 500 documents is 4.4× faster than calling `nlp` in a loop.** And if you only want tokens, **`nlp.make_doc` skips the pipeline altogether.**", "left": "configuration", "codeW": 210, "vars": ["time", "what is still running"], "steps": [{"code": "all components", "state": ["0.84 s", "everything"], "tone": "crit"}, {"code": "without the parser", "state": ["0.66 s", "tok2vec, tagger, ner, ..."], "changed": [0, 1], "tone": "warn"}, {"code": "without parser and ner", "state": ["0.34 s", "tok2vec, tagger, lemmatiser"], "changed": [0, 1], "tone": "good", "note": "less than half"}, {"code": "tok2vec only", "state": ["0.26 s", "tok2vec - the floor"], "changed": [0, 1], "tone": "accent", "note": "a small further gain"}, {"code": "500 docs: loop, then nlp.pipe", "state": ["2.04 s, then 0.46 s", "4.4x faster"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-3_1-04-3"},











    { t: "p", text: "Two levers, and they compound. Disable the components you do not use, and batch with `nlp.pipe` rather than calling `nlp` in a loop." },

    /* program:3 */ { t: "code", lang: "python", title: "Two levers, timed (executed)", code: `import time
texts = ["Apple is looking at buying U.K. startup for $1 billion"] * 500
list(nlp.pipe(texts[:50]))                                     # warm up
for off in ([], ["parser"], ["parser", "ner"], ["parser", "ner", "tagger", "lemmatizer", "attribute_ruler"]):
    with nlp.select_pipes(disable=off):
        start = time.perf_counter()
        for t in texts[:200]: nlp(t)
        print(f"200 documents, {len(off)} components off: {time.perf_counter() - start:.2f} s")
start = time.perf_counter(); _ = [nlp(t) for t in texts]; loop = time.perf_counter() - start
start = time.perf_counter(); _ = list(nlp.pipe(texts)); pipe = time.perf_counter() - start
print(f"500 documents: one at a time {loop:.2f} s, nlp.pipe {pipe:.2f} s  ({loop / pipe:.1f}x faster)")`,
      out: `200 documents, 0 components off: 0.84 s
200 documents, 1 components off: 0.66 s
200 documents, 2 components off: 0.34 s
200 documents, 5 components off: 0.26 s
500 documents: one at a time 2.04 s, nlp.pipe 0.46 s  (4.4x faster)` } /* end program:3 */,

    { t: "p", text: "Dropping the parser and NER more than halved the time: those two are the expensive components. Dropping everything else after that saved only a little more, because `tok2vec` is still running and it is the shared cost underneath. If you only want tokens, `nlp.make_doc` skips the pipeline altogether." },

    { t: "callout", kind: "trap", title: "`nlp.pipe` is the API, not a convenience wrapper",
      body: [{ t: "p", text: "Calling `nlp(text)` in a loop processes one document at a time and leaves the model's batch dimension at 1, which wastes most of the matrix multiply. `nlp.pipe(texts, batch_size=50)` was **4.4x** faster here on 500 short documents, and the gap widens with a transformer model where batching matters far more. It also accepts `n_process` for multiprocessing. If you are calling `nlp()` inside a `for` loop over a list you already have, that is the single easiest speedup available." }] },

    { t: "h2", n: "05", text: "Custom components", id: "custom" },

    {"kind": "trace", "title": "A four-line component, and the position in the list is a correctness question", "caption": "The component works on three inputs and **fails on `not good at all`, calling it positive** — which is 2.2's negation problem arriving in a custom component. The structural point is the placement: **`last=True` puts it after NER so it can read `doc.ents`; `before=\"ner\"` would let it modify tokens the entity recogniser then sees.** And **a component needing POS tags must run after the tagger — spaCy will not stop you getting that wrong, it will hand you empty attributes.**", "left": "input", "codeW": 230, "vars": ["component output", "correct?"], "steps": [{"code": "'a great product with amazing features'", "state": ["positive", "yes"], "tone": "good"}, {"code": "'the worst thing I have ever bought'", "state": ["negative", "yes"], "changed": [0], "tone": "good"}, {"code": "'The product arrived on Tuesday'", "state": ["neutral", "yes"], "changed": [0], "tone": "good"}, {"code": "'This is not good at all'", "state": ["positive", "NO"], "changed": [0, 1], "tone": "crit", "note": "2.2's negation problem"}], "t": "diagram", "id": "dg-3_1-05-4"},











    { t: "p", text: "A component is any callable taking a `Doc` and returning a `Doc`. Register it with `@Language.component`, declare any custom attributes on `Doc`, `Token` or `Span`, and add it to the pipeline by name." },

    { t: "code", lang: "python", title: "a custom component", code:
"from spacy.language import Language\nfrom spacy.tokens import Doc\n\nDoc.set_extension(\"sentiment\", default=\"neutral\", force=True)\n\n@Language.component(\"custom_sentiment\")\ndef custom_sentiment(doc):\n    pos = {\"good\", \"great\", \"excellent\", \"amazing\", \"love\"}\n    neg = {\"bad\", \"terrible\", \"awful\", \"hate\", \"worst\"}\n    p = sum(1 for t in doc if t.text.lower() in pos)\n    n = sum(1 for t in doc if t.text.lower() in neg)\n    doc._.sentiment = \"positive\" if p > n else \"negative\" if n > p else \"neutral\"\n    return doc\n\nnlp.add_pipe(\"custom_sentiment\", last=True)",
      caption: "Custom attributes live under the `._.` namespace so they can never collide with spaCy's own. `force=True` allows re-registration, which matters in notebooks." },

    /* program:after:a custom component */ { t: "code", lang: "python", title: "Running the component (executed)", code: `print(nlp.pipe_names)
for text in ("This is a great product with amazing features", "This is the worst thing I have ever bought",
             "The product arrived on Tuesday", "This is not good at all"):
    print(f"{text:48s} {nlp(text)._.sentiment}")`,
      out: `['tok2vec', 'tagger', 'parser', 'attribute_ruler', 'lemmatizer', 'ner', 'custom_sentiment']
This is a great product with amazing features    positive
This is the worst thing I have ever bought       negative
The product arrived on Tuesday                   neutral
This is not good at all                          positive` } /* end program:after:a custom component */,

    { t: "callout", kind: "trap", title: "The same negation failure, again",
      body: [{ t: "p", text: "*This is not good at all* came back **positive**, because the component counts `good` and never looks at `not`. This is exactly the failure you measured in lesson 2.2, where VADER handled negation correctly and a bag-of-words lexicon did not. It is worth seeing twice: the mechanism that makes a lexicon component fast — independent word lookups with no context — is precisely the mechanism that makes it wrong. If you write a component like this, put a negation window in it or accept that it will invert on negated sentences." }] },

    { t: "p", text: "Where a component sits matters. `last=True` puts it at the end, after NER, so it can read `doc.ents`. `before=\"ner\"` would let it modify tokens the entity recogniser then sees. A component that needs POS tags must run after the tagger, and spaCy will not stop you from getting that wrong — it will just hand you empty attributes." },

    { t: "h2", n: "06", text: "Rule-based matching", id: "matching" },

    {"kind": "flow", "title": "Two matchers, and choosing wrongly costs three orders of magnitude", "caption": "**If you know the exact strings or the exact grammatical shape you want, a matcher is faster, exact and debuggable — statistical models are not always the right tool.** The two are not interchangeable: **`Matcher` takes token patterns with attribute predicates like `POS`, so it can express *adjective followed by noun*; `PhraseMatcher` takes literal phrases only.** The next section measures what that choice costs, and the answer is three orders of magnitude.", "cols": 3, "nodes": [{"id": "m", "label": "Matcher: token patterns", "sub": "ADJ_MODEL -> 'large model'", "tone": "good"}, {"id": "a", "label": "Can use attribute predicates", "sub": "POS, LEMMA, IS_DIGIT, regex", "tone": "good"}, {"id": "p", "label": "PhraseMatcher: literal phrases", "sub": "'Machine Learning', 'Deep Learning'", "tone": "good"}, {"id": "e", "label": "Exact, fast and debuggable", "sub": "no model to misbehave", "tone": "violet"}, {"id": "c", "label": "And the wrong one costs 1000x", "sub": "measured next", "tone": "crit"}], "edges": [["m", "a"], ["a", "e"], ["p", "e"], ["e", "c"]], "t": "diagram", "id": "dg-3_1-06-5"},











    { t: "p", text: "Statistical models are not always the right tool. If you know the exact strings or the exact grammatical shape you want, a matcher is faster, exact, and debuggable. spaCy has two, and choosing wrongly costs you three orders of magnitude." },

    { t: "code", lang: "python", title: "Matcher: token-level patterns", code:
"from spacy.matcher import Matcher, PhraseMatcher\n\nmatcher = Matcher(nlp.vocab)\nmatcher.add(\"ML_PATTERN\", [[{\"LOWER\": \"machine\"}, {\"LOWER\": \"learning\"}]])\nmatcher.add(\"ADJ_MODEL\",  [[{\"POS\": \"ADJ\"},       {\"LOWER\": \"model\"}]])\n\ndoc = nlp(\"Machine Learning uses a large model for deep learning tasks\")\nfor match_id, start, end in matcher(doc):\n    print(nlp.vocab.strings[match_id], doc[start:end].text)\n\n# PhraseMatcher: exact phrases, hashed\nphrase = PhraseMatcher(nlp.vocab, attr=\"LOWER\")\nphrase.add(\"NLP_TERMS\", [nlp.make_doc(t) for t in\n                         [\"machine learning\", \"deep learning\",\n                          \"natural language processing\"]])\nfor match_id, start, end in phrase(doc):\n    print(\"PhraseMatcher:\", doc[start:end].text)",
      caption: "`Matcher` patterns can reference any token attribute — `POS`, `LEMMA`, `IS_DIGIT`, `OP` for quantifiers. `PhraseMatcher` only does literal sequences, which is why it can hash them." },

    { t: "out", text:
`ML_PATTERN Machine Learning
ADJ_MODEL large model
PhraseMatcher: Machine Learning
PhraseMatcher: deep learning` },

    { t: "h2", n: "07", text: "Which matcher, and why it matters", id: "benchmark" },

    /* program:4 */ { t: "code", lang: "python", title: "5,000 patterns, both matchers (executed)", code: `terms = [f"term{i} phrase{i}" for i in range(4999)] + ["machine learning"]
doc = nlp("The team used machine learning to sort the incoming support tickets today")
a = Matcher(nlp.vocab); b = PhraseMatcher(nlp.vocab, attr="LOWER")
for i, t in enumerate(terms): a.add(str(i), [[{"LOWER": w} for w in t.split()]])
b.add("TERMS", [nlp.make_doc(t) for t in terms])
for name, m, runs in (("Matcher", a, 200), ("PhraseMatcher", b, 20000)):
    start = time.perf_counter()
    for _ in range(runs): found = m(doc)
    print(f"{name:14s} {(time.perf_counter() - start) / runs * 1000:8.4f} ms per document, {len(found)} match")`,
      out: `Matcher          0.8327 ms per document, 1 match
PhraseMatcher    0.0007 ms per document, 1 match` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "Why the gap is three orders of magnitude",
      body: [{ t: "p", text: "`Matcher` evaluates patterns as small state machines over the token sequence — with 5,000 patterns it has 5,000 machines to advance at every token, and attribute predicates like `POS` have to be checked at each step. `PhraseMatcher` compiles literal phrases into a hash-based trie keyed on the token attribute, so each token is one hash lookup regardless of how many phrases are registered. The cost stops depending on the pattern count. If your patterns are literal strings — product names, drug names, a gazetteer — use `PhraseMatcher`. Keep `Matcher` for patterns that genuinely need grammar." }] },

    { t: "diagram", kind: "compare", title: "Choosing a matcher",
      columns: [
        { title: "Matcher", tone: "warn", items: [
          "Token patterns with attributes",
          "POS, LEMMA, SHAPE, regex, quantifiers",
          "Cost grows with pattern count",
          "0.83 ms/doc at 5000 patterns",
          "Needs the tagger for POS patterns",
          "Use for grammatical shapes"
        ] },
        { title: "PhraseMatcher", tone: "good", items: [
          "Literal phrase sequences only",
          "Match on LOWER, ORTH or LEMMA",
          "Cost independent of pattern count",
          "0.0007 ms/doc at 5000 patterns",
          "Runs on make_doc output alone",
          "Use for gazetteers and term lists"
        ] }
      ] },

    { t: "h2", n: "08", text: "Why spaCy is the production default", id: "production" },

    {"kind": "flow", "title": "The case is the machinery, not the model — and that cuts both ways", "caption": "**It is not that spaCy's models are the most accurate: `en_core_web_trf` is competitive, and a fine-tuned transformer will usually beat it.** The case is that **one object holds all annotations with offsets preserved, components are declarative and swappable, batching and multiprocessing are first-class, the models are versioned artefacts you pin, and it runs on CPU fast enough that per-document cost is a non-issue.** So it stops being the answer where the task is **classification or generation rather than linguistic annotation.**", "cols": 3, "nodes": [{"id": "o", "label": "One object, offsets preserved", "sub": "annotations stay aligned", "tone": "good"}, {"id": "s", "label": "Swappable, pinnable, batched", "sub": "versioned model artefacts", "tone": "good"}, {"id": "c", "label": "CPU-fast: per-doc cost is a non-issue", "sub": "the real production argument", "tone": "violet"}, {"id": "n", "label": "Not for classification or generation", "sub": "that is 3.3's HuggingFace", "tone": "warn"}, {"id": "d", "label": "Nor for domain-specialised NER", "sub": "though you can wrap one as a component", "tone": "warn"}], "edges": [["o", "s"], ["s", "c"], ["c", "n"], ["n", "d"]], "t": "diagram", "id": "dg-3_1-08-6"},











    { t: "p", text: "The case is not that spaCy's models are the most accurate — `en_core_web_trf` is competitive but a fine-tuned transformer will usually beat it. The case is that everything around the model is built for shipping: one object holds all annotations with offsets preserved, components are declarative and swappable, batching and multiprocessing are first-class, the models are versioned artefacts you pin, and the whole thing runs on CPU at a speed that makes per-document cost a non-issue." },

    { t: "callout", kind: "tradeoff", title: "Where spaCy stops being the answer",
      body: [{ t: "p", text: "When the task is classification or generation rather than linguistic annotation, spaCy is the wrong shape — you want HuggingFace and a fine-tuned model, which lesson 3.3 covers. When you need state-of-the-art NER on a specialised domain, spaCy's pretrained pipelines will underperform a domain-tuned transformer, though you can wrap one in a spaCy component and keep the surrounding machinery. And for one-off research or teaching, NLTK's breadth of corpora and algorithms is genuinely more useful, which is the subject of the next lesson." }] },

    { t: "disclose", summary: "docs.py: the six passages this exercise's solution reads", tag: "data", body: [{ t: "code", lang: "python", title: "docs.py", code: `DOCS = [
    "The city council approved a new budget on Tuesday. The plan raises spending on public transport by 12 percent. "
    "Bus routes in the northern districts will run every ten minutes at peak times. Two council members voted against the plan. "
    "They said the money should go to road repairs first. The new timetable starts in September.",
    "Researchers at the university tested a battery that charges in six minutes. The cell uses a silicon anode instead of graphite. "
    "After 800 cycles it kept 91 percent of its capacity. The team warned that manufacturing costs remain high. "
    "Several carmakers have asked for samples. Commercial production is not expected before 2028.",
    "Our support team received 4,200 tickets in June, up from 3,100 in May. Most of the increase came from password reset requests after the login change. "
    "Average first response time rose to nine hours. Two new agents start next week. "
    "We will also add a self-service reset link to the help page. The goal is to bring response time under four hours by August.",
    "Heavy rain in April delayed planting across the region. Farmers said the wheat crop could be a fifth smaller than last year. "
    "Maize was planted later and has suffered less. Grain prices rose by eight percent in two weeks. "
    "The farming union has asked the government for emergency loans. A decision is expected before the end of the month.",
    "The city museum reopened on Saturday after a two-year renovation. Visitors can now see the restored ceiling of the main hall, painted in 1874. "
    "A new gallery displays textiles from West Africa. Entry is free on the first Sunday of every month. "
    "The museum expects 300,000 visitors this year. The cafe will open in the spring.",
    "The software update fixes a memory leak in the export module. Large reports no longer crash the application after an hour of use. "
    "The update also adds a dark mode. Support for the old file format ends in December. "
    "Users should back up their projects before they install it. The next release is planned for March.",
]` }] },

    { t: "exercise", kind: "Challenge", title: "Take the pipeline apart", difficulty: "core", minutes: 45,
      requirements: [
        "Print `nlp.pipe_names`, then load with each component disabled in turn and find which attributes go empty. Confirm the lemmatiser degrades when the tagger is off.",
        "Time your own workload with and without `nlp.pipe`, and sweep `batch_size` from 1 to 1000. Plot it and find where the curve flattens.",
        "Write a component that tags each sentence with its token count, registered as a `Span` extension rather than a `Doc` one.",
        "Add a negation window to the sentiment component so `not good` scores negative, then find an input that still fools it.",
        "Build a PhraseMatcher over 10,000 terms from your own domain and measure per-document cost. Compare it against the equivalent Matcher patterns."
      ],
      hint: "`nlp.select_pipes(disable=[...])` is a context manager, so each component can be removed for one call and restored afterwards. Compare `lemma_`, `pos_` and `ents` across the runs.",
      solution: {
        lang: "python", title: "pipeline_apart.py",
        code: `import time, warnings
warnings.filterwarnings("ignore")
import spacy
from spacy.language import Language
from spacy.tokens import Span
from spacy.matcher import Matcher, PhraseMatcher
from docs import DOCS                 # the six passages above, saved as docs.py

nlp = spacy.load("en_core_web_sm")
print("pipe_names:", nlp.pipe_names)

# 1. Disable each component in turn and see which attributes go empty.
probe = "The runners were running quickly towards Paris."
for comp in nlp.pipe_names:
    with nlp.select_pipes(disable=[comp]):
        d = nlp(probe)
        print(f"without {comp:17} lemmas={[t.lemma_ for t in d][1:4]} pos={[t.pos_ for t in d][1:3]} ents={[e.text for e in d.ents]}")

# 2. Loop versus nlp.pipe, sweeping batch_size.
texts = DOCS * 50
t = time.perf_counter(); [nlp(x) for x in texts]; loop = time.perf_counter() - t
print(f"\\nloop over {len(texts)} docs: {loop:.2f}s")
for bs in (1, 8, 32, 128, 512):
    t = time.perf_counter(); list(nlp.pipe(texts, batch_size=bs)); print(f"nlp.pipe batch_size={bs:<4} {time.perf_counter() - t:.2f}s")

# 3. A Span extension: token count per sentence.
Span.set_extension("n_tokens", getter=lambda s: sum(not t.is_punct for t in s), force=True)
d = nlp(DOCS[0])
print("\\n" + "\\n".join(f"{s._.n_tokens:3d}  {s.text[:60]}" for s in list(d.sents)[:3]))

# 4. Negation window for a toy lexicon scorer, and an input that still fools it.
LEX = {"good": 1, "great": 1, "bad": -1, "terrible": -1}
NEG = {"not", "never", "no", "n't"}
@Language.component("neg_sentiment")
def neg_sentiment(doc):
    score = 0
    for t in doc:
        if t.lower_ in LEX:
            flip = any(w.lower_ in NEG for w in doc[max(0, t.i - 3):t.i])
            score += -LEX[t.lower_] if flip else LEX[t.lower_]
    doc.user_data["sentiment"] = score
    return doc
nlp.add_pipe("neg_sentiment", last=True)
for s in ["The food was good.", "The food was not good.", "Nothing about the food was good.", "Not only good, it was great."]:
    print(f"{nlp(s).user_data['sentiment']:+d}  {s}")

# 5. PhraseMatcher against Matcher over 10,000 terms.
terms = [f"term{i} widget" for i in range(10_000)] + ["silicon anode", "public transport"]
pm = PhraseMatcher(nlp.vocab, attr="LOWER"); pm.add("T", list(nlp.tokenizer.pipe(terms)))
m = Matcher(nlp.vocab); m.add("T", [[{"LOWER": w} for w in t.split()] for t in terms])
docs = [nlp.make_doc(x) for x in DOCS]
for name, mt in (("PhraseMatcher", pm), ("Matcher", m)):
    t = time.perf_counter(); hits = sum(len(mt(x)) for x in docs)
    print(f"{name:13} {1000 * (time.perf_counter() - t) / len(docs):8.3f} ms/doc, {hits} matches")
`,
        out: `pipe_names: ['tok2vec', 'tagger', 'parser', 'attribute_ruler', 'lemmatizer', 'ner']
without tok2vec           lemmas=['runners', 'were', 'running'] pos=['NOUN', 'NOUN'] ents=['Paris']
without tagger            lemmas=['runners', 'were', 'running'] pos=['', ''] ents=['Paris']
without parser            lemmas=['runner', 'be', 'run'] pos=['NOUN', 'AUX'] ents=['Paris']
without attribute_ruler   lemmas=['runners', 'were', 'running'] pos=['', ''] ents=['Paris']
without lemmatizer        lemmas=['', 'be', ''] pos=['NOUN', 'AUX'] ents=['Paris']
without ner               lemmas=['runner', 'be', 'run'] pos=['NOUN', 'AUX'] ents=[]

loop over 300 docs: 2.61s
nlp.pipe batch_size=1    2.60s
nlp.pipe batch_size=8    1.71s
nlp.pipe batch_size=32   1.44s
nlp.pipe batch_size=128  1.35s
nlp.pipe batch_size=512  1.36s

  9  The city council approved a new budget on Tuesday.
 10  The plan raises spending on public transport by 12 percent.
 14  Bus routes in the northern districts will run every ten minu
+1  The food was good.
-1  The food was not good.
+1  Nothing about the food was good.
+0  Not only good, it was great.
PhraseMatcher    0.157 ms/doc, 2 matches
Matcher          8.336 ms/doc, 2 matches`,
        notes: [
          { t: "p", text: "Turning off the tagger or the attribute ruler emptied the part-of-speech tags, and the lemmatiser then returned the surface forms ('runners', 'running'). The rule-based lemmatiser needs POS to choose a rule, so it degrades silently. Turning off `tok2vec` also broke lemmas even though the tagger was still there. In this pipeline the tagger listens to the shared `tok2vec`, which is why that component is the real cost." },
          { t: "p", text: "`nlp.pipe` with a batch size of 1 was no faster than the loop. The gain arrived by 32 and flattened afterwards: 2.61 s for the loop, about 1.4 s batched. On a small CPU model the win is modest. On transformer pipelines it is usually larger, so measure on the model you deploy." },
          { t: "p", text: "The three-token negation window fixed 'not good' and failed on 'Nothing about the food was good.' The negator is more than three tokens away. 'Not only good, it was great' scored zero because 'not' flipped 'good'. Windowed negation is a heuristic; scope needs the dependency parse. At 10,000 terms, PhraseMatcher cost 0.16 ms per document against 8.3 ms for Matcher, with identical matches. Use Matcher only when the patterns need token attributes that a phrase cannot express." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a pipeline that processed ten documents a second",
      body: [
        { t: "p", text: "**Symptom.** A spaCy entity-extraction job over two million documents was projected to take days." },
        { t: "p", text: "**Mechanism.** Each document was processed with a separate `nlp(text)` call, and the pipeline ran components it did not need, including the parser." },
        { t: "p", text: "**Fix.** The job uses `nlp.pipe` with batching and disables unused components, and throughput is measured on a sample before the full run." }
      ] }
  ],

  takeaways: [
    "`nlp.pipe_names` lists the components; tokenisation happens before them and cannot be disabled.",
    "`Token` and `Span` are views into the parent `Doc` — `token.i` is the token index, `token.idx` the character offset you need for citation.",
    "Disabling the parser and NER roughly halved runtime; disabling the rest bought almost nothing, because `tok2vec` is the shared cost.",
    "`nlp.pipe` was 4.4x faster than a loop on 500 short documents, because it batches the neural components.",
    "A custom component is any `Doc` to `Doc` callable; custom attributes live under `._.` so they cannot collide.",
    "The word-counting sentiment component scored 'This is not good at all' as positive — the same negation blindness measured in lesson 2.2.",
    "PhraseMatcher beat Matcher by about 1,200x on 5,000 patterns (0.0007 ms against 0.83 ms per document), because hashing does not scale with pattern count.",
    "Use Matcher when patterns need grammar, PhraseMatcher when they are literal strings."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why did disabling the tagger and lemmatiser save so little after the parser and NER were already off?",
      options: ["They were never running at all", "tok2vec underneath is the real cost", "The document was too short to matter", "spaCy caches the earlier results"],
      answer: 1,
      why: "Timing went from 0.84 s to 0.34 s when the parser and NER came out, then only to 0.26 s when everything else did. The tok2vec component computes the token vectors the downstream components read, and it dominates what remains. To skip it entirely you need `nlp.make_doc`, which runs only the tokeniser." },
    { stem: "What is the difference between `token.i` and `token.idx`?",
      options: ["They are aliases for the same value", "Token index versus character offset", "`idx` is the token's vocabulary hash", "`i` is the sentence number"],
      answer: 1,
      why: "For the token 'at' in the example, `i` was 3 and `idx` was 17 — and `doc.text[17:19]` returns 'at'. The character offset is what you need to highlight a result in a UI or write an annotation back against the raw string, which is why spaCy never discards the original text." },
    { stem: "Why is PhraseMatcher about 1,200 times faster than Matcher at 5,000 patterns?",
      options: ["It runs in C, whereas Matcher does not", "It hashes phrases; Matcher steps per pattern", "It only ever checks the first token", "It spreads the work across threads"],
      answer: 1,
      why: "Matcher evaluates each pattern as a state machine over the tokens, so 5,000 patterns means 5,000 machines to advance at every position, with attribute predicates checked at each step. PhraseMatcher compiles literal sequences into a hash-keyed trie — one lookup per token no matter how many phrases are registered. Both found exactly the same single match." },
    { stem: "Why did the custom sentiment component label 'This is not good at all' as positive?",
      options: ["A bug in set_extension", "It never reads the 'not'", "It ran before the tagger", "'good' is not in its lexicon"],
      answer: 1,
      why: "It counts how many tokens fall in a positive set and how many in a negative set, with no window around either. 'good' matches, 'not' is invisible to it, so positives win. The property that makes it fast — independent lookups with no context — is exactly what makes it wrong, which is the same result lesson 2.2 measured against VADER." }
  ] },

  interview: { title: "Interview", sub: "spaCy in production", questions: [
    { level: "Core", q: "What does spaCy's pipeline actually do when you call `nlp(text)`?",
      strong: "Tokenise, then run an ordered list of components that each annotate the same Doc in place.",
      answer: [{ t: "p", text: "The tokeniser runs first and produces a `Doc` — that step is not a pipeline component and cannot be disabled. Then the components in `nlp.pipe_names` run in order, each annotating that same `Doc` and passing it on: `tok2vec` computes the shared token vectors, `tagger` adds POS, `parser` adds dependencies and sentence boundaries, `attribute_ruler` and `lemmatizer` fill lemmas, and `ner` adds entity spans. The ordering encodes real dependencies — the lemmatizer needs the tagger's output, so putting a component in the wrong place gets you empty attributes rather than an error. What matters in practice is that this is all inspectable and editable: you can disable components you don't need, which roughly halved my runtime when I dropped the parser and NER, and you can insert your own anywhere in the sequence." }] },
    { level: "Core", q: "When would you use spaCy's Matcher versus PhraseMatcher?",
      strong: "PhraseMatcher for literal term lists, Matcher only when the pattern needs grammar — the performance gap is three orders of magnitude.",
      answer: [{ t: "p", text: "PhraseMatcher whenever the patterns are literal strings — a product catalogue, a drug list, a gazetteer of place names — because it compiles them into a hash-keyed trie and its cost per document does not grow with the number of phrases. Matcher when the pattern genuinely needs linguistic attributes: an adjective followed by a particular noun, a lemma rather than a surface form, a quantifier over optional tokens. The gap is not small. I benchmarked 5,000 patterns over a twelve-token document and got 0.83 ms per document for Matcher against 0.0007 ms for PhraseMatcher, about 1,200 times, with both finding exactly the same single match. Matcher has to advance one state machine per pattern at every token; PhraseMatcher does one hash lookup. So the rule I use is: if you can express it as a literal list, express it as a literal list, and reach for Matcher only when you actually need the grammar." }] },
    { level: "Senior", q: "How would you deploy a spaCy pipeline handling millions of documents a day?",
      strong: "Disable unused components, batch with nlp.pipe, pin the model version, and watch for train-serve tokenisation skew.",
      answer: [{ t: "p", text: "First, cut what I'm not using — the parser and NER are the expensive components, and dropping them cut the runtime from 0.84 to 0.34 seconds in my measurements. If a downstream consumer only needs entities, there's no reason to be running the parser. Second, batch: `nlp.pipe` with a tuned `batch_size` was 4.4x faster than a loop on 500 short documents, and with `n_process` for multiprocessing on top. Third, pin the model version as a build artefact, not a download at startup , because two versions of `en_core_web_sm` can produce different annotations, and if that changes under you the downstream features shift silently. That's the same train-serve skew problem as any other preprocessing step, and it's the one I'd put monitoring on: track the distribution of entity types and tokens per document over time, because a tokenisation change shows up there before it shows up in an accuracy metric anyone is watching. For throughput beyond what that gives, the options are horizontal scaling behind a queue, or moving the heavy statistical components off the hot path entirely and running them asynchronously, keeping only tokenisation and matching synchronous." }] }
  ] }
});
