"""Lesson 1.10 — Word Senses, Semantic Roles and Pragmatics."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, Q, TABLE, emit, lesson

C = Cells()
C.hidden('''
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
''')
WN = C.code("Four senses of one word (executed)", '''
from nltk.corpus import wordnet as wn
for s in wn.synsets("bank", "n")[:4]:
    print(s.name(), "|", s.definition()[:88], "| e.g.", (s.examples() or ["-"])[0][:60])
''')
LESK = C.code("Lesk: pick the definition that shares the most words (executed)", '''
import re
from nltk.corpus import stopwords
from nltk.stem import WordNetLemmatizer
lem, STOP = WordNetLemmatizer(), set(stopwords.words("english"))
def bag(text): return {lem.lemmatize(w) for w in re.findall(r"[a-z]+", text.lower())} - STOP
def lesk(context, word, pos="n"):
    ctx, best = bag(context) - {word}, []
    for rank, s in enumerate(wn.synsets(word, pos)):
        overlap = ctx & (bag(" ".join([s.definition(), *s.examples()])) - {word})
        best.append((len(overlap), -rank, s, overlap))
    return max(best)
for text in ("He put the money from the loan into the bank.", "They pulled the canoe up on the river bank.", "The bank was closed when I arrived."):
    n, _, s, overlap = lesk(text, "bank")
    print(f"{s.name():12} overlap {sorted(overlap)}   {text}")
''')
EVAL = C.code("Four methods on real annotated text, SemCor (executed)", '''
import numpy as np, torch
from collections import Counter, defaultdict
from nltk.corpus import semcor
from transformers import AutoModel, AutoTokenizer
data = defaultdict(list)                                        # lemma -> [(words, position, sense, file number)]
for fi, f in enumerate(semcor.fileids()[:180]):
    for sent in semcor.tagged_sents(f, tag="sem"):
        words, marks = [], []
        for c in sent:
            leaves = c.leaves() if hasattr(c, "leaves") else list(c)
            lab = c.label() if hasattr(c, "label") else None
            if hasattr(lab, "synset") and lab.synset() and lab.synset().pos() == "n" and len(leaves) == 1:
                marks.append((lab.name(), len(words), lab.synset().name()))
            words += leaves
        for lemma, i, sense in marks: data[lemma.lower()].append((words, i, sense, fi))
def ok(v):
    c = Counter(x[2] for x in v); return len(v) >= 60 and c.most_common(1)[0][1] / len(v) < .8
targets = sorted(w for w, v in data.items() if ok(v))
print(len(targets), "ambiguous nouns:", ", ".join(targets))
tok = AutoTokenizer.from_pretrained("bert-base-uncased"); bert = AutoModel.from_pretrained("bert-base-uncased").eval()
@torch.no_grad()
def vectors(rows):
    out = []
    for k in range(0, len(rows), 32):
        b = rows[k:k + 32]
        enc = tok([r[0] for r in b], is_split_into_words=True, return_tensors="pt", padding=True, truncation=True, max_length=200)
        h = bert(**enc, output_hidden_states=True).hidden_states[8]
        for j, r in enumerate(b):
            ix = [p for p, w in enumerate(enc.word_ids(j)) if w == r[1]] or [0]
            out.append(h[j, ix].mean(0).numpy())
    return np.array(out)
hits, n = Counter(), 0
for w in targets:
    tr, te = [x for x in data[w] if x[3] < 135], [x for x in data[w] if x[3] >= 135]      # whole documents are held out
    if not te or not tr: continue
    Vtr, Vte = vectors(tr), vectors(te)
    common = Counter(x[2] for x in tr).most_common(1)[0][0]
    cent = {s: Vtr[[x[2] == s for x in tr]].mean(0) for s in {x[2] for x in tr}}
    for v, (words, i, sense, _) in zip(Vte, te):
        n += 1
        hits["Lesk"] += lesk(" ".join(words), w)[2].name() == sense
        hits["WordNet's first sense"] += wn.synsets(w, "n")[0].name() == sense
        hits["most common sense in training"] += common == sense
        hits["nearest BERT sense average"] += max(cent, key=lambda s: v @ cent[s] / np.linalg.norm(cent[s])) == sense
print(n, "test occurrences")
for k, c in hits.most_common()[::-1]: print(f"  {k:31} {c / n:.3f}")
''')
SRL = C.code("Roles stay the same when the grammar changes (executed)", '''
import spacy
nlp = spacy.load("en_core_web_sm")
def phrase(t): return " ".join(x.text for x in t.subtree)
def roles(sentence):
    doc = nlp(sentence); v = next(t for t in doc if t.dep_ == "ROOT"); r = {"predicate": v.lemma_}
    passive = any(c.dep_ == "nsubjpass" for c in v.children)
    for c in v.children:
        if c.dep_ == "nsubj": r["agent"] = phrase(c)
        elif c.dep_ == "nsubjpass": r["patient"] = phrase(c)
        elif c.dep_ == "dobj": r["patient"] = phrase(c)
        elif c.dep_ == "dative": r["recipient"] = phrase(next(iter(c.children), c) if c.pos_ == "ADP" else c)
        elif c.dep_ == "agent": r["agent"] = phrase(next(c.children))
        elif c.dep_ == "prep" and c.text in ("in", "at", "on"): r["where or when"] = phrase(c)
    return r
for s in ("Amy sent Tom the report on Friday.", "The report was sent to Tom by Amy on Friday.", "The storm broke the window.", "The window broke."):
    print(s, "\\n   ", roles(s))
''')
PRAG = C.code("Literal question or request? (executed)", '''
from transformers import pipeline
zs = pipeline("zero-shot-classification", model="facebook/bart-large-mnli")
labels = ["asking for an action", "asking for information", "complaining", "thanking"]
for s in ("Can you open the window?", "Can penguins fly?", "It is freezing in here.", "Great, another meeting.", "You are a lifesaver!"):
    r = zs(s, labels, hypothesis_template="The speaker is {}.")
    print(f"{s:28} -> {r['labels'][0]:24} {r['scores'][0]:.2f}   then {r['labels'][1]} {r['scores'][1]:.2f}")
''')
SOL = C.solution("solution.py", '''
# 1. How good is "always the first sense", and how many senses does each word have?
by = defaultdict(lambda: [0, 0])
for w, v in data.items():
    syn = wn.synsets(w, "n")
    if not syn: continue
    k = min(len(syn), 6)
    for x in v: by[k][0] += syn[0].name() == x[2]; by[k][1] += 1
tot = sum(b for _, b in by.values())
for k in sorted(by): print(f"{k}{'+' if k == 6 else ' '} senses: {by[k][1] / tot:5.1%} of nouns in text, first sense right {by[k][0] / by[k][1]:.3f}")
print(f"all nouns: {sum(a for a, _ in by.values()) / tot:.3f}")

# 2. Roles that the dependency rules get wrong.
for s in ("The report that Amy sent was late.", "Amy wants to send the report.", "Tom received the report from Amy."):
    print(s, roles(s))
''', ["Over all nouns the first sense is right 77.8% of the time, and that average hides the problem: 15% of nouns have one sense and cannot be wrong, while for words with six or more senses it is 58.7%. The lesson's test used only the harder words, which is why its scores are lower. Always ask which words a disambiguation score covers.", "All three sentences break the rules in a different way. The main verb is not always the verb that carries the event (*was late* hides *sent*), an infinitive has its own hidden subject (Amy is also the sender), and *receive* puts the recipient in the subject position. Roles belong to each verb, which is why PropBank lists them verb by verb."])
C.run()

steps = GRID("The same roles in two sentences", "Grammar decides where a phrase stands. The verb decides what role it plays.", [
    {"label": "active", "cells": [["Amy", "sent", "Tom", "the report"], ["subject", "verb", "indirect object", "object"]], "rowLabels": ["words", "grammar"], "note": "**Active voice.** The dependency parse gives grammatical functions: subject, object."},
    {"label": "roles", "cells": [["Amy", "sent", "Tom", "the report"], ["subject", "verb", "indirect object", "object"], ["agent (ARG0)", "send.01", "recipient (ARG2)", "thing sent (ARG1)"]], "rowLabels": ["words", "grammar", "role"], "note": "**Roles.** *Agent* is the one who acts. PropBank numbers the roles for each verb sense: ARG0 is usually the agent and ARG1 the thing affected."},
    {"label": "passive", "cells": [["The report", "was sent", "to Tom", "by Amy"], ["subject", "verb", "prepositional phrase", "agent phrase"]], "rowLabels": ["words", "grammar"], "note": "**Passive voice.** Now *the report* is the subject. A system that equates subject with actor would say the report sent something."},
    {"label": "roles again", "cells": [["The report", "was sent", "to Tom", "by Amy"], ["subject", "verb", "prepositional phrase", "agent phrase"], ["thing sent (ARG1)", "send.01", "recipient (ARG2)", "agent (ARG0)"]], "rowLabels": ["words", "grammar", "role"], "note": "**Same roles.** The answer to *who sent what to whom* did not change. That is what semantic role labelling gives you."}], hint="Four steps")
blocks = [
    H2("01", "senses", "Word senses"),
    P("A **sense** is one meaning of a word. **WordNet** is a hand-built dictionary that groups words with the same meaning into a **synset** and gives each one a definition and examples. **Word sense disambiguation (WSD)** picks the right synset for a word in a sentence."),
    WN,
    TABLE(["Relation between meanings", "Example"], [
        ["**Homonymy**: unrelated meanings, same spelling", "*bank* of a river, *bank* for money"], ["**Polysemy**: related meanings", "*paper* as material, a newspaper, an article"],
        ["**Synonymy**: different words, same meaning", "*begin*, *start*"], ["**Hyponymy**: a kind of", "*dog* is a kind of *animal*"], ["**Antonymy**: opposites", "*rise*, *fall*"]]),
    P("Homonyms matter in search: a page about rivers should not answer a question about loans. The small differences between related senses matter less, and people often disagree about them too."),
    H2("02", "lesk", "Lesk: compare the context with the definitions"),
    LESK,
    P("The first two are right. The third shows two weaknesses. Nothing in *The bank was closed when I arrived* appears in any definition, so the method falls back on chance: it matched `wa`, which is *was* after a lemmatiser cut off the s. Definitions are short, so overlaps are small and one accident decides."),
    EVAL,
    P("This test uses 125 ambiguous nouns and holds out whole documents. Lesk scores 0.458, **below** the rule that ignores the sentence and always answers WordNet's first sense (0.602). Averaging BERT vectors for each sense and picking the nearest gives 0.616."),
    CALLOUT("trap", "A baseline with an advantage", "WordNet orders senses partly by how often they occur in SemCor, which is also our test data. So the first-sense baseline has seen something like the answers. The fair comparison for a method trained on these training documents is the most common sense in training: 0.487 against BERT's 0.616."),
    P("The BERT method is nearest-centroid on frozen vectors: one average vector per sense, no training. It shows that the context is already in the vector. Lesson 3.6 looks at which layer holds most of it."),
    H2("03", "srl", "Semantic roles: who did what to whom"),
    P("A parse says which word is the subject. **Semantic role labelling (SRL)** says which phrase is the one acting, the thing affected, the recipient, the place and the time."),
    steps, SRL,
    P("A few dependency rules get the active and passive versions mostly right. Two failures are visible. In the passive sentence the recipient is missing, because the parser treats *to Tom* as an ordinary prepositional phrase there. And in *The window broke* the window is called the agent, although nothing in the grammar says it did the breaking. Trained SRL models learn such facts per verb from PropBank."),
    H2("04", "pragmatics", "Pragmatics: what the speaker wants"),
    P("**Pragmatics** studies meaning that is not in the words. Three ideas cover most of what you need."),
    TABLE(["Idea", "Example", "Why an NLP system cares"], [
        ["**Speech act**: what the sentence does", "*Can you send it?* asks for an action", "intent detection in assistants"],
        ["**Implicature**: what is suggested", "*Some of the tests passed* suggests not all did", "summaries and question answering"],
        ["**Presupposition**: what is taken for granted", "*Why did sales fall?* assumes they fell", "leading questions that a chatbot should challenge"]]),
    PRAG,
    P("A model trained to judge whether one sentence follows from another can be used as a classifier with no training (Lesson 3.8). It separates the two *can* questions, with modest confidence. It reads *Great, another meeting* as a request and then as thanks, and *complaining* is not among its top two labels. Sarcasm needs knowledge of the situation, and one sentence does not contain it."),
    DIAGRAM("flow", "Which tool for which question", "Choose by the question your product asks.", cols=4,
            nodes=[N("a", "which meaning?", "WSD or contextual vectors", "violet"), N("b", "who did what?", "SRL, dependency rules", "accent"), N("c", "who is she?", "coreference, 3.7", "accent"), N("d", "what is wanted?", "intent classifier", "good")],
            edges=[["a", "b"], ["b", "c"], ["c", "d"]]),
    EX("Where the baselines work and where the rules break", "advanced", 35, [
        "(a) For every noun in the SemCor documents, check whether WordNet's first sense is right, and report the result separately for words with 1, 2, 3, 4, 5 and 6 or more senses. (b) Find three sentences that the role rules get wrong, and explain each failure."],
       ["Report how much of the text each group covers", "Use at least one embedded clause in (b)", "Say what extra information would fix each case"],
       "Count per group: the number of nouns and the number where `wn.synsets(word, 'n')[0]` is the annotated sense.", SOL),
    CALLOUT("scenario", "Who acquired whom", "An analyst's tool extracts acquisitions from news with the rule *subject acquires object*. It reports that a large company was bought by a start-up, because the headline was passive: *Start-up X acquired by Y*. The team switches from grammatical subjects to roles, adds both voices and a nominal form (*Y's acquisition of X*) to the tests, and the direction errors stop."),
]
L = lesson("1.10",
    lede="**Choosing a word's meaning by comparing dictionary definitions was right 45.8% of the time. Ignoring the sentence and always picking the first definition was right 60.2%.** Meaning is hard to get from rules. This lesson covers word senses, who did what to whom, and what a speaker really wants.",
    objectives=["Use WordNet senses and relations", "Implement Lesk and explain why it fails", "Compare disambiguation methods against fair baselines", "Separate grammatical functions from semantic roles", "Recognise speech acts, implicature and presupposition"],
    prerequisites=["1.8", "1.9"], blocks=blocks,
    takeaways=["WordNet groups meanings into synsets with definitions and relations.", "Lesk compares words, so short definitions give little evidence.", "The most common sense is a strong baseline for word sense disambiguation.", "Nearest BERT centroid scored 0.616 without any training of the encoder.", "Roles such as agent and recipient stay the same when the voice changes.", "The subject is not always the one who acts.", "Intent often differs from the literal words, and sarcasm needs context."],
    quiz=[Q("What is the standard baseline for word sense disambiguation?", ["A random sense from the list", "The longest definition", "The most frequent sense", "The sense with the most synonyms"], 2, "Most words are used in one main sense most of the time, so this simple answer is hard to beat."),
          Q("In \"The report was sent by Amy\", what is the semantic role of *the report*?", ["Agent, because it is the subject", "The thing sent", "The recipient of the action", "It has no role in a passive sentence"], 1, "The grammar makes it the subject. Its role, the thing that moves, is the same as in the active sentence."),
          Q("Why is WordNet's first sense an optimistic baseline on SemCor?", ["Its order was partly set by SemCor counts", "SemCor contains only words with one sense", "WordNet was built after the SemCor test", "The first sense always has the longest gloss"], 0, "The order already reflects the frequencies in the test collection, so the baseline has indirect access to the answers."),
          Q("\"Some of the tests passed\" suggests that not all did. What is this called?", ["A presupposition", "Polysemy", "A speech act", "An implicature"], 3, "The sentence is still literally true if all passed. The listener infers *not all* because the speaker would otherwise have said so.")],
    interview=[IQ("Beginner", "What is word sense disambiguation, and is it still used?", "Defines it and says how models handle it today.", "It is choosing the right meaning of a word in context, usually from a list such as WordNet. Transformers do it implicitly, because the vector of *bank* differs between sentences. An explicit step is still used when the output must be a defined concept, for example mapping a word to a medical code.", "**Likely follow-up:** *What baseline would you use?* The most frequent sense. **Misconception:** that WordNet senses are objective. Annotators often disagree on fine distinctions."),
               IQ("Intermediate", "How does semantic role labelling differ from dependency parsing?", "Uses the passive to make the point.", "A parse gives grammatical functions, and SRL gives meaning roles. In *The report was sent by Amy* the subject is the report and the agent is Amy. SRL returns the same roles for the active and the passive sentence, so it suits information extraction. It is usually trained as token classification given a marked verb.", "**Likely follow-up:** *How is it evaluated?* Precision, recall and F1 on whole argument spans with the right label."),
               IQ("Advanced", "A voice assistant treats \"Can you turn the lights off?\" as a question. How do you fix it?", "Treats it as intent, data and confirmation.", "This is a speech act problem, not a parsing one. I would add an intent classifier on the whole utterance, with training data that includes indirect requests such as *can you*, *would you mind* and *it's a bit bright*. For actions that are easy to undo I act on the likely request; for expensive ones I confirm. And I would log the corrections users make as new labels.", "**Likely follow-up:** *What if you have no data?* Start with an NLI model as a zero-shot classifier and measure it on real utterances first."),
               IQ("Expert", "How would you evaluate whether an encoder represents word senses?", "Designs a probe with controls.", "I take sense-annotated text, hold out whole documents, and classify by the nearest sense average or a linear probe on frozen vectors. Controls are essential: the most frequent sense, static vectors, and a probe on shuffled labels. I report scores by number of senses and by how often a sense was seen in training, since averages hide the rare ones. Then I repeat per layer.", "**Likely follow-up:** *What would convince you it is not memorised?* Good results on words that were not used to fit anything.")])
emit(L, "courses/nlp/lessons/01_foundations/1.10.js", "Word Senses, Semantic Roles and Pragmatics")
