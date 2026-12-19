from mk import *
p = Patch("9.6")
p.code("the normaliser, written once", "The normaliser, written once (executed with the next program)", '''
import re
import string

def normalise(s):
    s = s.lower().strip()
    s = s.translate(str.maketrans("", "", string.punctuation))
    s = re.sub(r"\\b(a|an|the)\\b", " ", s)
    return re.sub(r"\\s+", " ", s).strip()

def exact_match(pred, gold):
    return float(normalise(pred) == normalise(gold))

print(normalise("The 18 days, per year!"), "|", exact_match("18 days per year.", "the 18 days per year"))
''', "Four operations in a fixed order. The order matters: strip punctuation before articles, or “the,” survives as a token.")
p.code("token F1 on a short answer", "Token F1 on a short answer (executed)", '''
from collections import Counter

def token_f1(pred, gold):
    p, g = normalise(pred).split(), normalise(gold).split()
    common = Counter(p) & Counter(g)
    ov = sum(common.values())
    if ov == 0:
        return 0.0
    pre, rec = ov / len(p), ov / len(g)
    return 2 * pre * rec / (pre + rec)

gold = "18 days per year"
print(f'  gold: "{gold}"')
for pred in ("18 vacation days per year", "eighteen days per year", "per year 18 days"):
    print(f'  pred: "{pred}"'.ljust(38), f"-> EM {exact_match(pred, gold)}   F1 {token_f1(pred, gold):.4f}")
''', "The third row is the warning: token F1 is a bag of words, so a scrambled answer scores 1.0000.")
p.save()
