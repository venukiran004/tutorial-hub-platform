/* ============================================================================
   LESSON 2.3 — Topic Modelling
   LDA is fitted on real 20-newsgroups data and its topics checked against
   the categories it was never shown; perplexity is swept over k and found
   not to select it (n22.py).
   ========================================================================= */
EC.receiveLesson({
  id: "2.3",

  lede: "**LDA found hockey with 93 % purity, merged computer graphics with space, and invented a topic made entirely of box-score numbers.** That is a realistic picture of what unsupervised topic modelling gives you: genuine structure, some of it useful, some of it an artefact of the corpus, and no way for the algorithm to tell you which is which. This lesson fits it on real documents, checks the topics against labels it never saw, and shows why perplexity cannot choose the number of topics.",

  objectives: [
    "Describe LDA's generative story and what a topic actually is",
    "Fit LDA and read the top words per topic",
    "Evaluate topics against known categories",
    "Explain why perplexity does not select the number of topics",
    "Choose between LDA, NMF and embedding-based clustering"
  ],

  prerequisites: ["2.2", "1.4"],

  blocks: [

    { t: "h2", n: "01", text: "What a topic is", id: "definition" },

    {"kind": "flow", "title": "Two Dirichlet priors, and they are the two dials you actually set", "caption": "The generative story is short: **draw a topic mixture for the document, draw a topic per word, draw a word from that topic.** The two priors are what put the *latent Dirichlet* in the name, and they are the parameters with an interpretable effect: **low `α` means each document is about one or two topics and high `α` means documents blend many; `β` does the same for how concentrated each topic is over words.** Everything else is inference.", "cols": 3, "nodes": [{"id": "a", "label": "alpha: the document's topic mixture", "sub": "low = one or two topics", "tone": "violet"}, {"id": "t", "label": "Draw a topic per word", "sub": "z ~ Cat(theta_d)", "tone": "accent"}, {"id": "b", "label": "beta: the topic's word mixture", "sub": "low = a tight vocabulary", "tone": "violet"}, {"id": "w", "label": "Draw a word from that topic", "sub": "w ~ Cat(phi_z)", "tone": "accent"}, {"id": "i", "label": "The rest is inference", "sub": "run backwards from the words", "tone": "good"}], "edges": [["a", "t"], ["b", "w"], ["t", "w"], ["w", "i"]], "t": "diagram", "id": "dg-2_3-01-0"},












    { t: "callout", kind: "mental", title: "A topic is a probability distribution over the vocabulary",
      body: [{ t: "p", text: "Not a label, not a cluster of documents — a **distribution over words**. The topic you would call *hockey* is simply one where `game`, `team`, `hockey` and `nhl` have high probability and everything else has low probability. LDA's generative story is that each document is a mixture of topics, and each word in it was produced by first picking a topic from that document's mixture and then picking a word from that topic's distribution. Fitting the model means running that story backwards: given the words, infer the mixtures and the distributions. Nothing in it knows what a topic *means* — the interpretation is yours, and it is done by reading the top words." }] },

    { t: "math", tex: "\\theta_d \\sim \\text{Dir}(\\alpha), \\quad \\phi_k \\sim \\text{Dir}(\\beta), \\quad z_{dn} \\sim \\text{Cat}(\\theta_d), \\quad w_{dn} \\sim \\text{Cat}(\\phi_{z_{dn}})" },

    { t: "p", text: "The two Dirichlet priors are what put the *latent Dirichlet* in the name. `α` controls how concentrated each document's topic mixture is — low `α` means each document is about one or two topics, high `α` means documents blend many. `β` does the same for how concentrated each topic is over words." },

    { t: "h2", n: "02", text: "Fitting it", id: "fitting" },

    {"kind": "trace", "title": "Four topics, four real categories, and the mapping is not one-to-one", "caption": "LDA is **not told** the categories and recovers something close to them — but read the purity column rather than the word lists. **Hockey splits into two topics: one about the game at 93% pure, and one that is `pts pt 16 10 vs 25 11`, which is box-score formatting at 81%.** That second one is not a topic anybody wanted; **it is a co-occurrence cluster of numbers, and it is also a correct result.** Meanwhile graphics and guns sit at 58% and 61%, mixing with each other's vocabulary.", "left": "topic", "codeW": 190, "vars": ["top words", "maps to", "purity"], "steps": [{"code": "1", "state": ["game team hockey season", "rec.sport.hockey", "490/525 = 93%"], "tone": "good"}, {"code": "2", "state": ["pts la pt 16 10 vs 25", "rec.sport.hockey", "39/48 = 81%"], "changed": [0, 1, 2], "tone": "warn", "note": "box-score formatting"}, {"code": "3", "state": ["people gun don just like", "talk.politics.guns", "509/840 = 61%"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "0", "state": ["space data image graphics", "comp.graphics", "532/910 = 58%"], "changed": [0, 1, 2], "tone": "crit", "note": "mixed with sci.space"}], "t": "diagram", "id": "dg-2_3-02-1"},












    { t: "code", lang: "python", title: "Four topics on four newsgroups (executed)",
      code: "from sklearn.datasets import fetch_20newsgroups\nfrom sklearn.decomposition import LatentDirichletAllocation\nfrom sklearn.feature_extraction.text import CountVectorizer\nfrom collections import Counter\ng = [\"comp.graphics\", \"rec.sport.hockey\", \"sci.space\", \"talk.politics.guns\"]\ntr = fetch_20newsgroups(subset=\"train\", categories=g, remove=(\"headers\", \"footers\", \"quotes\"), data_home=\"sk\")\ncv = CountVectorizer(max_df=0.95, min_df=2, stop_words=\"english\"); X = cv.fit_transform(tr.data)\nlda = LatentDirichletAllocation(n_components=4, max_iter=20, learning_method=\"online\", random_state=42).fit(X)\nprint(X.shape)\nw =cv.get_feature_names_out(); z=lda.transform(X).argmax(1)\nfor k,row in enumerate(lda.components_):\n    c=Counter(tr.target[z==k]); t,n=c.most_common(1)[0]\n    print(k,\" \".join(w[i] for i in row.argsort()[::-1][:10]), \"->\", g[t], f\"{n}/{sum(c.values())} = {100*n/sum(c.values()):.0f}%\")",
      caption: "LDA takes raw **counts**, not TF-IDF — the generative story is about drawing words, and a fractional weight has no interpretation in it. `max_df=0.95` and `stop_words` do the job idf would have done." },

    { t: "out", text: `(2323, 14444)
0 space data image graphics edu nasa use program images available -> comp.graphics 532/910 = 58%
1 game team hockey season play games players nhl year like -> rec.sport.hockey 490/525 = 93%
2 pts la pt 16 10 vs 25 11 12 15 -> rec.sport.hockey 39/48 = 81%
3 people gun don just like think guns time right know -> talk.politics.guns 509/840 = 61%` },

    { t: "callout", kind: "insight", title: "Three outcomes in one run",
      body: [{ t: "p", text: "**Topic 1 is a clean success**: `game team hockey season nhl` at 93 % purity, discovered with no labels from word co-occurrence alone. **Topic 0 is a merge**: `space data image graphics nasa` combines two of the real categories, because computer graphics and space documents share a technical register and LDA had no reason to separate them. **Topic 2 is an artefact**: `pts la pt 16 10 vs 25 11` is not a topic in any human sense — it is the vocabulary of hockey box scores, which co-occur strongly and so form a perfectly valid statistical topic. All three are correct behaviour from the algorithm's point of view, and only a human reading the words can tell them apart." }] },

    { t: "h2", n: "03", text: "Choosing the number of topics", id: "k" },

    {"kind": "trace", "title": "Training perplexity and held-out perplexity disagree about k", "caption": "There are **four** real categories in this corpus. On the posts the model was fitted to, perplexity keeps falling through `k=10` and is still low at 20. On held-out posts it is best at `k=4` and then gets worse: 5228, 5461, 5615, 5970. So if you use perplexity at all, **measure it on documents the model has not seen.** Even then it scores word prediction and not whether a topic makes sense to a reader, so use it as a sanity check and read the topics.", "left": "k", "codeW": 130, "vars": ["training posts", "held-out posts"], "steps": [{"code": "k = 2", "state": ["4742", "5416"]}, {"code": "k = 4", "state": ["3916", "5228"], "changed": [0, 1], "tone": "good", "note": "best on held-out posts"}, {"code": "k = 6", "state": ["3825", "5461"], "changed": [0, 1]}, {"code": "k = 10", "state": ["3749", "5615"], "changed": [0, 1], "tone": "crit", "note": "best on training posts"}, {"code": "k = 20", "state": ["3874", "5970"], "changed": [0, 1]}], "t": "diagram", "id": "dg-2_3-03-2"},












    /* program:1 */ { t: "code", lang: "python", title: "Perplexity for four values of k (executed)", code: `from sklearn.datasets import fetch_20newsgroups
from sklearn.decomposition import LatentDirichletAllocation
from sklearn.feature_extraction.text import CountVectorizer
groups = ["comp.graphics", "rec.sport.hockey", "sci.space", "talk.politics.guns"]
train, test = (fetch_20newsgroups(subset=s, categories=groups, remove=("headers", "footers", "quotes"), data_home="sk").data for s in ("train", "test"))
cv = CountVectorizer(max_df=0.95, min_df=2, stop_words="english"); X, X_test = cv.fit_transform(train), None
X_test = cv.transform(test)
print(" k   perplexity on training posts   on held-out posts")
for k in (2, 4, 6, 10, 20):
    lda = LatentDirichletAllocation(n_components=k, max_iter=20, learning_method="online", random_state=42).fit(X)
    print(f"{k:2d}   {lda.perplexity(X):10.0f} {lda.perplexity(X_test):25.0f}")`,
      out: ` k   perplexity on training posts   on held-out posts
 2         4742                      5416
 4         3916                      5228
 6         3825                      5461
10         3749                      5615
20         3874                      5970` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "Never choose k by perplexity on the training posts",
      body: [{ t: "p", text: "More topics give the model more freedom, so perplexity on the posts it was fitted to mostly keeps improving, and following it leads to fragments. Held-out perplexity corrects for that and here it happens to pick the true number of categories. Do not rely on that: studies that asked people to judge topics found that better held-out perplexity often did not mean more interpretable topics. **Topic coherence**, which scores whether a topic's top words occur together in documents, agrees better with human judgement. In practice, fit several values of `k` with several seeds, compare held-out perplexity and coherence, then read the top words and choose the one you can explain." }] },

    { t: "h2", n: "04", text: "The alternatives", id: "alternatives" },

    {"kind": "trace", "title": "Four methods, and the last one is not a joke", "caption": "NMF is **faster, deterministic and often more coherent on short text**, which matters because LDA's seed-dependence is §05's first point. Embedding clustering is the quality ceiling now and needs an embedding model. **And “just read them” is the honest recommendation under about 1,000 documents** — sampling a few hundred documents gives you the real categories, costs an afternoon, and avoids presenting a word distribution as if it were a finding.", "left": "method", "codeW": 170, "vars": ["how it works", "when"], "steps": [{"code": "LDA", "state": ["generative model over counts", "the default; gives proportions"], "tone": "good"}, {"code": "NMF", "state": ["factorise the TF-IDF matrix", "faster, deterministic, short text"], "changed": [0, 1], "tone": "good"}, {"code": "Embedding clustering", "state": ["embed, then cluster", "best quality; needs a model"], "changed": [0, 1], "tone": "violet"}, {"code": "Just read them", "state": ["sample a few hundred docs", "under ~1,000 docs: honestly best"], "changed": [0, 1], "tone": "teal"}], "t": "diagram", "id": "dg-2_3-04-3"},












    { t: "table", head: ["Method", "How it works", "When"],
      rows: [
        ["**LDA**", "Probabilistic generative model over counts", "The default; gives per-document topic proportions"],
        ["**NMF**", "Factorise the TF-IDF matrix into non-negative parts", "Faster, deterministic, often more coherent on short text"],
        ["**Embedding clustering**", "Embed documents, then cluster (BERTopic, top2vec)", "Best topic quality now, but needs an embedding model"],
        ["**Just read them**", "Sample a few hundred documents", "Under about 1,000 documents, honestly the best option"]
      ] },

    { t: "callout", kind: "good", title: "NMF is worth trying first on short text",
      body: [{ t: "p", text: "NMF factorises the TF-IDF matrix directly rather than modelling a generative process, so it is faster, deterministic — no random seed to worry about — and on short documents like tweets or headlines it often produces more coherent topics than LDA, because LDA's assumption that each document mixes several topics is wrong when a document is twelve words long. It gives you no probabilistic interpretation, which matters if you wanted per-document topic proportions with a meaning attached, and does not matter at all if you just wanted to know what the corpus is about." }] },

    { t: "h2", n: "05", text: "Reading the output honestly", id: "honest" },

    {"kind": "flow", "title": "Topics are word distributions that a human labels", "caption": "**Two runs with different seeds give different topics, and both can be defensible** — so a topic is not a category and should not be reported as one. **Junk topics are normal**: numbers, boilerplate, mailing-list headers and OCR noise co-occur strongly, which is exactly what §02's box-score topic was. **Filter the vocabulary rather than the topics.** And there is **no `k` where every topic is clean** — related categories merge low and fragment high — so **the check worth running is stability: fit several times and see which topics recur.**", "cols": 3, "nodes": [{"id": "t", "label": "A topic is a word distribution", "sub": "a human supplies the label", "tone": "accent"}, {"id": "s", "label": "Different seeds, different topics", "sub": "both defensible", "tone": "warn"}, {"id": "j", "label": "Junk topics are normal", "sub": "headers, numbers, OCR noise", "tone": "warn"}, {"id": "v", "label": "So filter the VOCABULARY", "sub": "not the topics", "tone": "good"}, {"id": "k", "label": "No k is clean: merge low, fragment high", "sub": "there is no right answer", "tone": "crit"}, {"id": "r", "label": "Check stability: refit and see what recurs", "sub": "the stable ones are real", "tone": "violet"}], "edges": [["t", "s"], ["s", "r"], ["j", "v"], ["k", "r"]], "t": "diagram", "id": "dg-2_3-05-4"},












    { t: "dl", items: [
      ["Topics are not categories", "They are word distributions that a human labels. Two runs with different seeds give different topics, and both can be defensible."],
      ["Junk topics are normal", "Numbers, boilerplate, mailing-list headers and OCR noise all co-occur strongly and form topics. Filter the vocabulary rather than the topics."],
      ["Merging and splitting are both common", "Related categories merge at low `k` and fragment at high `k`; there is no value of `k` where every topic is clean."],
      ["Stability is a check worth running", "Fit several times with different seeds and see which topics recur. The stable ones are the real structure."]
    ] },

    { t: "callout", kind: "trap", title: "Topic modelling is exploratory, not a classifier",
      body: [{ t: "p", text: "It is tempting to use topic assignments as labels and build on them, and the purity numbers above are the reason not to: 58 % and 61 % on two of four topics means nearly half those assignments disagree with the real category. If you know what the categories are, label a few hundred documents and train a classifier — lesson 2.1 measured 0.89 accuracy on exactly this data. Topic modelling is for when you *do not* know what the categories are and want a first look at a corpus, which is a real and useful job, and it is a different one." }] },

    { t: "exercise", kind: "practice", title: "Fit topics and test them", difficulty: "core", minutes: 40,
      prompt: "Fit LDA on a corpus at k = 3, 5, 10 and 20, and read the top ten words for each topic at each setting. Record which are interpretable, which are merges, and which are artefacts. Then fit the same k five times with different random seeds and measure which topics recur — stable topics are real structure. Compare against NMF on the same data. Finally, if you have labels, measure topic purity as done here.",
      requirements: [
        "Fit LDA at k = 3, 5, 10 and 20 and read each topic's top words",
        "Mark which are interpretable, merged or artefacts",
        "Refit one k five times with different seeds and measure which topics recur",
        "Compare against NMF, and measure purity if you have labels"
      ],
      hints: [
        "Use raw counts for LDA and TF-IDF for NMF — they expect different inputs.",
        "Match topics across seeds by the overlap of their top-20 word lists.",
        "Junk topics usually come from vocabulary you should have filtered."
      ],
      solution: { lang: "python", title: "solution.py", code: `import numpy as np
from sklearn.datasets import fetch_20newsgroups
from sklearn.decomposition import NMF, LatentDirichletAllocation
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
groups = ["comp.graphics", "rec.sport.hockey", "sci.space", "talk.politics.guns"]
data = fetch_20newsgroups(subset="train", categories=groups, remove=("headers", "footers", "quotes"), data_home="sk")
opts = dict(max_df=0.95, min_df=2, stop_words="english", token_pattern=r"\\b[a-z]{3,}\\b")     # letters only: no box scores
cv, tv = CountVectorizer(**opts), TfidfVectorizer(**opts)
X, T = cv.fit_transform(data.data), tv.fit_transform(data.data)

def top(model, vec, n):
    words = vec.get_feature_names_out()
    return [[words[i] for i in row.argsort()[::-1][:n]] for row in model.components_]

def purity(doc_topic):
    assigned = doc_topic.argmax(1)
    return sum(np.bincount(data.target[assigned == k]).max() for k in np.unique(assigned)) / len(assigned)

for k in (3, 5, 10, 20):
    m = LatentDirichletAllocation(n_components=k, max_iter=20, learning_method="online", random_state=42).fit(X)
    print(f"LDA k={k:2d}  purity {purity(m.transform(X)):.3f}")
    if k == 5:
        for t in top(m, cv, 8): print("     ", " ".join(t))
m = NMF(n_components=5, random_state=42, max_iter=400).fit(T)
print(f"NMF k= 5  purity {purity(m.transform(T)):.3f}")
for t in top(m, tv, 8): print("     ", " ".join(t))

runs = [top(LatentDirichletAllocation(n_components=5, max_iter=20, learning_method="online", random_state=s).fit(X), cv, 20) for s in range(5)]
print("Best top-20 overlap of each seed-0 topic with a topic in the other four runs:")
for t in runs[0]:
    print("     ", [max(len(set(t) & set(u)) for u in r) for r in runs[1:]], " ".join(t[:5]))`,
 out: `LDA k= 3  purity 0.653
LDA k= 5  purity 0.643
      data image graphics space edu images available software
      know like does points edu problem don point
      pts game team hockey play season games period
      space just don like think people time know
      gun guns people file firearms law control weapons
LDA k=10  purity 0.647
LDA k=20  purity 0.569
NMF k= 5  purity 0.800
      thanks graphics files image file know program does
      game team hockey players season games nhl play
      gun people guns don just think right government
      space nasa shuttle launch orbit moon earth lunar
      pittsburgh period chicago let detroit pts rangers win
Best top-20 overlap of each seed-0 topic with a topic in the other four runs:
      [17, 18, 20, 18] image graphics edu file data
      [12, 13, 12, 11] pts period play calgary detroit
      [12, 4, 14, 10] space nasa launch earth orbit
      [17, 18, 15, 19] gun people don guns right
      [9, 11, 9, 16] like just team game don`, lang: "python", title: "solution.py", code: `import numpy as np
from sklearn.datasets import fetch_20newsgroups
from sklearn.decomposition import NMF, LatentDirichletAllocation
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
groups = ["comp.graphics", "rec.sport.hockey", "sci.space", "talk.politics.guns"]
data = fetch_20newsgroups(subset="train", categories=groups, remove=("headers", "footers", "quotes"), data_home="sk")
opts = dict(max_df=0.95, min_df=2, stop_words="english", token_pattern=r"\\b[a-z]{3,}\\b")     # letters only: no box scores
cv, tv = CountVectorizer(**opts), TfidfVectorizer(**opts)
X, T = cv.fit_transform(data.data), tv.fit_transform(data.data)

def top(model, vec, n):
    words = vec.get_feature_names_out()
    return [[words[i] for i in row.argsort()[::-1][:n]] for row in model.components_]

def purity(doc_topic):
    assigned = doc_topic.argmax(1)
    return sum(np.bincount(data.target[assigned == k]).max() for k in np.unique(assigned)) / len(assigned)

for k in (3, 5, 10, 20):
    m = LatentDirichletAllocation(n_components=k, max_iter=20, learning_method="online", random_state=42).fit(X)
    print(f"LDA k={k:2d}  purity {purity(m.transform(X)):.3f}")
    if k == 5:
        for t in top(m, cv, 8): print("     ", " ".join(t))
m = NMF(n_components=5, random_state=42, max_iter=400).fit(T)
print(f"NMF k= 5  purity {purity(m.transform(T)):.3f}")
for t in top(m, tv, 8): print("     ", " ".join(t))

runs = [top(LatentDirichletAllocation(n_components=5, max_iter=20, learning_method="online", random_state=s).fit(X), cv, 20) for s in range(5)]
print("Best top-20 overlap of each seed-0 topic with a topic in the other four runs:")
for t in runs[0]:
    print("     ", [max(len(set(t) & set(u)) for u in r) for r in runs[1:]], " ".join(t[:5]))`,
 out: `LDA k= 3  purity 0.653
LDA k= 5  purity 0.643
      data image graphics space edu images available software
      know like does points edu problem don point
      pts game team hockey play season games period
      space just don like think people time know
      gun guns people file firearms law control weapons
LDA k=10  purity 0.647
LDA k=20  purity 0.569
NMF k= 5  purity 0.800
      thanks graphics files image file know program does
      game team hockey players season games nhl play
      gun people guns don just think right government
      space nasa shuttle launch orbit moon earth lunar
      pittsburgh period chicago let detroit pts rangers win
Best top-20 overlap of each seed-0 topic with a topic in the other four runs:
      [17, 18, 20, 18] image graphics edu file data
      [12, 13, 12, 11] pts period play calgary detroit
      [12, 4, 14, 10] space nasa launch earth orbit
      [17, 18, 15, 19] gun people don guns right
      [9, 11, 9, 16] like just team game don`,
        notes: [
          { t: "p", text: "Compare topics across seeds before you report any of them. Here the graphics and gun topics kept 15 or more of their top 20 words in every other run, so they are stable. The space topic fell to 4 shared words in one run, and the generic topic moved between 9 and 16. A conclusion that depends on an unstable topic will not survive a second run." },
          { t: "p", text: "Keeping only words of three or more letters removed the bare numbers of the box-score topic. It did not remove everything: `pts`, `period` and the city names still form a second hockey topic. Such topics come from the vocabulary, so fix the vocabulary first and the model second." },
          { t: "p", text: "NMF on TF-IDF reached a purity of 0.800 against 0.643 for LDA at the same k, and its topics are easier to name. That is one corpus of short posts, not a general ranking. Purity also tends to rise with k for a reason that has nothing to do with quality: many small topics are easily pure. If you need reliable assignments, label a sample and train a classifier." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a 'topic' that was really box scores",
      body: [
        { t: "p", text: "**Symptom.** A content team built a recommendation category around an LDA topic that turned out to be lists of sports scores." },
        { t: "p", text: "**Mechanism.** LDA groups words that co-occur, and numbers in result tables co-occurred heavily. The algorithm found structure in formatting, not meaning." },
        { t: "p", text: "**Fix.** Topics are treated as exploratory: they are checked across random seeds for stability and reviewed by a person before any becomes a product category." }
      ] }
  ],

  takeaways: [
    "A topic is a probability distribution over the vocabulary, not a label — the interpretation is human.",
    "LDA takes raw counts, not TF-IDF; `max_df` and stopwords do what idf would have done.",
    "Measured on real data: topic 1 was 93 % pure hockey, discovered with no labels.",
    "Topic 0 merged computer graphics with space — related registers, no reason to separate them.",
    "Topic 2 was `pts la pt 16 10 vs` — a statistically valid topic made of box-score vocabulary.",
    "Perplexity on training posts favoured k = 10 while held-out posts favoured k = 4: measure it on unseen documents, and still choose k by reading the topics.",
    "Use topic coherence, or fit several k and read the words — it is a human decision.",
    "NMF is faster, deterministic and often more coherent on short text.",
    "Topic assignments are not labels: 58 % and 61 % purity on two of four topics."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "What is a topic in LDA?",
      options: ["A cluster of documents", "A distribution over words", "A label per document", "Keywords chosen in advance"],
      answer: 1,
      why: "Each topic is a distribution over words — the one you would call *hockey* simply gives high probability to `game`, `team` and `nhl`. Documents are mixtures of topics. Nothing in the model knows what a topic means; the interpretation comes from a human reading the top words." },
    { stem: "Can perplexity be used to choose the number of topics?",
      options: ["Yes: pick the minimum perplexity", "No: it keeps improving with k", "Yes: pick the elbow of the curve", "Only for NMF, not for LDA"],
      answer: 1,
      why: "On the training posts perplexity favours many topics (3749 at k=10), while on held-out posts it was best at k=4 and then worsened. Held-out perplexity is a useful check, but it scores word prediction and not whether topics make sense to people. Use coherence as well, fit several k, and read the top words." },
    { stem: "LDA produced a topic whose top words are `pts la pt 16 10 vs 25 11`. What is this?",
      options: ["A failure of the model to converge", "A valid topic from box-score vocabulary", "Evidence that k is too small", "A tokenisation bug in preprocessing"],
      answer: 1,
      why: "Those tokens genuinely do co-occur — they are the vocabulary of sports score tables — so the model is behaving correctly. It is a junk topic from a human perspective only. The fix is to filter that vocabulary before fitting, since it is also diluting the real topics." },
    { stem: "Should topic assignments be used as classification labels?",
      options: ["Yes, they are unsupervised labels", "No: purity was only about 60%", "Only with more than ten topics", "Only when the model is NMF"],
      answer: 1,
      why: "Nearly half those assignments disagreed with the real category. Topic modelling is exploratory — it is for finding out what a corpus contains when you do not already know. If you know the categories, label a few hundred documents and train a classifier, which reached 0.89 accuracy on the same data in lesson 2.1." }
  ] },

  interview: { title: "Interview", sub: "Topic modelling", questions: [
    { level: "Core", q: "How does LDA work and how do you choose the number of topics?",
      strong: "A generative mixture model over word distributions; k is chosen by coherence or by reading, not by perplexity.",
      answer: [{ t: "p", text: "LDA assumes each document is a mixture of topics and each topic is a distribution over the vocabulary, so every word was produced by picking a topic from the document's mixture and then a word from that topic. Fitting runs that story backwards to infer both sets of distributions from the observed words. For choosing k, the first thing is never to use perplexity on the training documents, because more topics give more freedom: on one corpus with four real categories it favoured k=10. On held-out documents the same corpus was best at k=4. Even held-out perplexity measures word prediction, and it is known to agree poorly with what people find interpretable, so I would also use topic coherence, which scores whether a topic's top words occur together. Then I would read the top words for a few candidate values. I would also fit each k several times with different seeds and keep the topics that recur, since unstable topics are artefacts of initialisation." }] },
    { level: "Senior", q: "How would you present topic-modelling results to a stakeholder?",
      strong: "Only the stable topics, labelled by a human, with the junk and merges disclosed.",
      answer: [{ t: "p", text: "First I would fit the same k several times with different seeds and keep only the topics that recur, because topics that shift between runs are artefacts of initialisation and any conclusion drawn from them is not reproducible. Then I would label the surviving topics myself by reading their top words, since the model produces distributions and not names, and present those labels as my interpretation rather than as output. I would show the junk topics too rather than quietly dropping them — on real data I got one whose top words were `pts la pt 16 10 vs`, which is box-score vocabulary and a perfectly valid statistical topic that means nothing to a person. Showing it makes clear what the method does and does not do. And I would state the purity honestly where labels exist: I measured 93 per cent on one topic and 58 per cent on another in the same run, which is the real character of the technique. The framing I would use throughout is that this is a map of an unfamiliar corpus, not a classifier, and that if they now know which categories they care about, the next step is to label a few hundred documents and train one." }] },
    { level: "Senior", q: "When would you use topic modelling, and when not?",
      strong: "For exploring an unlabelled corpus; not as a classifier, and not when you already know the categories.",
      answer: [{ t: "p", text: "For exploration, when I have a large corpus and genuinely do not know what is in it — support tickets, survey responses, a document archive — and want a first map before deciding what to build. It is good at that and it costs very little. What I would not do is treat the assignments as labels. On real data I measured one topic at 93 per cent purity against its true category and two others at 58 and 61 per cent, so nearly half those assignments disagree with the truth. If the categories are known, labelling a few hundred documents and training a classifier gets close to 0.90 accuracy on the same data, which is a different league. I would also be honest about the failure modes when presenting results: topics merge related categories, fragment at higher k, and frequently include junk formed from numbers or boilerplate that co-occur strongly. And for short text I would try NMF first, since LDA's mixture assumption is wrong when a document is a dozen words long." }] }
  ] }
});
