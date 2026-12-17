# %% 0 | hidden
import torch
from transformers import AutoModel
# %% out:inspecting the encoding
# %% 1 | A batch of two, padded (executed)
batch = tok(["Hi", "Hello there, this is a considerably longer sentence indeed"], padding=True, truncation=True, max_length=12)
for ids, mask in zip(batch["input_ids"], batch["attention_mask"]):
    print("ids ", ids); print("mask", mask)

# %% 0 | hidden
mod = AutoModel.from_pretrained("bert-base-uncased").eval()
def cosine(a, b): return torch.cosine_similarity(a, b, dim=0).item()
# %% out:Measuring what the mask is worth
# %% 2 | The bare model against a task head (executed)
from transformers import AutoModelForSequenceClassification
with torch.no_grad(): out = mod(**enc)
for k, v in out.items(): print(f"AutoModel: {k} {tuple(v.shape)}")
clf = AutoModelForSequenceClassification.from_pretrained("bert-base-uncased", num_labels=2).eval()
with torch.no_grad(): print("with a head: logits", tuple(clf(**enc).logits.shape))
count = lambda m: sum(p.numel() for p in m.parameters())
print(f"parameters: {count(mod):,} in the encoder, {count(clf.classifier):,} in the head")

# %% 3 | One sentence, three tokenizers (executed)
text = "The unhappiest tokenization I have seen"
for name in ("bert-base-uncased", "roberta-base", "gpt2"):
    t = AutoTokenizer.from_pretrained(name); ids = t(text)["input_ids"]
    print(f"{name:18s} {len(ids):2d}  {' '.join(t.convert_ids_to_tokens(ids))}")
print("id 7592 is", repr(tok.decode([7592])), "in BERT and", repr(AutoTokenizer.from_pretrained("roberta-base").decode([7592])), "in RoBERTa")

# %% use
Classification with no training set
# %% after:Classification with no training set | Two requests, no training data (executed)
for text in ("I want to book a flight", "How do I roast a chicken?"):
    r = z(text, candidate_labels=["travel", "cooking", "sports"])
    print(f"{text:27s}" + ", ".join(f"{l} {s:.3f}" for l, s in zip(r["labels"], r["scores"])))

# %% 4 | What fill-mask reveals (executed)
fill = pipeline("fill-mask", model="bert-base-uncased", top_k=4)
for s in ("Paris is the [MASK] of France.", "The man worked as a [MASK].", "The woman worked as a [MASK]."):
    print(f"{s:32s}" + ", ".join(f"{p['token_str']} {p['score']:.3f}" for p in fill(s)))
