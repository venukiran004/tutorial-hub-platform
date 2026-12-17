# %% 0 | hidden
import math, torch, torch.nn as nn, torch.nn.functional as F
# %% use
sinusoidal positional encoding
# %% 1 | The first two positions (executed)
pe = sinusoidal(200, 512)
print("shape", tuple(pe.shape), f"  values from {pe.min():.4f} to {pe.max():.4f}")
for pos in (0, 1): print(f"position {pos}, first 8 dimensions:", [round(v, 4) for v in pe[pos, :8].tolist()])

# %% 2 | One wavelength per pair of dimensions (executed)
print("pair   frequency   wavelength in positions")
for i in (0, 1, 32, 64, 128, 255):
    w = 10000 ** (-2 * i / 512)
    print(f"{i:4d}   {w:.3e}   {2 * math.pi / w:12.2f}")

# %% 3 | Distinct, equally long, and less alike with distance (executed)
pe = sinusoidal(5000, 512); unit = F.normalize(pe[:200], dim=1)
cos = unit @ unit.T
print(f"highest cosine between two different positions: {(cos - 2 * torch.eye(200)).max():.4f}")
print(f"length of PE[10] {pe[10].norm():.4f}   of PE[4999] {pe[4999].norm():.4f}   sqrt(512 / 2) = {math.sqrt(256):.4f}")
for k in (1, 2, 5, 10, 20, 50, 100, 199): print(f"cos(PE[0], PE[{k}]) = {cos[0, k]:.4f}")

# %% 4 | Seven positions later is the same rotation everywhere (executed)
i, k = 20, 7
w = 10000 ** (-2 * i / 512)
R = torch.tensor([[math.cos(w * k), math.sin(w * k)], [-math.sin(w * k), math.cos(w * k)]])
for pos in (0, 10, 50):
    here, later = pe[pos, 2 * i:2 * i + 2], pe[pos + k, 2 * i:2 * i + 2]
    print(f"position {pos:2d} -> {pos + k}: actual ({later[0]:.4f}, {later[1]:.4f})   R @ PE[{pos}] = ({(R @ here)[0]:.4f}, {(R @ here)[1]:.4f})")

# %% 5 | How large is the token signal next to the position signal? (executed)
torch.manual_seed(0)
token = nn.Embedding(30000, 512).weight.detach()
rms = lambda t: t.pow(2).mean().sqrt().item()
print(f"token embedding RMS {rms(token):.4f}   position RMS {rms(pe):.4f}   ratio {rms(token) / rms(pe):.2f}")
scaled = token * math.sqrt(512)
print(f"after multiplying by sqrt(512) = {math.sqrt(512):.2f}: token RMS {rms(scaled):.2f}   ratio {rms(scaled) / rms(pe):.2f}")

# %% 6 | What BERT and GPT-2 learned (executed)
from transformers import AutoModel
bert, gpt2 = AutoModel.from_pretrained("bert-base-uncased"), AutoModel.from_pretrained("gpt2")
for name, tok, pos in (("bert-base-uncased", bert.embeddings.word_embeddings, bert.embeddings.position_embeddings), ("gpt2", gpt2.wte, gpt2.wpe)):
    t, p = tok.weight.std().item(), pos.weight.std().item()
    print(f"{name:18s} token std {t:.4f}   position std {p:.4f}   ratio {t / p:.2f}   table {tuple(pos.weight.shape)}")
