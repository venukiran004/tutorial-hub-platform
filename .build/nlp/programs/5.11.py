# %% 0 | hidden
import torch
def causal_conv(x, K):
    n = len(x); f = torch.fft.rfft(x, 2 * n) * torch.fft.rfft(K, 2 * n)
    return torch.fft.irfft(f, 2 * n)[:n]
# %% use
the same system computed both ways
# %% after:the same system computed both ways | Both modes on the same 64 numbers (executed)
torch.manual_seed(0)
A, B, C = torch.rand(16) * 0.5 + 0.45, torch.randn(16), torch.randn(16)      # 16 state values, each decaying at its own rate
x = torch.randn(64)
one, two = recurrent(x, A, B, C), convolutional(x, A, B, C)
print("step by step ", [round(v, 4) for v in one[:5].tolist()])
print("as one filter", [round(v, 4) for v in two[:5].tolist()])
print(f"largest difference over 64 outputs: {(one - two).abs().max():.1e}")
print("the filter, every 8th value:", [round(((C * A ** j) * B).sum().item(), 3) for j in range(0, 64, 8)])

# %% 1 | How long a state remembers (executed)
import math
for a in (0.5, 0.9, 0.99, 0.999): print(f"A = {a:5.3f}: after 50 steps {a ** 50:.3f} is left; half is gone after {math.log(0.5) / math.log(a):5.1f} steps")

# %% 2 | A fixed state against a growing cache (executed)
state = 32 * 4096 * 16 * 2
print(f"state of a 32-layer state-space model: {state / 1e6:.1f} MB at any length")
for n in (2048, 8192, 32768, 131072, 1000000):
    cache = 2 * 32 * n * 4096 * 2; print(f"KV cache at {n:>9,} tokens: {cache / 1e9:7.2f} GB = {cache / state:>9,.0f} x the state")

# %% use
A selective scan, implemented
# %% after:A selective scan, implemented | The same tokens with a small and a large step (executed)
A = -torch.arange(1., 17)                                              # negative, so every state value decays
x = torch.randn(12)
B_t, C_t = torch.randn(12, 16), torch.randn(12, 16)
gate = torch.nn.functional.softplus(x * 1.5 - 3)                     # the step size is computed from the token itself
y = selective_scan(x, A, B_t, C_t, gate)
for k in (gate.argmin().item(), gate.argmax().item()):
    print(f"token {k:2d}: step {gate[k]:.4f}, so the first state value keeps {math.exp(gate[k] * A[0]):.4f} of its past")
print("outputs:", tuple(y.shape))
