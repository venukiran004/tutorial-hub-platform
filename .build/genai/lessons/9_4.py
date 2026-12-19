from mk import *
p = Patch("9.4")
p.code("g91.py §C — ROUGE-1 and ROUGE-2", "ROUGE-1 and ROUGE-2, clipped (executed)", '''
from collections import Counter

ref = "the cat sat on the mat".split()
cand = "the cat sat on mat".split()

def ngrams(toks, n):
    return Counter(tuple(toks[i:i + n]) for i in range(len(toks) - n + 1))

def rouge_n(a, b, n):
    r, c = ngrams(a, n), ngrams(b, n)
    ov = sum(min(v, r[g]) for g, v in c.items())     # clipped, as in BLEU
    rec, pre = ov / sum(r.values()), ov / sum(c.values())
    return ov, rec, pre, 2 * pre * rec / (pre + rec)

for n in (1, 2):
    ov, rec, pre, f1 = rouge_n(ref, cand, n)
    print(f"  ROUGE-{n} overlap {ov}  recall {rec:.4f}  precision {pre:.4f}  F1 {f1:.4f}")
''', "Recall and precision differ, 5/6 against 5/5, because the denominators are different lengths.")
p.code("g91.py §C — ROUGE-L", "ROUGE-L via longest common subsequence (executed)", '''
def lcs(a, b):
    m = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            m[i][j] = m[i - 1][j - 1] + 1 if a[i - 1] == b[j - 1] else max(m[i - 1][j], m[i][j - 1])
    return m[-1][-1]

L = lcs(ref, cand)
rec, pre = L / len(ref), L / len(cand)
print(f"  ROUGE-L LCS {L}  recall {rec:.4f}  precision {pre:.4f}  F1 {2 * pre * rec / (pre + rec):.4f}")
''', "An LCS of 5, matching ROUGE-1 here, because the candidate's words appear in the reference's order.")
p.save()
