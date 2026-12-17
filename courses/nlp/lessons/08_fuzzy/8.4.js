/* ============================================================================
   LESSON 8.4 — TF-IDF for Matching
   TF-IDF over character n-grams ranks "Beta Corporation Limited" ABOVE
   "Acme Corp Ltd" when matching "Acme Corporation Limited" — exactly
   backwards (§04) (n83.py).
   ========================================================================= */
EC.receiveLesson({
  id: "8.4",

  lede: "**Matching \"Acme Corporation Limited\" against a corpus of company names, TF-IDF ranked \"Beta Corporation Limited\" at 0.6615 and \"Acme Corp Ltd\" at 0.4017.** A different company scored higher than an abbreviation of the same one. The shared boilerplate — *Corporation Limited* — outweighed the only token that identifies the business. This lesson covers why TF-IDF is the right instinct for matching, and why this particular failure happens anyway.",

  objectives: [
    "Apply idf weighting to matching and explain what it corrects",
    "Compute idf values and relate them to document frequency",
    "Reproduce a failure where shared boilerplate dominates the identifying token",
    "Explain why character n-grams and word tokens behave differently here",
    "Design a matching pipeline that handles corporate suffixes"
  ],

  prerequisites: ["8.3", "1.4"],

  blocks: [

    { t: "h2", n: "01", text: "Why weight tokens at all", id: "why" },

    {"kind": "trace", "title": "Limited scores 1.1335 and Beta scores 2.3863", "caption": "**Jaccard and plain cosine treat every token as equally informative, and in real record data that is badly wrong: *Limited*, *Corporation*, *Street*, *Road* appear everywhere and tell you almost nothing, while *Acme* or an unusual surname is nearly decisive.** The idf column is that intuition as a number over a seven-name corpus: **`limited` at 1.1335 because it is in almost every name, and `beta`, `gamma`, `holdings` all at 2.3863 because each appears once.** Note **`ltd` also scores 2.3863** — which is §03's abbreviation problem showing up in the weights.", "left": "token", "codeW": 150, "vars": ["idf", "why"], "steps": [{"code": "limited", "state": ["1.1335", "in almost every name"], "tone": "crit"}, {"code": "corporation", "state": ["1.4700", "very common"], "changed": [0, 1], "tone": "warn"}, {"code": "acme", "state": ["1.6931", "distinctive"], "changed": [0, 1], "tone": "good"}, {"code": "beta / gamma / holdings", "state": ["2.3863", "one name each"], "changed": [0, 1], "tone": "good"}, {"code": "ltd", "state": ["2.3863", "rare - as a spelling"], "changed": [0, 1], "tone": "crit", "note": "the abbreviation problem"}], "t": "diagram", "id": "dg-8_4-01-0"},

    { t: "p", text: "Jaccard and plain cosine treat every token as equally informative. In real record data that is badly wrong: *Limited*, *Corporation*, *Street*, *Road* appear everywhere and tell you almost nothing, while *Acme* or an unusual surname is nearly decisive. TF-IDF is the standard correction — down-weight tokens that appear in many records, up-weight the rare ones." },

    { t: "math", tex: "\\text{tfidf}(t, d) = \\text{tf}(t, d) \\cdot \\log\\!\\frac{N}{\\text{df}(t)}" },

    /* program:1 */ { t: "code", lang: "python", title: "Inverse document frequency on seven company names (executed)", code: `from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
corpus = ["Acme Corporation Limited", "Acme Corp Ltd", "Acme Holdings Limited", "Beta Corporation Limited",
          "Gamma Industries Limited", "Delta Corporation Limited", "Epsilon Corporation Limited"]
v = TfidfVectorizer().fit(corpus)
for word, weight in sorted(zip(v.get_feature_names_out(), v.idf_), key=lambda x: x[1]):
    print(f"{word:12} in {sum(word in n.lower().split() for n in corpus)} of {len(corpus)} names   idf {weight:.4f}")`,
      out: `limited      in 6 of 7 names   idf 1.1335
corporation  in 4 of 7 names   idf 1.4700
acme         in 3 of 7 names   idf 1.6931
beta         in 1 of 7 names   idf 2.3863
corp         in 1 of 7 names   idf 2.3863
delta        in 1 of 7 names   idf 2.3863
epsilon      in 1 of 7 names   idf 2.3863
gamma        in 1 of 7 names   idf 2.3863
holdings     in 1 of 7 names   idf 2.3863
industries   in 1 of 7 names   idf 2.3863
ltd          in 1 of 7 names   idf 2.3863` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "idf encodes exactly the right prior for matching",
      body: [{ t: "p", text: "*limited* gets **1.1335** and *beta* gets **2.3863** — more than twice the weight. That is precisely the intuition you want: two records sharing *Limited* is almost no evidence, and two records sharing *Beta* is strong evidence. It is the same mechanism lesson 1.4 measured on TF-IDF for retrieval, and lesson 3.2 saw in PMI collocations — a contrastive statistic separates what a text is *about* from how much ordinary language it contains. For record matching it is the difference between matching on the company and matching on the legal suffix." }] },

    { t: "h2", n: "02", text: "Matching in practice", id: "practice" },

    {"kind": "trace", "title": "Acme Corp Ltd ranks fifth, below three companies that are not Acme", "caption": "The ranking is the failure. **`Beta Corporation Limited` scores 0.6615 and `Acme Corp Ltd` scores 0.4017 — so the metric prefers a different company with matching boilerplate over the same company abbreviated.** TF-IDF down-weighted `limited` to 1.1335, **and three shared tokens at low weight still beat one shared token at high weight.** Which is why §03's answer is normalisation rather than a better metric: **no weighting scheme fixes a string that shares almost nothing with its own abbreviation.**", "left": "candidate for 'Acme Corporation Limited'", "codeW": 200, "vars": ["similarity", "same company?"], "steps": [{"code": "Acme Corporation Limited", "state": ["1.0000", "yes"], "tone": "good"}, {"code": "Beta Corporation Limited", "state": ["0.6615", "NO"], "changed": [0, 1], "tone": "crit"}, {"code": "Delta Corporation Limited", "state": ["0.6281", "NO"], "changed": [0], "tone": "crit"}, {"code": "Acme Corp Ltd", "state": ["0.4017", "yes - ranked 5th"], "changed": [0, 1], "tone": "crit"}, {"code": "Acme Holdings Limited", "state": ["0.3853", "probably related"], "changed": [0, 1], "tone": "warn"}], "t": "diagram", "id": "dg-8_4-02-1"},

    { t: "code", lang: "python", title: "TF-IDF over character n-grams", code:
"from sklearn.feature_extraction.text import TfidfVectorizer\nfrom sklearn.metrics.pairwise import cosine_similarity\n\nv = TfidfVectorizer(analyzer=\"char_wb\", ngram_range=(3, 3))\nX = v.fit_transform(corpus)\nS = cosine_similarity(X)",
      caption: "`char_wb` builds character n-grams **within word boundaries**, so n-grams never span two words — it combines n-gram typo tolerance with word structure." },

    /* program:after:TF-IDF over character n-grams */ { t: "code", lang: "python", title: "Which names look like Acme Corporation Limited? (executed)", code: `for i in S[0].argsort()[::-1]: print(f"{S[0][i]:.4f}  {corpus[i]}")`,
      out: `1.0000  Acme Corporation Limited
0.6615  Beta Corporation Limited
0.6281  Delta Corporation Limited
0.6029  Epsilon Corporation Limited
0.4017  Acme Corp Ltd
0.3853  Acme Holdings Limited
0.1416  Gamma Industries Limited` } /* end program:after:TF-IDF over character n-grams */,

    { t: "callout", kind: "crit", title: "Three different companies rank above the same company abbreviated",
      body: [{ t: "p", text: "*Beta*, *Delta* and *Epsilon Corporation Limited* all score above **0.60**, while *Acme Corp Ltd* — almost certainly the same business — scores **0.4017**. The ranking is exactly backwards for entity resolution. The cause is that *Corporation Limited* is 20 of the 24 characters, so the n-grams it contributes dominate the vector even after idf weighting, while *Acme Corp Ltd* shares only the *Acme* n-grams and abbreviates everything else. **idf down-weights common tokens; it does not down-weight them to zero**, and when the boilerplate is most of the string, what remains is still enough to swamp the signal." }] },

    { t: "callout", kind: "insight", title: "Note that 'Gamma Industries Limited' scores lowest",
      body: [{ t: "p", text: "At **0.1416** it is correctly ranked last — it shares only *Limited*, whereas the others share *Corporation Limited* too. So the method is working as designed; it is ordering by shared surface content, and shared surface content simply is not the same thing as being the same entity when names contain long shared suffixes. Recognising that the metric is doing its job correctly while producing the wrong answer is the important part — it tells you to fix the **input**, not the metric." }] },

    { t: "h2", n: "03", text: "The fix is normalisation, not a better metric", id: "fix" },

    {"kind": "layers", "title": "Four normalisation steps, and the first one alone fixes §02", "caption": "**Stripping legal suffixes turns §02's comparison into *Acme* against *Beta*, which ranks correctly** — one step, and the failure is gone. Standardising abbreviations is the other half: **`Corp → Corporation`, `St → Street`, or `Acme Corp Ltd` and `Acme Corporation Limited` share far fewer n-grams than they should.** Then two structural points: **compare the name and the legal form as separate fields with separate thresholds**, and **fit idf on your actual corpus — a generic one will not know that *Limited* is ubiquitous in yours.**", "items": [{"label": "Strip legal suffixes", "sub": "Ltd, Inc, LLC, plc, GmbH, Corporation, Co", "tone": "violet", "side": "fixes §02"}, {"label": "Standardise abbreviations", "sub": "Corp -> Corporation, St -> Street", "tone": "good", "side": "n-grams"}, {"label": "Weight fields separately", "sub": "name and legal form, separate thresholds", "tone": "good", "side": "structural"}, {"label": "Fit idf on YOUR corpus", "sub": "a generic one does not know your boilerplate", "tone": "good", "side": "weights"}], "t": "diagram", "id": "dg-8_4-03-2"},

    { t: "dl", items: [
      ["Strip legal suffixes", "Remove or standardise *Ltd*, *Limited*, *Inc*, *LLC*, *plc*, *GmbH*, *Corporation*, *Co*. This single step turns the example above into *Acme* against *Beta*, which ranks correctly and trivially."],
      ["Standardise abbreviations", "Map *Corp* to *Corporation*, *St* to *Street*. Otherwise *Acme Corp Ltd* and *Acme Corporation Limited* share far fewer n-grams than they should."],
      ["Weight fields separately", "Compare the company name and the legal form as **separate fields** with separate thresholds, rather than concatenating them into one string."],
      ["Fit idf on your corpus", "idf computed on a generic corpus will not know that *Limited* is ubiquitous in yours. Fit the vectoriser on the actual data you will match against."]
    ] },

    { t: "callout", kind: "tradeoff", title: "Domain normalisation beats metric sophistication",
      body: [{ t: "p", text: "This is the same conclusion lesson 8.3 reached about punctuation, and it generalises. A twenty-line list of legal-suffix substitutions will improve a company-matching system more than switching from Jaccard to TF-IDF to embeddings ever will, because it removes the confounding signal rather than trying to weight around it. The suffix list is domain knowledge that no general-purpose metric contains and no amount of training data will reliably infer — and it is cheap to write, easy to inspect, and easy to correct when wrong." }] },

    { t: "h2", n: "04", text: "Why TF-IDF is still the right default", id: "default" },

    {"kind": "trace", "title": "Five properties, and two of them are about operating it rather than scoring", "caption": "The first two are accuracy: **down-weighting common tokens stops legal suffixes dominating, and running it over character n-grams combines idf weighting with 8.3's typo tolerance.** The last three are why it stays the default after twenty years of alternatives: **sparse vectors make candidate retrieval sublinear through an inverted index, you can print the idf of any token and explain a score, and there is nothing to train — fit on the corpus you are matching, no labels needed.**", "left": "property", "codeW": 180, "vars": ["why it matters for matching"], "steps": [{"code": "down-weights common tokens", "state": ["suffixes and honorifics stop dominating"], "tone": "good"}, {"code": "works on character n-grams", "state": ["idf weighting + 8.3's typo tolerance"], "changed": [0], "tone": "good"}, {"code": "produces sparse vectors", "state": ["inverted indexes - sublinear retrieval"], "changed": [0], "tone": "violet"}, {"code": "deterministic and inspectable", "state": ["print an idf, explain a score"], "changed": [0], "tone": "violet"}, {"code": "no training required", "state": ["fit on your corpus; no labels"], "changed": [0], "tone": "violet"}], "t": "diagram", "id": "dg-8_4-04-3"},

    { t: "table",
      head: ["Property", "Why it matters for matching"],
      rows: [
        ["Down-weights common tokens", "Legal suffixes, street types and honorifics stop dominating"],
        ["Works on character n-grams", "Combines idf weighting with typo tolerance from lesson 8.3"],
        ["Produces sparse vectors", "Inverted indexes make candidate retrieval sublinear"],
        ["Deterministic and inspectable", "You can print the idf of any token and explain a score"],
        ["No training required", "Fit on the corpus you are matching; no labels needed"]
      ] },

    { t: "callout", kind: "insight", title: "Sparsity is what makes it scale",
      body: [{ t: "p", text: "TF-IDF vectors are sparse, so you can build an inverted index from token to records and retrieve only records sharing at least one token — usually at least one *rare* token. That turns the quadratic all-pairs problem lesson 8.5 costs at 5 × 10¹¹ comparisons into a sublinear lookup, and it is why TF-IDF remains the backbone of large-scale entity resolution despite dense embeddings being available. A dense embedding needs an approximate nearest-neighbour index and gives up exactness; a sparse index is exact and explains itself." }] },

    { t: "h2", n: "05", text: "When to reach for embeddings instead", id: "embeddings" },

    { t: "diagram", kind: "compare", title: "Surface matching against semantic matching",
      columns: [
        { title: "TF-IDF n-grams", tone: "good", items: [
          "Catches typos and abbreviations sharing characters",
          "Deterministic, inspectable, explainable",
          "Sparse index, exact retrieval",
          "No training, no labels",
          "Blind to synonyms with no shared characters"
        ] },
        { title: "Embeddings", tone: "violet", items: [
          "Catches 'IBM' and 'International Business Machines'",
          "Handles translation and transliteration",
          "Needs an ANN index, approximate",
          "Needs a model, ideally domain-tuned",
          "Hard to explain a particular score"
        ] }
      ] },

    { t: "p", text: "The dividing question is whether your true matches **share characters**. Typos, abbreviations and reorderings do, and TF-IDF over n-grams handles them. *IBM* and *International Business Machines* do not, and no surface method will ever connect them — that needs either an embedding or, more reliably, an alias table. In practice a lookup table of known aliases outperforms an embedding for the specific entities you care about, and the embedding is for the long tail." },

    { t: "callout", kind: "trap", title: "TF-IDF matching dominated by boilerplate",

      body: [

        { t: "p", text: "Shared legal suffixes such as 'Corporation Limited' can outweigh the one token that identifies a company, ranking a different company above an abbreviation of the right one." },

        { t: "p", text: "Normalise boilerplate before vectorising, and validate on known matching pairs." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Build a matcher", difficulty: "core", minutes: 35,
      requirements: [
        "Fit a TF-IDF vectoriser on your own records and print the ten lowest-idf tokens. Consider whether each should be stripped.",
        "Reproduce the boilerplate failure, then strip legal suffixes and re-measure the same pairs.",
        "Compare `char_wb` against `char` n-grams and note which handles multi-word names better.",
        "Build an inverted index over rare tokens and measure how many candidates it retrieves per query.",
        "Find a true match in your data that shares no characters, and decide whether an alias table or an embedding is the right fix."
      ],
      hint: "Fit the vectoriser on the records you will search, not on the query. Low idf means a token appears in many records, so it is weak evidence of identity, which makes it a candidate for stripping.",
      solution: {
        lang: "python", title: "tfidf_matcher.py",
        code: `import re, collections
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

records = ["Acme Corporation Limited", "Beta Corporation Limited", "Gamma Holdings Limited", "Delta Group plc",
           "Acme Corp Ltd", "Epsilon Technologies Inc", "Zeta Foods Limited", "Theta Corporation", "Iota Partners LLP",
           "Kappa Logistics Limited", "Lambda Software Inc", "Sigma Consulting Group Ltd", "Omega Retail Limited",
           "Alpha Beta Trading Ltd", "Acme Industries Inc"]

# 1. Lowest-idf tokens: the boilerplate.
tv = TfidfVectorizer().fit(records)
idf = sorted(zip(tv.idf_, tv.get_feature_names_out()))
print("lowest idf:", [(t, round(float(v), 3)) for v, t in idf[:6]])

# 2. The boilerplate failure, before and after stripping legal suffixes.
SUFFIX = r"\\b(limited|ltd|corporation|corp|inc|plc|llp|group|holdings)\\b\\.?"
def strip(s): return re.sub(r"\\s+", " ", re.sub(SUFFIX, "", s.lower())).strip()
def rank(query, docs, **kw):
    v = TfidfVectorizer(**kw).fit(docs); D = v.transform(docs); q = v.transform([query])
    s = (D @ q.T).toarray().ravel(); return sorted(zip(s, docs), reverse=True)[:3]
q = "Acme Corporation Limited"
others = [r for r in records if r != q]
print("\\nword TF-IDF, raw:      ", [(d, round(float(s), 3)) for s, d in rank(q, others)])
print("word TF-IDF, stripped: ", [(d, round(float(s), 3)) for s, d in rank(strip(q), [strip(r) for r in others])])

# 3. char_wb against char n-grams on a multi-word name with a typo.
for an in ("char_wb", "char"):
    top = rank("Acme Corprotion Limitd", others, analyzer=an, ngram_range=(3, 3))
    print(f"{an:7} 3-grams, typo query: {[(d, round(float(s), 3)) for s, d in top]}")

# 4. Inverted index over rare tokens: candidates per query.
index = collections.defaultdict(set)
df = collections.Counter(t for r in records for t in set(r.lower().split()))
rare = {t for t, c in df.items() if c <= 2}                      # tokens in at most two records
for i, r in enumerate(records):
    for t in r.lower().split():
        if t in rare: index[t].add(i)
for query in ("Acme Corp", "Beta Corporation Ltd", "Zeta Foods"):
    cands = set().union(*[index.get(t, set()) for t in query.lower().split()])
    print(f"query {query!r:24} -> {len(cands)} candidates of {len(records)}: {[records[i] for i in cands]}")

# 5. A true match with no shared characters.
print("\\n'IBM' vs 'International Business Machines' word TF-IDF:", round(float(rank("IBM", ["International Business Machines", "Acme Corp"])[0][0]), 3))
`,
        out: `lowest idf: [('limited', 1.827), ('acme', 2.386), ('corporation', 2.386), ('inc', 2.386), ('ltd', 2.386), ('beta', 2.674)]

word TF-IDF, raw:       [('Beta Corporation Limited', 0.606), ('Theta Corporation', 0.411), ('Acme Industries Inc', 0.355)]
word TF-IDF, stripped:  [('acme', 1.0), ('acme industries', 0.654), ('zeta foods', 0.0)]
char_wb 3-grams, typo query: [('Acme Corp Ltd', 0.644), ('Beta Corporation Limited', 0.506), ('Theta Corporation', 0.374)]
char    3-grams, typo query: [('Beta Corporation Limited', 0.576), ('Acme Corp Ltd', 0.561), ('Theta Corporation', 0.316)]
query 'Acme Corp'              -> 1 candidates of 15: ['Acme Corp Ltd']
query 'Beta Corporation Ltd'   -> 2 candidates of 15: ['Beta Corporation Limited', 'Alpha Beta Trading Ltd']
query 'Zeta Foods'             -> 1 candidates of 15: ['Zeta Foods Limited']

'IBM' vs 'International Business Machines' word TF-IDF: 0.0`,
        notes: [
          { t: "p", text: "The lowest-idf tokens are exactly the legal boilerplate ('limited', 'corporation', 'inc', 'ltd'). With them in place, 'Acme Corporation Limited' matched 'Beta Corporation Limited' first at 0.61, and the true match 'Acme Corp Ltd' did not reach the top three. After stripping suffixes, the true match scored 1.0. On short company names, stripping boilerplate is worth more than any weighting scheme." },
          { t: "p", text: "With a typo-ridden query, `char_wb` 3-grams found 'Acme Corp Ltd' first (0.64), while plain `char` 3-grams ranked 'Beta Corporation Limited' above it. `char_wb` builds n-grams within word boundaries, so 'Corporation' and 'Limited' contribute fewer cross-word fragments and the distinctive word counts for more." },
          { t: "p", text: "An inverted index over tokens that appear in at most two records returned one or two candidates per query out of 15, so scoring runs on a handful instead of the whole table. 'IBM' against 'International Business Machines' scores 0.0 on word TF-IDF, because there is no shared token. Abbreviations need an alias table. An embedding model may also help, but it must be tested, because it can equally match 'IBM' to any large technology company." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a different company ranked above an abbreviation",
      body: [
        { t: "p", text: "**Symptom.** A supplier matcher ranked 'Beta Corporation Limited' above 'Acme Corp Ltd' as the best match for 'Acme Corporation Limited'." },
        { t: "p", text: "**Mechanism.** Shared boilerplate words dominated the TF-IDF similarity, outweighing the one token that identified the business." },
        { t: "p", text: "**Fix.** Legal suffixes and boilerplate are normalised before vectorising, and matching is validated on known pairs." }
      ] }
  ],

  takeaways: [
    "TF-IDF down-weights tokens appearing in many records, which is exactly the right prior for matching — sharing 'Limited' is no evidence, sharing 'Beta' is strong evidence.",
    "Measured idf: 'limited' 1.1335 against 'beta' 2.3863, more than twice the weight.",
    "But matching 'Acme Corporation Limited', TF-IDF ranked 'Beta Corporation Limited' at 0.6615 above 'Acme Corp Ltd' at 0.4017.",
    "The cause is that 'Corporation Limited' is 20 of 24 characters — idf reduces common tokens' weight but does not eliminate it.",
    "'Gamma Industries Limited' correctly ranked last at 0.1416, so the metric is working as designed while producing the wrong answer.",
    "That distinction matters: it tells you to fix the input, not the metric.",
    "Stripping legal suffixes turns the failing example into 'Acme' against 'Beta', which ranks correctly and trivially.",
    "`char_wb` builds n-grams within word boundaries, combining typo tolerance with word structure.",
    "Sparsity is what makes TF-IDF scale — an inverted index on rare tokens turns the quadratic all-pairs problem into a sublinear lookup.",
    "Surface methods cannot connect 'IBM' to 'International Business Machines'; that needs an alias table or an embedding."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why did 'Beta Corporation Limited' outrank 'Acme Corp Ltd' when matching 'Acme Corporation Limited'?",
      options: ["A bug in the TF-IDF vectoriser", "Boilerplate n-grams dominate it", "Beta is alphabetically closer", "The idf used the wrong corpus"],
      answer: 1,
      why: "idf down-weights common tokens; it does not reduce them to zero. When the shared boilerplate is most of the string, what remains still swamps the single identifying token — while 'Acme Corp Ltd' shares only the 'Acme' n-grams and abbreviates everything else. The metric is working correctly and giving the wrong answer." },
    { stem: "'Gamma Industries Limited' ranked lowest at 0.1416. What does that tell you?",
      options: ["The metric is broken here", "Shared surface is not identity", "Gamma is a statistical outlier", "'Industries' has a high idf"],
      answer: 1,
      why: "It shares only 'Limited' where the others share 'Corporation Limited' too, so ranking it last is correct behaviour. Recognising that a metric can be functioning exactly as specified while producing a useless answer is what tells you to fix the input rather than swap the metric." },
    { stem: "What is the highest-return fix for the boilerplate problem?",
      options: ["Switch to dense embeddings", "Strip legal suffixes first", "Increase the n-gram size", "Use a higher threshold"],
      answer: 1,
      why: "A twenty-line substitution list removes the confounding signal rather than trying to weight around it, and it encodes domain knowledge no general metric contains. It is the same conclusion lesson 8.3 reached about punctuation: cheap normalisation beats metric sophistication, and it is inspectable and correctable." },
    { stem: "Why does TF-IDF remain the backbone of large-scale entity resolution?",
      options: ["It beats embeddings on accuracy", "Sparse vectors allow inverted indexes", "It requires no normalisation step", "It handles synonyms gracefully"],
      answer: 1,
      why: "Comparing a million records pairwise is about 5e11 comparisons. A sparse index retrieves only records sharing a rare token, which is exact and explains itself, where a dense embedding needs an approximate nearest-neighbour index and gives up exactness. It also needs no training and no labels." }
  ] },

  interview: { title: "Interview", sub: "Weighted matching", questions: [
    { level: "Core", q: "Why use TF-IDF for record matching rather than plain Jaccard?",
      strong: "Because tokens are not equally informative — sharing 'Limited' is nearly no evidence.",
      answer: [{ t: "p", text: "Because Jaccard treats every token as equally informative and in real record data that's badly wrong. Legal suffixes like Limited and Inc, street types like Road and Street, honorifics — these appear in a large fraction of records and carry almost no identifying information, while an unusual company name or surname is nearly decisive. TF-IDF encodes exactly that: down-weight tokens appearing in many records, up-weight rare ones. I measured it on a small corpus of company names and 'limited' came out at idf 1.1335 while 'beta' got 2.3863, more than twice the weight. It's the same contrastive-statistic idea as idf in retrieval or PMI in collocation finding — separating what a record is about from how much boilerplate it contains. The other practical reason is scale. TF-IDF vectors are sparse, so you can build an inverted index from token to records and retrieve only candidates sharing a rare token. That turns an all-pairs problem — about 5 times 10 to the 11 comparisons for a million records — into a sublinear lookup that's exact and explainable, which is why it's still the backbone of large-scale entity resolution even with dense embeddings available." }] },
    { level: "Senior", q: "Your company-name matcher ranks different companies above abbreviations of the same one. What is happening?",
      strong: "Shared boilerplate dominates; the fix is normalisation, not a better metric.",
      answer: [{ t: "p", text: "The shared boilerplate is outweighing the identifying token. I reproduced this exactly: matching 'Acme Corporation Limited', TF-IDF over character n-grams ranked 'Beta Corporation Limited' at 0.6615 and 'Acme Corp Ltd' at 0.4017 — a different company above an abbreviation of the same one. The cause is that 'Corporation Limited' is 20 of the 24 characters, so its n-grams dominate the vector, and idf reduces common tokens' weight without eliminating it. Meanwhile 'Acme Corp Ltd' shares only the 'Acme' n-grams and abbreviates everything else, so it has less surface overlap despite being the same business. The important diagnostic point is that the metric was working exactly as specified — it ordered by shared surface content, and 'Gamma Industries Limited', which shares only 'Limited', correctly ranked last. A metric functioning correctly while producing the wrong answer tells you to fix the input, not swap the metric. So: strip or standardise legal suffixes before matching, which turns this comparison into 'Acme' against 'Beta' and makes it trivial. Map abbreviations — Corp to Corporation, St to Street. And ideally compare the name and the legal form as separate fields with separate thresholds rather than concatenating them. Twenty lines of substitution rules will beat any metric upgrade here." }] },
    { level: "Senior", q: "When would you use embeddings instead of TF-IDF for matching?",
      strong: "Only when true matches share no characters — and prefer an alias table where you can.",
      answer: [{ t: "p", text: "The dividing question is whether your true matches share characters at the surface. Typos, abbreviations, reorderings and punctuation differences all do, and TF-IDF over character n-grams handles them while staying deterministic, inspectable and exactly indexable. So for the bulk of record matching I'd stay there. Embeddings earn their place where there's no surface overlap at all: 'IBM' and 'International Business Machines', or a company name transliterated between scripts, or a product described in two different vocabularies. No surface method will ever connect those, because there's nothing to connect. But I'd reach for an alias table first for the entities I actually care about, because a curated lookup outperforms an embedding on exactly the cases that matter and it's auditable — when it's wrong you can see why and fix that row. The embedding is for the long tail you can't enumerate. And I'd be clear about what embeddings cost: you need an ANN index, so retrieval becomes approximate; you need a model, ideally domain-tuned, since general sentence encoders are mediocre on entity names; and when a particular pair scores oddly you can't explain it, which matters a great deal if merging two records has legal or privacy consequences. In practice the strongest systems use TF-IDF for candidate generation and add embedding similarity as one feature among several in the scoring model." }] }
  ] }
});
