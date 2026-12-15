# %% hidden | hidden
import math, torch
torch.manual_seed(0)
T, d = 4, 4
x = torch.randn(T, d)
Wq, Wk, Wv = (torch.randn(d, d) / d**0.5 for _ in range(3))
# %% use | hidden
Self-attention in four lines
# %% 1 | Every output lies inside the range of the values (executed)
r = lambda t: [round(v, 3) for v in t.tolist()]
print("V   min per column:", r(V.min(0).values), "  max:", r(V.max(0).values))
print("out min per column:", r(out.min(0).values), "  max:", r(out.max(0).values))
print("rows of A sum to", r(A.sum(1)))
print("every output inside the range of V:", bool(((out >= V.min(0).values - 1e-6) & (out <= V.max(0).values + 1e-6)).all()))
