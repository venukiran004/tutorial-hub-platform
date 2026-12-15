# %% 1 | Correlation before and after the DCT, on recorded speech (executed)
import numpy as np, soundfile as sf, torch, torchaudio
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
    a, b = corr(x); print(f"{name}: mean correlation of neighbours {a:+.4f}, mean |correlation| over all pairs {b:.4f}")

# %% 2 | How much the first coefficients hold (executed)
energy = (M**2).sum(1) / (M**2).sum()
for k in (1, 2, 5, 13, 20, 40):
    print(f"first {k:2d} coefficients: {energy[:k].sum():7.2%} of the energy")
cut = M.copy(); cut[13:] = 0
err = np.abs(D @ cut - L).mean()
print(f"log-mel rebuilt from 13: mean |error| {err:.4f} on a range of {np.ptp(L):.2f} = {err / np.ptp(L):.2%}")

# %% 3 | Storage per second (executed)
for name, n in (("MFCC 13", 13), ("MFCC 13 + delta + delta-delta", 39), ("log-mel 40", 40), ("log-mel 80", 80)):
    print(f"{name:30s} {n:2d} numbers per frame -> {n * 100 * 4 / 1000:5.1f} KB per second (float32, 100 frames)")
