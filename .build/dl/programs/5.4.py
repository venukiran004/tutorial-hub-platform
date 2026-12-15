# %% 1 | 4(H(H + D) + H), counted (executed)
import torch.nn as nn
H, D = 128, 64
print(f"formula {4 * (H*(H + D) + H):,}   PyTorch {sum(p.numel() for p in nn.LSTM(D, H).parameters()):,}   (second bias vectors add {4 * H})")
