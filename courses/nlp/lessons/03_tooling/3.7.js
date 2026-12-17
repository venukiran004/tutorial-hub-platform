/* ============================================================================
   LESSON 3.7 — Coreference Resolution and Relation Extraction
   ========================================================================= */
EC.receiveLesson({
  id: "3.7",

  lede: "**Given `Google did not acquire Yahoo`, the relation extractor emits `('Google', 'acquire', 'Yahoo')`.** It never looks at the negation, so it asserts the one thing the sentence exists to deny. Of eight sentences it got two fully right, and the other six each show a different structural blind spot, which makes them a good map of what rule-based extraction can and cannot do. A learned extractor, tried on the same sentence, makes the same mistake. This lesson runs both, then covers coreference, the problem you must solve before extraction is even meaningful.",

  objectives: [
    "Define coreference chains and the three kinds of referring expression",
    "Explain why information extraction is broken without coreference",
    "Run a dependency-based relation extractor and diagnose each failure mode",
    "Describe distant supervision and the noise it introduces",
    "Judge when rules suffice and when a learned model is required"
  ],

  prerequisites: ["3.6", "3.1"],

  blocks: [

    { t: "h2", n: "01", text: "Coreference", id: "coref" },

    {"kind": "trace", "title": "Three members of one chain, found by three different detectors", "caption": "**`Barack Obama` came from NER, `He` from the POS tagger, and `The former senator` from noun chunking** — so **mention detection is already a union of several detectors, each with its own errors**, before any linking happens. And the four mention types differ in difficulty in a specific way: **pronouns are trivially detected and hard to resolve; nominal phrases need the system to know the description fits the entity; demonstratives often refer to events or whole propositions rather than entities.**", "left": "mention", "codeW": 170, "vars": ["found by", "resolving it needs"], "steps": [{"code": "Barack Obama", "state": ["NER", "nothing - the easy case"], "tone": "good"}, {"code": "He", "state": ["the POS tagger", "an antecedent decision"], "changed": [0, 1], "tone": "warn"}, {"code": "The former senator", "state": ["noun chunking", "knowing the description fits"], "changed": [0, 1], "tone": "crit"}, {"code": "this, that method", "state": ["noun chunking", "an event or proposition"], "changed": [0, 1], "tone": "crit", "note": "harder still"}], "t": "diagram", "id": "dg-3_7-01-0"},










    { t: "p", text: "Coreference resolution decides which expressions in a text refer to the same real-world entity. The output is a set of chains, each grouping the mentions of one entity." },

    /* program:1 */ { t: "table", head: ["Mention", "Where", "Kind", "Found by"],
      rows: [
        ["Barack Obama", "sentence 1", "proper name", "named entity recogniser"],
        ["He", "sentence 2", "pronoun", "part-of-speech tagger"],
        ["The former senator", "sentence 3", "definite description", "noun chunker"]
      ] } /* end program:1 */,

    { t: "dl", items: [
      ["Proper nouns", "*Barack Obama*, *Google*. Found by NER — the easy case."],
      ["Pronouns", "*he*, *she*, *it*, *they*. Trivially detected, hard to resolve."],
      ["Nominal phrases", "*the company*, *the former senator*. Need noun-chunk detection, and resolving them requires knowing the description fits the entity."],
      ["Demonstratives", "*this*, *that method*. Often refer to events or whole propositions rather than entities, which is harder still."]
    ] },

    /* program:2 */ { t: "code", lang: "python", title: "Three detectors over the same passage (executed)", code: `text = "Barack Obama was born in Hawaii. He served as the 44th president. The former senator won the 2008 election."
doc = nlp(text)
print("entities   :", [e.text for e in doc.ents])
print("noun chunks:", [c.text for c in doc.noun_chunks])
print("pronouns   :", [t.text for t in doc if t.pos_ == "PRON"])`,
      out: `entities   : ['Barack Obama', 'Hawaii', '44th', '2008']
noun chunks: ['Barack Obama', 'Hawaii', 'He', 'the 44th president', 'The former senator', 'the 2008 election']
pronouns   : ['He']` } /* end program:2 */,

    { t: "p", text: "The three members of the chain surface through three different mechanisms — NER found *Barack Obama*, the POS tagger found *He*, noun chunking found *The former senator*. Mention detection is the first half of the task and it is already a union of several detectors, each with its own errors. Linking them is the second half." },

    { t: "h2", n: "02", text: "Why extraction needs it", id: "why" },

    {"kind": "trace", "title": "The relation extractor produced a fact whose subject is a pronoun", "caption": "Two sentences, and the output is **`('It', 'cost', '$999')`** — syntactically correct and useless, because `It` is not a node in any knowledge graph. **The entity list shows why nothing can repair it downstream: `Apple` and `999` were found, and nothing connects the pronoun to either.** Which is the argument for coreference as a pipeline stage rather than a research topic: **extraction over multi-sentence text produces dangling subjects by default.**", "left": "output", "codeW": 170, "vars": ["value", "usable?"], "steps": [{"code": "entities", "state": ["('Apple', ORG), ('999', MONEY)", "yes"], "tone": "good"}, {"code": "relations", "state": ["('It', 'cost', '$999')", "NO - 'It' is not a node"], "changed": [0, 1], "tone": "crit"}, {"code": "what is missing", "state": ["It -> Apple... or the iPhone", "and nothing records it"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-3_7-02-1"},










    /* program:3 */ { t: "code", lang: "python", title: "Extraction without coreference (executed)", code: `passage = "Apple released the iPhone. It costs $999."
print([(e.text, e.label_) for e in nlp(passage).ents])
for sentence in nlp(passage).sents: print(sentence.text, extract_relations(sentence.text))`,
      out: `[('Apple', 'ORG'), ('iPhone', 'ORG'), ('999', 'MONEY')]
Apple released the iPhone. [('Apple', 'release', 'the iPhone')]
It costs $999. [('It', 'cost', '$999')]` } /* end program:3 */,

    { t: "callout", kind: "crit", title: "A triple with a pronoun in it is not a fact",
      body: [{ t: "p", text: "`('It', 'cost', '$999')` cannot go into a knowledge base. *It* is not an entity; it is a placeholder whose meaning lives in the previous sentence. Without coreference every pronoun subject produces a triple like this, and a pipeline that writes them into a graph accumulates thousands of assertions about a node called *It*. Look at the entity list too: spaCy's small model found the iPhone and labelled it an organisation. Coreference is not a refinement you add later; it determines whether the extraction output means anything." }] },

    { t: "h2", n: "03", text: "The ambiguity that grammar cannot resolve", id: "winograd" },

    {"kind": "trace", "title": "One word changes what the pronoun refers to, and the parse is identical", "caption": "**Same parse, same entities, same pronoun position — swapping *big* for *small* changes what *it* refers to, and nothing in the grammar records that.** Resolving them requires knowing **that a container must be larger than the thing it contains**, which is world knowledge rather than syntax. This is the Winograd schema shape, and it is the reason coreference resisted rule-based approaches for decades: **the signal is not in the sentence.**", "left": "sentence", "codeW": 230, "vars": ["it =", "what decides it"], "steps": [{"code": "'...doesn't fit in the suitcase because it is too big.'", "state": ["trophy", "world knowledge"], "tone": "warn"}, {"code": "'...doesn't fit in the suitcase because it is too small.'", "state": ["suitcase", "world knowledge"], "changed": [0], "tone": "warn"}, {"code": "the parse", "state": ["identical", "nothing in the grammar"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-3_7-03-2"},










    /* program:4 */ { t: "code", lang: "python", title: "Asking a language model which reading is likelier (executed)", code: `import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
tok = AutoTokenizer.from_pretrained("gpt2-medium"); lm = AutoModelForCausalLM.from_pretrained("gpt2-medium").eval()
def score(text):
    ids = tok(text, return_tensors="pt")["input_ids"]
    with torch.no_grad(): return -lm(ids, labels=ids).loss.item() * (ids.shape[1] - 1)
for adjective in ("big", "small"):
    s = {c: score(f"The trophy doesn't fit in the suitcase because the {c} is too {adjective}.") for c in ("trophy", "suitcase")}
    print(f"too {adjective:6s}" + "   ".join(f"{c} {v:.2f}" for c, v in s.items()), "  chooses", max(s, key=s.get))`,
      out: `too big   trophy -51.74   suitcase -50.35   chooses suitcase
too small trophy -52.27   suitcase -50.88   chooses suitcase` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "One adjective flips the referent",
      body: [{ t: "p", text: "The two sentences are syntactically identical: same parse, same entities, same pronoun position. Swapping *big* for *small* changes what *it* refers to, and nothing in the grammar records that. Resolving them requires knowing that a container must be larger than the thing it contains: world knowledge, not linguistic knowledge. This is a **Winograd schema**, a test built so that surface statistics do not help. The program asks GPT-2 medium by replacing the pronoun with each candidate and comparing the probabilities of the whole sentence. **It chooses the suitcase both times**, so it is right once, and for the wrong reason: it simply finds one sentence shape more likely. Much larger language models do well on these tests." }] },

    { t: "h2", n: "04", text: "Running the extractor", id: "extractor" },

    {"kind": "trace", "title": "Two of the six shapes work, and four fail in different ways", "caption": "The two active-voice sentences with a single clause work. **Then: a copular sentence returns nothing, a passive returns nothing, coordination merges two facts into one malformed triple, apposition returns a correct span that is a useless key, and a negated sentence emits the relation as if it were asserted.** Note the last one specifically — **`Google did not acquire Yahoo` produces `('Google', 'acquire', 'Yahoo')`**, which is not a miss but a **false fact**, and the only one of the five that corrupts data rather than losing it.", "left": "sentence", "codeW": 210, "vars": ["extracted", "verdict"], "steps": [{"code": "'Google acquired YouTube in 2006.'", "state": ["(Google, acquire, YouTube)", "ok"], "tone": "good"}, {"code": "'Apple is headquartered in Cupertino.'", "state": ["[]", "MISS - copular"], "changed": [0, 1], "tone": "warn"}, {"code": "'YouTube was acquired by Google.'", "state": ["[]", "MISS - passive"], "changed": [1], "tone": "warn"}, {"code": "'...acquired YouTube and DoubleClick.'", "state": ["('YouTube and DoubleClick')", "MERGED"], "changed": [0, 1], "tone": "crit"}, {"code": "'Google, the search giant, acquired...'", "state": ["('Google, the search giant,')", "NOISY"], "changed": [0, 1], "tone": "crit"}, {"code": "'Google did not acquire Yahoo.'", "state": ["(Google, acquire, Yahoo)", "A FALSE FACT"], "changed": [0, 1], "tone": "crit", "note": "neg never inspected"}], "t": "diagram", "id": "dg-3_7-04-3"},










    { t: "code", lang: "python", title: "dependency-based relation extraction", code:
"def extract_relations(text):\n    \"\"\"Extract (subject, relation, object) triples from the dependency parse.\"\"\"\n    doc = nlp(text)\n    relations = []\n    for token in doc:\n        if token.dep_ == \"ROOT\" and token.pos_ == \"VERB\":\n            subjects = [c for c in token.children\n                        if c.dep_ in (\"nsubj\", \"nsubjpass\")]\n            objects  = [c for c in token.children\n                        if c.dep_ in (\"dobj\", \"attr\", \"pobj\")]\n            for subj in subjects:\n                subj_span = doc[subj.left_edge.i:subj.right_edge.i + 1]\n                for obj in objects:\n                    obj_span = doc[obj.left_edge.i:obj.right_edge.i + 1]\n                    relations.append((subj_span.text, token.lemma_,\n                                      obj_span.text))\n    return relations",
      caption: "The function, unmodified. It finds the root verb, takes its subject and object children, and expands each to its full subtree." },

    /* program:after:dependency-based relation extraction */ { t: "code", lang: "python", title: "Eight sentences (executed)", code: `for s in ("Google acquired YouTube in 2006.", "Elon Musk founded SpaceX in 2002.", "Apple is headquartered in Cupertino.",
          "YouTube was acquired by Google.", "Google acquired YouTube and DoubleClick.", "Google, the search giant, acquired YouTube.",
          "Google did not acquire Yahoo.", "Google acquired YouTube, and Microsoft acquired GitHub."):
    print(f"{s:56s}{extract_relations(s)}")`,
      out: `Google acquired YouTube in 2006.                        [('Google', 'acquire', 'YouTube')]
Elon Musk founded SpaceX in 2002.                       [('Elon Musk', 'found', 'SpaceX')]
Apple is headquartered in Cupertino.                    []
YouTube was acquired by Google.                         []
Google acquired YouTube and DoubleClick.                [('Google', 'acquire', 'YouTube and DoubleClick')]
Google, the search giant, acquired YouTube.             [('Google, the search giant,', 'acquire', 'YouTube')]
Google did not acquire Yahoo.                           [('Google', 'acquire', 'Yahoo')]
Google acquired YouTube, and Microsoft acquired GitHub. [('Google', 'acquire', 'YouTube')]` } /* end program:after:dependency-based relation extraction */,

    { t: "h2", n: "05", text: "Five failures, five lessons", id: "failures" },

    {"kind": "trace", "title": "Five failures, five one-line causes in the parse", "caption": "Each failure traces to a single feature of the dependency tree. **In the passive, `Google` hangs off the preposition *by* as `pobj`, not off the verb — so it is never considered.** The copular root is `is`, tagged `AUX` not `VERB`, **so a `pos_ == \"VERB\"` guard rejects the sentence before anything else runs.** And only one token per sentence is `ROOT`, **so a second clause's verb is `conj` and its entire relation is silently dropped.** Fixing each means a rule per construction, **which is the moment a rule-based extractor stops being cheaper than a model.**", "left": "construction", "codeW": 190, "vars": ["the parse feature", "what the extractor did"], "steps": [{"code": "passive", "state": ["Google = pobj of 'by'", "no object found -> nothing"], "tone": "crit"}, {"code": "copular", "state": ["root 'is' is AUX, not VERB", "rejected by the guard"], "changed": [0, 1], "tone": "crit"}, {"code": "coordination", "state": ["the conjunct is in the subtree", "swallowed into one object"], "changed": [0, 1], "tone": "crit"}, {"code": "apposition", "state": ["the appositive is in the span", "correct span, useless key"], "changed": [0, 1], "tone": "crit"}, {"code": "second clause", "state": ["its verb is conj, not ROOT", "dropped silently"], "changed": [0, 1], "tone": "crit"}, {"code": "negation", "state": ["dep_='neg' is present", "and never inspected"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-3_7-05-4"},










    { t: "p", text: "**Passive voice returns nothing.** The parse explains why:" },

    /* program:5 */ { t: "code", lang: "python", title: "Where the agent hides (executed)", code: `for t in nlp("YouTube was acquired by Google."): print(f"{t.text:10s} {t.pos_:6s} {t.dep_:10s} head = {t.head.text}")`,
      out: `YouTube    PROPN  nsubjpass  head = acquired
was        AUX    auxpass    head = acquired
acquired   VERB   ROOT       head = acquired
by         ADP    agent      head = acquired
Google     PROPN  pobj       head = by
.          PUNCT  punct      head = acquired` } /* end program:5 */,

    { t: "p", text: "*Google* hangs off the preposition *by*, not off the verb, so it is never considered. The extractor sees a passive subject and no object and emits nothing. Handling this means special-casing `nsubjpass` and walking through the `agent` edge to invert the roles — which is the moment a rule-based extractor starts growing a rule per construction." },

    { t: "dl", items: [
      ["Copular: *Apple is headquartered in Cupertino*", "Returns nothing. The root is `is`, tagged `AUX` not `VERB`, so the `pos_ == \"VERB\"` guard rejects it before anything else runs."],
      ["Coordination: *acquired YouTube and DoubleClick*", "Returns one triple with the object `\"YouTube and DoubleClick\"`. The subtree expansion swallows the conjunct, so two facts become one malformed one."],
      ["Apposition: *Google, the search giant, acquired…*", "Subject comes back as `\"Google, the search giant,\"` — correct span, useless key. Nothing will match that against a `Google` node in a graph."],
      ["Second clause: *…, and Microsoft acquired GitHub*", "Only one token per sentence is `ROOT`; the second verb is `conj`, so its entire relation is silently dropped."],
      ["Negation: *Google did not acquire Yahoo*", "Emits the relation. `not` is present as `dep_=\"neg\"` and never inspected."]
    ] },

    { t: "callout", kind: "crit", title: "Four of the five failures are silent",
      body: [{ t: "p", text: "Two returned empty lists, two returned malformed strings, and one returned a **false assertion**. None raised an error. In a pipeline writing to a knowledge graph, the empty results reduce recall in a way you might eventually notice, but the negation case actively inserts a falsehood — and a knowledge base that confidently contains the opposite of what its source documents say is worse than one with gaps. If you ship rule-based extraction, negation detection is not an enhancement; it is the minimum bar." }] },

    { t: "h2", n: "06", text: "Learned extraction", id: "learned" },

    { t: "p", text: "The alternative is a learned extractor. One design classifies entity pairs: given a sentence and two marked entities, predict the relation type or `no_relation`. Another, used below, generates the triples as text. Both learn passive voice, coordination and nested clauses from examples instead of from rules you had to anticipate. Negation is a different matter, as the output shows." },

    { t: "code", lang: "python", title: "REBEL: generate the triples directly", code:
"import re\nfrom transformers import AutoTokenizer, AutoModelForSeq2SeqLM\n\nrebel_tok = AutoTokenizer.from_pretrained(\"Babelscape/rebel-large\")\nrebel = AutoModelForSeq2SeqLM.from_pretrained(\"Babelscape/rebel-large\").eval()\n\ndef triples(text):\n    ids = rebel.generate(**rebel_tok(text, return_tensors=\"pt\"), max_length=256, num_beams=3)\n    raw = rebel_tok.decode(ids[0], skip_special_tokens=False)\n    # the model writes: <triplet> subject <subj> object <obj> relation\n    found = []\n    for part in re.sub(r\"<s>|</s>|<pad>\", \"\", raw).split(\"<triplet>\")[1:]:\n        subject, *rest = part.split(\"<subj>\")\n        for r in rest:\n            obj, _, relation = r.partition(\"<obj>\")\n            found.append((subject.strip(), relation.strip(), obj.strip()))\n    return found\n\nfor s in (\"Elon Musk is the CEO of Tesla, which is headquartered in Austin, Texas.\",\n          \"YouTube was acquired by Google.\", \"Google did not acquire Yahoo.\"):\n    print(s, triples(s))", out: `Elon Musk is the CEO of Tesla, which is headquartered in Austin, Texas. [('Elon Musk', 'employer', 'Tesla'), ('Tesla', 'founded by', 'Elon Musk'), ('Tesla', 'headquarters location', 'Austin, Texas')]
YouTube was acquired by Google. [('YouTube', 'owned by', 'Google'), ('Google', 'subsidiary', 'YouTube')]
Google did not acquire Yahoo. [('Google', 'subsidiary', 'Yahoo'), ('Yahoo', 'parent organization', 'Google')]`,
      caption: "REBEL frames extraction as sequence generation: the model writes the triples as text. It reads the passive and the nested clause that the rules missed. **But it also turns \"Google did not acquire Yahoo\" into two ownership facts**, and it adds that Elon Musk founded Tesla, which the sentence does not say. It was trained on sentences matched to Wikidata facts, where a negated sentence is rare, so a learned extractor needs the same negation check as a rule." },

    { t: "diagram", kind: "compare", title: "Rules against a learned model",
      columns: [
        { title: "Dependency rules", tone: "warn", items: [
          "2 of these 8 sentences fully correct",
          "One rule per construction, forever",
          "Fails silently on the unanticipated",
          "Fully interpretable when it works",
          "No training data needed",
          "Good for narrow, fixed templates"
        ] },
        { title: "Learned extractor", tone: "good", items: [
          "Handles passive and nested clauses",
          "Generalises to unseen phrasings",
          "Gives a score, but also invents facts",
          "Errors are hard to explain",
          "Needs labelled or distantly-supervised data",
          "Good for open or evolving schemas"
        ] }
      ] },

    { t: "h2", n: "07", text: "Distant supervision", id: "distant" },

    { t: "p", text: "Labelled relation data is expensive, so the standard trick is distant supervision: take an existing knowledge base, find sentences mentioning both entities of a known triple, and label those sentences with that relation. Millions of training examples for free." },

    { t: "diagram", kind: "steps", title: "Distant supervision, and where the noise enters",
      items: [
        { title: "1. Start from a knowledge base", text: "Wikidata holds (Elon Musk, founded, SpaceX). You trust the triple, not any particular sentence." },
        { title: "2. Find co-occurring sentences", text: "Search a corpus for sentences containing both Elon Musk and SpaceX. You now have candidate training examples." },
        { title: "3. Assume the relation is expressed", text: "This is the leap. Label every such sentence as expressing 'founded' — which is where the label noise comes from." },
        { title: "4. Train, then denoise", text: "Multi-instance learning treats the sentence bag as the unit, or attention over the bag learns which sentences actually carry the relation." }
      ] },

    { t: "callout", kind: "trap", title: "The assumption is false, and knowably so",
      body: [{ t: "p", text: "*Elon Musk stepped down from the SpaceX board* mentions both entities and expresses no founding relation at all — yet distant supervision labels it `founded`. So does *Elon Musk was asked about SpaceX in an interview*. The rate of such false positives is high, commonly cited around 30% depending on the relation and corpus, and it is worst for exactly the relations you most want, because prominent entity pairs co-occur constantly for unrelated reasons. The standard mitigations — multi-instance learning, or attention over the bag of sentences — treat the *set* of sentences for an entity pair as the labelled unit and let the model decide which members actually support the relation. Distant supervision is still the right call when annotation is infeasible; it just means your training labels are a noisy signal, and your evaluation set must not be built the same way." }] },

    { t: "h2", n: "08", text: "The knowledge-graph pipeline", id: "pipeline" },

    { t: "diagram", kind: "flow", title: "From documents to a graph", cols: 3,
      nodes: [
        { id: "t", text: "Raw text", tone: "accent" },
        { id: "n", text: "NER: find entity mentions", tone: "accent" },
        { id: "c", text: "Coreference: link mentions in a document", tone: "violet" },
        { id: "r", text: "Relation extraction over entity pairs", tone: "violet" },
        { id: "l", text: "Entity linking to canonical ids", tone: "teal" },
        { id: "g", text: "Deduplicate and write triples", tone: "good" }
      ],
      edges: [["t","n"],["n","c"],["c","r"],["r","l"],["l","g"]] },

    { t: "callout", kind: "warn", title: "Errors compound multiplicatively",
      body: [{ t: "p", text: "Five stages, each imperfect. At a generous 90% per stage the end-to-end accuracy is 0.9⁵ ≈ **59%**, and real coreference and relation extraction are well below 90%. This is why production knowledge-graph pipelines lean so hard on confidence thresholds and human review for anything consequential, and why the entity-linking step matters more than it looks — *Google, the search giant,* and *Google* and *Alphabet's search unit* must all resolve to one node or the graph fragments into near-duplicates that no query will join." }] },

    { t: "code", lang: "python", title: "A coreference baseline from agreement, role and recency",
      code: "import spacy\nnlp = spacy.load(\"en_core_web_sm\")\n\nPERSON = {\"he\", \"she\", \"him\", \"her\", \"his\", \"hers\"}\nPLURAL = {\"they\", \"them\", \"their\"}\n\ndef resolve(text):\n    \"\"\"For each pronoun, pick the best earlier noun phrase by agreement, recency and role.\"\"\"\n    doc = nlp(text)\n    people = {t.i for e in doc.ents if e.label_ == \"PERSON\" for t in e}\n    chunks = [c for c in doc.noun_chunks if c.root.pos_ in (\"NOUN\", \"PROPN\")]\n    links = []\n    for token in doc:\n        word = token.lower_\n        if word not in PERSON | PLURAL | {\"it\", \"its\"}: continue\n        best = None\n        for c in chunks:\n            if c.end > token.i: continue                             # antecedents come first\n            is_person = c.root.i in people\n            plural = c.root.tag_ in (\"NNS\", \"NNPS\")\n            if (word in PERSON) != is_person and word not in PLURAL: continue\n            if (word in PLURAL) != plural: continue\n            distance = token.sent.start - c.root.sent.start\n            score = (c.root.dep_ in (\"nsubj\", \"nsubjpass\")) - 0.1 * distance + 0.001 * c.root.i\n            if best is None or score > best[0]: best = (score, c.text)\n        links.append((token.text, best[1] if best else None))\n    return links\n\nfor text in (\"Apple released the iPhone. It costs $999.\",\n             \"Sarah told Priya that she would review the migration.\",\n             \"The engineers finished the release because they had a deadline.\",\n             \"Barack Obama was born in Hawaii. He served as the 44th president.\"):\n    print(text, resolve(text))", out: `Apple released the iPhone. It costs $999. [('It', 'Apple')]
Sarah told Priya that she would review the migration. [('she', 'Sarah')]
The engineers finished the release because they had a deadline. [('they', 'The engineers')]
Barack Obama was born in Hawaii. He served as the 44th president. [('He', 'Barack Obama')]`,
      caption: "Candidates must come before the pronoun and agree with it as person or thing, singular or plural. Among those, the resolver prefers subjects and nearer sentences." },
    { t: "p", text: "Three of the four are right, and the first is wrong in a useful way: *It costs $999* refers to the iPhone, but the rule prefers the subject of the previous sentence and answers *Apple*. No agreement rule can fix that, because both are singular things. *Sarah told Priya that she would…* is ambiguous even to a reader, and the resolver still commits to one answer. Trained neural resolvers do better on both, and none of them reports reliably when it is unsure. **So keep the resolution as an annotation and do not rewrite the text**: store the links alongside the original, so a later step can see both what was written and what the model thought it meant." },

    { t: "exercise", kind: "Challenge", title: "Map the failure surface", difficulty: "core", minutes: 40,
      requirements: [
        "Run the extractor on twenty sentences from your own domain and classify every failure by type. Rank the types by frequency.",
        "Add passive-voice handling by walking the `agent` edge, then find a new sentence it still fails on.",
        "Add negation detection using `dep_ == \"neg\"` and check the subtree, not just the root verb's children.",
        "Build a distant-supervision set from Wikidata for one relation, then hand-label 100 sentences and measure the false-positive rate.",
        "Estimate your pipeline's end-to-end accuracy by measuring each stage separately and multiplying. Compare it with end-to-end measurement."
      ],
      hint: "Print `[(t.text, t.dep_, t.head.text) for t in doc]` for each failing sentence before writing a rule. The parse shows where the subject actually hangs: under `agent` for passives, and under a `prep` for copular verbs.",
      solution: {
        lang: "python", title: "relation_failures.py",
        code: `import warnings
warnings.filterwarnings("ignore")
import collections, spacy
nlp = spacy.load("en_core_web_sm")

def naive(doc):
    """The lesson's extractor: subject and object hanging off a VERB root."""
    out = []
    for t in doc:
        if t.dep_ == "ROOT" and t.pos_ == "VERB":
            s = [c for c in t.children if c.dep_ == "nsubj"]; o = [c for c in t.children if c.dep_ == "dobj"]
            if s and o: out.append((s[0].text, t.lemma_, o[0].text))
    return out

def improved(doc):
    """Adds passive voice (agent edge), copular roots and negation anywhere in the verb's subtree."""
    out = []
    for t in doc:
        if t.dep_ != "ROOT" or t.pos_ not in ("VERB", "AUX"): continue
        neg = any(c.dep_ == "neg" for c in t.subtree if c.head == t or c.head.head == t)
        subj = [c for c in t.children if c.dep_ in ("nsubj", "nsubjpass")]
        obj = [c for c in t.children if c.dep_ in ("dobj", "attr")]
        agent = [g for c in t.children if c.dep_ == "agent" for g in c.children if g.dep_ == "pobj"]
        prep = [g for c in t.children if c.dep_ == "prep" for g in c.children if g.dep_ == "pobj"]
        if agent and subj: out.append((agent[0].text, t.lemma_, subj[0].text, "NEG" if neg else "POS"))
        elif subj and (obj or prep): out.append((subj[0].text, t.lemma_, (obj or prep)[0].text, "NEG" if neg else "POS"))
    return out

cases = [("Google acquired YouTube.", "ok"), ("Google did not acquire Yahoo.", "negation"),
         ("YouTube was acquired by Google.", "passive"), ("Apple is headquartered in Cupertino.", "copula"),
         ("Microsoft bought LinkedIn and GitHub.", "coordination"), ("Google, the search giant, bought Fitbit.", "apposition"),
         ("It bought the company in 2016.", "pronoun"), ("Amazon never purchased eBay.", "negation"),
         ("Netflix was not founded by Steve Jobs.", "negated passive"), ("The board said Oracle acquired Cerner.", "embedded clause")]
fails = collections.Counter()
print(f"{'sentence':42} {'naive':34} improved")
for s, kind in cases:
    d = nlp(s); n, i = naive(d), improved(d)
    if not n or kind not in ("ok",): fails[kind] += kind != "ok"
    print(f"{s:42} {str(n):34} {i}")
print("\\nfailure types for the naive extractor:", fails.most_common())

# 5. Stage-wise accuracy multiplies into an end-to-end estimate.
stages = {"sentence split": 0.99, "NER": 0.90, "coreference": 0.75, "relation": 0.70}
est = 1.0
for k, v in stages.items(): est *= v
print(f"end-to-end estimate from {list(stages.values())}: {est:.2f}")
`,
        out: `sentence                                   naive                              improved
Google acquired YouTube.                   [('Google', 'acquire', 'YouTube')] [('Google', 'acquire', 'YouTube', 'POS')]
Google did not acquire Yahoo.              [('Google', 'acquire', 'Yahoo')]   [('Google', 'acquire', 'Yahoo', 'NEG')]
YouTube was acquired by Google.            []                                 [('Google', 'acquire', 'YouTube', 'POS')]
Apple is headquartered in Cupertino.       []                                 [('Apple', 'headquarter', 'Cupertino', 'POS')]
Microsoft bought LinkedIn and GitHub.      [('Microsoft', 'buy', 'LinkedIn')] [('Microsoft', 'buy', 'LinkedIn', 'POS')]
Google, the search giant, bought Fitbit.   [('Google', 'buy', 'Fitbit')]      [('Google', 'buy', 'Fitbit', 'POS')]
It bought the company in 2016.             [('It', 'buy', 'company')]         [('It', 'buy', 'company', 'POS')]
Amazon never purchased eBay.               [('Amazon', 'purchase', 'eBay')]   [('Amazon', 'purchase', 'eBay', 'NEG')]
Netflix was not founded by Steve Jobs.     []                                 [('Jobs', 'found', 'Netflix', 'NEG')]
The board said Oracle acquired Cerner.     []                                 []

failure types for the naive extractor: [('negation', 2), ('passive', 1), ('copula', 1), ('coordination', 1), ('apposition', 1), ('pronoun', 1), ('negated passive', 1), ('embedded clause', 1)]
end-to-end estimate from [0.99, 0.9, 0.75, 0.7]: 0.47`,
        notes: [
          { t: "p", text: "The improved extractor reads the `agent` edge, accepts `AUX` roots and checks for `neg`. It fixed passive voice, the copula, and both negations, which are now tagged NEG instead of being asserted. It still fails on coordination (GitHub is lost), pronouns ('It' needs coreference), and the embedded clause, where the fact sits under 'said' and not under the root. Each fix exposes the next structure the rules do not cover." },
          { t: "p", text: "Ranking the naive extractor's failures by type puts negation first. It is also the most dangerous, because it produces a confident false fact rather than nothing. A missing extraction lowers recall; a negated one asserted as positive corrupts the knowledge base." },
          { t: "p", text: "Multiplying stage accuracies (0.99 × 0.90 × 0.75 × 0.70) gives an end-to-end estimate of 0.47. That figure assumes errors are independent, which they usually are not. Measure end to end on a labelled sample as well, and treat the product as a lower-bound sanity check. Building a Wikidata distant-supervision set needs network access and is not run here." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a knowledge graph that recorded the opposite",
      body: [
        { t: "p", text: "**Symptom.** A competitor-intelligence graph recorded an acquisition between two companies that had in fact denied it." },
        { t: "p", text: "**Mechanism.** The rule-based extractor matched 'X did not acquire Y' as an acquisition, because it ignored negation." },
        { t: "p", text: "**Fix.** The extractor detects negation and modality, extracted relations carry the sentence they came from, and a sample is reviewed before facts enter the graph." }
      ] }
  ],

  takeaways: [
    "The extractor got 3 of 8 sentences right, and four of the five failures were silent.",
    "'Google did not acquire Yahoo' produced ('Google','acquire','Yahoo') — a false assertion, because `dep_=\"neg\"` is never inspected.",
    "Passive voice returned nothing: the agent hangs off the `by` preposition, not off the root verb.",
    "'Apple is headquartered in Cupertino' returned nothing because the root is `AUX`, not `VERB`.",
    "Coordination merged two facts into one object string; apposition produced 'Google, the search giant,' as an entity key.",
    "Only one token per sentence is ROOT, so every relation in a second coordinate clause is dropped.",
    "Without coreference, extraction yields triples like ('It','cost','$999') that cannot enter a knowledge base.",
    "Winograd pairs differ by one adjective and flip the referent — resolving them needs world knowledge, not grammar.",
    "Distant supervision buys millions of labels and introduces roughly 30% false positives, because co-occurrence is not expression."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why did the extractor return a relation for 'Google did not acquire Yahoo'?",
      options: ["The parser failed on the sentence", "It never checks for a neg dependency", "'not' was tokenised incorrectly", "The verb's lemma was wrong"],
      answer: 1,
      why: "spaCy parses 'not' correctly as `dep_=\"neg\"` — the information is present and simply unread. The rule matches a subject and an object and emits the triple. That makes it the most dangerous of the five failures: an empty result reduces recall, but this one writes a falsehood into the knowledge base." },
    { stem: "Why did the passive sentence 'YouTube was acquired by Google' return nothing?",
      options: ["'acquired' was not seen as a verb", "Google sits under 'by' as a pobj", "The sentence was too short", "Passive voice is not parsed"],
      answer: 1,
      why: "The parse is correct: YouTube is `nsubjpass`, and Google attaches to the `agent` preposition 'by' rather than directly to the verb. The extractor only looks at the verb's immediate children for `dobj`, `attr` or `pobj`, finds no object, and emits nothing. Fixing it means walking the agent edge and inverting subject and object." },
    { stem: "Why can't the output ('It', 'cost', '$999') be written to a knowledge graph?",
      options: ["The price is written in the wrong format", "'It' must be resolved to an entity first", "The relation name 'cost' is the wrong one", "It can be, once duplicates are removed"],
      answer: 1,
      why: "The triple names no entity. Every pronoun subject produces one of these, so a pipeline without coreference accumulates thousands of assertions about a node called 'It'. Coreference has to run between entity recognition and relation extraction for the output to be meaningful at all." },
    { stem: "What is the core weakness of distant supervision?",
      options: ["It is far too slow to run on large corpora", "Co-mention is assumed to state the relation", "It needs a fully labelled corpus to begin", "It only works for a single relation type"],
      answer: 1,
      why: "'Elon Musk stepped down from the SpaceX board' mentions both entities and gets labelled 'founded'. False-positive rates around 30% are commonly reported, and they are worst for prominent entity pairs that co-occur constantly for unrelated reasons. Multi-instance learning over the sentence bag is the standard mitigation, and the evaluation set must be built differently from the training set." }
  ] },

  interview: { title: "Interview", sub: "Extraction pipelines", questions: [
    { level: "Core", q: "What is coreference resolution and why does information extraction need it?",
      strong: "It links mentions of the same entity; without it, extracted triples contain pronouns and are unusable.",
      answer: [{ t: "p", text: "It's deciding which expressions in a text refer to the same real-world entity, producing chains — 'Barack Obama', 'He' and 'The former senator' all being one chain. Extraction needs it because relations are extracted per sentence while entities are introduced across sentences. I ran 'Apple released the iPhone. It costs $999' through a relation extractor and got `('It', 'cost', '$999')`. That can't go into a knowledge base: 'It' isn't an entity, it's a placeholder whose meaning is in the previous sentence. Any pipeline without coreference accumulates thousands of assertions about a node called 'It'. What makes it hard is that mention detection alone is already a union of several detectors — NER finds the proper nouns, the tagger finds pronouns, noun chunking finds nominal descriptions like 'the former senator' — and then linking them can require world knowledge. The Winograd schema is the clean illustration: 'the trophy doesn't fit in the suitcase because it is too big' versus 'too small' are syntactically identical, and one adjective flips what 'it' refers to. Nothing in the grammar distinguishes them." }] },
    { level: "Senior", q: "When would you use rule-based relation extraction rather than a learned model?",
      strong: "Narrow fixed templates with no training data; but know the failure surface, because it is large and mostly silent.",
      answer: [{ t: "p", text: "When the domain is narrow, the phrasings are templated, there's no labelled data, and interpretability is a requirement — regulatory text, structured reports, log messages. Rules are debuggable in a way a transformer isn't, and you can ship them in an afternoon. But I'd go in knowing the failure surface, because I've measured it: a standard dependency-based extractor got two of eight sentences fully right. Passive voice returned nothing, because the agent hangs off the 'by' preposition rather than the verb. A copular sentence returned nothing, because the root was tagged AUX rather than VERB. Coordination merged two facts into one malformed object. Apposition produced 'Google, the search giant,' as an entity key that will never match a graph node. A second coordinate clause was dropped entirely, since only one token per sentence is ROOT. And negation produced a triple asserting the opposite of the sentence. Four of those five were silent. So the rule I'd apply is: rules are fine when you can enumerate the constructions and you write a test per construction, and they stop being fine the moment the input is open-domain prose, because then you're adding a rule per phrasing forever and you don't find out what you missed. And regardless of approach, negation handling is a minimum bar, not an enhancement — a knowledge base containing the opposite of its sources is worse than one with gaps." }] },
    { level: "Senior", q: "You are building a knowledge graph from documents. What is your biggest risk?",
      strong: "Compounding error across stages, and entity linking fragmenting the graph.",
      answer: [{ t: "p", text: "Two things, and the first is arithmetic. The pipeline is NER, then coreference, then relation extraction, then entity linking, then deduplication — five stages, each imperfect, and the errors multiply. At a generous 90% per stage you're at 0.9 to the fifth, about 59% end to end, and real coreference and relation extraction are well below 90%. So I'd measure each stage separately rather than only end to end, because the aggregate number tells you that something is wrong and never which thing. The second risk is entity linking, which is consistently underestimated. 'Google', 'Google, the search giant,' and 'Alphabet's search unit' have to resolve to one canonical node. If they don't, the graph silently fragments into near-duplicates and queries return partial answers that look complete — which is the worst failure mode, because nothing signals it. I'd invest in linking against a canonical id space early rather than treating it as post-processing. Practically, that means confidence thresholds on every stage with low-confidence triples going to review rather than into the graph, provenance stored on every triple so any assertion can be traced back to its source sentence, and a held-out set of hand-built triples to measure against — not one built by the same distant-supervision process that produced the training data, or you're measuring your own assumptions." }] }
  ] }
});
