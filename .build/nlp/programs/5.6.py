# %% 0 | hidden
import torch, torch.nn as nn, torch.nn.functional as F
# %% 1 | The size of a low-rank update (executed)
d = 768
print(f"one {d} x {d} weight matrix: {d * d:,} parameters")
for r in (1, 2, 4, 8, 16, 32, 64): print(f"rank {r:2d}: {2 * d * r:7,} parameters, {2 * r / d:6.2%} of the matrix")

# %% 2 | LoRA on BERT with the peft library (executed)
from transformers import AutoModelForSequenceClassification, BertConfig
from peft import LoraConfig, get_peft_model
torch.manual_seed(0)
full = AutoModelForSequenceClassification.from_pretrained("bert-base-uncased", num_labels=2)
n_full = sum(p.numel() for p in full.parameters())
lora = get_peft_model(full, LoraConfig(task_type="SEQ_CLS", r=8, lora_alpha=16, target_modules=["query", "value"]))
train = {n: p.numel() for n, p in lora.named_parameters() if p.requires_grad}
print(f"LoRA matrices {sum(v for n, v in train.items() if 'lora' in n):,}   classifier {sum(v for n, v in train.items() if 'lora' not in n):,}")
n_lora = sum(train.values()); print(f"trainable {n_lora:,} of {n_full:,} = {n_lora / n_full:.3%}")

# %% 3 | Training memory, by part (executed)
MB = 4 / 1e6                                                         # four bytes per number
for name, n in (("full fine-tuning", n_full), ("LoRA, rank 8", n_lora)):
    print(f"{name:17s} weights {n_full * MB:6.1f} MB   gradients {n * MB:6.1f}   Adam state {2 * n * MB:6.1f}   total {(n_full + 3 * n) * MB:7.1f} MB")

# %% 4 | Is a trained matrix low-rank? Is a fine-tuning update? (executed)
def share(M, r): s = torch.linalg.svdvals(M) ** 2; return (s[:r].sum() / s.sum()).item()
from transformers import AutoModel
base = AutoModel.from_pretrained("bert-base-uncased").encoder.layer[11].attention.self.query.weight.detach()
tuned = AutoModel.from_pretrained("textattack/bert-base-uncased-SST-2").encoder.layer[11].attention.self.query.weight.detach()
print("share of the squared entries kept by the best rank-r copy")
print("rank   random matrix   BERT's W_Q   change made by fine-tuning")
for r in (1, 4, 16, 64, 256): print(f"{r:4d}   {share(torch.randn(768, 768), r):13.1%}   {share(base, r):10.1%}   {share(tuned - base, r):26.1%}")

# %% 5 | What temperature reveals in a teacher's answer (executed)
names, z = ["cat", "tiger", "lion", "car", "bus"], torch.tensor([4.0, 2.5, 2.2, -1.0, -3.0])
print("T      " + "".join(f"{n:>8s}" for n in names) + "   entropy")
for T in (1, 2, 3, 5, 10):
    p = (z / T).softmax(-1)
    print(f"{T:4.1f}   " + "".join(f"{v:8.4f}" for v in p) + f"   {-(p * p.log()).sum():.4f}")

# %% 6 | A distilled model next to its teacher (executed)
from transformers import AutoConfig
sizes = []
for name in ("bert-base-uncased", "distilbert-base-uncased"):
    c = AutoConfig.from_pretrained(name)
    with torch.device("meta"): sizes.append(sum(p.numel() for p in AutoModel.from_config(c).parameters()))
    print(f"{name:24s} {c.num_hidden_layers:2d} layers   {sizes[-1]:,} parameters")
print(f"the student has {sizes[1] / sizes[0]:.1%} of the teacher's parameters")
