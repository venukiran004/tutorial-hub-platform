# %% 1 | One set of weights, three sequence lengths (executed)
import torch, torch.nn as nn
rnn = nn.RNN(input_size=4, hidden_size=6, batch_first=True)
count = sum(p.numel() for p in rnn.parameters())                 # 6*4 + 6*6 + 6 + 6
for T in (5, 50, 500):
    out, h_n = rnn(torch.randn(1, T, 4))
    print(f"T={T:3d}: output {tuple(out.shape)}, final state {tuple(h_n.shape)}, parameters {count}")

# %% 2 | How much history six numbers have to hold (executed)
for T in (10, 100, 1000):
    out, h_n = rnn(torch.randn(1, T, 4))
    print(f"T={T:4d}: {T * 4:4d} input values -> {h_n.numel()} hidden values ({T * 4 / h_n.numel():.0f}:1)")
