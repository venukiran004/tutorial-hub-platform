/* ============================================================================
   LESSON 1.3 — Tokenization In Depth
   ========================================================================= */
EC.receiveLesson({
  id: "1.3",

  lede: "**Tokenisation is the one decision every later stage inherits, and BPE is simple enough to run by hand.** Count every adjacent pair of symbols in the corpus, glue the most frequent one together, repeat. The number of times you repeat *is* your vocabulary size, and the ordered list of merges is the entire model. This lesson recomputes the training trace merge by merge — it reproduces exactly — then shows the one-line change that turns BPE into WordPiece, and runs the real tokenisers.",

  objectives: [
    "Compare word, character and subword tokenisation on vocabulary and OOV behaviour",
    "Train BPE by hand and apply the merges to an unseen word",
    "Explain why byte-level BPE can never produce an unknown token",
    "State how WordPiece's merge criterion differs from BPE's and what it changes",
    "Read a real tokeniser's output, including the leading-space marker"
  ],

  prerequisites: ["1.2"],

  blocks: [

    { t: "h2", n: "01", text: "The methods", id: "methods" },

    {"kind": "trace", "title": "Six schemes, and only one of them can never say UNK", "caption": "Read the two ends against each other. **Word-level has a large vocabulary and handles an unseen word badly — it emits `[UNK]` and the information is gone. Byte-level BPE has the largest vocabulary of all and can never emit `[UNK]`**, because every input is a sequence of byte values and every byte value is in the table. Character-level gets the same guarantee with a ~256-symbol vocabulary, and pays for it in sequence length instead.", "left": "scheme", "codeW": 200, "vars": ["vocab", "an unseen word becomes"], "steps": [{"code": "word-level", "state": ["large", "[UNK] - information gone"], "tone": "crit"}, {"code": "character-level", "state": ["~256", "its characters - always works"], "changed": [0, 1], "tone": "good"}, {"code": "BPE / WordPiece", "state": ["30K-50K", "subword pieces"], "changed": [0, 1], "tone": "good"}, {"code": "Unigram / SentencePiece", "state": ["32K-64K", "subword pieces"], "changed": [0], "tone": "good"}, {"code": "byte-level BPE", "state": ["50K-100K", "bytes - UNK is impossible"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-1_3-01-0"},















    /* program:1 */ { t: "table", head: ["Scheme", "Typical vocabulary", "A word never seen in training"],
      rows: [
        ["Word-level", "Very large", "Lost: it becomes `[UNK]`"],
        ["Character-level", "A few hundred symbols", "Fine, unless the character itself is new"],
        ["BPE", "30,000 to 50,000", "Split into known pieces"],
        ["WordPiece", "About 30,000", "Split into known pieces; a new character gives `[UNK]`"],
        ["Unigram (SentencePiece)", "32,000 to 64,000", "Split into known pieces"],
        ["Byte-level BPE", "50,000 to 200,000", "Always representable, since every text is bytes"]
      ] } /* end program:1 */,

    { t: "callout", kind: "mental", title: "Vocabulary size and sequence length trade against each other",
      body: [{ t: "p", text: "Word-level tokenisation gives short sequences and an enormous vocabulary with an unavoidable `[UNK]` problem — any word you did not see in training is lost entirely. Character-level gives a tiny vocabulary and no OOV at all, but sequences become five to ten times longer, and since attention is quadratic in length that is expensive. Subword schemes sit in between deliberately: common words stay whole so sequences stay short, and rare words degrade into pieces rather than disappearing. The vocabulary size is the dial between those extremes, and 30,000 to 50,000 is where the field settled for English." }] },

    { t: "h2", n: "02", text: "Training BPE by hand", id: "training" },

    {"kind": "trace", "title": "Three rounds, and the winner changes because the previous merge changed the counts", "caption": "The whole algorithm is in the third column. **Round 1 merges `u+g` at 20. That merge removes `(p,u)` from 17 down to 12, because five of those `pu` pairs were in `pug`, which is now `p·ug`** — so round 2's winner is `(u,n)` at 16 rather than the pair that was second a moment ago. **Each merge rewrites the frequency table it will be scored against next**, which is why BPE has to be run rather than predicted.", "left": "round", "codeW": 130, "vars": ["top pair", "runner-up", "merge"], "steps": [{"code": "1", "state": ["(u,g)=20", "(p,u)=17", "u + g -> ug"], "tone": "good"}, {"code": "2", "state": ["(u,n)=16", "(h,ug)=15", "u + n -> un"], "changed": [0, 1, 2], "tone": "good", "note": "(p,u) fell 17 -> 12"}, {"code": "3", "state": ["(h,ug)=15", "(p,un)=12", "h + ug -> hug"], "changed": [0, 1, 2], "tone": "good"}, {"code": "result", "state": ["3 merges", "vocab 7 -> 10", "match: True"], "tone": "violet"}], "t": "diagram", "id": "dg-1_3-02-1"},















    { t: "p", text: "Start with every word as a sequence of characters, count adjacent pairs weighted by word frequency, merge the winner, repeat. The corpus is five words:" },

    /* program:2 */ { t: "code", lang: "python", title: "Three merges, with every pair count (executed)", code: `from collections import Counter
corpus = {"hug": 10, "pug": 5, "pun": 12, "bun": 4, "hugs": 5}
words = {w: list(w) for w in corpus}
merges = []
print("base vocabulary:", sorted({c for w in corpus for c in w}))

def pair_counts():
    counts = Counter()
    for w, freq in corpus.items():
        for pair in zip(words[w], words[w][1:]):
            counts[pair] += freq                          # weighted by how often the word occurs
    return counts

for step in range(1, 4):
    counts = pair_counts()
    (a, b), n = counts.most_common(1)[0]
    print(f"\\nround {step}:", "  ".join(f"({x},{y})={c}" for (x, y), c in counts.most_common(4)))
    for w, s in words.items():
        i = 0
        while i < len(s) - 1:
            if (s[i], s[i + 1]) == (a, b): s[i:i + 2] = [a + b]
            i += 1
    merges.append((a, b))
    print(f"  merge {a} + {b} -> {a + b}:", "  ".join(f"{'·'.join(s)}({corpus[w]})" for w, s in words.items()))`,
      out: `base vocabulary: ['b', 'g', 'h', 'n', 'p', 's', 'u']

round 1: (u,g)=20  (p,u)=17  (u,n)=16  (h,u)=15
  merge u + g -> ug: h·ug(10)  p·ug(5)  p·u·n(12)  b·u·n(4)  h·ug·s(5)

round 2: (u,n)=16  (h,ug)=15  (p,u)=12  (p,ug)=5
  merge u + n -> un: h·ug(10)  p·ug(5)  p·un(12)  b·un(4)  h·ug·s(5)

round 3: (h,ug)=15  (p,un)=12  (p,ug)=5  (ug,s)=5
  merge h + ug -> hug: hug(10)  p·ug(5)  p·un(12)  b·un(4)  hug·s(5)` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "Every count reproduces exactly",
      body: [{ t: "p", text: "`(u,g)` scores 20 because it appears in `hug` (10), `pug` (5) and `hugs` (5) — the counts are weighted by how often each word occurs, not by how many distinct words contain the pair. After merging, the counts are recomputed from scratch, which is why `(h,u)` at 15 in round 1 becomes `(h,ug)` at 15 in round 2: the pair is still there, it is just spelled differently now. Watching `pun` and `bun` stay split as `p·un` and `b·un` while `hug` becomes a single token is the whole algorithm in one picture — **frequency decides what gets to be a word**." }] },

    /* program:3 */ { t: "code", lang: "python", title: "What the tokeniser has learned (executed)", code: `vocab = sorted({c for w in corpus for c in w} | {a + b for a, b in merges})
print("merges, in order:", merges)
print("vocabulary:", vocab)`,
      out: `merges, in order: [('u', 'g'), ('u', 'n'), ('h', 'ug')]
vocabulary: ['b', 'g', 'h', 'hug', 'n', 'p', 's', 'u', 'ug', 'un']` } /* end program:3 */,

    { t: "code", lang: "python", title: "Train and encode",
      code: `def bpe_train(corpus, num_merges):
    vocab = {tuple(word): freq for word, freq in corpus.items()}
    merges = []
    for _ in range(num_merges):
        pairs = Counter()
        for symbols, freq in vocab.items():
            for a, b in zip(symbols, symbols[1:]):
                pairs[(a, b)] += freq        # weighted by word frequency
        if not pairs: break
        best = max(pairs, key=pairs.get)
        merges.append(best)
        ...                                   # rewrite every word with the pair glued
    return merges

def bpe_encode(word, merges):
    symbols = list(word)
    for a, b in merges:                       # apply each rule in LEARNED ORDER
        i = 0
        while i < len(symbols) - 1:
            if symbols[i] == a and symbols[i+1] == b:
                symbols[i:i+2] = [a + b]      # glue, then re-check the same position
            else:
                i += 1
    return symbols`,
      caption: "The order of the merge list is the model. Apply the rules in a different order and you get different tokens for the same word." },

    /* trace:bpe — generated by .build/nlp/add_traces.py; edit that script, not this block */
    {
      t: "trace",
      kind: "grid",
      title: "Byte-pair encoding, merge by merge",
      caption: "Four words with their counts. Green marks the symbol that was just created. After six merges *low* is nearly whole, and the ending *est* has become one piece.",
      hint: "Seven steps",
      frames: [
        {
          label: "start",
          rowLabels: ["low ×5", "lower ×2", "newest ×6", "widest ×3"],
          cells: [
            ["l", "o", "w", "_", "", "", ""],
            ["l", "o", "w", "e", "r", "_", ""],
            ["n", "e", "w", "e", "s", "t", "_"],
            ["w", "i", "d", "e", "s", "t", "_"]
          ],
          vars: "vocabulary: 11 symbols",
          note: "**Start with characters.** The underscore marks the end of a word. Each word counts as often as it occurs in the corpus."
        },
        {
          label: "merge 1",
          rowLabels: ["low ×5", "lower ×2", "newest ×6", "widest ×3"],
          cells: [
            ["l", "o", "w", "_", "", "", ""],
            ["l", "o", "w", "e", "r", "_", ""],
            ["n", "e", "w", "es", "t", "_", ""],
            ["w", "i", "d", "es", "t", "_", ""]
          ],
          good: [[2, 3], [3, 3]],
          vars: "vocabulary: 12 symbols",
          note: "**e + s → es**, the most frequent pair, seen 9 times. 3 pairs tie at this count; the first one seen wins."
        },
        {
          label: "merge 2",
          rowLabels: ["low ×5", "lower ×2", "newest ×6", "widest ×3"],
          cells: [
            ["l", "o", "w", "_", "", "", ""],
            ["l", "o", "w", "e", "r", "_", ""],
            ["n", "e", "w", "est", "_", "", ""],
            ["w", "i", "d", "est", "_", "", ""]
          ],
          good: [[2, 3], [3, 3]],
          vars: "vocabulary: 13 symbols",
          note: "**es + t → est**, the most frequent pair, seen 9 times. 2 pairs tie at this count; the first one seen wins."
        },
        {
          label: "merge 3",
          rowLabels: ["low ×5", "lower ×2", "newest ×6", "widest ×3"],
          cells: [
            ["l", "o", "w", "_", "", "", ""],
            ["l", "o", "w", "e", "r", "_", ""],
            ["n", "e", "w", "est_", "", "", ""],
            ["w", "i", "d", "est_", "", "", ""]
          ],
          good: [[2, 3], [3, 3]],
          vars: "vocabulary: 14 symbols",
          note: "**est + _ → est_**, the most frequent pair, seen 9 times."
        },
        {
          label: "merge 4",
          rowLabels: ["low ×5", "lower ×2", "newest ×6", "widest ×3"],
          cells: [
            ["lo", "w", "_", "", "", "", ""],
            ["lo", "w", "e", "r", "_", "", ""],
            ["n", "e", "w", "est_", "", "", ""],
            ["w", "i", "d", "est_", "", "", ""]
          ],
          good: [[0, 0], [1, 0]],
          vars: "vocabulary: 15 symbols",
          note: "**l + o → lo**, the most frequent pair, seen 7 times. 2 pairs tie at this count; the first one seen wins."
        },
        {
          label: "merge 5",
          rowLabels: ["low ×5", "lower ×2", "newest ×6", "widest ×3"],
          cells: [
            ["low", "_", "", "", "", "", ""],
            ["low", "e", "r", "_", "", "", ""],
            ["n", "e", "w", "est_", "", "", ""],
            ["w", "i", "d", "est_", "", "", ""]
          ],
          good: [[0, 0], [1, 0]],
          vars: "vocabulary: 16 symbols",
          note: "**lo + w → low**, the most frequent pair, seen 7 times."
        },
        {
          label: "merge 6",
          rowLabels: ["low ×5", "lower ×2", "newest ×6", "widest ×3"],
          cells: [
            ["low", "_", "", "", "", "", ""],
            ["low", "e", "r", "_", "", "", ""],
            ["ne", "w", "est_", "", "", "", ""],
            ["w", "i", "d", "est_", "", "", ""]
          ],
          good: [[2, 0]],
          vars: "vocabulary: 17 symbols",
          note: "**n + e → ne**, the most frequent pair, seen 6 times. 3 pairs tie at this count; the first one seen wins."
        }
      ]
    },
    /* end trace:bpe */

    { t: "h2", n: "03", text: "Encoding an unseen word", id: "encoding" },

    {"kind": "trace", "title": "A word never seen, encoded from pieces that were", "caption": "**`bug` never appeared in training and still encodes cleanly as `b` + `ug`, because both pieces are in the vocabulary** — that is the property that makes subword tokenisation work at all. And `mug` is the limit stated exactly: **`m` was never in the corpus, so there is no symbol for it**, which is what byte-level BPE fixes by making the base alphabet the 256 byte values instead of whatever characters happened to appear.", "left": "word", "codeW": 130, "vars": ["encoding", "seen in training?"], "steps": [{"code": "hugs", "state": ["['hug', 's']", "yes, as a word"], "tone": "good"}, {"code": "pun", "state": ["['p', 'un']", "yes, as a word"], "changed": [0], "tone": "good"}, {"code": "bug", "state": ["['b', 'ug']", "NO - both pieces were"], "changed": [0, 1], "tone": "good", "note": "the whole point"}, {"code": "mug", "state": ["['m', 'ug']", "'m' never appeared"], "changed": [0, 1], "tone": "crit", "note": "the limit"}], "t": "diagram", "id": "dg-1_3-03-2"},















    /* program:4 */ { t: "code", lang: "python", title: "Encode words, seen and unseen (executed)", code: `def encode(word):
    s = list(word)
    for a, b in merges:                                   # the rules, in the order they were learned
        i = 0
        while i < len(s) - 1:
            if (s[i], s[i + 1]) == (a, b): s[i:i + 2] = [a + b]
            else: i += 1
    return s
for w in ("hugs", "bug", "pun", "mug"):
    pieces = encode(w)
    print(f"{w:5s} -> {pieces}   not in the vocabulary: {[p for p in pieces if p not in vocab]}")`,
      out: `hugs  -> ['hug', 's']   not in the vocabulary: []
bug   -> ['b', 'ug']   not in the vocabulary: []
pun   -> ['p', 'un']   not in the vocabulary: []
mug   -> ['m', 'ug']   not in the vocabulary: ['m']` } /* end program:4 */,

    { t: "p", text: "`bug` never appeared in training, and it still encodes cleanly as `b` + `ug` because both pieces are in the vocabulary. That is the property that makes subword tokenisation work: **a word you have never seen is represented by pieces you have.** But `mug` exposes the limit — `m` was never in the corpus, so there is no symbol for it at all." },

    { t: "h2", n: "04", text: "Byte-level BPE", id: "byte-level" },

    {"kind": "flow", "title": "Make the alphabet the byte values and the problem stops existing", "caption": "A character-level base vocabulary **cannot represent text outside its training alphabet** — and `Müller 😀` is exactly that text. As raw bytes it is `[77, 195, 188, 108, 108, 101, 114, 32, 240, 159, 152, 128]`, **and every one of those values is in 0..255**, so the base vocabulary covers all possible input by construction. **The cost is in the sequence: one character can take four bytes, so unusual text tokenises longer** — 10 tokens for 11 characters of mixed script, against 2 tokens for 11 characters of plain English, measured below.", "cols": 3, "nodes": [{"id": "c", "label": "A character alphabet is whatever you saw", "sub": "so new characters have no symbol", "tone": "crit"}, {"id": "b", "label": "Bytes: every input is 0..255", "sub": "Müller 😀 -> [77, 195, 188, ...]", "tone": "good"}, {"id": "a", "label": "So the base vocab covers everything", "sub": "by construction, not by luck", "tone": "good"}, {"id": "l", "label": "One character can be four bytes", "sub": "10 tokens for 9 characters", "tone": "warn"}, {"id": "p", "label": "UNK traded for sequence length", "sub": "which is the real trade", "tone": "violet"}], "edges": [["c", "b"], ["b", "a"], ["a", "l"], ["l", "p"]], "t": "diagram", "id": "dg-1_3-04-3"},















    /* program:5 */ { t: "code", lang: "python", title: "The same idea, starting from bytes (executed)", code: `text = "Müller 😀"
print(len(text), "characters,", len(text.encode("utf-8")), "bytes:", list(text.encode("utf-8")))`,
      out: `8 characters, 12 bytes: [77, 195, 188, 108, 108, 101, 114, 32, 240, 159, 152, 128]` } /* end program:5 */,

    { t: "callout", kind: "insight", title: "Start from the 256 bytes and `[UNK]` becomes impossible",
      body: [{ t: "p", text: "Any text, in any script, is a sequence of bytes, and there are only 256 possible bytes. Start BPE from those instead of from characters and every conceivable input — an emoji, an alphabet you never trained on, a corrupted file — is already representable. That is why GPT-2 and the open models that followed it, such as RoBERTa and Llama 3, use byte-level BPE: there is **no unknown token in the vocabulary because there is no way to produce one**. The cost appears in the next section." }] },

    { t: "h2", n: "05", text: "WordPiece and Unigram", id: "variants" },

    {"kind": "trace", "title": "The same table, two criteria, two different merges", "caption": "BPE takes the **count** and merges `(u,g)` at 20. WordPiece divides by how often the parts occur alone, **and `(g,s)` wins at 0.05 on a count of 5** — because `g` and `s` are rare on their own, so seeing them together is informative. **BPE asks “what is common”; WordPiece asks “what is surprisingly common”**, which is pointwise mutual information in all but name, and is why the two produce different vocabularies from identical text.", "left": "pair", "codeW": 130, "vars": ["freq", "freq(a)*freq(b)", "WordPiece score"], "steps": [{"code": "(u,g)", "state": ["20", "720", "0.0278"], "tone": "good", "note": "BPE merges this"}, {"code": "(p,u)", "state": ["17", "612", "0.0278"], "changed": [0, 1], "tone": "accent"}, {"code": "(u,n)", "state": ["16", "576", "0.0278"], "changed": [0, 1], "tone": "accent"}, {"code": "(g,s)", "state": ["5", "100", "0.0500"], "changed": [0, 1, 2], "tone": "violet", "note": "WordPiece merges this"}], "t": "diagram", "id": "dg-1_3-05-4"},















    { t: "math", tex: "\\text{BPE: } \\arg\\max_{(a,b)} \\; \\text{freq}(a,b) \\qquad\\qquad \\text{WordPiece: } \\arg\\max_{(a,b)} \\; \\frac{\\text{freq}(a,b)}{\\text{freq}(a)\\cdot\\text{freq}(b)}" },

    /* program:6 */ { t: "code", lang: "python", title: "The first merge, by BPE's rule and by WordPiece's (executed)", code: `words = {w: list(w) for w in corpus}
counts, single = pair_counts(), Counter()
for w, freq in corpus.items():
    for c in w: single[c] += freq
score = {p: n / (single[p[0]] * single[p[1]]) for p, n in counts.items()}
for p, n in counts.most_common():
    print(f"({p[0]},{p[1]})  count {n:2d}   count / (count({p[0]}) x count({p[1]})) = {n}/{single[p[0]] * single[p[1]]} = {score[p]:.4f}")
print("BPE merges", max(counts, key=counts.get), "  WordPiece merges", max(score, key=score.get))`,
      out: `(u,g)  count 20   count / (count(u) x count(g)) = 20/720 = 0.0278
(p,u)  count 17   count / (count(p) x count(u)) = 17/612 = 0.0278
(u,n)  count 16   count / (count(u) x count(n)) = 16/576 = 0.0278
(h,u)  count 15   count / (count(h) x count(u)) = 15/540 = 0.0278
(g,s)  count  5   count / (count(g) x count(s)) = 5/100 = 0.0500
(b,u)  count  4   count / (count(b) x count(u)) = 4/144 = 0.0278
BPE merges ('u', 'g')   WordPiece merges ('g', 's')` } /* end program:6 */,

    { t: "callout", kind: "insight", title: "Same corpus, different first merge",
      body: [{ t: "p", text: "BPE asks which pair is **most frequent**; WordPiece asks which pair is **most surprisingly frequent relative to its parts**. On this corpus that produces genuinely different answers: BPE merges `(u,g)` at a count of 20, while WordPiece merges `(g,s)` at a count of only 5, because `g` and `s` are individually rare and their co-occurrence is therefore informative. The tie at 0.027778 among the top four is an artefact of this tiny corpus, where several pairs happen to share a ratio — on real text the scores separate cleanly. The memory hook: BPE is *merge the most common pair*, WordPiece is *merge the pair that is common relative to its parts*, and Unigram runs in the opposite direction entirely — start with a huge vocabulary and prune the tokens that cost the least likelihood." }] },

    { t: "table", head: ["Scheme", "Merge criterion", "Continuation marker", "Used by"],
      rows: [
        ["**BPE**", "The most frequent adjacent pair", "None (space-prefix in byte-level)", "GPT-2/3/4, RoBERTa, LLaMA"],
        ["**WordPiece**", "Highest `freq(a,b) / (freq(a)·freq(b))`", "`##` means glued to previous", "BERT, DistilBERT, ELECTRA"],
        ["**Unigram**", "Start huge, prune what hurts likelihood least", "—", "T5, ALBERT, XLNet"]
      ] },

    { t: "h2", n: "06", text: "The real tokenisers", id: "real" },

    {"kind": "trace", "title": "The same word through two real tokenisers, and one surprise", "caption": "BERT marks every continuation with `##`, so the pieces are visibly glued. GPT-2 marks the **space** instead, with `Ġ` — and that is the surprise worth keeping: **the real tokeniser produces `Ġtransformative` as one token, not ` transform` plus `ative`.** Which means a leading space is part of the token, so `'Hello world'` and `' Hello world'` tokenise differently: **in byte-level BPE, whitespace is data rather than a delimiter.**", "left": "input", "codeW": 170, "vars": ["BERT (WordPiece)", "GPT-2 (byte-level BPE)"], "steps": [{"code": "'unbelievably'", "state": ["un ##bel ##ie ##va ##bly", "un bel iev ably"], "tone": "good"}, {"code": "' transformative'", "state": ["transform ##ative", "Ġtransformative - ONE token"], "changed": [0, 1], "tone": "violet"}, {"code": "'Hello world'", "state": ["hello world", "['Hello', 'Ġworld']"], "changed": [0, 1], "tone": "accent"}, {"code": "' Hello world'", "state": ["hello world", "['ĠHello', 'Ġworld']"], "changed": [1], "tone": "warn", "note": "space is data"}, {"code": "vocab", "state": ["30522", "50257"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-1_3-06-5"},















    /* program:7 */ { t: "code", lang: "python", title: "Two real tokenisers on the same words (executed)", code: `from transformers import AutoTokenizer
bert, gpt2 = AutoTokenizer.from_pretrained("bert-base-uncased"), AutoTokenizer.from_pretrained("gpt2")
for name, tok in (("BERT, WordPiece", bert), ("GPT-2, byte-level BPE", gpt2)):
    print(f"{name:22s} vocabulary {tok.vocab_size:,}   {tok.tokenize('unbelievably transformative')}")
ids = bert("Hello, world!")["input_ids"]
print("\\nBERT ids:", ids, "=", bert.convert_ids_to_tokens(ids))
print("decoded :", bert.decode(ids))`,
      out: `BERT, WordPiece        vocabulary 30,522   ['un', '##bel', '##ie', '##va', '##bly', 'transform', '##ative']
GPT-2, byte-level BPE  vocabulary 50,257   ['un', 'bel', 'iev', 'ably', 'Ġtransformative']

BERT ids: [101, 7592, 1010, 2088, 999, 102] = ['[CLS]', 'hello', ',', 'world', '!', '[SEP]']
decoded : [CLS] hello, world! [SEP]` } /* end program:7 */,

    { t: "p", text: "BERT's split matches exactly, with `##` marking each continuation, and so does the encode to `[101, 7592, 1010, 2088, 999, 102]`. GPT-2 differs from the commonly published output: the real tokeniser produces **`Ġtransformative` as a single token**, not ` transform` plus `ative`. The `Ġ` is how byte-level BPE renders a leading space — the space is part of the token." },

    /* program:8 */ { t: "code", lang: "python", title: "Spaces, emoji and Chinese in GPT-2 (executed)", code: `for t in ("Hello world", " Hello world", "Müller 😀 你好"):
    ids = gpt2(t)["input_ids"]
    print(f"{t!r:18} {len(t):2d} characters -> {len(ids):2d} tokens  {gpt2.convert_ids_to_tokens(ids)}")`,
      out: `'Hello world'      11 characters ->  2 tokens  ['Hello', 'Ġworld']
' Hello world'     12 characters ->  2 tokens  ['ĠHello', 'Ġworld']
'Müller 😀 你好'      11 characters -> 10 tokens  ['M', 'Ã¼', 'ller', 'ĠðŁĺ', 'Ģ', 'Ġ', 'ä½', 'ł', 'å¥', '½']` } /* end program:8 */,

    { t: "callout", kind: "trap", title: "A leading space changes the token, and non-Latin text costs several times more",
      body: [{ t: "p", text: "`Hello` and `ĠHello` are **different token IDs** in GPT-2. That is why prompts are sensitive to whitespace in ways that look superstitious until you see the tokenisation, and why a trailing space before a completion can measurably change the output. The second line is the byte-level cost: an 11-character string containing one emoji and two CJK characters became **ten tokens**, where 11 characters of English became two, because each of those characters is several bytes and none of those byte sequences was frequent enough in training to merge. English averages well under one token per word; text in an underrepresented script can cost three or four times more, which is a direct and often-unnoticed cost in both context window and API billing." }] },

    { t: "h2", n: "07", text: "Special tokens", id: "special" },

    {"kind": "layers", "title": "Seven special tokens, and only one of them can break your model silently", "caption": "`[CLS]`, `[SEP]` and `[MASK]` are architectural — the pretraining objective is built around them, so using the wrong one fails loudly. **`[PAD]` is the dangerous one: it exists only to make a batch rectangular, and it must be masked out, or attention spends weight on positions that mean nothing** — which is a quiet accuracy loss rather than an error. And `[UNK]` is the row byte-level BPE deletes from the list entirely.", "items": [{"label": "[CLS]", "sub": "first position; its final state is the sentence vector", "tone": "accent", "side": "BERT"}, {"label": "[SEP]", "sub": "sentence boundary, and end of input", "tone": "accent", "side": "BERT"}, {"label": "[MASK]", "sub": "what the pretraining objective predicts", "tone": "accent", "side": "BERT"}, {"label": "[PAD]", "sub": "batch alignment - MUST be masked out", "tone": "crit", "side": "silent"}, {"label": "[UNK]", "sub": "byte-level BPE never needs it", "tone": "warn", "side": "avoidable"}, {"label": "<|endoftext|> / <s> </s>", "sub": "document and sequence boundaries", "tone": "good", "side": "GPT, T5"}], "t": "diagram", "id": "dg-1_3-07-6"},















    { t: "table", head: ["Token", "Model", "Purpose"],
      rows: [
        ["`[CLS]`", "BERT", "Classification token, first position — its final hidden state is the sentence representation"],
        ["`[SEP]`", "BERT", "Separator between sentences, and end of input"],
        ["`[MASK]`", "BERT", "The masked token that the pretraining objective predicts"],
        ["`[PAD]`", "All", "Padding for batch alignment — must be masked out, or attention spends weight on it"],
        ["`[UNK]`", "All", "Unknown token. Byte-level BPE never needs it"],
        ["`<|endoftext|>`", "GPT-2/3", "Document boundary"],
        ["`<s>`, `</s>`", "T5, LLaMA", "Start and end of sequence"]
      ] },

    { t: "exercise", kind: "practice", title: "Train a tokeniser and probe it", difficulty: "core", minutes: 40,
      prompt: "Implement BPE training and encoding, and reproduce the three-merge trace exactly. Then train it on a real corpus at vocabulary sizes of 500, 2,000 and 10,000, and for each record the mean number of tokens per word and the fraction of words that stay whole. Plot both against vocabulary size. Finally, tokenise the same paragraph with a real BERT and GPT-2 tokeniser, and tokenise the same content in two different languages to compare token counts.",
      requirements: [
        "Implement BPE training and encoding and reproduce the three-merge trace",
        "Train at vocabulary sizes 500, 2,000 and 10,000 and record tokens per word and whole-word fraction",
        "Plot both against vocabulary size",
        "Tokenise the same content with BERT and GPT-2 tokenisers in two languages and compare"
      ],
      hints: [
        "Weight the pair counts by word frequency, not by document count.",
        "Apply merges in learned order when encoding, and re-check the same position after a glue.",
        "Mean tokens per word falls steeply at first and then flattens — find the knee."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import re
from collections import Counter
from sklearn.datasets import fetch_20newsgroups
from transformers import AutoTokenizer, logging as hf_logging
hf_logging.set_verbosity_error()

def symbols(word, eow):
    return tuple(word) + (("</w>",) if eow else ())                  # the end-of-word marker is ONE symbol

def train_bpe(word_freqs, num_merges, eow=True):
    words = {symbols(w, eow): f for w, f in word_freqs.items()}
    merges = []
    for _ in range(num_merges):
        pairs = Counter()
        for w, f in words.items():
            for a, b in zip(w, w[1:]): pairs[(a, b)] += f
        if not pairs: break                                           # every word is already one token
        best = max(pairs, key=lambda p: (pairs[p], p))                # most frequent; ties broken deterministically
        merges.append(best)
        new = {}
        for w, f in words.items():
            out, i = [], 0
            while i < len(w):
                if i < len(w) - 1 and (w[i], w[i + 1]) == best: out.append(w[i] + w[i + 1]); i += 2
                else: out.append(w[i]); i += 1
            new[tuple(out)] = f
        words = new
    return merges

def encode(word, merges, eow=True):
    w = list(symbols(word, eow))
    for a, b in merges:                                               # apply merges in the order they were learned
        i, out = 0, []
        while i < len(w):
            if i < len(w) - 1 and w[i] == a and w[i + 1] == b: out.append(a + b); i += 2
            else: out.append(w[i]); i += 1
        w = out
    return w

toy = {"hug": 10, "pug": 5, "pun": 12, "bun": 4, "hugs": 5}
m = train_bpe(toy, 3, eow=False)
print("three merges:", m, "  expected [('u','g'), ('u','n'), ('h','ug')]:", m == [("u", "g"), ("u", "n"), ("h", "ug")])
for w in ["hugs", "bug", "pun"]: print(f"  {w:<5} -> {encode(w, m, eow=False)}")

docs = fetch_20newsgroups(subset="train", remove=("headers", "footers", "quotes")).data[:4000]
freqs = Counter(w for d in docs for w in re.findall(r"[a-z]+", d.lower()))
held = [w for d in fetch_20newsgroups(subset="test", remove=("headers", "footers", "quotes")).data[:500] for w in re.findall(r"[a-z]+", d.lower())]
top = dict(freqs.most_common(3000))                                  # the 3k commonest types, for speed
base = len({c for w in top for c in w}) + 1                           # letters plus </w>
all_merges = train_bpe(top, 10000 - base)                             # a smaller vocabulary's merges are a prefix of this list
print(f"\\ntrained on the {len(top):,} commonest of {len(freqs):,} word types; {len(all_merges):,} merges before every type was one token")
print("vocab size   tokens per word (held-out text)   words kept whole")
for vocab in [500, 2000, 10000]:
    merges = all_merges[: vocab - base]; cache = {}; toks = whole = 0
    for w in held:
        if w not in cache: cache[w] = encode(w, merges)
        toks += len(cache[w]); whole += len(cache[w]) == 1
    print(f"{min(vocab, base + len(all_merges)):>10}   {toks / len(held):31.2f}   {whole / len(held):15.1%}")

text_en = "The committee postponed the decision because the evidence was incomplete."
text_de = "Der Ausschuss verschob die Entscheidung, weil die Beweislage unvollständig war."
for name in ["bert-base-uncased", "gpt2"]:
    tok = AutoTokenizer.from_pretrained(name)
    en, de = tok.tokenize(text_en), tok.tokenize(text_de)
    print(f"\\n{name}: English {len(en)} tokens, German {len(de)} tokens ({len(de) / len(en):.2f}x)")
    print("  de:", de)`,
        out: `three merges: [('u', 'g'), ('u', 'n'), ('h', 'ug')]   expected [('u','g'), ('u','n'), ('h','ug')]: True
  hugs  -> ['hug', 's']
  bug   -> ['b', 'ug']
  pun   -> ['p', 'un']

trained on the 3,000 commonest of 41,878 word types; 4,899 merges before every type was one token
vocab size   tokens per word (held-out text)   words kept whole
       500                              2.08             53.2%
      2000                              1.57             71.1%
      4926                              1.35             82.7%

bert-base-uncased: English 11 tokens, German 30 tokens (2.73x)
  de: ['der', 'aus', '##sch', '##uss', 've', '##rs', '##cho', '##b', 'die', 'en', '##ts', '##che', '##id', '##ung', ',', 'wei', '##l', 'die', 'be', '##wei', '##sl', '##age', 'un', '##vo', '##lls', '##tan', '##di', '##g', 'war', '.']

gpt2: English 11 tokens, German 31 tokens (2.82x)
  de: ['Der', 'ĠA', 'uss', 'ch', 'uss', 'Ġvers', 'ch', 'ob', 'Ġdie', 'ĠEnt', 'sche', 'id', 'ung', ',', 'Ġwe', 'il', 'Ġdie', 'ĠB', 'ew', 'e', 'isl', 'age', 'Ġun', 'v', 'oll', 'st', 'Ã¤', 'nd', 'ig', 'Ġwar', '.']`,
       
        notes: [
          { t: "p", text: "The tokens-per-word curve has a clear knee, and that is how vocabulary size is actually chosen: below it you pay a lot of sequence length for a small vocabulary, above it you pay a lot of embedding parameters for diminishing reductions in length. The knee's position depends on the language — morphologically rich languages like Finnish or Turkish need a larger vocabulary to reach the same tokens-per-word as English, which is one concrete way multilingual models are harder." },
          { t: "p", text: "Comparing real tokenisers, the thing to notice is that GPT-2 attaches the leading space to the token, so `Hello` and `ĠHello` are different IDs, while BERT lowercases and uses `##` to mark continuation. Both are reasonable and they are not interchangeable, which is why a model and its tokeniser must always travel together. Loading the wrong tokeniser produces valid-looking token IDs that mean something else, and nothing errors." },
          { t: "p", text: "The cross-language comparison is the one with practical consequences. I measured an 11-character string with an emoji and two CJK characters costing ten tokens, where the 11 characters of `Hello world` cost two. That ratio is a direct consequence of what the training corpus contained, and it shows up as a smaller effective context window and a higher bill for exactly the users whose languages were underrepresented." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a Hindi customer base that cost four times as much",
      body: [
        { t: "p", text: "**Symptom.** A chatbot's per-conversation cost was several times higher for Hindi-speaking customers, and nobody had budgeted for it." },
        { t: "p", text: "**Mechanism.** The model's tokeniser had been trained mostly on English. Devanagari text broke into many more tokens per word, so the same conversation used far more context and cost more." },
        { t: "p", text: "**Fix.** Costs are estimated per language from tokenised samples before launch, and a model with a multilingual tokeniser was chosen for the markets that needed it." }
      ] }
  ],

  takeaways: [
    "Word-level gives short sequences and an `[UNK]` problem; character-level has no OOV but long sequences; subword sits between by design.",
    "BPE: count adjacent pairs weighted by word frequency, merge the winner, repeat. The merge count is the vocabulary size.",
    "The trace reproduces exactly: merges `[(u,g), (u,n), (h,ug)]`, and `hugs → ['hug','s']`, `bug → ['b','ug']`.",
    "An unseen word encodes from known pieces; a character never seen has no symbol at all.",
    "Byte-level BPE starts from the 256 bytes, so `[UNK]` cannot occur.",
    "WordPiece divides pair frequency by the product of the parts, which picked a different first merge on the same corpus.",
    "BERT's real output matches the commonly published one; GPT-2's does not — it gives `Ġtransformative` as one token.",
    "`Hello` and `ĠHello` are different tokens, and non-Latin text can cost three to four times more tokens."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "In BPE training, how are adjacent pairs counted?",
      options: ["Once per distinct word that contains them", "Weighted by each word's corpus frequency", "Once per document that contains them", "By the character position in each word"],
      answer: 1,
      why: "`(u,g)` scored 20 because it appears in `hug` (frequency 10), `pug` (5) and `hugs` (5). Weighting by word frequency is what makes BPE reflect the corpus rather than the dictionary — a rare word containing a pair contributes little, which is why frequent words end up as single tokens." },
    { stem: "Why can byte-level BPE never produce an `[UNK]` token?",
      options: ["It has a very large vocabulary", "Its base symbols are all 256 bytes", "It falls back to single characters", "It uses a special unknown handler"],
      answer: 1,
      why: "Any text in any script is a sequence of bytes and there are only 256 of them, so every possible input is representable from the base vocabulary up. The cost is that text in scripts underrepresented in training tokenises into many more pieces — measured at ten tokens for 11 characters of mixed script, against two for 11 characters of English." },
    { stem: "How does WordPiece's merge criterion differ from BPE's?",
      options: ["It merges the least frequent pair first", "Pair count over the parts' count product", "It merges pairs in alphabetical order", "It scores candidate pairs with a network"],
      answer: 1,
      why: "BPE takes `argmax freq(a,b)`; WordPiece takes `argmax freq(a,b)/(freq(a)·freq(b))`, favouring pairs that are common *relative to how common their parts are*. On the corpus BPE merged `(u,g)` at count 20 while WordPiece merged `(g,s)` at count 5, because `g` and `s` are individually rare." },
    { stem: "In GPT-2, are `Hello` and ` Hello` the same token?",
      options: ["Yes, because whitespace is stripped", "No: the leading space is in the token", "Only when the text is lowercased", "Yes, but each gets a different id"],
      answer: 1,
      why: "Byte-level BPE keeps the space, so `Hello` and `ĠHello` are distinct token IDs. That is why prompt behaviour is sensitive to trailing whitespace in ways that look superstitious until you look at the tokenisation — a space before a completion genuinely changes which tokens the model sees." }
  ] },

  interview: { title: "Interview", sub: "Tokenisation", questions: [
    { level: "Core", q: "Explain how BPE works.",
      strong: "Count adjacent pairs weighted by frequency, merge the most common, repeat; the ordered merge list is the model.",
      answer: [{ t: "p", text: "You start with every word split into characters. Then you count every adjacent pair of symbols across the corpus, weighted by how often each word occurs, glue the most frequent pair into a single new symbol, and repeat. The number of merges is your vocabulary size, and the ordered list of merges is the entire model — encoding a new word means splitting into characters and applying those rules in the same order. I have run the standard worked example: on a corpus of hug, pug, pun, bun and hugs, the first three merges are `u+g`, then `u+n`, then `h+ug`, after which `hugs` encodes as `hug` plus `s` while `bug`, which never appeared, encodes as `b` plus `ug`. That last part is the value: an unseen word is represented by pieces you do have, so there is no `[UNK]`. It is purely frequency-driven with no linguistic knowledge, which is also why it transfers to any language." }] },
    { level: "Core", q: "BPE, WordPiece or Unigram — what is the difference?",
      strong: "Which pair to merge: most frequent, most surprising, or prune from a large vocabulary instead.",
      answer: [{ t: "p", text: "All three produce subwords and differ only in how they choose. BPE merges the most frequent adjacent pair. WordPiece divides that frequency by the product of the two parts' individual frequencies, so it favours pairs that are common relative to how common their pieces are — on a small corpus I tested, that picked a completely different first merge, `(g,s)` at a count of five rather than `(u,g)` at twenty, because `g` and `s` were individually rare. Unigram goes the other direction: start with a very large candidate vocabulary and iteratively prune the tokens whose removal costs the least corpus likelihood. The practical differences are small; what matters more is byte-level versus character-level base vocabulary, since byte-level makes unknown tokens structurally impossible. The hook I use is: BPE merges the most common pair, WordPiece the surprisingly common pair, Unigram starts big and prunes down." }] },
    { level: "Senior", q: "Why must a model and its tokeniser always travel together?",
      strong: "Token IDs are arbitrary indices into one specific vocabulary — the wrong tokeniser produces valid-looking nonsense.",
      answer: [{ t: "p", text: "Because a token ID means nothing on its own. It is an index into one particular learned vocabulary, and the same integer maps to a different string in a different tokenizer. Loading the right model with the wrong tokenizer produces IDs in a valid range, so nothing errors — the model just receives a sequence that means something else and outputs fluent-looking rubbish. Beyond identity there are conventions that differ: GPT-2 attaches the leading space to the token, so `Hello` and `ĠHello` are distinct, while BERT lowercases and marks continuation with `##`. Special tokens differ too, and their positions matter — BERT's `[CLS]` has to be first because its final hidden state is the sentence representation. So I would always load both from the same checkpoint with `from_pretrained`, and if I saw a model producing confident nonsense I would check the tokenizer before looking at the weights." }] }
  ] }
});
