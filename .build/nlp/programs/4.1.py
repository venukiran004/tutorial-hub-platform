# %% after:LSTM against attention, same width | LSTM against attention, timed on a CPU (executed)
import time, statistics, torch, torch.nn as nn
def bench(run, repeats=15):
    run(); times = []
    for _ in range(repeats):
        start = time.perf_counter(); run(); times.append((time.perf_counter() - start) * 1000)
    return statistics.median(times)
D, B = 256, 16
rnn  = nn.LSTM(D, D, batch_first=True).eval()
attn = nn.MultiheadAttention(D, 8, batch_first=True).eval()
print("tokens   LSTM ms   attention ms   LSTM / attention")
for T in (32, 64, 128, 256, 512, 1024):
    x = torch.randn(B, T, D)
    with torch.no_grad():
        r = bench(lambda: rnn(x)); a = bench(lambda: attn(x, x, x, need_weights=False))
    print(f"{T:6d}   {r:7.2f}   {a:12.2f}   {r / a:15.2f}")

# %% 1 | How far a gradient travels, and what is left of it (executed)
torch.manual_seed(0)
cell = nn.LSTM(64, 64, batch_first=True); layer = nn.MultiheadAttention(64, 4, batch_first=True)
print("tokens   LSTM steps   attention steps   gradient, LSTM   gradient, attention")
for T in (10, 100, 512):
    norms = []
    for model in (lambda x: cell(x)[0], lambda x: layer(x, x, x)[0]):
        x = torch.randn(1, T, 64, requires_grad=True)
        model(x)[0, -1].sum().backward()
        norms.append(x.grad[0, 0].norm().item())          # how much the last output depends on the first input
    print(f"{T:6d}   {T - 1:10d}   {1:15d}   {norms[0]:14.1e}   {norms[1]:19.1e}")

# %% 2 | The configuration PyTorch still uses as its default (executed)
model = nn.Transformer()
enc = model.encoder.layers[0]
print("d_model", model.d_model, "  heads", model.nhead, "  d_ff", enc.linear1.out_features)
print("encoder layers", len(model.encoder.layers), "  decoder layers", len(model.decoder.layers))
print("d_k = d_model / heads =", model.d_model // model.nhead)

# %% 3 | Parameters of one encoder block, by part (executed)
count = lambda *mods: sum(p.numel() for m in mods for p in m.parameters())
attention, ffn = count(enc.self_attn), count(enc.linear1, enc.linear2)
print(f"attention, four 512 x 512 projections: {attention:,}")
print(f"feed-forward, 512 -> 2048 -> 512     : {ffn:,}   ({ffn / attention:.2f}x attention)")
print(f"two LayerNorms                       : {count(enc.norm1, enc.norm2):,}")
