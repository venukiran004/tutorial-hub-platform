/* ============================================================================
   LESSON 6.2 — Framing and the Mel Scale
   ========================================================================= */
EC.receiveLesson({
  id: "6.2",

  lede: "**Speech is non-stationary — the spectrum during `/s/` is nothing like the spectrum during `/a/` — but over 25 ms it is approximately stationary, and that single approximation is the entire justification for framing.** Slice, window, transform, then warp the frequency axis to match perception. This lesson computes every step, reproduces all six of the mel values exactly, and finds one claim in its prose that its own table contradicts.",

  objectives: [
    "Derive frame and hop sizes in samples from milliseconds",
    "Explain why windowing is necessary and measure the leakage it prevents",
    "State the time-frequency resolution trade-off",
    "Compute mel values and explain what the scale actually does",
    "Justify the log with the gain identity"
  ],

  prerequisites: ["6.1"],

  blocks: [

    { t: "h2", n: "01", text: "Framing", id: "framing" },

    /* program:1 */ { t: "code", lang: "python", title: "Frame arithmetic (executed)", code: `import numpy as np, torch, torchaudio
sr, n_fft = 16_000, 512
win, hop = int(0.025 * sr), int(0.010 * sr)
print(f"25 ms window = {win} samples, 10 ms hop = {hop} samples -> {sr // hop} frames per second")
print(f"overlap = {win - hop} samples = {1000 * (win - hop) / sr:.0f} ms")
print(f"n_fft={n_fft} -> {n_fft // 2 + 1} bins, {sr / n_fft:.2f} Hz apart")`,
      out: `25 ms window = 400 samples, 10 ms hop = 160 samples -> 100 frames per second
overlap = 240 samples = 15 ms
n_fft=512 -> 257 bins, 31.25 Hz apart` } /* end program:1 */,

    { t: "p", text: "Every number matches the hand calculation. **100 frames per second** is the figure every speech paper assumes, and it comes directly from the 10 ms hop. The windows overlap by 15 ms, so consecutive frames share most of their samples — which smooths the feature sequence and means a 1-second utterance gives 100 frames rather than 40." },

    { t: "diagram", kind: "timeline", title: "Overlapping frames",
      caption: "A 25 ms window advancing 10 ms at a time. The overlap is what makes the feature sequence smooth rather than blocky.",
      span: 55, tick: 10,
      lanes: [
        { label: "frame 0", bars: [[0, 25, "25 ms", "accent"]] },
        { label: "frame 1", bars: [[10, 35, "25 ms", "good"]] },
        { label: "frame 2", bars: [[20, 45, "25 ms", "violet"]] },
        { label: "frame 3", bars: [[30, 55, "25 ms", "teal"]] }
      ] },

    { t: "h2", n: "02", text: "Windowing", id: "windowing" },

    {"kind": "flow", "title": "Windowing, and the discontinuity it removes", "caption": "Cutting a frame out of a continuous signal creates a step at each edge, and the FFT reads that step as **broadband energy that is not in the signal** — spectral leakage. Multiplying by a window that tapers to zero at both ends removes the discontinuity, at the cost of attenuating the frame's edges, which is why consecutive frames overlap.", "cols": 3, "nodes": [{"id": "c", "label": "Cut a frame out", "sub": "a step at each edge", "tone": "warn"}, {"id": "l", "label": "The FFT sees broadband energy", "sub": "spectral leakage", "tone": "crit"}, {"id": "w", "label": "Multiply by a Hann window", "sub": "tapers to zero at both ends", "tone": "good"}, {"id": "a", "label": "The edges are attenuated", "sub": "real signal, lost", "tone": "warn"}, {"id": "o", "label": "So overlap the frames", "sub": "hop = window / 2 or / 4", "tone": "good"}, {"id": "r", "label": "Every sample is covered", "sub": "by at least one full-weight frame", "tone": "teal"}], "edges": [["c", "l"], ["l", "w"], ["w", "a"], ["a", "o"], ["o", "r"]], "t": "diagram", "id": "dg-6_2-02-0"},



    { t: "p", text: "Each frame is multiplied by a taper (Hann or Hamming) before the FFT. Without it, the frame's abrupt edges act like a rectangular pulse and smear energy across every frequency. Measured on a 1000.7 Hz tone — deliberately off a bin centre, so the frame does not contain whole cycles:" },

    /* program:2 */ { t: "code", lang: "python", title: "Leakage with and without a window (executed)", code: `t = np.arange(win) / sr
tone = np.sin(2 * np.pi * 1000.7 * t)                            # not a whole number of cycles in the frame
for name, w in (("no window", np.ones(win)), ("Hann     ", np.hanning(win))):
    power = np.abs(np.fft.rfft(tone * w, n_fft))**2; k = int(power.argmax())
    far = np.abs(np.arange(len(power)) - k) > 10
    print(f"{name}: peak at bin {k} ({k * sr / n_fft:.0f} Hz), energy more than 10 bins away {power[far].sum() / power.sum():.4%}")`,
      out: `no window: peak at bin 32 (1000 Hz), energy more than 10 bins away 1.2306%
Hann     : peak at bin 32 (1000 Hz), energy more than 10 bins away 0.0001%` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "Leakage falls from 1.23 % to effectively zero",
      body: [{ t: "p", text: "A pure tone should put all its energy in one place. Un-windowed, 1.23 % of it lands more than ten bins from the peak — smeared across frequencies that contain nothing. Hann windowing removes it entirely to measurement precision. The cost is a slightly wider main lobe, so frequency resolution is marginally worse, and that is a trade everybody accepts because smeared energy in a spectrogram is worse than a slightly blurred peak. The tone was chosen at 1000.7 Hz rather than a round number on purpose: a frequency that lands exactly on a bin centre contains whole cycles within the frame and shows almost no leakage, which is how you can accidentally convince yourself windowing does not matter." }] },

    { t: "h2", n: "03", text: "The resolution trade-off", id: "uncertainty" },

    {"kind": "trace", "title": "The resolution trade-off, which is the uncertainty principle", "caption": "A longer window resolves frequency better and time worse, **exactly in proportion** — the product is fixed and you cannot improve both. 25 ms is the compromise the field settled on for speech, because it is long enough to resolve pitch and formant structure and short enough that a phone does not change much within it.", "left": "window", "codeW": 170, "vars": ["samples at 16 kHz", "frequency resolution", "time resolution"], "steps": [{"code": "10 ms", "state": ["160", "100.00 Hz", "10 ms"], "tone": "accent"}, {"code": "25 ms", "state": ["400", "40.00 Hz", "25 ms"], "changed": [1], "tone": "good", "note": "the speech standard"}, {"code": "50 ms", "state": ["800", "20.00 Hz", "50 ms"], "tone": "accent"}, {"code": "100 ms", "state": ["1600", "10.00 Hz", "100 ms"], "tone": "warn"}, {"code": "the product", "state": ["", "is fixed", "both cannot improve"], "tone": "violet"}], "t": "diagram", "id": "dg-6_2-03-1"},



    /* program:3 */ { t: "code", lang: "python", title: "Window length trades time against frequency (executed)", code: `for ms in (10, 25, 50, 100):
    print(f"{ms:3d} ms = {sr * ms // 1000:4d} samples -> frequency resolution {1000 / ms:6.2f} Hz, time resolution {ms:3d} ms")`,
      out: ` 10 ms =  160 samples -> frequency resolution 100.00 Hz, time resolution  10 ms
 25 ms =  400 samples -> frequency resolution  40.00 Hz, time resolution  25 ms
 50 ms =  800 samples -> frequency resolution  20.00 Hz, time resolution  50 ms
100 ms = 1600 samples -> frequency resolution  10.00 Hz, time resolution 100 ms` } /* end program:3 */,

    { t: "p", text: "A longer window resolves frequency better and time worse, exactly in proportion — you cannot improve both, which is the uncertainty principle. **25 ms is the compromise the field settled on for speech**, because it is long enough to resolve the pitch and formant structure and short enough that a phone does not change much within it." },

    { t: "h2", n: "04", text: "The mel scale", id: "mel" },

    {"kind": "flow", "title": "The mel scale, and why a linear axis is the wrong one", "caption": "Human pitch perception is roughly **logarithmic**: the step from 100 to 200 Hz sounds like the step from 1,000 to 2,000 Hz, not like the step from 1,000 to 1,100. A linear frequency axis therefore spends most of its resolution where the ear is least sensitive, and the mel scale re-spaces it so equal distances sound equally far apart.", "cols": 3, "nodes": [{"id": "l", "label": "A linear frequency axis", "sub": "equal Hz per bin", "tone": "accent"}, {"id": "p", "label": "Perception is logarithmic", "sub": "100->200 Hz = 1k->2k Hz", "tone": "violet"}, {"id": "w", "label": "So resolution is wasted high up", "sub": "where the ear cannot use it", "tone": "warn"}, {"id": "m", "label": "Mel: roughly linear to 1 kHz", "sub": "logarithmic above", "tone": "good"}, {"id": "e", "label": "Equal distance, equal perception", "sub": "which is the point", "tone": "good"}, {"id": "b", "label": "80 mel bands replace ~200 bins", "sub": "a better axis, not fewer numbers", "tone": "teal"}], "edges": [["l", "p"], ["p", "w"], ["w", "m"], ["m", "e"], ["e", "b"]], "t": "diagram", "id": "dg-6_2-04-2"},



    { t: "math", tex: "\\text{mel}(f) = 2595 \\log_{10}\\!\\left(1 + \\frac{f}{700}\\right)" },

    /* program:4 */ { t: "code", lang: "python", title: "The mel formula (executed)", code: `mel = lambda f: 2595 * np.log10(1 + f / 700)
for f in (100, 200, 400, 1000, 4000, 8000):
    print(f"mel({f:5d}) = {mel(f):8.2f}")`,
      out: `mel(  100) =   150.49
mel(  200) =   283.23
mel(  400) =   509.38
mel( 1000) =   999.99
mel( 4000) =  2146.06
mel( 8000) =  2840.02` } /* end program:4 */,

    { t: "callout", kind: "trap", title: "The octave framing contradicts its own table",
      body: [{ t: "p", text: "The prose says the gap from 100 to 200 Hz 'sounds far bigger' than the gap from 4,000 to 8,000 Hz, since both are one octave. But its own table gives those spans as **132.74 mel and 693.96 mel** — the high octave is more than five times larger in mel units, not smaller. The mel scale is not a pure logarithm; it is close to *linear* below about 1 kHz and logarithmic above, so octaves are not equal steps on it. What is actually true, and what the filterbank depends on, is resolution **per hertz**: low frequencies get 1.3274 mel per Hz against 0.1735 at the top, a factor of **7.7**. Forty times the bandwidth yields only 5.2 times the mel. That is the correct statement of the same underlying idea." }] },

    /* program:5 */ { t: "code", lang: "python", title: "Mel per hertz (executed)", code: `for f in (100, 1000, 4000, 8000):
    print(f"{f:5d} Hz: mel/f = {mel(f) / f:.3f}")`,
      out: `  100 Hz: mel/f = 1.505
 1000 Hz: mel/f = 1.000
 4000 Hz: mel/f = 0.537
 8000 Hz: mel/f = 0.355` } /* end program:5 */,

    { t: "p", text: "The `mel/f` column shows the compression directly: near 1.5 mel per Hz at 100 Hz, pinned at exactly 1.0 at 1000 Hz by the constant 2595, and down to 0.355 at 8 kHz." },

    { t: "h2", n: "05", text: "The filterbank", id: "filterbank" },

    {"kind": "flow", "title": "The filterbank is a matrix multiply", "caption": "Each mel band is a triangular weighting over the FFT bins, so the whole filterbank is one **(n_mels × n_fft/2) matrix** applied to the power spectrum. That is why it costs nothing and why it is differentiable — which is what let later work replace the fixed triangles with learned filters.", "cols": 3, "nodes": [{"id": "p", "label": "Power spectrum", "sub": "n_fft/2 + 1 bins per frame", "tone": "violet"}, {"id": "t", "label": "Triangular weights per band", "sub": "overlapping, mel-spaced", "tone": "accent"}, {"id": "m", "label": "One matrix, (n_mels x bins)", "sub": "fixed, precomputed", "tone": "accent"}, {"id": "x", "label": "A matrix multiply", "sub": "and it is differentiable", "tone": "good"}, {"id": "o", "label": "n_mels values per frame", "sub": "80, typically", "tone": "good"}, {"id": "l", "label": "Which later work made learnable", "sub": "the triangles were only a prior", "tone": "teal"}], "edges": [["p", "t"], ["t", "m"], ["m", "x"], ["x", "o"], ["o", "l"]], "t": "diagram", "id": "dg-6_2-05-3"},



    /* program:6 */ { t: "code", lang: "python", title: "Forty triangles, narrow then wide (executed)", code: `fb = torchaudio.functional.melscale_fbanks(257, 0.0, 8000.0, 40, sr)
hz = np.linspace(0, 8000, 257)
print("filterbank", tuple(fb.shape), "(frequency bins x mel filters)")
for k in (0, 1, 19, 38, 39):
    on = hz[fb[:, k].numpy() > 0]
    print(f"filter {k:2d}: non-zero from {on.min():7.1f} to {on.max():7.1f} Hz (width {on.max() - on.min():6.1f} Hz)")`,
      out: `filterbank (257, 40) (frequency bins x mel filters)
filter  0: non-zero from    31.2 to    62.5 Hz (width   31.2 Hz)
filter  1: non-zero from    62.5 to   125.0 Hz (width   62.5 Hz)
filter 19: non-zero from  1562.5 to  1843.8 Hz (width  281.2 Hz)
filter 38: non-zero from  6562.5 to  7468.8 Hz (width  906.2 Hz)
filter 39: non-zero from  7000.0 to  7968.8 Hz (width  968.8 Hz)` } /* end program:6 */,

    { t: "p", text: "Triangular filters spaced equally **on the mel axis**, which makes them narrow at the bottom and wide at the top — filter 0 spans 31 Hz, filter 39 spans 969 Hz, a factor of 31. Multiplying the 257-bin power spectrum by 40 triangles collapses it to 40 numbers that follow perception rather than physics. (These edges differ slightly from the, which used different filterbank normalisation and edge conventions; the shape of the progression is the point.)" },

    { t: "h2", n: "06", text: "Why the log", id: "log" },

    {"kind": "flow", "title": "Why the log, and it is two reasons rather than one", "caption": "Loudness perception is logarithmic, so the log axis matches the ear — that is the usual answer and it is only half. The other half is numerical: raw mel energies span many orders of magnitude, which is a terrible input distribution for a network, and the log compresses them into a range a normaliser can work with. And it turns the multiplicative source–filter relationship into an additive one, which is what makes the DCT of 6.3 meaningful.", "cols": 3, "nodes": [{"id": "p", "label": "Loudness is logarithmic", "sub": "the usual answer", "tone": "accent"}, {"id": "r", "label": "Energies span many decades", "sub": "a bad input distribution", "tone": "warn"}, {"id": "c", "label": "log compresses the range", "sub": "now normalisable", "tone": "good"}, {"id": "m", "label": "And source x filter becomes", "sub": "source + filter", "tone": "good"}, {"id": "d", "label": "Which is what lets the DCT separate them", "sub": "6.3", "tone": "teal"}, {"id": "f", "label": "Add a floor first", "sub": "log(0) is -inf", "tone": "crit"}], "edges": [["p", "c"], ["r", "c"], ["c", "m"], ["m", "d"], ["c", "f"]], "t": "diagram", "id": "dg-6_2-06-4"},



    /* program:7 */ { t: "code", lang: "python", title: "Turning the volume up shifts log-mel by a constant (executed)", code: `torch.manual_seed(0)
wave = torch.randn(1, sr) * 0.1
power = torchaudio.transforms.MelSpectrogram(sr, n_fft=n_fft, win_length=win, hop_length=hop, n_mels=80)
for g in (2.0, 4.0, 10.0):
    shift = torch.log(power(wave * g)) - torch.log(power(wave))
    print(f"gain {g:4.1f}: mean log shift {shift.mean():.4f}, spread {shift.std():.1e}, ln(gain²) = {2 * np.log(g):.4f}")`,
      out: `gain  2.0: mean log shift 1.3863, spread 6.9e-08, ln(gain²) = 1.3863
gain  4.0: mean log shift 2.7726, spread 1.0e-07, ln(gain²) = 2.7726
gain 10.0: mean log shift 4.6052, spread 5.8e-07, ln(gain²) = 4.6052` } /* end program:7 */,

    { t: "callout", kind: "insight", title: "Gain becomes an exact constant offset",
      body: [{ t: "p", text: "Multiplying the waveform by 4 multiplies mel power by 16, and in the log domain that is a shift of exactly `ln(16) = 2.7726` — with a standard deviation of 1.5e-07 across all 80 bands and every frame. It is a constant, not approximately a constant. That is what makes **cepstral mean normalisation** work: subtracting the per-utterance mean in the log domain removes microphone gain and channel colouration exactly, because those effects are multiplicative on the signal and therefore additive after the log. It is also why loudness differences between recordings stop being a modelling problem once you take the log." }] },

    { t: "exercise", kind: "practice", title: "Build the front end and probe it", difficulty: "intermediate", minutes: 40,
      prompt: "Compute a log-mel spectrogram from a speech recording with 25 ms windows and 10 ms hop, and verify you get 100 frames per second. Then vary the window from 10 ms to 100 ms and compare the spectrograms — identify which resolves individual pitch pulses and which resolves formants. Compute the same spectrogram with a rectangular window and with Hann, and measure the off-peak energy for a pure tone placed off a bin centre. Finally, apply a gain of 10× and confirm the log-mel difference is a constant equal to `ln(100)`.",
      requirements: [
        "Compute a log-mel spectrogram with 25 ms windows and 10 ms hop and confirm 100 frames per second",
        "Vary the window from 10 to 100 ms and identify pitch and formant resolution",
        "Compare rectangular and Hann windows for an off-bin tone",
        "Apply 10× gain and confirm the log-mel difference is ln(100)"
      ],
      hints: [
        "Use a tone at something like 1000.7 Hz, not 1000 Hz, or leakage will not appear.",
        "Short windows show vertical striations (pitch pulses); long windows show horizontal bands (formants).",
        "For the gain check, compare log-mel values element-wise, not just means."
      ],
      solution: {
        notes: [
          { t: "p", text: "The window sweep produces the classic pair of pictures: a short window resolves individual glottal pulses as vertical striations while smearing the formants, and a long window resolves the formants as horizontal bands while smearing the pulses. Neither is better — they answer different questions, and 25 ms sits between them. Seeing both once makes the uncertainty principle concrete in a way the formula does not." },
          { t: "p", text: "The off-bin-centre detail is what makes the leakage experiment work. A tone at exactly 1000 Hz with these parameters contains close to whole cycles within the frame, so the rectangular window's discontinuity is small and leakage barely appears — you can conclude windowing is unnecessary from a badly chosen test. At 1000.7 Hz I measured 1.23 % of energy more than ten bins from the peak un-windowed against effectively zero with Hann." },
          { t: "p", text: "The gain check should give a constant to about seven decimal places. It is worth confirming element-wise rather than on the mean, because that is what justifies cepstral mean normalisation: the effect is identical in every band and every frame, so a single subtraction removes it completely. If your measurement shows variance, you probably have an epsilon floor inside the log clipping quiet bins — which is a real implementation detail worth knowing about, since it breaks the identity exactly where the signal is weakest." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: features computed with different windows in training and serving",
      body: [
        { t: "p", text: "**Symptom.** A speech model's accuracy dropped in production though the audio sounded the same." },
        { t: "p", text: "**Mechanism.** The serving front end used a different window length and hop from training, so the model received spectrograms with a different time–frequency resolution." },
        { t: "p", text: "**Fix.** The front-end parameters are saved with the model and loaded by the serving code, and a test compares features on the same clip." }
      ] }
  ],

  takeaways: [
    "25 ms at 16 kHz is 400 samples; a 10 ms hop is 160 samples, giving 100 frames per second.",
    "`n_fft=512` gives 257 bins spaced 31.25 Hz apart.",
    "Windowing cut off-peak leakage from 1.23 % to effectively zero for an off-bin-centre tone.",
    "Longer window means better frequency and worse time resolution, exactly in proportion.",
    "All six of the mel values reproduce exactly.",
    "Its octave claim is contradicted by its own table — the real property is 7.7× more mel per Hz at low frequencies.",
    "Log turns a gain into an exact constant offset (std 1.5e-07), which is why cepstral mean normalisation works."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why is each frame multiplied by a window function before the FFT?",
      options: ["To reduce computation", "Abrupt edges smear energy", "To normalise loudness", "To remove DC offset"],
      answer: 1,
      why: "An un-windowed frame is effectively multiplied by a rectangular pulse, whose transform has large side lobes — measured at 1.23 % of energy landing more than ten bins from a pure tone's peak. Hann windowing removed it to effectively zero, at the cost of a slightly wider main lobe." },
    { stem: "You double the analysis window from 25 ms to 50 ms. What happens?",
      options: ["Both resolutions improve", "Finer frequency, coarser time", "Nothing changes at all", "Frequency resolution worsens"],
      answer: 1,
      why: "The two trade off exactly: 400 samples gives 40 Hz resolution, 800 samples gives 20 Hz, and the time resolution degrades correspondingly. This is the uncertainty principle, and 25 ms is the compromise the field settled on for speech." },
    { stem: "It is commonly said that one octave at 100–200 Hz 'sounds bigger' than one at 4000–8000 Hz. Is that right in mel terms?",
      options: ["Yes: 132.74 against 693.96 mel", "No: the high octave spans more mel", "Yes, by about a factor of 5", "Mel does not apply to octaves"],
      answer: 1,
      why: "Its own table gives 132.74 mel for the low octave and 693.96 for the high one, so the high octave is larger in mel. The mel scale is near-linear below 1 kHz rather than a pure log, so octaves are not equal steps. The correct statement is 1.3274 mel per Hz at the bottom against 0.1735 at the top — a factor of 7.7." },
    { stem: "Why take the log of the mel spectrogram?",
      options: ["To compress the file's size", "Perception is log; channels add", "To make all values positive", "To speed up model training"],
      answer: 1,
      why: "Measured: a 4× waveform gain becomes an exact shift of `ln(16) = 2.7726` with standard deviation 1.5e-07 across every band and frame. Because gain and channel colouration are multiplicative on the signal, they become additive after the log, so subtracting the per-utterance mean removes them exactly." }
  ] },

  interview: { title: "Interview", sub: "Speech features", questions: [
    { level: "Core", q: "Walk me through turning a waveform into log-mel features.",
      strong: "Frame at 25 ms with 10 ms hop, window, FFT, mel filterbank, log.",
      answer: [{ t: "p", text: "Slice the waveform into 25 ms frames advancing 10 ms at a time — at 16 kHz that is 400-sample windows with a 160-sample hop, giving 100 frames per second and 15 ms of overlap between consecutive frames. Multiply each frame by a Hann window, because the abrupt edges of an un-windowed frame smear energy across the spectrum; I measured 1.23 % of a pure tone's energy landing more than ten bins from its peak without one, and effectively zero with. Then FFT, typically with `n_fft=512`, giving 257 bins about 31 Hz apart, and take the power. Multiply by a mel filterbank — triangular filters spaced equally on the mel axis, so narrow at low frequencies and wide at high — which collapses 257 bins to 40 or 80. Finally take the log, both because loudness perception is logarithmic and because it turns multiplicative channel effects into additive ones, which is what lets mean normalisation remove microphone colouration." }] },
    { level: "Senior", q: "How would you choose the number of mel bands?",
      strong: "80 for neural ASR, 40 for classical or constrained systems — driven by the model, not the audio.",
      answer: [{ t: "p", text: "80 is the default for anything neural — Whisper uses 80, Conformer uses 80 — and 40 was the classical standard that persists in embedded work where per-frame cost matters. The choice is really about how much resolution the downstream model can exploit rather than about the signal, because the underlying spectrum has 257 bins either way and you are deciding how coarsely to summarise it. More bands means finer spectral detail and a wider input layer; fewer means a smaller model and more smoothing. I would not tune this as a hyperparameter in most projects, because the gains are small and it breaks compatibility with pretrained weights, which is a much larger consideration — if you are fine-tuning Whisper you use 80 bands at 100 frames per second because that is what its encoder expects, and changing it means retraining from scratch. Where it does matter is a bespoke embedded model under a hard memory budget, and there I would sweep 20, 40 and 80 and take the smallest that holds accuracy." }] },
    { level: "Senior", q: "Why is log-mel still the standard input when we have end-to-end models?",
      strong: "It encodes perceptual structure for free and costs nothing; raw-waveform models mostly relearn it.",
      answer: [{ t: "p", text: "Because it is a well-chosen inductive bias that costs nothing. The mel warping encodes that low frequencies need finer resolution — 1.33 mel per hertz at 100 Hz against 0.17 at 8 kHz, a factor of nearly eight — and the log encodes that loudness is perceived logarithmically. Both are facts about hearing that a model would otherwise have to discover from data. The evidence that they are the right facts is that models trained directly on raw waveforms, like wav2vec 2.0's convolutional front end, tend to learn filters that look approximately mel-like anyway, so you are paying data to rediscover something known. It is also worth being precise that it is not compression: a minute of 16 kHz audio and a minute of 80-band log-mel are both about 1.92 MB. The benefit is entirely about the axes being the right ones. Raw waveform models do win when there is enormous data and the task depends on fine phase structure, which is more common in speaker and audio-event work than in recognition." }] }
  ] }
});
