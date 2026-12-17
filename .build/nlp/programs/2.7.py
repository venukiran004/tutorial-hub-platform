# %% 1 | Short candidates and the brevity penalty (executed)
import math
from nltk.translate.bleu_score import SmoothingFunction, sentence_bleu
ref = "the quick brown fox jumps over the lazy dog".split()
smooth = SmoothingFunction().method1
for n in (1, 3, 5, 9):
    cand = ref[:n]
    bp = math.exp(1 - len(ref) / n) if n < len(ref) else 1
    print(f"{n} of 9 words: penalty {bp:.4f}   BLEU {sentence_bleu([ref], cand, smoothing_function=smooth):.4f}")

# %% 2 | Into French and back (executed)
import torch
from transformers import MarianMTModel, MarianTokenizer
def translator(name):
    tok, model = MarianTokenizer.from_pretrained(name), MarianMTModel.from_pretrained(name).eval()
    def run(text):
        with torch.no_grad(): out = model.generate(**tok(text, return_tensors="pt"), num_beams=4, max_length=100)
        return tok.decode(out[0], skip_special_tokens=True)
    return run
to_fr, to_en = translator("Helsinki-NLP/opus-mt-en-fr"), translator("Helsinki-NLP/opus-mt-fr-en")
split = lambda s: s.lower().replace(".", " .").replace(",", " ,").split()
for text in ("He kicked the bucket.", "The river bank was muddy.", "The spirit is willing but the flesh is weak."):
    fr = to_fr(text); back = to_en(fr)
    print(f"EN   {text}\nFR   {fr}\nback {back}\nround-trip BLEU {sentence_bleu([split(text)], split(back), smoothing_function=smooth):.4f}\n")

# %% 3 | BLEU prefers the wrong meaning (executed)
ref = "the cat sat on the mat".split()
for note, cand in (("same meaning, other words", "the feline rested on the rug"), ("opposite meaning", "the mat sat on the cat"), ("exact copy", "the cat sat on the mat")):
    print(f"{sentence_bleu([ref], cand.split(), smoothing_function=smooth):.4f}  {cand:30s} {note}")
