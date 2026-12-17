# %% 0 | hidden
import math, torch, torch.nn.functional as F
from transformers import AutoTokenizer, AutoModelForCausalLM
tok = AutoTokenizer.from_pretrained("gpt2")
model = AutoModelForCausalLM.from_pretrained("gpt2", attn_implementation="eager").eval()
rms = lambda t: t.pow(2).mean().sqrt().item()
# %% 1 | Text to ids (executed)
prompt = "The capital of France is"
ids = tok(prompt, return_tensors="pt")["input_ids"]
print(f"{prompt!r}: {len(prompt)} characters -> {tuple(ids.shape)} ids")
print(ids[0].tolist()); print(tok.convert_ids_to_tokens(ids[0])); print(f"vocabulary {len(tok):,}")

# %% 2 | Ids to vectors (executed)
wte, wpe = model.transformer.wte, model.transformer.wpe
token, position = wte(ids)[0], wpe(torch.arange(5))
print("tables:", tuple(wte.weight.shape), tuple(wpe.weight.shape))
for name, t in (("token vectors", token), ("position vectors", position), ("their sum", token + position)): print(f"{name:17s} {tuple(t.shape)}   RMS {rms(t):.4f}")

# %% 3 | The size of the stream, layer by layer (executed)
with torch.no_grad(): out = model(ids, output_hidden_states=True, output_attentions=True)
h = out.hidden_states
print(len(h), "states: the embedding output and one after each of 12 layers, each", tuple(h[0].shape))
for i in (0, 1, 4, 8, 11, 12): print(f"state {i:2d}   RMS {rms(h[i]):8.4f}   without the first token {rms(h[i][:, 1:]):8.4f}")

# %% 4 | The attention maps (executed)
A = torch.stack(out.attentions)[:, 0]
print("layers, heads, queries, keys:", tuple(A.shape))
print("layer 0, head 0, what the last token looks at:", dict(zip(tok.convert_ids_to_tokens(ids[0]), [round(v, 3) for v in A[0, 0, -1].tolist()])))
print("largest weight on a later token, anywhere:", A.triu(1).max().item())

# %% 5 | Vectors to scores (executed)
logits = out.logits; last = logits[0, -1]
print("logits", tuple(logits.shape), "  last position", tuple(last.shape), f"  range {last.min():.1f} to {last.max():.1f}")
print("same as the last state times the token table:", torch.allclose(h[-1] @ wte.weight.T, logits, atol=1e-3))

# %% 6 | Scores to probabilities (executed)
p = last.softmax(-1); top = p.topk(10)
for v, i in zip(top.values, top.indices): print(f"{tok.decode([i])!r:10s} {v:.4f}")
print(f"entropy {-(p * p.log()).sum():.4f} of at most {math.log(len(p)):.4f};  the ten together {top.values.sum():.1%}")

# %% 7 | Greedy decoding, one step at a time (executed)
seq = ids
for step in range(6):
    with torch.no_grad(): q = model(seq).logits[0, -1].softmax(-1)
    best = q.argmax(); print(f"{tok.decode(seq[0])!r} + {tok.decode([best])!r}   p = {q[best]:.4f}")
    seq = torch.cat([seq, best.view(1, 1)], 1)

# %% 8 | Temperature on the first step (executed)
for T in (0.1, 0.5, 1.0, 1.5, 2.0):
    q = (last / T).softmax(-1); t = q.topk(3)
    print(f"T = {T}: entropy {-(q * q.clamp_min(1e-30).log()).sum():7.4f}   " + ", ".join(f"{tok.decode([i])!r} {v:.3f}" for v, i in zip(t.values, t.indices)))

# %% 9 | Top-k and top-p on the first step (executed)
s = p.sort(descending=True).values.cumsum(0)
for k in (1, 5, 10, 50, 500): print(f"top-k {k:4d} keeps {k:5,} tokens holding {s[k - 1]:.1%} of the probability")
for q in (0.5, 0.8, 0.9, 0.95, 0.99): print(f"top-p {q:.2f} keeps {(s < q).sum().item() + 1:5,} tokens")

# %% 10 | Four strategies on one prompt (executed)
for name, kw in (("greedy", dict(do_sample=False)), ("T=0.7, top-p 0.9", dict(do_sample=True, temperature=0.7, top_p=0.9, top_k=0)),
                 ("T=1.5, top-k 50", dict(do_sample=True, temperature=1.5, top_k=50)), ("beam search, 4", dict(num_beams=4, do_sample=False))):
    torch.manual_seed(0)
    g = model.generate(ids, attention_mask=torch.ones_like(ids), max_new_tokens=14, pad_token_id=50256, **kw)
    print(f"{name:17s} {tok.decode(g[0, 5:])!r}")

# %% 11 | Ids back to text (executed)
print(seq[0].tolist()); print(repr(tok.decode(seq[0])))
