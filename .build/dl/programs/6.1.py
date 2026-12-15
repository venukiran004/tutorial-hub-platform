# %% 1 | Raw audio against its features, per minute (executed)
rate, bits = 16_000, 16
print(f"{rate:,} samples/s x {bits} bits = {rate * bits:,} bit/s = {rate * bits / 8 / 1000:.0f} KB/s")
print(f"one minute of raw PCM            : {rate * bits / 8 * 60 / 1e6:.2f} MB")
frames = 60 * 100                                                # 100 frames per second
print(f"one minute of 80-band log-mel    : {frames:,} frames x 80 x 4 bytes = {frames * 80 * 4 / 1e6:.2f} MB")
