# %% hidden | hidden
import math, time, warnings, torch, torch.nn as nn, torch.nn.functional as F
warnings.filterwarnings("ignore")
PAD, SOS, EOS, V = 0, 1, 2, 20
# %% use | hidden
The whole thing
Greedy decoding
# %% after:Shift the target, mask the loss | The data, the positional encoding and the training loop (executed)
import math, time, torch, torch.nn as nn, torch.nn.functional as F
PAD, SOS, EOS, V = 0, 1, 2, 20                                   # tokens 3 to 19 are content
class PositionalEncoding(nn.Module):
    def __init__(self, d, max_len=64):
        super().__init__()
        pos, div = torch.arange(max_len)[:, None], torch.exp(-math.log(10000.0) * torch.arange(0, d, 2) / d)
        pe = torch.zeros(max_len, d); pe[:, 0::2], pe[:, 1::2] = torch.sin(pos * div), torch.cos(pos * div)
        self.register_buffer("pe", pe)                           # moves with the model, never trained
    def forward(self, x): return x + self.pe[:x.size(1)]
def batch(n):                                                    # reverse a random sequence of 4 to 9 tokens
    src, tgt = torch.zeros(n, 10, dtype=torch.long), torch.zeros(n, 12, dtype=torch.long)
    for k in range(n):
        s = torch.randint(3, V, (torch.randint(4, 10, ()).item(),)); L = len(s)
        src[k, :L] = s; src[k, L] = EOS
        tgt[k, 0] = SOS; tgt[k, 1:L + 1] = s.flip(0); tgt[k, L + 1] = EOS
    return src, tgt
torch.manual_seed(0)
model = Model(); opt = torch.optim.Adam(model.parameters(), lr=5e-4); start = time.perf_counter()
for step in range(3000):
    src, tgt = batch(64)
    loss = F.cross_entropy(model(src, tgt[:, :-1]).reshape(-1, V), tgt[:, 1:].reshape(-1), ignore_index=PAD)
    opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step()
    if step % 500 == 0 or step == 2999: print(f"step {step:4d}: loss {loss.item():.4f}")
print(f"trained in {time.perf_counter() - start:.0f} s on a CPU")

# %% after:Greedy decoding | Exact match on 500 unseen sequences (executed)
src, tgt = batch(500); pred = greedy(src)
def tokens(row):                                                 # cut at the first EOS, drop the markers
    r = row.tolist(); r = r[:r.index(EOS)] if EOS in r else r
    return [t for t in r if t > EOS]
ok = [tokens(p) == tokens(t) for p, t in zip(pred, tgt)]
print(f"exact match: {sum(ok) / 500:.1%}")
for k in range(3):
    print(f"source {tokens(src[k])} -> predicted {tokens(pred[k])}  correct={ok[k]}")

# %% 1 | The last decoder layer's cross-attention, averaged over heads (executed)
s, t = torch.tensor([[5, 9, 3, 14, 7, 11, EOS]]), torch.tensor([[SOS, 11, 7, 14, 3, 9, 5]])
attn, seen = model.tr.decoder.layers[-1].multihead_attn, {}
hook = attn.register_forward_pre_hook(lambda m, args: seen.update(q=args[0], k=args[1]))
with torch.no_grad():
    model(s, t); hook.remove()
    weights = attn(seen["q"], seen["k"], seen["k"], need_weights=True)[1][0]   # ask again, keeping the weights
print("cross-attention", tuple(weights.shape), "(target positions x source positions)")
print("most attended source position, for each target position:", weights.argmax(1).tolist())
print("its weight                                              :", [round(v, 2) for v in weights.max(1).values.tolist()])
