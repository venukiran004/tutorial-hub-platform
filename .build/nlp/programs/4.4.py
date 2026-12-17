# %% 0 | hidden
import math, torch, torch.nn as nn, torch.nn.functional as F
# %% use
the MultiHeadAttention
# %% after:the MultiHeadAttention | Shapes and parameters (executed)
torch.manual_seed(0)
mha = MultiHeadAttention(512, 8).eval()
x = torch.randn(2, 10, 512)
out, weights = mha(x, x, x)
print("input ", tuple(x.shape), "  output ", tuple(out.shape), "  weights", tuple(weights.shape))
print("every row of weights sums to 1:", torch.allclose(weights.sum(-1), torch.ones(2, 8, 10)))
print(f"parameters {sum(p.numel() for p in mha.parameters()):,} = 4 x 512 x 512 weights + 4 x 512 biases")

# %% 1 | The same layer cut into 1 to 64 heads (executed)
for h in (1, 2, 4, 8, 16, 64):
    layer = MultiHeadAttention(512, h)
    print(f"{h:2d} heads of {layer.d_k:3d} dimensions: {sum(p.numel() for p in layer.parameters()):,} parameters")

# %% 2 | What BERT's fourth layer looks at (executed)
from transformers import AutoModel, AutoTokenizer
tok = AutoTokenizer.from_pretrained("bert-base-uncased")
bert = AutoModel.from_pretrained("bert-base-uncased", attn_implementation="eager").eval()
batch = tok("The cat that the dog chased sat on the mat quietly.", return_tensors="pt")
toks = tok.convert_ids_to_tokens(batch["input_ids"][0]); n = len(toks)
with torch.no_grad():
    A = torch.stack(bert(**batch, output_attentions=True).attentions)[:, 0]          # (layer, head, query, key)
pos = torch.arange(n).float()
def summary(a):
    """Mean offset of what is attended to, mean entropy, and the share sent to [CLS], [SEP] and the token itself."""
    offset = (a @ pos - pos).mean(); entropy = -(a * a.clamp_min(1e-12).log()).sum(-1).mean()
    return f"{offset:6.2f}   {entropy:7.4f}   {a[:, 0].mean():.4f}   {a[:, -1].mean():.4f}   {a.diagonal().mean():.4f}"
print(toks); print("layers, heads, queries, keys:", tuple(A.shape))
print("head   offset   entropy   [CLS]    [SEP]    itself")
for h in range(12): print(f"{h:4d}   {summary(A[4, h])}")

# %% 3 | Search all 144 heads for one that looks at the previous token (executed)
previous = A.diagonal(offset=-1, dim1=2, dim2=3).mean(-1)          # average weight on the token just before
layer, head = divmod(previous.argmax().item(), 12)
print(f"strongest: layer {layer}, head {head}, mean weight {previous.max():.4f}")
for i in range(1, 9):
    j = A[layer, head, i].argmax().item()
    print(f"  {toks[i]:8s} -> {toks[j]:8s} {A[layer, head, i, j]:.3f}")

# %% 4 | How alike are the heads of one layer? (executed)
flat = F.normalize(A[4].flatten(1), dim=1)
pairs = (flat @ flat.T)[torch.triu_indices(12, 12, 1).unbind()]
print(f"{len(pairs)} pairs of heads, cosine between attention maps: mean {pairs.mean():.4f}, lowest {pairs.min():.4f}, highest {pairs.max():.4f}")

# %% 5 | Head 0 in every layer (executed)
print("layer  offset   entropy   [CLS]    [SEP]    itself")
for l in range(12): print(f"{l:5d}  {summary(A[l, 0])}")
