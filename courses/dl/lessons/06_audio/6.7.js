/* ============================================================================
   LESSON 6.7 — Decoding, Biasing and Text to Speech
   ========================================================================= */
EC.receiveLesson({
  id: "6.7",

  lede: "**The acoustic model gives probabilities; decoding turns them into text, and that is where product quality is won.** The single highest-value trick in commercial ASR is not a better model — it is contextual biasing, injecting the user's own contact list into the beam so that *\"Call Aoife\"* succeeds where a generic model fails. This lesson covers decoding, then runs the pipeline in reverse for text to speech, where the same tension between quality and streaming reappears.",

  objectives: [
    "Distinguish greedy, beam and prefix beam search, and say why CTC needs the third",
    "Apply shallow fusion and contextual biasing",
    "Describe the four stages of a TTS pipeline",
    "Contrast autoregressive and non-autoregressive acoustic models",
    "Explain why streaming TTS chunks on clauses rather than token counts"
  ],

  prerequisites: ["6.6", "3.9"],

  blocks: [

    { t: "h2", n: "01", text: "Decoding", id: "decoding" },

    {"kind": "matrix", "title": "Five decoding choices, from cheapest to most product-specific", "caption": "The third row is the correction most CTC implementations need: plain beam search scores different frame alignments of the same text as separate hypotheses, so an apparent width of ten may carry only three or four distinct candidates. **Prefix** beam search merges them and uses the full width on genuinely different text — it is the correct algorithm, not merely a faster one.", "cols": ["What it does", "When"], "rows": ["Greedy / best path", "Beam search", "Prefix beam search", "Shallow fusion", "Contextual biasing"], "cells": [["argmax per frame, then collapse", {"text": "CTC, latency-critical", "tone": "good"}], ["keep the best k prefixes", "the default elsewhere"], [{"text": "merges paths with the same text", "tone": "good"}, "the correct beam for CTC"], ["adds a language-model score", "a domain LM, no retraining"], [{"text": "boosts a session word list", "tone": "violet"}, "the highest-value trick in ASR"]], "t": "diagram", "id": "dg-6_7-01-0"},



    { t: "table", head: ["Method", "What it does", "When"],
      rows: [
        ["**Greedy / best path**", "Argmax per frame, then collapse", "CTC, latency-critical — surprisingly close to beam for strong models"],
        ["**Beam search**", "Keep the best `k` prefixes by accumulated score", "The default everywhere else"],
        ["**Prefix beam search**", "Beam search that merges paths collapsing to the same text", "The *correct* beam search for CTC"],
        ["**Shallow fusion**", "Add `λ · log P_LM(y)` to the beam score", "Cheap way to inject a domain language model"],
        ["**Contextual biasing**", "Boost a per-session word list", "The single highest-value trick in product ASR"]
      ] },

    { t: "callout", kind: "trap", title: "Plain beam search double-counts on CTC",
      body: [{ t: "p", text: "Lesson 6.5 established that many frame-level paths collapse to the same text — five of them for a three-frame `ab`. Ordinary beam search treats those as distinct hypotheses, so the beam fills with different spellings of the *same* output while genuinely different candidates are pruned away. **Prefix beam search** merges paths that collapse identically, summing their probabilities, which is both correct and much more effective use of the beam. If you are decoding CTC with a generic beam search implementation, you are quietly wasting most of your beam width." }] },

    { t: "h2", n: "02", text: "Biasing", id: "biasing" },

    {"kind": "flow", "title": "Biasing is information you already have at request time", "caption": "A generic model has never seen your contacts, your playlist names or your part numbers — and those are precisely the words a user most wants recognised. *\"Call Aoife\"* fails against a general model and succeeds when the beam is boosted toward the contact list injected at session start. No amount of general model improvement substitutes for it, because the information is not in the training data and **is** available at request time.", "cols": 3, "nodes": [{"id": "r", "label": "Rare proper nouns", "sub": "contacts, playlists, part numbers", "tone": "accent"}, {"id": "g", "label": "A general model has not seen them", "sub": "and the acoustics are ambiguous", "tone": "crit"}, {"id": "s", "label": "But you have the list at session start", "sub": "it costs nothing to supply", "tone": "good"}, {"id": "b", "label": "Boost those prefixes in the beam", "sub": "a trie, a WFST, or a prompt", "tone": "good"}, {"id": "w", "label": "Weight it too hard", "sub": "and names hallucinate in", "tone": "warn"}, {"id": "d", "label": "A precision-recall dial", "sub": "tune against clean utterances too", "tone": "teal"}], "edges": [["r", "g"], ["g", "s"], ["s", "b"], ["b", "w"], ["w", "d"]], "t": "diagram", "id": "dg-6_7-02-1"},



    { t: "p", text: "A generic model has never seen your contacts, your playlist names, or your company's part numbers, and those are precisely the words a user most wants recognised. Contextual biasing boosts a per-session word list during decoding." },

    { t: "callout", kind: "insight", title: "Biasing is what makes an assistant feel personal",
      body: [{ t: "p", text: "*\"Call Aoife\"* fails against a generic model — the name is rare in the training data and the acoustics are ambiguous — and succeeds when the beam is boosted toward the names in the user's contact list, injected at session start. The implementations vary: a weighted finite-state transducer, a trie of boosted prefixes checked during beam expansion, or simply prompting a prompt-conditioned model with the relevant vocabulary. The point is that the information is available at request time and costs nothing to supply, and no amount of general model improvement substitutes for it. When someone reports that an assistant *\"never gets my friend's name right\"*, this is nearly always the missing piece." }] },

    { t: "p", text: "**Shallow fusion** is the general form: add `λ · log P_LM(y)` to the beam score during search. It is cheap, requires no retraining, and matters most for CTC, whose conditional independence assumption means it has no internal language model at all. For an attention model or RNN-T the gain is smaller, since they already carry one." },

    { t: "h2", n: "03", text: "Text to speech", id: "tts" },

    {"kind": "steps", "title": "The TTS pipeline, stage by stage", "caption": "Four stages, and the first is the one that is pure engineering and gets skipped: `$3.50` has to become *three dollars fifty* before anything acoustic happens, and a model asked to pronounce the raw string will do something arbitrary. The vocoder choice is where the practical trade sits — Griffin-Lim is fast and robotic, WaveNet is excellent and slow, and HiFi-GAN is why neither is the default any more.", "items": [{"label": "Text normalisation", "desc": "numbers, dates, currency, abbreviations into spoken words", "code": "1", "tone": "accent"}, {"label": "Grapheme to phoneme", "desc": "a lexicon for exceptions, a neural fallback for the rest", "code": "2", "tone": "accent"}, {"label": "Acoustic model", "desc": "phonemes to a mel spectrogram, with duration and pitch", "code": "3", "tone": "good"}, {"label": "Vocoder", "desc": "mel to waveform; HiFi-GAN is the practical default", "code": "4", "tone": "good"}, {"label": "Chunk on clause boundaries, never token counts", "desc": "prosody is computed per chunk, so a mid-phrase cut is audible", "code": "5", "tone": "violet"}], "t": "diagram", "id": "dg-6_7-03-2"},



    { t: "code", lang: "text", title: "Text to speech, stage by stage", code: `  text -> TEXT NORMALISATION -> PHONEMES -> ACOUSTIC MODEL -> VOCODER -> waveform
          "$3.50" -> "three     grapheme     mel spectrogram   mel -> audio
           dollars fifty"       to phoneme` },

    { t: "table", head: ["Stage", "Job", "Representative models"],
      rows: [
        ["**Normalisation**", "Numbers, dates, currency, abbreviations into spoken words", "Rules plus a small seq2seq"],
        ["**G2P**", "Letters to phonemes, with a lexicon for exceptions", "Dictionary plus neural fallback"],
        ["**Acoustic model**", "Phonemes to mel spectrogram, with duration and pitch", "Tacotron 2, FastSpeech 2"],
        ["**Vocoder**", "Mel to waveform", "Griffin-Lim (fast, robotic), WaveNet (excellent, slow), **HiFi-GAN** (the practical default)"]
      ] },

    { t: "callout", kind: "warn", title: "Normalisation is the stage that embarrasses you in a demo",
      body: [{ t: "p", text: "The acoustic model and vocoder get the attention, and the front end is what fails publicly. `$3.50` must become *three dollars fifty*; `Dr.` is *doctor* or *drive* depending on context; `1/2` is *a half* or *January the second* or *one slash two*; `2025` is *twenty twenty-five* as a year and *two thousand and twenty-five* as a quantity. These are genuinely hard and largely unglamorous, which is why they are usually rules with a neural fallback rather than a learned model — and why a system that sounds superb on prepared sentences can mangle an address." }] },

    { t: "h2", n: "04", text: "Autoregressive or not", id: "ar" },

    { t: "diagram", kind: "compare", title: "Tacotron 2 against FastSpeech 2",
      caption: "The same trade as ASR: the autoregressive model sounds better and can fail catastrophically.",
      columns: [
        { title: "Tacotron 2 — autoregressive", tone: "warn", items: [
          "Decodes one mel frame at a time with attention",
          "Sounds natural — prosody emerges from the sequence model",
          "Attention can slip: babbling, early stopping, repeated words",
          "Slow, and latency scales with output length"
        ] },
        { title: "FastSpeech 2 — non-autoregressive", tone: "good", items: [
          "Explicit duration predictor per phoneme",
          "Generates all frames in parallel",
          "Roughly an order of magnitude faster",
          "Cannot lose alignment — there is no attention to slip"
        ] }
      ] },

    { t: "p", text: "For a real-time agent that robustness is worth more than the last sliver of naturalness. A TTS system that occasionally babbles is not shippable at any quality level, and *cannot lose alignment* is a much stronger guarantee than *rarely loses alignment*." },

    { t: "h2", n: "05", text: "Where it has gone since", id: "modern" },

    {"kind": "flow", "title": "Where it went: audio as tokens", "caption": "A neural codec turns audio into discrete tokens, and a language model over those tokens does TTS. That reframing is what makes **voice cloning from a few seconds of reference audio** fall out for free — the reference is simply a prompt prefix in the token sequence, with no speaker embedding or fine-tuning involved. The same trick underlies speech-to-speech models, where audio tokens go in and audio tokens come out with no text in between.", "cols": 3, "nodes": [{"id": "c", "label": "A neural codec", "sub": "EnCodec, SoundStream", "tone": "accent"}, {"id": "t", "label": "Audio becomes discrete tokens", "sub": "like text, but acoustic", "tone": "violet"}, {"id": "l", "label": "A language model over them", "sub": "the VALL-E approach", "tone": "violet"}, {"id": "p", "label": "A reference clip is a prompt prefix", "sub": "voice cloning, for free", "tone": "good"}, {"id": "s", "label": "Audio in, audio out", "sub": "no text in between", "tone": "good"}, {"id": "f", "label": "And TTS becomes a decoding problem", "sub": "with all of 4.7's machinery", "tone": "teal"}], "edges": [["c", "t"], ["t", "l"], ["l", "p"], ["l", "s"], ["s", "f"]], "t": "diagram", "id": "dg-6_7-05-3"},



    { t: "p", text: "Neural audio codecs — EnCodec, SoundStream — turn audio into discrete tokens, and a language model over those tokens does TTS. That is the VALL-E approach, and it is what enables **voice cloning from a few seconds of reference audio**: the reference is simply a prompt prefix in the token sequence. The same trick underlies speech-to-speech models, where audio tokens go in and audio tokens come out with no text in between." },

    { t: "callout", kind: "good", title: "For agents, streaming TTS matters more than quality",
      body: [{ t: "p", text: "Synthesise the first clause while the language model is still writing the rest, so audio starts in roughly 200 ms instead of after the full sentence. The critical implementation detail is **where you chunk**: on punctuation and clause boundaries, never on a fixed token count. Chunking every N tokens will cut mid-phrase, and since prosody — the pitch and timing contour — is computed per chunk, the result has an audible discontinuity in the middle of a noun phrase. Users forgive slightly synthetic-sounding speech and do not forgive speech that sounds like it was spliced together, which it was." }] },

    { t: "exercise", kind: "practice", title: "Decode and synthesise", difficulty: "advanced", minutes: 45,
      prompt: "Take a CTC model's frame probabilities and decode three ways: greedy, plain beam search, and prefix beam search. Compare the outputs and count how many distinct texts survive in the beam for each method — plain beam search should show duplicates. Then add shallow fusion with a small n-gram language model and measure the change. Separately, build a biasing list of ten unusual names, and measure recognition accuracy on utterances containing them with and without boosting.",
      requirements: [
        "Decode CTC output greedily, with plain beam search and with prefix beam search",
        "Count distinct texts in each beam",
        "Add shallow fusion with an n-gram model and measure the change",
        "Build a ten-name biasing list and measure accuracy with and without it"
      ],
      hints: [
        "For plain beam search, track the frame-level paths; for prefix beam, track collapsed text.",
        "Count unique collapsed strings in the beam — that is the wasted-width measurement.",
        "For biasing, boosting the log-probability of the first token of each name is enough to see the effect."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import glob, math, os, re, sys
from collections import Counter, defaultdict
import numpy as np
import soundfile as sf
import torch
from sklearn.datasets import fetch_20newsgroups
from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor, logging as hf_logging
hf_logging.set_verbosity_error(); hf_logging.disable_progress_bar()

# Recordings: 16 kHz WAVs plus sentences.txt (reference per recording index). The reference run used
# 60 synthesised utterances; a character-level CTC model (wav2vec2-base-960h) provides the frame probabilities.
SPEECH = sys.argv[1] if len(sys.argv) > 1 else "speech"
refs = open(os.path.join(SPEECH, "sentences.txt"), encoding="utf-8").read().splitlines()
files = sorted(glob.glob(os.path.join(SPEECH, "sent", "*.wav")))
proc = Wav2Vec2Processor.from_pretrained("facebook/wav2vec2-base-960h")
model = Wav2Vec2ForCTC.from_pretrained("facebook/wav2vec2-base-960h").eval()
vocab = proc.tokenizer.convert_ids_to_tokens(list(range(model.config.vocab_size)))
BLANK, SPACE = proc.tokenizer.pad_token_id, vocab.index("|")
char = lambda i: " " if i == SPACE else vocab[i]

@torch.no_grad()
def log_probs(path):
    audio, _ = sf.read(path, dtype="float32")
    return model(proc(audio, sampling_rate=16000, return_tensors="pt").input_values).logits[0].log_softmax(-1).numpy()

def greedy(lp):
    out, prev = [], None
    for t in lp.argmax(1):
        if t != prev and t != BLANK: out.append(char(t))
        prev = t
    return "".join(out).strip()

def collapse(path):
    out, prev = [], None
    for t in path:
        if t != prev and t != BLANK: out.append(char(t))
        prev = t
    return "".join(out).strip()

def plain_beam(lp, width=10):
    """beam over frame-level paths: different alignments of the same text occupy separate slots"""
    beams = [((), 0.0)]
    for frame in lp:
        top = np.argsort(frame)[-width:]
        beams = sorted(((p + (int(c),), s + frame[c]) for p, s in beams for c in top), key=lambda b: -b[1])[:width]
    texts = [collapse(p) for p, _ in beams]
    return texts[0], len(set(texts))

# Character trigram LM trained on unrelated text (20 newsgroups), used for shallow fusion
text = " ".join(fetch_20newsgroups(subset="train", remove=("headers", "footers", "quotes")).data[:3000]).upper()
text = re.sub(r"[^A-Z' ]+", " ", text); text = re.sub(" +", " ", text)
tri, bi = Counter(text[i:i + 3] for i in range(len(text) - 2)), Counter(text[i:i + 2] for i in range(len(text) - 1))
def lm(ctx, c):                                        # add-one smoothed log P(c | last two chars)
    h = ("  " + ctx)[-2:]; return math.log((tri[h + c] + 1) / (bi[h] + 29))

def lse(*xs):
    m = max(xs); return m if m == -math.inf else m + math.log(sum(math.exp(x - m) for x in xs))

def prefix_beam(lp, width=10, alpha=0.0, beta=0.0, bias=(), boost=0.0):
    """CTC prefix beam search; alpha = LM weight, beta = per-character bonus, bias words get \`boost\` per matching char"""
    trie = {w[:k] for w in bias for k in range(1, len(w) + 1)}
    beams = {"": (0.0, -math.inf)}                       # prefix -> (log p ending in blank, log p ending in non-blank)
    for frame in lp:
        nxt = defaultdict(lambda: (-math.inf, -math.inf))
        cands = set(np.argsort(frame)[-8:].tolist()) | {BLANK}
        for prefix, (pb, pnb) in beams.items():
            for c in cands:
                p = frame[c]
                if c == BLANK:
                    b, nb = nxt[prefix]; nxt[prefix] = (lse(b, pb + p, pnb + p), nb); continue
                ch = char(c); new = prefix + ch
                last = prefix[-1] if prefix else None
                bonus = alpha * lm(prefix, ch) + beta
                word = new.split(" ")[-1]
                if boost and word and word in trie: bonus += boost
                b, nb = nxt[new]
                nxt[new] = (b, lse(nb, (pb + p + bonus) if ch == last else lse(pb, pnb) + p + bonus))
                if ch == last:                           # repeated char without a blank stays the same prefix
                    b, nb = nxt[prefix]; nxt[prefix] = (b, lse(nb, pnb + p))
        beams = dict(sorted(nxt.items(), key=lambda kv: -lse(*kv[1]))[:width])
    best = max(beams.items(), key=lambda kv: lse(*kv[1]))[0]
    return best.strip(), len(beams)

def wer(ref, hyp):
    norm = lambda s: re.sub(r"[^a-z' ]", " ", s.lower()).split()
    r, h = norm(ref), norm(hyp); d = list(range(len(h) + 1))
    for i, rw in enumerate(r, 1):
        prev, d[0] = d[0], i
        for j, hw in enumerate(h, 1): prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (rw != hw))
    return d[-1], len(r)

NAMES = ["PRIYA", "OKAFOR", "REYKJAVIK", "SIOBHAN", "WOJCIK", "THORVALDSEN", "RAGHUNATHAN", "ABERYSTWYTH", "KWABENA", "KSENIA"]
cache = [(log_probs(f), refs[int(os.path.basename(f)[:2])]) for f in files]
results = defaultdict(lambda: [0, 0]); distinct_plain = []
for lp, ref in cache:
    hyps = {"greedy": greedy(lp), "prefix beam": prefix_beam(lp)[0], "prefix beam + LM": prefix_beam(lp, alpha=0.3, beta=0.5)[0]}
    text, distinct = plain_beam(lp); hyps["plain beam"] = text; distinct_plain.append(distinct)
    for k, h in hyps.items():
        e, n = wer(ref, h); results[k][0] += e; results[k][1] += n
print(f"{len(files)} utterances, width 10")
for k, (e, n) in results.items(): print(f"  {k:<18} WER {e / n:.3f}")
print(f"  plain beam: on average {np.mean(distinct_plain):.1f} distinct texts among its 10 paths; prefix beam: 10 distinct prefixes by construction")

print("\\nbiasing toward ten names (prefix beam): boost per matching character")
for boost in [0, 1.5, 3, 5, 8]:
    ok = total = e_all = n_all = 0
    for lp, ref in cache:
        h = prefix_beam(lp, bias=NAMES, boost=boost)[0]
        e, n = wer(ref, h); e_all += e; n_all += n
        for name in NAMES:
            if name.lower() in ref.lower(): ok += name in h.upper().split(); total += 1
    print(f"  boost {boost:<4} names recognised {ok:>2}/{total}   WER over all utterances {e_all / n_all:.3f}")`,
        out: `60 utterances, width 10
  greedy             WER 0.141
  prefix beam        WER 0.148
  prefix beam + LM   WER 0.146
  plain beam         WER 0.141
  plain beam: on average 1.9 distinct texts among its 10 paths; prefix beam: 10 distinct prefixes by construction

biasing toward ten names (prefix beam): boost per matching character
  boost 0    names recognised  0/20   WER over all utterances 0.148
  boost 1.5  names recognised  2/20   WER over all utterances 0.156
  boost 3    names recognised  7/20   WER over all utterances 0.156
  boost 5    names recognised 13/20   WER over all utterances 0.193
  boost 8    names recognised 12/20   WER over all utterances 0.411`,
       
        notes: [
          { t: "p", text: "The beam-occupancy count is the measurement worth making. With plain beam search a large share of the beam holds different frame alignments of the same text, so an apparent width of 10 might carry only a handful of distinct hypotheses — 1.9 on average in the reference run. Prefix beam search merges them and uses the full width on genuinely different candidates, and it ranks texts by their probability summed over every alignment, which is the quantity you actually want. That makes it the correct algorithm; it does not guarantee a lower WER on every test set. On clean speech, where greedy is already close to the best path, the reference run measured 0.141 for greedy and plain beam against 0.148 for prefix beam, the difference coming from word splits such as `RIVER SIDE`." },
          { t: "p", text: "The biasing experiment usually produces the largest single improvement anyone measures on a product-like test set, because rare proper nouns are exactly where a general model is weakest and exactly what users care about most. In the reference run, names went from 0 of 20 to 13 of 20 as the boost rose to 5, while overall WER rose from 0.148 to 0.193 and reached 0.411 at a boost of 8. That is the limit: boosting too aggressively makes the model hallucinate names into unrelated audio, so the weight is a precision-recall dial rather than a free win, and it should be tuned against utterances that contain none of the boosted words." },
          { t: "p", text: "Greedy decoding being close to beam search for a strong model is worth confirming, because it changes the engineering calculus. If the gap is a fraction of a point, the latency-critical path can use greedy and reserve beam search for offline rescoring — which is the two-pass idea from lesson 6.6 in a different guise." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: an assistant that could not call anyone with an unusual name",
      body: [
        { t: "p", text: "**Symptom.** A voice assistant repeatedly failed to call contacts with uncommon names, though it recognised common words well." },
        { t: "p", text: "**Mechanism.** The decoder relied on a general language model that gave unusual names very low probability." },
        { t: "p", text: "**Fix.** The decoder boosts the user's own contact names through contextual biasing, and accuracy on a list of unusual names is a release metric." }
      ] }
  ],

  takeaways: [
    "CTC needs *prefix* beam search — plain beam search fills with different spellings of the same text.",
    "Shallow fusion adds `λ · log P_LM(y)` to the beam score; it matters most for CTC, which has no internal LM.",
    "Contextual biasing of a per-session word list is the highest-value trick in product ASR.",
    "TTS is normalisation → G2P → acoustic model → vocoder.",
    "Normalisation is unglamorous and is what fails publicly: `$3.50`, `Dr.`, `1/2`, `2025`.",
    "Tacotron 2 is autoregressive and can babble; FastSpeech 2 predicts durations and cannot lose alignment.",
    "Neural audio codecs plus a token language model give VALL-E-style TTS and few-second voice cloning.",
    "Stream TTS by chunking on clause boundaries, never on fixed token counts, or prosody breaks mid-phrase."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why does CTC need prefix beam search rather than plain beam search?",
      options: ["It is faster", "Many paths collapse to one text", "CTC outputs are not probabilities", "Plain beams cannot handle blanks"],
      answer: 1,
      why: "Lesson 6.5 showed five of 27 three-frame paths collapsing to `ab`. Plain beam search treats those as distinct hypotheses, so the beam holds different spellings of one output while genuinely different candidates are pruned. Prefix beam search merges them and sums their probabilities, using the full width on real alternatives." },
    { stem: "What is contextual biasing and why does it matter?",
      options: ["Fine-tuning on user data", "Boosting a per-session word list", "Adjusting acoustic priors", "Reweighting training data"],
      answer: 1,
      why: "Rare proper nouns are where a general model is weakest and where users care most. Injecting the user's contact list at session start and boosting those prefixes in the beam turns `Call Aoife` from a failure into a success, and it is information available for free at request time that no general model improvement substitutes for." },
    { stem: "Why choose FastSpeech 2 over Tacotron 2 for a real-time voice agent?",
      options: ["It sounds more natural to most listeners", "Explicit durations: parallel, never misaligned", "It uses much less memory at inference time", "It supports many more languages out of the box"],
      answer: 1,
      why: "Tacotron 2's attention can slip, producing babbling, early stopping or repeated words — a failure that is unacceptable at any quality level. FastSpeech 2's explicit duration predictor removes the attention entirely, making it roughly ten times faster and structurally incapable of that failure." },
    { stem: "Where should streaming TTS chunk its input?",
      options: ["Every 20 tokens", "At clause boundaries", "Every 500 ms of audio", "At sentence ends only"],
      answer: 1,
      why: "Prosody is computed per chunk, so a chunk that cuts mid-phrase produces an audible discontinuity inside a noun phrase. Clause boundaries are where prosody naturally resets. Fixed token counts will eventually split anywhere, and sentence ends are too coarse to get audio started in 200 ms." }
  ] },

  interview: { title: "Interview", sub: "Decoding and TTS", questions: [
    { level: "Core", q: "How would you improve a deployed ASR system's accuracy on user-specific terms?",
      strong: "Contextual biasing — inject the session's word list into the beam.",
      answer: [{ t: "p", text: "Contextual biasing, before anything involving retraining. The failure is almost always on rare proper nouns — contact names, playlist titles, part numbers — which a general model has barely seen and which users notice immediately. The information is available at request time for free: you know whose phone it is, so you know the contact list. Implemented as a trie of boosted prefixes checked during beam expansion, or a weighted FST, or by prompting a prompt-conditioned model with the relevant vocabulary. It is the single highest-value trick in product ASR and it requires no model changes. The caveat is that the boost weight is a precision-recall dial rather than a free win — boost too hard and the model starts hallucinating contact names into unrelated audio — so I would tune it against a set of utterances that deliberately contain none of the boosted terms. Shallow fusion with a domain language model is the more general version of the same idea." }] },
    { level: "Senior", q: "Walk me through a TTS pipeline and where it fails.",
      strong: "Normalisation, G2P, acoustic model, vocoder — and normalisation is what fails publicly.",
      answer: [{ t: "p", text: "Four stages. Text normalisation expands numbers, dates, currency and abbreviations into spoken words. Grapheme-to-phoneme converts letters to phonemes with a lexicon for exceptions. An acoustic model turns phonemes into a mel spectrogram with durations and pitch. A vocoder turns mel into a waveform, with HiFi-GAN the practical default. Where it fails in public is normalisation — `$3.50` has to become three dollars fifty, `Dr.` is doctor or drive depending on context, `2025` is twenty twenty-five as a year and two thousand and twenty-five as a quantity. Those are unglamorous and largely rule-based, and a system that sounds superb on prepared sentences will mangle an address. The other failure worth naming is autoregressive acoustic models: Tacotron 2 sounds excellent and its attention can slip into babbling or stopping early, which is not shippable at any quality level. FastSpeech 2 predicts durations explicitly, generates in parallel, and structurally cannot lose alignment, which for a real-time agent is worth more than the last sliver of naturalness." }] },
    { level: "Senior", q: "A voice agent feels slow even though the TTS model is fast. What would you look at?",
      strong: "Whether TTS streams and where it chunks — time to first audio, not total synthesis time.",
      answer: [{ t: "p", text: "The metric that matters is time to first audio, and a model with excellent throughput can still be slow to start if it waits for the whole text. I would check whether synthesis begins while the language model is still generating — chunk the LLM's output and synthesise the first clause immediately, which gets audio started in around 200 milliseconds rather than after the full sentence. Then where the chunking happens: it must be on punctuation and clause boundaries, never a fixed token count, because prosody is computed per chunk and cutting mid-phrase produces an audible splice inside a noun phrase. Users tolerate slightly synthetic speech and do not tolerate speech that sounds stitched together. Beyond TTS I would look at the whole chain, since the perceived delay is endpointing plus ASR plus LLM first token plus TTS first audio, and endpointing — deciding the user has actually finished speaking — is frequently the largest and least examined component. An aggressive endpointer feels snappy and interrupts people; a conservative one feels sluggish." }] }
  ] }
});
