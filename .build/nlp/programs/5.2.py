# %% 1 | Generation with and without the cache (executed)
import math, time, torch, torch.nn.functional as F
from transformers import AutoModelForCausalLM, AutoTokenizer
tok, gpt2 = AutoTokenizer.from_pretrained("gpt2"), AutoModelForCausalLM.from_pretrained("gpt2").eval()
ids = tok("The history of natural language processing began", return_tensors="pt")
gpt2.generate(**ids, max_new_tokens=5, do_sample=False, pad_token_id=50256)               # warm up
for n in (20, 60, 200):
    seconds, texts = [], []
    for cache in (True, False):
        start = time.perf_counter()
        texts.append(gpt2.generate(**ids, max_new_tokens=n, min_new_tokens=n, do_sample=False, use_cache=cache, pad_token_id=50256).tolist())
        seconds.append(time.perf_counter() - start)
    print(f"{n:3d} new tokens: with cache {seconds[0]:5.2f} s   without {seconds[1]:5.2f} s   {seconds[1] / seconds[0]:.1f}x   same text: {texts[0] == texts[1]}")

# %% 2 | The formula for a 70B model (executed)
def cache_bytes(layers, seq, kv_heads, d_head=128, bytes_per=2, batch=1):
    return 2 * layers * seq * kv_heads * d_head * bytes_per * batch
print("80 layers, 64 heads of 128, 4,096 tokens, 2 bytes per number")
for name, kv in (("every head its own (MHA)", 64), ("8 groups (GQA, what Llama 2 70B uses)", 8), ("one shared (MQA)", 1)):
    print(f"{name:38s} {cache_bytes(80, 4096, kv):>14,} bytes = {cache_bytes(80, 4096, kv) / 1e9:5.2f} GB")

# %% 3 | The same model with 8 groups, by context and batch (executed)
print("tokens   " + "".join(f"batch {b:<6d}" for b in (1, 8, 32, 128)))
for seq in (2048, 8192, 32768, 131072):
    print(f"{seq:6d}" + "".join(f"{cache_bytes(80, seq, 8, batch=b) / 1e9:9.1f} GB" for b in (1, 8, 32, 128)))

# %% 4 | Fewer key and value heads (executed)
d, heads, d_head = 4096, 32, 128
for name, kv in (("MHA", 32), ("GQA, 8 groups", 8), ("GQA, 4 groups", 4), ("MQA", 1)):
    print(f"{name:14s} W_K and W_V: {2 * d * kv * d_head:>11,} parameters   cache per token and layer: {2 * kv * d_head * 2:>6,} bytes")

# %% use
online softmax attention
# %% after:online softmax attention | Compared with ordinary attention (executed)
torch.manual_seed(0)
q, K, V = torch.randn(64), torch.randn(100, 64), torch.randn(100, 64)
standard = (q @ K.T / math.sqrt(64)).softmax(-1) @ V
for block in (1, 8, 16, 64, 100):
    print(f"block of {block:3d}: largest difference {(online_softmax_attention(q, K, V, block) - standard).abs().max():.1e}")

# %% 5 | The running state, two keys at a time (executed)
K, V = K[:4], V[:4]
m, l, O = torch.tensor(-torch.inf), torch.tensor(0.0), torch.zeros(64)
for i in (0, 2):
    s = q @ K[i:i + 2].T / 8
    m_new = torch.maximum(m, s.max()); fix = torch.exp(m - m_new); p = torch.exp(s - m_new)
    l, O, m = fix * l + p.sum(), fix * O + p @ V[i:i + 2], m_new
    print(f"after keys {i} and {i + 1}: maximum {m:.4f}   denominator {l:.4f}   output so far {(O / l)[0]:.4f}")
print(f"ordinary attention over all four: {((q @ K.T / 8).softmax(-1) @ V)[0]:.4f}")
