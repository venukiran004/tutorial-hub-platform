/* ============================================================================
   LESSON 2.7 — Machine Translation
   Marian en-fr and fr-en are run in both directions; BLEU is computed by
   hand and then shown scoring a failed translation perfectly
   (n26.py, n27.py, n27b.py).
   ========================================================================= */
EC.receiveLesson({
  id: "2.7",

  lede: "**The worst translation in this test scored a perfect round-trip BLEU of 1.0000, and a correct one scored 0.5789.** *He kicked the bucket* came back word for word, because the model had translated it literally into French, destroying the idiom, and then literally back. *The river bank was muddy* became *La rive était boueuse*, which is correct French, and lost points because *rive* already implies a river, so the word could not survive the return trip. This lesson runs both directions and shows where the metric and the meaning part company.",

  objectives: [
    "Run Marian and M2M100 and read the parameter counts honestly",
    "Compute BLEU's modified n-gram precision and brevity penalty by hand",
    "Explain why one zero-count n-gram order sends BLEU to zero",
    "Demonstrate three ways BLEU disagrees with translation quality",
    "Interpret a BLEU number against the standard bands"
  ],

  prerequisites: ["2.6", "2.5"],

  blocks: [

    { t: "h2", n: "01", text: "Neural machine translation", id: "nmt" },

    {"kind": "flow", "title": "Two families, and one of them needs to be told what language to emit", "caption": "**Marian/OPUS-MT is one small model per pair** — fast, CPU-friendly, hundreds of pairs published — against **M2M100's one model for 100 languages, any-to-any.** The multilingual one has a failure the per-pair one cannot have: **the decoder has to be told which language to produce, via a forced BOS token, and without it the model picks and often picks wrong.** Beam search is standard at **k = 4** for MT: keep the four best partial translations rather than the single best.", "cols": 3, "nodes": [{"id": "m", "label": "Marian / OPUS-MT: one model per pair", "sub": "fast, CPU-friendly", "tone": "good"}, {"id": "f", "label": "M2M100: one model, 100 languages", "sub": "any-to-any", "tone": "good"}, {"id": "s", "label": "So it needs src_lang and a forced BOS", "sub": "to know what to emit", "tone": "warn"}, {"id": "w", "label": "Without it the model picks, often wrong", "sub": "a failure per-pair models cannot have", "tone": "crit"}, {"id": "b", "label": "Beam search, k = 4", "sub": "the MT standard", "tone": "accent"}], "edges": [["m", "b"], ["f", "s"], ["s", "w"], ["w", "b"]], "t": "diagram", "id": "dg-2_7-01-0"},












    { t: "p", text: "Modern MT is an encoder-decoder transformer: the encoder reads the source sentence, the decoder generates the target one token at a time, attending back to the encoder at every step. Two families dominate what you will actually deploy." },

    { t: "dl", items: [
      ["Marian / OPUS-MT", "One small model per language pair, from Helsinki-NLP. Fast, CPU-friendly, hundreds of pairs published."],
      ["M2M100", "One model, 100 languages, any-to-any. You set `src_lang` and force the target language's BOS token."],
      ["Forced BOS token", "How a multilingual decoder is told which language to emit. Without it the model picks, and often picks wrong."],
      ["Beam search", "Keep the k best partial translations at each step rather than the single best. Standard at k = 4 for MT."]
    ] },

    { t: "code", lang: "python", title: "Marian, English to French", code:
"import torch\nfrom transformers import MarianMTModel, MarianTokenizer\n\nname = \"Helsinki-NLP/opus-mt-en-fr\"\ntok = MarianTokenizer.from_pretrained(name)     # needs sentencepiece\nmod = MarianMTModel.from_pretrained(name).eval()\n\nfor src in [\"Machine learning is transforming the world.\",\n            \"The bank raised interest rates.\",\n            \"The river bank was muddy.\"]:\n    with torch.no_grad():\n        g = mod.generate(**tok(src, return_tensors=\"pt\"),\n                         num_beams=4, max_length=100)\n    print(tok.decode(g[0], skip_special_tokens=True))",
      caption: "This is commonly called through `pipeline(\"translation\", ...)`, which transformers 5.x removed. `MarianTokenizer` also requires `sentencepiece`, which is not a transformers dependency — install it separately." },

    { t: "out", text:
"75.1M params - a single-pair translation model is SMALL\n\nEN  Machine learning is transforming the world.\nFR  L'apprentissage automatique transforme le monde.\n\nEN  The bank raised interest rates.\nFR  La banque a relevé les taux d'intérêt.\n\nEN  The river bank was muddy.\nFR  La rive était boueuse." },

    { t: "callout", kind: "insight", title: "Word sense disambiguation, for free",
      body: [{ t: "p", text: "*Bank* became **banque** in the financial sentence and **rive** in the river sentence. Nobody gave the model a sense inventory or a disambiguation step — the encoder's contextual representation of *bank* simply differs between the two sentences, and the decoder reads that difference. This is the same fact you measured back in lesson 1.6 about static embeddings: one vector per word type cannot do this, and one vector per token can. The first output also matches the quoted translation exactly." }] },

    { t: "h2", n: "02", text: "M2M100: one model, any direction", id: "m2m" },

    { t: "code", lang: "python", title: "Direct translation between any two of 100 languages", code:
"from transformers import M2M100ForConditionalGeneration, M2M100Tokenizer\n\nmodel = M2M100ForConditionalGeneration.from_pretrained(\"facebook/m2m100_418M\")\ntok   = M2M100Tokenizer.from_pretrained(\"facebook/m2m100_418M\")\n\ntok.src_lang = \"en\"                       # tell the encoder the source\ninputs = tok(\"Life is beautiful.\", return_tensors=\"pt\")\n\ngenerated = model.generate(\n    **inputs,\n    forced_bos_token_id=tok.get_lang_id(\"hi\"))   # force Hindi output\nprint(tok.decode(generated[0], skip_special_tokens=True))",
      caption: "Forget `forced_bos_token_id` and the model chooses a language for you. It is the single most common M2M100 bug." },

    { t: "p", text: "M2M100's selling point is that it was trained on direct pairs rather than pivoting through English. Translating Hindi to French with Marian means Hindi → English → French, and every error in the first hop is inherited by the second. The cost is size: 418M parameters against Marian's 75.1M for a single pair, so if you only ever serve one direction Marian is five times cheaper." },

    { t: "diagram", kind: "compare", title: "One pair or one hundred",
      columns: [
        { title: "Marian per-pair", tone: "good", items: [
          "75.1M params per direction",
          "CPU inference is comfortable",
          "Best quality on its own pair",
          "N languages needs N x (N-1) models",
          "Cross-pair goes via English",
          "Pick when you serve 1-2 directions"
        ] },
        { title: "M2M100 multilingual", tone: "violet", items: [
          "418M params total",
          "GPU preferred",
          "Slightly behind on any single pair",
          "One model covers 9,900 directions",
          "Direct, no English pivot",
          "Pick when you serve many directions"
        ] }
      ] },

    { t: "h2", n: "03", text: "BLEU, from the definition", id: "bleu" },

    {"kind": "trace", "title": "A good translation scores exactly zero, because one precision is zero", "caption": "*“the cat is on the mat”* against *“the cat sat on the mat”* is one word wrong and **`sentence_bleu` returns 0.0000** — because BLEU is a **geometric** mean, and a six-word candidate has only three 4-grams, none of which matches. **One zero in the product sets the whole score to zero**, which is why smoothing exists and lifts it to 0.2541. The practical consequence: **sentence-level BLEU is close to meaningless on short sentences, and BLEU is a corpus-level metric.**", "left": "n", "codeW": 130, "vars": ["precision", "effect on the product"], "steps": [{"code": "1", "state": ["5/6 = 0.8333", "fine"], "tone": "good"}, {"code": "2", "state": ["3/5 = 0.6000", "fine"], "changed": [0], "tone": "good"}, {"code": "3", "state": ["1/4 = 0.2500", "fine"], "changed": [0], "tone": "warn"}, {"code": "4", "state": ["0/3 = 0.0000", "BLEU = 0.0000"], "changed": [0, 1], "tone": "crit", "note": "a geometric mean"}, {"code": "with smoothing", "state": ["-", "0.2541"], "changed": [1], "tone": "good"}], "t": "diagram", "id": "dg-2_7-03-1"},












    { t: "p", text: "BLEU is modified n-gram precision, geometrically averaged over n = 1 to 4, multiplied by a brevity penalty. Precision rather than recall, because a translation should not add content; the brevity penalty exists because precision alone would reward emitting one word you were sure of." },

    { t: "math", tex: "\\text{BLEU} = \\text{BP} \\cdot \\exp\\!\\left(\\sum_{n=1}^{4} w_n \\log p_n\\right), \\qquad \\text{BP} = \\begin{cases} 1 & c > r \\\\ e^{1 - r/c} & c \\leq r \\end{cases}" },

    { t: "code", lang: "python", title: "the BLEU example", code:
"from nltk.translate.bleu_score import sentence_bleu, SmoothingFunction\n\nreference = [[\"the\", \"cat\", \"sat\", \"on\", \"the\", \"mat\"]]\ncandidate =  [\"the\", \"cat\", \"is\", \"on\", \"the\", \"mat\"]\n\nprint(\"%.4f\" % sentence_bleu(reference, candidate))\n\n# and with smoothing, so a single zero order does not annihilate it\nsm = SmoothingFunction().method1\nprint(\"%.4f\" % sentence_bleu(reference, candidate, smoothing_function=sm))",
      caption: "One word differs out of six. Predict the score before reading the output." },

    { t: "out", text:
"reference : the cat sat on the mat\ncandidate : the cat is on the mat\n\nsentence_bleu = 0.0000\n\n  1-gram precision 5/6 = 0.8333\n  2-gram precision 3/5 = 0.6000\n  3-gram precision 1/4 = 0.2500\n  4-gram precision 0/3 = 0.0000    <- the geometric mean is now zero\n\nwith smoothing: 0.2541" },

    { t: "callout", kind: "trap", title: "Five of six words correct scores exactly zero",
      body: [{ t: "p", text: "The geometric mean multiplies the four precisions, so **one zero anywhere zeroes the product**. A six-word sentence has only three 4-grams, and changing one word in the middle breaks all three. This is why sentence-level BLEU is close to meaningless and why BLEU is defined as a *corpus* metric: aggregate the n-gram counts across the whole test set first, then divide, and a single sentence can no longer zero the result. If you must score single sentences, smoothing is mandatory — `method1` here moved 0.0000 to 0.2541." }] },

    { t: "h2", n: "04", text: "The brevity penalty", id: "bp" },

    {"kind": "trace", "title": "At five words of nine, BLEU is the brevity penalty and nothing else", "caption": "**Every n-gram the five-word candidate emitted was correct, so all four precisions are 1.0 and BLEU equals BP exactly — 0.4493.** That is the penalty doing the entire job. **Without it, the translator's optimal strategy would be to emit the three words it was most confident about and stop**, scoring perfect precision on a useless output. Note how steep it is at the short end: **one word of nine gives BP 0.0003**, which is `e^(1−r/c)` behaving exponentially.", "left": "candidate length", "codeW": 160, "vars": ["BP", "BLEU", "all precisions"], "steps": [{"code": "1 of 9", "state": ["0.0003", "0.0001", "1.0"], "tone": "crit"}, {"code": "3 of 9", "state": ["0.1353", "0.0761", "1.0"], "changed": [0, 1], "tone": "crit"}, {"code": "5 of 9", "state": ["0.4493", "0.4493", "1.0"], "changed": [0, 1], "tone": "violet", "note": "BLEU = BP exactly"}, {"code": "9 of 9", "state": ["1.0000", "1.0000", "1.0"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-2_7-04-2"},












    /* program:1 */ { t: "code", lang: "python", title: "Short candidates and the brevity penalty (executed)", code: `import math
from nltk.translate.bleu_score import SmoothingFunction, sentence_bleu
ref = "the quick brown fox jumps over the lazy dog".split()
smooth = SmoothingFunction().method1
for n in (1, 3, 5, 9):
    cand = ref[:n]
    bp = math.exp(1 - len(ref) / n) if n < len(ref) else 1
    print(f"{n} of 9 words: penalty {bp:.4f}   BLEU {sentence_bleu([ref], cand, smoothing_function=smooth):.4f}")`,
      out: `1 of 9 words: penalty 0.0003   BLEU 0.0001
3 of 9 words: penalty 0.1353   BLEU 0.0761
5 of 9 words: penalty 0.4493   BLEU 0.4493
9 of 9 words: penalty 1.0000   BLEU 1.0000` } /* end program:1 */,

    { t: "p", text: "At 5 words of 9 every n-gram the candidate emitted was correct, so all four precisions are 1.0 and BLEU equals the brevity penalty exactly — 0.4493. That is the penalty doing the entire job. Without it, the translator's optimal strategy would be to emit the three words it was most confident about and stop." },

    { t: "h2", n: "05", text: "Where BLEU and meaning part company", id: "roundtrip" },

    { t: "p", text: "Round-tripping a sentence through French and back is a tempting way to check a translator without a reference. I ran it on six sentences, and the ranking it produced is the opposite of the truth." },

    /* program:2 */ { t: "code", lang: "python", title: "Into French and back (executed)", code: `import torch
from transformers import MarianMTModel, MarianTokenizer
def translator(name):
    tok, model = MarianTokenizer.from_pretrained(name), MarianMTModel.from_pretrained(name).eval()
    def run(text):
        with torch.no_grad(): out = model.generate(**tok(text, return_tensors="pt"), num_beams=4, max_length=100)
        return tok.decode(out[0], skip_special_tokens=True)
    return run
to_fr, to_en = translator("Helsinki-NLP/opus-mt-en-fr"), translator("Helsinki-NLP/opus-mt-fr-en")
split = lambda s: s.lower().replace(".", " .").replace(",", " ,").split()
for text in ("He kicked the bucket.", "The river bank was muddy.", "The spirit is willing but the flesh is weak."):
    fr = to_fr(text); back = to_en(fr)
    print(f"EN   {text}\\nFR   {fr}\\nback {back}\\nround-trip BLEU {sentence_bleu([split(text)], split(back), smoothing_function=smooth):.4f}\\n")`,
      out: `EN   He kicked the bucket.
FR   Il a donné un coup de pied au seau.
back He kicked the bucket.
round-trip BLEU 1.0000

EN   The river bank was muddy.
FR   La rive était boueuse.
back The bank was muddy.
round-trip BLEU 0.5789

EN   The spirit is willing but the flesh is weak.
FR   L'esprit est disposé, mais la chair est faible.
back The spirit is ready, but the flesh is weak.
round-trip BLEU 0.5877` } /* end program:2 */,

    { t: "callout", kind: "crit", title: "The perfect score marks the total failure",
      body: [{ t: "p", text: "*Il a donné un coup de pied au seau* means a man physically kicked a pail. The English idiom means he died. The model translated it literally, destroying the meaning, and because the literal translation survives the return trip, BLEU returned **1.0000**. *La rive était boueuse* is a correct translation, and it scored **0.5789** only because French *rive* already means a river bank, so the word *river* had nowhere to come from on the way back. The metric ranked the failure first and the correct translation last." }] },

    { t: "p", text: "The same disagreement shows up without the round trip. Scoring candidates directly against a reference gives a paraphrase 0.0955 and a sentence with the meaning reversed 0.2857 — BLEU preferred the sentence that says the opposite of the truth, because it reuses more of the reference's phrasing." },

    /* program:3 */ { t: "code", lang: "python", title: "BLEU prefers the wrong meaning (executed)", code: `ref = "the cat sat on the mat".split()
for note, cand in (("same meaning, other words", "the feline rested on the rug"), ("opposite meaning", "the mat sat on the cat"), ("exact copy", "the cat sat on the mat")):
    print(f"{sentence_bleu([ref], cand.split(), smoothing_function=smooth):.4f}  {cand:30s} {note}")`,
      out: `0.0955  the feline rested on the rug   same meaning, other words
0.2857  the mat sat on the cat         opposite meaning
1.0000  the cat sat on the mat         exact copy` } /* end program:3 */,

    { t: "diagram", kind: "steps", title: "Three ways BLEU misreads a translation",
      items: [
        { title: "Synonyms are invisible", text: "feline for cat, rug for mat: a correct paraphrase scores 0.0955 because BLEU matches surface strings, not meaning." },
        { title: "Word order barely registers", text: "Reversing subject and object scores 0.2857 — higher than the paraphrase. Unigrams all match; only some bigrams break." },
        { title: "Implicit information is punished", text: "French rive already means river bank, so a correct translation loses a word on the return trip and scores 0.5789." }
      ] },

    { t: "h2", n: "06", text: "Reading a BLEU number", id: "bands" },

    {"kind": "trace", "title": "Seven bands, and the usable threshold is lower than people assume", "caption": "The bands are what a BLEU number means to a reader of the output, and **the interesting line is 20–29: the gist is clear with significant errors**, which is where a lot of deployed MT actually sits and is genuinely useful for triage. **Under 10 is useless and over 60 is often better than a human translation** — and that last band is also the one to distrust, since it usually means the test set overlaps the training data.", "left": "BLEU", "codeW": 130, "vars": ["what it means to a reader"], "steps": [{"code": "under 10", "state": ["almost useless"], "tone": "crit"}, {"code": "10-19", "state": ["hard to get the gist"], "changed": [0], "tone": "crit"}, {"code": "20-29", "state": ["the gist is clear, significant errors"], "changed": [0], "tone": "warn", "note": "where much of deployed MT sits"}, {"code": "30-40", "state": ["understandable to good"], "changed": [0], "tone": "good"}, {"code": "40-60", "state": ["high to very high quality"], "changed": [0], "tone": "good"}, {"code": "over 60", "state": ["often better than a human - distrust it"], "changed": [0], "tone": "violet"}], "t": "diagram", "id": "dg-2_7-06-3"},












    { t: "table",
      head: ["BLEU", "What it means in practice"],
      rows: [
        ["under 10", "Almost useless"],
        ["10–19", "Hard to get the gist"],
        ["20–29", "The gist is clear, with significant errors"],
        ["30–40", "Understandable to good"],
        ["40–50", "High quality"],
        ["50–60", "Very high quality, adequate and fluent"],
        ["over 60", "Often better than a human translation"]
      ] },

    { t: "callout", kind: "warn", title: "BLEU is only comparable within one test set",
      body: [{ t: "p", text: "These bands are a rough guide, not a scale. BLEU depends on the number of references, the tokenisation, the domain, and the language pair — Chinese-English BLEU is systematically lower than French-English without the translations being worse. A score of 34 on your data and 34 in a paper are not the same measurement. Use `sacrebleu`, which fixes tokenisation and prints a signature describing the exact configuration, and only ever compare systems on identical data. Current practice supplements it with COMET or BLEURT, which are learned metrics that score meaning and do catch the paraphrase case." }] },

    { t: "exercise", kind: "Challenge", title: "Break the metric yourself", difficulty: "core", minutes: 40,
      requirements: [
        "Translate ten sentences to French and back, and compute round-trip BLEU for each. Find one where a high score hides a bad translation.",
        "Write a candidate that scores above 0.5 against a reference while meaning something different. Note what you had to preserve.",
        "Compute corpus BLEU over 100 sentence pairs and then the mean of their sentence BLEUs. Explain the gap.",
        "Run the same test set through `sacrebleu` and NLTK and compare. If they differ, find the tokenisation difference responsible.",
        "Score the same outputs with COMET and rank the sentences by each metric. Inspect the ten sentences the two rankings disagree on most."
      ],
      hint: "Tokenise the reference and the candidate the same way before scoring, and use NLTK's smoothing for sentence BLEU. Without smoothing, any sentence with no 4-gram match scores exactly zero.",
      solution: {
        lang: "python", title: "break_bleu.py",
        code: `import os
import torch
from transformers import MarianMTModel, MarianTokenizer
from nltk.translate.bleu_score import sentence_bleu, corpus_bleu, SmoothingFunction

def load(n): return MarianTokenizer.from_pretrained(n), MarianMTModel.from_pretrained(n).eval()
ef, fe = load("Helsinki-NLP/opus-mt-en-fr"), load("Helsinki-NLP/opus-mt-fr-en")
def tr(pair, xs):
    tok, mod = pair
    with torch.no_grad():
        g = mod.generate(**tok(xs, return_tensors="pt", padding=True), num_beams=4)
    return tok.batch_decode(g, skip_special_tokens=True)

src = ["He kicked the bucket last winter.", "It is raining cats and dogs.", "The river bank was muddy.",
       "She broke the ice at the meeting.", "Please close the window before you leave.",
       "The meeting has been moved to Thursday.", "I can't wait to see you.", "He is pulling your leg.",
       "The invoice was paid in full.", "Turn left at the second traffic light."]
fr = tr(ef, src); back = tr(fe, fr)
sm = SmoothingFunction().method1
tk = lambda s: s.lower().replace(".", " .").replace(",", " ,").split()
print("round-trip BLEU  source -> French -> back")
for s, f, b in sorted(zip(src, fr, back), key=lambda r: -sentence_bleu([tk(r[0])], tk(r[2]), smoothing_function=sm)):
    print(f"{sentence_bleu([tk(s)], tk(b), smoothing_function=sm):.4f}  {s} -> {f} -> {b}")

# 2. High BLEU, opposite meaning: keep every n-gram, flip one word.
ref = "the patient should take the medicine twice a day after meals ."
cand = "the patient should not take the medicine twice a day after meals ."
print(f"\\nnegated candidate BLEU = {sentence_bleu([ref.split()], cand.split()):.4f}")

# 3. Corpus BLEU is not the mean of sentence BLEUs.
refs = [[tk(s)] for s in src]; hyps = [tk(b) for b in back]
sb = [sentence_bleu(r, h, smoothing_function=sm) for r, h in zip(refs, hyps)]
print(f"corpus BLEU = {corpus_bleu(refs, hyps):.4f}   mean sentence BLEU = {sum(sb) / len(sb):.4f}")
`,
        out: `round-trip BLEU  source -> French -> back
1.0000  She broke the ice at the meeting. -> Elle a cassé la glace à la réunion. -> She broke the ice at the meeting.
1.0000  I can't wait to see you. -> J'ai hâte de te voir. -> I can't wait to see you.
1.0000  The invoice was paid in full. -> La facture a été payée intégralement. -> The invoice was paid in full.
0.6435  He kicked the bucket last winter. -> Il a frappé le seau l'hiver dernier. -> He hit the bucket last winter.
0.6130  Turn left at the second traffic light. -> Tournez à gauche au deuxième feu. -> Turn left at the second light.
0.5789  The river bank was muddy. -> La rive était boueuse. -> The bank was muddy.
0.5578  Please close the window before you leave. -> Veuillez fermer la fenêtre avant de partir. -> Please close the window before leaving.
0.5475  He is pulling your leg. -> Il te tire la jambe. -> He's pulling your leg.
0.4548  It is raining cats and dogs. -> Il pleut des chats et des chiens. -> It rains cats and dogs.
0.0856  The meeting has been moved to Thursday. -> La réunion a été reportée à jeudi. -> The meeting was postponed until Thursday.

negated candidate BLEU = 0.7612
corpus BLEU = 0.6658   mean sentence BLEU = 0.6481`,
        notes: [
          { t: "p", text: "The ranking is the point. 'He is pulling your leg' came back as 'Il te tire la jambe', which is wrong French; the idiom is 'il te fait marcher'. It still scored 0.55 round-trip, higher than 'The meeting has been moved to Thursday' at 0.09. That sentence was translated correctly and paraphrased back as 'postponed until Thursday'. Round-trip BLEU rewards a literal model and punishes a fluent one." },
          { t: "p", text: "Adding 'not' to an instruction kept 0.76 BLEU while reversing the advice. Every other n-gram survives, and one inserted word costs only a few higher-order n-grams. Any n-gram metric is blind to a single-token change of meaning." },
          { t: "p", text: "Corpus BLEU (0.6658) is not the mean of sentence BLEUs (0.6481). Corpus BLEU pools n-gram counts and applies one brevity penalty to the total. The mean gives every sentence equal weight, so short sentences move it more. Report corpus BLEU and name the tokeniser. Steps 4 and 5 need sacrebleu and a COMET checkpoint, which this environment does not have. Run them where you can, and expect the gap between NLTK and sacrebleu to come from tokenisation of punctuation and apostrophes." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a translation model chosen by round-trip BLEU",
      body: [
        { t: "p", text: "**Symptom.** A team chose a translation model because it scored highest on round-trip BLEU, and bilingual reviewers later found idioms translated literally throughout." },
        { t: "p", text: "**Mechanism.** Round-trip BLEU rewards translations that come back unchanged, which a literal translation does best. The metric favoured the very error reviewers objected to." },
        { t: "p", text: "**Fix.** Models are evaluated with human review on a sample and with reference-based metrics against professional translations, never round trips." }
      ] }
  ],

  takeaways: [
    "Marian is 75.1M parameters per direction and disambiguates 'bank' into 'banque' and 'rive' from context alone, with no sense inventory.",
    "M2M100 is 418M parameters but covers 9,900 directions without pivoting through English; forget `forced_bos_token_id` and it picks its own output language.",
    "BLEU is a geometric mean over four n-gram orders, so a single zero order annihilates the score — five of six words correct scored 0.0000.",
    "The brevity penalty is what stops a precision metric rewarding truncation; at 5 words of 9, BLEU equalled the penalty exactly at 0.4493.",
    "Round-trip BLEU gave a destroyed idiom 1.0000 and a correct translation 0.5789: it measures whether a translation can be reversed, not whether it is right.",
    "Scoring directly, BLEU preferred a reversed meaning (0.2857) over a correct paraphrase (0.0955).",
    "BLEU is comparable only within one test set and tokenisation; use sacrebleu for the number and COMET or BLEURT to catch what it cannot see."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why did 'the cat is on the mat' score exactly 0.0000 against 'the cat sat on the mat'?",
      options: ["The brevity penalty zeroed it", "Zero 4-gram matches zero the mean", "The sentences differ in length", "NLTK needs several references"],
      answer: 1,
      why: "Unigram precision was 0.8333 and bigram 0.6000, but a six-word sentence has only three 4-grams and changing one middle word broke all three. Zero times anything is zero. This is why BLEU is a corpus metric and why sentence-level use needs smoothing — which lifted it to 0.2541." },
    { stem: "Why did the idiom 'he kicked the bucket' get a round-trip BLEU of 1.0000?",
      options: ["Marian translated the idiom correctly", "A literal round trip matches literally", "Because the sentence is very short", "Because of the brevity penalty"],
      answer: 1,
      why: "It became 'Il a donné un coup de pied au seau' — a man physically kicking a pail, not a death. The failure is symmetric, so the return trip reproduces the original exactly. Round-trip BLEU measures whether a transformation is invertible, which is not the same as whether it is correct." },
    { stem: "Why did a correct translation of 'the river bank was muddy' score only 0.5789?",
      options: ["The translation itself was wrong", "'rive' already meant river bank", "The model dropped a word by mistake", "The brevity penalty misfired"],
      answer: 1,
      why: "'La rive était boueuse' is correct — 'rive' specifically denotes the bank of a river, making 'river' redundant in French. Coming back it surfaced as 'The bank was muddy'. Information legitimately becoming implicit in the target language is invisible to a surface-overlap metric, which reads it as loss." },
    { stem: "What does the brevity penalty prevent?",
      options: ["Hallucinated content in the output", "Emitting only a few safe words", "Repeated n-grams in the output", "Words in the wrong order"],
      answer: 1,
      why: "BLEU is precision-based, so a short correct fragment has precision 1.0 in every order. At 5 words out of 9 all four precisions were 1.0 and BLEU equalled the penalty exactly, 0.4493. Without it the optimal strategy is to stop early, which is the opposite of translating." }
  ] },

  interview: { title: "Interview", sub: "Machine translation", questions: [
    { level: "Core", q: "How does BLEU work, and what are its limitations?",
      strong: "Modified n-gram precision over orders 1-4, geometrically averaged, times a brevity penalty — blind to synonyms and nearly blind to word order.",
      answer: [{ t: "p", text: "It computes modified n-gram precision for n from 1 to 4 — clipping each n-gram count at how often it appears in the reference so repeating a correct word cannot inflate the score — takes the geometric mean, and multiplies by a brevity penalty that punishes output shorter than the reference. The geometric mean is the first thing to understand about its behaviour: one zero order zeroes the whole score, so a six-word sentence with one word changed in the middle scores 0.0000 despite five of six words matching. That makes sentence-level BLEU nearly useless without smoothing, and it is why BLEU is properly a corpus metric. The deeper limitation is that it matches surface strings. I have measured a correct paraphrase scoring 0.0955 while a sentence with subject and object swapped — meaning the opposite of the reference — scored 0.2857. BLEU preferred the wrong sentence because it reused more reference words. It is a useful regression signal on a fixed test set and a bad proxy for quality." }] },
    { level: "Senior", q: "Is round-trip translation a valid way to check quality without references?",
      strong: "No — it measures invertibility, and the failure I measured scored a perfect 1.0000.",
      answer: [{ t: "p", text: "No, and I can give the counterexample. I round-tripped 'He kicked the bucket' through French: Marian produced 'Il a donné un coup de pied au seau', which describes a man physically kicking a pail, and the idiom's meaning was completely destroyed. But because the literal translation round-trips literally, the recovered English was word-for-word identical and round-trip BLEU was 1.0000. In the same run, 'The river bank was muddy' translated correctly to 'La rive était boueuse' and scored 0.5789, because French 'rive' already implies a river so that word could not survive the return. So the metric ranked a catastrophic failure first and a correct translation last. The reason is structural: a round trip scores whether the transformation is invertible, and systematic errors are invertible while correct translations that let information become implicit in the target language are not. If I have no references I would use a reference-free learned metric like COMET-QE, or back-translation as a data augmentation technique — which is what it is genuinely good for — rather than as evaluation." }] },
    { level: "Senior", q: "You are choosing between per-pair Marian models and one multilingual model. How do you decide?",
      strong: "Count the directions you actually serve; Marian wins on one or two, M2M100 wins past a handful.",
      answer: [{ t: "p", text: "The deciding number is how many directions you serve in production, not how many you might. Marian is 75.1M parameters per direction and runs comfortably on CPU, so for one or two language pairs it is roughly five times cheaper than M2M100's 418M and usually slightly better on its own pair, because the whole capacity is spent there. The moment you need many directions the arithmetic inverts: per-pair models scale as N by N-1, so ten languages is ninety models to serve, version and monitor, which is an operational problem long before it is a compute one. M2M100 also translates directly between non-English pairs, where a Marian deployment has to pivot through English and compounds the errors of two hops. So: one or two fixed directions, Marian; a long tail of pairs or any significant non-English-to-non-English traffic, the multilingual model. A common middle path is Marian for the two or three high-volume directions and a multilingual model behind them for the tail, which keeps the cheap path cheap." }] }
  ] }
});
