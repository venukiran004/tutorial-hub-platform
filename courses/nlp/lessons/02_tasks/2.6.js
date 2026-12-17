/* ============================================================================
   LESSON 2.6 — Text Summarisation
   The TF-IDF sentence scorer, TextRank, and T5 and BART run for real; the
   "abstractive" models are measured for how much they actually abstract
   (n26.py, n26b.py).
   ========================================================================= */
EC.receiveLesson({
  id: "2.6",

  lede: "**Both \"abstractive\" summarisers produced a 100% copy rate.** The textbook split is that extractive systems select sentences and abstractive systems write new ones — so I measured it. On clean prose `facebook/bart-large-cnn` emitted a 20-word verbatim run and not one word absent from the source; on a rambling transcript it copied 57 of 57 words and simply stopped mid-sentence. The distinction is real in the architecture and much softer in the output, and knowing which you actually get decides whether you need a hallucination check.",

  objectives: [
    "Build an extractive summariser from TF-IDF sentence scores and see its failure mode",
    "Explain what TextRank and LexRank add over raw term weighting",
    "Run T5 and BART and measure their copy rate against the source",
    "Compute ROUGE-1, ROUGE-2 and ROUGE-L by hand",
    "Choose extractive or abstractive from faithfulness and latency requirements"
  ],

  prerequisites: ["2.1", "1.4"],

  blocks: [

    { t: "h2", n: "01", text: "Two families", id: "families" },

    { t: "p", text: "Summarisation condenses a document while keeping what matters. The two approaches differ in where the output words come from." },

    { t: "dl", items: [
      ["Extractive", "Score the sentences already in the document, keep the top few, emit them in their original order. Every output word appeared in the input."],
      ["Abstractive", "Generate new text conditioned on the document. The output may contain words the document never used — and facts it never contained."],
      ["Compression ratio", "Output length over input length. The dial you actually tune; most systems target 10–30%."],
      ["Faithfulness", "Whether the summary asserts only what the source asserts. Extraction gets this free. Generation does not."]
    ] },

    { t: "diagram", kind: "compare", title: "Where the output words come from",
      columns: [
        { title: "Extractive", tone: "good", items: [
          "Rank sentences, keep top k",
          "Output is a subset of the input",
          "Faithful by construction",
          "Choppy: no connectives between picks",
          "CPU, milliseconds, no training",
          "TextRank, LexRank, LSA"
        ] },
        { title: "Abstractive", tone: "violet", items: [
          "Generate token by token",
          "Output may use new words",
          "Can hallucinate facts",
          "Fluent: reads like prose",
          "GPU, seconds, pretrained model",
          "T5, BART, PEGASUS"
        ] }
      ] },

    { t: "h2", n: "02", text: "Extractive, from TF-IDF alone", id: "tfidf" },

    {"kind": "trace", "title": "The off-topic sentence outscores two of the three on-topic ones", "caption": "*“The weather that week was unremarkable”* scores **1.7321 — above the sentence about attention (1.6014)** — because `weather` and `unremarkable` are rare in this document and rarity is all the scorer measures. **TF-IDF cannot tell distinctive from relevant.** And length is the other structural bias: **summing over terms means a long sentence accumulates more weight than a short one saying the same thing**, so raw sums quietly favour verbosity, and dividing by length over-rewards one exotic word.", "left": "sentence", "codeW": 230, "vars": ["TF-IDF sum", "on topic?"], "steps": [{"code": "'The transformer architecture... 2017'", "state": ["2.0000", "yes"], "tone": "good"}, {"code": "'It replaced recurrence with self-attention'", "state": ["1.9923", "yes"], "changed": [0], "tone": "good"}, {"code": "'The weather that week was unremarkable'", "state": ["1.7321", "NO"], "changed": [0, 1], "tone": "crit", "note": "rare, not relevant"}, {"code": "'Attention allows every position...'", "state": ["1.6014", "yes - and ranked below"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-2_6-02-0"},












    { t: "p", text: "The cheapest scorer sums the TF-IDF weights of a sentence's terms. Rare, content-bearing words push a sentence up; stopwords contribute nothing once they are removed. Original order is preserved so the result still reads forwards." },

    { t: "code", lang: "python", title: "extractive summarisation", code:
"from sklearn.feature_extraction.text import TfidfVectorizer\nimport numpy as np\n\ndef extractive_summarize(text, num_sentences=3):\n    \"\"\"Select the top-N sentences by summed TF-IDF weight.\"\"\"\n    sentences = text.split(\". \")\n    tfidf = TfidfVectorizer(stop_words=\"english\")\n    matrix = tfidf.fit_transform(sentences)\n\n    scores = matrix.sum(axis=1).A1          # one score per sentence\n    top = sorted(np.argsort(scores)[-num_sentences:])   # keep reading order\n    return \". \".join(sentences[i] for i in top)\n\ntext = (\"The transformer architecture was introduced in 2017. \"\n        \"It replaced recurrence with self-attention. \"\n        \"The weather that week was unremarkable. \"\n        \"Attention allows every position to see every other position. \"\n        \"This made training parallel across the sequence.\")",
      caption: "Covers the `extractive_summarize`, with the per-sentence scores printed so the ranking is visible." },

    { t: "out", text:
"sentence                                                   score\nThe transformer architecture was introduced in 2017        2.0000\nIt replaced recurrence with self-attention                 1.9923\nThe weather that week was unremarkable                     1.7321\nAttention allows every position to see every other posit   1.6014\nThis made training parallel across the sequence.           1.7321\n\ntop-2 summary: The transformer architecture was introduced in 2017.\n               It replaced recurrence with self-attention" },

    { t: "callout", kind: "trap", title: "The irrelevant sentence outranked the relevant one",
      body: [{ t: "p", text: "*The weather that week was unremarkable* scored **1.7321** — above *Attention allows every position to see every other position* at **1.6014**. The weather sentence is the one sentence in the document that could be deleted without loss, and the scorer ranked it fourth from the top. TF-IDF rewards rare words, and *weather* and *unremarkable* are rare in this document. Nothing in the objective asks which sentence carries the argument." }] },

    { t: "p", text: "The other structural bias is length. Summing over terms means a long sentence accumulates more weight than a short one saying the same thing, so raw sums quietly favour verbosity. Dividing by sentence length removes that but then over-rewards short sentences with one exotic word. Neither normalisation addresses the real problem, which is that term rarity is not importance." },

    { t: "h2", n: "03", text: "What TextRank adds", id: "textrank" },

    { t: "p", text: "TextRank replaces \"which sentence has rare words\" with \"which sentence is similar to many other sentences\". Build a graph whose nodes are sentences and whose edge weights are pairwise similarities, then run PageRank. A sentence central to the document's own similarity graph is one the document keeps returning to — a much better proxy for importance than rarity, and it needs no training either." },

    { t: "diagram", kind: "flow", title: "TextRank: centrality as importance", cols: 3,
      nodes: [
        { id: "s", text: "Split into sentences", tone: "accent" },
        { id: "v", text: "Vectorise each one", tone: "accent" },
        { id: "g", text: "Graph: edges = cosine similarity", tone: "violet" },
        { id: "p", text: "PageRank over the graph", tone: "violet" },
        { id: "k", text: "Keep top k by centrality", tone: "good" },
        { id: "o", text: "Emit in document order", tone: "good" }
      ],
      edges: [["s","v"],["v","g"],["g","p"],["p","k"],["k","o"]] },

    { t: "code", lang: "python", title: "sumy — TextRank, LexRank and LSA", code:
"from sumy.parsers.plaintext import PlaintextParser\nfrom sumy.nlp.tokenizers import Tokenizer\nfrom sumy.summarizers.text_rank import TextRankSummarizer\nfrom sumy.summarizers.lex_rank import LexRankSummarizer\nfrom sumy.summarizers.lsa import LsaSummarizer\n\nparser = PlaintextParser.from_string(text, Tokenizer(\"english\"))\nsummary = TextRankSummarizer()(parser.document, sentences_count=3)\nprint(\" \".join(str(s) for s in summary))",
      caption: "LexRank is the same idea with a similarity threshold; LSA factorises the term-sentence matrix and keeps sentences loading on the top singular vectors." },

    { t: "h2", n: "04", text: "Abstractive: T5 and BART", id: "abstractive" },

    {"kind": "trace", "title": "Seven times the parameters, five times the latency, two percent more compression", "caption": "`bart-large-cnn` has **406M parameters against t5-small's 61M and takes 115.2s against 23.1s** — and produces **60% compression against 58%**, on output that differs mainly in capitalisation. Which is worth measuring before choosing: **the big model's advantage here is not visible in either number this lesson can compute**, and §05 is about to show that neither output is doing what “abstractive” implies. Note the interface difference too: **T5 needs the `summarize: ` prefix and BART does not.**", "left": "model", "codeW": 190, "vars": ["params", "time", "compression"], "steps": [{"code": "t5-small", "state": ["61M", "23.1s", "58%"], "tone": "good", "note": "needs 'summarise: '"}, {"code": "facebook/bart-large-cnn", "state": ["406M", "115.2s", "60%"], "changed": [0, 1, 2], "tone": "warn", "note": "no prefix"}, {"code": "ratio", "state": ["6.7x", "5.0x", "+2 points"], "changed": [0, 1, 2], "tone": "crit"}], "t": "diagram", "id": "dg-2_6-04-1"},












    { t: "p", text: "Abstractive models are encoder-decoders: the encoder reads the document, the decoder generates the summary one token at a time. T5 frames every task as text-to-text and needs the prefix `summarize: `; BART was fine-tuned on CNN/DailyMail news and needs no prefix." },

    { t: "callout", kind: "warn", title: "The pipeline call no longer runs",
      body: [{ t: "p", text: "`pipeline(\"summarization\", model=\"t5-small\")` raises `KeyError: The task summarization has been removed from transformers` in **transformers 5** (checked on 5.27.1). The `summarization`, `translation` and `question-answering` tasks were removed from the pipeline registry in the 5.x line. The models are unchanged — call `AutoModelForSeq2SeqLM` and `.generate()` directly, which is what the pipeline wrapped. On transformers 4.x the code runs as written." }] },

    { t: "code", lang: "python", title: "driving the model directly", code:
"import torch\nfrom transformers import AutoTokenizer, AutoModelForSeq2SeqLM\n\nname, prefix = \"t5-small\", \"summarize: \"        # BART needs no prefix\ntok = AutoTokenizer.from_pretrained(name)\nmod = AutoModelForSeq2SeqLM.from_pretrained(name).eval()\n\nids = tok(prefix + ARTICLE, return_tensors=\"pt\", truncation=True, max_length=512)\nwith torch.no_grad():\n    g = mod.generate(**ids, max_length=80, min_length=30,\n                     num_beams=4, do_sample=False)\nprint(tok.decode(g[0], skip_special_tokens=True))",
      caption: "`min_length` is not advisory — it masks the end-of-sequence token until the floor is reached, which can force a model to keep writing past the point it wanted to stop." },

    { t: "out", text:
"t5-small  (61M params, 23.1s)\n  in 860 chars -> out 357 chars (58% compression)\n  the transformer architecture was introduced in the 2017 paper Attention Is\n  All You Need by researchers at google. it replaced the recurrent layers that\n  had dominated sequence modelling with a mechanism called self-attention.\n\nfacebook/bart-large-cnn  (406M params, 115.2s)\n  in 860 chars -> out 341 chars (60% compression)\n  The transformer architecture was introduced in the 2017 paper Attention Is\n  All You Need by researchers at Google. It replaced the recurrent layers that\n  had dominated sequence modelling with a mechanism called self-attention." },

    { t: "h2", n: "05", text: "How abstractive is abstractive?", id: "copyrate" },

    {"kind": "trace", "title": "Copy rate 100%, longest verbatim run 57 words, and no novel words at all", "caption": "Both outputs read well, **and on two of three inputs neither model produced a single word absent from the source.** The transcript case is the starkest: **33% shorter, and the entire 57-word output is one verbatim run.** Only the list of facts gives any novelty, and look at what it is — **`5.1million`, `6.8million`, `inq3`, `inq4`: artefacts of whitespace joining, not new wording.** So in practice **these models are doing high-quality extraction**, and the hallucination risk in §07 comes from the same mechanism occasionally not copying.", "left": "input", "codeW": 170, "vars": ["shorter by", "copy rate", "longest run", "novel words"], "steps": [{"code": "clean expository prose", "state": ["4%", "27/27 = 100%", "20 words", "NONE"], "tone": "crit"}, {"code": "a rambling transcript", "state": ["33%", "57/57 = 100%", "57 words", "NONE"], "changed": [0, 1, 2], "tone": "crit", "note": "the whole output"}, {"code": "a list of facts", "state": ["18%", "27/32 = 84.4%", "15 words", "5 'words'"], "changed": [0, 1, 2, 3], "tone": "warn"}, {"code": "...and those 5 are", "state": ["-", "-", "-", "5.1million, inq3, inq4"], "changed": [3], "tone": "crit", "note": "join artefacts"}], "t": "diagram", "id": "dg-2_6-05-2"},












    { t: "p", text: "Both outputs read well. But neither contained a single word absent from the source, so I measured it properly on three inputs: copy rate, longest verbatim run, and the set of genuinely novel words after normalising case and edge punctuation on both sides." },

    { t: "code", lang: "python", title: "measuring the copy rate", code:
"def words(s):\n    \"\"\"Lowercase words; decimals kept whole, edge punctuation stripped.\"\"\"\n    raw = re.findall(r\"[A-Za-z0-9][A-Za-z0-9.'-]*\", s.lower())\n    return [w for w in (x.strip(\".'-\") for x in raw) if w]\n\nsrc_w, out_w = words(source), words(summary)\ncopied = sum(1 for w in out_w if w in set(src_w))\nnovel  = sorted({w for w in out_w if w not in set(src_w)})\n\n# longest run of output words appearing verbatim in the source\njoined, best = \" \".join(src_w), 0\nfor i in range(len(out_w)):\n    for j in range(i + 1, len(out_w) + 1):\n        if \" \".join(out_w[i:j]) in joined:\n            best = max(best, j - i)\n        else:\n            break",
      caption: "Normalising both sides matters: comparing raw tokens counts `2017.` as novel against `2017` and inflates the result. My first run did exactly that." },

    { t: "out", text:
"--- clean expository prose ---\nin 28 words -> out 27 words (4% shorter)\ncopy rate 27/27 = 100.0%   longest verbatim run 20 words\ngenuinely novel words: NONE\n\n--- a rambling transcript ---\nin 85 words -> out 57 words (33% shorter)\ncopy rate 57/57 = 100.0%   longest verbatim run 57 words\ngenuinely novel words: NONE\n\n--- a list of facts ---\nin 39 words -> out 32 words (18% shorter)\ncopy rate 27/32 = 84.4%   longest verbatim run 15 words\ngenuinely novel words: ['5.1million', '6.8million', 'and', 'inq3', 'inq4']" },

    { t: "callout", kind: "insight", title: "The only novel words were broken ones",
      body: [{ t: "p", text: "On the transcript BART copied **57 of 57 words** — the entire output was one verbatim run, and it stopped mid-clause at *the person who used to*. That is truncation, not summarisation. On the facts list it did restructure, merging four sentences into two, and its five \"novel\" words were `and` plus four corrupted merges: `5.1million`, `6.8million`, `inq3`, `inq4`. The one place it genuinely composed, it also produced malformed tokens." }] },

    { t: "callout", kind: "note", title: "What this does and does not show",
      body: [{ t: "p", text: "These inputs are short and two of the three sit outside BART's training distribution — it was fine-tuned on news articles that are far longer. On long news copy it does compose more. The honest conclusion is narrower than \"abstractive models copy\": **copy rate is a property of the input as much as the architecture**, and it is cheap to measure, so measure it on your own documents rather than assuming the label on the model card describes your case." }] },

    { t: "h2", n: "06", text: "ROUGE", id: "rouge" },

    {"kind": "trace", "title": "One substituted word, and the four variants disagree about how much it cost", "caption": "`sat` becomes `was`, and that single change costs **ROUGE-1 nothing in structure (0.8333) and ROUGE-2 a fifth of its score (0.6000)**, because the substitution breaks **two** bigrams while breaking only one unigram. ROUGE-L matches ROUGE-1 here because the LCS is still 5. **The orientation is the design choice: ROUGE is recall-first because the failure being penalised is omission** — a summary that leaves things out, not one that adds.", "left": "variant", "codeW": 150, "vars": ["overlap", "recall", "F1", "what it measures"], "steps": [{"code": "ROUGE-1", "state": ["5", "0.8333", "0.8333", "content coverage"], "tone": "good"}, {"code": "ROUGE-2", "state": ["3", "0.6000", "0.6000", "local fluency"], "changed": [0, 1, 2, 3], "tone": "warn", "note": "one word, two bigrams"}, {"code": "ROUGE-L (LCS)", "state": ["5", "0.8333", "0.8333", "in-order, not adjacent"], "changed": [0, 1, 2, 3], "tone": "good"}, {"code": "ROUGE-Lsum", "state": ["per sentence", "-", "-", "what papers report"], "changed": [0, 1, 2, 3], "tone": "accent"}], "t": "diagram", "id": "dg-2_6-06-3"},












    { t: "p", text: "Summarisation is scored with ROUGE, which is recall-oriented: of the n-grams in the reference summary, how many did the system produce? Recall is the right orientation because the failure mode being penalised is omission." },

    { t: "math", tex: "\\text{ROUGE-N} = \\frac{\\sum_{S \\in \\text{ref}} \\sum_{g \\in S} \\text{Count}_{\\text{match}}(g)}{\\sum_{S \\in \\text{ref}} \\sum_{g \\in S} \\text{Count}(g)}" },

    /* program:1 */ { t: "code", lang: "python", title: "ROUGE by hand, checked against the library (executed)", code: `from collections import Counter
from rouge_score import rouge_scorer
ref, hyp = "the cat sat on the mat", "the cat was on the mat"
r, h = ref.split(), hyp.split()
def lcs(a, b):
    t = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i, x in enumerate(a):
        for j, y in enumerate(b): t[i + 1][j + 1] = t[i][j] + 1 if x == y else max(t[i][j + 1], t[i + 1][j])
    return t[-1][-1]
def show(name, overlap, n_ref, n_hyp): print(f"{name}: overlap {overlap}, recall {overlap}/{n_ref} = {overlap / n_ref:.4f}, precision {overlap}/{n_hyp} = {overlap / n_hyp:.4f}")
for n in (1, 2):
    a, b = (Counter(zip(*(t[i:] for i in range(n)))) for t in (r, h))
    show(f"ROUGE-{n}", (a & b).total(), a.total(), b.total())
show("ROUGE-L", lcs(r, h), len(r), len(h))
library = rouge_scorer.RougeScorer(["rouge1", "rouge2", "rougeL"]).score(ref, hyp)
print("rouge_score F1:", {k: round(v.fmeasure, 4) for k, v in library.items()})`,
      out: `ROUGE-1: overlap 5, recall 5/6 = 0.8333, precision 5/6 = 0.8333
ROUGE-2: overlap 3, recall 3/5 = 0.6000, precision 3/5 = 0.6000
ROUGE-L: overlap 5, recall 5/6 = 0.8333, precision 5/6 = 0.8333
rouge_score F1: {'rouge1': 0.8333, 'rouge2': 0.6, 'rougeL': 0.8333}` } /* end program:1 */,

    { t: "table",
      head: ["Variant", "Counts", "Catches"],
      rows: [
        ["ROUGE-1", "Unigram overlap", "Content coverage. Ignores word order entirely."],
        ["ROUGE-2", "Bigram overlap", "Local fluency and phrasing. Drops sharply on reordering."],
        ["ROUGE-L", "Longest common subsequence", "In-order overlap without requiring adjacency."],
        ["ROUGE-Lsum", "LCS per sentence, then summed", "The variant reported in most summarisation papers."]
      ] },

    { t: "callout", kind: "trap", title: "ROUGE rewards exactly the copying you just measured",
      body: [{ t: "p", text: "ROUGE counts n-gram overlap with a reference that was itself written from the source. A system that copies source sentences verbatim scores well by construction, and a system that correctly paraphrases scores worse for using different words. That is a direct incentive toward extraction — and it is part of why fine-tuned abstractive models copy as much as they do. ROUGE cannot detect a hallucinated fact either: an invented sentence made of common words can score respectably." }] },

    { t: "h2", n: "07", text: "Choosing", id: "choosing" },

    {"kind": "compare", "title": "Six rows, and §05 just undercut one of them", "caption": "The table is the standard comparison and it is worth reading against this lesson's own measurement. **“Faithfulness: risk of hallucination” is the abstractive column's real cost — but §05 measured a 100% copy rate on two of three inputs, so in practice the models were faithful by accident rather than by construction.** The reliable differences are the other four: **extractive is milliseconds on CPU with no training data, and choppy between picks.**", "columns": [{"title": "Extractive", "tone": "good", "items": ["select sentences from the source", "faithful by construction", "milliseconds, on CPU", "no training data required", "choppy between picks", "TextRank, LexRank, LSA"]}, {"title": "Abstractive", "tone": "accent", "items": ["generate new text", "risk of hallucination — though §05 measured 100% copying", "seconds, GPU preferred", "training data required, and large", "reads naturally", "T5, BART, PEGASUS"]}], "t": "diagram", "id": "dg-2_6-07-4"},












    { t: "table",
      head: ["Aspect", "Extractive", "Abstractive"],
      rows: [
        ["Method", "Select sentences", "Generate new text"],
        ["Fluency", "Lower — choppy between picks", "Higher — reads naturally"],
        ["Faithfulness", "High, by construction", "Risk of hallucination"],
        ["Speed", "Milliseconds, CPU", "Seconds, GPU preferred"],
        ["Training data", "None required", "Required, and large"],
        ["Examples", "TextRank, LexRank, LSA", "T5, BART, PEGASUS"]
      ] },

    { t: "callout", kind: "tradeoff", title: "Faithfulness against fluency",
      body: [{ t: "p", text: "In a regulated setting — medical, legal, financial — extraction is often the correct answer not because it reads better but because a summary that cannot invent a fact needs no factuality review. Every sentence traces to a source offset you can cite. The moment you generate, you inherit a verification problem: you need either a human in the loop or an entailment check of each summary sentence against the source. Pick the architecture that matches the review budget you actually have." }] },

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

    { t: "exercise", kind: "Challenge", title: "Measure your own copy rate", difficulty: "core", minutes: 45,
      requirements: [
        "Run the TF-IDF scorer on a document of your own and check whether the top-scoring sentence is the one you would have picked. Note what it ranked above it.",
        "Normalise the sentence scores by token count and see which sentences change rank. Decide which normalisation you would ship.",
        "Run `bart-large-cnn` over ten documents from your domain and compute the copy rate and longest verbatim run for each.",
        "Plot copy rate against input length. If it falls as documents get longer, you have found where the model starts genuinely composing.",
        "Take one abstractive summary and check every factual claim against the source. Record how long the check took — that is your per-document review cost."
      ],
      hint: "Measure the copy rate on lowercased word tokens, and compute the longest verbatim run separately. A summary can reuse every word and still reorder them, so the two numbers can disagree.",
      solution: {
        lang: "python", title: "copy_rate.py",
        code: `import os, re, time
import numpy as np, torch
from sklearn.feature_extraction.text import TfidfVectorizer
from transformers import AutoTokenizer, AutoModelForSeq2SeqLM
from docs import DOCS                 # the six passages above, saved as docs.py

split = lambda t: [s.strip() for s in re.split(r"(?<=[.!?])\\s+", t) if s.strip()]

# 1-2. Summed TF-IDF against length-normalised TF-IDF on one document.
sents = split(DOCS[2])
X = TfidfVectorizer().fit_transform(sents)
summed = np.asarray(X.sum(axis=1)).ravel()
lengths = np.array([len(s.split()) for s in sents])
normed = summed / lengths
print("sentence                                               words  summed  per-word")
for i in np.argsort(-summed):
    print(f"{sents[i][:54]:54} {lengths[i]:5d}  {summed[i]:.3f}  {normed[i]:.3f}")
print("top by sum:", np.argmax(summed), "| top by per-word:", np.argmax(normed))

# 3-4. BART copy rate and longest verbatim run, against input length.
name = "facebook/bart-large-cnn"
tok = AutoTokenizer.from_pretrained(name); mod = AutoModelForSeq2SeqLM.from_pretrained(name).eval()
words = lambda s: re.findall(r"[a-z0-9']+", s.lower())
def longest_run(src, out):
    best = 0
    for i in range(len(out)):
        for j in range(len(src)):
            k = 0
            while i + k < len(out) and j + k < len(src) and out[i + k] == src[j + k]: k += 1
            best = max(best, k)
    return best
print("\\ninput words  summary words  copy rate  longest run")
rows = []
for d in DOCS:
    ids = tok(d, return_tensors="pt", truncation=True)
    with torch.no_grad():
        g = mod.generate(**ids, num_beams=4, max_length=60, min_length=15)
    summ = tok.decode(g[0], skip_special_tokens=True)
    sw, ow = words(d), words(summ)
    copy = sum(w in set(sw) for w in ow) / len(ow)
    rows.append((len(sw), copy))
    print(f"{len(sw):11d}  {len(ow):13d}  {copy:9.1%}  {longest_run(sw, ow):11d}")
L, C = np.array(rows).T
if C.std() == 0:
    print(f"copy rate is {C[0]:.0%} on all {len(rows)} documents: no length effect to correlate")
else:
    print(f"correlation(length, copy rate) = {np.corrcoef(L, C)[0, 1]:+.2f} over {len(rows)} documents")
print("\\nsummary to fact-check by hand:", summ)
`,
        out: `sentence                                               words  summed  per-word
We will also add a self-service reset link to the help    12  3.436  0.286
Most of the increase came from password reset requests    13  3.434  0.264
The goal is to bring response time under four hours by    12  3.434  0.286
Our support team received 4,200 tickets in June, up fr    13  3.347  0.257
Average first response time rose to nine hours.            8  2.806  0.351
Two new agents start next week.                            6  2.449  0.408
top by sum: 4 | top by per-word: 3

input words  summary words  copy rate  longest run
         56             30     100.0%           30
         52             31     100.0%           31
         67             29     100.0%           15
         59             30     100.0%           30
         58             33     100.0%           33
         56             30     100.0%           30
copy rate is 100% on all 6 documents: no length effect to correlate

summary to fact-check by hand: The software update fixes a memory leak in the export module. Large reports no longer crash the application after an hour of use. The update also adds a dark mode.`,
        notes: [
          { t: "p", text: "Dividing by length did not fix summed TF-IDF. It replaced one bias with another. Four of the 12- and 13-word sentences are almost tied on the summed score, 3.35 to 3.44, so the winner is decided by the third decimal. The per-word score promoted 'Two new agents start next week.', the shortest sentence and not the main news. A sentence of a few rare words wins on per-word mass. A square-root length penalty, or a floor on length, is the usual compromise. Check it on your own documents before you trust it." },
          { t: "p", text: "BART copied every word on all six documents, and the verbatim runs are 15 to 33 words long: in five of the six the whole summary is one copied stretch. With constant copy rate there is nothing to correlate with length. On short, clean, news-like text this model is an extractive system that writes like an abstractive one. Run the same loop on long transcripts before you conclude it never composes." },
          { t: "p", text: "Step 5 cannot be automated honestly. The printed summary is the one to check by hand against its source. Even a fully copied summary needs the check, because selection can change meaning. This one leaves out that support for the old file format ends in December, which is the one fact a reader has to act on." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a summary that ended mid-sentence",
      body: [
        { t: "p", text: "**Symptom.** A meeting-notes product delivered summaries that stopped partway through a sentence for long meetings." },
        { t: "p", text: "**Mechanism.** The transcript exceeded the model's input limit and was truncated silently, and the output hit its own length cap before a sentence ended. Nothing checked either." },
        { t: "p", text: "**Fix.** Long inputs are chunked and summarised hierarchically, generation length is set from the input, and outputs are checked for a complete final sentence." }
      ] }
  ],

  takeaways: [
    "Summed TF-IDF ranked an irrelevant sentence (1.7321) above a relevant one (1.6014); term rarity is a weak proxy for importance, and summing also favours long sentences.",
    "TextRank replaces rarity with graph centrality — how similar a sentence is to the rest of the document — and still needs no training.",
    "`pipeline(\"summarization\")` was removed in transformers 5.x; call `AutoModelForSeq2SeqLM.generate()` directly.",
    "BART-large-cnn hit a 100% copy rate on two of three inputs, with a 57-word verbatim run on one; its only novel tokens elsewhere were malformed merges like `inq3`.",
    "Copy rate depends on the input as much as the architecture, and it takes ten lines to measure — so measure it on your documents.",
    "ROUGE is recall-oriented n-gram overlap; it rewards copying, penalises correct paraphrase, and cannot see a hallucinated fact.",
    "Extraction is faithful by construction, which in a regulated domain is often worth more than fluency."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why did the TF-IDF scorer rank the weather sentence above the attention sentence?",
      options: ["A bug in the vectoriser", "TF-IDF rewards rare terms", "The sentence was shorter", "Stopwords were not removed"],
      answer: 1,
      why: "It scored 1.7321 against 1.6014. The objective measures term rarity, and the one deletable sentence in the document happened to contain the rarest words. Nothing in summed TF-IDF asks which sentence carries the argument — rarity is being used as a proxy for importance, and the two come apart routinely." },
    { stem: "What did measuring BART's output on a rambling transcript reveal?",
      options: ["It paraphrased the transcript heavily", "It copied 57 words verbatim and stopped", "It hallucinated new facts", "It failed to produce any output"],
      answer: 1,
      why: "Copy rate was 100%, the longest verbatim run was the whole 57-word output, and it ended at 'the person who used to'. That is truncation rather than summarisation — the input was outside the news distribution BART was fine-tuned on, and the model fell back on copying." },
    { stem: "Why is ROUGE recall-oriented rather than precision-oriented?",
      options: ["Recall is easier to compute", "Omission is the failure to penalise", "To match how BLEU is defined", "Precision is undefined for summaries"],
      answer: 1,
      why: "A summary that drops the main finding has failed, so the metric asks what fraction of the n-grams were produced. Precision alone would reward a one-word summary. Most reported ROUGE numbers are F1, combining both, but the recall orientation is what the name records." },
    { stem: "Which property makes extraction attractive in a regulated domain?",
      options: ["It achieves higher ROUGE scores", "Each sentence traces to its source", "It runs much faster at inference", "Its output reads more fluently"],
      answer: 1,
      why: "Faithfulness comes from construction, not from the model behaving well — an extractive summary cannot assert anything the source did not. That removes the verification step entirely, which usually dominates the true cost of deploying a generative summariser." }
  ] },

  interview: { title: "Interview", sub: "Summarisation", questions: [
    { level: "Core", q: "What is the difference between extractive and abstractive summarisation?",
      strong: "Extraction selects source sentences and is faithful by construction; abstraction generates and can hallucinate.",
      answer: [{ t: "p", text: "Extraction scores the sentences already present and emits the top few, so every output word came from the input and the summary cannot assert anything the source did not. Abstraction runs an encoder-decoder and generates token by token, so it can compress across sentences and read fluently, but it can also state things the document never said. The practical difference is the review cost: an extractive summary needs no factuality check because each sentence carries a source offset, while a generated one needs either a human or an entailment model verifying each claim. One thing worth knowing is that the line blurs in practice — I measured `bart-large-cnn` and got a 100% copy rate on two of three inputs, with a 20-word verbatim run on clean prose. The architecture is abstractive; the behaviour on short or out-of-distribution input often is not." }] },
    { level: "Core", q: "How would you evaluate a summarisation system?",
      strong: "ROUGE for regression testing, plus a faithfulness check, because ROUGE cannot see hallucination.",
      answer: [{ t: "p", text: "ROUGE-1, ROUGE-2 and ROUGE-Lsum against reference summaries, as the automatic number — it is cheap and comparable to published work, so it is what I would gate a pull request on. But I would not ship on ROUGE alone, for two reasons I can demonstrate. It rewards copying, because the references were written from the source, so a verbatim extractor scores well and a correct paraphrase scores worse for choosing different words. And it is blind to hallucination: an invented sentence built from common words scores respectably. So I would pair it with a faithfulness measure — run an NLI model over each summary sentence against the source and report the entailment rate — and a periodic human evaluation on a sample, rating coverage and correctness. The automatic metrics catch regressions; only the faithfulness check catches the failure that actually matters." }] },
    { level: "Senior", q: "You need to summarise clinical notes for physicians. How do you approach it?",
      strong: "Extractive first, because faithfulness is a hard requirement and extraction gives it by construction.",
      answer: [{ t: "p", text: "I would start extractive and make the case for staying there. In a clinical setting a hallucinated negation — a summary saying a patient has no history of a condition they do have — is a patient-safety event, not a quality metric moving. Extraction makes that class of error impossible by construction, and every sentence can link back to its offset in the note so the physician verifies in one click. That traceability is itself a feature clinicians ask for. If fluency turns out to be a genuine blocker I would move to a constrained generative setup rather than an unconstrained one: fine-tune on in-domain note-summary pairs, run an NLI entailment check of every generated sentence against the source note, and drop or flag any sentence that fails. I would also hold out a set of notes containing negations and measure specifically whether negation survives the summary, because that is the failure that hurts and it is invisible in ROUGE. And I would build the review interface to assume the summary is wrong — the physician should be verifying, not reading." }] }
  ] }
});
