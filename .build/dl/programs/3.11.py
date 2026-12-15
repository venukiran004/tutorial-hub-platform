# %% 1 | What padding does to the loss (executed)
import torch, torch.nn.functional as F
torch.manual_seed(0)
lengths, V = torch.tensor([5, 3, 2]), 7
targets = torch.randint(1, V, (3, 5))
targets[torch.arange(5)[None] >= lengths[:, None]] = 0           # 0 is the padding token
logits = torch.randn(3, 5, V)
flat = logits.reshape(-1, V), targets.reshape(-1)
pad = (targets == 0).float().mean()
print(f"loss over all {targets.numel()} positions     : {F.cross_entropy(*flat):.4f}")
print(f"loss over the {int((targets != 0).sum())} real positions : {F.cross_entropy(*flat, ignore_index=0):.4f}")
print(f"share of positions that are padding: {pad:.0%}")
