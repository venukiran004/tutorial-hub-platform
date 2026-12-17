"""Corrects the 100 interview answers and adds a level, a follow-up and a misconception to each.
Run from the repo root on the original files (git show HEAD:...), so it can be repeated."""
import json, re, subprocess
D = "courses/nlp/lessons/interview/01_iv_nlp/"
src = lambda n: open(f".build/nlp/iv/{n}.py", encoding="utf8").read().rstrip()
R = {}   # question -> [(old, new), ...]; every old must occur
def r(n, *pairs): R[str(n)] = [(pairs[i], pairs[i+1]) for i in range(0, len(pairs), 2)]
r(1, "Modern pipelines skip many of these steps", "This is the classical pipeline. Modern pipelines skip many of these steps")
r(6, "Slightly better (captures global stats)", "Similar: with matched settings the differences are small (Levy et al., 2015)")
r(7, '"unhappiness" → ["un", "happiness"] or ["un", "hap", "pi", "ness"]', '"unhappiness" → `un ##ha ##pp ##iness` (BERT) or `un h appiness` (GPT-2): the pieces are frequent strings, not always morphemes',
  "Similar but maximises likelihood of training data (used by BERT)", "Like BPE, but merges the pair with the highest count(ab) / (count(a) × count(b)) (used by BERT)",
  "Language-agnostic, treats input as raw Unicode (used by T5, LLaMA)", "A library that runs BPE or Unigram directly on raw text, with spaces kept as a symbol (used by T5 and LLaMA 1–2)")
r(8, "BiLSTM-CRF", "CRF over word shape, suffixes and neighbouring words", "GPT-4 with structured output", "An LLM with structured output")
r(9, r"\text{Perplexity} = 2^{H(p)} = 2^{-\frac{1}{N}\sum_{i=1}^{N}\log_2 p(w_i)}", r"\text{Perplexity} = 2^{H} = 2^{-\frac{1}{N}\sum_{i=1}^{N}\log_2 p(w_i \mid w_{<i})}",
  "Comparing language models (GPT-2: ~20 perplexity on WikiText)", "Comparing language models on the same text and tokenization. The GPT-2 paper reports 18.3 on WikiText-2 for its largest model and 29.4 for its smallest")
r(14, "total compute is same as single-head", "total compute is about the same as one full-width head")
r(15, "GPT-4, LLaMA, Mistral, Claude, Gemini", "GPT, LLaMA, Mistral, Qwen", "which is why all modern LLMs (GPT, LLaMA, Claude) are decoder-only", "which is why most large language models are decoder-only")
r(17, "Few-shot / prompt-based", "Prompting or few-shot; fine-tuning is also possible")
r(19, "If the largest eigenvalue < 1, gradients", "If the repeated factor (weight matrix × activation slope) has norm below 1, gradients", "information flows through with only element-wise operations (no matrix multiply)", "information flows through with only element-wise operations (no repeated matrix multiply)")
r(21, r"\(O(t^2)\) per token → \(O(n^3)\) total for \(n\) tokens", r"each step recomputes attention for all \(t\) tokens, \(O(t^2)\) → \(O(n^3)\) total for \(n\) tokens",
  r"2 × num_layers × \(d_{model}\) × seq_len × batch_size × sizeof(dtype)", r"2 × layers × KV heads × head size × seq_len × batch × bytes per number. With full multi-head attention, KV heads × head size = \(d_{model}\)",
  "For LLaMA-70B, KV-cache for 4K context ≈ 2.5 GB per request", "LLaMA 2 70B (80 layers, 8 KV heads of size 128, 16-bit) at 4,096 tokens: 2 × 80 × 8 × 128 × 4,096 × 2 bytes ≈ **1.3 GB** per request. Without grouped KV heads it would be 8 times that")
r(22, r"\(O(N^2 d^2 / M)\) vs \(O(N^2)\) HBM accesses", r"\(O(N^2 d^2 / M)\) HBM accesses vs \(O(Nd + N^2)\)", "2-4× faster, exact", "2-4× faster in the paper's GPU tests, exact")
r(24, "If the large model agrees, accept all \\(k\\) tokens in one step:", "Draft tokens are accepted from left to right until the first rejection:",
  "2-3× with no quality loss (mathematically equivalent to sampling from large model)", "the papers report about 2-3×; the output has the same distribution as sampling from the large model")
r(25, "2-4× higher throughput", "2-4× higher throughput in the paper's tests")
r(26, "extrapolates to longer sequences (with NTK-aware scaling)", "can be extended to longer sequences by rescaling the frequencies (NTK-aware scaling, YaRN)")
BPE = '''Corpus counts: low ×5, lower ×2, newest ×6, widest ×3

Step 1: Start from characters plus an end-of-word symbol
        "low" → l o w </w>

Step 2: Count all adjacent pairs, weighted by word count
        (e, s): 9   (s, t): 9   (t, </w>): 9   (l, o): 7 ...

Step 3: Merge the most frequent pair everywhere (ties: first seen)
        (e, s) → "es"

Step 4: Repeat until the vocabulary has the size you want
        next merges:  es+t → "est",  est+</w> → "est</w>",  l+o → "lo",  lo+w → "low"

After 6 merges:  low → low </w>     lower  → low e r </w>
                 newest → ne w est</w>     widest → w i d est</w>'''
r(31, "97% performance, 60% faster, 40% smaller", "97% of BERT's GLUE performance, 60% faster, 40% smaller (the authors' figures)")
r(32, "recent research shows FFN layers store knowledge", "editing FFN weights can change a stored fact, though this is not the whole picture", "better than GELU", "often slightly better than GELU at equal parameters")
r(33, "used in all modern LLMs", "used in most modern LLMs")
r(34, r"\(2^{H(p)}\)", r"\(2^{H}\), with \(H\) in bits per token", "**F1 (token-level)** | NER, QA", "**F1 (token-level)** | NER, QA") if False else r(34, r"\(2^{H(p)}\)", r"\(2^{H}\), with \(H\) in bits per token", "**F1 (token-level)**", "**F1 (token overlap)**", "NER, QA", "Extractive QA (for NER use entity-level F1)")
r(36, "Static (same mask each epoch)", "Mostly static (masks fixed when the data was prepared, with 10 copies)", "+2-4% on most benchmarks", "Higher on GLUE, RACE and SQuAD", "Removed (no improvement)", "Removed (no loss in quality)")
r(38, "works surprisingly well", "works well for related languages", "100 languages, 270M params,", "100 languages, 270M (base) or 550M (large) parameters,")
r(39, "SpanBERT + higher-order inference achieves near-human performance", "SpanBERT with span ranking reports 79.6 CoNLL F1 on OntoNotes, and later sequence-to-sequence models pass 80. Long documents and cases that need world knowledge remain hard")
r(40, "Always faithful (copies source)", "Copies the source, but can mislead by dropping context")
r(42, "$1M–$100M+", "Highest, by orders of magnitude", "$10–$10K", "Moderate; low with LoRA", "$0.001/query", "None up front; paid on every query", "less need for fine-tuning", "less need for fine-tuning on general tasks")
r(43, "8× more than dense equivalent, but same compute (same FLOPs)", "several times the active parameters; compute per token follows the active ones", "Switch Transformer, GPT-4 (rumored)", "Switch Transformer, DeepSeek-V3 (671B total, 37B active)", "(typically \\(k=2\\))", "(2 in Mixtral, 8 in DeepSeek-V3)")
r(45, r"L(N, D) \propto \frac{1}{N^{0.076}} + \frac{1}{D^{0.095}}", r"L(N) \propto N^{-0.076} \ (D \text{ not limiting}), \qquad L(D) \propto D^{-0.095} \ (N \text{ not limiting})",
  "(should be 3.5T)", "(the rule suggests 3.5T)", "**overtrained** (inference-efficient)", "more than the rule (1.4T), which costs extra training compute but gives a better model at the same serving cost")
r(46, "Surpassed human performance on SuperGLUE, state-of-the-art among encoder models", "The 1.5B version passed the human baseline on SuperGLUE in 2021, and DeBERTa-v3 remains a strong encoder for classification")
r(47, "2-5× throughput improvement", "higher throughput, often several times; the gain grows with the variation in output length")
r(48, "2-10× TTFT (time to first token) reduction for shared-prefix workloads", "the shared prefix is not recomputed, so time to first token falls roughly in proportion to its share of the prompt")
r(49, "~10-15% faster than LayerNorm with equivalent performance", "Fewer operations than LayerNorm, with equivalent quality in published comparisons", "mean-centreing", "mean-centring", "no re-centreing", "no re-centring")
r(50, "with mean pooling.", "and use the pooling it was trained with (mean for most Sentence-BERT and E5 models, `[CLS]` for BGE).")
r(51, "natural for very long sequences (100K+)", "suited to very long sequences")
r(53, "Loss = E[reward(response)]", "Objective (maximise) = E[reward(response)]")
r(54, "y = Wx + BAx", "y = Wx + (α/r) · BAx", r"Scaling factor, typically \(\alpha = 2r\)", r"Scaling factor; the update is multiplied by \(\alpha / r\). Common settings are \(\alpha = r\) or \(2r\)")
r(55, "Per-sentence ROUGE-L averaged", "ROUGE-L with the summary split into sentences: union of each reference sentence's LCS matches", r"\(\frac{|unigrams_{pred} \cap unigrams_{ref}|}{|unigrams_{ref}|}\)", r"Recall \(= \frac{\text{clipped matches}}{|unigrams_{ref}|}\), precision divides by \(|unigrams_{pred}|\); report F1")
r(56, "Standard BERT requires cross-encoding (pass both sentences together) — \\(O(n^2)\\) for \\(n\\) sentences.", "With a cross-encoder, comparing all pairs of \\(n\\) sentences needs \\(n(n-1)/2\\) forward passes: 10,000 sentences need about 50 million.",
  "Train with contrastive loss (cosine similarity + triplet loss)", "Train a siamese network on sentence pairs. The original used a softmax over \\((u, v, |u-v|)\\) on NLI data or a cosine regression loss; current models mostly use a contrastive loss with in-batch negatives",
  "embed once, compare with cosine similarity → \\(O(n)\\)", "\\(n\\) forward passes, then cheap cosine comparisons")
r(57, "RAG provides up-to-date, verifiable facts", "RAG supplies current text that the answer can cite")
r(58, "OOV handling", "Synonyms", "Can't handle synonyms", "Missed unless the words overlap", "Captures meaning", "Usually matched")
r(62, "Use NLI model to verify output entails input", "Use an NLI model to check that the source **entails** each claim in the output")
r(63, "1. Input sanitization (strip known attack patterns)", "1. Least privilege: limit what the model's tools can read and do",
  "2. Instruction hierarchy (system >> user)", "2. Human approval for actions that are hard to undo",
  "3. Output filtering (block sensitive content)", "3. Treat retrieved text and tool output as data; mark and separate it",
  "4. Canary tokens (detect if system prompt is leaked)", "4. Instruction hierarchy (system over user over retrieved text)",
  "5. Separate data/instruction channels", "5. Check outputs: allow-list links and tool arguments",
  "6. LLM-based classifier to detect injection attempts", "6. Classifiers and pattern filters: useful signals, never the only defence")
r(65, "Use 128K+ context model (GPT-4, Claude)", "Use a model with a 100K+ token window", "Multi-hop loss", "Facts that span chunks can be lost")
r(69, "Small domain-specific modules (8-16M params), keep base frozen", "Small domain-specific modules, with the base frozen")
r(72, "Use T5/GPT to rephrase", "Use a sequence-to-sequence model or an LLM to rephrase", "GPT-4 generates new examples", "An LLM writes new examples", "Highest (but expensive)", "Can be high; check for duplicates and wrong labels")
r(73, "Apple ORG, U.K. GPE, $1 billion MONEY", "expected: Apple ORG, U.K. GPE, $1 billion MONEY")
r(74, "CLASSIFICATION: [CLS] attends", "These are typical patterns, not rules:\n\nCLASSIFICATION: [CLS] attends")
r(75, "3. vLLM / TGI (LLM-specific, continuous batching)", "3. vLLM / SGLang (LLM-specific, continuous batching)")
r(76, "from pydantic import BaseModel", "from typing import Literal\n\nfrom pydantic import BaseModel", '# result.sentiment → "positive", result.score → 0.95', "# result is a MovieReview object; the schema fixes the form, not the correctness, of the values")
r(77, "More robust than ROUGE (handles synonyms, paraphrases)", "Gives credit for synonyms and paraphrases, which ROUGE does not")
r(78, '# result["labels"] → ["technology", ...], result["scores"] → [0.95, ...]', '# result["labels"] is sorted by score; result["scores"] sums to 1 unless multi_label=True')
r(82, 'padding="max_length", truncation=True', "truncation=True, max_length=256")
r(84, "bert-base-uncased-finetuned-sst2", "distilbert-base-uncased-finetuned-sst-2-english", "# Inference (2-4x faster than PyTorch)", "# Inference: measure the speed on your own hardware")
r(89, "GPT-4, LLaMA with RAG", "An instruction-tuned LLM, with retrieval if the context is not given")
r(91, "(cosine distance, MMD, KL divergence)", "(distance between mean vectors, MMD, or a classifier that tries to tell old from new)", "FIXES: Retrain model", "FIXES (after labelling a sample to confirm a real drop): Retrain model")
r(92, "GPT-4 with structured output", "An LLM with structured output, run where the data is allowed to go")
r(93, "30K-50K | None (decomposes)", "30K-250K | Rare: byte-level none, WordPiece can give [UNK]") if False else r(93, "30K-50K", "30K-250K", "None (decomposes)", "None with bytes; WordPiece can still give [UNK]", "All modern LLMs use subword tokenisation", "Almost all modern LLMs use subword tokenisation", "~256", "About 100 to many thousands (256 for bytes)")
r(94, "Trainable params per layer: 2 × d × r (e.g., 2 × 768 × 64 = 98K vs 7M for full layer)", "Trainable params per adapter: 2 × d × r (2 × 768 × 64 ≈ 98K). Two per layer ≈ 197K vs 7.1M for the full layer",
  "LoRA has zero inference overhead", "After merging, LoRA has no inference overhead")
r(97, "<50ms", "Lowest", "50-500ms", "Middle", "500ms+", "Highest", "$0.01/1K tokens", "Lowest", "$0.1/1K tokens", "Middle", "$1+/1K tokens", "Highest")
r(98, "from deep_translator import GoogleTranslator\ntranslated = GoogleTranslator(source='auto', target='en').translate(text)\nresult = en_classifier(translated)",
  'from transformers import AutoModelForSeq2SeqLM, AutoTokenizer\nname = "Helsinki-NLP/opus-mt-fr-en"          # one model per language pair\ntok, mt = AutoTokenizer.from_pretrained(name), AutoModelForSeq2SeqLM.from_pretrained(name)\nids = mt.generate(**tok("C\'est magnifique !", return_tensors="pt"), max_new_tokens=60)\nresult = en_classifier(tok.decode(ids[0], skip_special_tokens=True))',
  "# Option 3: Fine-tune XLM-R on multilingual sentiment data\n", "# Option 3: Fine-tune XLM-R on multilingual sentiment data (3 classes: negative, neutral, positive)\nfrom transformers import AutoModelForSequenceClassification\n")
r(99, "1M+ token contexts (Gemini, Claude)", "Contexts of hundreds of thousands of tokens or more", "RLHF → DPO → Constitutional AI → RLAIF", "Preference learning (RLHF, DPO) and feedback from models (RLAIF)", "Phi-3, Gemma, quantised LLaMA for mobile/edge", "Small quantised models on phones and laptops", "Guaranteed JSON/schema output", "Output that is guaranteed to match a schema")
r(100, "(fast, 95%+ accuracy with good data)", "(fast and cheap; accuracy depends on how distinct the departments are)", "GPT-4 zero-shot (no training, but expensive)", "LLM zero-shot (no training, higher cost per ticket)",
  "10K+ labeled tickets per category", "start with a few hundred labelled tickets per category; plot a learning curve before buying more",
  "Ticket Input││────→│", "Ticket Input│────→│", "(API/email) ││     │", "(API/email) │     │", "Check (<0.7)││──→ Human review", "Check       │──→ Human review (threshold set on validation data)",
  "Router/Queue│", "Router/Queue │")
NEWCODE = {"27": (BPE, None, "text"), "80": (src("q80"), "<USER> I loove this & the fit 😊 <URL>", "python"), "81": (src("q81"), "[{'label': 'POSITIVE', 'score': 0.9995555281639099}]\n[('PER', 'Ada Lovelace'), ('PER', 'Babbage'), ('LOC', 'London')]\n['capital', 'heart', 'center']\nThe capital of France is the capital of the French Republic, and\nLe temps est beau aujourd'hui.", "python"),
 "85": (src("q85"), "[CLS]    word None  label -100\nRa       word 0     label B-PER\n##nga    word 0     label -100\n##nath   word 0     label -100\n##an     word 0     label -100\nvisited  word 1     label O\nKat      word 2     label B-LOC\n##hman   word 2     label -100\n##du     word 2     label -100\n[SEP]    word None  label -100", "python"),
 "86": (src("q86"), "(1, 384)", "python")}
EXTRA = {"83": "The `evaluate` package is a separate install; `(predictions == labels).mean()` does the same job. This fragment and the ones in questions 64, 82, 84 and 88 expect your own data, so no output is shown.",
 "84": "`optimum` with its ONNX Runtime support is a separate install. This code was not run for this page. Project 10.8 exports with `torch.onnx` instead and shows the measured result.",
 "76": "This code calls a paid API and was not run for this page. The model name is an example."}
notes = {}
for f in ("notes1", "notes2"):
    for l in open(f".build/nlp/iv/{f}.txt", encoding="utf8"):
        if l.strip():
            a = l.rstrip("\n").split("|")
            # a "|" inside \(|u|\) never occurs in these notes
            assert len(a) == 5, l; notes[a[0]] = a[1:]
def walk(x, f):
    if isinstance(x, str): return f(x)
    if isinstance(x, list): return [walk(i, f) for i in x]
    if isinstance(x, dict): return {k: (v if k in ("t", "lang", "id", "n") else walk(v, f)) for k, v in x.items()}
    return x
seen = 0
for p in ("i1.1", "i1.2", "i1.3", "i1.4", "i1.5"):
    s = subprocess.run(["git", "show", f"HEAD:{D}{p}.js"], capture_output=True).stdout.decode("utf8").replace("\r\n", "\n")
    i = s.index("EC.receiveLesson(") + 17; L = json.loads(s[i:s.rindex(")")])
    for b in L["blocks"]:
        if b["t"] != "drill": continue
        n = b["n"]; seen += 1
        for old, new in R.get(n, []):
            hit = [0]
            def f(t, o=old, w=new):
                hit[0] += t.count(o); return t.replace(o, w)
            b["body"] = walk(b["body"], f)
            if not hit[0]: print("MISS", n, old)
        if n in NEWCODE:
            c, out, lang = NEWCODE[n]
            k = next(j for j, x in enumerate(b["body"]) if x["t"] == "code")
            b["body"][k] = {"t": "code", "lang": lang, "code": c}
            if out: b["body"].insert(k + 1, {"t": "out", "label": "Output when run", "text": out})
        if n in EXTRA: b["body"].append({"t": "p", "text": EXTRA[n]})
        lv, q, a, m = notes[n]; b["level"] = lv
        if n == "100": b["body"] = [x for x in b["body"] if not str(x.get("text", "")).startswith("*100 questions")]
        if n == "99": b["q"] = "What are the main trends in NLP, and what stays the same?"
        m1, m2 = re.match(r"(.+?[.!])\s+(.+)", m).groups()
        b["body"] += [{"t": "p", "text": f"**Likely follow-up:** *{q}* {a}"}, {"t": "p", "text": f"**Misconception:** *{m1}* {m2}"}]
    L["lede"] = L["lede"].replace("Each answer is folded away until you ask for it", "Each has a level, a likely follow-up and a common misconception, and its answer is folded away until you ask for it")
    open(D + p + ".js", "w", encoding="utf8", newline="\n").write(s[:i] + json.dumps(L, ensure_ascii=False, indent=1) + ");\n")
assert seen == 100 and len(notes) == 100
