/* ============================================================================
   LESSON 6.6 — RNN-T, Streaming, and Whisper
   ========================================================================= */
EC.receiveLesson({
  id: "6.6",

  lede: "**Streaming is a modelling constraint disguised as an engineering one.** A system that must emit words before the sentence ends cannot look at what follows, so it decides on `wreck a nice beach` before hearing anything that would have told it the speaker said `recognise speech`. RNN-T is the architecture that made that trade acceptable, and the two-pass design is how phones get instant text that quietly improves. Whisper takes the opposite bet entirely.",

  objectives: [
    "Explain how RNN-T's prediction and joint networks fix CTC's independence assumption",
    "Describe the 2-D lattice and the emit-or-advance loop",
    "Quantify the streaming trade-off in right context",
    "Describe Whisper's architecture and its three known failure modes",
    "Explain why the 30-second window matters for a voice agent"
  ],

  prerequisites: ["6.5"],

  blocks: [

    { t: "h2", n: "01", text: "RNN-T", id: "rnnt" },

    { t: "p", text: "CTC assumes each frame's output is independent of the others given the audio. That is false — `q` is followed by `u` — and it is why CTC systems need an external language model. RNN-T fixes it structurally." },

    { t: "diagram", kind: "flow", title: "Encoder, prediction, joint",
      caption: "The prediction network is a language model over what has already been emitted. The joint network combines it with the acoustic evidence.",
      cols: 3,
      nodes: [
        { id: "a", label: "audio frames", sub: "input", tone: "accent" },
        { id: "e", label: "ENCODER", sub: "acoustic representation", tone: "teal" },
        { id: "t", label: "emitted text", sub: "what has been output so far", tone: "violet" },
        { id: "p", label: "PREDICTION", sub: "a small LM over labels", tone: "violet" },
        { id: "j", label: "JOINT", sub: "combines both", tone: "good" },
        { id: "s", label: "softmax", sub: "over vocab + blank", tone: "warn" }
      ],
      edges: [["a", "e"], ["e", "j"], ["t", "p"], ["p", "j"], ["j", "s"]] },

    { t: "callout", kind: "mental", title: "Emit or advance — and that is why it streams",
      body: [{ t: "p", text: "At each step the model either emits a symbol and stays on the same frame, or emits blank and advances a frame. That loop consumes audio strictly left to right and can output as soon as it is confident, with no need to see the end of the utterance. It also makes the alignment lattice **two-dimensional** — frames by labels — rather than CTC's one-dimensional path, because the model can emit several symbols from one frame. The cost is that the lattice is much larger, which is why RNN-T is heavier to train and needs careful pruning." }] },

    { t: "table", head: ["", "CTC", "RNN-T"],
      rows: [
        ["Output dependency", "Independent per frame", "Conditioned on previous labels"],
        ["Internal LM", "None", "Yes — the prediction network"],
        ["Lattice", "1-D, monotonic", "2-D, frames × labels"],
        ["Symbols per frame", "At most one", "Several"],
        ["Training cost", "Light", "Heavy — the 2-D lattice"]
      ] },

    { t: "h2", n: "02", text: "What streaming costs", id: "context" },

    {"kind": "matrix", "title": "What streaming costs, as a right-context dial", "caption": "A streaming encoder must commit before hearing what follows, and speech is full of cases where a later word disambiguates an earlier one. Right context is therefore the direct trade: 320–640 ms buys most of the accuracy back for a latency most users do not notice, and the two-pass arrangement — stream a fast answer, then rescore the whole utterance — is what phones actually ship.", "cols": ["Right context", "Effect"], "rows": ["Full attention", "Chunked attention", "Look-ahead convolutions", "Two-pass"], "cells": [[{"text": "the whole utterance", "tone": "crit"}, "best WER; cannot stream"], [{"text": "320 - 640 ms", "tone": "good"}, "the usual compromise"], [{"text": "100 - 200 ms", "tone": "accent"}, "cheap, small gain"], [{"text": "stream, then rescore", "tone": "good"}, "what phones actually do"]], "t": "diagram", "id": "dg-6_6-02-0"},



    { t: "table", head: ["Approach", "Right context", "Effect"],
      rows: [
        ["Full attention", "The whole utterance", "Best WER, cannot stream"],
        ["**Chunked attention**", "320–640 ms", "The usual compromise"],
        ["Look-ahead convolutions", "100–200 ms", "Cheap, small gain"],
        ["**Two-pass**", "Stream, then rescore the whole thing", "What phones actually do"]
      ] },

    { t: "callout", kind: "insight", title: "Two-pass is the design worth knowing",
      body: [{ t: "p", text: "Stream with RNN-T so text appears immediately, then once the utterance ends, rescore the whole thing with an attention decoder that can see everything. The user gets instant feedback and then watches the text quietly improve — which is exactly the behaviour you have seen on a phone keyboard, where a word changes a moment after you said the next one. It resolves the latency-accuracy trade by refusing to pick: you get the streaming model's responsiveness and most of the offline model's accuracy, at the cost of running two models." }] },

    { t: "p", text: "The underlying difficulty is that a streaming encoder must commit before hearing what follows, and speech is full of cases where later words disambiguate earlier ones. Right context of 320–640 ms buys back much of that at a latency most users tolerate." },

    { t: "h2", n: "03", text: "Whisper", id: "whisper" },

    {"kind": "flow", "title": "Whisper's thesis, which is about data rather than architecture", "caption": "Architecturally it is a plain encoder-decoder transformer — unremarkable, and deliberately so. The claim is that **scale and diversity beat clever objectives**: 680,000 hours of weakly-labelled multilingual web audio, with no pretext task at all, produces robustness that the self-supervised approaches of 6.4 were designed to buy. The cost is in the failure modes of §04, which are data artefacts rather than architectural limits.", "cols": 3, "nodes": [{"id": "a", "label": "A plain encoder-decoder", "sub": "architecturally unremarkable", "tone": "accent"}, {"id": "d", "label": "680,000 hours", "sub": "weakly labelled, multilingual web audio", "tone": "violet"}, {"id": "n", "label": "No pretext task", "sub": "plain supervised training", "tone": "violet"}, {"id": "r", "label": "Robustness across accents, noise, languages", "sub": "the result", "tone": "good"}, {"id": "t", "label": "Scale and diversity beat clever objectives", "sub": "the thesis", "tone": "good"}, {"id": "f", "label": "And it inherits the data's artefacts", "sub": "see section 04", "tone": "warn"}], "edges": [["a", "d"], ["d", "n"], ["n", "r"], ["r", "t"], ["t", "f"]], "t": "diagram", "id": "dg-6_6-03-1"},



    { t: "code", lang: "text", title: "Whisper, stage by stage", code: `  audio -> pad or trim to EXACTLY 30 s -> 80-band log-mel, 100 fps -> 3000 x 80
        -> 2 conv layers (stride 2 on time) -> 1500 encoder positions
        -> encoder -> decoder, prompted with special tokens` },

    { t: "p", text: "A plain encoder-decoder transformer — architecturally unremarkable — trained on 680,000 hours of weakly-labelled multilingual audio. Its thesis is that **scale and diversity beat clever objectives**, and it made that case convincingly enough to change how people approached the problem." },

    { t: "code", lang: "text", title: "The decoder is steered by a token prompt",
      code: `<|startoftranscript|> <|en|> <|transcribe|> <|notimestamps|> ...text...
                       ^lang  ^task          ^timestamp mode
                              <|translate|> gives English out from any language in`,
      caption: "One model does transcription, translation, language identification and timestamping, selected entirely by the prompt tokens — the same conditioning idea as instruction-tuned language models." },

    { t: "h2", n: "04", text: "Its three failure modes", id: "failures" },

    {"kind": "matrix", "title": "Three failure modes, and the fix for each", "caption": "All three are consequences of how it was trained rather than bugs. The first is the one that reaches production most often: given a window with no speech, the decoder still produces fluent text — frequently a sign-off phrase learned from YouTube subtitles — and it does so confidently, so nothing downstream can tell.", "cols": ["Failure", "Fix"], "rows": ["Hallucinates on silence", "Repetition loops", "Timestamps are approximate"], "cells": [[{"text": "fluent text from no speech", "tone": "crit"}, "run VAD first; skip empty windows"], [{"text": "greedy decoding locks in", "tone": "warn"}, "temperature fallback + compression check"], [{"text": "predicted tokens, not alignment", "tone": "warn"}, "force-align with a CTC model"]], "t": "diagram", "id": "dg-6_6-04-2"},



    { t: "dl", items: [
      ["Hallucination on silence or noise", "With no speech in the window the decoder still produces fluent text — often a sign-off phrase learned from YouTube subtitles. Fix: run voice activity detection first and skip windows with no speech."],
      ["Repetition loops", "Greedy decoding can lock into a repeated phrase. Fix: the temperature fallback schedule, plus a compression-ratio check that retries the window."],
      ["Approximate timestamps", "They come from timestamp tokens the model predicts, not from an alignment. For word-level timing, force-align the output with a CTC model instead."]
    ] },

    { t: "callout", kind: "crit", title: "The 30-second window is a hard constraint",
      body: [{ t: "p", text: "Every clip is padded or trimmed to exactly 30 seconds before the encoder sees it, so **a 2-second command costs the same compute as a 30-second one**. For batch transcription of long recordings this is irrelevant — you were going to process 30 seconds at a time anyway. For a voice agent handling short utterances it is a fifteen-fold waste on every request, and it is a large part of why streaming wrappers around Whisper are awkward: you are either padding constantly or re-encoding overlapping windows. If your workload is short commands with a latency budget, this alone may rule Whisper out." }] },

    { t: "callout", kind: "mental", title: "Timestamps from tokens are not an alignment",
      body: [{ t: "p", text: "The distinction matters more than it sounds. Whisper predicts timestamp tokens as part of its output sequence, so they are *generated text* subject to the same fluency-over-accuracy pressure as everything else it produces. A CTC model's alignment, by contrast, falls out of the lattice — it is a consequence of the frame-level probabilities and is genuinely tied to the audio. If you need subtitle timings or word boundaries, transcribe with Whisper for accuracy and then force-align that transcript with a CTC model for timing. Using Whisper's own timestamps for anything that must line up precisely is a common and quiet source of error." }] },

    { t: "callout", kind: "trap", title: "Displaying every streaming hypothesis",

      body: [

        { t: "p", text: "Streaming recognisers revise early words as more audio arrives. An interface that shows each revision makes text appear, change and vanish, which users read as errors." },

        { t: "p", text: "Show partial text distinctly and commit only stabilised words, with a final rescoring pass." }

      ] },


    { t: "exercise", kind: "practice", title: "Measure the streaming trade-off", difficulty: "advanced", minutes: 45,
      prompt: "Take a pretrained ASR model and transcribe a set of recordings twice: once with the full utterance available, and once simulating streaming by truncating the input at each point and taking the output so far. Measure word error rate for both and the latency to first token. Then implement a simple two-pass scheme — streaming output followed by a full rescoring — and see how much of the offline accuracy it recovers. Separately, time Whisper on 2-second and 30-second clips and confirm the cost is the same.",
      requirements: [
        "Transcribe recordings with full context and with simulated streaming",
        "Measure WER and latency to first token for both",
        "Implement streaming plus full rescoring and measure the recovery",
        "Time Whisper on 2-second and 30-second clips"
      ],
      hints: [
        "Simulating streaming by repeated truncation is crude but shows the effect.",
        "Words near the end of each chunk are where streaming hurts most.",
        "For the Whisper timing, use identical settings and warm up first."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import glob, os, sys, time
import numpy as np
import soundfile as sf
import torch
from transformers import WhisperForConditionalGeneration, WhisperProcessor, logging as hf_logging
hf_logging.set_verbosity_error(); hf_logging.disable_progress_bar()

# Recordings: 16 kHz WAVs plus a sentences.txt with one reference transcript per recording index.
# The reference run used 60 synthesised utterances (30 sentences x 2 voices); real speech will score worse.
SPEECH = sys.argv[1] if len(sys.argv) > 1 else "speech"
refs = open(os.path.join(SPEECH, "sentences.txt"), encoding="utf-8").read().splitlines()
files = sorted(glob.glob(os.path.join(SPEECH, "sent", "*.wav")))
proc = WhisperProcessor.from_pretrained("openai/whisper-tiny")
model = WhisperForConditionalGeneration.from_pretrained("openai/whisper-tiny").eval()
norm = proc.tokenizer.normalize                              # Whisper's English normaliser ("twenty five dollars" -> "$25")

@torch.no_grad()
def transcribe(audio):
    feats = proc(audio, sampling_rate=16000, return_tensors="pt").input_features      # always 3000 frames = 30 s
    ids = model.generate(feats, language="en", task="transcribe", max_new_tokens=60)
    return proc.batch_decode(ids, skip_special_tokens=True)[0]

def word_errors(ref, hyp):
    r, h = norm(ref).split(), norm(hyp).split(); d = list(range(len(h) + 1))
    for i, rw in enumerate(r, 1):
        prev, d[0] = d[0], i
        for j, hw in enumerate(h, 1): prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (rw != hw))
    return d[-1], len(r)

def stream(audio, step=0.5):
    """Simulated streaming: re-transcribe the growing prefix every \`step\` seconds and commit only the words
    two consecutive hypotheses agree on (local agreement). Returns committed text and when the first word appeared."""
    committed, prev, first = [], None, None
    for end in np.arange(step, len(audio) / 16000 + 1e-9, step):
        t0 = time.perf_counter(); words = norm(transcribe(audio[: int(end * 16000)])).split(); compute = time.perf_counter() - t0
        if prev is not None:
            k = 0
            while k < min(len(words), len(prev)) and words[k] == prev[k]: k += 1
            if k > len(committed):
                committed = words[:k]
                if first is None: first = end + compute       # audio that had to arrive + time to process it
        prev = words
    return " ".join(committed), first

tot = {"offline": [0, 0], "streaming": [0, 0], "two-pass": [0, 0]}; ttft_s, ttft_o = [], []
for f in files:
    audio, _ = sf.read(f, dtype="float32"); ref = refs[int(os.path.basename(f)[:2])]
    t0 = time.perf_counter(); full = transcribe(audio); ttft_o.append(len(audio) / 16000 + time.perf_counter() - t0)
    partial, first = stream(audio)
    if first is not None: ttft_s.append(first)
    for k, hyp in [("offline", full), ("streaming", partial), ("two-pass", full)]:   # second pass rescores with full context
        e, n = word_errors(ref, hyp); tot[k][0] += e; tot[k][1] += n
print(f"{len(files)} utterances")
for k, (e, n) in tot.items(): print(f"  {k:<10} WER {e / n:.3f}")
print(f"  time to first word: streaming {np.mean(ttft_s):.2f} s, offline {np.mean(ttft_o):.2f} s (end of utterance + decode)")
print("  the streaming errors are words never committed or committed early and wrong; the second pass replaces them")

@torch.no_grad()
def encoder_time(seconds, reps=5):
    audio = np.zeros(int(seconds * 16000), dtype=np.float32) + 1e-3 * np.random.default_rng(0).standard_normal(int(seconds * 16000)).astype(np.float32)
    feats = proc(audio, sampling_rate=16000, return_tensors="pt").input_features
    model.model.encoder(feats); t0 = time.perf_counter()
    for _ in range(reps): model.model.encoder(feats)
    return feats.shape[-1], (time.perf_counter() - t0) / reps
for s in [2, 30]:
    frames, t = encoder_time(s); print(f"{s:>2}-second clip: {frames} mel frames into the encoder, {t * 1000:.0f} ms")`,
        out: `60 utterances
  offline    WER 0.106
  streaming  WER 0.129
  two-pass   WER 0.106
  time to first word: streaming 1.53 s, offline 4.37 s (end of utterance + decode)
  the streaming errors are words never committed or committed early and wrong; the second pass replaces them
 2-second clip: 3000 mel frames into the encoder, 281 ms
30-second clip: 3000 mel frames into the encoder, 266 ms`,
       
        notes: [
          { t: "p", text: "The Whisper timing result is the crisp one: a 2-second clip and a 30-second clip take essentially the same time, because both are padded to 3000 mel frames before the encoder runs. That is a fifteen-fold waste on short utterances and it is entirely structural — no batching or optimisation removes it, since the model's positional embeddings assume that fixed length." },
          { t: "p", text: "For the streaming comparison, expect errors to concentrate on words that later context would have disambiguated, and expect the two-pass rescoring to fix a good share of them. That pattern is the argument for the design: the streaming pass is not meant to be final, it is meant to be immediate, and the second pass is where accuracy comes from. Users tolerate text that improves far better than text that arrives late." },
          { t: "p", text: "Worth also running a silence clip through Whisper while you are set up. It frequently produces confident fluent text, and seeing it once is the most memorable argument for putting voice activity detection in front of any attention-based recogniser." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a streaming recogniser that changed its mind on screen",
      body: [
        { t: "p", text: "**Symptom.** Users of live captions complained that words appeared, changed and disappeared." },
        { t: "p", text: "**Mechanism.** The streaming model emitted early hypotheses that later context revised, and the interface displayed every revision." },
        { t: "p", text: "**Fix.** Partial results are shown in a distinct style and only stabilised words are committed, with a second pass rescoring the final transcript." }
      ] }
  ],

  takeaways: [
    "RNN-T adds a prediction network (an LM over emitted labels) and a joint network, fixing CTC's independence assumption.",
    "Its emit-or-advance loop consumes audio left to right, which is what makes it stream.",
    "The lattice is 2-D (frames × labels), so training is heavier and needs pruning.",
    "Streaming costs right context: chunked attention at 320–640 ms is the usual compromise.",
    "Two-pass — stream with RNN-T, rescore with attention — is what phones actually do.",
    "Whisper pads every clip to exactly 30 s, so a 2-second command costs the same as a 30-second one.",
    "Its failure modes: hallucination on silence, repetition loops, and approximate timestamps.",
    "Whisper's timestamps are predicted tokens, not an alignment — force-align with CTC for real timing."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "What does RNN-T's prediction network do?",
      options: ["Predicts the next audio frame", "An LM over emitted labels", "Aligns frames to labels", "Reduces the frame rate"],
      answer: 1,
      why: "It conditions on what has been emitted so far, giving the model an internal language model that CTC lacks — so it knows `u` is likely after `q`. The joint network combines that with the encoder's acoustic evidence, and the emit-or-advance loop keeps the whole thing streamable." },
    { stem: "Why is RNN-T's lattice two-dimensional?",
      options: ["It processes stereo audio channels", "It can emit without advancing a frame", "It uses a bidirectional encoder", "It has two separate decoders inside"],
      answer: 1,
      why: "CTC emits at most one symbol per frame, giving a 1-D monotonic path. RNN-T can emit several symbols from one frame before advancing, so the lattice covers every (frame, label) position. That is what lets it condition on labels, and it is also why training is heavier and needs pruning." },
    { stem: "What is the two-pass design?",
      options: ["Running the model twice and ensembling", "Stream with RNN-T, rescore with attention", "Two stacked encoder layers in sequence", "Decoding forwards, then backwards again"],
      answer: 1,
      why: "It refuses to choose between latency and accuracy: the user gets immediate text from the streaming model, which is then quietly improved once the utterance ends and a full-context model can see everything. It is why a word on a phone keyboard sometimes changes a moment after you speak the next one." },
    { stem: "Why does a 2-second clip cost Whisper the same as a 30-second one?",
      options: ["A fixed batch size of 30", "Every clip is padded to 30 s", "It always decodes 30 s of text", "Disk I/O dominates the cost"],
      answer: 1,
      why: "Whisper's encoder expects exactly 3000 mel frames, so short clips are padded and the full encoder cost is paid regardless. For batch transcription that is irrelevant; for a voice agent handling short commands it is a fifteen-fold waste on every request, and it is structural rather than an optimisation problem." }
  ] },

  interview: { title: "Interview", sub: "Streaming and production ASR", questions: [
    { level: "Core", q: "How does RNN-T improve on CTC?",
      strong: "A prediction network conditions on emitted labels, giving an internal LM while staying streamable.",
      answer: [{ t: "p", text: "CTC assumes frame outputs are conditionally independent given the audio, which is plainly false for language — `u` follows `q` — and it means CTC has no notion of which word sequences are likely, so it needs an external language model at decode time. RNN-T adds a prediction network, which is a small language model over what has already been emitted, and a joint network that combines it with the encoder output. At each step the model either emits a symbol and stays on the current frame or emits blank and advances, so it consumes audio strictly left to right and can output as soon as it is confident. That is what preserves streaming while adding label conditioning. The cost is that the alignment lattice becomes two-dimensional, frames by labels, so training is considerably heavier and needs careful pruning — which is why RNN-T has a reputation for being fiddly despite being the right architecture for on-device work." }] },
    { level: "Senior", q: "You need ASR for a voice assistant. Walk me through the design.",
      strong: "Streaming is the binding constraint: VAD, then RNN-T, then optional rescoring — probably not Whisper.",
      answer: [{ t: "p", text: "The requirement that decides everything is that the user must see or hear a response quickly, so the recogniser has to stream. That rules out an attention encoder-decoder, whose bidirectional encoder cannot produce anything until the utterance ends. I would put voice activity detection at the front so that we only decode when someone is speaking, which saves compute and, if any attention model is involved downstream, prevents hallucination on silence. Then RNN-T with chunked attention at around 320 to 640 milliseconds of right context, which recovers most of the accuracy lost to streaming at a latency people tolerate. If accuracy matters enough, a second pass that rescores the completed utterance with a full-context model, which is what phone keyboards do — instant text that quietly improves. I would specifically not reach for Whisper here despite its accuracy, because it pads every clip to thirty seconds, so a two-second command costs fifteen times the compute it should, and wrapping it for streaming is awkward. Whisper is the right tool for batch transcription of recordings, which is a different problem." }] },
    { level: "Senior", q: "Someone is using Whisper's timestamps to cut audio clips. What would you tell them?",
      strong: "Those are predicted tokens, not an alignment — force-align with CTC for anything that must line up.",
      answer: [{ t: "p", text: "That they are using a generated quantity as though it were a measured one. Whisper produces timestamps as timestamp tokens within its output sequence, so they come from the same autoregressive decoder that produces the words and are subject to the same pressure towards fluent, plausible output rather than accurate output. They are usually roughly right and can be substantially wrong, particularly around silences, overlapping speech, or after a repetition loop. A CTC model's alignment is a different kind of object — it falls out of the forward lattice as a consequence of frame-level probabilities, so it is tied to the audio by construction. The practical recipe is to transcribe with Whisper because its text accuracy is excellent, then force-align that transcript against the audio with a CTC model to get timings. That gives you the best of both, and it is what most production subtitle pipelines do. If they only need approximate segment boundaries for navigation, Whisper's own timestamps are fine — the distinction matters when something must cut precisely." }] }
  ] }
});
