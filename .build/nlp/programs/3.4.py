# %% 1 | One class never predicted (executed)
from sklearn.metrics import classification_report, accuracy_score, f1_score
y = [0] * 950 + [1] * 40 + [2] * 10
p = [0] * 950 + [1] * 20 + [0] * 20 + [0] * 10          # half of class 1 found, none of class 2
print(classification_report(y, p, digits=4, zero_division=0))
print(f"accuracy {accuracy_score(y, p):.4f}")
for avg in ("micro", "macro", "weighted"): print(f"{avg:8s} F1 {f1_score(y, p, average=avg):.4f}")

# %% out:the ROUGE example
# %% 2 | Exact match and token F1 (executed)
import re, string
from collections import Counter
def normalise(s):
    s = "".join(c for c in s.lower() if c not in string.punctuation)
    return re.sub(r"\b(a|an|the)\b", " ", s).split()
def token_f1(pred, gold):
    p, g = normalise(pred), normalise(gold); common = sum((Counter(p) & Counter(g)).values())
    return 0.0 if not common else 2 * common / (len(p) + len(g))
gold = "Arthur Samuel"
for pred in ("Arthur Samuel", "Arthur Samuel in 1959", "arthur samuel", "The Arthur Samuel", "Samuel", "Alan Turing"):
    print(f"{pred:24s} exact {normalise(pred) == normalise(gold)!s:6s} F1 {token_f1(pred, gold):.4f}")

# %% 3 | GPT-2's perplexity on five texts (executed)
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
tok = AutoTokenizer.from_pretrained("gpt2"); gpt2 = AutoModelForCausalLM.from_pretrained("gpt2").eval()
for text in ("The cat sat on the mat.", "The quick brown fox jumps over the lazy dog.", "Colorless green ideas sleep furiously.",
             "asdf qwer zxcv hjkl poiu mnbv", "the the the the the the the the"):
    ids = tok(text, return_tensors="pt")["input_ids"]
    with torch.no_grad(): loss = gpt2(ids, labels=ids).loss
    print(f"{torch.exp(loss).item():8.2f}  {text}")

# %% out:BERTScore, raw and rescaled

# %% 4 | One reference, four candidates, three metrics (executed)
from bert_score import score
from nltk.translate.bleu_score import SmoothingFunction, sentence_bleu
from nltk.translate.meteor_score import meteor_score
reference = "the cat sat on the mat"
candidates = ["the cat sat on the mat", "the cat sits on the mat",
              "the feline rested on the rug", "the mat sat on the cat"]
same = [reference] * len(candidates)
raw = score(candidates, same, lang="en", model_type="roberta-large")[2]
rescaled = score(candidates, same, lang="en", model_type="roberta-large", rescale_with_baseline=True)[2]
print(f"{'candidate':30} {'BLEU':>7} {'METEOR':>7} {'BERTScore':>9} {'rescaled':>9}")
for c, r, s in zip(candidates, raw, rescaled):
    bleu = sentence_bleu([reference.split()], c.split(), smoothing_function=SmoothingFunction().method1)
    meteor = meteor_score([reference.split()], c.split())
    print(f"{c:30} {bleu:7.4f} {meteor:7.4f} {r.item():9.4f} {s.item():9.4f}")
