# %% 0 | hidden
import math, time, torch, torch.nn as nn, torch.nn.functional as F
# %% use
attention with a fused QKV projection
The block and the model
# %% 1 | Does it match GPT-2? (executed)
from transformers import GPT2Config, GPT2LMHeadModel
count = lambda m: sum(p.numel() for p in m.parameters())
with torch.device("meta"): mine, real = GPTModel(50257), GPT2LMHeadModel(GPT2Config())
print(f"GPTModel(50257)             {count(mine):,}")
print(f"transformers' GPT-2         {count(real):,}")
print(f"without sharing the weights {count(mine) + mine.head.weight.numel():,}")

# %% 2 | A slice cannot be viewed flat (executed)
seq = torch.randint(0, 12, (4, 17))
targets = seq[:, 1:]
try: targets.view(-1)
except RuntimeError as e: print("view:", str(e).split(". ")[0])
print("reshape:", tuple(targets.reshape(-1).shape), "  contiguous:", targets.is_contiguous())

# %% 3 | Fifty candidates from a vocabulary of twelve (executed)
logits = torch.randn(1, 12)
try: torch.topk(logits, 50)
except RuntimeError as e: print("topk(50):", str(e).split("\n")[0])
print("topk(min(50, 12)):", tuple(torch.topk(logits, min(50, logits.size(-1))).values.shape))

# %% 4 | Teach it to reverse eight digits (executed)
torch.manual_seed(0)
L, SEP, VOCAB = 8, 10, 12
def make(n):
    d = torch.randint(0, 10, (n, L))
    return torch.cat([d, torch.full((n, 1), SEP), d.flip(1)], 1)                       # 8 digits, a separator, the digits reversed
model = GPTModel(VOCAB, d_model=64, n_heads=4, n_layers=3, d_ff=256, max_len=32, dropout=0.0)
print(f"{count(model):,} parameters")
opt = torch.optim.AdamW(model.parameters(), lr=1e-3); start = time.time()
for step in range(1, 1201):
    seq = make(128)
    _, loss = model(seq[:, :-1], seq[:, 1:])
    opt.zero_grad(); loss.backward(); opt.step()
    if step in (1, 200, 400, 800, 1200): print(f"step {step:4d}  loss {loss.item():.4f}")
print(f"{time.time() - start:.0f} seconds on a CPU")
print(f"7 of the 16 targets are random digits: the best possible loss is 7 x ln(10) / 16 = {7 * math.log(10) / 16:.4f}")

# %% 5 | Greedy generation on new sequences (executed)
@torch.no_grad()
def write(model, idx, n):
    for _ in range(n): idx = torch.cat([idx, model(idx)[0][:, -1].argmax(-1, keepdim=True)], 1)
    return idx
model.eval(); torch.manual_seed(1); test = make(500)
out = write(model, test[:, :L + 1], L)
print(f"whole answer correct: {(out == test).all(1).sum().item()} of {len(test)}")
print("input ", test[0, :L].tolist()); print("target", test[0, L + 1:].tolist()); print("output", out[0, L + 1:].tolist())

# %% 6 | Where each head looks when it writes the first answer digit (executed)
weights = []
hook = model.blocks[-1].attn.dropout.register_forward_hook(lambda m, i, o: weights.append(o))
with torch.no_grad(): model(test[:, :-1])
hook.remove()
row = weights[0][:, :, L, :L + 1].mean(0)                    # position 8 (the separator) predicts the first answer digit, which is input digit 7
for h, r in enumerate(row): print(f"last layer, head {h}: " + "  ".join(f"{v:.2f}" for v in r))
print(" " * 20 + "  ".join(f"{i:4d}" for i in range(L)) + "   sep")

# %% 7 | Sampling settings on a task with one right answer (executed)
def sample(model, idx, n, temperature, top_k):
    for _ in range(n):
        logits = model(idx)[0][:, -1] / temperature
        v = logits.topk(min(top_k, VOCAB)).values[:, [-1]]
        idx = torch.cat([idx, torch.multinomial(logits.masked_fill(logits < v, -torch.inf).softmax(-1), 1)], 1)
    return idx
with torch.no_grad():
    for T, k in ((1.0, 1), (1.0, 5), (0.5, 50), (2.0, 10), (4.0, 10)):
        right = (sample(model, test[:, :L + 1], L, T, k) == test).all(1).float().mean()
        print(f"temperature {T}, top-k {k:2d}: {right:.1%} of 500 answers correct")
