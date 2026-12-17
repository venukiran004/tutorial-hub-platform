/* ============================================================================
   LESSON 3.2 — NLP with NLTK
   Tokenisers, stemmers, WordNet and collocations run for real.
   ========================================================================= */
EC.receiveLesson({
  id: "3.2",

  lede: "**Porter stems `universal`, `university` and `universe` to the same string: `univers`.** Three unrelated meanings collapsed into one feature. That is not a bug — it is what a stemmer is, a set of suffix-stripping rules with no dictionary and no idea what a word means. NLTK is the library that shows you the machinery rather than hiding it, and this lesson uses it to make the stemming-versus-lemmatisation distinction concrete, then reaches WordNet, which is the thing NLTK has that nothing else does.",

  objectives: [
    "Use NLTK's tokenisers, taggers and chunkers, and check their output rather than trusting it",
    "Contrast Porter, Snowball and WordNet normalisation on words designed to break them",
    "Navigate WordNet: synsets, hypernym paths, antonyms and path similarity",
    "Find collocations with PMI and explain why raw frequency finds nothing useful",
    "State honestly where NLTK is faster than spaCy and where it is not"
  ],

  prerequisites: ["3.1", "1.2"],

  blocks: [

    { t: "h2", n: "01", text: "What NLTK is for", id: "what" },

    {"kind": "flow", "title": "Where spaCy hands you one pipeline, NLTK hands you the parts", "caption": "NLTK **predates the production libraries by a decade** and is a teaching and research toolkit: **dozens of corpora, several implementations of most classical algorithms so you can compare them, and the lexical resources — which is the part with no real substitute.** WordNet, VADER's lexicon and the stopword lists exist nowhere else in this form. **And nothing ships with the package: `nltk.download('punkt')` fetches data at runtime, which is a deployment consideration rather than a detail.**", "cols": 3, "nodes": [{"id": "c", "label": "Corpora: Gutenberg, Brown, Reuters", "sub": "~100, one reader interface", "tone": "good"}, {"id": "a", "label": "Algorithms, several of each", "sub": "4 stemmers, many tokenisers", "tone": "good"}, {"id": "l", "label": "Lexical resources", "sub": "WordNet, VADER, stopwords", "tone": "violet"}, {"id": "n", "label": "No real substitute for those", "sub": "which is why it stays installed", "tone": "violet"}, {"id": "d", "label": "But nothing ships with the package", "sub": "downloads at runtime", "tone": "warn"}], "edges": [["c", "a"], ["a", "l"], ["l", "n"], ["n", "d"]], "t": "diagram", "id": "dg-3_2-01-0"},











    { t: "p", text: "NLTK is a teaching and research toolkit that predates the production libraries by a decade. It bundles dozens of corpora, implementations of most classical algorithms, and interfaces to lexical resources — and it makes every step inspectable. Where spaCy hands you one opinionated pipeline, NLTK hands you the parts." },

    { t: "dl", items: [
      ["Corpora", "Gutenberg, Brown, Reuters, movie reviews, WordNet, and about a hundred more, each with a consistent reader interface."],
      ["Algorithms", "Multiple tokenisers, four stemmers, taggers, chunkers, parsers — usually several implementations of each so you can compare them."],
      ["Lexical resources", "WordNet, VADER's lexicon, stopword lists in many languages. This is the part with no real substitute."],
      ["Downloads", "Nothing ships with the package. `nltk.download('punkt')` and friends fetch data at runtime, which is a deployment consideration."]
    ] },

    { t: "h2", n: "02", text: "Tokenising and tagging", id: "tokenising" },

    {"kind": "trace", "title": "The sentence splitter did not break after Inc.", "caption": "Both hard cases come out right: **`Inc.` keeps its full stop as one token, and the sentence splitter still broke after `Cupertino.` rather than after `Inc.`** — that is the **Punkt** model, which is trained rather than rule-based, doing exactly what it should. Worth noting because it is the same decision 1.1's regex got wrong on `e-mailed`: **abbreviation handling is not something a character class can express.**", "left": "step", "codeW": 160, "vars": ["output", "the hard part"], "steps": [{"code": "sent_tokenize", "state": ["2 sentences", "did NOT break after Inc."], "tone": "good", "note": "Punkt, trained"}, {"code": "word_tokenize", "state": ["14 tokens", "'Inc.' kept its full stop"], "changed": [0, 1], "tone": "good"}, {"code": "pos_tag", "state": ["NNP NNP VBD NNP NNP", "'Inc.' tagged NNP"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-3_2-02-1"},











    { t: "code", lang: "python", title: "the worked example", code:
"import nltk\nfrom nltk.tokenize import word_tokenize, sent_tokenize\nfrom nltk import pos_tag, ne_chunk\n\n# nltk.download('punkt'); nltk.download('averaged_perceptron_tagger')\n# nltk.download('maxent_ne_chunker'); nltk.download('words')\n\ntext = \"Steve Jobs founded Apple Inc. in Cupertino. He was a visionary leader.\"\n\nprint(sent_tokenize(text))\ntokens = word_tokenize(text)\ntagged = pos_tag(tokens)\n\ntree = ne_chunk(tagged)\nfor subtree in tree:\n    if hasattr(subtree, \"label\"):\n        entity = \" \".join(word for word, tag in subtree.leaves())\n        print(entity, subtree.label())",
      caption: "On NLTK 3.9 and later the downloads are `punkt_tab`, `averaged_perceptron_tagger_eng` and `maxent_ne_chunker_tab` — the older names still resolve but the data layout changed." },

    { t: "out", text:
`['Steve Jobs founded Apple Inc. in Cupertino.', 'He was a visionary leader.']
Steve PERSON
Jobs PERSON
Apple Inc. PERSON
Cupertino GPE` },

    { t: "p", text: "The tokeniser handled the hard part correctly: `Inc.` keeps its full stop as one token, and the sentence splitter still broke after `Cupertino.` rather than after `Inc.`. That is the Punkt model, which is trained rather than rule-based, doing exactly what it should." },

    { t: "h2", n: "03", text: "Built-in NER compared with spaCy", id: "nechunk" },

    {"kind": "trace", "title": "NLTK gets one entity of three right", "caption": "**NLTK 3.10.3 splits `Steve Jobs` into two entities and labels `Apple Inc.` as PERSON. spaCy's small model gets all three right.** That is the honest reason NLTK is a teaching toolkit rather than a production one: **its entity chunker is an old classifier that has not been retrained for a long time.**", "left": "entity", "codeW": 150, "vars": ["NLTK ne_chunk", "spaCy en_core_web_sm"], "steps": [{"code": "Steve Jobs", "state": ["TWO entities, both PERSON", "PERSON, one span"], "tone": "crit"}, {"code": "Apple Inc.", "state": ["PERSON", "ORG"], "changed": [0, 1], "tone": "crit"}, {"code": "Cupertino", "state": ["GPE", "GPE"], "changed": [0, 1], "tone": "good"}, {"code": "quoted result", "state": ["PERSON / ORGANIZATION / GPE", "-"], "changed": [0, 1], "tone": "warn", "note": "not what it does"}], "t": "diagram", "id": "dg-3_2-03-2"},











    { t: "p", text: "Take the sentence *Steve Jobs founded Apple Inc. in Cupertino*. The right answer is *Steve Jobs* as a person, *Apple Inc.* as an organisation and *Cupertino* as a place." },

    /* program:1 */ { t: "code", lang: "python", title: "The same sentence through spaCy (executed)", code: `import spacy
nlp = spacy.load("en_core_web_sm")
for e in nlp(text).ents: print(e.text, e.label_)`,
      out: `Steve Jobs PERSON
Apple Inc. ORG
Cupertino GPE` } /* end program:1 */,

    { t: "callout", kind: "warn", title: "Two of three entities wrong",
      body: [{ t: "p", text: "`ne_chunk` split *Steve Jobs* into two separate PERSON entities and labelled *Apple Inc.* as a PERSON. Only *Cupertino* came out right. spaCy got all three correct on the same sentence. This is not a dig at NLTK: the maximum-entropy chunker dates from an earlier era and was never the library's selling point. But it is a concrete reason not to use NLTK's NER for anything real, and you will still find tutorials that show the ideal output for this call, so run such examples yourself. The sentence is about as easy as NER gets." }] },

    { t: "h2", n: "04", text: "Stemming against lemmatisation", id: "stemming" },

    {"kind": "trace", "title": "Twelve words chosen to expose the difference, and the verb POS does most of the work", "caption": "**`ran` is the clearest row: both stemmers and the noun lemmatiser leave it alone, and only `wordnet-v` gets `run`** — so the part-of-speech argument from 1.2 is what separates the columns, not the algorithm. **`was` splits all four: Porter mangles it to `wa`, Snowball leaves it, and the verb lemmatiser returns `be`.** And the `universal / university / universe` block is the stemmer failure mode in one line: **all three collapse to `univers`, which is three unrelated meanings in one index key.**", "left": "word", "codeW": 130, "vars": ["porter", "snowball", "wordnet-n", "wordnet-v"], "steps": [{"code": "ran", "state": ["ran", "ran", "ran", "run"], "tone": "warn", "note": "only the verb POS works"}, {"code": "was", "state": ["wa", "was", "wa", "be"], "changed": [0, 1, 2, 3], "tone": "warn"}, {"code": "studies", "state": ["studi", "studi", "study", "study"], "changed": [0, 1, 2, 3], "tone": "good"}, {"code": "ponies", "state": ["poni", "poni", "pony", "ponies"], "changed": [0, 1, 2, 3], "tone": "warn"}, {"code": "universal / university / universe", "state": ["univers", "univers", "unchanged", "unchanged"], "changed": [0, 1, 2, 3], "tone": "crit", "note": "three meanings, one key"}], "t": "diagram", "id": "dg-3_2-04-3"},











    { t: "p", text: "Both reduce inflected forms to a common base, but by completely different means. A stemmer applies suffix-stripping rules and never consults a dictionary; a lemmatiser looks the word up and needs to know its part of speech. The difference shows on words chosen to expose it." },

    /* program:2 */ { t: "code", lang: "python", title: "Two stemmers and a lemmatiser (executed)", code: `from nltk.stem import PorterStemmer, SnowballStemmer, WordNetLemmatizer
porter, snowball, wn = PorterStemmer(), SnowballStemmer("english"), WordNetLemmatizer()
print(f"{'word':12s}{'porter':12s}{'snowball':12s}{'as noun':12s}{'as verb':12s}")
for w in "running runs ran better studies studying caresses ponies was universal university universe".split():
    print(f"{w:12s}{porter.stem(w):12s}{snowball.stem(w):12s}{wn.lemmatize(w, 'n'):12s}{wn.lemmatize(w, 'v'):12s}")`,
      out: `word        porter      snowball    as noun     as verb     
running     run         run         running     run         
runs        run         run         run         run         
ran         ran         ran         ran         run         
better      better      better      better      better      
studies     studi       studi       study       study       
studying    studi       studi       studying    study       
caresses    caress      caress      caress      caress      
ponies      poni        poni        pony        ponies      
was         wa          was         wa          be          
universal   univers     univers     universal   universal   
university  univers     univers     university  university  
universe    univers     univers     universe    universe` } /* end program:2 */,

    { t: "callout", kind: "trap", title: "Three findings in that table",
      body: [{ t: "p", text: "**Stemmers over-merge.** *universal*, *university* and *universe* all become `univers` — three unrelated concepts sharing one feature, and no amount of downstream modelling recovers the distinction. **Stemmers produce non-words.** `studi`, `poni`, and Porter's `wa` for *was* are not English, which is fine for a retrieval index and useless anywhere a human reads the output. **Lemmatisation needs the POS tag.** `ran` stays `ran` by default because WordNet's lemmatiser assumes a noun; tell it `pos=\"v\"` and it gives `run`. That default is why lemmatisation so often appears not to work — it is doing exactly what you asked, for the wrong part of speech." }] },

    { t: "p", text: "Snowball differs from Porter only slightly here — it leaves *was* alone where Porter mangles it to `wa` — but it is the better default: it is the same author's revision, handles more edge cases, and supports fifteen languages where Porter is English only." },

    { t: "h2", n: "05", text: "WordNet", id: "wordnet" },

    {"kind": "trace", "title": "Eighteen senses of bank, and a similarity you can print the reason for", "caption": "**`bank` has 18 synsets and `run` has 57** — which is the sense inventory a distributional model never gives you explicitly. `path_similarity` scores two synsets by distance in the hypernym tree: **dog/cat at 0.2000 against dog/car at 0.0769.** Crude next to an embedding, **and interpretable: you can print the path — `entity → physical_entity → object → whole → living_thing → organism → animal → domestic_animal → dog` — and see exactly why.** That is the trade WordNet always offers.", "left": "query", "codeW": 170, "vars": ["result", "and you can see why"], "steps": [{"code": "synsets('bank')", "state": ["18 senses", "sloping land / institution / ridge"], "tone": "accent"}, {"code": "synsets('run')", "state": ["57 senses", "-"], "changed": [0, 1], "tone": "accent"}, {"code": "path_similarity(dog, cat)", "state": ["0.2000", "both under domestic_animal"], "changed": [0, 1], "tone": "good"}, {"code": "path_similarity(dog, car)", "state": ["0.0769", "diverge at physical_entity"], "changed": [0, 1], "tone": "good"}, {"code": "antonyms(good.a.01)", "state": ["['bad']", "hand-built, not inferred"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-3_2-05-4"},











    { t: "p", text: "WordNet is a hand-built lexical database: words grouped into synsets (sets of synonyms sharing one meaning), linked by relations — hypernym for *is-a*, hyponym for the inverse, meronym for *part-of*, plus antonymy. It encodes what a word *means* and how meanings relate, which no amount of distributional training gives you directly." },

    /* program:3 */ { t: "code", lang: "python", title: "Senses, distances and relations (executed)", code: `from nltk.corpus import wordnet
bank = wordnet.synsets("bank")
print(f"bank has {len(bank)} synsets, run has {len(wordnet.synsets('run'))}")
for s in bank[:3]: print(f"  {s.name():38s} {s.definition()[:60]}")
dog, cat, car = (wordnet.synset(n) for n in ("dog.n.01", "cat.n.01", "car.n.01"))
print(f"path similarity: dog/cat {dog.path_similarity(cat):.4f}, dog/car {dog.path_similarity(car):.4f}")
print(" -> ".join(s.name().split(".")[0] for s in dog.hypernym_paths()[-1]))
good = wordnet.synset("good.a.01").lemmas()[0]
print("antonym of good:", good.antonyms()[0].name())`,
      out: `bank has 18 synsets, run has 57
  bank.n.01                              sloping land (especially the slope beside a body of water)
  depository_financial_institution.n.01  a financial institution that accepts deposits and channels t
  bank.n.03                              a long ridge or pile
path similarity: dog/cat 0.2000, dog/car 0.0769
entity -> physical_entity -> object -> whole -> living_thing -> organism -> animal -> chordate -> vertebrate -> mammal -> placental -> carnivore -> canine -> dog
antonym of good: bad` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "Why the polysemy counts matter",
      body: [{ t: "p", text: "*bank* has **18** distinct senses and *run* has **57**. Every one of those is a different meaning a static word embedding has to average into a single vector — which is precisely the failure you measured in lesson 1.6 and watched Marian avoid in lesson 2.7. WordNet's sense inventory is the explicit version of what contextual embeddings learn implicitly. It also gives you the antonym relation, which distributional methods are famously bad at: *good* and *bad* appear in near-identical contexts, so their embeddings are similar, while WordNet records them as opposites." }] },

    { t: "p", text: "`path_similarity` scores two synsets by how far apart they sit in the hypernym tree — dog and cat at 0.2000, dog and car at 0.0769. It is crude compared with an embedding, but it is interpretable: you can print the path and see exactly why. That is the trade WordNet always offers — less coverage and less nuance, in exchange for being able to explain every number." },

    { t: "h2", n: "06", text: "Frequency and collocations", id: "collocations" },

    {"kind": "trace", "title": "The scoring function decides whether you find any collocations at all", "caption": "Same 161,600 tokens of *Emma*, two scoring functions, two completely different lists. **Raw frequency returns `to be`, `of the`, `it was` — grammar, not phrases.** PMI returns `brunswick square`, `william larkins`, `box hill`, `maple grove`: **proper nouns and place names, which is what a collocation is.** And the one junk entry is instructive: **`don t` is a tokenisation artefact, so PMI faithfully reports that the apostrophe split produced a highly-associated pair.**", "left": "scoring function", "codeW": 160, "vars": ["top bigrams", "what they are"], "steps": [{"code": "raw frequency", "state": ["to be, of the, it was, in the", "grammar"], "tone": "crit"}, {"code": "PMI", "state": ["brunswick square, william larkins", "names and places"], "changed": [0, 1], "tone": "good"}, {"code": "PMI, continued", "state": ["box hill, maple grove, abbey mill", "real collocations"], "changed": [0], "tone": "good"}, {"code": "and one artefact", "state": ["don t", "the apostrophe split"], "changed": [0, 1], "tone": "warn"}], "t": "diagram", "id": "dg-3_2-06-5"},











    { t: "p", text: "A collocation is a word pair that co-occurs more than chance would predict — a fixed phrase rather than an accident of grammar. The scoring function decides whether you find any." },

    { t: "code", lang: "python", title: "PMI over a real corpus", code:
"from nltk.collocations import BigramCollocationFinder\nfrom nltk.metrics import BigramAssocMeasures\nfrom nltk.corpus import gutenberg\n\nwords = [w.lower() for w in gutenberg.words(\"austen-emma.txt\") if w.isalpha()]\n\nfinder = BigramCollocationFinder.from_words(words)\nfinder.apply_freq_filter(10)          # without this, PMI returns only hapaxes\nprint(finder.nbest(BigramAssocMeasures.pmi, 8))",
      caption: "`apply_freq_filter` is not optional. PMI is maximised by pairs that occur once and only together, so without a frequency floor it returns nothing but noise." },

    /* program:after:PMI over a real corpus */ { t: "code", lang: "python", title: "PMI against raw frequency (executed)", code: `print(f"{len(words):,} alphabetic tokens")
print("by PMI      :", ", ".join(" ".join(p) for p in finder.nbest(BigramAssocMeasures.pmi, 8)))
print("by frequency:", ", ".join(" ".join(p) for p in finder.nbest(BigramAssocMeasures.raw_freq, 8)))`,
      out: `161,600 alphabetic tokens
by PMI      : brunswick square, don t, william larkins, box hill, maple grove, abbey mill, colonel campbell, robert martin
by frequency: to be, of the, it was, in the, i am, she had, she was, had been` } /* end program:after:PMI over a real corpus */,

    { t: "callout", kind: "insight", title: "PMI finds names; frequency finds grammar",
      body: [{ t: "p", text: "The PMI list is almost entirely proper nouns and place names — *Brunswick Square*, *William Larkins*, *Box Hill*. These are genuine fixed phrases: the words essentially never appear apart. The raw-frequency list is *to be*, *of the*, *it was* — function-word pairs that are common because English is common, carrying no information about this novel at all. This is the same idf intuition from lesson 1.4 in a different guise: raw counts measure how much English a text contains, and you need a contrastive statistic to measure what the text is *about*." }] },

    { t: "h2", n: "07", text: "NLTK or spaCy: timing the same work", id: "speed" },

    { t: "p", text: "It is often said that spaCy is fast and NLTK is slow. On the same work, that is only half true." },

    /* program:4 */ { t: "code", lang: "python", title: "Timing the same work in both (executed)", code: `import time
docs = ["The committee approved the new budget after a long and difficult debate on Tuesday evening."] * 300
def timed(f):
    f(); start = time.perf_counter(); f(); return time.perf_counter() - start
only_tagger = spacy.load("en_core_web_sm", exclude=["parser", "ner", "lemmatizer", "attribute_ruler"])
for name, f, g in (("tokenise", lambda: [word_tokenize(d) for d in docs], lambda: [nlp.make_doc(d) for d in docs]),
                   ("tokenise and tag", lambda: [pos_tag(word_tokenize(d)) for d in docs], lambda: list(only_tagger.pipe(docs)))):
    a, b = timed(f), timed(g)
    print(f"{name:17s} NLTK {a:.3f} s   spaCy {b:.3f} s")`,
      out: `tokenise          NLTK 0.028 s   spaCy 0.002 s
tokenise and tag  NLTK 0.108 s   spaCy 0.132 s` } /* end program:4 */,

    { t: "callout", kind: "note", title: "Why tagging takes about the same time in both",
      body: [{ t: "p", text: "Tokenising alone is far quicker in spaCy: its tokeniser is compiled code and it caches tokens it has seen, which helps here because the 300 documents are the same sentence. Add tagging and the two libraries are close: 0.108 s for NLTK and 0.132 s for spaCy. NLTK's tagger is an averaged perceptron over hand-designed features, one sum of weights per token. spaCy's tagger reads the output of `tok2vec`, a neural encoder that has to run over the whole document first. What you get for that work is accuracy: spaCy's NER got all three entities right where NLTK's got one. **Choose on accuracy and deployment, not on the speed of tagging**, and time your own documents if speed matters." }] },

    { t: "diagram", kind: "compare", title: "Which library, for what",
      columns: [
        { title: "NLTK", tone: "teal", items: [
          "Dozens of bundled corpora",
          "WordNet, with no real substitute",
          "Several implementations to compare",
          "Weak NER: 1 of 3 entities correct",
          "Data downloaded at runtime",
          "Teaching, research, lexical work"
        ] },
        { title: "spaCy", tone: "good", items: [
          "One opinionated pipeline",
          "No lexical database",
          "One implementation, tuned",
          "Strong NER: 3 of 3 correct",
          "Models pinned as artefacts",
          "Production annotation at scale"
        ] }
      ] },

    { t: "p", text: "In practice they are not competitors so much as different layers. A production system runs spaCy; the same team reaches for NLTK when it needs WordNet for a synonym expansion, a bundled corpus to sanity-check something, or a second implementation of an algorithm to check the first against." },

    { t: "code", lang: "python", title: "VADER and FreqDist: the two NLTK pieces still worth reaching for",
      code: `import nltk
from nltk.sentiment import SentimentIntensityAnalyzer
from nltk import FreqDist

nltk.download("vader_lexicon", quiet=True)

# VADER: a rule-based, lexicon-and-heuristics sentiment scorer. No model, no
# training, no GPU -- and it handles the things a bag-of-words classifier does
# not: negation, intensifiers, punctuation and capitalisation.
sia = SentimentIntensityAnalyzer()
sia.polarity_scores("The service was not great.")
#   {'neg': 0.37, 'neu': 0.63, 'pos': 0.0, 'compound': -0.3865}
sia.polarity_scores("The service was GREAT!!!")
#   {'neg': 0.0, 'neu': 0.33, 'pos': 0.67, 'compound': 0.7778}
#
# compound is the one to use: the sum of the valences, normalised to -1..1.
# The conventional cut-offs are >= 0.05 positive, <= -0.05 negative.

# FreqDist is a Counter with the text-specific conveniences attached:
fd = FreqDist(tokens)
fd.most_common(10)
fd.hapaxes()[:5]            # words appearing exactly once -- usually most of them
fd.plot(20, cumulative=True)`,
      caption: "**VADER is the baseline that keeps winning on short social text**, because the things it encodes are exactly what that register uses — negation, intensifiers, repeated punctuation, capitals as shouting. It needs no training data at all, which also makes it the honest comparison point for any fine-tuned sentiment model you are about to justify." },
    { t: "p", text: "The weakness is the same as its strength: a fixed lexicon means **a domain word carrying strong sentiment in your data has no entry at all** — \u201csick\u201d in a product review, \u201cflat\u201d in a drinks review — and VADER scores those neutral. `FreqDist.hapaxes()` is worth running early for a related reason: the single-occurrence words are usually most of the vocabulary, and that number decides whether a count-based model has any chance." },

    { t: "exercise", kind: "Challenge", title: "Break the normalisers", difficulty: "core", minutes: 35,
      requirements: [
        "Find five more word triples that Porter conflates into one stem the way it does universal, university and universe.",
        "Lemmatise a document twice — once with the default noun assumption, once feeding real POS tags from `pos_tag`. Count how many lemmas differ.",
        "Walk the hypernym path from a domain term of yours up to `entity` and note where it stops being useful.",
        "Run PMI collocations on your own corpus with frequency floors of 1, 5, 20 and 100, and describe how the output changes at each.",
        "Use WordNet antonyms to build a negation-aware word list, then test it against the failing sentiment component from lesson 3.1."
      ],
      hint: "Map Penn Treebank tags to WordNet's four parts of speech before lemmatising: tags starting with V become 'v', J becomes 'a', R becomes 'r', and everything else stays a noun.",
      solution: {
        lang: "python", title: "break_normalisers.py",
        code: `import itertools, collections
from nltk.stem import PorterStemmer, WordNetLemmatizer
from nltk import pos_tag, word_tokenize
from nltk.corpus import wordnet as wn, gutenberg
from nltk.collocations import BigramCollocationFinder
from nltk.metrics import BigramAssocMeasures

# 1. Test candidate triples of unrelated meanings and keep the ones Porter merges.
ps = PorterStemmer()
cands = [("general", "generous", "generate"), ("organ", "organic", "organize"), ("new", "news", "newness"),
         ("polite", "police", "policy"), ("arm", "army", "armed"), ("execute", "executive", "execution"),
         ("author", "authority", "authorize"), ("communism", "community", "commune"), ("past", "pasta", "paste"),
         ("probe", "probate", "probation"), ("operate", "opera", "operation")]
for t in cands:
    st = {ps.stem(w) for w in t}
    if len(st) == 1: print(f"Porter merges {t} -> {st.pop()!r}")
# 2. Lemmatise with the noun default and with real POS tags.
lem = WordNetLemmatizer()
text = "The teams were running faster and the batteries had stopped charging, so the engineers rebuilt the cells."
toks = word_tokenize(text)
wnpos = lambda t: {"V": "v", "J": "a", "R": "r"}.get(t[0], "n")
default = [lem.lemmatize(w.lower()) for w in toks]
tagged = [lem.lemmatize(w.lower(), wnpos(p)) for w, p in pos_tag(toks)]
diff = [(a, b) for a, b in zip(default, tagged) if a != b]
print(f"\\n{len(diff)} of {len(toks)} lemmas change with POS:", diff)

# 3. Hypernym path from a domain term.
print("\\nhypernym path:", " -> ".join(s.name().split(".")[0] for s in wn.synset("battery.n.02").hypernym_paths()[0][::-1]))

# 4. PMI collocations at several frequency floors.
words = [w.lower() for w in gutenberg.words("austen-emma.txt") if w.isalpha()]
for floor in (1, 5, 20, 100):
    f2 = BigramCollocationFinder.from_words(words); f2.apply_freq_filter(floor)
    print(f"floor {floor:3}: {f2.nbest(BigramAssocMeasures.pmi, 5)}")

# 5. Antonym-aware negation list from WordNet.
def antonyms(w): return sorted({a.name() for s in wn.synsets(w, pos="a") for l in s.lemmas() for a in l.antonyms()})
for w in ("good", "happy", "useful"): print(f"antonyms({w}) = {antonyms(w)}")
`,
        out: `Porter merges ('general', 'generous', 'generate') -> 'gener'
Porter merges ('organ', 'organic', 'organize') -> 'organ'
Porter merges ('execute', 'executive', 'execution') -> 'execut'
Porter merges ('author', 'authority', 'authorize') -> 'author'
Porter merges ('communism', 'community', 'commune') -> 'commun'

6 of 19 lemmas change with POS: [('were', 'be'), ('running', 'run'), ('had', 'have'), ('stopped', 'stop'), ('charging', 'charge'), ('rebuilt', 'rebuild')]

hypernym path: battery -> electrical_device -> device -> instrumentality -> artifact -> whole -> object -> physical_entity -> entity
floor   1: [('adequate', 'restoratives'), ('al', 'fresco'), ('baly', 'craig'), ('base', 'aspersion'), ('beet', 'root')]
floor   5: [('barouche', 'landau'), ('o', 'clock'), ('court', 'plaister'), ('brunswick', 'square'), ('sore', 'throat')]
floor  20: [('maple', 'grove'), ('colonel', 'campbell'), ('robert', 'martin'), ('depend', 'upon'), ('few', 'minutes')]
floor 100: [('frank', 'churchill'), ('jane', 'fairfax'), ('every', 'body'), ('miss', 'bates'), ('am', 'sure')]
antonyms(good) = ['bad', 'evil']
antonyms(happy) = ['unhappy']
antonyms(useful) = ['useless']`,
        notes: [
          { t: "p", text: "Five of the candidate triples collapsed to one stem: general, generous and generate all became 'gener'; organ, organic and organize became 'organ'. A stemmer has no dictionary, so it cannot know these are unrelated. Testing candidates you choose is more reliable than searching a lexicon automatically: an automatic search mostly finds legitimately related forms such as abrasion and abrasive." },
          { t: "p", text: "Feeding real POS tags changed 6 of 19 lemmas, every one of them a verb: 'were' to 'be', 'running' to 'run', 'rebuilt' to 'rebuild'. With the default noun assumption the lemmatiser is close to a no-op on verbs, which is why it so often looks broken." },
          { t: "p", text: "The hypernym path from battery stops being useful after 'device'. 'instrumentality', 'artifact' and 'whole' are too general to group anything usefully. With no frequency floor, PMI ranks one-off pairs such as 'adequate restoratives'. At a floor of 100 it returns character names and stock phrases. A floor of 5–20 is usually where real collocations appear. WordNet antonyms give a clean list for single adjectives ('good' → 'bad', 'evil'). They do nothing for the scope problem the 3.1 component failed on." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: 'university' and 'universe' counted as one word",
      body: [
        { t: "p", text: "**Symptom.** A search-analytics report merged queries about university courses with queries about astronomy." },
        { t: "p", text: "**Mechanism.** The pipeline used the Porter stemmer, which reduces both words to 'univers'. Stemming applies suffix rules with no notion of meaning." },
        { t: "p", text: "**Fix.** Analysis uses lemmatisation with part-of-speech tags, and stemming is kept only where recall matters more than precision." }
      ] }
  ],

  takeaways: [
    "Porter stems universal, university and universe all to `univers`, and was to `wa` — stemmers over-merge and produce non-words.",
    "WordNet's lemmatiser assumes nouns: `ran` stays `ran` until you pass `pos=\"v\"`, which is why lemmatisation so often looks broken.",
    "Snowball is the better default stemmer — same author, more edge cases handled, fifteen languages.",
    "NLTK's `ne_chunk` split 'Steve Jobs' and called 'Apple Inc.' a PERSON; spaCy's small model got all three entities right.",
    "WordNet records 18 senses for `bank` and 57 for `run` — the explicit version of the polysemy that static embeddings average away.",
    "WordNet gives antonyms, which distributional methods get wrong because `good` and `bad` share contexts.",
    "PMI collocations surface fixed phrases and proper nouns; raw frequency surfaces function-word pairs and tells you nothing about the text.",
    "spaCy tokenises far faster than NLTK, but tokenise-plus-tag took about the same time in both on short documents, because spaCy runs a neural encoder first."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why do 'universal', 'university' and 'universe' all stem to `univers`?",
      options: ["A bug in the Porter implementation", "Rule-based stripping, with no meaning", "A shared etymology it looks up", "The corpus was too small"],
      answer: 1,
      why: "Porter is a fixed sequence of suffix-stripping rules applied to the surface string. It has no lexicon to tell it these are three unrelated concepts, so all three lose their endings and land on the same output. Three distinct meanings become one feature, and nothing downstream can recover the distinction." },
    { stem: "Why does WordNet's lemmatiser return 'ran' for 'ran'?",
      options: ["'ran' is not in WordNet at all", "It assumes noun; pos='v' gives 'run'", "It only handles regular verbs", "The WordNet data is not downloaded"],
      answer: 1,
      why: "`lemmatize()` takes a `pos` argument defaulting to noun. As a noun, 'ran' has no simpler form, so it comes back unchanged. Pass `pos=\"v\"` and you get 'run'. This is the most common reason lemmatisation appears not to work — it needs POS tags, which means running a tagger first." },
    { stem: "Why does `apply_freq_filter` matter before ranking collocations by PMI?",
      options: ["It speeds up the collocation search", "PMI favours one-off pairs: pure noise", "It removes stopwords before ranking", "PMI requires equal frequencies"],
      answer: 1,
      why: "PMI measures how much more often two words co-occur than independence predicts, and that ratio is highest for a pair appearing exactly once, in each other's company. A frequency floor is what makes the statistic usable — at a floor of 10 over Emma it returned Brunswick Square and William Larkins rather than hapax noise." },
    { stem: "What did comparing NLTK and spaCy on tokenise-plus-tag actually show?",
      options: ["spaCy was ten times faster at it", "Both took roughly the same time", "NLTK was ten times faster at it", "NLTK failed to complete the run"],
      answer: 1,
      why: "NLTK took 0.108 s and spaCy 0.132 s on 300 short documents, although spaCy's tokeniser alone was far faster. NLTK's averaged perceptron tagger adds up a few weights per token; spaCy must run its neural encoder over the document first. spaCy is markedly more accurate, which is the better reason to choose it." }
  ] },

  interview: { title: "Interview", sub: "NLTK and lexical resources", questions: [
    { level: "Core", q: "What is the difference between stemming and lemmatisation, and when would you use each?",
      strong: "Stemming is rule-based suffix stripping with no dictionary; lemmatisation is a dictionary lookup needing POS. Stem for retrieval, lemmatise for anything readable.",
      answer: [{ t: "p", text: "A stemmer applies suffix-stripping rules to the surface string, with no dictionary and no idea what the word means. A lemmatiser looks the word up in a lexicon and returns a real base form, but it needs the part of speech to do it. The practical consequences are sharp in both directions. Stemmers over-merge: Porter maps universal, university and universe all to `univers`, collapsing three unrelated concepts into one feature. They also emit non-words — `studi`, `poni`, `wa` for was — which is harmless in a retrieval index and unacceptable anywhere a human sees the output. Lemmatisers are correct but slower and dependent on tagging: WordNet's returns `ran` for ran until you tell it the word is a verb, which trips people up constantly. So: stemming when the output feeds a bag-of-words index and speed matters, lemmatisation when the output is read by a person or feeds something that needs real words. And if I'm stemming I use Snowball, not Porter — same author, better edge cases, and it handles fifteen languages." }] },
    { level: "Core", q: "What is WordNet and what would you use it for?",
      strong: "A hand-built lexical database of synsets and relations — the reliable source for antonyms and sense inventories.",
      answer: [{ t: "p", text: "It's a hand-curated database where words are grouped into synsets — sets of synonyms sharing one meaning — linked by relations: hypernym for is-a, hyponym for the inverse, meronym for part-of, and antonymy. I'd use it for three things. Query expansion, where you widen a search with genuine synonyms rather than embedding neighbours that are merely related. Antonym detection, which is the case where distributional methods are outright bad — good and bad occur in nearly identical contexts so their embeddings are close, while WordNet simply records them as opposites. And as an interpretable similarity: path similarity gave dog/cat 0.2000 against dog/car 0.0769, and unlike a cosine you can print the hypernym path and see exactly why. It's also a good way to make polysemy concrete — bank has 18 senses and run has 57, and every one of those is a meaning a static embedding has to average into one vector. The limitations are that it's English-first, coverage of new and domain-specific vocabulary is poor, and it's been essentially frozen for years." }] },
    { level: "Senior", q: "A teammate wants to build production NER with NLTK. What do you say?",
      strong: "Show them the measurement: `ne_chunk` got one of three entities right on a trivial sentence.",
      answer: [{ t: "p", text: "I'd run it rather than argue about it. On 'Steve Jobs founded Apple Inc. in Cupertino', `ne_chunk` split Steve Jobs into two separate PERSON entities and labelled Apple Inc. as a PERSON — one of three correct, on about the easiest NER sentence there is. spaCy's small model got all three right on the same input. That's a concrete measurement on their own example, which is more persuasive than a general claim about library quality. The underlying reason is that NLTK's maximum-entropy chunker is from an earlier generation and was never what the library was for. NLTK's real value is the corpora, WordNet, and having several implementations of an algorithm side by side so you can compare them — those are genuinely hard to get elsewhere. So the recommendation is spaCy for the annotation pipeline, or a fine-tuned transformer if the domain is specialised, and keep NLTK around for the lexical work. I'd also note the deployment angle: NLTK downloads its data at runtime, so a production container needs those fetched at build time or it fails on a cold start in an environment with no network." }] }
  ] }
});
