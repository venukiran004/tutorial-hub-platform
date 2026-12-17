# %% 1 | Raw samples, if each one were a token (executed)
for name, seconds in (("1 second", 1), ("10 seconds", 10), ("30 seconds", 30), ("10 minutes", 600)):
    n = 16_000 * seconds                           # speech models use 16,000 samples per second
    print(f"{name:10}  {n:10,} samples   {n * n:8.2e} attention scores per head and layer")

# %% 2 | The same audio as a spectrogram (executed)
import numpy as np
from transformers import WhisperFeatureExtractor
extract = WhisperFeatureExtractor.from_pretrained("openai/whisper-tiny")
t = np.arange(16_000 * 10) / 16_000                # ten seconds of a tone that rises from 200 Hz to 2,000 Hz
wave = np.sin(2 * np.pi * (200 * t + 90 * t ** 2)).astype("float32")
mel = extract(wave, sampling_rate=16_000, return_tensors="np")["input_features"][0]
print("10 seconds of audio:", wave.shape, "samples")
print("spectrogram:", mel.shape, "= (mel bands, frames); Whisper pads every clip to 30 seconds")
print("loudest band at 1, 3, 5, 7 and 9 seconds:", [int(mel[:, s * 100].argmax()) for s in (1, 3, 5, 7, 9)])

# %% 3 | Choosing the step between frames (executed)
for hop in (80, 160, 320, 1600):
    print(f"step {hop:4} samples = {1000 * hop / 16_000:5.0f} ms: {30 * 16_000 // hop:5,} frames for 30 seconds")

# %% 4 | Inside Whisper tiny (executed)
from transformers import WhisperForConditionalGeneration
whisper = WhisperForConditionalGeneration.from_pretrained("openai/whisper-tiny").eval(); c = whisper.config
count = lambda m: sum(p.numel() for p in m.parameters())
print(f"{count(whisper):,} parameters: encoder {count(whisper.model.encoder):,}, decoder {count(whisper.model.decoder):,}")
print(f"{c.encoder_layers} encoder layers, {c.decoder_layers} decoder layers, width {c.d_model}, {c.encoder_attention_heads} heads")
print(f"{c.num_mel_bins} mel bands, {c.max_source_positions} encoder positions (a convolution halves 3,000 frames), vocabulary {c.vocab_size:,}")

# %% 5 | Video tokens grow quickly (executed)
for seconds, fps in ((1, 8), (5, 8), (10, 24), (60, 24)):
    n = seconds * fps * 256                        # 256 visual tokens per frame
    print(f"{seconds:2} s at {fps:2} frames per second: {seconds * fps:5,} frames, {n:7,} tokens, {n * n:.2e} attention scores")

# %% 6 | Joint attention against space, then time (executed)
frames, patches = 16, 196
joint = (frames * patches) ** 2
split = frames * patches ** 2 + patches * frames ** 2
print(f"joint: {joint:,} scores   space then time: {split:,}   {joint / split:.1f}x fewer")

# %% out:Both directions: text to speech, and back again
