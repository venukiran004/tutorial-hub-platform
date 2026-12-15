# %% 1 | Frame arithmetic (executed)
import numpy as np, torch, torchaudio
sr, n_fft = 16_000, 512
win, hop = int(0.025 * sr), int(0.010 * sr)
print(f"25 ms window = {win} samples, 10 ms hop = {hop} samples -> {sr // hop} frames per second")
print(f"overlap = {win - hop} samples = {1000 * (win - hop) / sr:.0f} ms")
print(f"n_fft={n_fft} -> {n_fft // 2 + 1} bins, {sr / n_fft:.2f} Hz apart")

# %% 2 | Leakage with and without a window (executed)
t = np.arange(win) / sr
tone = np.sin(2 * np.pi * 1000.7 * t)                            # not a whole number of cycles in the frame
for name, w in (("no window", np.ones(win)), ("Hann     ", np.hanning(win))):
    power = np.abs(np.fft.rfft(tone * w, n_fft))**2; k = int(power.argmax())
    far = np.abs(np.arange(len(power)) - k) > 10
    print(f"{name}: peak at bin {k} ({k * sr / n_fft:.0f} Hz), energy more than 10 bins away {power[far].sum() / power.sum():.4%}")

# %% 3 | Window length trades time against frequency (executed)
for ms in (10, 25, 50, 100):
    print(f"{ms:3d} ms = {sr * ms // 1000:4d} samples -> frequency resolution {1000 / ms:6.2f} Hz, time resolution {ms:3d} ms")

# %% 4 | The mel formula (executed)
mel = lambda f: 2595 * np.log10(1 + f / 700)
for f in (100, 200, 400, 1000, 4000, 8000):
    print(f"mel({f:5d}) = {mel(f):8.2f}")

# %% 5 | Mel per hertz (executed)
for f in (100, 1000, 4000, 8000):
    print(f"{f:5d} Hz: mel/f = {mel(f) / f:.3f}")

# %% 6 | Forty triangles, narrow then wide (executed)
fb = torchaudio.functional.melscale_fbanks(257, 0.0, 8000.0, 40, sr)
hz = np.linspace(0, 8000, 257)
print("filterbank", tuple(fb.shape), "(frequency bins x mel filters)")
for k in (0, 1, 19, 38, 39):
    on = hz[fb[:, k].numpy() > 0]
    print(f"filter {k:2d}: non-zero from {on.min():7.1f} to {on.max():7.1f} Hz (width {on.max() - on.min():6.1f} Hz)")

# %% 7 | Turning the volume up shifts log-mel by a constant (executed)
torch.manual_seed(0)
wave = torch.randn(1, sr) * 0.1
power = torchaudio.transforms.MelSpectrogram(sr, n_fft=n_fft, win_length=win, hop_length=hop, n_mels=80)
for g in (2.0, 4.0, 10.0):
    shift = torch.log(power(wave * g)) - torch.log(power(wave))
    print(f"gain {g:4.1f}: mean log shift {shift.mean():.4f}, spread {shift.std():.1e}, ln(gain²) = {2 * np.log(g):.4f}")
