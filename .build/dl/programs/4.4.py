# %% 1 | Where one block keeps its parameters (executed)
import torch, torch.nn as nn
layer = nn.TransformerEncoderLayer(512, 8, 2048, batch_first=True, norm_first=True)
total = sum(p.numel() for p in layer.parameters())
for name, m in layer.named_children():
    n = sum(p.numel() for p in m.parameters())
    if n: print(f"{name:10s} {n:>9,}  ({n / total:.1%})")
print(f"{'total':10s} {total:>9,}")

# %% 2 | Six post-norm blocks: the scale never drifts (executed)
torch.manual_seed(0)
blocks = [nn.TransformerEncoderLayer(512, 8, 2048, batch_first=True, dropout=0.0) for _ in range(6)]
x = torch.randn(4, 32, 512) * 3 + 1
with torch.no_grad():
    for i, b in enumerate(blocks, 1):
        x = b(x)
        if i in (1, 3, 6):
            print(f"after block {i}: mean {x.mean():+.4f}, std {x.std():.4f}, largest |x| {x.abs().max():.2f}")
