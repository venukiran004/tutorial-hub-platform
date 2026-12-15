/* ============================================================================
   LESSON 6.3 — MFCCs, and Whether You Still Need Them
   Decorrelation and energy compaction measured on a real 3.4-second speech
   recording — a synthetic tone signal gives the opposite answer, which is
   noted (d63.py).
   ========================================================================= */
EC.receiveLesson({
  id: "6.3",

  lede: "**MFCCs solve a problem that no longer exists, and the measurement shows both halves of that sentence.** Adjacent log-mel bands on real speech correlate at **0.95** — wildly redundant — and the DCT cuts that by 62 % while packing 98 % of the energy into 13 of 40 coefficients. That was essential when the acoustic model was a Gaussian mixture with diagonal covariance. For a neural network it is information thrown away for nothing.",

  objectives: [
    "Describe the full front end and where the DCT sits in it",
    "Measure the correlation between log-mel bands and what the DCT does to it",
    "Quantify what truncating to 13 coefficients discards",
    "Choose between MFCC, log-mel and raw waveform for a given system"
  ],

  prerequisites: ["6.2"],

  blocks: [

    { t: "h2", n: "01", text: "The full pipeline", id: "pipeline" },

    { t: "diagram", kind: "steps", title: "Waveform to MFCC",
      caption: "Log-mel is the output of step five. MFCC adds two more, and modern systems stop at five.",
      items: [
        { label: "Frame", sub: "25 ms windows, 10 ms hop", tone: "accent" },
        { label: "Window", sub: "Hann — prevents spectral leakage", tone: "accent" },
        { label: "|FFT|²", sub: "257 power bins", tone: "teal" },
        { label: "Mel filterbank", sub: "40 or 80 triangular filters", tone: "teal" },
        { label: "log", sub: "← modern systems stop here", tone: "good" },
        { label: "DCT", sub: "decorrelate and compact", tone: "violet" },
        { label: "Keep 13", sub: "MFCC", tone: "warn" }
      ] },

    { t: "h2", n: "02", text: "The redundancy the DCT removes", id: "decorrelation" },

    {"kind": "trace", "title": "The redundancy, measured on real speech", "caption": "The filterbank's triangles overlap by construction, so neighbouring bands measure overlapping slices of the same spectrum — and on 3.4 seconds of real speech adjacent bands correlate at **0.9524**. The DCT is an orthogonal rotation into a basis where that structure is largely gone, cutting the mean absolute correlation by 62%. Nothing is lost in the rotation itself; it is invertible. What loses information is the truncation that follows.", "left": "measurement", "codeW": 220, "vars": ["correlation", "verdict"], "steps": [{"code": "adjacent mel bands", "state": ["+0.9524", "enormous redundancy"], "tone": "crit"}, {"code": "all mel pairs, |r|", "state": ["0.7348", "across the whole bank"], "tone": "crit"}, {"code": "adjacent MFCCs", "state": ["+0.2622", "after the rotation"], "changed": [0], "tone": "good"}, {"code": "all MFCC pairs, |r|", "state": ["0.2807", "largely decorrelated"], "changed": [0], "tone": "good"}, {"code": "the DCT cut it by", "state": ["62%", "and is invertible"], "tone": "violet"}], "t": "diagram", "id": "dg-6_3-02-0"},



    /* program:1 */ { t: "code", lang: "python", title: "Correlation before and after the DCT, on recorded speech (executed)", code: `import numpy as np, soundfile as sf, torch, torchaudio
# "Lab41-SRI-VOiCES-src-sp0307-ch127535-sg0042.wav", the sample from the torchaudio tutorials, saved as speech.wav
audio, sr = sf.read("speech.wav", dtype="float32")
mel = torchaudio.transforms.MelSpectrogram(sr, n_fft=512, win_length=400, hop_length=160, n_mels=40)
L = torch.log(mel(torch.tensor(audio)) + 1e-6).numpy()           # (40 bands, frames)
D = torchaudio.functional.create_dct(40, 40, "ortho").numpy()    # an orthogonal 40x40 matrix
M = D.T @ L                                                      # cepstral coefficients
print(f"{len(audio):,} samples at {sr} Hz = {len(audio) / sr:.2f} s, log-mel {L.shape}")
def corr(x):
    c = np.corrcoef(x); n = len(c)
    return np.mean([c[i, i + 1] for i in range(n - 1)]), np.abs(c[~np.eye(n, dtype=bool)]).mean()
for name, x in (("40 log-mel bands", L), ("first 13 MFCCs  ", M[:13])):
    a, b = corr(x); print(f"{name}: mean correlation of neighbours {a:+.4f}, mean |correlation| over all pairs {b:.4f}")`,
      out: `54,400 samples at 16000 Hz = 3.40 s, log-mel (40, 341)
40 log-mel bands: mean correlation of neighbours +0.9524, mean |correlation| over all pairs 0.7348
first 13 MFCCs  : mean correlation of neighbours +0.2622, mean |correlation| over all pairs 0.2807` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "Adjacent mel bands correlate at 0.95",
      body: [{ t: "p", text: "The filterbank's triangles overlap by design, so neighbouring bands measure overlapping slices of the same spectrum — and on real speech the result is a correlation of **0.9524** between adjacent bands and 0.7348 averaged over all pairs. That is enormous redundancy. The DCT is an orthogonal rotation into a basis where that structure is largely gone, bringing the mean absolute correlation down to 0.2807. Nothing is lost in the rotation itself; the DCT is invertible. What loses information is the truncation that follows." }] },

    { t: "callout", kind: "note", title: "A synthetic signal gives the opposite answer",
      body: [{ t: "p", text: "I first ran this on three pure tones plus noise and got mean absolute band correlation of 0.0877 — with the *MFCCs* coming out more correlated than the log-mel bands, which inverts the textbook claim. The reason is that a few isolated tones excite a handful of bands independently and produce none of the broad spectral envelope that real speech has. The measurement was not wrong; the signal was not speech. It is a good reminder that verifying a claim about a domain requires data from that domain, and that a synthetic test can confidently tell you the opposite of the truth." }] },

    { t: "h2", n: "03", text: "Energy compaction", id: "compaction" },

    {"kind": "trace", "title": "Energy compaction, and why thirteen", "caption": "The energy piles into the first few coefficients, so truncation is cheap. **The first coefficient alone holds 71% of it** — essentially overall loudness, which is why it is often discarded for speaker-independent work. Thirteen reach 98.22%, and reconstructing the log-mel from them costs a mean absolute error of 2.76% of the feature's range. The classic choice of 13 is well judged rather than arbitrary.", "left": "coefficients kept", "codeW": 190, "vars": ["energy retained"], "steps": [{"code": "1", "state": ["71.00%"], "tone": "accent", "note": "essentially loudness"}, {"code": "2", "state": ["88.61%"], "tone": "accent"}, {"code": "5", "state": ["94.35%"], "tone": "good"}, {"code": "13", "state": ["98.22%"], "changed": [0], "tone": "good", "note": "the classic choice"}, {"code": "20", "state": ["99.20%"], "tone": "good"}, {"code": "40 - all of them", "state": ["100.00%"], "tone": "violet"}, {"code": "cost of keeping 13", "state": ["2.76% error"], "tone": "accent", "note": "on an 18.80 range"}], "t": "diagram", "id": "dg-6_3-03-1"},



    /* program:2 */ { t: "code", lang: "python", title: "How much the first coefficients hold (executed)", code: `energy = (M**2).sum(1) / (M**2).sum()
for k in (1, 2, 5, 13, 20, 40):
    print(f"first {k:2d} coefficients: {energy[:k].sum():7.2%} of the energy")
cut = M.copy(); cut[13:] = 0
err = np.abs(D @ cut - L).mean()
print(f"log-mel rebuilt from 13: mean |error| {err:.4f} on a range of {np.ptp(L):.2f} = {err / np.ptp(L):.2%}")`,
      out: `first  1 coefficients:  71.00% of the energy
first  2 coefficients:  88.61% of the energy
first  5 coefficients:  94.35% of the energy
first 13 coefficients:  98.22% of the energy
first 20 coefficients:  99.20% of the energy
first 40 coefficients: 100.00% of the energy
log-mel rebuilt from 13: mean |error| 0.5191 on a range of 18.80 = 2.76%` } /* end program:2 */,

    { t: "p", text: "**The first coefficient alone holds 71 % of the energy** — it is essentially overall loudness, which is why it is often discarded for speaker-independent work. Thirteen coefficients reach 98.22 %, and reconstructing log-mel from them gives a mean absolute error of 2.76 % of the feature's range. So the classic choice of 13 is well judged: it captures the spectral envelope and discards the fine structure." },

    { t: "callout", kind: "mental", title: "Low coefficients are the envelope, high ones are the pitch",
      body: [{ t: "p", text: "The cepstrum is a spectrum of a log spectrum, so its low coefficients describe slow variation across frequency — the broad shape of the vocal tract's response, which is what determines the phoneme. High coefficients describe rapid variation, which is the harmonic comb produced by the glottal pulse train — pitch. Truncating to 13 therefore keeps *what was said* and discards *who said it and at what pitch*, which is exactly right for speaker-independent recognition and exactly wrong for speaker identification. That single fact explains most of the feature choices in classical speech processing." }] },

    { t: "h2", n: "04", text: "What the DCT is doing geometrically", id: "geometry" },

    {"kind": "flow", "title": "Low coefficients are the envelope, high ones are the pitch", "caption": "The cepstrum is a spectrum of a log spectrum, so its low coefficients describe slow variation *across frequency* — the broad shape of the vocal tract's response, which is what determines the phoneme. High coefficients describe rapid variation, which is the harmonic comb of the glottal pulse train: pitch. Truncating to 13 therefore keeps **what was said** and discards **who said it and at what pitch** — exactly right for speaker-independent recognition and exactly wrong for speaker identification.", "cols": 3, "nodes": [{"id": "c", "label": "A spectrum of a log spectrum", "sub": "the cepstrum", "tone": "violet"}, {"id": "l", "label": "Low coefficients", "sub": "slow variation across frequency", "tone": "good"}, {"id": "h", "label": "High coefficients", "sub": "the harmonic comb", "tone": "accent"}, {"id": "e", "label": "The vocal tract's envelope", "sub": "what was said", "tone": "good"}, {"id": "p", "label": "Pitch, and speaker identity", "sub": "who said it", "tone": "accent"}, {"id": "t", "label": "Keep 13: right for ASR", "sub": "wrong for speaker ID", "tone": "teal"}], "edges": [["c", "l"], ["c", "h"], ["l", "e"], ["h", "p"], ["e", "t"], ["p", "t", "discarded", "dashed"]], "t": "diagram", "id": "dg-6_3-03b-2"},



    { t: "p", text: "The DCT is an orthogonal change of basis. Instead of describing the log spectrum by its value in each of 40 mel bands, it describes it as a weighted sum of 40 cosine shapes of increasing frequency *across the frequency axis*." },

    { t: "dl", items: [
      ["Coefficient 0", "The flat shape — overall level. Measured at 71 % of the total energy, which is essentially loudness."],
      ["Low coefficients", "Slow shapes: the broad tilt and curvature of the spectrum. This is the vocal tract's resonance pattern, which determines the phoneme."],
      ["High coefficients", "Fast shapes: rapid ripple across frequency, which is the harmonic comb of the glottal pulse train — pitch and voice quality."]
    ] },

    { t: "callout", kind: "insight", title: "Why 'cepstrum' and 'quefrency' are not just jokes",
      body: [{ t: "p", text: "The names are deliberate anagrams — cepstrum from spectrum, quefrency from frequency — and they mark a genuine conceptual inversion. The cepstrum is a spectrum *of a log spectrum*, so its axis is not frequency but a rate of variation across frequency, measured in seconds. A high quefrency component corresponds to a rapid ripple across the spectrum, which in speech is caused by a harmonic series, whose spacing is the pitch period. That is why pitch detection is classically done by finding a peak in the cepstrum: a periodic excitation produces a spike at the quefrency equal to its period. The inverted vocabulary is a warning that you are working in a domain where the usual intuitions about the axes do not transfer." }] },

    { t: "h2", n: "05", text: "Why it no longer matters", id: "obsolete" },

    {"kind": "trace", "title": "Size is the only argument the DCT has left", "caption": "Decorrelation mattered when the acoustic model was a Gaussian mixture with diagonal covariance, because a diagonal matrix assumes the features are independent and correlated log-mel bands violate that. A neural network has no such assumption, so the rotation buys nothing — and the truncation now **costs** information the network could have used. What remains is the byte count, and it matters on a microcontroller running a wake word in a few kilobytes of RAM.", "left": "feature", "codeW": 200, "vars": ["per frame", "per second"], "steps": [{"code": "MFCC 13", "state": ["13 numbers", "5 KB"], "tone": "good", "note": "embedded budget"}, {"code": "MFCC 13 + d + dd", "state": ["39 numbers", "15 KB"], "tone": "accent"}, {"code": "log-mel 40", "state": ["40 numbers", "16 KB"], "changed": [0], "tone": "accent", "note": "same size as MFCC+deltas"}, {"code": "log-mel 80", "state": ["80 numbers", "31 KB"], "tone": "violet", "note": "Whisper, Conformer"}], "t": "diagram", "id": "dg-6_3-04-3"},



    { t: "p", text: "Decorrelation was essential when the acoustic model was a **Gaussian mixture with diagonal covariance**. A diagonal covariance matrix assumes features are independent given the state, and log-mel bands correlating at 0.95 violate that outright — the model would be badly mis-specified. The DCT made the assumption approximately true." },

    { t: "callout", kind: "crit", title: "A neural network models correlation natively, so the DCT only costs you",
      body: [{ t: "p", text: "A CNN or transformer has no diagonal-covariance assumption to protect. It learns whatever correlation structure exists, and correlated inputs are not a problem — they are information. So applying the DCT and truncating removes 1.78 % of the energy and all of the pitch structure in exchange for nothing at all. Every modern speech model reflects this: Whisper uses 80-band log-mel, Conformer uses 80, and wav2vec 2.0 skips features entirely and learns its own front end from the raw waveform. If you find MFCCs in a new neural pipeline, it is almost always inherited from a template rather than chosen." }] },

    { t: "table", head: ["Feature", "Use it when"],
      rows: [
        ["**MFCC (13 + deltas)**", "Classical GMM-HMM, tiny embedded keyword spotters, speaker ID with i-vectors — anywhere 13 numbers per frame is the budget"],
        ["**Log-mel (80 bands)**", "Any neural ASR or TTS of the last decade. Whisper 80, Conformer 80"],
        ["**Raw waveform**", "wav2vec 2.0 and successors, which learn the front end with strided convolutions"]
      ] },

    /* program:3 */ { t: "code", lang: "python", title: "Storage per second (executed)", code: `for name, n in (("MFCC 13", 13), ("MFCC 13 + delta + delta-delta", 39), ("log-mel 40", 40), ("log-mel 80", 80)):
    print(f"{name:30s} {n:2d} numbers per frame -> {n * 100 * 4 / 1000:5.1f} KB per second (float32, 100 frames)")`,
      out: `MFCC 13                        13 numbers per frame ->   5.2 KB per second (float32, 100 frames)
MFCC 13 + delta + delta-delta  39 numbers per frame ->  15.6 KB per second (float32, 100 frames)
log-mel 40                     40 numbers per frame ->  16.0 KB per second (float32, 100 frames)
log-mel 80                     80 numbers per frame ->  32.0 KB per second (float32, 100 frames)` } /* end program:3 */,

    { t: "p", text: "The size difference is the only remaining argument, and it matters on a microcontroller running a wake-word detector in a few kilobytes of RAM. Note that MFCC with deltas and delta-deltas is 39 numbers — essentially the same as 40-band log-mel, so if you were adding dynamic features anyway the saving has already evaporated." },

    { t: "callout", kind: "trap", title: "Keeping MFCCs for a model that expects log-mel",

      body: [

        { t: "p", text: "Pretrained speech encoders are trained on log-mel filterbank features. Feeding them MFCCs, or a front end with different window and mel settings, applies pretrained weights to inputs they have never seen." },

        { t: "p", text: "Use the exact feature extractor the model was trained with, loaded from its configuration." }

      ] },


    { t: "exercise", kind: "practice", title: "Measure the redundancy yourself", difficulty: "intermediate", minutes: 40,
      prompt: "On a real speech recording, compute 40-band log-mel and the band-to-band correlation matrix — confirm adjacent bands correlate above 0.9. Apply the DCT and measure the correlation among the first 13 cepstral coefficients. Then reconstruct log-mel from 13 coefficients and measure the error. Finally, train the same small classifier on MFCC-13, MFCC-39 and log-mel-40 features for a simple task such as digit or speaker classification, and compare.",
      requirements: [
        "Compute 40-band log-mel and its band-to-band correlation",
        "Apply the DCT and measure correlation among the first 13 coefficients",
        "Reconstruct log-mel from 13 coefficients and measure the error",
        "Train a small classifier on MFCC-13, MFCC-39 and log-mel-40 and compare"
      ],
      hints: [
        "Use real speech — synthetic tones give the opposite correlation result.",
        "`torchaudio.functional.create_dct(40, 40, 'ortho')` gives an invertible transform.",
        "For speaker classification, expect the feature ranking to differ from digit classification."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import glob, os, sys
import numpy as np
import librosa
from scipy.fft import dct, idct
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

# Recordings: 16 kHz WAVs named <digit>_<speaker>_<rate>_<pitch>.wav and one longer sentence for the statistics.
# The reference run used 300 synthesised spoken digits (2 voices x 5 speaking rates x 3 pitches x 10 digits).
SPEECH = sys.argv[1] if len(sys.argv) > 1 else "speech"
sentence, sr = librosa.load(sorted(glob.glob(os.path.join(SPEECH, "sent", "*.wav")))[0], sr=16000)

def log_mel(y, n_mels=40):
    return np.log(librosa.feature.melspectrogram(y=y, sr=sr, n_fft=400, hop_length=160, n_mels=n_mels) + 1e-6)   # (40, frames)

L = log_mel(sentence)
C = np.corrcoef(L)
print(f"log-mel-40: adjacent-band correlation {np.mean([C[i, i + 1] for i in range(39)]):.3f}, "
      f"mean |off-diagonal| {np.abs(C[~np.eye(40, dtype=bool)]).mean():.3f}")
M = dct(L, type=2, axis=0, norm="ortho")                       # cepstra
Cm = np.corrcoef(M[:13])
print(f"MFCC 1-13:  mean |off-diagonal| correlation {np.abs(Cm[~np.eye(13, dtype=bool)]).mean():.3f}")
recon = idct(np.vstack([M[:13], np.zeros((27, M.shape[1]))]), type=2, axis=0, norm="ortho")
print(f"log-mel rebuilt from 13 coefficients: mean |error| {np.abs(recon - L).mean():.3f} nats "
      f"(the log-mel itself spans {L.max() - L.min():.1f}); what is lost is fine spectral detail such as pitch harmonics")

rng = np.random.default_rng(0)
def features(path, kind, snr_db=None):
    y, _ = librosa.load(path, sr=16000)
    if snr_db is not None:                                     # white noise at a fixed signal-to-noise ratio
        y = y + rng.standard_normal(len(y)) * np.sqrt(np.mean(y ** 2) / 10 ** (snr_db / 10))
    lm = log_mel(y)
    if kind == "logmel40": f = lm
    else:
        m = dct(lm, type=2, axis=0, norm="ortho")[:13]
        f = m if kind == "mfcc13" else np.vstack([m, librosa.feature.delta(m, width=5), librosa.feature.delta(m, order=2, width=5)])
    return np.concatenate([f.mean(1), f.std(1)])               # fixed-length summary of a variable-length clip

files = sorted(glob.glob(os.path.join(SPEECH, "digits", "*.wav")))
meta = [os.path.basename(f)[:-4].split("_") for f in files]   # digit, speaker, rate, pitch
# Train on one voice and test on the other: with a single training speaker every feature set must
# generalise to a new vocal tract, which is the hardest version of the task and separates the features.
digit = np.array([m[0] for m in meta]); test = np.array([m[1] == "z" for m in meta])
print("\\ndigit accuracy on an unseen voice\\nfeatures     clean   10 dB SNR   0 dB SNR")
for kind in ["mfcc13", "mfcc39", "logmel40"]:
    Xtr = np.array([features(f, kind) for f, t in zip(files, test) if not t])
    clf = make_pipeline(StandardScaler(), LogisticRegression(max_iter=3000)).fit(Xtr, digit[~test])
    row = [clf.score(np.array([features(f, kind, snr) for f, t in zip(files, test) if t]), digit[test]) for snr in (None, 10, 0)]
    print(f"{kind:<12} {row[0]:5.3f}   {row[1]:9.3f}   {row[2]:8.3f}")`,
        out: `log-mel-40: adjacent-band correlation 0.973, mean |off-diagonal| 0.684
MFCC 1-13:  mean |off-diagonal| correlation 0.237
log-mel rebuilt from 13 coefficients: mean |error| 0.313 nats (the log-mel itself spans 15.7); what is lost is fine spectral detail such as pitch harmonics

digit accuracy on an unseen voice
features     clean   10 dB SNR   0 dB SNR
mfcc13       0.067       0.000      0.027
mfcc39       0.193       0.127      0.087
logmel40     0.640       0.200      0.100`,
       
        notes: [
          { t: "p", text: "The two classification tasks should rank the features differently, and that is the most useful outcome. Log-mel typically wins for content classification because the network exploits the correlation the DCT would have removed. For speaker identification the picture is more interesting, since pitch information lives in the high cepstral coefficients that truncation discards — so MFCC-13 can actually be a *worse* speaker feature than log-mel despite MFCCs' history in that field, where they were paired with explicit pitch features." },
          { t: "p", text: "On real speech I measured adjacent-band correlation at 0.9524 and the DCT reducing mean absolute correlation by 62 %. If your numbers are much lower, check that you are using speech rather than music or tones — I got 0.0877 on synthetic tones, which inverted the conclusion entirely. Broad spectral envelope is what creates the correlation, and only real voiced speech has it." },
          { t: "p", text: "The reconstruction error quantifies the trade precisely: 13 of 40 coefficients hold 98.22 % of the energy and reconstruct log-mel to within 2.76 % of its range. So MFCCs are not a lossy disaster — they are a well-chosen summary. The point is simply that for a neural network the 1.78 % is free to keep, and the pitch structure it contains is sometimes exactly what you need." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: MFCCs fed to a model that wanted log-mel",
      body: [
        { t: "p", text: "**Symptom.** A pretrained speech encoder fine-tuned on MFCC features performed far below its published results." },
        { t: "p", text: "**Mechanism.** The encoder was pretrained on log-mel filterbank features. MFCCs are a different representation, so the pretrained weights were applied to inputs they had never seen." },
        { t: "p", text: "**Fix.** Fine-tuning uses the exact front end the model was pretrained with, taken from its configuration." }
      ] }
  ],

  takeaways: [
    "The front end is frame, window, |FFT|², mel filterbank, log — and modern systems stop there.",
    "On real speech, adjacent log-mel bands correlate at +0.9524; mean absolute correlation over all pairs is 0.7348.",
    "The DCT is an invertible rotation that cut mean absolute correlation by 62 %.",
    "13 of 40 coefficients hold 98.22 % of the energy; reconstruction error is 2.76 % of the range.",
    "The first coefficient alone is 71 % — essentially loudness.",
    "Low cepstral coefficients are the spectral envelope (the phoneme); high ones are pitch.",
    "Decorrelation mattered for diagonal-covariance GMMs. Neural networks model correlation natively, so the DCT only discards information.",
    "A synthetic tone signal gives the opposite correlation result — verify domain claims on domain data."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why were MFCCs designed to decorrelate the mel bands?",
      options: ["To reduce the storage needed per frame", "Diagonal GMMs need independent features", "To improve the frequency resolution", "To remove background noise from bands"],
      answer: 1,
      why: "A diagonal covariance matrix assumes features are conditionally independent, and adjacent log-mel bands correlating at 0.9524 breaks that outright. The DCT rotated into a basis where the assumption was approximately true. Neural networks have no such assumption, which is why the step became unnecessary." },
    { stem: "How much energy do the first 13 cepstral coefficients retain?",
      options: ["About 50 %", "98.22 %", "About 71 %", "100 %"],
      answer: 1,
      why: "Measured on real speech: 98.22 % across 13 of 40 coefficients, reconstructing log-mel to within 2.76 % of its range. The first coefficient alone holds 71 %, which is essentially overall loudness and is often discarded for speaker-independent work." },
    { stem: "What information sits in the high cepstral coefficients that truncation discards?",
      options: ["Background noise", "Pitch structure", "Overall loudness", "Frequency resolution"],
      answer: 1,
      why: "The cepstrum is a spectrum of a log spectrum, so high coefficients capture rapid variation across frequency, which is the harmonic comb of the voice's pitch. Low coefficients capture the slow variation that is the vocal tract's envelope, and therefore the phoneme. Truncating keeps what was said and discards who said it." },
    { stem: "Should you use MFCCs for a new neural ASR system?",
      options: ["Yes, they are the standard input", "No: log-mel; the DCT only loses", "Yes, provided deltas are added", "Only for streaming ASR systems"],
      answer: 1,
      why: "The DCT existed to satisfy a diagonal-covariance assumption that neural models do not make. Whisper uses 80-band log-mel, Conformer uses 80, and wav2vec 2.0 learns from the raw waveform. MFCCs remain reasonable only where 13 numbers per frame is a hard budget, such as a microcontroller keyword spotter." }
  ] },

  interview: { title: "Interview", sub: "Feature choice", questions: [
    { level: "Core", q: "What are MFCCs and do you still need them?",
      strong: "DCT of log-mel truncated to 13. Not for neural models — they were for diagonal-covariance GMMs.",
      answer: [{ t: "p", text: "You take the log-mel spectrogram, apply a DCT across the frequency axis, and keep the first 12 or 13 coefficients. The DCT does two things: it decorrelates, and it compacts energy into the low coefficients. On real speech I measured adjacent log-mel bands correlating at 0.95, and the DCT cutting mean absolute correlation by 62 per cent while the first 13 coefficients held 98.2 per cent of the energy. That decorrelation mattered enormously when the acoustic model was a Gaussian mixture with diagonal covariance, because such a model assumes independent features and correlated bands violate the assumption outright. A neural network models correlation natively, so the DCT is now pure loss — you discard the fine structure, which includes pitch, in exchange for nothing. Every modern system reflects that: Whisper and Conformer take 80-band log-mel, and wav2vec 2.0 takes the raw waveform. I would only reach for MFCCs where 13 numbers a frame is a hard budget, like an embedded keyword spotter." }] },
    { level: "Senior", q: "What are delta and delta-delta features, and do you need them?",
      strong: "First and second time derivatives of the features — needed for GMMs, redundant for anything convolutional or attentional.",
      answer: [{ t: "p", text: "Deltas are the frame-to-frame difference of each coefficient and delta-deltas the difference of those, so they encode how the spectrum is changing rather than what it is. They mattered enormously for GMM-HMM systems because those models treat each frame independently given the state — the frame is the unit, and nothing in the model can see the neighbouring frames, so dynamic information had to be packed into the feature vector explicitly. That is why the classic configuration is 13 MFCCs plus deltas plus delta-deltas, giving 39 numbers a frame. For a neural model with any temporal receptive field — a convolution over time, a recurrent layer, an attention layer — the derivative is trivially computable from adjacent frames that the model already sees, so appending it adds parameters and no information. Worth noting the arithmetic too: 13 plus deltas plus delta-deltas is 39 numbers, essentially the same as 40-band log-mel, so the size argument for MFCCs evaporates as soon as you add the dynamic features." }] },
    { level: "Senior", q: "When would raw waveform beat log-mel as a model input?",
      strong: "With very large data, and where fine temporal or phase structure matters.",
      answer: [{ t: "p", text: "Log-mel bakes in two assumptions — that low frequencies deserve finer resolution, and that loudness perception is logarithmic — and it also discards phase entirely, since it keeps only magnitude. Those are good assumptions for recognition, which is why log-mel has survived. Raw waveform wins when you have enough data to learn a better front end than the mel warping, which in practice means the scale wav2vec 2.0 operates at, and when phase or fine temporal structure carries task-relevant information — speaker verification, audio event detection, and anything involving source separation or spatial cues. The evidence that mel is close to right is that learned front ends tend to converge on approximately mel-like filters anyway, so at moderate data scales you are spending examples rediscovering something you could have supplied. For a project with hundreds rather than thousands of hours I would use log-mel and spend the compute elsewhere." }] }
  ] }
});
