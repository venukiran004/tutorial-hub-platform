# %% 1 | The same parameters, however many heads (executed)
import math, torch, torch.nn as nn
for h in (1, 8, 16):
    m = nn.MultiheadAttention(512, h, bias=False)
    print(f"{h:2d} heads, d_k={512 // h:3d}: {sum(p.numel() for p in m.parameters()):,} parameters")

# %% 2 | The encoding matrix, measured (executed)
def positional_encoding(max_len, d_model):
    pos, i = torch.arange(max_len)[:, None].float(), torch.arange(0, d_model, 2).float()
    div, pe = torch.exp(-math.log(10000.0) * i / d_model), torch.zeros(max_len, d_model)
    pe[:, 0::2], pe[:, 1::2] = torch.sin(pos * div), torch.cos(pos * div)
    return pe
pe = positional_encoding(64, 32); n = pe.norm(dim=1)
print(f"shape {tuple(pe.shape)}, {len(pe.unique(dim=0))} distinct rows, every row has length {n.min():.4f} to {n.max():.4f}")
for k in (1, 2, 8, 16, 32):
    print(f"positions 0 and {k:2d}: cosine {pe[0] @ pe[k] / n[0] / n[k]:+.4f}")
