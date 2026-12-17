"""Lesson 0.1 — What NLP Is, and Why Language Is Hard."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, N, P, Q, TABLE, emit, lesson

C = Cells()
TWO = C.code("One sentence, two grammatical readings (executed)", '''
import nltk
grammar = nltk.CFG.fromstring("""
S -> NP VP
NP -> 'I' | Det N | NP PP
VP -> V NP | VP PP
PP -> P NP
Det -> 'the' | 'a'
N -> 'man' | 'telescope'
V -> 'saw'
P -> 'with'
""")
for i, tree in enumerate(nltk.ChartParser(grammar).parse("I saw the man with a telescope".split()), 1):
    print(f"reading {i}:", " ".join(str(tree).split()))
''')
SENSES = C.code("Common words have many meanings (executed)", '''
from nltk.corpus import wordnet as wn
for w in ("run", "set", "bank", "light", "telescope"):
    s = wn.synsets(w)
    print(f"{w:10} {len(s):3d} senses   e.g. {s[0].definition()[:60]}")
''')
SARC = C.code("A sentiment model reads the words, not the intention (executed)", '''
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
from transformers import pipeline, set_seed, logging
logging.set_verbosity_error()
sentiment = pipeline("text-classification", model="distilbert-base-uncased-finetuned-sst-2-english")
for s in ("The service was wonderful.", "The service was terrible.",
          "Wonderful. My flight is delayed again.", "The plot is thin, but I could not stop smiling.",
          "It would be a great phone if it worked."):
    r = sentiment(s)[0]
    print(f"{r['label']:8} {r['score']:.3f}  {s}")
''')
GEN = C.code("Understanding and generating are different jobs (executed)", '''
set_seed(0)
text = "The museum is closed on Monday because"
print("understanding -> a label:", sentiment(text)[0]["label"])
generate = pipeline("text-generation", model="gpt2")
for r in generate(text, max_new_tokens=14, num_return_sequences=3, do_sample=True, top_p=0.9, pad_token_id=50256):
    print("generation   ->", repr(r["generated_text"][len(text):]))
''')
RULE = C.code("A rule, and the sentences that break it (executed)", '''
import re
negative = re.compile(r"\\b(not|never|no)\\b.*\\b(good|great|like)\\b", re.I)
for s in ("This is not good.", "I do not think anything here is bad.", "Not only good but great.", "No good deed goes unpunished.", "I can't say I liked it."):
    print("negative" if negative.search(s) else "-       ", s)
''')
SOL = C.solution("solution.py", '''
import spacy
from collections import defaultdict
nlp = spacy.load("en_core_web_sm")

# 1. Words that appear with more than one part of speech in real text.
from nltk.corpus import brown
tags = defaultdict(lambda: defaultdict(int))
for w, t in brown.tagged_words(tagset="universal"):
    tags[w.lower()][t] += 1
both = {w: dict(c) for w, c in tags.items() if min(c.get("NOUN", 0), c.get("VERB", 0)) >= 20}
tokens = sum(sum(c.values()) for c in tags.values())
amb = {w for w, c in tags.items() if len(c) > 1}
print(f"{len(amb) / len(tags):.1%} of distinct words have more than one tag, but they are {sum(sum(tags[w].values()) for w in amb) / tokens:.1%} of all words in running text")
print("noun and verb, often:", sorted(both, key=lambda w: -sum(both[w].values()))[:8])

# 2. Which reading does a trained parser choose?
for s in ("I saw the man with a telescope.", "I saw the man with a hat.", "She ate the pizza with a fork.", "She ate the pizza with olives."):
    w = next(t for t in nlp(s) if t.text == "with")
    print(f"'with' attaches to {w.head.text:6} in: {s}")
''', ["Most distinct words have a single tag, but the ambiguous ones are the common ones, so they fill a large part of any page. Counting types and counting tokens give opposite impressions.",
      "The small parser attached every `with` to the verb, so it is right for the telescope and the fork and wrong for the hat and the olives. The grammar allows both readings; choosing needs knowledge about hats and olives. That is why ambiguity is the central problem of this course."])
C.run()

blocks = [
    H2("01", "what", "Two directions: understanding and generating"),
    P("**Natural language processing (NLP)** is the field that gets computers to work with human language: to read it, label it, search it, translate it and write it. Most tasks go in one of two directions."),
    DIAGRAM("compare", "Understanding and generation", "Many products do both: an assistant must understand the question and then generate the answer.", columns=[
        {"title": "NLU: text in, meaning out", "tone": "accent", "items": ["Is this review positive?", "Which company is named here?", "Which document answers this?", "The output is a label, a span or a score", "Easy to check: there is a right answer"]},
        {"title": "NLG: meaning in, text out", "tone": "violet", "items": ["Summarise this report", "Translate this sentence", "Reply to this customer", "The output is new text", "Hard to check: many answers are good"]}]),
    GEN,
    P("One model returns a label. The other returns a different continuation each time, and each is fluent. Nothing in the second model checked whether the museum is closed because of a storm: it produces likely text, not true text. Keep that difference in mind for the whole course."),
    H2("02", "levels", "Six levels of language"),
    P("Linguists study language in layers. Each layer adds information the one below it does not have, and each one has NLP tasks attached."),
    TABLE(["Level", "Studies", "Example", "Where you meet it"], [
        ["**Phonology**", "sounds", "*two*, *too* and *to* sound the same", "speech recognition (7.5)"],
        ["**Morphology**", "parts of words", "un + break + able", "stemming, subword tokens (1.2, 1.3, 1.9)"],
        ["**Syntax**", "how words combine", "*dog bites man* is not *man bites dog*", "POS tags and parsing (1.8, 1.9)"],
        ["**Semantics**", "meaning", "*bank* of a river or of a city", "embeddings, word senses (1.6, 1.10)"],
        ["**Pragmatics**", "what the speaker wants", "*Can you open the window?* is a request", "dialogue, sentiment, intent (1.10)"],
        ["**Discourse**", "links between sentences", "who *she* is, three sentences later", "coreference, summarising (3.7, 2.6)"]]),
    GRID("One sentence, level by level", "The sentence is \"She didn't like the batteries.\" Each step adds one layer of analysis.", [
        {"label": "characters", "cells": [["She", "didn't", "like", "the", "batteries."]], "rowLabels": ["text"], "note": "**Raw text.** To the computer this is a row of character codes. Even the word boundaries are our choice."},
        {"label": "morphology", "cells": [["She", "did + n't", "like", "the", "batter + y + s"]], "rowLabels": ["parts"], "note": "**Morphology.** *didn't* hides a negation, and *batteries* is the plural of *battery*. A model that treats each spelling as a separate word misses both facts."},
        {"label": "syntax", "cells": [["She", "did", "n't", "like", "the", "batteries"], ["subject", "auxiliary", "negation", "main verb", "article", "object"]], "rowLabels": ["word", "role"], "note": "**Syntax.** *like* is a verb here. In *a phone like mine* it is a preposition. The role comes from the neighbours."},
        {"label": "semantics", "cells": [["liker", "liked thing", "true?"], ["she", "the batteries", "no"]], "rowLabels": ["slot", "filled by"], "note": "**Semantics.** Who does what to whom, and whether it is true. The negation flips the meaning of the whole sentence."},
        {"label": "pragmatics", "cells": [["literal meaning", "likely purpose"], ["she dislikes some batteries", "a complaint, or a reason to return a product"]], "rowLabels": ["", "reading"], "note": "**Pragmatics.** Why someone said it. In a review it is a product fault. In a story it is a detail. The words are the same."}], hint="Five steps"),
    H2("03", "ambiguity", "Ambiguity is the main difficulty"),
    P("Programming languages are designed so that every line has one meaning. Human language is not. A short sentence can have several correct analyses, and a reader picks one without noticing the others."),
    TWO,
    P("In reading 1 the phrase *with a telescope* belongs to *saw*: I used the telescope. In reading 2 it belongs to *the man*: he was carrying it. The grammar is right to return both. Only knowledge of the world can choose."),
    SENSES,
    P("Words are ambiguous too. People resolve 57 senses of *run* from context in a fraction of a second. For a long time NLP systems could not, and that is the problem contextual embeddings solved (Lesson 3.6)."),
    TABLE(["Kind", "Example", "The two readings"], [
        ["Lexical", "She went to the bank", "river side or financial company"], ["Syntactic", "Old men and women", "are the women old too?"],
        ["Scope", "Every student read a book", "the same book, or one each"], ["Reference", "Amy told Sue she had won", "Amy won, or Sue won"], ["Pragmatic", "It's cold in here", "a fact, or a request to close the window"]]),
    H2("04", "rules", "Why rules were not enough"),
    P("The first NLP systems were hand-written rules. A rule is easy to read and quick to write, and language breaks it quickly."),
    RULE,
    P("Five sentences and only the first is handled correctly for the right reason. *Not only good but great* and *No good deed* are flagged, and *I can't say I liked it* is missed. Each fix adds a rule that has its own exceptions. Rules still earn their place for dates, product codes and anything with a strict format."),
    DIAGRAM("steps", "Four ways of building NLP systems", "Each approach keeps what worked before. Real systems today mix all four.", items=[
        {"label": "Rules", "desc": "1950s onward. People write patterns and grammars. Exact, readable, brittle."},
        {"label": "Statistics", "desc": "1990s onward. Count words in labelled text and learn weights. Still strong on small data (Module 2)."},
        {"label": "Neural networks", "desc": "2013 onward. Words become vectors, and recurrent networks read them in order (Lessons 1.6, 3.9, 3.10)."},
        {"label": "Pretrained transformers", "desc": "2018 onward. One large model is trained on raw text, then adapted to each task (Modules 4, 5 and 9)."}]),
    H2("05", "still", "It is still not solved"),
    SARC,
    P("The classifier gave 0.999 confidence to *Wonderful. My flight is delayed again.* It read a positive word and missed the sarcasm. High confidence is not evidence of understanding. Through this course, measure each model on the sentences your product will really see."),
    CALLOUT("trap", "Trusting fluent or confident output", "Fluency and confidence are easy for a model and neither means correct. A generated reason can be invented, and a classifier can be 99.9% sure of the wrong label. Always keep a small set of hard, real sentences and read the results yourself."),
    CALLOUT("insight", "How to use this course", "Modules 1 to 3 cover classical NLP and its tools. Module 4 builds the transformer from its parts, and Module 6 repeats it with numbers you can check by hand. Modules 5, 7 and 8 cover modern models, images and audio, and fuzzy matching. Module 9 covers pretraining, fine-tuning and serving, and Module 10 is eight projects. You need Python and basic machine learning; neural network basics are in the Deep Learning course."),
    EX("Measure ambiguity in real text", "core", 25, [
        "(a) Using the Brown corpus with universal tags, find what share of distinct words have more than one part of speech, and what share of running text those words make up. (b) Give spaCy four sentences with a *with* phrase and print the word the phrase attaches to. Decide which attachments are right."],
       ["Report both the share of types and the share of tokens", "Use at least two sentences where the phrase should attach to the noun", "Say what knowledge the parser would need"],
       "`brown.tagged_words(tagset=\"universal\")` gives (word, tag) pairs. In spaCy, `token.head` is the word a token attaches to.", SOL),
    CALLOUT("scenario", "A chatbot that answered the wrong question", "A bank's assistant receives *Can you cancel my card?* and replies *Yes, I can cancel cards.* The words were parsed correctly and the grammar was right. The failure is pragmatic: a request was read as a question about ability. The fix was not a better parser. The team added an intent label, *request*, and training examples that use that polite form."),
]
L = lesson("0.1",
    lede="**The sentence \"I saw the man with a telescope\" has two correct grammatical readings, and a computer finds both.** You only noticed one. Language is full of choices like that, and NLP is the study of how to make them by machine.",
    objectives=["Explain NLP, NLU and NLG with an example of each", "Name the six levels of language and a task for each", "Recognise five kinds of ambiguity", "Say why hand-written rules fail, and where they still help", "Describe the four generations of NLP systems"],
    prerequisites=[], blocks=blocks,
    takeaways=["NLU maps text to a label, span or score; NLG produces new text.", "Language has levels: sounds, word parts, syntax, semantics, pragmatics and discourse.", "Ambiguity exists at every level, and context or world knowledge resolves it.", "In Brown, 6.8% of distinct words have several tags, but they fill 55.7% of the text.", "Rules suit strict formats and break on ordinary sentences.", "A confident score is not understanding: sarcasm was labelled positive at 0.999."],
    quiz=[Q("Which task is natural language generation?", ["Finding company names in a contract", "Writing a summary of a meeting", "Deciding whether an email is spam or a real message", "Ranking documents for a search query"], 1, "A summary is new text. The other three return spans, labels or a ranking, which makes them understanding tasks."),
          Q("\"Old men and women were invited.\" What kind of ambiguity is this?", ["Syntactic: what does *old* attach to?", "Lexical: *old* has several unrelated senses here", "Phonological: the words sound alike when spoken", "Pragmatic: the sentence is really a request"], 0, "Either only the men are old, or both groups are. The words keep their meanings; the structure changes."),
          Q("\"Can you open the window?\" is answered with \"Yes, I can.\" Which level failed?", ["Morphology", "Syntax", "Pragmatics", "Phonology"], 2, "The words and the grammar were understood. What the speaker wanted, an open window, was not."),
          Q("In the Brown corpus 6.8% of distinct words are ambiguous in their tag, but they make up 55.7% of running text. Why?", ["The tagger made many mistakes on the rare words", "The corpus is too small to count words reliably", "Long words tend to collect more tags than short ones", "The ambiguous words are the common ones"], 3, "Counting distinct words gives a rare word the same weight as *will* or *back*. Counting occurrences shows how often ambiguity is met in practice.")],
    interview=[IQ("Beginner", "What is the difference between NLU and NLG?", "Links the direction to how you evaluate it.", "NLU takes text and returns something structured: a label, an entity, a relevance score. NLG takes a prompt, data or a document and returns new text. The practical difference is evaluation. An NLU output can be compared with a gold label. For NLG many outputs are acceptable, so we need overlap metrics, model-based metrics or people.", "**Likely follow-up:** *Where does question answering fit?* Extractive QA returns a span, so it is NLU. Generative QA writes the answer, so it needs both. **Misconception:** that a good generator must understand. GPT-2 writes fluent reasons that nothing has checked."),
               IQ("Intermediate", "Why is language harder for computers than code?", "Gives ambiguity at more than one level, with examples.", "Code is designed to have one parse and one meaning. Language is ambiguous at every level: words have several senses, phrases attach in several places, pronouns have several possible owners, and speakers mean more than they say. People use context and world knowledge to choose, and that knowledge is not in the sentence.", "**Likely follow-up:** *Have transformers solved this?* They resolve word senses and attachment far better, because every token's vector depends on its context. Sarcasm, implied meaning and rare domain knowledge still fail, often with high confidence."),
               IQ("Advanced", "When would you still choose rules over a model?", "Names concrete conditions, then a hybrid.", "When the pattern has a strict format, such as invoice numbers or dates; when every decision must be explained exactly; when there is no labelled data yet; or when an error must never happen, such as leaking a card number. I often combine the two: rules for the strict cases and as guards on the output, a model for the rest, and a log of disagreements to find the next training examples.", "**Likely follow-up:** *What is the cost of rules?* Maintenance. Each rule interacts with the others, so I keep a test sentence for every rule and count how often each one fires.")])
emit(L, "courses/nlp/lessons/00_start/0.1.js", "What NLP Is, and Why Language Is Hard")
