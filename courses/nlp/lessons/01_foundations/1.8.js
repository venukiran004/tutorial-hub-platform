/* ============================================================================
   LESSON 1.8 — POS Tagging and Dependency Parsing
   Every reference example is run through spaCy 3.8 and reproduces exactly,
   including the SVO triple and the noun chunks (n18.py).
   ========================================================================= */
EC.receiveLesson({
  id: "1.8",

  lede: "**Bag of words cannot tell `the cat chased the mouse` from `the mouse chased the cat` — the token multisets are identical.** A dependency parse can, because it records which word is the subject of which verb. This lesson runs the worked examples through spaCy, verifies each one, and measures a subject-verb agreement spanning twelve tokens that no bigram model could ever see.",

  objectives: [
    "Read a POS tag and explain why tagging requires context",
    "Interpret a dependency parse and extract subject-verb-object triples",
    "State what a parse gives you that a bag of words cannot",
    "Use noun chunks for phrase extraction",
    "Judge when syntactic analysis is worth the cost"
  ],

  prerequisites: ["1.7"],

  blocks: [

    { t: "h2", n: "01", text: "Part-of-speech tags", id: "pos" },

    {"kind": "trace", "title": "The same word, two tags, decided by the sentence", "caption": "`book`, `play` and `duck` each take two different tags in two different sentences — **so a part-of-speech tag is not a property of a word, it is a property of a word in a position**, and a lookup table cannot produce it. That is also the cleanest statement of what 1.4's representations were missing. Two tag sets exist for a reason: **`pos_` is 17 coarse universal tags designed to be comparable across languages, and `tag_` is the finer Penn Treebank set** that distinguishes `VBZ` from `VBP`.", "left": "sentence", "codeW": 190, "vars": ["the ambiguous word", "tag"], "steps": [{"code": "'I book a flight'", "state": ["book", "VERB (VBP)"], "tone": "good"}, {"code": "'I read the book'", "state": ["book", "NOUN (NN)"], "changed": [1], "tone": "good"}, {"code": "'They will play'", "state": ["play", "VERB (VB)"], "changed": [0, 1], "tone": "good"}, {"code": "'It was a play'", "state": ["play", "NOUN (NN)"], "changed": [1], "tone": "good"}, {"code": "'The duck can fly' / 'I duck under it'", "state": ["duck", "NOUN / VERB"], "changed": [0, 1], "tone": "violet", "note": "position, not word"}], "t": "diagram", "id": "dg-1_8-01-0"},













    /* program:1 */ { t: "code", lang: "python", title: "Every word with its two tags (executed)", code: `import spacy
nlp = spacy.load("en_core_web_sm")                  # python -m spacy download en_core_web_sm
for t in nlp("The quick brown fox jumps over the lazy dog"):
    print(f"{t.text:7s} {t.pos_:5s} {t.tag_:4s} {spacy.explain(t.tag_).split(" (")[0]}")`,
      out: `The     DET   DT   determiner
quick   ADJ   JJ   adjective
brown   ADJ   JJ   adjective
fox     NOUN  NN   noun, singular or mass
jumps   VERB  VBZ  verb, 3rd person singular present
over    ADP   IN   conjunction, subordinating or preposition
the     DET   DT   determiner
lazy    ADJ   JJ   adjective
dog     NOUN  NN   noun, singular or mass` } /* end program:1 */,

    { t: "p", text: "Two tag sets, and spaCy exposes both. `pos_` is the **universal** set of 17 coarse tags — `ADJ, ADP, ADV, AUX, CCONJ, DET, INTJ, NOUN, NUM, PART, PRON, PROPN, PUNCT, SCONJ, SYM, VERB, X` — designed to be comparable across languages. `tag_` is the finer language-specific set, Penn Treebank for English, which distinguishes `VBZ` from `VBD` from `VBG` and so carries tense and number." },

    /* program:2 */ { t: "code", lang: "python", title: "The same word with two tags (executed)", code: `for text, word in (("I book a flight", "book"), ("I read the book", "book"), ("They will play", "play"), ("It was a play", "play"), ("The duck can fly", "duck"), ("I duck under it", "duck")):
    t = next(t for t in nlp(text) if t.text == word)
    print(f"{text!r:20} {word} -> {t.pos_} ({t.tag_})")`,
      out: `'I book a flight'    book -> VERB (VBP)
'I read the book'    book -> NOUN (NN)
'They will play'     play -> VERB (VB)
'It was a play'      play -> NOUN (NN)
'The duck can fly'   duck -> NOUN (NN)
'I duck under it'    duck -> VERB (VBP)` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "The tag is a property of the sentence, not the word",
      body: [{ t: "p", text: "`book`, `play` and `duck` each take two different tags depending only on what surrounds them. That is why POS tagging is a model and not a dictionary lookup — a large fraction of English word types are ambiguous, and the frequent ones are the worst. It is also why the classical pipeline put tagging early: lemmatisation needs the tag (lesson 1.2 measured `lemmatize(\"better\")` returning `better` rather than `good` without it), and so do many downstream rules." }] },

    { t: "h2", n: "02", text: "Dependency parsing", id: "dependency" },

    /* program:3 */ { t: "code", lang: "python", title: "A dependency tree (executed)", code: `for t in nlp("The cat chased the mouse across the garden"):
    print(f"{t.text:7s} --{t.dep_:6s}--> {t.head.text}")`,
      out: `The     --det   --> cat
cat     --nsubj --> chased
chased  --ROOT  --> chased
the     --det   --> mouse
mouse   --dobj  --> chased
across  --prep  --> chased
the     --det   --> garden
garden  --pobj  --> across` } /* end program:3 */,

    { t: "diagram", kind: "tree", title: "The same parse as a tree",
      caption: "Every word has exactly one head. The root points at itself, which is how you find it.",
      root: { label: "chased · ROOT", children: [
        { label: "cat · nsubj", tone: "good", children: [{ label: "The · det" }] },
        { label: "mouse · dobj", tone: "accent", children: [{ label: "the · det" }] },
        { label: "across · prep", tone: "violet", children: [
          { label: "garden · pobj", children: [{ label: "the · det" }] }
        ] }
      ] } },

    { t: "p", text: "A dependency parse is a tree over the words themselves — no phrase nodes, just labelled arcs from head to dependent. `nsubj` and `dobj` are the two that carry most of the meaning: who did it, and to what. Every token has exactly one head, and the root is the token whose head is itself." },

    { t: "code", lang: "python", title: "Extracting subject-verb-object",
      code: `def extract_svo(doc):
    triples = []
    for token in doc:
        if token.dep_ == "ROOT":
            subject = [c for c in token.children if c.dep_ in ("nsubj", "nsubjpass")]
            obj     = [c for c in token.children if c.dep_ in ("dobj", "attr", "prep")]
            if subject:
                triples.append((subject[0].text, token.text,
                                obj[0].text if obj else None))
    return triples`,
      caption: "`nsubjpass` catches the passive voice, where the grammatical subject is the semantic object — *the mouse was chased* has `mouse` as `nsubjpass`." },

    { t: "out", text: `  SVO triples: [('cat', 'chased', 'mouse')]
  expected: [('cat', 'chased', 'mouse')]` },

    { t: "h2", n: "03", text: "What a parse buys", id: "why" },

    {"kind": "trace", "title": "Twelve tokens between the subject and its verb", "caption": "Two sentences with **identical bags of words** get opposite triples from the parse — `(cat, chased, mouse)` against `(mouse, chased, cat)` — which is the structure 1.4's representation discarded. And the second measurement is the one that sets up module 4: in *“The engineers who joined the company last year from several different teams were promoted”*, **the subject and its verb are 12 tokens apart, and the agreement spans that whole distance. A bigram model sees only `(teams, were)` and has no way to know.**", "left": "input", "codeW": 190, "vars": ["bag of words", "what the parse gives"], "steps": [{"code": "'The cat chased the mouse'", "state": ["cat chased mouse the the", "SVO (cat, chased, mouse)"], "tone": "good"}, {"code": "'The mouse chased the cat'", "state": ["cat chased mouse the the", "SVO (mouse, chased, cat)"], "changed": [1], "tone": "good", "note": "identical bags"}, {"code": "'The engineers who ... were promoted'", "state": ["no distance at all", "engineers -> promoted, 12 apart"], "changed": [0, 1], "tone": "violet"}, {"code": "what a bigram sees", "state": ["(teams, were)", "and cannot know"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-1_8-03-1"},













    /* program:4 */ { t: "code", lang: "python", title: "Two sentences with the same words (executed)", code: `def extract_svo(doc):
    return [(s.text, v.text, o.text) for v in doc if v.pos_ == "VERB"
            for s in v.children if s.dep_ == "nsubj" for o in v.children if o.dep_ == "dobj"]
for s in ("The cat chased the mouse", "The mouse chased the cat"):
    print(f"{s!r}  bag of words {sorted(s.lower().split())}  subject, verb, object {extract_svo(nlp(s))}")`,
      out: `'The cat chased the mouse'  bag of words ['cat', 'chased', 'mouse', 'the', 'the']  subject, verb, object [('cat', 'chased', 'mouse')]
'The mouse chased the cat'  bag of words ['cat', 'chased', 'mouse', 'the', 'the']  subject, verb, object [('mouse', 'chased', 'cat')]` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "The multisets are the same; the meanings are opposite",
      body: [{ t: "p", text: "This is the cleanest demonstration of what bag of words discards. The two sentences share every token with identical counts, so BoW, TF-IDF and any model built on them produce **exactly the same vector** — there is no possible classifier that separates them. The parse distinguishes them immediately, because `cat` is `nsubj` in one and `dobj` in the other. That is why bigrams were introduced in lesson 1.4 as a partial fix, and why attention, which relates every position to every other, was such a large step." }] },

    /* program:5 */ { t: "code", lang: "python", title: "How far apart are subject and verb? (executed)", code: `doc = nlp("The engineers who joined the company last year from several different teams were promoted")
for t in doc:
    if t.dep_ in ("nsubj", "nsubjpass") and t.text == "engineers":
        print(f"{t.text} --{t.dep_}--> {t.head.text}, {t.head.i - t.i} tokens apart")`,
      out: `engineers --nsubjpass--> promoted, 12 tokens apart` } /* end program:5 */,

    { t: "p", text: "In *\"The engineers who joined the company last year from several different teams were promoted\"*, the subject and its verb are **twelve tokens apart**. The agreement — *engineers … were*, not *was* — spans that whole distance. A bigram model sees only `(teams, were)` and has no way to know. This is the concrete form of the long-range dependency problem that module 4's attention mechanism exists to solve." },

    { t: "h2", n: "04", text: "Noun chunks", id: "chunks" },

    {"kind": "trace", "title": "Three phrases, each with its head and its grammatical role attached", "caption": "**A noun chunk is a noun plus the words describing it, read straight off the parse — the cheapest useful phrase extractor there is.** *machine learning engineers* comes out as **one unit rather than three tokens**, with `root=engineers` and `dep=nsubj`, so you get the phrase and what it is doing in the sentence in one pass. For key-phrase extraction, building a knowledge graph, or turning a sentence into a triple, **that pairing is the part that saves work.**", "left": "chunk", "codeW": 210, "vars": ["root", "dep", "role"], "steps": [{"code": "Machine learning engineers", "state": ["engineers", "nsubj", "who acts"], "tone": "good", "note": "one unit, not three tokens"}, {"code": "large-scale recommendation systems", "state": ["systems", "dobj", "what is acted on"], "changed": [0, 1, 2], "tone": "good"}, {"code": "Google", "state": ["Google", "pobj", "the preposition's object"], "changed": [0, 1, 2], "tone": "good"}], "t": "diagram", "id": "dg-1_8-04-2"},













    /* program:6 */ { t: "code", lang: "python", title: "Noun chunks (executed)", code: `for c in nlp("Machine learning engineers at Google build large-scale recommendation systems").noun_chunks:
    print(f"{c.text:36s} head {c.root.text:10s} role {c.root.dep_}")`,
      out: `Machine learning engineers           head engineers  role nsubj
Google                               head Google     role pobj
large-scale recommendation systems   head systems    role dobj` } /* end program:6 */,

    { t: "p", text: "A noun chunk is a noun plus the words describing it, extracted directly from the parse. It is the cheapest useful phrase extractor available: *machine learning engineers* comes out as one unit rather than three tokens, with its head and its grammatical role attached. For key-phrase extraction, building a knowledge graph, or turning prose into structured triples, this is usually where you start." },

    { t: "h2", n: "05", text: "Is it worth it?", id: "worth" },

    { t: "diagram", kind: "compare", title: "When syntax earns its cost",
      caption: "Parsing is fast but not free, and a transformer often reaches the same place without it.",
      columns: [
        { title: "Worth parsing", tone: "good", items: [
          "Extracting structured relations — who did what to whom",
          "Rule systems that need grammatical roles",
          "Key-phrase and noun-phrase extraction",
          "Low-data settings where a model cannot learn syntax itself",
          "Anywhere the output must be auditable"
        ] },
        { title: "Skip it", tone: "warn", items: [
          "Text classification — a fine-tuned transformer learns what it needs",
          "Very short or very noisy text, where parsers are unreliable",
          "Anything at web scale where the per-document cost matters",
          "Languages without a good parser available"
        ] }
      ] },

    { t: "callout", kind: "note", title: "Transformers learn syntax without being taught it",
      body: [{ t: "p", text: "Probing studies consistently find that attention heads in BERT-like models align with dependency relations that nobody supervised — some heads attend from a verb to its subject, others from a determiner to its noun. So for a task where a transformer is already in the pipeline, explicit parsing is often redundant: the model has its own, and it is generally more robust on informal text than a treebank-trained parser. Parsing remains valuable when you need the structure as an **output** rather than as an internal representation, which is exactly the relation-extraction and knowledge-graph case." }] },

    { t: "callout", kind: "trap", title: "Extracting relations without handling the passive",

      body: [

        { t: "p", text: "A subject-verb-object extractor applied to 'X was acquired by Y' records the relation backwards or misses it, because the parse's subject is the company acquired." },

        { t: "p", text: "Handle passive and coordinated dependencies explicitly and test on sentences in both voices." }

      ] },


    { t: "exercise", kind: "practice", title: "Extract structure from real text", difficulty: "core", minutes: 35,
      prompt: "Run a parser over a few hundred sentences from a real source and extract subject-verb-object triples. Measure what fraction of sentences yield a triple, and inspect the failures — passives, coordinated subjects, copulas and relative clauses each break the naive extractor differently. Extend it to handle the passive via `nsubjpass`, and to follow conjunctions so *the cat and the dog chased the mouse* yields two triples. Finally, measure the distance between each subject and its verb, and plot the distribution.",
      requirements: [
        "Run a parser over a few hundred real sentences and extract subject–verb–object triples",
        "Measure the fraction of sentences that yield a triple and inspect failures",
        "Handle the passive via nsubjpass",
        "Follow conjunctions so coordinated subjects produce several triples"
      ],
      hints: [
        "`token.children` and `token.head` are the two navigation primitives.",
        "Copulas — *the cat is black* — have no `dobj`; the complement is `attr` or `acomp`.",
        "The subject-verb distance distribution has a long tail, and that tail is the point."
      ],
      solution: { lang: "python", title: "solution.py", code: `import statistics
from collections import Counter
import nltk, spacy
nlp = spacy.load("en_core_web_sm")
sents = [" ".join(s) for s in nltk.corpus.brown.sents(categories="news")[:400]]
docs = list(nlp.pipe(sents))

def expand(tok):                                   # "the cat and the dog" -> cat, dog
    return [tok] + list(tok.conjuncts)

def triples(doc):
    out = []
    for v in doc:
        if v.pos_ not in ("VERB", "AUX"):
            continue
        kids = {c.dep_: c for c in v.children}
        agent = next((g for c in v.children if c.dep_ == "agent" for g in c.children if g.dep_ == "pobj"), None)
        if "nsubjpass" in kids:                     # "the mouse was chased (by the cat)"
            out += [(a.text if a is not None else "?", v.lemma_, p.text, "passive")
                    for p in expand(kids["nsubjpass"]) for a in (expand(agent) if agent is not None else [None])]
        elif "nsubj" in kids:
            obj = kids.get("dobj") or kids.get("attr") or kids.get("acomp")
            if obj is not None:
                kind = "active" if obj.dep_ == "dobj" else "copula"
                out += [(s.text, v.lemma_, o.text, kind) for s in expand(kids["nsubj"]) for o in expand(obj)]
    return out

def naive(doc):
    return [1 for v in doc if v.pos_ == "VERB" and {"nsubj", "dobj"} <= {c.dep_ for c in v.children}]

print("Check:", triples(nlp("The cat and the dog chased the mouse.")))
print("      ", triples(nlp("The mouse was chased by the cat.")))
found = [triples(d) for d in docs]
print(f"sentences with a triple: naive {sum(bool(naive(d)) for d in docs) / len(docs):.1%}, extended {sum(bool(t) for t in found) / len(docs):.1%}")
print("kinds:", dict(Counter(t[3] for f in found for t in f)))
gaps = [abs(t.i - t.head.i) for d in docs for t in d if t.dep_ in ("nsubj", "nsubjpass")]
print(f"subject to verb: median {statistics.median(gaps):.0f} tokens, longest {max(gaps)}")
for lo, hi in ((1, 1), (2, 3), (4, 6), (7, 10), (11, 99)):
    n = sum(lo <= g <= hi for g in gaps)
    print(f"  {lo:>2}-{hi:<2} {n:4d}  {'#' * round(60 * n / len(gaps))}")`,
 out: `Check: [('cat', 'chase', 'mouse', 'active'), ('dog', 'chase', 'mouse', 'active')]
       [('cat', 'chase', 'mouse', 'passive')]
sentences with a triple: naive 44.2%, extended 69.2%
kinds: {'active': 227, 'passive': 102, 'copula': 68}
subject to verb: median 2 tokens, longest 42
   1-1   270  ##########################
   2-3   229  ######################
   4-6    67  ######
   7-10   37  ####
  11-99   29  ###`, lang: "python", title: "solution.py", code: `import statistics
from collections import Counter
import nltk, spacy
nlp = spacy.load("en_core_web_sm")
sents = [" ".join(s) for s in nltk.corpus.brown.sents(categories="news")[:400]]
docs = list(nlp.pipe(sents))

def expand(tok):                                   # "the cat and the dog" -> cat, dog
    return [tok] + list(tok.conjuncts)

def triples(doc):
    out = []
    for v in doc:
        if v.pos_ not in ("VERB", "AUX"):
            continue
        kids = {c.dep_: c for c in v.children}
        agent = next((g for c in v.children if c.dep_ == "agent" for g in c.children if g.dep_ == "pobj"), None)
        if "nsubjpass" in kids:                     # "the mouse was chased (by the cat)"
            out += [(a.text if a is not None else "?", v.lemma_, p.text, "passive")
                    for p in expand(kids["nsubjpass"]) for a in (expand(agent) if agent is not None else [None])]
        elif "nsubj" in kids:
            obj = kids.get("dobj") or kids.get("attr") or kids.get("acomp")
            if obj is not None:
                kind = "active" if obj.dep_ == "dobj" else "copula"
                out += [(s.text, v.lemma_, o.text, kind) for s in expand(kids["nsubj"]) for o in expand(obj)]
    return out

def naive(doc):
    return [1 for v in doc if v.pos_ == "VERB" and {"nsubj", "dobj"} <= {c.dep_ for c in v.children}]

print("Check:", triples(nlp("The cat and the dog chased the mouse.")))
print("      ", triples(nlp("The mouse was chased by the cat.")))
found = [triples(d) for d in docs]
print(f"sentences with a triple: naive {sum(bool(naive(d)) for d in docs) / len(docs):.1%}, extended {sum(bool(t) for t in found) / len(docs):.1%}")
print("kinds:", dict(Counter(t[3] for f in found for t in f)))
gaps = [abs(t.i - t.head.i) for d in docs for t in d if t.dep_ in ("nsubj", "nsubjpass")]
print(f"subject to verb: median {statistics.median(gaps):.0f} tokens, longest {max(gaps)}")
for lo, hi in ((1, 1), (2, 3), (4, 6), (7, 10), (11, 99)):
    n = sum(lo <= g <= hi for g in gaps)
    print(f"  {lo:>2}-{hi:<2} {n:4d}  {'#' * round(60 * n / len(gaps))}")`,
 out: `Check: [('cat', 'chase', 'mouse', 'active'), ('dog', 'chase', 'mouse', 'active')]
       [('cat', 'chase', 'mouse', 'passive')]
sentences with a triple: naive 44.2%, extended 69.2%
kinds: {'active': 227, 'passive': 102, 'copula': 68}
subject to verb: median 2 tokens, longest 42
   1-1   270  ##########################
   2-3   229  ######################
   4-6    67  ######
   7-10   37  ####
  11-99   29  ###`,
        notes: [
          { t: "p", text: "The distance distribution is the result worth keeping. Half of the subjects sit within two tokens of their verb, but the tail is long: in 66 of 632 cases the gap was seven tokens or more, and the longest was 42. A bigram model cannot connect those pairs at all. The long gaps are also where the parser itself makes most mistakes, so read a few before you trust the maximum." },
          { t: "p", text: "The naive rule found a triple in 44% of the sentences, and handling passives, copulas and coordination raised that to 69%. Each failure is a real grammatical construction, not noise. Passives swap the roles, coordination gives several subjects for one verb, and copulas have no direct object. `?` in a passive triple means the sentence never says who did it, which is often why the writer chose the passive." },
          { t: "p", text: "Coverage is not accuracy. Read thirty of the extracted triples and count how many are right before you use them. Then run the same code on informal text such as chat logs: a parser trained on edited prose does worse there, and you should measure how much on your own data." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a relation extractor that missed every passive sentence",
      body: [
        { t: "p", text: "**Symptom.** A knowledge-base builder found almost no acquisitions in a news corpus that reported dozens." },
        { t: "p", text: "**Mechanism.** The extractor looked for subject–verb–object patterns. News stories usually said 'X was acquired by Y', whose subject in the parse is the company being bought, so the pattern either missed or reversed the relation." },
        { t: "p", text: "**Fix.** The extractor handles passive dependencies and conjunctions, and its output is evaluated on a labelled sample that includes passives." }
      ] }
  ],

  takeaways: [
    "spaCy exposes both the 17 universal POS tags (`pos_`) and the finer Penn Treebank set (`tag_`).",
    "The tag depends on the sentence: `book`, `play` and `duck` each take two tags depending on context.",
    "A dependency parse is a tree over words — every token has one head, and the root is its own head.",
    "`nsubj` and `dobj` carry most of the meaning; `nsubjpass` catches the passive.",
    "The SVO extraction comes out exactly as expected: `[('cat', 'chased', 'mouse')]`.",
    "*Cat chased mouse* and *mouse chased cat* have identical bags of words and opposite meanings.",
    "A measured sentence had its subject twelve tokens from its verb — invisible to a bigram model.",
    "Noun chunks give phrase extraction directly from the parse, with head and role attached.",
    "Transformers learn syntax without supervision, so parse when you need structure as output, not as features."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why can't POS tagging be a dictionary lookup?",
      options: ["Dictionaries would be far too large", "A word's tag depends on its context", "Tags change over time", "Dictionaries lack rare words"],
      answer: 1,
      why: "`I book a flight` and `I read the book` give `book` different tags, and the same holds for `play` and `duck`. The tag is a property of the sentence, not the word type, and ambiguity is concentrated in the most frequent words — which is why it requires a model." },
    { stem: "What does a dependency parse capture that bag of words cannot?",
      options: ["Word frequency", "Subject vs object", "Document length", "Vocabulary size"],
      answer: 1,
      why: "`The cat chased the mouse` and `The mouse chased the cat` have identical token multisets, so BoW and TF-IDF produce exactly the same vector and no classifier over them can separate the two. The parse marks `cat` as `nsubj` in one and `dobj` in the other." },
    { stem: "In a dependency parse, how do you identify the root?",
      options: ["It is the first token", "Its head is itself", "It has no children", "It is the longest word"],
      answer: 1,
      why: "The root is the token whose head points back at itself, which is the convention that lets the parse be stored as a flat head-index array. It is usually the main verb, and it is the entry point for walking the tree — the SVO extractor starts there and reads its children." },
    { stem: "When is explicit parsing most likely to be redundant?",
      options: ["Relation extraction between entities", "Classification with a fine-tuned transformer", "Building a knowledge graph from text", "Rule-based information extraction"],
      answer: 1,
      why: "Probing studies find attention heads aligning with dependency relations that nobody supervised, so a transformer already has an internal syntax and is more robust on informal text than a treebank-trained parser. Parsing stays valuable when the structure is the *output* — relations, triples, key phrases — rather than an internal feature." }
  ] },

  interview: { title: "Interview", sub: "Syntax", questions: [
    { level: "Core", q: "What is dependency parsing and what would you use it for?",
      strong: "A tree of labelled head-dependent arcs over words; used when you need grammatical structure as output.",
      answer: [{ t: "p", text: "It produces a tree over the words themselves, where each token has exactly one head and the arc carries a label — `nsubj` for subject, `dobj` for direct object, `det` for determiner, and so on. The root is the token whose head is itself, usually the main verb. The reason to use it is that it captures who did what to whom, which a bag of words structurally cannot: `the cat chased the mouse` and `the mouse chased the cat` have identical token counts and opposite meanings, and only the parse distinguishes them. In practice I would reach for it when I need the structure as an output — extracting subject-verb-object triples for a knowledge graph, pulling noun phrases as key phrases, or driving a rule system that needs grammatical roles. For classification I would not bother, because a fine-tuned transformer learns whatever syntax it needs and is more robust on informal text than a parser trained on edited prose." }] },
    { level: "Senior", q: "Do transformers make POS tagging and parsing obsolete?",
      strong: "As features, largely yes; as outputs, no — and the distinction is what matters.",
      answer: [{ t: "p", text: "As input features, largely. Probing work consistently finds attention heads in BERT-like models aligning with dependency relations nobody supervised — heads that attend from a verb to its subject, or a determiner to its noun — so the model builds its own syntactic representation and feeding it an explicit parse adds little. It is also more robust: a treebank-trained parser degrades sharply on social media or transcripts, where a transformer trained on varied text holds up better. Where they are not obsolete is when the structure is the deliverable. If I need subject-verb-object triples for a knowledge graph, or noun phrases as candidate key terms, or an auditable rule that fires on a grammatical role, I need an explicit parse — a transformer's implicit syntax is not something I can read off and act on. The same applies in low-data settings, where a model has no chance to learn syntax from scratch and a parser trained on a treebank brings knowledge the task's own data cannot supply." }] },
    { level: "Senior", q: "Why is long-range agreement a problem for classical models?",
      strong: "Because n-gram models have a fixed window, and the dependency can be many tokens wide.",
      answer: [{ t: "p", text: "Grammatical agreement holds between words that can be arbitrarily far apart. I measured an ordinary sentence — engineers who joined the company last year from several different teams were promoted — where the subject and its verb sit twelve tokens apart, with the number agreement spanning that whole distance. A bigram model sees only the immediately preceding word, which here is `teams`, and would happily predict `was`. A trigram model does no better, and going further is blocked by sparsity, since the n-gram space grows as the vocabulary to the power n while the data does not. The deeper problem is that a count-based model cannot represent the *relationship* at all, only co-occurrence. Recurrent models addressed this by carrying a state forward, which works until the gradient vanishes, and attention addressed it properly by giving every position a direct connection to every other regardless of distance. That specific sentence is a good thing to keep in mind when reading about why attention mattered." }] }
  ] }
});
