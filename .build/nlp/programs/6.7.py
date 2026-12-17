# %% 0 | hidden
import torch, torch.nn as nn, torch.nn.functional as F, math
# %% 1 | The model of lessons 6.5 and 6.6 as a PyTorch module, trained on one sentence (executed)
class Attention(nn.Module):
    def __init__(self, d):
        super().__init__()
        self.q, self.k, self.v, self.o = (nn.Linear(d, d, bias=False) for _ in range(4))
    def forward(self, x, context, causal=False):
        s = self.q(x) @ self.k(context).transpose(-2, -1) / math.sqrt(x.size(-1))
        if causal: s = s.masked_fill(torch.ones_like(s).triu(1).bool(), -torch.inf)
        a = s.softmax(-1)
        return self.o(a @ self.v(context)), a
class Translator(nn.Module):
    def __init__(self, n_source, n_target, d=16):
        super().__init__()
        self.src, self.tgt = nn.Embedding(n_source, d), nn.Embedding(n_target, d)
        self.enc, self.own, self.cross = Attention(d), Attention(d), Attention(d)
        self.ffn1, self.ffn2 = (nn.Sequential(nn.Linear(d, 4 * d), nn.ReLU(), nn.Linear(4 * d, d)) for _ in range(2))
        self.norms = nn.ModuleList(nn.LayerNorm(d) for _ in range(5)); self.out = nn.Linear(d, n_target)
        p, i = torch.arange(20.)[:, None], torch.arange(0, d, 2)
        self.register_buffer("pe", torch.stack([torch.sin(p / 10000 ** (i / d)), torch.cos(p / 10000 ** (i / d))], -1).flatten(1))
    def encode(self, s):
        x = self.src(s) + self.pe[:s.size(1)]
        x = self.norms[0](x + self.enc(x, x)[0]); return self.norms[1](x + self.ffn1(x))
    def decode(self, t, memory):
        y = self.tgt(t) + self.pe[:t.size(1)]
        y = self.norms[2](y + self.own(y, y, causal=True)[0])
        c, a = self.cross(y, memory); y = self.norms[3](y + c)
        return self.out(self.norms[4](y + self.ffn2(y))), a
pairs = [("I love AI", "ich liebe KI"), ("I love tea", "ich liebe Tee"), ("you love AI", "du liebst KI"), ("you love tea", "du liebst Tee"),
         ("I drink tea", "ich trinke Tee"), ("you drink tea", "du trinkst Tee"), ("you drink coffee", "du trinkst Kaffee"), ("I drink coffee", "ich trinke Kaffee")]
S = sorted({w for s, _ in pairs for w in s.split()}); T = ["<bos>", "<eos>"] + sorted({w for _, t in pairs for w in t.split()})
src = torch.tensor([[S.index(w) for w in s.split()] for s, _ in pairs])
tgt = torch.tensor([[0] + [T.index(w) for w in t.split()] + [1] for _, t in pairs])
def translate(model, s, cap=6):
    memory = model.encode(s[None]); out = [0]                         # the encoder runs once
    while len(out) <= cap and out[-1] != 1: out.append(model.decode(torch.tensor([out]), memory)[0][0, -1].argmax().item())
    return " ".join(T[i] for i in out[1:])
torch.manual_seed(1)
model = Translator(len(S), len(T))
print("untrained:", translate(model, src[0]))
opt = torch.optim.Adam(model.parameters(), lr=3e-3)
for step in range(301):
    loss = F.cross_entropy(model.decode(tgt[:, :-1], model.encode(src))[0].flatten(0, 1), tgt[:, 1:].flatten())
    if step in (0, 100, 300): print(f"step {step:3d}  loss {loss.item():.4f}   {translate(model, src[0])}")
    opt.zero_grad(); loss.backward(); opt.step()

# %% 2 | How often does an untrained model stop? (executed)
stopped, stuck = 0, 0
for seed in range(200):
    torch.manual_seed(seed); out = translate(Translator(len(S), len(T)), src[0], cap=20).split()
    stopped += out[-1] == "<eos>"; stuck += len(set(out[-5:])) == 1 and out[-1] != "<eos>"
print(f"200 untrained models, at most 20 words each: {stopped} produced <eos>, {stuck} ended by repeating one word")
print("one of them:", " ".join(out[:8]), "...")

# %% 3 | Where the trained decoder looks, and how often each half runs (executed)
calls = {"encoder": 0, "decoder": 0}
model.norms[1].register_forward_hook(lambda *a: calls.__setitem__("encoder", calls["encoder"] + 1))
model.norms[4].register_forward_hook(lambda *a: calls.__setitem__("decoder", calls["decoder"] + 1))
print(translate(model, src[0]), "  passes:", calls)
_, a = model.decode(tgt[:1, :-1], model.encode(src[:1]))
print("writing      " + "  ".join(f"{w:>5s}" for w in pairs[0][0].split()))
for i, w in enumerate(tgt[0, 1:].tolist()): print(f"{T[w]:10s}  " + "  ".join(f"{v:5.2f}" for v in a[0, i].tolist()))
