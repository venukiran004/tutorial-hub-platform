# %% 1 | Parameters of each family at input 128, hidden 256 (executed)
import torch.nn as nn
count = lambda m: sum(p.numel() for p in m.parameters())
d, h = 128, 256
for name, m in (("RNN", nn.RNN(d, h)), ("GRU", nn.GRU(d, h)), ("LSTM", nn.LSTM(d, h)),
                ("Transformer layer, width 256", nn.TransformerEncoderLayer(256, 8, 1024))):
    print(f"{name:29s} {count(m):>9,}")
print(f"LSTM by formula, 4h(h+d)      {4 * h * (h + d):>9,}")
