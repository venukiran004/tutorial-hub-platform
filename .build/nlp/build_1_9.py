"""Lesson 1.9 — Morphology, Chunking and Constituency Parsing."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, Q, TABLE, emit, lesson

C = Cells()
MORPH = C.code("Word forms and their features (executed)", '''
import spacy
nlp = spacy.load("en_core_web_sm")
for t in nlp("She was running past two unbreakable glasses."):
    if t.is_alpha: print(f"{t.text:12} lemma {t.lemma_:12} {t.pos_:5} {t.morph}")
''')
SEG = C.code("Do subword tokens follow word parts? (executed)", '''
from transformers import AutoTokenizer
tok = AutoTokenizer.from_pretrained("bert-base-uncased")
for w, parts in (("unbreakable", "un+break+able"), ("running", "run+ing"), ("antidisestablishment", "anti+dis+establish+ment"), ("kindness", "kind+ness"), ("rewatchable", "re+watch+able")):
    print(f"{w:22} morphemes {parts:26} WordPiece {'+'.join(p.lstrip('#') for p in tok.tokenize(w))}")
''')
CHUNK = C.code("A noun-phrase chunker in three lines of grammar (executed)", '''
import nltk
from nltk.corpus import conll2000
grammar = nltk.RegexpParser("NP: {<DT|PP\\$>?<JJ.*|VBN|VBG|CD>*<NN.*>+}\\n    {<PRP>}")
sent = [("the", "DT"), ("little", "JJ"), ("yellow", "JJ"), ("dog", "NN"), ("barked", "VBD"), ("at", "IN"), ("the", "DT"), ("cat", "NN")]
tree = grammar.parse(sent)
print(tree)
print("as IOB tags:", [(w, iob) for w, _, iob in nltk.chunk.tree2conlltags(tree)])
''')
EVAL = C.code("Rules against a tagger that learns, on CoNLL-2000 (executed)", '''
train, test = (conll2000.chunked_sents(f, chunk_types=["NP"]) for f in ("train.txt", "test.txt"))
class Learned(nltk.ChunkParserI):
    def __init__(self, data):
        pairs = [[(t, c) for _, t, c in nltk.chunk.tree2conlltags(s)] for s in data]
        one = nltk.UnigramTagger(pairs); self.tagger = nltk.BigramTagger(pairs, backoff=one)
    def parse(self, sent):
        tags = [t for _, t in sent]; got = self.tagger.tag(tags)
        return nltk.chunk.conlltags2tree([(w, t, c or "O") for (w, t), (_, c) in zip(sent, got)])
print("test sentences:", len(test))
for name, p in (("no chunks at all", nltk.RegexpParser("")), ("grammar above", grammar), ("bigram tagger on POS tags", Learned(train))):
    s = p.accuracy(test)
    print(f"{name:26} word accuracy {s.accuracy():.3f}   chunk precision {s.precision():.3f}  recall {s.recall():.3f}  F1 {s.f_measure():.3f}")
''')
CKY = C.code("CKY: every phrase that can cover every span (executed)", '''
LEX = {"I": ["NP"], "saw": ["V"], "the": ["Det"], "a": ["Det"], "man": ["N"], "telescope": ["N"], "with": ["P"]}
RULES = {("NP", "VP"): ["S"], ("Det", "N"): ["NP"], ("NP", "PP"): ["NP"], ("V", "NP"): ["VP"], ("VP", "PP"): ["VP"], ("P", "NP"): ["PP"]}

def cky(words):
    n = len(words)
    chart = {(i, i + 1): {a: 1 for a in LEX[w]} for i, w in enumerate(words)}       # span -> {symbol: number of ways}
    for length in range(2, n + 1):
        for i in range(n - length + 1):
            k, cell = i + length, {}
            for j in range(i + 1, k):                                              # split point
                for b, nb in chart[i, j].items():
                    for c, nc in chart[j, k].items():
                        for a in RULES.get((b, c), []):
                            cell[a] = cell.get(a, 0) + nb * nc
            chart[i, k] = cell
    return chart

words = "I saw the man with a telescope".split()
chart = cky(words)
for (i, k), cell in sorted(chart.items(), key=lambda x: (x[0][1] - x[0][0], x[0])):
    if cell and k - i > 1: print(f"{' '.join(words[i:k]):32} {cell}")
print("ways to read the whole sentence:", chart[0, len(words)]["S"])
''')
GROW = C.code("Each extra phrase multiplies the readings (executed)", '''
s = "I saw the man".split()
for n in range(1, 8):
    s += "with a telescope".split()
    print(f"{n} 'with' phrases: {cky(s)[0, len(s)]['S']:>5,} readings")
''')
PCFG = C.code("Probabilities choose between the readings (executed)", '''
g = nltk.PCFG.fromstring("""
S -> NP VP [1.0]
NP -> 'I' [0.3] | Det N [0.5] | NP PP [0.2]
VP -> V NP [0.6] | VP PP [0.4]
PP -> P NP [1.0]
Det -> 'the' [0.6] | 'a' [0.4]
N -> 'man' [0.5] | 'telescope' [0.5]
V -> 'saw' [1.0]
P -> 'with' [1.0]
""")
for t in nltk.InsideChartParser(g).parse(words):
    print(f"{t.prob():.6f}  'with' phrase attached to the {'verb' if t[1].label() == 'VP' and t[1][0].label() == 'VP' else 'noun'}")
''')
C.data("chart", "print(json.dumps([[i, k, c] for (i, k), c in chart.items()]))")
SOL = C.solution("solution.py", '''
from collections import Counter
from nltk.corpus import treebank

# 1. Read a grammar off real trees.
rules = Counter(p for t in treebank.parsed_sents()[:3000] for p in t.productions() if p.is_nonlexical())
total = Counter()
for p, c in rules.items(): total[p.lhs()] += c
print(f"{len(rules):,} different phrase rules in 3,000 sentences; {sum(c == 1 for c in rules.values()):,} were used once")
print("most common rules for VP:")
for p, c in [x for x in rules.most_common() if str(x[0].lhs()) == "VP"][:4]: print(f"   {c / total[p.lhs()]:.3f}  {p}")

# 2. Rules in new sentences that the first 3,000 never showed.
new = [p for t in treebank.parsed_sents()[3000:] for p in t.productions() if p.is_nonlexical()]
print(f"rules needed by the other {len(treebank.parsed_sents()) - 3000} sentences but never seen: {sum(p not in rules for p in new) / len(new):.1%} of uses")

# 3. Where does a PP go when it follows 'VERB NP'? Count both structures.
inside = outside = 0
for t in treebank.parsed_sents():
    for vp in t.subtrees(lambda x: x.label() == "VP"):
        labels = [c.label().split("-")[0] for c in vp if not isinstance(c, str)]
        for a, b in zip(labels, labels[1:]): outside += a == "NP" and b == "PP"
        for c in vp:
            if not isinstance(c, str) and c.label().split("-")[0] == "NP":
                kids = [k.label().split("-")[0] for k in c if not isinstance(k, str)]
                inside += kids[:2] == ["NP", "PP"]
print(f"PP after an object: attached to the noun {inside}, to the verb {outside}")
''', ["Two thirds of the phrase rules were used once, and 6.5% of the rules needed by new sentences were never seen. Flat treebank rules are a long tail, just like words, so practical parsers break rules into binary steps or score spans directly with a neural network.", "On real text a *with*-type phrase after an object attached to the verb 1,782 times and to the noun 1,239 times. Always choosing the verb would be right only 59% of the time. The words themselves decide, which is why a parser needs lexical information and not only categories."])
C.run()

words = "I saw the man with a telescope".split()
cell = {(i, k): " ".join(f"{a}×{c}" if c > 1 else a for a, c in v.items()) for i, k, v in C["chart"]}
def board(m): return [[cell.get((i, k), "") if 0 < k - i <= m else "" for k in range(1, 8)] for i in range(7)]
say = ["**Length 1.** Each word gets its category from the lexicon. *saw* is a verb, *man* is a noun.",
       "**Length 2.** Join two neighbouring cells when a rule allows it. Det + N makes an NP twice: *the man* and *a telescope*.",
       "**Length 3.** V + NP makes the verb phrase *saw the man*, and P + NP makes the phrase *with a telescope*.",
       "**Length 4.** *I saw the man* is already a complete sentence. The chart keeps it, because a longer phrase may need a part of it.",
       "**Length 5.** NP + PP makes *the man with a telescope*: one noun phrase, in which the man has the telescope.",
       "**Length 6.** The verb phrase can be built in **two ways**: *saw the man* + *with a telescope*, or *saw* + *the man with a telescope*. The cell counts both.",
       "**Length 7.** The top-right cell covers the whole sentence. It holds S, built two ways: the sentence is grammatical and ambiguous."]
trace = GRID("Filling the CKY chart", "The row is the first word of a span and the column is its last word. Short spans are filled first.", [
    {"label": f"length {m}", "cells": board(m), "rowLabels": words, "colLabels": words, "note": say[m - 1]} for m in range(1, 8)], hint="Seven steps")

blocks = [
    H2("01", "morph", "Morphology: the parts of a word"),
    P("A **morpheme** is the smallest part of a word that carries meaning. *Unbreakable* has three: *un-*, *break* and *-able*. There are two ways to build words from them."),
    TABLE(["", "Inflection", "Derivation"], [
        ["Does what", "changes the form of the same word", "makes a new word"], ["Example", "run → running, glass → glasses", "kind → kindness, break → unbreakable"],
        ["Word class", "stays the same", "often changes"], ["For search", "usually safe to merge", "often not safe to merge"]]),
    MORPH,
    P("The features say what each ending means: *was* is past and singular, *running* is a participle. English has few such forms. Turkish and Finnish build long words from many suffixes, so one verb can have hundreds of forms. There, a word-level vocabulary fails quickly."),
    SEG,
    P("Subword tokenisers count characters that occur together; nobody taught them grammar. Here they often cut at a morpheme edge and sometimes do not: *antidisestablishment* becomes `est+ab+lish`. That is usually fine for a large model and is a reason to check the tokens of rare technical words."),
    H2("02", "chunk", "Chunking: phrases without a full parse"),
    P("**Chunking**, or shallow parsing, finds short non-overlapping phrases such as *the little yellow dog*. It needs only POS tags, so it is fast. The grammar below says: an optional determiner, any adjectives or numbers, then one or more nouns."),
    CHUNK,
    P("The IOB tags turn the chunks into one label per word: **B** begins a chunk, **I** continues it and **O** is outside. With that format any tagger can learn chunking, and the same trick works for entities (Lesson 1.7)."),
    EVAL,
    P("Look at the two kinds of score. Labelling every word O is right for 43.4% of words and finds no phrase at all. Always judge chunking by **F1 over whole chunks**. The learned tagger uses nothing but the current and previous POS tag, and it beats the hand-written grammar by ten points of F1."),
    H2("03", "cfg", "Constituency: phrases inside phrases"),
    P("A **constituency parse** groups words into phrases and phrases into larger phrases, until one node covers the sentence. A **context-free grammar (CFG)** lists the allowed groupings, such as *S → NP VP*. A **dependency parse** (Lesson 1.8) instead links each word to its head word."),
    TABLE(["", "Constituency", "Dependency"], [
        ["Answers", "Which words form a phrase?", "Which word does this one depend on?"], ["Nodes", "words and phrases", "words only"],
        ["Good for", "finding noun phrases, checking structure", "who did what to whom"], ["Languages with free word order", "awkward", "natural"], ["Common tools", "`benepar`, Stanza", "spaCy, Stanza"]]),
    P("The **CKY algorithm** finds every parse without trying every tree. It fills a table from short spans to long ones and reuses each result."),
    CKY, trace,
    MATH("\\text{chart}[i,k] = \\{A : A \\to B\\,C,\; B \\in \\text{chart}[i,j],\; C \\in \\text{chart}[j,k]\\}", "A phrase A covers words i to k if some split point j leaves a B on the left and a C on the right."),
    P("There are about n²/2 spans and up to n split points for each, so the work grows with **n³** times the size of the grammar. CKY needs every rule to have exactly two parts on the right. Any CFG can be rewritten in that form, called Chomsky normal form."),
    H2("04", "pcfg", "Too many parses, and how to choose"),
    GROW,
    P("The counts are the Catalan numbers, and they grow faster than any fixed multiple you would accept in practice. Enumerating parses is not an option for real sentences. We need a score."),
    PCFG,
    P("A **probabilistic CFG** gives each rule a probability, and the score of a tree is the product of its rules. The two readings share every rule except one: the verb reading uses *VP → VP PP* at 0.4 and the noun reading uses *NP → NP PP* at 0.2. So the ratio is 0.4 / 0.2 = 2, exactly what is printed."),
    CALLOUT("trap", "The grammar cannot see the words", "This PCFG gives the same answer for *with a telescope* and *with a hat*, because it only knows that both are PPs. Modern parsers score each span with a neural encoder that has read the sentence. They keep CKY only as the last step, to find the best complete tree."),
    H2("05", "use", "When to use which"),
    DIAGRAM("compare", "Three depths of syntax", "Start with the shallowest one that answers your question.", columns=[
        {"title": "POS tags and chunks", "tone": "good", "items": ["Key phrases for search", "Candidate product names", "Very fast"]},
        {"title": "Dependency parse", "tone": "accent", "items": ["Subject, verb, object", "Negation scope", "Rules for extraction"]},
        {"title": "Constituency parse", "tone": "violet", "items": ["Phrase boundaries at all levels", "Simplifying or splitting sentences", "Linguistic research"]}]),
    EX("Read a grammar off real trees", "advanced", 35, [
        "(a) Count the phrase rules in the first 3,000 trees of NLTK's Penn Treebank sample. How many are used once? (b) What share of rule uses in the remaining trees were never seen? (c) When a prepositional phrase follows a verb and its object, how often is it attached to the noun and how often to the verb?"],
       ["Ignore rules that produce words", "Report the share of uses, not of distinct rules, in (b)", "Say how good a fixed choice would be in (c)"],
       "`tree.productions()` lists the rules of a tree, and `p.is_nonlexical()` keeps the phrase rules.", SOL),
    CALLOUT("scenario", "Key phrases without a model", "A support team wants the main phrases of each ticket in a dashboard by Friday. There are no labels. A developer tags each ticket with spaCy, keeps noun chunks, removes those that are a single pronoun, and ranks the rest by TF-IDF. It is forty lines, runs on one CPU, and every phrase shown can be traced to the text. The team can decide later whether a trained model is worth it."),
]
L = lesson("1.9",
    lede="**One short sentence with seven *with* phrases has 1,430 grammatical readings.** This lesson looks inside words, at morphology, and then between words: quick noun-phrase chunks, full phrase trees, and the CKY algorithm that finds every reading without listing them one by one.",
    objectives=["Split words into morphemes, and separate inflection from derivation", "Write and evaluate a noun-phrase chunker", "Contrast constituency and dependency parsing", "Fill a CKY chart by hand and explain its cost", "Use rule probabilities to choose between parses"],
    prerequisites=["1.3", "1.8"], blocks=blocks,
    takeaways=["Inflection changes a word's form; derivation makes a new word.", "Subword tokens follow frequency, so they match morphemes only sometimes.", "Chunking needs only POS tags and gives flat, non-overlapping phrases.", "Judge chunkers by F1 over whole chunks: an all-O tagger gets 43% word accuracy and zero F1.", "CKY fills a table from short to long spans in cubic time.", "The number of parses grows like the Catalan numbers.", "A PCFG scores a tree by multiplying rule probabilities, but it ignores the words."],
    quiz=[Q("Which pair shows derivation?", ["walk → walked", "child → children", "kind → kindly", "go → went"], 2, "*Kindly* is a new word with a new class, an adverb made from an adjective. The others are forms of the same word."),
          Q("A chunker labels every word O and gets 43% word accuracy. What is its chunk F1?", ["43%", "0%", "About 50%", "It cannot be computed from this"], 1, "It finds no chunk at all, so recall is zero and F1 is zero. That is why chunkers are judged on whole chunks."),
          Q("In CKY, what does the cell for words 2 to 7 hold?", ["The most likely word at each position", "The distance between the second and the seventh word", "The head word of the sentence", "Every symbol that can cover those words"], 3, "Each cell lists the symbols that can span exactly those words, built by joining two smaller cells."),
          Q("Why does the PCFG above prefer the verb reading for both *with a telescope* and *with a hat*?", ["Its rules do not look at the words", "The chart is filled from left to right", "Hats are less common than telescopes", "It multiplies by the sentence length"], 0, "Both phrases are simply PP. The only rule that differs between the readings has the same probability in either sentence.")],
    interview=[IQ("Beginner", "What is the difference between stemming and morphological analysis?", "Names what each returns.", "A stemmer cuts suffixes by rule and returns a string that may not be a word. Morphological analysis returns the lemma and the features: tense, number, case. It costs more and gives information you can use, for example to find all past-tense verbs.", "**Likely follow-up:** *When does it matter most?* In languages with rich inflection, such as Finnish, Turkish or Hindi. **Misconception:** that subword tokens are morphemes. They are frequent character sequences."),
               IQ("Intermediate", "Constituency or dependency parsing: how do you choose?", "Starts from the question to answer.", "If I need relations between words, such as subject and object, I use dependencies: the answer is one arc. If I need phrase boundaries, for example to extract complete noun phrases or split long sentences, constituents fit better. In practice I usually start with spaCy's dependency parse, because it is fast and also gives noun chunks.", "**Likely follow-up:** *Can you convert between them?* Constituency to dependency, yes, with head rules. The other direction loses information, so it is approximate."),
               IQ("Advanced", "Explain CKY and its complexity.", "Gives the recurrence, the cost and the required grammar form.", "It is dynamic programming over spans. For each span, from short to long, and for each split point, it combines symbols on the left and right using binary rules. There are O(n²) spans and O(n) splits, so the time is O(n³·|G|) and the memory O(n²) times the number of symbols. The grammar must be in Chomsky normal form. Replace the set with the best score per symbol and it finds the most probable tree.", "**Likely follow-up:** *How do neural parsers use it?* An encoder scores each span and label, and CKY finds the tree with the highest total score."),
               IQ("Expert", "Do you still need a parser when you have a transformer?", "Separates accuracy from control.", "Usually not for accuracy on a downstream task: encoders learn much of the syntax they need. I still use a parser when I need an explicit structure to write rules against, when the output must be explained, or when there are no labels. I also use one to build test cases, for example active and passive pairs with the same meaning.", "**Likely follow-up:** *How would you test that claim?* Train the task model with and without parse features on the same split, with several seeds, and compare the confidence intervals.")])
emit(L, "courses/nlp/lessons/01_foundations/1.9.js", "Morphology, Chunking and Constituency Parsing")
