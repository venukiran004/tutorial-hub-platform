# %% 1 | The collapse rule (executed)
from itertools import groupby, product
import math, torch
collapse = lambda path: "".join(s for s, _ in groupby(path) if s != "-")     # squeeze runs, then drop blanks
for path in ("aa-bb", "a-ab", "aaab"):
    print(f"{' '.join(path):10s} -> {collapse(path)!r}")

# %% 2 | Every path that spells "ab" (executed)
P = [{"-": 0.2, "a": 0.7, "b": 0.1}, {"-": 0.3, "a": 0.2, "b": 0.5}, {"-": 0.4, "a": 0.1, "b": 0.5}]
total = 0.0
for path in product("-ab", repeat=3):
    if collapse(path) == "ab":
        p = math.prod(P[t][s] for t, s in enumerate(path)); total += p
        print(f"{' '.join(path)}   " + " x ".join(f"{P[t][s]}" for t, s in enumerate(path)) + f" = {p:.4f}")
print(f"P('ab') = {total:.4f}")

# %% 3 | The forward algorithm on the same numbers (executed)
def forward(P, target):
    ext = ["-"] + [c for s in target for c in (s, "-")]          # - a - b -
    a = [[0.0] * len(ext) for _ in P]
    a[0][0], a[0][1] = P[0][ext[0]], P[0][ext[1]]
    for t in range(1, len(P)):
        for s in range(len(ext)):
            prev = a[t-1][s] + (a[t-1][s-1] if s else 0.0)
            if s > 1 and ext[s] != "-" and ext[s] != ext[s-2]:   # skip a blank between different letters
                prev += a[t-1][s-2]
            a[t][s] = prev * P[t][ext[s]]
    return ext, a
ext, a = forward(P, "ab")
print("         " + "".join(f"{c:>9s}" for c in ext))
for t, row in enumerate(a, 1): print(f"frame {t}  " + "".join(f"{v:9.4f}" for v in row))
p = a[-1][-1] + a[-1][-2]
print(f"P('ab') = {a[-1][-1]:.4f} + {a[-1][-2]:.4f} = {p:.4f}   loss = -ln P = {-math.log(p):.4f}   same as the enumeration: {math.isclose(p, total)}")

# %% 4 | When the skip is allowed (executed)
for target in ("ab", "aa"):
    ext, _ = forward(P, target)
    print(f"{target!r} -> {' '.join(ext)}   skip from the first letter to the second: {'allowed' if ext[3] != ext[1] else 'blocked, the blank is compulsory'}")

# %% 5 | Against torch.nn.CTCLoss (executed)
log_probs = torch.tensor([[f["-"], f["a"], f["b"]] for f in P], dtype=torch.float64).log()[:, None]    # (T, batch, classes)
loss = torch.nn.CTCLoss(blank=0, reduction="none")(log_probs, torch.tensor([[1, 2]]), torch.tensor([3]), torch.tensor([2])).item()
print(f"torch {loss:.4f}   by hand {-math.log(p):.4f}   |difference| {abs(loss + math.log(p)):.1e}")

# %% 6 | Enumeration against the lattice (executed)
for T in (3, 10, 300):
    print(f"T={T:3d}: {float(3**T):.3e} paths to enumerate, {T * 5:,} lattice cells")
