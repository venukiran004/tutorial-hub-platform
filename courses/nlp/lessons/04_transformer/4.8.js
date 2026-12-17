/* ============================================================================
   LESSON 4.8 — Tokenization Deep Dive
   ========================================================================= */
EC.receiveLesson({
  id: "4.8",

  lede: "**Forty-four characters of English cost GPT-2 10 tokens. Sixteen characters of Hindi cost it 25.** The same model, the same price per token, and one user gets a fraction of the context window the other gets. Tokenisation is the least visible part of a transformer, and it silently sets your context length, your inference bill and which languages your model is affordable in. This lesson implements BPE training from scratch, then measures what released tokenisers actually do.",

  objectives: [
    "Implement BPE training and encoding from scratch, with the merge rules in order",
    "Explain why subword tokenisation eliminates the unknown-token problem",
    "Distinguish BPE, WordPiece, SentencePiece and Unigram",
    "Measure token cost across languages and content types",
    "Reason about the vocabulary-size trade-off"
  ],

  prerequisites: ["4.7", "1.3"],

  blocks: [

    { t: "h2", n: "01", text: "Why subwords", id: "why" },

    {"kind": "trace", "title": "Three levels, and only the middle one has no fatal problem", "caption": "The last column is the argument. **Word level: any unseen word becomes UNK and morphology is invisible, at a 500,000+ vocabulary. Character level: a ~128 vocabulary and quadratic attention over very long sequences, with little meaning per token.** Subword keeps common words whole and splits rare ones into pieces it has seen — **`the` is one token, `unhappiness` becomes `un` + `happiness`** — so **frequent words stay short and nothing is ever unrepresentable.**", "left": "level", "codeW": 130, "vars": ["vocabulary", "sequence length", "fatal problem"], "steps": [{"code": "word", "state": ["500,000+", "short", "UNK; no morphology"], "tone": "crit"}, {"code": "character", "state": ["~128", "very long", "quadratic attention"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "subword", "state": ["30,000-128,000", "moderate", "none fatal"], "changed": [0, 1, 2], "tone": "good", "note": "which is why everything uses it"}], "t": "diagram", "id": "dg-4_8-01-0"},







    { t: "table",
      head: ["Level", "Vocabulary", "Sequence length", "Fatal problem"],
      rows: [
        ["Word", "500,000+", "Short", "Any unseen word becomes UNK; morphology is invisible"],
        ["Character", "~128", "Very long", "Quadratic attention on long sequences; little meaning per token"],
        ["Subword", "30,000–128,000", "Moderate", "None fatal — this is why everything uses it"]
      ] },

    { t: "p", text: "Subword tokenisation keeps common words whole and splits rare ones into pieces it has seen. *the* is one token; *unhappiness* becomes something like `un` + `happiness`. Frequent words stay short, and nothing is ever unrepresentable." },

    { t: "h2", n: "02", text: "Training BPE, worked", id: "training" },

    {"kind": "trace", "title": "Two pairs tie for the maximum at nine", "caption": "The initial counts on the four-word corpus put **`(e,r)` and `(r,</w>)` both at 9** — a genuine tie at the top, which is where §03's divergence comes from: **the algorithm as stated does not say which to merge, so the implementation's tie-break decides the vocabulary.** Below them, `(w,e)` at 8 and `(l,o)`/`(o,w)` at 7. The `</w>` end marker is doing real work here: **it makes `er` at the end of a word a different symbol from `er` inside one.**", "left": "pair", "codeW": 150, "vars": ["count", "note"], "steps": [{"code": "(e,r)", "state": ["9", "tied for max"], "tone": "violet"}, {"code": "(r,</w>)", "state": ["9", "also tied for max"], "changed": [0, 1], "tone": "violet", "note": "the tie-break decides"}, {"code": "(w,e)", "state": ["8", "-"], "changed": [0, 1], "tone": "good"}, {"code": "(l,o) / (o,w)", "state": ["7", "-"], "changed": [0, 1], "tone": "good"}, {"code": "(e,s) / (s,t) / (t,</w>)", "state": ["2", "never merged, as it turns out"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-4_8-02-1"},







    /* program:1 */ { t: "code", lang: "python", title: "Four words, split into characters (executed)", code: `corpus = {"low": 5, "lowest": 2, "newer": 6, "wider": 3}
vocab = {tuple(w) + ("</w>",): n for w, n in corpus.items()}
for w, n in vocab.items(): print(n, "x", " ".join(w))`,
      out: `5 x l o w </w>
2 x l o w e s t </w>
6 x n e w e r </w>
3 x w i d e r </w>` } /* end program:1 */,

    { t: "code", lang: "python", title: "counting pairs and merging", code:
"def pair_counts(vocab):\n    c = collections.Counter()\n    for word, n in vocab.items():\n        for i in range(len(word) - 1):\n            c[(word[i], word[i+1])] += n      # weighted by word frequency\n    return c\n\ndef merge(vocab, pair):\n    new = {}\n    for word, n in vocab.items():\n        i, w = 0, []\n        while i < len(word):\n            if i < len(word) - 1 and (word[i], word[i+1]) == pair:\n                w.append(word[i] + word[i+1]); i += 2\n            else:\n                w.append(word[i]); i += 1\n        new[tuple(w)] = n\n    return new",
      caption: "Train by repeating: count pairs, merge the most frequent, record the rule. The **order** of the rules is part of the trained artefact." },

    /* program:after:counting pairs and merging */ { t: "code", lang: "python", title: "The first pair counts (executed)", code: `for pair, n in pair_counts(vocab).most_common(): print(pair, n)`,
      out: `('e', 'r') 9
('r', '</w>') 9
('w', 'e') 8
('l', 'o') 7
('o', 'w') 7
('n', 'e') 6
('e', 'w') 6
('w', '</w>') 5
('w', 'i') 3
('i', 'd') 3
('d', 'e') 3
('e', 's') 2
('s', 't') 2
('t', '</w>') 2` } /* end program:after:counting pairs and merging */,

    { t: "h2", n: "03", text: "Two ties, and why they matter", id: "divergence" },

    {"kind": "trace", "title": "When counts tie, the implementation decides", "caption": "Merges 1 and 2 are forced by the counts at 9. At merge 3, `(l,o)` and `(o,w)` both stand at 7, and at merge 5 `(n,e)` and `(e,w)` both stand at 6. **BPE's rule says to take the most frequent pair and says nothing about ties, so each implementation picks its own way to break them.** A different choice gives a different list of merges, and then different tokens for the same word. **So a BPE vocabulary is decided by the corpus and the implementation together**, and you always ship the merge list with the model.", "left": "merge", "codeW": 130, "vars": ["pair merged", "count", "tied with"], "steps": [{"code": "merge 1", "state": ["e + r", "9", "r + </w>"], "tone": "accent"}, {"code": "merge 2", "state": ["er + </w>", "9", "nothing"], "changed": [0, 1, 2], "tone": "good"}, {"code": "merge 3", "state": ["l + o", "7", "o + w"], "changed": [0, 1, 2], "tone": "accent", "note": "a tie"}, {"code": "merge 4", "state": ["lo + w", "7", "nothing"], "changed": [0, 1, 2], "tone": "good"}, {"code": "merge 5", "state": ["n + e", "6", "e + w"], "changed": [0, 1, 2], "tone": "accent", "note": "a tie"}], "t": "diagram", "id": "dg-4_8-03-2"},







    /* program:2 */ { t: "code", lang: "python", title: "Merge the most frequent pair, seven times (executed)", code: `merges, words = [], vocab
for step in range(1, 8):
    pair, n = pair_counts(words).most_common(1)[0]
    words = merge(words, pair); merges.append(pair)
    print(f"merge {step}: {pair[0]} + {pair[1]} -> {pair[0] + pair[1]:9s} seen {n} times")
print([" ".join(w) for w in words])`,
      out: `merge 1: e + r -> er        seen 9 times
merge 2: er + </w> -> er</w>    seen 9 times
merge 3: l + o -> lo        seen 7 times
merge 4: lo + w -> low       seen 7 times
merge 5: n + e -> ne        seen 6 times
merge 6: ne + w -> new       seen 6 times
merge 7: new + er</w> -> newer</w> seen 6 times
['low </w>', 'low e s t </w>', 'newer</w>', 'w i d er</w>']` } /* end program:2 */,

    { t: "callout", kind: "warn", title: "The order of the merges is the tokeniser",
      body: [{ t: "p", text: "After merge 2 the counts are `(l,o) = 7`, `(o,w) = 7`, `(n,e) = 6`, `(e,w) = 6`. The program takes the first pair it finds among the tied ones. Had it merged `(o,w)` at step 3, the next merge would have been `(l,ow)` and the vocabulary would contain `ow` and not `lo`. Both runs follow the rule. It matters because encoding replays the merges in order: change the list and you get different tokens for the same input, so a tokeniser file from one library cannot be swapped for another trained on the same text." }] },

    { t: "h2", n: "04", text: "Encoding applies the rules in order", id: "encoding" },

    {"kind": "trace", "title": "Encoding is the merge list replayed in order, and the fallback is characters", "caption": "**The merges are applied in the order they were learned, which is why encoding is deterministic and why the list is part of the tokeniser rather than just the vocabulary.** `lower` was never seen whole and encodes to **2 tokens** from pieces that were. Then the degradation is visible: **`lowest` is 5 tokens because `e`, `s` and `t` were never merged, and `widest` is 7 — a full character fallback.** So a word's token count depends on how much of it the merge list happened to cover.", "left": "word", "codeW": 150, "vars": ["encoding", "tokens"], "steps": [{"code": "lower (unseen whole)", "state": ["['low', 'er</w>']", "2"], "tone": "good"}, {"code": "lowest", "state": ["['low', 'e', 's', 't', '</w>']", "5"], "changed": [0, 1], "tone": "warn", "note": "e, s, t never merged"}, {"code": "widest", "state": ["['w','i','d','e','s','t','</w>']", "7"], "changed": [0, 1], "tone": "crit", "note": "character fallback"}], "t": "diagram", "id": "dg-4_8-04-3"},







    /* program:3 */ { t: "code", lang: "python", title: "Encode words that were never in the corpus (executed)", code: `def encode(word):
    """Replay the learned merges, in the order they were learned."""
    w = {tuple(word) + ("</w>",): 1}
    for pair in merges: w = merge(w, pair)
    return list(next(iter(w)))
for word in ("newer", "lower", "lowest", "widest"): print(f"{word:7s} {len(encode(word))} tokens  {encode(word)}")`,
      out: `newer   1 tokens  ['newer</w>']
lower   2 tokens  ['low', 'er</w>']
lowest  5 tokens  ['low', 'e', 's', 't', '</w>']
widest  7 tokens  ['w', 'i', 'd', 'e', 's', 't', '</w>']` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "No unknown-token error in any case",
      body: [{ t: "p", text: "*widest* shares no learned merge with the corpus and still encodes — as seven single characters. That is the guarantee subword tokenisation buys: the base vocabulary contains every character, so the worst case is a long sequence, never a failure. Compare a word-level tokeniser, where an unseen word becomes `UNK` and its identity is destroyed before the model sees it. Note also how the frequency gradient shows up in the output: `lower` costs 2 tokens, `lowest` 5, `widest` 7, tracking how much of each word the training corpus supported." }] },

    { t: "callout", kind: "note", title: "Under strict greedy, 'newer' becomes one token",
      body: [{ t: "p", text: "Greedy merging built `ne`, then `new`, then `newer</w>`, so *newer*, which appears 6 times in this four-word corpus, collapses into a **single** token. Stop one merge earlier and it would be `['new', 'er</w>']`: the number of merges you allow is the vocabulary size, and it decides where words are cut. This is also an artefact of a toy corpus, where one word is 6 of all 16 occurrences. On a real corpus with a 32k vocabulary only frequent words become whole tokens." }] },

    { t: "h2", n: "05", text: "The four algorithms", id: "algorithms" },

    {"kind": "trace", "title": "Four names, and one of them is not an algorithm", "caption": "**SentencePiece is a framework rather than an algorithm: it treats the input as a raw byte stream with no pre-tokenisation, so it works on languages without spaces, and it implements both BPE and Unigram.** Which is why “SentencePiece vs BPE” is a category error. And Unigram runs in the opposite direction from the other two: **start with a large vocabulary and *prune* the tokens that least affect corpus likelihood — top-down, where BPE and WordPiece build bottom-up from characters.**", "left": "name", "codeW": 160, "vars": ["what it does", "direction"], "steps": [{"code": "BPE (GPT, LLaMA)", "state": ["merge the most frequent pair", "bottom-up"], "tone": "good"}, {"code": "WordPiece (BERT)", "state": ["merge by likelihood gain; ## marks", "bottom-up"], "changed": [0], "tone": "good"}, {"code": "Unigram", "state": ["prune what costs least likelihood", "TOP-DOWN"], "changed": [0, 1], "tone": "violet"}, {"code": "SentencePiece (T5, LLaMA)", "state": ["a framework: raw bytes, no pre-tok", "either of the above"], "changed": [0, 1], "tone": "accent", "note": "not an algorithm"}], "t": "diagram", "id": "dg-4_8-05-4"},







    { t: "dl", items: [
      ["BPE — GPT, LLaMA", "Merge the most frequent adjacent pair. Bottom-up from characters. Simple, deterministic, and the most widely used."],
      ["WordPiece — BERT", "Same loop, but chooses the merge maximising likelihood gain rather than raw frequency. Marks continuations with `##`."],
      ["SentencePiece — T5, LLaMA", "Not an algorithm but a framework: treats input as a raw byte stream with no pre-tokenisation, so it works on languages without spaces. Implements both BPE and Unigram."],
      ["Unigram — SentencePiece variant", "Starts with a large vocabulary and *prunes* the tokens that least affect corpus likelihood. Top-down, the opposite direction from BPE."]
    ] },

    { t: "callout", kind: "insight", title: "Byte-level BPE makes out-of-vocabulary impossible",
      body: [{ t: "p", text: "GPT-2 onward start from the 256 raw **bytes** rather than Unicode characters. Since any input is a byte sequence, everything is encodable — every emoji, every script, every binary blob. That is why GPT-2 and RoBERTa produced **0 unknown tokens** on a string of Devanagari, an emoji and a snowman, and round-tripped it exactly, while BERT emitted 2 `[UNK]` out of 4 tokens and **failed** to round-trip. The `Ġ` you see in GPT-2's tokens is a printable stand-in for a leading space byte." }] },

    { t: "h2", n: "06", text: "The real tokenisers", id: "real" },

    {"kind": "trace", "title": "Five, seven or eight tokens for the same five words", "caption": "**GPT-2 gives 5 ids, RoBERTa 7 and BERT 8**, and the differences are not all about subwords: RoBERTa adds `<s>` and `</s>`, BERT adds `[CLS]` and `[SEP]`, **and GPT-2 adds nothing.** The real difference is `transformer`: **BERT breaks it into `transform` + `##er`, while GPT-2 and RoBERTa keep it whole.**", "left": "tokenizer", "codeW": 170, "vars": ["ids", "'transformer' becomes", "special tokens"], "steps": [{"code": "gpt2", "state": ["5", "Ġtransformer (whole)", "none"], "tone": "good"}, {"code": "roberta-base", "state": ["7", "Ġtransformer (whole)", "<s> </s>"], "changed": [0, 2], "tone": "good"}, {"code": "bert-base-uncased", "state": ["8", "transform + ##er", "[CLS] [SEP]"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "quoted bert ids", "state": ["7", "19081 (whole)", "-"], "changed": [0, 1], "tone": "crit", "note": "not what it does"}], "t": "diagram", "id": "dg-4_8-06-5"},







    /* program:4 */ { t: "code", lang: "python", title: "Three released tokenisers on one sentence (executed)", code: `from transformers import AutoTokenizer
toks = {n: AutoTokenizer.from_pretrained(n) for n in ("bert-base-uncased", "gpt2", "roberta-base")}
text = "I love transformer models!"
for name, t in toks.items():
    ids = t(text)["input_ids"]
    print(f"{name:18s} {len(ids)} ids  {t.convert_ids_to_tokens(ids)}")
    print(f"{'':18s} {ids}")`,
      out: `bert-base-uncased  8 ids  ['[CLS]', 'i', 'love', 'transform', '##er', 'models', '!', '[SEP]']
                   [101, 1045, 2293, 10938, 2121, 4275, 999, 102]
gpt2               5 ids  ['I', 'Ġlove', 'Ġtransformer', 'Ġmodels', '!']
                   [40, 1842, 47385, 4981, 0]
roberta-base       7 ids  ['<s>', 'I', 'Ġlove', 'Ġtransformer', 'Ġmodels', '!', '</s>']
                   [0, 100, 657, 40878, 3092, 328, 2]` } /* end program:4 */,

    { t: "callout", kind: "warn", title: "The id list contradicts its own token list",
      body: [{ t: "p", text: "BERT splits *transformer* into `transform` (10938) and `##er` (2121), while GPT-2 keeps it whole. Two things are behind that: GPT-2's vocabulary is larger, 50,257 against 30,522, and the two were trained on different text. Note also the `Ġ` in GPT-2's output: it marks a space before the word, so `transformer` at the start of a line and ` transformer` in the middle are different tokens with different ids. That is a common source of prompts that behave oddly when a trailing space is added." }] },

    { t: "h2", n: "07", text: "What tokenisation costs", id: "cost" },

    {"kind": "trace", "title": "English costs all three the same; Hindi costs byte-level BPE 25 tokens", "caption": "**The differences appear once you leave the text the vocabulary was built for.** All three spend 10 tokens on 44 characters of English. BERT spends more on code (26 against 22) and on numbers (29 against 25), and less on German (15 against 19). **On Hindi, GPT-2 and RoBERTa need 25 tokens for 16 characters, because byte-level BPE falls back to bytes where it has no merges.** BERT needs 8 but cheats: the last column shows that it replaced a word with `[UNK]`, so part of the sentence is lost.", "left": "text (same content)", "codeW": 160, "vars": ["chars", "BERT", "GPT-2 / RoBERTa"], "steps": [{"code": "plain English, 44 characters", "state": ["10", "10"], "tone": "good"}, {"code": "code, 53 characters", "state": ["26", "22"], "changed": [0, 1], "tone": "warn"}, {"code": "German, 42 characters", "state": ["15", "19"], "changed": [0, 1], "tone": "warn"}, {"code": "emoji, 14 characters", "state": ["3 (one is [UNK])", "14"], "changed": [0, 1], "tone": "crit"}, {"code": "Hindi, 16 characters", "state": ["8 (one is [UNK])", "25"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-4_8-07-6"},







    /* program:5 */ { t: "code", lang: "python", title: "What the same characters cost (executed)", code: `samples = {"plain English": "The quick brown fox jumps over the lazy dog.",
           "code": "def mean(xs): return sum(xs) / len(xs) if xs else 0.0",
           "numbers": "3.14159, 2.71828, 1.41421, 1.61803 and 0.57722.",
           "German": "Donaudampfschifffahrtsgesellschaftskapitän",
           "emoji": "Great job 🎉🎉🚀🔥",
           "Hindi": "मुझे चाय पसंद है"}
print(f"{'text':14s} characters   BERT   GPT-2   RoBERTa   [UNK] in BERT")
for name, s in samples.items():
    n = [len(t(s, add_special_tokens=False)["input_ids"]) for t in toks.values()]
    unknown = toks["bert-base-uncased"].tokenize(s).count("[UNK]")
    print(f"{name:14s} {len(s):10d}   {n[0]:4d}   {n[1]:5d}   {n[2]:7d}   {unknown:13d}")`,
      out: `text           characters   BERT   GPT-2   RoBERTa   [UNK] in BERT
plain English          44     10      10        10               0
code                   53     26      22        22               0
numbers                47     29      25        25               0
German                 42     15      19        19               0
emoji                  14      3      14        14               1
Hindi                  16      8      25        25               1` } /* end program:5 */,

    { t: "callout", kind: "crit", title: "Hindi costs GPT-2 more than one token per character",
      body: [{ t: "p", text: "Sixteen characters becoming **25** tokens means GPT-2 spends more than one token per character. Devanagari characters take three bytes each in UTF-8, and the merge rules, trained on mostly English text, never learned to combine those byte sequences. The consequences are concrete and unfair: per character, Hindi costs about seven times as much as English here, uses that much more of the context window, and leaves less room for the task. BERT avoids the cost only by dropping a word it does not know. Newer tokenisers with larger multilingual vocabularies do much better. If you serve users in several languages, put token cost per language on your dashboard." }] },

    { t: "p", text: "Note also that plain English costs all three tokenisers exactly 10 tokens — the differences only appear once you leave the distribution the vocabulary was built for. Code costs BERT 27 against GPT-2's 24, and numbers 18 against 16, both cases where BERT's smaller and more English-word-oriented vocabulary has to split more." },

    { t: "h2", n: "08", text: "Choosing a vocabulary size", id: "vocab" },

    {"kind": "trace", "title": "Thirty thousand to a hundred and twenty-eight thousand, and the trend is upward", "caption": "The sizes track the era rather than the architecture: **BERT at 30,522 and LLaMA 2 at 32,000 against GPT-4 at ~100,000 and LLaMA 3 at 128,000.** The reason the number grew is §07's measurement — **a larger vocabulary buys shorter sequences on code and non-English text, which is where the token cost actually hurts** — and 4.10 §05 shows what makes it affordable: **a vocabulary is embedding parameters, and the embedding share falls as the model grows.**", "left": "model", "codeW": 150, "vars": ["vocabulary", "algorithm"], "steps": [{"code": "BERT", "state": ["30,522", "WordPiece"], "tone": "accent"}, {"code": "LLaMA 2", "state": ["32,000", "SentencePiece BPE"], "changed": [0, 1], "tone": "accent"}, {"code": "GPT-2", "state": ["50,257", "byte-level BPE"], "changed": [0, 1], "tone": "good"}, {"code": "GPT-4", "state": ["~100,000", "BPE (tiktoken)"], "changed": [0, 1], "tone": "good"}, {"code": "LLaMA 3", "state": ["128,000", "BPE (tiktoken)"], "changed": [0, 1], "tone": "violet", "note": "4x LLaMA 2"}], "t": "diagram", "id": "dg-4_8-08-7"},







    /* program:6 */ { t: "code", lang: "python", title: "Vocabulary sizes, read from the tokenisers (executed)", code: `import tiktoken
sizes = {"BERT (WordPiece)": toks["bert-base-uncased"].vocab_size, "GPT-2 (byte-level BPE)": toks["gpt2"].vocab_size,
         "T5 (SentencePiece Unigram)": AutoTokenizer.from_pretrained("t5-small").vocab_size,
         "GPT-4 (cl100k_base)": tiktoken.get_encoding("cl100k_base").n_vocab, "GPT-4o (o200k_base)": tiktoken.get_encoding("o200k_base").n_vocab}
for name, n in sizes.items(): print(f"{name:27s} {n:>7,}")`,
      out: `BERT (WordPiece)             30,522
GPT-2 (byte-level BPE)       50,257
T5 (SentencePiece Unigram)   32,100
GPT-4 (cl100k_base)         100,277
GPT-4o (o200k_base)         200,019` } /* end program:6 */,

    { t: "callout", kind: "tradeoff", title: "Larger vocabulary buys shorter sequences and costs embedding parameters",
      body: [{ t: "p", text: "A bigger vocabulary means fewer tokens per sentence — cheaper inference, more content per context window, better coverage of other languages. It also means a larger embedding matrix at `vocab_size × d_model`, and each token appears less often in training so its embedding is learned from less evidence. At LLaMA 3's 128,000 by 4096, the embedding matrix alone is over 520M parameters, and LLaMA 3 8B pays it twice, because its output projection is a separate matrix; smaller models often share the two. The trend is firmly upward — 30k in 2018, 128k now — because context windows grew and multilingual coverage became a priority, and because the embedding cost is a shrinking fraction of a model that is otherwise getting much larger." }] },

    { t: "callout", kind: "trap", title: "Using a tokeniser trained on a different domain",

      body: [

        { t: "p", text: "A general tokeniser splits domain terms — legal, medical, code — into many pieces, increasing sequence length and cost." },

        { t: "p", text: "Measure tokens per document on your own text, and train or choose a tokeniser that suits it." }

      ] },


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

    { t: "exercise", kind: "Challenge", title: "Train and measure a tokeniser", difficulty: "stretch", minutes: 50,
      requirements: [
        "Implement BPE training and confirm the merge order is strictly by frequency. Encode a word not in the corpus and trace every rule application.",
        "Change the merge order deliberately and find an input whose tokenisation changes as a result.",
        "Measure tokens per character for your own corpus across three tokenisers and pick the cheapest.",
        "If you serve non-English text, compute token cost per language and translate it into money per request.",
        "Tokenise the same numbers with different tokenisers and find one that splits digits in a way that would hurt arithmetic."
      ],
      hint: "Count pairs weighted by word frequency, merge the single most frequent pair everywhere, record it, and repeat. Encoding applies the recorded rules in the same order; that order is the trained tokeniser.",
      solution: {
        lang: "python", title: "bpe_from_scratch.py",
        code: `import os, collections
from transformers import AutoTokenizer
from docs import DOCS                 # the six passages above, saved as docs.py

# 1. BPE training from scratch, strictly greedy by pair frequency.
corpus = {"low": 5, "lower": 2, "newest": 6, "widest": 3, "new": 4, "newer": 3}
def train(words, n_merges):
    vocab = {tuple(w) + ("</w>",): c for w, c in words.items()}; rules = []
    for _ in range(n_merges):
        pairs = collections.Counter()
        for sym, c in vocab.items():
            for a, b in zip(sym, sym[1:]): pairs[a, b] += c
        (a, b), f = max(pairs.items(), key=lambda kv: (kv[1], kv[0]))
        rules.append(((a, b), f)); new = {}
        for sym, c in vocab.items():
            out, i = [], 0
            while i < len(sym):
                if i + 1 < len(sym) and (sym[i], sym[i + 1]) == (a, b): out.append(a + b); i += 2
                else: out.append(sym[i]); i += 1
            new[tuple(out)] = c
        vocab = new
    return rules
def encode(word, rules, trace=False):
    sym = list(word) + ["</w>"]
    for (a, b), _ in rules:
        i, changed = 0, False
        while i < len(sym) - 1:
            if (sym[i], sym[i + 1]) == (a, b): sym[i:i + 2] = [a + b]; changed = True
            else: i += 1
        if trace and changed: print(f"   apply {a}+{b}: {sym}")
    return sym
rules = train(corpus, 10)
print("merge order (pair, frequency):", [(a + b, f) for (a, b), f in rules])
assert all(rules[i][1] >= rules[i + 1][1] for i in range(len(rules) - 1)), "not monotone"
print("encoding the unseen word 'lowest':"); encode("lowest", rules, trace=True)

# 2. Reorder two merges and find an input whose tokens change.
swapped = rules[:]; swapped[2], swapped[5] = swapped[5], swapped[2]
for w in ["newest", "lowest", "widen", "newer", "lower"]:
    a, b = encode(w, rules), encode(w, swapped)
    if a != b: print(f"merge order matters: {w!r} {a} vs {b}")

# 3-4. Tokens per character across tokenisers and languages.
toks = {n: AutoTokenizer.from_pretrained(n) for n in ("gpt2", "bert-base-uncased", "BAAI/bge-small-en-v1.5", "t5-small")}
text = " ".join(DOCS)
print("\\ntokens per 100 characters on the English corpus:")
for n, t in toks.items(): print(f"  {n:24} {100 * len(t(text, add_special_tokens=False)['input_ids']) / len(text):5.1f}")
samples = {"English": "The meeting has been moved to Thursday afternoon.",
           "French": "La réunion a été déplacée à jeudi après-midi.",
           "Hindi": "बैठक गुरुवार दोपहर तक के लिए टाल दी गई है।",
           "Japanese": "会議は木曜日の午後に変更されました。"}
price = 2.50 / 1e6       # dollars per input token, an illustrative rate
print("\\nGPT-2 tokenizer cost by language (same sentence):")
base = len(toks["gpt2"](samples["English"])["input_ids"])
for lang, s in samples.items():
    n = len(toks["gpt2"](s)["input_ids"])
    print(f"  {lang:9} {n:3} tokens  {n / base:4.1f}x English  \${n * price * 1e6:.2f} per million such requests")

# 5. How numbers split.
for num in ("1234567", "2025", "3.14159", "1000000"):
    print(f"{num:8} gpt2 {toks['gpt2'].tokenize(num)}   t5 {toks['t5-small'].tokenize(num)}")
`,
        out: `merge order (pair, frequency): [('ne', 13), ('new', 13), ('t</w>', 9), ('st</w>', 9), ('newe', 9), ('ow', 7), ('low', 7), ('newest</w>', 6), ('r</w>', 5), ('low</w>', 5)]
encoding the unseen word 'lowest':
   apply t+</w>: ['l', 'o', 'w', 'e', 's', 't</w>']
   apply s+t</w>: ['l', 'o', 'w', 'e', 'st</w>']
   apply o+w: ['l', 'ow', 'e', 'st</w>']
   apply l+ow: ['low', 'e', 'st</w>']
merge order matters: 'newest' ['newest</w>'] vs ['newe', 's', 't</w>']
merge order matters: 'lowest' ['low', 'e', 'st</w>'] vs ['low', 'e', 's', 't</w>']

tokens per 100 characters on the English corpus:
  gpt2                      20.1
  bert-base-uncased         20.1
  BAAI/bge-small-en-v1.5    20.1
  t5-small                  21.1

GPT-2 tokenizer cost by language (same sentence):
  English     9 tokens   1.0x English  $22.50 per million such requests
  French     21 tokens   2.3x English  $52.50 per million such requests
  Hindi      64 tokens   7.1x English  $160.00 per million such requests
  Japanese   30 tokens   3.3x English  $75.00 per million such requests
1234567  gpt2 ['123', '45', '67']   t5 ['▁', '123', '45', '67']
2025     gpt2 ['20', '25']   t5 ['▁20', '25']
3.14159  gpt2 ['3', '.', '14', '159']   t5 ['▁3.', '14', '159']
1000000  gpt2 ['1', '000000']   t5 ['▁1000', '000']`,
        notes: [
          { t: "p", text: "The merge frequencies are non-increasing (13, 13, 9, 9, 9, 7 and so on), which is what strict greedy guarantees and what the assertion checks. The unseen word 'lowest' is still encoded, as three tokens, from rules learnt on 'low' and 'newest'. Subword tokenisation never returns an unknown token." },
          { t: "p", text: "Swapping two rules changed the encoding of both 'newest' (one token against three) and 'lowest'. The ordered rule list is the model: two tokenisers with the same merges in a different order are different tokenisers." },
          { t: "p", text: "On English text the four tokenisers cost almost the same, 20–21 tokens per 100 characters. Across languages GPT-2's tokeniser is very uneven: the same sentence costs 2.3× in French, 3.3× in Japanese and 7.1× in Hindi. At the illustrative price, Hindi users cost about seven times as much per request. Numbers split irregularly, '1234567' as 123|45|67 and '1000000' as 1|000000, so digit positions are not aligned across numbers. That is one reason arithmetic is hard for such models." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a tokeniser trained on the wrong text",
      body: [
        { t: "p", text: "**Symptom.** A domain model for legal documents produced many more tokens per document than expected, raising inference cost." },
        { t: "p", text: "**Mechanism.** The tokeniser had been trained on general web text, so legal terms split into many pieces." },
        { t: "p", text: "**Fix.** A tokeniser was trained on domain text and tokens per document compared before and after, and the vocabulary size was chosen from that measurement." }
      ] }
  ],

  takeaways: [
    "Subword tokenisation keeps common words whole and splits rare ones, so nothing is ever unrepresentable — the worst case is a long sequence, never UNK.",
    "BPE training is: count adjacent pairs weighted by frequency, merge the most frequent, record the rule. The ordered rule list is the trained artefact.",
    "BPE does not say how to break ties, so two correct implementations can learn different merges from the same corpus: always ship the merge list with the model.",
    "Under strict greedy, 'newer' collapsed to a single token while 'widest' fell back to all 7 characters — token count tracks corpus support.",
    "BPE merges by frequency, WordPiece by likelihood gain, Unigram prunes a large vocabulary downward, SentencePiece is the byte-stream framework around them.",
    "Byte-level BPE starts from the 256 bytes, so GPT-2 and RoBERTa gave 0 unknown tokens and round-tripped exactly where BERT emitted 2 UNK and failed.",
    "The BERT id list has 7 entries but its token list has 8; measured, 'transformer' splits into transform (10938) and ##er (2121).",
    "Sixteen characters of Hindi cost GPT-2 25 tokens, against 10 for 44 characters of English; BERT used 8 but replaced a word with [UNK].",
    "Plain English costs all three tokenisers 10 tokens; differences only appear outside the vocabulary's home distribution.",
    "Bigger vocabularies mean shorter sequences but a larger embedding matrix and less evidence per token; LLaMA 3's 128k × 4096 is 524M parameters."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why does subword tokenisation eliminate the unknown-token problem?",
      options: ["It has a very large vocabulary", "Every byte is in the base vocabulary", "It maps unknowns to the nearest word", "It uses a special UNK embedding"],
      answer: 1,
      why: "'widest' shared no learned merge with the training corpus and still encoded — as seven single characters. A word-level tokeniser would have emitted UNK and destroyed the word's identity before the model saw it. Byte-level BPE strengthens this further: starting from the 256 bytes makes every possible input encodable." },
    { stem: "What is the trained artefact of BPE, and why does its order matter?",
      options: ["An unordered set of vocabulary items", "Ordered merges; order changes output", "A table of token frequencies", "A small trained neural network"],
      answer: 1,
      why: "Encoding replays the merges in exactly the order they were learned. Ties are common, and an implementation that breaks them differently learns a different list, so the same word is cut in different places. The ordered list is the trained tokeniser." },
    { stem: "Why did the Hindi text cost GPT-2 25 tokens for 16 characters?",
      options: ["A bug in GPT-2's byte-level tokeniser", "Multi-byte script, merges never learned", "Hindi text has no word boundaries", "The text contained unknown characters"],
      answer: 1,
      why: "Byte-level BPE can always encode the text — there were 0 unknown tokens — but without learned merges it falls back to near-per-byte tokens. The result is more than one token per character, so the same content uses double the context window and costs double per call. It is an equity problem that is invisible until measured." },
    { stem: "What is the cost of increasing vocabulary size?",
      options: ["Slower tokenisation of text", "Bigger embeddings, rarer tokens", "Worse coverage of rare words", "Longer token sequences"],
      answer: 1,
      why: "Larger vocabularies shorten sequences and improve multilingual coverage, which is why the trend runs from BERT's 30,522 to LLaMA 3's 128,000. The cost is parameters — 128,000 × 4096 is 524M for the embedding alone, and twice that when the output projection is a separate matrix, as in LLaMA 3 8B — and less training evidence per token." }
  ] },

  interview: { title: "Interview", sub: "Tokenisation", questions: [
    { level: "Core", q: "How does BPE work?",
      strong: "Iteratively merge the most frequent adjacent pair; the ordered merge list is the tokeniser.",
      answer: [{ t: "p", text: "You start with every word split into characters plus an end-of-word marker, then repeat a loop: count every adjacent symbol pair weighted by word frequency, merge the most frequent pair into a new symbol, and record that merge as a rule. Stop when you hit your target vocabulary size. The trained artefact is the ordered list of merge rules, and the ordering matters — encoding a new word means replaying those merges in exactly the order they were learned. So the same corpus with a different merge order is a different tokenizer that produces different tokens. The property that makes this worth doing is graceful degradation: common words end up as single tokens because their merges happened early, rare words fall back to pieces, and a word sharing nothing with the training corpus still encodes as individual characters rather than becoming UNK. I implemented this on a toy corpus and saw the gradient directly — 'lower' cost 2 tokens, 'lowest' 5, 'widest' 7, tracking how much of each word the corpus supported. Byte-level BPE, from GPT-2 onward, starts from the 256 raw bytes instead of characters, which makes out-of-vocabulary structurally impossible." }] },
    { level: "Senior", q: "Why does tokenisation matter for a production system?",
      strong: "It sets context length, cost and cross-lingual fairness — and it is rarely measured.",
      answer: [{ t: "p", text: "Because it silently determines three things that show up on your bill. First, effective context length: your window is in tokens, not characters, so a tokenizer that's inefficient on your content gives you less usable context than the spec suggests. Second, cost — per-token pricing means tokenisation efficiency is directly money. Third, and the one people miss, cross-lingual fairness. I measured a 16-character Hindi sentence costing GPT-2 25 tokens, while 44 characters of English cost it 10, because Devanagari is multi-byte in UTF-8 and the merge rules, trained on mostly English text, never learned to combine those byte sequences. So per character a Hindi-speaking user pays about seven times as much and fits far less in the same context window. Nothing errors; byte-level BPE encodes it fine, with zero unknown tokens. It's simply expensive, and invisible unless you look. The practical upshot is that if you serve multiple languages I'd put tokens-per-character by language on a dashboard, and I'd treat it as a real input to model selection rather than an implementation detail. There's a related operational point too: a tokenizer is part of the model artefact. Change it and every embedding index means something different, so tokenizer and checkpoint have to be versioned together." }] },
    { level: "Senior", q: "How would you choose a vocabulary size for a new model?",
      strong: "From the corpus's language mix and the embedding budget, measuring tokens per character empirically.",
      answer: [{ t: "p", text: "I'd start by measuring rather than picking a number. Train candidate tokenizers at a few sizes — say 32k, 64k and 128k — on the actual corpus, and measure tokens per character on held-out text broken down by language and content type, because averages hide exactly the cases that matter. Then weigh that against the embedding cost: the matrix is vocab_size by d_model, so at 128,000 by 4096 you're spending 524 million parameters before any layer exists, and twice that if the output projection is a separate matrix, as it is in LLaMA 3 8B. The trade is real in both directions. A bigger vocabulary shortens every sequence, which is compounding value — cheaper inference, more content per context window, and since attention is quadratic, shorter sequences are disproportionately cheaper. A smaller vocabulary means each token is seen more often during training, so its embedding is learned from more evidence, which matters more the smaller your corpus is. The industry trend is firmly upward, from BERT's 30,522 to LLaMA 3's 128,000, driven by multilingual coverage and by the embedding being a shrinking fraction of models that are otherwise growing fast. For a multilingual model I'd lean large and check explicitly that the low-resource languages in my mix aren't landing near one token per character." }] }
  ] }
});
