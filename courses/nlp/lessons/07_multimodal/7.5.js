/* ============================================================================
   LESSON 7.5 — Audio, Speech and Video
   Whisper's shape is measured (78% of its parameters are decoder), and
   video's token arithmetic computed — ten seconds at 24 fps is 61,440
   tokens (n75.py).
   ========================================================================= */
EC.receiveLesson({
  id: "7.5",

  lede: "**Ten seconds of video at 24 fps is 61,440 visual tokens — more than most context windows, for ten seconds.** Thirty seconds of audio is 480,000 raw samples, which would be 2.3 × 10¹¹ attention entries per head per layer. Neither modality can be fed to a transformer in its natural form, and every audio and video model is fundamentally a decision about how to compress it first. This lesson covers those decisions: spectrograms for audio, and four competing strategies for video.",

  objectives: [
    "Explain why raw waveforms and raw frames cannot be tokenised directly",
    "Trace how a mel spectrogram turns audio into a fixed token sequence",
    "Read Whisper's architecture and say why ASR is encoder-decoder",
    "Compute video's token cost and evaluate the four compression strategies",
    "Derive the saving from spatio-temporal factorisation"
  ],

  prerequisites: ["7.4", "5.7"],

  blocks: [

    { t: "h2", n: "01", text: "Why raw audio is impossible", id: "raw" },

    {"kind": "trace", "title": "Thirty seconds of audio would be 2.3e+11 attention entries", "caption": "**16 kHz means 480,000 samples for thirty seconds, and as tokens that is 2.30e+11 attention entries per head per layer.** Which is **identical to the image problem in 5.7: the natural representation has far more elements than a quadratic-cost mechanism can accept** — and the solution is identical too. **Do not tokenise the raw signal. For images that meant patches; for audio it means a spectrogram.**", "left": "duration at 16 kHz", "codeW": 160, "vars": ["samples"], "steps": [{"code": "1 second", "state": ["16,000"], "tone": "good"}, {"code": "10 seconds", "state": ["160,000"], "changed": [0], "tone": "warn"}, {"code": "30 seconds", "state": ["480,000"], "changed": [0], "tone": "crit", "note": "2.30e+11 attention entries"}, {"code": "10 minutes", "state": ["9,600,000"], "changed": [0], "tone": "crit"}], "t": "diagram", "id": "dg-7_5-01-0"},


    /* program:1 */ { t: "code", lang: "python", title: "Raw samples, if each one were a token (executed)", code: `for name, seconds in (("1 second", 1), ("10 seconds", 10), ("30 seconds", 30), ("10 minutes", 600)):
    n = 16_000 * seconds                           # speech models use 16,000 samples per second
    print(f"{name:10}  {n:10,} samples   {n * n:8.2e} attention scores per head and layer")`,
      out: `1 second        16,000 samples   2.56e+08 attention scores per head and layer
10 seconds     160,000 samples   2.56e+10 attention scores per head and layer
30 seconds     480,000 samples   2.30e+11 attention scores per head and layer
10 minutes   9,600,000 samples   9.22e+13 attention scores per head and layer` } /* end program:1 */,

    { t: "p", text: "The problem is identical to images in lesson 5.7: the natural representation has far more elements than a quadratic-cost mechanism can accept. And the solution is identical too — do not tokenise the raw signal. For images that meant patches; for audio it means a **spectrogram**." },

    { t: "h2", n: "02", text: "The spectrogram", id: "spectrogram" },

    {"kind": "trace", "title": "A 10 ms hop gives 5 to 15 frames per phoneme, which is the whole reason for the number", "caption": "**Phonemes last roughly 50–150 ms, so a 10 ms frame gives 5 to 15 frames per phoneme — enough to see the transitions that distinguish one from another. At 100 ms hops a whole phoneme might occupy a single frame and the distinguishing detail is gone.** So **the hop size is a resolution choice made against the physics of speech, not an arbitrary hyperparameter.** And the arithmetic lands somewhere convenient: **3000 frames halved by a stride-2 convolution, so Whisper's encoder always sees exactly 1500 tokens.**", "left": "hop", "codeW": 150, "vars": ["frames in 30s", "resolves", "verdict"], "steps": [{"code": "80 samples", "state": ["6000", "5 ms", "very fine, expensive"], "tone": "warn"}, {"code": "160 samples", "state": ["3000", "10 ms", "Whisper's choice"], "changed": [0, 1, 2], "tone": "violet"}, {"code": "320 samples", "state": ["1500", "20 ms", "coarser, cheaper"], "changed": [0, 1, 2], "tone": "good"}, {"code": "1600 samples", "state": ["300", "100 ms", "misses phoneme boundaries"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "then stride-2 conv", "state": ["3000 -> 1500", "-", "always exactly 1500 tokens"], "changed": [0, 1, 2], "tone": "accent"}], "t": "diagram", "id": "dg-7_5-02-1"},


    /* program:2 */ { t: "code", lang: "python", title: "The same audio as a spectrogram (executed)", code: `import numpy as np
from transformers import WhisperFeatureExtractor
extract = WhisperFeatureExtractor.from_pretrained("openai/whisper-tiny")
t = np.arange(16_000 * 10) / 16_000                # ten seconds of a tone that rises from 200 Hz to 2,000 Hz
wave = np.sin(2 * np.pi * (200 * t + 90 * t ** 2)).astype("float32")
mel = extract(wave, sampling_rate=16_000, return_tensors="np")["input_features"][0]
print("10 seconds of audio:", wave.shape, "samples")
print("spectrogram:", mel.shape, "= (mel bands, frames); Whisper pads every clip to 30 seconds")
print("loudest band at 1, 3, 5, 7 and 9 seconds:", [int(mel[:, s * 100].argmax()) for s in (1, 3, 5, 7, 9)])`,
      out: `10 seconds of audio: (160000,) samples
spectrogram: (80, 3000) = (mel bands, frames); Whisper pads every clip to 30 seconds
loudest band at 1, 3, 5, 7 and 9 seconds: [9, 19, 28, 36, 41]` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "The compression is in the time axis, not the value count",
      body: [{ t: "p", text: "Note the spectrogram has only **half** as many values as the raw waveform — 240,000 against 480,000 — which looks like a poor return. The saving is not in total values, it is in **sequence length**. 480,000 timesteps become 3,000 frames, then 1,500 after the conv, and since attention is quadratic in sequence length that is a reduction of roughly 10⁵ in attention cost. The 80 mel bins become the *feature* dimension, where cost is linear. Moving information from the quadratic axis to the linear axis is the whole manoeuvre, and it is exactly what image patching does too." }] },

    /* program:3 */ { t: "code", lang: "python", title: "Choosing the step between frames (executed)", code: `for hop in (80, 160, 320, 1600):
    print(f"step {hop:4} samples = {1000 * hop / 16_000:5.0f} ms: {30 * 16_000 // hop:5,} frames for 30 seconds")`,
      out: `step   80 samples =     5 ms: 6,000 frames for 30 seconds
step  160 samples =    10 ms: 3,000 frames for 30 seconds
step  320 samples =    20 ms: 1,500 frames for 30 seconds
step 1600 samples =   100 ms:   300 frames for 30 seconds` } /* end program:3 */,

    { t: "p", text: "Phonemes last roughly 50–150 ms, so a 10 ms frame gives 5 to 15 frames per phoneme — enough to see the transitions that distinguish one from another. At 100 ms hops a whole phoneme might occupy a single frame and the distinguishing detail is gone. The hop size is a resolution choice made against the physics of speech, not an arbitrary hyperparameter." },

    { t: "h2", n: "03", text: "Whisper", id: "whisper" },

    {"kind": "trace", "title": "The decoder is 78% of Whisper, which is the reverse of a vision model", "caption": "**8,208,384 parameters in the encoder and 29,552,256 in the decoder — 22% against 78%.** The reason is in the last row: **the decoder has a 51,865-entry multilingual vocabulary with language tags, and 5.7 showed an embedding table is where a vocabulary's cost lands.** So Whisper is mostly a language model that happens to be conditioned on audio, **which is also why it hallucinates fluent text on silence: the decoder is strong enough to continue plausibly without the encoder.**", "left": "component", "codeW": 150, "vars": ["parameters", "share"], "steps": [{"code": "encoder (4 layers)", "state": ["8,208,384", "22%"], "tone": "good"}, {"code": "decoder (4 layers)", "state": ["29,552,256", "78%"], "changed": [0, 1], "tone": "violet"}, {"code": "the cause", "state": ["vocabulary 51,865", "multilingual, with tags"], "changed": [0, 1], "tone": "accent"}, {"code": "total", "state": ["37,760,640", "d_model 384, 6 heads"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-7_5-03-2"},


    /* program:4 */ { t: "code", lang: "python", title: "Inside Whisper tiny (executed)", code: `from transformers import WhisperForConditionalGeneration
whisper = WhisperForConditionalGeneration.from_pretrained("openai/whisper-tiny").eval(); c = whisper.config
count = lambda m: sum(p.numel() for p in m.parameters())
print(f"{count(whisper):,} parameters: encoder {count(whisper.model.encoder):,}, decoder {count(whisper.model.decoder):,}")
print(f"{c.encoder_layers} encoder layers, {c.decoder_layers} decoder layers, width {c.d_model}, {c.encoder_attention_heads} heads")
print(f"{c.num_mel_bins} mel bands, {c.max_source_positions} encoder positions (a convolution halves 3,000 frames), vocabulary {c.vocab_size:,}")`,
      out: `37,760,640 parameters: encoder 8,208,384, decoder 29,552,256
4 encoder layers, 4 decoder layers, width 384, 6 heads
80 mel bands, 1500 encoder positions (a convolution halves 3,000 frames), vocabulary 51,865` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "78% of the parameters are decoder, despite equal layer counts",
      body: [{ t: "p", text: "Four encoder layers and four decoder layers, yet the decoder holds more than three times the parameters. Two reasons, both from earlier lessons. A decoder block is **1.33x** an encoder block because of cross-attention, which lesson 4.7 measured exactly. And the decoder carries the **output embedding** over a 51,865-token multilingual vocabulary, which at `d_model = 384` is nearly 20M parameters on its own — the same vocabulary-dominates-at-small-scale effect lesson 4.10 found in GPT-2. The audio side of a speech model is far cheaper than the text side." }] },

    { t: "callout", kind: "crit", title: "ASR is encoder-decoder for exactly the reasons lesson 5.1 predicted",
      body: [{ t: "p", text: "Source and target are **different modalities**, of **different lengths**, and the entire audio **exists before** transcription begins. That is precisely the shape lesson 5.1 identified as still favouring encoder-decoder over decoder-only, and Whisper is the clearest live example. It also gains what lesson 6.6 described: cross-attention is a target-by-source alignment matrix, and Whisper uses it literally — **word-level timestamps are read off the cross-attention weights**, telling you which audio frames produced which word. A decoder-only model has no such matrix and no equivalent way to produce them." }] },

    { t: "h2", n: "04", text: "Video's arithmetic", id: "video" },

    {"kind": "trace", "title": "A sixty-second clip at 24 fps is 1.36e+11 attention entries", "caption": "**At 256 tokens per frame, one second at 8 fps is 2,048 tokens and sixty seconds at 24 fps is 368,640** — which is 1.36e+11 attention entries, the same order as thirty seconds of raw audio in §01. So **video is not a harder version of the image problem, it is the image problem multiplied by frame rate**, and every strategy in the table is a way of not paying it. Note what each costs: **sparse sampling misses fast motion, pooling loses spatial detail in every frame, and a bottleneck loses whatever its queries miss.**", "left": "clip", "codeW": 140, "vars": ["frames", "tokens", "attention entries"], "steps": [{"code": "1s at 8 fps", "state": ["8", "2,048", "4.19e+06"], "tone": "good"}, {"code": "5s at 8 fps", "state": ["40", "10,240", "1.05e+08"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "10s at 24 fps", "state": ["240", "61,440", "3.77e+09"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "60s at 24 fps", "state": ["1,440", "368,640", "1.36e+11"], "changed": [0, 1, 2], "tone": "crit"}], "t": "diagram", "id": "dg-7_5-04-3"},


    /* program:5 */ { t: "code", lang: "python", title: "Video tokens grow quickly (executed)", code: `for seconds, fps in ((1, 8), (5, 8), (10, 24), (60, 24)):
    n = seconds * fps * 256                        # 256 visual tokens per frame
    print(f"{seconds:2} s at {fps:2} frames per second: {seconds * fps:5,} frames, {n:7,} tokens, {n * n:.2e} attention scores")`,
      out: ` 1 s at  8 frames per second:     8 frames,   2,048 tokens, 4.19e+06 attention scores
 5 s at  8 frames per second:    40 frames,  10,240 tokens, 1.05e+08 attention scores
10 s at 24 frames per second:   240 frames,  61,440 tokens, 3.77e+09 attention scores
60 s at 24 frames per second: 1,440 frames, 368,640 tokens, 1.36e+11 attention scores` } /* end program:5 */,

    { t: "callout", kind: "crit", title: "Ten seconds exceeds most context windows",
      body: [{ t: "p", text: "**61,440 tokens** for ten seconds of ordinary video. Lesson 5.9 established that a single 1024-pixel image is already 5,329 tokens and 130% of a 4k window; video multiplies that by the frame count. A minute at 24 fps is 368,640 tokens and 1.36 × 10¹¹ attention entries. No amount of FlashAttention or ring attention makes that routine. Video is not a harder version of the image problem — it is a different problem, because the token count grows linearly with duration while attention grows quadratically with tokens." }] },

    { t: "table",
      head: ["Strategy", "How", "What it costs"],
      rows: [
        ["Sparse frame sampling", "1 fps, or keyframes only", "Misses fast motion entirely"],
        ["Spatial pooling", "Average or downsample patches before the transformer", "Loses fine spatial detail in every frame"],
        ["Bottleneck resampler", "Fixed token budget per frame or per clip", "Whatever the queries miss is gone"],
        ["Factorised attention", "Spatial pass, then temporal pass", "No single-hop cross-frame, cross-patch attention"]
      ] },

    { t: "h2", n: "05", text: "Spatio-temporal factorisation", id: "factorised" },

    {"kind": "trace", "title": "Fourteen point eight times cheaper, and one thing becomes impossible", "caption": "**16 frames × 196 patches is 3,136 tokens: joint attention is 9,834,496 entries, and a spatial pass followed by a temporal pass is 664,832 — 14.8× cheaper.** The saving is real and so is the loss, and it is specific: **no single-hop cross-frame, cross-patch attention.** A patch in frame 1 can reach a patch in frame 16 **only via a shared position** — so a moving object that changes location between frames needs two hops, **which is exactly the dependency video is about.**", "left": "scheme", "codeW": 190, "vars": ["attention entries", "what it loses"], "steps": [{"code": "joint over all 3,136 tokens", "state": ["9,834,496", "nothing"], "tone": "crit"}, {"code": "spatial pass, then temporal", "state": ["664,832", "cross-frame cross-patch in one hop"], "changed": [0, 1], "tone": "good", "note": "14.8x cheaper"}, {"code": "so a moving object", "state": ["needs two hops", "and that is the dependency"], "changed": [0, 1], "tone": "warn"}], "t": "diagram", "id": "dg-7_5-05-4"},


    /* program:6 */ { t: "code", lang: "python", title: "Joint attention against space, then time (executed)", code: `frames, patches = 16, 196
joint = (frames * patches) ** 2
split = frames * patches ** 2 + patches * frames ** 2
print(f"joint: {joint:,} scores   space then time: {split:,}   {joint / split:.1f}x fewer")`,
      out: `joint: 9,834,496 scores   space then time: 664,832   14.8x fewer` } /* end program:6 */,

    { t: "callout", kind: "insight", title: "The saving is real and the restriction is specific",
      body: [{ t: "p", text: "Instead of one attention over all 3,136 tokens, do attention within each frame (16 separate 196-token problems) then attention across frames at each spatial position (196 separate 16-token problems). **14.8x fewer entries**, and it is what TimeSformer and ViViT do. The cost is precise: a patch can no longer attend to a *different* patch in a *different* frame in one hop — it needs two, one spatial and one temporal. For tracking an object that moves across the frame, that matters. It is the same trade as Swin's windows in lesson 5.7: restrict attention to a structured subset, recover the missing paths through depth." }] },

    { t: "h2", n: "06", text: "The audio model landscape", id: "landscape" },

    {"kind": "trace", "title": "Five models, and only one of them is an encoder-decoder", "caption": "**Whisper is the only encoder-decoder here, and the only one doing recognition rather than generation** — everything else is autoregressive over audio tokens. Which is the structural split worth noticing: **recognition maps a long signal to a short sequence, so an encoder-decoder fits; generation maps a short prompt to a long signal, so a decoder does.** And **VALL-E's three-second enrollment is the number that makes voice cloning a safety question rather than a research one.**", "left": "model", "codeW": 140, "vars": ["task", "notable for"], "steps": [{"code": "Whisper", "state": ["speech to text", "encoder-decoder, 99 languages"], "tone": "violet"}, {"code": "Bark", "state": ["text to speech", "emotion, non-verbal sounds"], "changed": [0, 1], "tone": "good"}, {"code": "VALL-E", "state": ["voice cloning", "three-second enrollment"], "changed": [0, 1], "tone": "crit"}, {"code": "MusicGen", "state": ["text to music", "conditioned generation"], "changed": [0, 1], "tone": "good"}, {"code": "AudioLM", "state": ["audio continuation", "autoregressive over audio tokens"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-7_5-06-5"},


    { t: "table",
      head: ["Model", "Task", "Notable for"],
      rows: [
        ["Whisper", "Speech to text", "Encoder-decoder, 99 languages, robust to noise and accents"],
        ["Bark", "Text to speech", "Multi-speaker, emotion, non-verbal sounds"],
        ["VALL-E", "Voice cloning", "Three-second enrollment"],
        ["MusicGen", "Text to music", "Conditioned generation"],
        ["AudioLM", "Audio continuation", "Autoregressive over raw audio tokens"]
      ] },

    { t: "callout", kind: "tradeoff", title: "Generation inverts the tokenisation problem",
      body: [{ t: "p", text: "Recognition compresses audio into something a transformer can read. **Generation** must produce audio at full rate — 16,000 samples per second — from a model that emits one token at a time. Generating a second of speech token by token at sample rate is hopeless, so generative audio models use a neural codec: an encoder that compresses waveform into a few hundred discrete tokens per second, and a decoder that reconstructs it. The transformer then predicts *codec tokens*, and the codec expands them back to audio. It is the same manoeuvre as the VAE in latent diffusion from lesson 7.4 — put the expensive sequential model in a compressed space and decode once at the end." }] },

    { t: "code", lang: "python", title: "Both directions: text to speech, and back again",
      code: "import torch\nfrom transformers import AutoTokenizer, VitsModel, pipeline\n\n# text to speech: a small English voice from Meta's MMS project (36M parameters)\nname = \"facebook/mms-tts-eng\"\ntokenizer, voice = AutoTokenizer.from_pretrained(name), VitsModel.from_pretrained(name)\ntorch.manual_seed(0)\ntext = \"The quick brown fox jumps over the lazy dog. It was a cold morning in March.\"\nwith torch.no_grad():\n    wave = voice(**tokenizer(text, return_tensors=\"pt\")).waveform[0].numpy()\nprint(f\"{len(wave):,} samples at {voice.config.sampling_rate:,} per second = {len(wave) / voice.config.sampling_rate:.1f} s\")\n\n# speech to text: give the sound straight to Whisper\nasr = pipeline(\"automatic-speech-recognition\", model=\"openai/whisper-tiny.en\")\nresult = asr({\"raw\": wave, \"sampling_rate\": voice.config.sampling_rate}, return_timestamps=True)\nfor chunk in result[\"chunks\"]: print(chunk[\"timestamp\"], chunk[\"text\"].strip())", out: `84,736 samples at 16,000 per second = 5.3 s
(0.0, 4.92) The quick brown fox jumps over the lazy docket was a cold morning in March`,
      caption: "Whisper's tiny model heard almost every word and merged two sentences at the point where they meet: *the lazy dog. It was* became *the lazy docket was*. A larger model makes fewer such errors. `return_timestamps=True` is what makes a transcript usable for anything but reading." },
    { t: "p", text: "Two practical notes. **Whisper's encoder is fixed at 30 seconds (§02's 1500 positions), so the pipeline cuts longer audio into pieces and stitches the results**, and words at a cut are easily lost or repeated. And a round trip like this one is a cheap test: **synthesise a sentence, transcribe it, and compare**. It needs no recordings, though synthetic speech is cleaner than the calls and meetings you will meet. Several newer speech models also accept a short recording of a speaker and copy the voice; **use that only with the speaker's consent.**" },
    { t: "callout", kind: "trap", title: "Feeding raw audio or every video frame to a transformer",
      body: [
        { t: "p", text: "Raw audio samples and full-rate video produce token counts far beyond any context window." },
        { t: "p", text: "Compress first — spectrograms for audio, sampled and pooled frames for video — and compute the token budget before processing." }
      ] },

    { t: "exercise", kind: "Challenge", title: "Compute the budgets", difficulty: "intro", minutes: 25,
      requirements: [
        "Compute the sequence length for your audio at several hop sizes, and check it against your model's limit.",
        "Work out the token count for a video length and frame rate you care about, and compare it against your context window.",
        "Compute the factorisation saving for your frame count and patch count.",
        "Load Whisper and verify the encoder-to-decoder parameter split for a larger variant.",
        "Extract Whisper's cross-attention on a real clip and check whether the alignment matches the spoken timing."
      ],
      hint: "Frames per second of audio is sample rate ÷ hop. Whisper's encoder then halves the 3,000 mel frames with a stride-2 convolution, so its attention sees 1,500 positions for 30 seconds.",
      solution: {
        lang: "python", title: "audio_video_budgets.py",
        code: `import os
from transformers import WhisperForConditionalGeneration

# 1. Audio sequence length by hop size for 30 s at 16 kHz, against a 1,500-frame encoder limit.
sr, secs = 16_000, 30
for hop in (160, 320, 480):
    frames = sr * secs // hop
    print(f"hop {hop:3} samples ({1000 * hop / sr:.0f} ms): {frames:5} frames"
          + ("" if frames <= 3000 else "  exceeds Whisper's 3,000 mel frames"))
print("Whisper: 3,000 mel frames at a 10 ms hop -> stride-2 convolution -> 1,500 encoder positions")

# 2-3. Video tokens and the saving from factorised space-time attention.
for minutes, fps in ((1, 1), (10, 1), (10, 4)):
    frames = minutes * 60 * fps; patches = 196
    print(f"{minutes:2} min at {fps} fps: {frames:5} frames x {patches} patches = {frames * patches:>9,} tokens")
F, P = 600, 196
joint, factor = (F * P) ** 2, F * P * P + P * F * F
print(f"joint attention {joint:.2e} entries vs factorised {factor:.2e} ({joint / factor:.0f}x fewer)")

# 4. Whisper's encoder/decoder split, measured on the cached small model.
m = WhisperForConditionalGeneration.from_pretrained("openai/whisper-small")
n = lambda mod: sum(p.numel() for p in mod.parameters())
enc, dec = n(m.model.encoder), n(m.model.decoder)
print(f"\\nwhisper-small: encoder {enc:,}, decoder {dec:,} (includes the {m.config.vocab_size:,} x {m.config.d_model} token embedding); "
      f"encoder share {enc / (enc + dec):.1%}")
`,
        out: `hop 160 samples (10 ms):  3000 frames
hop 320 samples (20 ms):  1500 frames
hop 480 samples (30 ms):  1000 frames
Whisper: 3,000 mel frames at a 10 ms hop -> stride-2 convolution -> 1,500 encoder positions
 1 min at 1 fps:    60 frames x 196 patches =    11,760 tokens
10 min at 1 fps:   600 frames x 196 patches =   117,600 tokens
10 min at 4 fps:  2400 frames x 196 patches =   470,400 tokens
joint attention 1.38e+10 entries vs factorised 9.36e+07 (148x fewer)

whisper-small: encoder 88,154,112, decoder 153,580,800 (includes the 51,865 x 768 token embedding); encoder share 36.5%`,
        notes: [
          { t: "p", text: "At a 10 ms hop, 30 seconds of audio is 3,000 mel frames, exactly Whisper's input size, and the convolution front end halves it to 1,500 positions. Doubling the hop halves the sequence but loses time resolution, which word-level timestamps need." },
          { t: "p", text: "Video is far more expensive: ten minutes at 4 fps with 196 patches per frame is 470,400 tokens, beyond almost any context window. Factorised attention, spatial within a frame and then temporal across frames, uses 148 times fewer attention entries than joint attention for a 600-frame clip." },
          { t: "p", text: "Measured on whisper-small, the encoder is 88M parameters and the decoder 154M. The decoder is the larger half here because it includes the 51,865 × 768 token embedding. So 'the encoder is most of Whisper' depends on which variant and whether embeddings are counted. The cross-attention alignment check needs a real speech clip, and none is available here." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a video model that ran out of context",
      body: [
        { t: "p", text: "**Symptom.** A video-summarisation prototype failed on clips longer than a few seconds." },
        { t: "p", text: "**Mechanism.** Each frame produced hundreds of tokens, so a few seconds of video exceeded the context window." },
        { t: "p", text: "**Fix.** Frames are sampled at a low rate and pooled, and the token budget per clip is computed before processing." }
      ] }
  ],

  takeaways: [
    "Thirty seconds of 16 kHz audio is 480,000 samples — 2.3e+11 attention entries, so the raw waveform can never be tokenised directly.",
    "A mel spectrogram halves the value count but reduces sequence length from 480,000 to 3,000, which is what matters when attention is quadratic.",
    "Whisper's stride-2 conv takes 3,000 frames to a fixed 1,500-token encoder input.",
    "The 10 ms hop is chosen against phoneme duration (50-150 ms), giving 5-15 frames per phoneme.",
    "whisper-tiny is 78% decoder despite equal layer counts, because decoder blocks are 1.33x and the 51,865-token vocabulary embedding is ~20M parameters.",
    "ASR is encoder-decoder because source and target are different modalities and lengths, and the audio exists in full beforehand.",
    "Whisper reads word-level timestamps directly off its cross-attention alignment matrix — something a decoder-only model cannot do.",
    "Ten seconds of video at 24 fps is 61,440 tokens; a minute is 368,640 and 1.36e+11 attention entries.",
    "Factorising attention into spatial then temporal passes is 14.8x cheaper, at the cost of no single-hop cross-frame, cross-patch attention.",
    "Generative audio inverts the problem with a neural codec — the transformer predicts codec tokens, not samples, exactly as latent diffusion predicts latents."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "A mel spectrogram has only half the values of the raw waveform. Why is it such a large saving?",
      options: ["Fewer values means less memory", "It shortens the quadratic axis", "Mel bins are perceptually weighted", "It removes background noise"],
      answer: 1,
      why: "The 80 mel bins become the feature dimension, where cost is linear. Moving information off the quadratic axis onto the linear one reduces attention cost by roughly 10^5. That is the same manoeuvre as image patching, and it is why both modalities need a front end before the transformer." },
    { stem: "Why is whisper-tiny 78% decoder when both stacks have four layers?",
      options: ["The decoder has more layers in practice", "Bigger blocks plus a big output embedding", "The encoder's weights are quantised", "Audio features are smaller than text ones"],
      answer: 1,
      why: "Lesson 4.7 measured the 1.33x from the extra cross-attention sublayer, and lesson 4.10 measured how vocabulary dominates at small scale. At d_model 384, a 51,865-word multilingual vocabulary is nearly 20M parameters on its own. The audio side of a speech model is far cheaper than the text side." },
    { stem: "How does Whisper produce word-level timestamps?",
      options: ["A separate alignment model", "Cross-attention alignment", "Measuring silence gaps", "Decoder position embeddings"],
      answer: 1,
      why: "Cross-attention is target length by source length, so each output token's row shows which encoder frames it attended to. Lesson 6.6 identified this as the alignment matrix and the best debugging artefact an encoder-decoder gives you — here it is a shipped product feature. A decoder-only model has no such matrix." },
    { stem: "What does factorising video attention into spatial and temporal passes cost?",
      options: ["Accuracy on static scenes", "Cross-frame links take two hops", "Much more memory per clip", "Temporal resolution of frames"],
      answer: 1,
      why: "The saving is 14.8x for 16 frames of 196 patches, which is substantial. But tracking an object that moves across the frame requires exactly that cross-frame, cross-position path, so it now takes two hops. It is the same trade as Swin's windows: restrict attention to a structured subset, recover the missing paths through depth." }
  ] },

  interview: { title: "Interview", sub: "Audio and video", questions: [
    { level: "Core", q: "How does a transformer process audio?",
      strong: "Via a spectrogram — the raw waveform has far too many timesteps for quadratic attention.",
      answer: [{ t: "p", text: "Not directly on the waveform, because the sequence length is impossible. Thirty seconds of 16 kHz audio is 480,000 samples, which would be around 2.3 times 10 to the 11 attention entries per head per layer. Instead you compute a mel spectrogram: slide a window across the signal with a hop of typically 10 milliseconds, take a Fourier transform in each window, and map the result onto perceptually-spaced mel bins. Whisper uses a 160-sample hop and 80 mel bins, so 30 seconds becomes 3,000 frames of 80 values, then a stride-2 convolution halves that to a fixed 1,500-token encoder input. The thing worth understanding is where the saving actually is. The spectrogram has 240,000 values against the waveform's 480,000 — only a factor of two. But the sequence length drops from 480,000 to 3,000, and attention is quadratic in sequence length while linear in the feature dimension. So you've moved information off the expensive axis onto the cheap one, which is exactly what image patching does too. The hop size isn't arbitrary either: phonemes last 50 to 150 milliseconds, so 10 millisecond frames give you 5 to 15 frames per phoneme, enough to see the transitions that distinguish them." }] },
    { level: "Senior", q: "Why is Whisper an encoder-decoder model?",
      strong: "Different modalities, different lengths, source complete beforehand — and cross-attention gives timestamps.",
      answer: [{ t: "p", text: "It has exactly the shape that still favours encoder-decoder. The source is audio and the target is text — genuinely different modalities, not one sequence. Their lengths are unrelated: thirty seconds of audio might be five words or a hundred. And the entire audio exists before transcription begins, so the encoder can read it bidirectionally and produce one fixed memory that every decoder step consults. A decoder-only model would have to concatenate audio features and text into one causal stream, losing the bidirectional read and paying to re-attend over the audio at every generated token. There's a second advantage that's easy to overlook and that Whisper ships as a feature: cross-attention is a target-by-source matrix, so each output token's attention row tells you which audio frames produced it. That's how Whisper generates word-level timestamps — it reads them off the alignment directly. A decoder-only model has no distinguished matrix telling you what came from where. Worth noting the parameter split too: whisper-tiny is 78% decoder despite having four layers on each side, because decoder blocks carry cross-attention and the decoder owns a 51,865-token multilingual output embedding." }] },
    { level: "Senior", q: "You need to build video understanding. What is your first constraint?",
      strong: "Token count — ten seconds at 24 fps is 61,440 tokens before anything else.",
      answer: [{ t: "p", text: "Token budget, and it binds immediately. At a modest 256 visual tokens per frame, ten seconds at 24 fps is 61,440 tokens — more than most context windows, for ten seconds of video. A minute is 368,640 tokens and about 1.36 times 10 to the 11 attention entries. So the first design question isn't the architecture, it's how to compress, and there are four options with different costs. Sparse frame sampling, taking 1 fps or keyframes, is simplest and misses fast motion entirely — fine for 'what is this video about', useless for 'when does the person fall'. Spatial pooling before the transformer keeps temporal resolution and loses fine detail in each frame. A bottleneck resampler gives a fixed token budget regardless of length, which is what makes long video tractable, at the cost that whatever the queries miss is gone. And factorised attention — spatial within each frame, then temporal across frames — I computed at 14.8 times cheaper for 16 frames of 196 patches, with the specific cost that a patch can't attend to a different patch in a different frame in one hop. I'd choose from the task: if it needs fine temporal detail, sample densely and pool spatially; if it needs fine spatial detail, sample frames sparsely; if it needs both, you're looking at a long-context setup and should budget accordingly." }] }
  ] }
});
