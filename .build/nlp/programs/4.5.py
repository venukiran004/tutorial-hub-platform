# %% 0 | hidden
import math, time, statistics, torch, torch.nn as nn, torch.nn.functional as F
# %% after:the mask | A causal mask for five tokens (executed)
def create_causal_mask(seq_len):
    """1 where position i may look at position j, which is j <= i."""
    return torch.tril(torch.ones(seq_len, seq_len))
mask = create_causal_mask(5)
for i, row in enumerate(mask.int().tolist()): print(f"token {i} sees {sum(row)} of 5: {row}")

# %% 1 | One row of attention, masked and not (executed)
scores = torch.tensor([0.40, 0.53, 0.59, 0.95])                  # sat -> The, cat, sat, and a word that comes later
allowed = torch.tensor([1, 1, 1, 0])
masked = scores.masked_fill(allowed == 0, float("-inf"))
show = lambda t: [round(v, 4) for v in t.tolist()]
print("masked scores  ", show(masked))
print("with the mask  ", show(masked.softmax(-1)))
print("without a mask ", show(scores.softmax(-1)))

# %% 2 | Which fill value really hides a position? (executed)
for fill in (float("-inf"), -1e9, -1e4, -10.0):
    p = torch.tensor([2.0, 1.0, fill]).softmax(-1)
    print(f"float32, fill {fill:>9}: weight on the hidden position {p[2]:.3e}")
half = torch.tensor([2.0, 1.0, 0.0], dtype=torch.float16)
print("largest negative float16:", torch.finfo(torch.float16).min)
try: print("float16, fill -1e9:", half.masked_fill(torch.tensor([False, False, True]), -1e9).softmax(-1).tolist())
except RuntimeError as e: print("float16, fill -1e9:", e)
for fill in (torch.finfo(torch.float16).min, float("-inf")):
    print(f"float16, fill {fill:>9}:", [round(v, 4) for v in half.masked_fill(torch.tensor([False, False, True]), fill).softmax(-1).tolist()])
everything = torch.tensor([True, True, True])                       # a row with nothing left to attend to
for name, fill in (("-inf", float("-inf")), ("finfo.min", torch.finfo(torch.float32).min)):
    print(f"every position hidden, fill {name}:", [round(v, 4) for v in torch.tensor([2.0, 1.0, 0.0]).masked_fill(everything, fill).softmax(-1).tolist()])

# %% 3 | Scoring 128 tokens at once, and producing them one at a time (executed)
torch.manual_seed(0)
layer = nn.TransformerEncoderLayer(256, 8, 1024, batch_first=True, norm_first=True).eval()
x = torch.randn(1, 128, 256)
causal = nn.Transformer.generate_square_subsequent_mask(128)
def train_pass(): layer(x, src_mask=causal)
def generate():
    for t in range(1, 129): layer(x[:, :t], src_mask=causal[:t, :t])
def ms(run, repeats=9):
    run(); times = []
    for _ in range(repeats):
        start = time.perf_counter(); run(); times.append((time.perf_counter() - start) * 1000)
    return statistics.median(times)
with torch.no_grad(): once, loop = ms(train_pass), ms(generate)
print(f"one pass over 128 positions : {once:7.2f} ms")
print(f"128 passes, one per token   : {loop:7.2f} ms   ({loop / once:.0f}x)")

# %% 4 | What GPT-2 writes by itself (executed)
from transformers import AutoModelForCausalLM, AutoTokenizer
tok = AutoTokenizer.from_pretrained("gpt2"); gpt2 = AutoModelForCausalLM.from_pretrained("gpt2").eval()
prompt = "The capital of France is Paris. The capital of Germany is"
ids = tok(prompt, return_tensors="pt")
out = gpt2.generate(**ids, max_new_tokens=26, do_sample=False, pad_token_id=tok.eos_token_id)
print(tok.decode(out[0, ids["input_ids"].shape[1]:]))

# %% 5 | What it thinks of a different continuation, word by word (executed)
gold = tok(" Berlin. The capital of Italy is Rome.", return_tensors="pt")["input_ids"]
full = torch.cat([ids["input_ids"], gold], dim=1); start = ids["input_ids"].shape[1]
with torch.no_grad(): p = gpt2(full).logits[0].softmax(-1)
probs = [p[start + k - 1, t].item() for k, t in enumerate(gold[0])]          # the prediction made one position earlier
for t, q in zip(gold[0], probs): print(f"{tok.decode(t)!r:12s} p = {q:.4f}")
print(f"mean {sum(probs) / len(probs):.4f}   lowest {min(probs):.4f}")
