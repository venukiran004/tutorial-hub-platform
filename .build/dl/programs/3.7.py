# %% 1 | One context vector, however long the source (executed)
import torch, torch.nn as nn
torch.manual_seed(0)
encoder = nn.GRU(32, 256, batch_first=True)
for T in (5, 30, 100):
    states, context = encoder(torch.randn(1, T, 32))
    print(f"source of {T:3d} tokens: {states.shape[1]:3d} encoder states -> one context of {context.numel()} numbers")

# %% 2 | What each regime feeds the decoder (executed; the decoder is untrained)
V = 12
emb, dec, head = nn.Embedding(V, 32), nn.GRUCell(32, 256), nn.Linear(256, V)
target, h, inp, fed = [3, 5, 7, 2, 9, 4], context[0], torch.tensor([0]), []
for _ in target:
    fed.append(inp.item())
    h = dec(emb(inp), h)
    inp = head(h).argmax(1)                                      # its own guess becomes the next input
print("target sequence                  :", target)
print("teacher forcing feeds the decoder:", [0] + target[:-1])
print("free running feeds the decoder   :", fed)
