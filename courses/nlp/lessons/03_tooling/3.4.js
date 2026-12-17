/* ============================================================================
   LESSON 3.4 — NLP Evaluation Metrics
   ========================================================================= */
EC.receiveLesson({
  id: "3.4",

  lede: "**BLEU, METEOR and BERTScore all rank `the mat sat on the cat` above a correct paraphrase of `the cat sat on the mat`.** BLEU gives the reversed sentence 0.2857 against the paraphrase's 0.0955. METEOR gives it 0.8519 against 0.4259. BERTScore gives it 0.9704 against 0.9629. Three generations of metric, each fixing the last one's weakness, and none of them notices that subject and object were swapped. This lesson computes the metrics you will meet most often and establishes what each one cannot see.",

  objectives: [
    "Choose between micro, macro and weighted averaging and justify it from the class distribution",
    "Compute ROUGE, BLEU, METEOR, BERTScore, perplexity and QA exact match",
    "Explain why a 97% accurate model can be worthless",
    "Identify what each generation metric is structurally blind to",
    "Build an evaluation suite that reports more than one number"
  ],

  prerequisites: ["3.3", "2.7"],

  blocks: [

    { t: "h2", n: "01", text: "Metrics by task", id: "bytask" },

    {"kind": "layers", "title": "Seven tasks, and the pattern is that each needs a pair", "caption": "Almost no row is one metric, and the pairings are the content. **NER needs strict *and* partial F1, because 1.7 measured a one-token boundary error costing half the span score.** Summarisation and translation both pair an n-gram metric with an embedding one — ROUGE with BERTScore, BLEU with COMET — **because surface overlap and meaning overlap fail on different inputs.** And QA reports exact match alongside token F1 for the same reason.", "items": [{"label": "Classification", "sub": "accuracy, F1, precision, recall, AUC-ROC", "tone": "good", "side": "§02"}, {"label": "NER", "sub": "entity-level F1, strict AND partial", "tone": "accent", "side": "1.7"}, {"label": "Summarisation", "sub": "ROUGE-1/2/L, plus BERTScore", "tone": "accent", "side": "§03"}, {"label": "Translation", "sub": "BLEU, chrF, COMET, BERTScore", "tone": "accent", "side": "2.7"}, {"label": "Question answering", "sub": "exact match AND token-overlap F1", "tone": "accent", "side": "§04"}, {"label": "Generation / similarity", "sub": "perplexity; Spearman and Pearson", "tone": "good", "side": "§05"}], "t": "diagram", "id": "dg-3_4-01-0"},











    { t: "table",
      head: ["Task", "Primary metrics"],
      rows: [
        ["Classification", "Accuracy, F1, precision, recall, AUC-ROC"],
        ["NER", "Entity-level F1, strict and partial"],
        ["Summarisation", "ROUGE-1, ROUGE-2, ROUGE-L, BERTScore"],
        ["Translation", "BLEU, chrF, COMET, BERTScore"],
        ["Text generation", "Perplexity, BLEU, ROUGE, human evaluation"],
        ["Question answering", "Exact match, token-overlap F1"],
        ["Similarity", "Spearman and Pearson correlation"]
      ] },

    { t: "h2", n: "02", text: "The averaging choice decides the number", id: "averaging" },

    {"kind": "trace", "title": "The same predictions scored four ways, from 0.5504 to 0.9700", "caption": "950 / 40 / 10 documents, class 0 perfect, half of class 1, **none of class 2** — and the model is a 0.97 or a 0.55 depending entirely on the averaging. **Micro equals accuracy in single-label multiclass and is dominated by the largest class. Weighted tracks accuracy closely and hides the same things.** Only **macro** exposes the failed rare class, because every class counts equally regardless of size. **And per-class is the row to always report: the averages exist to compress it, and the compression is where the information goes.**", "left": "metric", "codeW": 160, "vars": ["value", "what it is reporting"], "steps": [{"code": "accuracy", "state": ["0.9700", "class 0 is 95% of the data"], "tone": "crit"}, {"code": "micro F1", "state": ["0.9700", "identical, by construction"], "changed": [0, 1], "tone": "crit"}, {"code": "weighted F1", "state": ["0.9619", "hides the same things"], "changed": [0, 1], "tone": "crit"}, {"code": "macro F1", "state": ["0.5504", "class 2 scored 0.0000"], "changed": [0, 1], "tone": "good"}, {"code": "per class, recall", "state": ["1.00 / 0.50 / 0.00", "the actual result"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-3_4-02-1"},











    { t: "p", text: "A three-class problem: 950 documents in class 0, 40 in class 1, 10 in class 2. The model gets class 0 perfect, half of class 1, and **none** of class 2." },

    /* program:1 */ { t: "code", lang: "python", title: "One class never predicted (executed)", code: `from sklearn.metrics import classification_report, accuracy_score, f1_score
y = [0] * 950 + [1] * 40 + [2] * 10
p = [0] * 950 + [1] * 20 + [0] * 20 + [0] * 10          # half of class 1 found, none of class 2
print(classification_report(y, p, digits=4, zero_division=0))
print(f"accuracy {accuracy_score(y, p):.4f}")
for avg in ("micro", "macro", "weighted"): print(f"{avg:8s} F1 {f1_score(y, p, average=avg):.4f}")`,
      out: `              precision    recall  f1-score   support

           0     0.9694    1.0000    0.9845       950
           1     1.0000    0.5000    0.6667        40
           2     0.0000    0.0000    0.0000        10

    accuracy                         0.9700      1000
   macro avg     0.6565    0.5000    0.5504      1000
weighted avg     0.9609    0.9700    0.9619      1000

accuracy 0.9700
micro    F1 0.9700
macro    F1 0.5504
weighted F1 0.9619` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "97% accurate, and one class never predicted at all",
      body: [{ t: "p", text: "Accuracy is **0.9700**. Micro F1 is **0.9700** — identical, because in single-label multiclass they are the same quantity by construction, so reporting both tells you nothing twice. Weighted F1 is **0.9619**, barely moved, because it weights by support and class 2 has almost none. Only **macro F1 at 0.5504** reflects that an entire class is being missed completely. If class 2 is fraud, or a safety-critical category, three of your four numbers are actively misleading and the fourth is the one nobody puts on the dashboard." }] },

    { t: "dl", items: [
      ["Micro", "Pool all true positives, false positives and false negatives, then compute once. Equals accuracy in single-label multiclass. Dominated by the largest class."],
      ["Macro", "Compute per class, then average unweighted. Every class counts equally regardless of size — the only average that exposes a failed rare class."],
      ["Weighted", "Per class, averaged by support. A compromise that in practice tracks accuracy closely and hides the same things."],
      ["Per class", "No averaging. Always report this too — the averages exist to compress it, and the compression is where the information goes."]
    ] },

    { t: "h2", n: "03", text: "ROUGE, checked by hand", id: "rouge" },

    {"kind": "trace", "title": "Five words out of six: ROUGE-1 is 0.833", "caption": "Both sentences have six tokens and share five, so ROUGE-1 precision and recall are both **5/6 = 0.833**. Three of five bigrams match, so ROUGE-2 is **0.600**. **The numbers depend on how the text is split into tokens and whether a stemmer is used**, so a ROUGE figure is only comparable with another produced by the same settings, and papers do not always state them.", "left": "variant", "codeW": 150, "vars": ["measured", "quoted"], "steps": [{"code": "rouge1", "state": ["P=R=F1=0.833", "0.857"], "tone": "warn"}, {"code": "rouge2", "state": ["P=R=F1=0.600", "-"], "changed": [0, 1], "tone": "good"}, {"code": "rougeL", "state": ["P=R=F1=0.833", "-"], "changed": [0], "tone": "good"}, {"code": "the cause", "state": ["a different token split", "not a different system"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-3_4-03-2"},











    { t: "code", lang: "python", title: "the ROUGE example", code:
"from rouge_score import rouge_scorer\n\nscorer = rouge_scorer.RougeScorer([\"rouge1\", \"rouge2\", \"rougeL\"],\n                                  use_stemmer=True)\nscores = scorer.score(\"The cat sat on the mat.\",\n                      \"The cat is on the mat.\")\nfor metric, v in scores.items():\n    print(f\"{metric}: P={v.precision:.3f} R={v.recall:.3f} F1={v.fmeasure:.3f}\")" },

    { t: "out", text:
`rouge1: P=0.833 R=0.833 F1=0.833
rouge2: P=0.600 R=0.600 F1=0.600
rougeL: P=0.833 R=0.833 F1=0.833` },

    { t: "callout", kind: "warn", title: "Check a metric by hand once",
      body: [{ t: "p", text: "Both sentences have six tokens. Five overlap (*the* twice, plus *cat*, *on*, *mat*), so precision and recall are both 5/6 = **0.8333**. For ROUGE-2, three of the five bigrams match: 0.600. ROUGE-L uses the longest common subsequence, *the cat … on the mat*, five tokens again. If you cannot derive a metric by hand on one example, you cannot debug it when it moves unexpectedly." }] },

    { t: "h2", n: "04", text: "QA: exact match and token F1", id: "qa" },

    {"kind": "trace", "title": "Normalisation makes three wrong-looking answers exactly right", "caption": "SQuAD-style evaluation **lowercases, strips articles and punctuation, and collapses whitespace before comparing** — so `'arthur samuel'` and `'The Arthur Samuel'` both score **exact match True**, which is the correct behaviour and surprises people. The two metrics then split on the interesting cases: **an answer that is too long and one that is too short both score EM False and F1 0.6667**, so **F1 is what distinguishes a near-miss from `'Alan Turing'` at 0.0000.**", "left": "prediction", "codeW": 190, "vars": ["exact match", "token F1"], "steps": [{"code": "'Arthur Samuel'", "state": ["True", "1.0000"], "tone": "good"}, {"code": "'arthur samuel'", "state": ["True", "1.0000"], "changed": [0], "tone": "good", "note": "lowercased"}, {"code": "'The Arthur Samuel'", "state": ["True", "1.0000"], "tone": "good", "note": "article stripped"}, {"code": "'Arthur Samuel in 1959' / 'Samuel'", "state": ["False", "0.6667"], "changed": [0, 1], "tone": "warn"}, {"code": "'Alan Turing'", "state": ["False", "0.0000"], "changed": [1], "tone": "crit"}], "t": "diagram", "id": "dg-3_4-04-3"},











    { t: "p", text: "SQuAD-style evaluation normalises before comparing — lowercase, strip articles and punctuation, collapse whitespace — then reports exact match and token-overlap F1 side by side." },

    /* program:2 */ { t: "code", lang: "python", title: "Exact match and token F1 (executed)", code: `import re, string
from collections import Counter
def normalise(s):
    s = "".join(c for c in s.lower() if c not in string.punctuation)
    return re.sub(r"\\b(a|an|the)\\b", " ", s).split()
def token_f1(pred, gold):
    p, g = normalise(pred), normalise(gold); common = sum((Counter(p) & Counter(g)).values())
    return 0.0 if not common else 2 * common / (len(p) + len(g))
gold = "Arthur Samuel"
for pred in ("Arthur Samuel", "Arthur Samuel in 1959", "arthur samuel", "The Arthur Samuel", "Samuel", "Alan Turing"):
    print(f"{pred:24s} exact {normalise(pred) == normalise(gold)!s:6s} F1 {token_f1(pred, gold):.4f}")`,
      out: `Arthur Samuel            exact True   F1 1.0000
Arthur Samuel in 1959    exact False  F1 0.6667
arthur samuel            exact True   F1 1.0000
The Arthur Samuel        exact True   F1 1.0000
Samuel                   exact False  F1 0.6667
Alan Turing              exact False  F1 0.0000` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "Why both numbers are reported",
      body: [{ t: "p", text: "Exact match is binary and unforgiving: *Arthur Samuel in 1959* is a correct answer with extra context and scores **0**. Token F1 gives it 0.6667, which is closer to fair. But F1 alone is too generous — *Samuel* also scores 0.6667, and a bare surname is a materially worse answer than a correct one with a trailing date. Neither number is right on its own, which is exactly why SQuAD reports both. Note also what normalisation buys: *The Arthur Samuel* counts as an **exact** match because the article is stripped, which is the difference between measuring answers and measuring formatting." }] },

    { t: "h2", n: "05", text: "Perplexity", id: "perplexity" },

    {"kind": "trace", "title": "The repeated word scores best, and the grammatical nonsense scores worst", "caption": "**`the the the the the the the the` gets perplexity 16.59 — by far the best score in the table — and `Colorless green ideas sleep furiously` gets 6413.36.** Which is exactly what perplexity measures: **how predictable the text is, not how good it is.** Degenerate repetition is maximally predictable. And **it is not comparable across models with different tokenisers**: two models scoring 20 and 25 on the same text are not ranked unless they share a vocabulary, because the per-token normalisation depends on the split.", "left": "text", "codeW": 220, "vars": ["gpt2 perplexity", "what that means"], "steps": [{"code": "'the the the the the the the the'", "state": ["16.59", "maximally predictable"], "tone": "crit", "note": "the best score here"}, {"code": "'The cat sat on the mat.'", "state": ["90.24", "ordinary English"], "changed": [0, 1], "tone": "good"}, {"code": "'The quick brown fox jumps...'", "state": ["162.47", "ordinary, less common"], "changed": [0, 1], "tone": "good"}, {"code": "'asdf qwer zxcv hjkl poiu mnbv'", "state": ["791.05", "non-words"], "changed": [0, 1], "tone": "warn"}, {"code": "'Colorless green ideas sleep furiously.'", "state": ["6413.36", "grammatical, meaningless"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-3_4-05-4"},











    { t: "p", text: "Perplexity is the exponential of the mean negative log-likelihood — the model's effective branching factor, or how many equally-likely words it was choosing between on average. Lower is better, and it needs no reference text, which is what makes it useful for language models." },

    { t: "math", tex: "\\text{PPL}(X) = \\exp\\!\\left(-\\frac{1}{N}\\sum_{i=1}^{N} \\log p_\\theta(x_i \\mid x_{<i})\\right)" },

    /* program:3 */ { t: "code", lang: "python", title: "GPT-2's perplexity on five texts (executed)", code: `import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
tok = AutoTokenizer.from_pretrained("gpt2"); gpt2 = AutoModelForCausalLM.from_pretrained("gpt2").eval()
for text in ("The cat sat on the mat.", "The quick brown fox jumps over the lazy dog.", "Colorless green ideas sleep furiously.",
             "asdf qwer zxcv hjkl poiu mnbv", "the the the the the the the the"):
    ids = tok(text, return_tensors="pt")["input_ids"]
    with torch.no_grad(): loss = gpt2(ids, labels=ids).loss
    print(f"{torch.exp(loss).item():8.2f}  {text}")`,
      out: `   90.24  The cat sat on the mat.
  162.47  The quick brown fox jumps over the lazy dog.
 6413.36  Colorless green ideas sleep furiously.
  791.05  asdf qwer zxcv hjkl poiu mnbv
   16.59  the the the the the the the the` } /* end program:3 */,

    { t: "callout", kind: "trap", title: "The best score went to the worst text",
      body: [{ t: "p", text: "*the the the the the the the the* scored **16.59** — by far the lowest perplexity in the set, five times better than an ordinary English sentence. Repetition is trivially predictable, and perplexity rewards predictability, so degenerate repetition is a perplexity *optimum*. This is precisely the failure mode greedy decoding falls into, and it is why you cannot tune a generator on perplexity alone. There is a second oddity worth noting: Chomsky's grammatical-but-meaningless *Colorless green ideas sleep furiously* scored **6413**, far worse than keyboard mash at 791 — GPT-2 tokenises gibberish into subword fragments that become locally predictable once begun, while a sequence of real words in an unprecedented combination surprises it at every step." }] },

    { t: "p", text: "Perplexity is also not comparable across models with different tokenisers. Two models scoring 20 and 25 on the same text are not ranked unless they share a vocabulary, because the per-token normalisation depends on how the text was split. Byte-level and word-level models are especially incomparable." },

    { t: "h2", n: "06", text: "METEOR and BERTScore", id: "meteor" },

    {"kind": "flow", "title": "One fixes BLEU's matching; the other abandons matching", "caption": "**METEOR keeps string comparison and widens it: stem matches, WordNet-synonym matches, and a fragmentation penalty for word order** — so *movie* can match *film* and a reordered translation is penalised explicitly rather than silently through n-gram counts. **BERTScore drops string matching entirely and greedily aligns contextual embeddings**, which is why it scores 2.4's paraphrase pair where BLEU and ROUGE score zero — **and why it needs a model, a GPU and a version pin to be reproducible.**", "cols": 3, "nodes": [{"id": "m", "label": "METEOR: stems + WordNet synonyms", "sub": "movie can match film", "tone": "good"}, {"id": "f", "label": "Plus a fragmentation penalty", "sub": "word order, explicitly", "tone": "good"}, {"id": "b", "label": "BERTScore: align embeddings greedily", "sub": "no string matching at all", "tone": "violet"}, {"id": "p", "label": "So it scores a paraphrase", "sub": "which BLEU and ROUGE hardly see", "tone": "violet"}, {"id": "c", "label": "At the cost of a model and a version pin", "sub": "or the number is not reproducible", "tone": "warn"}], "edges": [["m", "f"], ["b", "p"], ["p", "c"]], "t": "diagram", "id": "dg-3_4-06-5"},











    { t: "p", text: "Both were designed to fix BLEU's surface matching. METEOR adds stem and WordNet-synonym matching plus a fragmentation penalty for word order; BERTScore abandons string matching entirely and greedily aligns contextual embeddings." },

    { t: "code", lang: "python", title: "BERTScore, raw and rescaled", code:
"from bert_score import score\n\nP, R, F1 = score([\"It's a lovely day outside\"],\n                 [\"The weather is beautiful today\"],\n                 lang=\"en\", model_type=\"roberta-large\")\nprint(f\"raw      {F1.item():.4f}\")\n\n# raw scores are squeezed into a narrow high band, so the authors\n# recommend rescaling against the score of unrelated sentences\nP, R, F1 = score([\"It's a lovely day outside\"],\n                 [\"The weather is beautiful today\"],\n                 lang=\"en\", model_type=\"roberta-large\",\n                 rescale_with_baseline=True)\nprint(f\"rescaled {F1.item():.4f}\")", out: `raw      0.9342
rescaled 0.6099`,
      caption: "The two sentences share only the word *day* (inside *today*), and the paraphrase still scores 0.9342. But raw scores are high for everything: four pairs of unrelated sentences tried with the same model scored between 0.84 and 0.88. Report the rescaled value." },

    { t: "h2", n: "07", text: "The test every metric fails", id: "failure" },

    { t: "p", text: "One reference sentence, three candidates: an exact match, a correct paraphrase sharing no content words, and the same sentence with subject and object swapped so it means something false." },

    { t: "table",
      head: ["Candidate", "Case", "BLEU", "METEOR", "BERTScore"],
      rows: [
        ["the cat sat on the mat", "exact", "1.0000", "0.9977", "1.0000"],
        ["the cat sits on the mat", "inflection", "0.2541", "0.8067", "0.9916"],
        ["the feline rested on the rug", "correct paraphrase", "0.0955", "0.4259", "0.9629"],
        ["the mat sat on the cat", "reversed meaning", "0.2857", "0.8519", "0.9704"]
      ] },

    /* program:4 */ { t: "code", lang: "python", title: "One reference, four candidates, three metrics (executed)", code: `from bert_score import score
from nltk.translate.bleu_score import SmoothingFunction, sentence_bleu
from nltk.translate.meteor_score import meteor_score
reference = "the cat sat on the mat"
candidates = ["the cat sat on the mat", "the cat sits on the mat",
              "the feline rested on the rug", "the mat sat on the cat"]
same = [reference] * len(candidates)
raw = score(candidates, same, lang="en", model_type="roberta-large")[2]
rescaled = score(candidates, same, lang="en", model_type="roberta-large", rescale_with_baseline=True)[2]
print(f"{'candidate':30} {'BLEU':>7} {'METEOR':>7} {'BERTScore':>9} {'rescaled':>9}")
for c, r, s in zip(candidates, raw, rescaled):
    bleu = sentence_bleu([reference.split()], c.split(), smoothing_function=SmoothingFunction().method1)
    meteor = meteor_score([reference.split()], c.split())
    print(f"{c:30} {bleu:7.4f} {meteor:7.4f} {r.item():9.4f} {s.item():9.4f}")`,
      out: `candidate                         BLEU  METEOR BERTScore  rescaled
the cat sat on the mat          1.0000  0.9977    1.0000    1.0000
the cat sits on the mat         0.2541  0.8067    0.9916    0.9504
the feline rested on the rug    0.0955  0.4259    0.9629    0.7802
the mat sat on the cat          0.2857  0.8519    0.9704    0.8246` } /* end program:4 */,

    { t: "callout", kind: "crit", title: "Each metric fixed the last one's problem and kept this one",
      body: [{ t: "p", text: "**BLEU** ranks the reversed sentence (0.2857) nearly three times above the correct paraphrase (0.0955): surface overlap, exactly as designed. **METEOR** fixes inflection, lifting *sits* for *sat* from 0.2541 to 0.8067, but still puts the reversed meaning (0.8519) twice as high as the paraphrase (0.4259). **BERTScore** recognises the paraphrase, scoring it 0.9629, and then rates the reversed sentence *higher*, at 0.9704. Rescaled against a random baseline the two are 0.7802 and 0.8246, in the same order. All the same words are present in very similar contexts, and matching tokens one by one has no reason to care which noun was the subject." }] },

    { t: "diagram", kind: "steps", title: "What each metric generation bought, and what it kept",
      items: [
        { title: "BLEU (2002)", text: "Modified n-gram precision. Cheap, language-independent, reproducible. Blind to synonyms; nearly blind to meaning-changing reordering." },
        { title: "METEOR (2005)", text: "Adds stemming, synonym matching and a fragmentation penalty. Handles inflection well. Still ranks a reversed meaning above a correct paraphrase." },
        { title: "BERTScore (2019)", text: "Greedy alignment over contextual embeddings. Recognises a paraphrase. Scores a reversed meaning higher than a correct one." },
        { title: "Learned metrics (COMET, BLEURT)", text: "Regression models trained on human judgements. Correlate better with people, and inherit whatever their training data contained." }
      ] },

    { t: "callout", kind: "tradeoff", title: "What to actually do about it",
      body: [{ t: "p", text: "None of this means automatic metrics are useless — it means they are *regression detectors*, not quality measures. A drop in BLEU reliably tells you something changed; a rise does not reliably tell you the system got better. So: pick one automatic metric and hold it fixed for CI, report it with the exact tokenisation and tool version, and never compare it across test sets. Then pair it with something that catches what it cannot see — an entailment check for faithfulness, targeted adversarial cases like the swapped-argument sentence above, and periodic human evaluation on a sample. The adversarial cases are cheap and worth the most: you now have one that defeats three metrics at once." }] },

    { t: "code", lang: "python", title: "corpus_bleu and meteor_score, and why the corpus form is not an average",
      code: `from nltk.translate.bleu_score import corpus_bleu, sentence_bleu, SmoothingFunction
from nltk.translate.meteor_score import meteor_score

refs = [[ref1_tokens, ref2_tokens], [ref_tokens]]      # a LIST of references per segment
hyps = [hyp1_tokens, hyp2_tokens]

# CORPUS BLEU IS NOT THE MEAN OF THE SENTENCE BLEUS. It pools the n-gram counts
# across the whole corpus and then takes one geometric mean, so a short
# sentence cannot drag the score the way it does in an average.
corpus_bleu(refs, hyps)                                 # the number to report
corpus_bleu(refs, hyps, weights=(0.5, 0.5))             # BLEU-2 instead of BLEU-4

# sentence_bleu NEEDS SMOOTHING. With no 4-gram match the geometric mean is
# exactly zero, which is why unsmoothed per-sentence BLEU is mostly zeros:
sentence_bleu([ref_tokens], hyp_tokens,
              smoothing_function=SmoothingFunction().method1)

# METEOR aligns on stems and WordNet synonyms, so a correct paraphrase scores:
meteor_score([ref_tokens], hyp_tokens)
#   it also needs tokenised input, and it rewards recall more than BLEU does`,
      caption: "**Corpus BLEU pools the n-gram counts and takes one geometric mean — it is not the average of the sentence scores**, and reporting an average of `sentence_bleu` values gives a different, lower, non-comparable number. Per-sentence BLEU also needs a smoothing function, because a single missing 4-gram sends the geometric mean to exactly zero." },
    { t: "p", text: "**METEOR exists because BLEU cannot see a synonym:** it aligns on stems and WordNet synsets, so a correct paraphrase earns credit that BLEU scores at zero, and it weights recall more heavily. The practical consequence is that the two metrics rank systems differently on paraphrase-heavy output, and quoting one without the other is a choice worth making deliberately." },

    { t: "exercise", kind: "Challenge", title: "Build the suite", difficulty: "core", minutes: 45,
      requirements: [
        "Reproduce the averaging table on your own imbalanced data and find the class where macro and weighted F1 disagree most.",
        "Derive ROUGE-1 by hand for a sentence pair and check it against `rouge_score`. Resolve any difference before trusting the library.",
        "Score a model's outputs with BLEU, METEOR and BERTScore, then rank the sentences by each. Inspect the ten the rankings disagree on most.",
        "Write five adversarial pairs like the swapped-argument case and add them as assertions — each metric must rank the correct sentence above the wrong one.",
        "Measure perplexity on your generator's output and on the reference text. If the output scores lower, check it for repetition before celebrating."
      ],
      hint: "Write each adversarial case as three strings: reference, correct candidate, wrong candidate. Then assert score(correct) > score(wrong) for every metric. The assertion is the test; the scores are only evidence.",
      solution: {
        lang: "python", title: "eval_suite.py",
        code: `import os, math
import numpy as np, torch
from sklearn.metrics import f1_score
from rouge_score import rouge_scorer
from nltk.translate.bleu_score import sentence_bleu, SmoothingFunction
from nltk.translate.meteor_score import meteor_score
from bert_score import BERTScorer
from transformers import GPT2LMHeadModel, GPT2TokenizerFast

# 1. Averaging on imbalanced labels: a model that never predicts the rare class.
rng = np.random.default_rng(0)
y = rng.choice(3, size=1000, p=[0.90, 0.07, 0.03])
pred = np.where(y == 2, 0, y); pred[rng.random(1000) < 0.03] = 0
for avg in ("micro", "macro", "weighted"): print(f"{avg:8} F1 = {f1_score(y, pred, average=avg, zero_division=0):.4f}")
print("per-class F1:", np.round(f1_score(y, pred, average=None, zero_division=0), 4))

# 2. ROUGE-1 by hand against the library.
ref, cand = "the cat sat on the mat", "the cat lay on the mat"
r, c = ref.split(), cand.split()
overlap = sum(min(r.count(w), c.count(w)) for w in set(c))
p_, r_ = overlap / len(c), overlap / len(r)
lib = rouge_scorer.RougeScorer(["rouge1"]).score(ref, cand)["rouge1"].fmeasure
print(f"\\nROUGE-1 by hand F={2 * p_ * r_ / (p_ + r_):.4f}  library F={lib:.4f}")

# 3-4. Adversarial pairs: each metric must rank the right candidate above the wrong one.
bs = BERTScorer(model_type="roberta-large", lang="en")
pairs = [("the cat sat on the mat", "a cat was sitting on the mat", "the mat sat on the cat"),
         ("the drug lowers blood pressure", "blood pressure falls with the drug", "the drug raises blood pressure"),
         ("alice paid bob", "bob was paid by alice", "bob paid alice"),
         ("the meeting is on monday", "monday is when we meet", "the meeting is not on monday"),
         ("take two tablets daily", "two tablets each day", "take twenty tablets daily")]
sm = SmoothingFunction().method1
metrics = {"BLEU": lambda r, h: sentence_bleu([r.split()], h.split(), smoothing_function=sm),
           "METEOR": lambda r, h: meteor_score([r.split()], h.split()),
           "BERTScore": lambda r, h: bs.score([h], [r])[2].item()}
print("\\nreference                         metric       good   wrong  ok?")
fails = {k: 0 for k in metrics}
for ref, good, wrong in pairs:
    for k, f in metrics.items():
        g, w = f(ref, good), f(ref, wrong); fails[k] += g <= w
        print(f"{ref[:32]:32}  {k:9} {g:7.4f} {w:7.4f}  {'ok' if g > w else 'FAIL'}")
print("assertions failed (of 5):", fails)

# 5. Perplexity rewards repetition.
tok = GPT2TokenizerFast.from_pretrained("gpt2"); lm = GPT2LMHeadModel.from_pretrained("gpt2").eval()
def ppl(t):
    ids = tok(t, return_tensors="pt")["input_ids"]
    with torch.no_grad(): return math.exp(lm(ids, labels=ids).loss.item())
print()
for name, t in [("reference", "The council approved the budget and raised spending on public transport."),
                ("generated, repetitive", "The council approved the budget. The council approved the budget. The council approved the budget.")]:
    print(f"perplexity {name:22} {ppl(t):8.2f}")
`,
        out: `micro    F1 = 0.9650
macro    F1 = 0.6550
weighted F1 = 0.9488
per-class F1: [0.981  0.9839 0.    ]

ROUGE-1 by hand F=0.8333  library F=0.8333

reference                         metric       good   wrong  ok?
the cat sat on the mat            BLEU       0.1757  0.2857  FAIL
the cat sat on the mat            METEOR     0.6148  0.8519  FAIL
the cat sat on the mat            BERTScore  0.9716  0.9704  ok
the drug lowers blood pressure    BLEU       0.1221  0.1607  FAIL
the drug lowers blood pressure    METEOR     0.7353  0.7500  FAIL
the drug lowers blood pressure    BERTScore  0.9361  0.9859  FAIL
alice paid bob                    BLEU       0.0707  0.1495  FAIL
alice paid bob                    METEOR     0.4688  0.5000  FAIL
alice paid bob                    BERTScore  0.8980  0.9308  FAIL
the meeting is on monday          BLEU       0.0639  0.2541  FAIL
the meeting is on monday          METEOR     0.3000  0.9490  FAIL
the meeting is on monday          BERTScore  0.9155  0.9752  FAIL
take two tablets daily            BLEU       0.1699  0.1880  FAIL
take two tablets daily            METEOR     0.4688  0.6389  FAIL
take two tablets daily            BERTScore  0.9462  0.9748  FAIL
assertions failed (of 5): {'BLEU': 5, 'METEOR': 5, 'BERTScore': 4}

perplexity reference                 62.64
perplexity generated, repetitive      9.54`,
        notes: [
          { t: "p", text: "A model that never predicted the rare class scored 0.965 micro F1 and 0.949 weighted F1. Only macro F1 (0.655) showed the problem, because it averages the per-class scores, and one of them is exactly zero. Weighted F1 multiplies that zero by a 3% share, so it all but disappears. Report macro F1 whenever a rare class matters." },
          { t: "p", text: "The hand-derived ROUGE-1 matched the library exactly (0.8333): five shared tokens over six on each side. Check a library against a case small enough to compute by hand before trusting it on a corpus." },
          { t: "p", text: "The adversarial suite is the important result. BLEU and METEOR failed all five cases, ranking the reversed, negated or wrong-number sentence above a correct paraphrase. BERTScore failed four of five: it passed only the swapped arguments in 'the cat sat on the mat', and even that by 0.001. Every one of these metrics measures overlap with the reference, so a sentence that keeps the words and flips the meaning wins. That is why such cases belong in the suite as assertions, and why a faithfulness check (NLI, lesson 3.8) is needed alongside them." },
          { t: "p", text: "Repeating one sentence three times gave GPT-2 perplexity 9.54 against 62.64 for the varied reference. A lower perplexity on generated text is not good news until you have checked it for repetition." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a summariser that improved on the metric and got worse",
      body: [
        { t: "p", text: "**Symptom.** A summarisation model's ROUGE score rose after a change, and users said the summaries were worse." },
        { t: "p", text: "**Mechanism.** The change made the model copy longer passages from the source. ROUGE measures overlap with reference summaries, so copying scored well while readability fell." },
        { t: "p", text: "**Fix.** Releases are judged on a human-rated sample alongside automatic metrics, and faithfulness is checked with an NLI model." }
      ] }
  ],

  takeaways: [
    "Accuracy and micro F1 are the same number in single-label multiclass; reporting both is reporting one thing twice.",
    "A model at 0.9700 accuracy scored 0.5504 macro F1 while predicting one class zero times — macro was the only average that showed it.",
    "ROUGE-1 is overlap you can count: five shared tokens out of six is 0.833. Report the tokeniser and stemmer settings with it.",
    "QA reports exact match and token F1 together because EM scores a correct-but-verbose answer 0, and F1 alone rates a bare surname as highly as it.",
    "Perplexity gave 'the the the the...' its best score of 16.59 — repetition is a perplexity optimum, which is why generators cannot be tuned on it.",
    "Perplexity is incomparable across models with different tokenisers.",
    "BERTScore rated a correct paraphrase 0.9629 and a sentence with the reversed meaning 0.9704: it preferred the wrong one.",
    "BLEU, METEOR and BERTScore all fail the swapped-argument test; treat automatic metrics as regression detectors, not quality measures."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "A model scores 0.9700 accuracy and 0.5504 macro F1. What has happened?",
      options: ["A bug in the metric code", "A small class is predicted badly", "The classes are well balanced", "Macro F1 is always the lower"],
      answer: 1,
      why: "Here class 2 had 10 of 1,000 samples and was never predicted, scoring 0.0000 F1. Accuracy and micro F1 are dominated by the 950-sample majority class, and weighted F1 at 0.9619 barely moves because it weights by support. Macro averages classes equally, so one dead class pulls it down hard — which is the whole point of reporting it." },
    { stem: "Why is 'the the the the the the the the' the best-scoring text under perplexity?",
      options: ["A tokenisation artefact", "Repetition is maximally predictable", "'the' is the commonest English word", "It was in GPT-2's training data"],
      answer: 1,
      why: "It scored 16.59 against 90.24 for an ordinary English sentence. Perplexity is exp of mean negative log-likelihood, so a sequence the model can predict with near-certainty scores very low. Degenerate repetition is therefore a perplexity optimum, which is exactly the failure mode greedy decoding produces — and the reason perplexity cannot be a generator's objective." },
    { stem: "BERTScore rates a correct paraphrase 0.9629 and a reversed meaning 0.9704. Why?",
      options: ["A bug in the implementation", "Same words in similar contexts", "roberta-large is too small", "The baseline rescaling was off"],
      answer: 1,
      why: "'The cat sat on the mat' and 'The mat sat on the cat' share every token, and greedy alignment over embeddings has no mechanism for checking which noun filled which argument slot. The order stays the same after baseline rescaling, 0.7802 against 0.8246. BERTScore recognises a paraphrase that BLEU misses; it does not solve this problem." },
    { stem: "What follows from three metrics failing the same adversarial example?",
      options: ["Switch to plain accuracy", "Treat them as regression alarms", "Average the three metrics", "Use human evaluation only"],
      answer: 1,
      why: "A drop in the metric reliably means something changed; a rise does not reliably mean the system improved, because the metric is blind in known directions. The practical response is to fix one metric for CI with its exact configuration, add cheap adversarial assertions covering the known blind spots, and sample for human evaluation." }
  ] },

  interview: { title: "Interview", sub: "Evaluation", questions: [
    { level: "Core", q: "When would you report macro F1 rather than accuracy?",
      strong: "Whenever classes are imbalanced and the rare classes matter — accuracy hides a dead class entirely.",
      answer: [{ t: "p", text: "Whenever the class distribution is skewed and the small classes are the ones you care about, which in practice is most real problems — fraud, defects, safety categories, anything rare and expensive. I ran a case with 950, 40 and 10 samples across three classes where the model never predicted the smallest class at all: accuracy was 0.9700, micro F1 was 0.9700 — identical, because in single-label multiclass they're the same quantity — and weighted F1 was 0.9619. Only macro F1, at 0.5504, showed that a class had been completely abandoned. Macro averages the per-class F1 without weighting by support, so a rare class counts as much as a common one. I'd also always print the per-class report alongside, because the averages exist to compress it and the compression is where the information goes. The one caution is that macro F1 can be noisy when a class has very few test examples — a couple of samples moving changes it a lot — so I report support counts with it." }] },
    { level: "Senior", q: "How would you evaluate a summarisation or translation system end to end?",
      strong: "One fixed automatic metric for CI, plus faithfulness checks, adversarial cases and sampled human evaluation.",
      answer: [{ t: "p", text: "I'd start from what the automatic metrics can't see, because that determines what else the suite needs. I've measured BLEU, METEOR and BERTScore on a reference sentence against a correct paraphrase and against the same sentence with subject and object swapped. BLEU preferred the reversed sentence, 0.2857 to 0.0955. METEOR also preferred it, 0.8519 to 0.4259. BERTScore preferred it as well, 0.9704 to 0.9629. So none of the three notices a meaning-inverting reordering. Given that, I'd treat the automatic metric as a regression detector: pick one, fix the tokenisation and tool version, use sacrebleu so the configuration is recorded in a signature, and gate on movement rather than on the absolute value — and never compare the number across test sets or language pairs. Around it I'd put three things: an entailment check running an NLI model over each output sentence against the source, which is what actually catches hallucination; a set of adversarial assertions covering the known blind spots, starting with swapped arguments and negation, which are cheap and each defeat several metrics at once; and periodic human evaluation on a sample, which is the only thing that measures quality rather than proxying it. The automatic number tells me when to look. It doesn't tell me the system is good." }] },
    { level: "Senior", q: "A teammate reports their model improved perplexity from 25 to 18. What do you ask?",
      strong: "Whether the tokeniser changed, and whether the output has become repetitive.",
      answer: [{ t: "p", text: "Two questions. First: did the tokenizer or vocabulary change? Perplexity is normalised per token, so it isn't comparable across models that split text differently — a model with a larger vocabulary has fewer, harder predictions per sentence and a byte-level model has many easy ones, and comparing their perplexities directly is meaningless. If the tokenizer changed, the number moved for free. Second: has the output become more repetitive? Perplexity rewards predictability, and degenerate repetition is a perplexity optimum, not a failure of it. I measured 'the the the the the the the the' at 16.59 on GPT-2 against 90.24 for an ordinary English sentence — repeating one token scores five times better than real language. So a generator that's collapsing toward repetitive output will show improving perplexity the whole way down. I'd ask to see sampled generations next to the number, plus a repetition statistic like the rate of repeated n-grams, and some task-level measure of whether the output is actually more useful. If the tokenizer is unchanged and the samples look healthy, then 25 to 18 is a real improvement and a substantial one." }] }
  ] }
});
