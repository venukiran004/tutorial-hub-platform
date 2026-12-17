# %% 1 | One score per word and tag (executed)
import numpy as np
words, tags = ["met", "Steve", "Jobs", "yesterday"], ["O", "B-PER", "I-PER"]
E = np.array([[2.0, -1.0, -1.0], [-1.0, 1.4, 1.5], [-1.0, 0.9, 1.1], [1.8, -1.0, 0.2]])
print("           " + "".join(f"{t:>8s}" for t in tags))
for w, row in zip(words, E): print(f"{w:11s}" + "".join(f"{s:8.2f}" for s in row))

# %% 2 | Take the best tag for each word (executed)
greedy = [tags[i] for i in E.argmax(1)]
print("greedy:", greedy)
print("invalid:", [(a, b) for a, b in zip(["O"] + greedy, greedy) if b == "I-PER" and a == "O"])

# %% 3 | Viterbi: the best whole sequence (executed)
T = np.array([[0.5, 0.2, -np.inf],       # from O:      to O, B-PER, I-PER
              [0.2, -0.5, 1.2],          # from B-PER
              [0.4, 0.1, 0.8]])          # from I-PER
start = np.array([0.6, 0.4, -np.inf])
def viterbi(E):
    score, back = start + E[0], []
    table = [score]
    for e in E[1:]:
        total = score[:, None] + T               # (previous tag, next tag)
        back.append(total.argmax(0))
        score = total.max(0) + e
        table.append(score)
    path = [int(score.argmax())]
    for b in back[::-1]: path.append(int(b[path[-1]]))
    return path[::-1], np.array(table)
path, table = viterbi(E)
for w, row in zip(words, table): print(f"{w:11s}" + "".join(f"{s:8.2f}" for s in row))
def total(p): return start[p[0]] + E[range(4), p].sum() + sum(T[a, b] for a, b in zip(p, p[1:]))
print("viterbi:", [tags[i] for i in path], f"score {total(path):.2f}")
print("greedy :", greedy, f"score {total(list(E.argmax(1))):.2f}")

# %% 4 | The size of the search (executed)
import math
for length, k in ((10, 9), (50, 9), (100, 37)):
    print(f"{length:3d} words, {k:2d} tags: Viterbi {length * k * k:7,} updates; trying every sequence 10^{length * math.log10(k):.0f}")

# %% 5 | table
[["Output", "Value"], ["Text", "*Book a flight from New York to London on Friday*"], ["Intent (one label for the sentence)", "`book_flight`"], ["Slot `origin`", "New York"], ["Slot `destination`", "London"], ["Slot `date`", "Friday"]]
