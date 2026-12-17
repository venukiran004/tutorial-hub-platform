# %% 0 | hidden
import math, torch, torch.nn as nn, torch.nn.functional as F
class MultiHeadAttention(nn.Module):
    def __init__(self, d_model, n_heads, dropout=0.1):
        super().__init__()
        self.d_k, self.n_heads = d_model // n_heads, n_heads
        self.W_Q, self.W_K, self.W_V, self.W_O = (nn.Linear(d_model, d_model) for _ in range(4))
        self.dropout = nn.Dropout(dropout)
    def forward(self, Q, K, V, mask=None):
        B = Q.size(0)
        Q, K, V = (w(t).view(B, -1, self.n_heads, self.d_k).transpose(1, 2) for w, t in ((self.W_Q, Q), (self.W_K, K), (self.W_V, V)))
        scores = Q @ K.transpose(-2, -1) / math.sqrt(self.d_k)
        if mask is not None: scores = scores.masked_fill(mask == 0, float('-inf'))
        weights = self.dropout(scores.softmax(-1))
        return self.W_O((weights @ V).transpose(1, 2).reshape(B, -1, self.n_heads * self.d_k)), weights
# %% use
the EncoderBlock
Three sublayers instead of two
# %% 1 | Two blocks, two sequence lengths (executed, with MultiHeadAttention from lesson 4.4)
torch.manual_seed(0)
encoder, decoder = EncoderBlock(512, 8, 2048).eval(), DecoderBlock(512, 8, 2048).eval()
source, target = torch.randn(2, 12, 512), torch.randn(2, 7, 512)
memory = encoder(source)
causal = torch.tril(torch.ones(7, 7))
print("encoder:", tuple(source.shape), "->", tuple(memory.shape))
print("decoder:", tuple(target.shape), "with encoder output", tuple(memory.shape), "->", tuple(decoder(target, memory, tgt_mask=causal).shape))

# %% 2 | Parameters by part (executed)
count = lambda *mods: sum(p.numel() for m in mods for p in m.parameters())
total = count(encoder)
for name, n in (("attention", count(encoder.attention)), ("feed-forward", count(encoder.ffn)), ("LayerNorms", count(encoder.norm1, encoder.norm2))):
    print(f"{name:13s} {n:>9,}   {n / total:6.2%}")
print(f"encoder block {total:,}   decoder block {count(decoder):,} ({count(decoder) / total:.2f}x)")
print(f"the difference is the cross-attention and its norm: {count(decoder.cross_attn, decoder.norm3):,}")

# %% 3 | The residual stream through 12 untrained blocks (executed)
torch.manual_seed(0)
blocks = nn.ModuleList(EncoderBlock(512, 8, 2048) for _ in range(12)).eval()
rms = lambda t: t.pow(2).mean().sqrt().item()
x = torch.randn(2, 64, 512); start = rms(x); print(f"input     RMS {start:.4f}")
with torch.no_grad():
    for i, block in enumerate(blocks, 1):
        new = block(x); added = rms(new - x) / rms(x); x = new
        if i in (1, 4, 7, 10, 12): print(f"block {i:2d}  RMS {rms(x):.4f}   {rms(x) / start:.2f}x the input   this block added {added:.3f} of the stream")

# %% 4 | A square map and a rectangular one (executed)
h = decoder.norm1(target)
own = decoder.self_attn(h, h, h, causal)[1]
cross = decoder.cross_attn(h, memory, memory)[1]
print("self-attention ", tuple(own.shape), "  largest weight on a later position:", own.triu(1).max().item())
print("cross-attention", tuple(cross.shape), "  row sums over the 12 source positions:", [round(v, 4) for v in cross[0, 0].sum(-1).tolist()])
