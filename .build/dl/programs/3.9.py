# %% 1 | Greedy against the best two-word continuation (executed)
first = {"cat": 0.9, "dog": 0.7}                                 # scores as in the diagram, not normalised
second = {"cat": ("sat", 0.1), "dog": ("ran", 0.8)}
greedy = max(first, key=first.get)
for w, p in first.items():
    nxt, q = second[w]
    print(f"The {w} {nxt}: {p} * {q} = {p * q:.2f}{'   <- greedy' if w == greedy else ''}")

# %% 2 | Equally good tokens, longer sequences, lower scores (executed)
for L in (3, 6, 12, 24):
    total = L * -0.7                                             # every token has log P = -0.7
    print(f"length {L:2d}: raw {total:7.2f}   divided by L^0.7 {total / L**0.7:+.3f}   divided by L {total / L:+.3f}")
