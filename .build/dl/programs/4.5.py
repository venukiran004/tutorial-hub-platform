# %% 1 | The memory of a key-value cache (executed)
def kv_cache_mb(tokens, layers=12, width=768, bytes_each=2):
    return 2 * layers * tokens * width * bytes_each / 1e6        # 2: one key and one value per token
for T in (100, 1_000, 10_000):
    print(f"{T:>6,} tokens: {kv_cache_mb(T):7.1f} MB per sequence   (12 layers, width 768, fp16)")
