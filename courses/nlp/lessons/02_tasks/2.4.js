/* ============================================================================
   LESSON 2.4 — Text Similarity and Semantic Search
   ========================================================================= */
EC.receiveLesson({
  id: "2.4",

  lede: "**\"I need a car\" and \"I need an automobile\" share almost no words and mean the same thing; \"the bank raised rates\" and \"the river bank was muddy\" share a word and mean different things.** Lexical overlap is neither necessary nor sufficient for similarity, and this lesson measures exactly that — TF-IDF cosine against a real sentence encoder on the same four pairs, where the encoder scores the paraphrase at **0.910** and the ambiguous pair at 0.335.",

  objectives: [
    "Compute lexical similarity with cosine, Jaccard and edit distance",
    "Measure where lexical methods fail on meaning",
    "Use a sentence encoder for semantic similarity",
    "Explain why an approximate index is needed at scale",
    "Choose between bi-encoder and cross-encoder"
  ],

  prerequisites: ["2.3", "1.6"],

  blocks: [

    { t: "h2", n: "01", text: "Lexical similarity", id: "lexical" },

    {"kind": "trace", "title": "Two sentences that share one word score 0.224", "caption": "`I love machine learning` and `I enjoy deep learning` share one feature, `learning`, and score **0.224**. The word `I` does not count, because `TfidfVectorizer` **drops single-character tokens by default**. So a similarity number is a property of the vectoriser's settings as much as of the text. **Two documents that share no features score exactly 0, whatever they mean.**", "left": "pair", "codeW": 220, "vars": ["tf-idf cosine", "why"], "steps": [{"code": "'I love machine learning' / 'I enjoy deep learning'", "state": ["0.224", "share only 'learning'"], "tone": "warn"}, {"code": "...because 'I' is not a feature", "state": ["-", "single characters are dropped"], "changed": [1], "tone": "accent"}, {"code": "either / 'The weather is sunny'", "state": ["0.000", "no shared words at all"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-2_4-01-0"},












    /* program:1 */ { t: "code", lang: "python", title: "Cosine similarity on TF-IDF (executed)", code: `from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
docs = ["I love machine learning", "I enjoy deep learning", "The weather is sunny"]
tfidf = TfidfVectorizer().fit(docs)
print("features:", list(tfidf.get_feature_names_out()))
print(cosine_similarity(tfidf.transform(docs)).round(3))`,
      out: `features: ['deep', 'enjoy', 'is', 'learning', 'love', 'machine', 'sunny', 'the', 'weather']
[[1.    0.224 0.   ]
 [0.224 1.    0.   ]
 [0.    0.    1.   ]]` } /* end program:1 */,

    { t: "p", text: "The middle value is **0.224**. `TfidfVectorizer` drops single-character tokens by default, so `I` is not a feature and the first two documents share only `learning`. Documents 0 and 1 are related, and document 2 is unrelated: that is the pattern to look for." },

    { t: "table", head: ["Measure", "What it compares", "Range"],
      rows: [
        ["**Cosine on TF-IDF**", "Weighted word-vector angle", "0 to 1 for non-negative vectors"],
        ["**Jaccard**", "Set overlap: `|A∩B| / |A∪B|`", "0 to 1"],
        ["**Levenshtein**", "Character edits to turn one into the other", "0 to max length"]
      ] },

    /* program:2 */ { t: "code", lang: "python", title: "Edit distance (executed)", code: `def levenshtein(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        previous, row = row, [i]
        for j, y in enumerate(b, 1):
            row.append(min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (x != y)))
    return row[-1]
from rapidfuzz import fuzz
d = levenshtein("kitten", "sitting")
print(f"distance {d};  1 - {d}/7 = {1 - d / 7:.3f};  rapidfuzz's ratio() = {fuzz.ratio('kitten', 'sitting') / 100:.3f}")`,
      out: `distance 3;  1 - 3/7 = 0.571;  rapidfuzz's ratio() = 0.615` } /* end program:2 */,

    { t: "callout", kind: "note", title: "There is more than one way to normalise an edit distance",
      body: [{ t: "p", text: "The raw distance of 3 is unambiguous and matches the hand count. The *ratio* is not: dividing by the longer string gives 0.571, while `python-Levenshtein`'s `.ratio()` computes `(total_length − distance) / total_length` using a slightly different alignment cost and returns 0.615. Neither is wrong; they are different conventions. If you are comparing similarity scores across systems or setting a threshold, check which one you are getting — a threshold tuned on one is not valid for the other. Lesson 8.1 works the edit-distance table out in full." }] },

    { t: "h2", n: "02", text: "Where lexical similarity breaks", id: "failure" },

    {"kind": "trace", "title": "Two genuine paraphrases score below a pair that only shares words", "caption": "**Two ways of asking how to learn machine learning score 0.122, and two ways of praising a film score 0.295.** *The bank raised rates* against *the river bank was muddy* scores **0.311**, because it shares `the` and `bank`. The one paraphrase that scores higher, 0.327, does so because it repeats `need`. **The score follows shared words and not shared meaning.**", "left": "pair", "codeW": 210, "vars": ["tf-idf cosine", "truth"], "steps": [{"code": "learn ML / study ML", "state": ["0.122", "a paraphrase"], "tone": "crit"}, {"code": "film excellent / movie superb", "state": ["0.295", "a paraphrase"], "changed": [0], "tone": "crit"}, {"code": "a car / an automobile", "state": ["0.327", "a paraphrase that repeats 'need'"], "changed": [0, 1]}, {"code": "bank rates / river bank", "state": ["0.311", "different meanings"], "changed": [0, 1], "tone": "crit", "note": "above two paraphrases"}], "t": "diagram", "id": "dg-2_4-02-1"},












    /* program:3 */ { t: "code", lang: "python", title: "Four pairs, scored by shared words (executed)", code: `pairs = [("How to learn machine learning?", "What is the best way to study ML?"), ("The film was excellent", "The movie was superb"),
         ("I need a car", "I need an automobile"), ("the bank raised rates", "the river bank was muddy")]
tfidf = TfidfVectorizer().fit([t for p in pairs for t in p])
for a, b in pairs:
    print(f"{cosine_similarity(tfidf.transform([a]), tfidf.transform([b]))[0, 0]:.3f}  {a} / {b}")`,
      out: `0.122  How to learn machine learning? / What is the best way to study ML?
0.295  The film was excellent / The movie was superb
0.327  I need a car / I need an automobile
0.311  the bank raised rates / the river bank was muddy` } /* end program:3 */,

    { t: "callout", kind: "crit", title: "The ranking is exactly backwards",
      body: [{ t: "p", text: "The first three pairs are paraphrases and score **0.122, 0.295 and 0.327**. The fourth pair means two different things and scores **0.311**, above two of them, because both sentences contain `bank` and `the`. Even the car and automobile pair scores only for its shared `need`; the two words that carry the meaning contribute nothing. This is not a tuning problem. It is what happens when the representation records which words are present and nothing about what they mean." }] },

    { t: "h2", n: "03", text: "Semantic similarity", id: "semantic" },

    {"kind": "trace", "title": "The same four pairs, and the ordering is now right", "caption": "With 384-number sentence vectors **the car pair goes from 0.327 to 0.910, the film pair from 0.295 to 0.737, and the machine learning questions from 0.122 to 0.534.** The bank pair stays at 0.335, below all three. An unrelated pair scores 0.042. **Rely on the ordering, not the size of the numbers:** 0.534 is a clear paraphrase for this model, and another model would put the same pair somewhere else.", "left": "pair", "codeW": 190, "vars": ["tf-idf", "embedding", "change"], "steps": [{"code": "learn ML? / study ML?", "state": ["0.122", "0.534", "+0.41"], "tone": "good"}, {"code": "film excellent / movie superb", "state": ["0.295", "0.737", "+0.44"], "changed": [0, 1, 2], "tone": "good"}, {"code": "a car / an automobile", "state": ["0.327", "0.910", "+0.58"], "changed": [0, 1, 2], "tone": "good"}, {"code": "bank rates / river bank", "state": ["0.311", "0.335", "+0.02"], "changed": [0, 1, 2], "tone": "accent", "note": "now the lowest"}], "t": "diagram", "id": "dg-2_4-03-2"},












    /* program:4 */ { t: "code", lang: "python", title: "The same pairs, scored by meaning (executed)", code: `from sentence_transformers import SentenceTransformer
model = SentenceTransformer("all-MiniLM-L6-v2")
for a, b in pairs:
    u, v = model.encode([a, b], normalize_embeddings=True)
    print(f"{u @ v:.3f}  {a} / {b}")
q, w = model.encode(["How to learn machine learning?", "The weather is sunny"], normalize_embeddings=True)
print(f"{q @ w:.3f}  an unrelated pair;  each text becomes {q.shape[0]} numbers")`,
      out: `0.534  How to learn machine learning? / What is the best way to study ML?
0.737  The film was excellent / The movie was superb
0.910  I need a car / I need an automobile
0.335  the bank raised rates / the river bank was muddy
0.042  an unrelated pair;  each text becomes 384 numbers` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "The ordering is now right, even though one number is not what was quoted",
      body: [{ t: "p", text: "Every paraphrase pair now scores above the ambiguous pair, which is the behaviour a search system needs. `car` and `automobile` reach **0.910**. The `bank` pair stays at 0.335 despite sharing a word. The two machine learning questions score **0.534**, which looks low for a paraphrase. Scores are specific to each model and not comparable across models, so a threshold tuned for one encoder means nothing for another: calibrate it on your own data." }] },

    { t: "p", text: "The encoder maps a whole sentence to one 384-dimensional vector, and the cosine between two such vectors is the similarity. This is a **bi-encoder**: each text is encoded independently, so the corpus can be encoded once and cached, which is what makes search possible at all." },

    { t: "h2", n: "04", text: "Scale", id: "scale" },

    {"kind": "trace", "title": "Exact cosine is one dot product per document, per query", "caption": "The arithmetic is unforgiving because it is linear in corpus size and there is no constant factor to hide in: **at 10 million documents and 384 dimensions, one query is 3.8×10⁹ multiply-adds.** Which is why approximate nearest-neighbour indexes exist at all — **not to make the search smarter, but to stop it being a full scan.** And the cost is per **query**, so it is paid at serving time rather than once at build time.", "left": "corpus size", "codeW": 170, "vars": ["dot products per query", "multiply-adds at 384 dims"], "steps": [{"code": "1,000", "state": ["1,000", "3.8e5"], "tone": "good"}, {"code": "100,000", "state": ["100,000", "3.8e7"], "changed": [0, 1], "tone": "warn"}, {"code": "10,000,000", "state": ["10,000,000", "3.8e9"], "changed": [0, 1], "tone": "crit", "note": "per query"}], "t": "diagram", "id": "dg-2_4-04-3"},












    /* program:5 */ { t: "code", lang: "python", title: "What an exact search costs (executed)", code: `import numpy as np, time
rng = np.random.default_rng(0)
for n in (1_000, 100_000, 1_000_000):
    E = rng.standard_normal((n, 384), dtype=np.float32); query = E[0].copy()
    E @ query; t = time.perf_counter(); E @ query; ms = (time.perf_counter() - t) * 1000
    print(f"{n:9,} vectors: {n * 384:13,} multiply-adds, {ms:7.2f} ms per query, {E.nbytes / 1e6:7.1f} MB of memory")`,
      out: `    1,000 vectors:       384,000 multiply-adds,    0.05 ms per query,     1.5 MB of memory
  100,000 vectors:    38,400,000 multiply-adds,    3.62 ms per query,   153.6 MB of memory
1,000,000 vectors:   384,000,000 multiply-adds,   29.55 ms per query,  1536.0 MB of memory` } /* end program:5 */,

    { t: "callout", kind: "tradeoff", title: "Approximate nearest neighbour trades recall for sublinear search",
      body: [{ t: "p", text: "Exhaustive cosine is linear in corpus size, so at ten million documents every query is nearly four billion multiply-adds — fine for a batch job, impossible for an interactive search. Approximate nearest-neighbour indexes such as HNSW and IVF give sublinear search by not examining every vector, at the cost of occasionally missing a true nearest neighbour. That recall loss is tunable and usually small, and it is the trade FAISS, Qdrant, Milvus and pgvector all implement. **Measure the recall against exhaustive search on a sample** before trusting an index — the default parameters are not always appropriate for your dimensionality and corpus size." }] },

    { t: "h2", n: "05", text: "Bi-encoder or cross-encoder", id: "encoders" },

    { t: "diagram", kind: "compare", title: "Two ways to score a pair",
      caption: "The bi-encoder makes search possible; the cross-encoder makes it accurate. Production uses both.",
      columns: [
        { title: "Bi-encoder", tone: "good", items: [
          "Encodes each text independently into one vector",
          "Corpus is encoded once and indexed",
          "Query cost is one encode plus a vector search",
          "Less accurate — the two texts never interact",
          "The only option for search over a large corpus"
        ] },
        { title: "Cross-encoder", tone: "accent", items: [
          "Encodes the pair together, with attention across both",
          "No reusable vector — every pair must be run",
          "Cost is one forward pass per candidate",
          "More accurate — it can compare the texts directly",
          "Impossible to run over millions of documents"
        ] }
      ] },

    { t: "callout", kind: "good", title: "Retrieve with a bi-encoder, rerank with a cross-encoder",
      body: [{ t: "p", text: "This is the standard architecture and it resolves the trade cleanly. The bi-encoder searches the whole corpus and returns perhaps the top 100 candidates, which is fast because the corpus vectors are precomputed. The cross-encoder then scores those 100 properly, with the query and document attending to each other, and reorders them. You pay 100 forward passes rather than ten million, and you get most of the cross-encoder's accuracy. It is the same two-pass idea as the streaming-then-rescoring design in speech recognition — a cheap wide pass followed by an expensive narrow one." }] },

    { t: "callout", kind: "trap", title: "Indexing unnormalised embeddings for cosine search",

      body: [

        { t: "p", text: "An inner-product index on unnormalised vectors ranks by length as well as direction, so long documents or common topics dominate results." },

        { t: "p", text: "L2-normalise embeddings before indexing so inner product equals cosine." }

      ] },


    { t: "exercise", kind: "practice", title: "Build and measure a search system", difficulty: "core", minutes: 40,
      prompt: "Build semantic search over a document collection with a bi-encoder, and compare its top-10 results against TF-IDF on the same queries. Construct ten queries that are paraphrases of document content using different vocabulary, and measure recall at 10 for both. Then add a cross-encoder reranker over the top 50 and measure the improvement. Finally, build an approximate index and measure its recall against exhaustive search.",
      requirements: [
        "Build semantic search with a bi-encoder and compare its top-10 with TF-IDF",
        "Write ten paraphrased queries and measure recall at 10 for both",
        "Add a cross-encoder reranker over the top 50 and measure the gain",
        "Build an approximate index and measure its recall against exhaustive search"
      ],
      hints: [
        "The paraphrase queries are where the two approaches separate — on keyword queries TF-IDF is competitive.",
        "Cross-encoder reranking usually helps most when the bi-encoder's top-10 is nearly right but mis-ordered.",
        "For ANN recall, compute exhaustive results on a sample and measure overlap."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import time
import numpy as np
import faiss
from sentence_transformers import CrossEncoder, SentenceTransformer
from sklearn.datasets import fetch_20newsgroups
from sklearn.feature_extraction.text import TfidfVectorizer

raw = fetch_20newsgroups(subset="train", remove=("headers", "footers", "quotes")).data
docs = [d.strip().replace("\\n", " ")[:600] for d in raw if len(d.strip()) > 200][:5000]
# Ten paraphrase queries, each written for one target document using different vocabulary.
TARGETS = {
    "automobile engine making a knocking noise": "engine",
    "spacecraft circling the planet": "orbit",
    "handgun ownership laws": "gun control",
    "graphics card drivers for the PC": "video card",
    "ice hockey goaltender statistics": "goalie",
    "the existence of a deity": "god",
    "encrypting messages so the government cannot read them": "encryption",
    "selling a used motorbike": "bike",
    "medical treatment for persistent headaches": "migraine",
    "sharing image files between computers": "gif",
}
# relevant = documents containing the target phrase (the queries avoid that phrase on purpose)
relevant = {q: {i for i, d in enumerate(docs) if t in d.lower()} for q, t in TARGETS.items()}
assert all(relevant.values()), "every query needs at least one relevant document"
queries = list(TARGETS)

tfidf = TfidfVectorizer(stop_words="english", sublinear_tf=True).fit(docs); D_t = tfidf.transform(docs)
bi = SentenceTransformer("BAAI/bge-small-en-v1.5")
import os
t0 = time.time()
if os.path.exists("doc_emb.npy"): D_e = np.load("doc_emb.npy")             # embedding is the slow step: cache it
else: D_e = bi.encode(docs, batch_size=64, normalize_embeddings=True, convert_to_numpy=True); np.save("doc_emb.npy", D_e)
enc_s = time.time() - t0
Q_e = bi.encode(queries, normalize_embeddings=True, convert_to_numpy=True)

def recall_at(ranked, q, k=10):
    return len(set(ranked[:k]) & relevant[q]) / min(k, len(relevant[q]))

lex = {q: np.argsort(-(D_t @ tfidf.transform([q]).T).toarray().ravel())[:50].tolist() for q in queries}
sem = {q: np.argsort(-(D_e @ Q_e[i]))[:50].tolist() for i, q in enumerate(queries)}
ce = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")
rer = {}
for q in queries:
    scores = ce.predict([(q, docs[i]) for i in sem[q]]); rer[q] = [sem[q][j] for j in np.argsort(-scores)]
print(f"{len(docs):,} documents embedded (or loaded from cache) in {enc_s:.0f}s; relevant documents per query: " + ", ".join(str(len(relevant[q])) for q in queries))
print("\\nrecall@10        TF-IDF   bi-encoder   bi-encoder + cross-encoder rerank of top 50")
for q in queries:
    print(f"  {q[:38]:<38} {recall_at(lex[q], q):.2f}     {recall_at(sem[q], q):.2f}         {recall_at(rer[q], q):.2f}")
print(f"  {'mean':<38} {np.mean([recall_at(lex[q], q) for q in queries]):.2f}     {np.mean([recall_at(sem[q], q) for q in queries]):.2f}"
      f"         {np.mean([recall_at(rer[q], q) for q in queries]):.2f}")

exact = faiss.IndexFlatIP(D_e.shape[1]); exact.add(D_e)
hnsw = faiss.IndexHNSWFlat(D_e.shape[1], 16, faiss.METRIC_INNER_PRODUCT); hnsw.add(D_e)
probe = D_e[np.random.default_rng(0).choice(len(D_e), 200, replace=False)]
_, truth = exact.search(probe, 10)
for ef in [8, 16, 64]:
    hnsw.hnsw.efSearch = ef; t0 = time.perf_counter(); _, approx = hnsw.search(probe, 10); ms = (time.perf_counter() - t0) * 1000 / 200
    overlap = np.mean([len(set(a) & set(t)) / 10 for a, t in zip(approx, truth)])
    print(f"HNSW efSearch={ef:<3} recall@10 against exhaustive search {overlap:.3f}   {ms:.3f} ms/query")`,
        out: `

5,000 documents embedded (or loaded from cache) in 0s; relevant documents per query: 103, 43, 10, 31, 10, 182, 64, 99, 8, 40

recall@10        TF-IDF   bi-encoder   bi-encoder + cross-encoder rerank of top 50
  automobile engine making a knocking no 0.50     0.30         0.40
  spacecraft circling the planet         0.20     0.30         0.30
  handgun ownership laws                 0.10     0.00         0.20
  graphics card drivers for the PC       0.10     0.10         0.00
  ice hockey goaltender statistics       0.00     0.20         0.20
  the existence of a deity               0.50     1.00         1.00
  encrypting messages so the government  0.30     0.60         0.60
  selling a used motorbike               0.10     0.70         0.50
  medical treatment for persistent heada 0.25     0.62         0.50
  sharing image files between computers  0.30     0.20         0.10
  mean                                   0.23     0.40         0.38
HNSW efSearch=8   recall@10 against exhaustive search 0.940   0.011 ms/query
HNSW efSearch=16  recall@10 against exhaustive search 0.975   0.007 ms/query
HNSW efSearch=64  recall@10 against exhaustive search 0.997   0.018 ms/query`,
       
        notes: [
          { t: "p", text: "The paraphrase queries are the whole experiment. On queries that share vocabulary with the documents, TF-IDF is genuinely competitive and sometimes better, because exact term matching is a strong signal when the terms are right. The gap appears when the query uses different words for the same thing — in the lesson, two ways of asking the same question scored 0.122 lexically and 0.534 semantically. Hybrid retrieval, combining both scores, is common for exactly this reason." },
          { t: "p", text: "Cross-encoder reranking is often the largest gain in the top few positions, but measure it rather than assume it. In the reference run on 20 Newsgroups the bi-encoder roughly doubled TF-IDF's recall@10 on paraphrased queries (0.40 against 0.23), and an MS MARCO cross-encoder reranking its top 50 did not improve it (0.38): a reranker trained on web question-answer pairs is not automatically right for forum posts, and relevance labels defined by keyword matching reward lexical overlap. Whatever it does to precision, it reorders what the bi-encoder found and cannot recover anything the bi-encoder missed. That is the argument for retrieving generously — 100 or 200 candidates — before reranking, since the reranker's ceiling is set by the retrieval." },
          { t: "p", text: "Measuring ANN recall against exhaustive search is a step people skip, and the default index parameters are not always right for your dimensionality and corpus size. A recall of 0.95 at ten times the speed is usually an excellent trade; a recall of 0.7 discovered in production is not. It takes a few minutes on a sample and turns an assumption into a number." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: search that could not find 'automobile'",
      body: [
        { t: "p", text: "**Symptom.** Users searching an internal knowledge base for 'automobile policy' found nothing, though a 'car policy' document existed." },
        { t: "p", text: "**Mechanism.** Search used TF-IDF cosine, which matches words. Different vocabulary for the same meaning scored zero overlap." },
        { t: "p", text: "**Fix.** Search combines BM25 with a sentence-embedding retriever and reranks the top results, and recall is measured on paraphrased queries." }
      ] }
  ],

  takeaways: [
    "TF-IDF cosine depends on the vectoriser's settings: `TfidfVectorizer` drops single-character tokens, so `I` never counts as a shared word.",
    "Levenshtein('kitten','sitting') = 3, but normalised *ratios* differ by convention (0.571 against 0.615).",
    "Three paraphrase pairs scored 0.122, 0.295 and 0.327 by shared words, and a pair with different meanings scored 0.311, above two of them.",
    "A sentence encoder fixed the ordering: `car`/`automobile` reached 0.910, and the `bank` pair stayed at 0.335.",
    "Encoder scores are not comparable across models: a clear paraphrase scored 0.534 with `all-MiniLM-L6-v2`, so calibrate thresholds per model.",
    "Exhaustive search is linear: 3.8e9 multiply-adds per query at 10M documents and 384 dimensions.",
    "ANN indexes trade a little recall for sublinear search — measure that recall rather than assuming it.",
    "Retrieve with a bi-encoder, rerank the top candidates with a cross-encoder."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "TF-IDF scored an unrelated pair higher than three paraphrase pairs. Why?",
      options: ["The vectoriser was misconfigured", "It measures overlap; those words matched", "The corpus was too small to fit", "Cosine is the wrong metric for TF-IDF"],
      answer: 1,
      why: "`the bank raised rates` and `the river bank was muddy` share `bank` and `the` and score 0.311, above two genuine paraphrases at 0.122 and 0.295. Lexical overlap is neither necessary nor sufficient for similarity, and no tuning fixes a representation that records presence rather than meaning." },
    { stem: "Why can't a cross-encoder be used for search over a large corpus?",
      options: ["It is less accurate than a bi-encoder", "No reusable vector: one pass per pair", "It cannot handle long documents", "It requires labelled training data"],
      answer: 1,
      why: "A cross-encoder encodes the pair jointly, which is what makes it accurate — the texts attend to each other — but means nothing can be precomputed. Over ten million documents that is ten million forward passes per query. The standard fix is to retrieve with a bi-encoder and rerank the top 50–100." },
    { stem: "Two encoders score the same paraphrase at 0.53 and 0.85. What should you conclude?",
      options: ["Your code must be wrong", "Scores are specific to each model", "The tutorial used more data", "Cosine was computed wrongly"],
      answer: 1,
      why: "Different encoders produce different absolute scales even when their rankings agree. What matters is that the ordering is right — every paraphrase pair scored above the ambiguous pair. A threshold tuned for one encoder is meaningless for another, which is why thresholds must be calibrated on your own data and model." },
    { stem: "What does an approximate nearest-neighbour index trade away?",
      options: ["Embedding quality", "Some recall, for speed", "Cosine similarity support", "Ability to update"],
      answer: 1,
      why: "HNSW and IVF avoid examining every vector, so they occasionally miss a true nearest neighbour. That loss is tunable and usually small against the benefit — exhaustive search at ten million documents is 3.8 billion multiply-adds per query. Measure the recall against exhaustive on a sample rather than trusting the defaults." }
  ] },

  interview: { title: "Interview", sub: "Similarity and search", questions: [
    { level: "Core", q: "How would you build semantic search?",
      strong: "Bi-encoder for retrieval into an ANN index, cross-encoder to rerank the top candidates.",
      answer: [{ t: "p", text: "Encode the corpus once with a bi-encoder — a sentence transformer producing one vector per document — and put those vectors in an approximate nearest-neighbour index. At query time, encode the query and retrieve the top hundred or so by cosine. Then rerank those with a cross-encoder, which encodes the query and document together so they can attend to each other and is much more accurate, but produces no reusable vector and so cannot be run over the whole corpus. You pay a hundred forward passes instead of ten million. I would also consider hybrid retrieval, combining the semantic score with BM25 or TF-IDF, because lexical matching is genuinely strong when the query uses the right terms — exact product codes, names, technical vocabulary — and the two methods fail on different queries. And I would measure the index's recall against exhaustive search on a sample, since the default ANN parameters are not always right for your dimensionality." }] },
    { level: "Core", q: "When does lexical similarity beat semantic similarity?",
      strong: "When the exact terms matter — codes, names, rare technical vocabulary.",
      answer: [{ t: "p", text: "When the query contains terms that must match exactly. Product codes, part numbers, person names, error codes, rare technical vocabulary: an embedding model may not have seen them often enough to place them meaningfully, and it will return something semantically adjacent when the user wanted that exact string. Lexical search is also interpretable, since you can show which terms matched, which matters when someone asks why a result appeared. Where it fails badly is paraphrase: I measured two ways of asking the same question at 0.122 lexically and 0.534 semantically, while two unrelated sentences sharing the word `bank` scored 0.311 lexically. So they fail on different queries, and production systems usually run both and fuse the scores." }] },
    { level: "Senior", q: "A semantic search system returns plausible but wrong results. How do you debug it?",
      strong: "Separate retrieval failures from ranking failures, and check the embedding matches the domain.",
      answer: [{ t: "p", text: "First I would establish whether the right document was retrieved at all. If it is not in the top hundred, that is a retrieval problem and reranking cannot fix it; if it is present but ranked badly, that is a ranking problem. The fixes are different and conflating them wastes a lot of time. For retrieval failures I would check the embedding model against the domain, because general-purpose sentence encoders can be poor on specialised vocabulary that was rare in their training data, and a domain-adapted or fine-tuned encoder often helps more than anything else. I would also check chunking, since a document split badly can leave the answer straddling two chunks with neither scoring well. For ranking failures, a cross-encoder reranker is the usual answer. Throughout I would be careful with thresholds: encoder similarity scores are model-specific — one model puts a clear paraphrase at 0.53 and another puts the same pair much higher — so any cutoff has to be calibrated on your own data rather than carried over." }] }
  ] }
});
