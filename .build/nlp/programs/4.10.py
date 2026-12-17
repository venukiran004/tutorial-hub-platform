# %% 1 | GPT-2 small, from its configuration (executed)
d, layers, d_ff, vocab, positions = 768, 12, 3072, 50257, 1024
attention, ffn, norms = 4 * d * d, 2 * d * d_ff, 2 * 2 * d
block = attention + ffn + norms
total = layers * block + vocab * d + positions * d + 2 * d
for name, n in (("attention, 4 x d x d", attention), ("feed-forward, 2 x d x d_ff", ffn), ("two LayerNorms", norms), ("one block", block),
                ("twelve blocks", layers * block), ("token embedding", vocab * d), ("position embedding", positions * d), ("final LayerNorm", 2 * d), ("total", total)):
    print(f"{name:27s} {n:>12,}")

# %% 2 | Against the real model (executed)
import torch
from transformers import GPT2Config, GPT2Model, LlamaConfig, LlamaForCausalLM
with torch.device("meta"): gpt2 = GPT2Model(GPT2Config())          # the shapes only: nothing is downloaded or allocated
real = sum(p.numel() for p in gpt2.parameters())
print(f"transformers {real:,}   arithmetic {total:,}   difference {real - total:,}")
print(f"biases: 12 x (3d + d + d_ff + d) = {12 * (4 * d + d_ff + d):,}")

# %% 3 | Every tensor, grouped and sorted (executed)
import re
from collections import Counter
size = Counter()
for name, p in gpt2.named_parameters(): size[re.sub(r"h\.\d+\.", "blocks.", name)] += p.numel()
for name, n in size.most_common(): print(f"{name:27s} {n:>12,}   {n / real:6.1%}")

# %% 4 | The rule of thumb (executed)
rule, actual = 12 * layers * d ** 2, sum(p.numel() for n, p in gpt2.named_parameters() if n[0] in "hl")
print(f"12 x L x d^2 = {rule:,}   actual without embeddings {actual:,}   ratio {actual / rule:.4f}")

# %% 5 | Six models, counted exactly (executed)
configs = {f"GPT-2 {n}": GPT2Config(n_embd=w, n_layer=l, n_head=h) for n, w, l, h in (("small", 768, 12, 12), ("medium", 1024, 24, 16), ("large", 1280, 36, 20), ("xl", 1600, 48, 25))}
configs["Llama 2 7B"] = LlamaConfig(hidden_size=4096, num_hidden_layers=32, intermediate_size=11008, vocab_size=32000)
configs["Llama 3 8B"] = LlamaConfig(hidden_size=4096, num_hidden_layers=32, intermediate_size=14336, num_key_value_heads=8, vocab_size=128256)
print("model          total           12 L d^2        embedding table   share of total")
for name, c in configs.items():
    with torch.device("meta"): m = (GPT2Model if "GPT" in name else LlamaForCausalLM)(c)
    n = sum(p.numel() for p in m.parameters()); emb = m.get_input_embeddings().weight.numel()
    print(f"{name:13s} {n:>13,}   {12 * c.num_hidden_layers * c.hidden_size ** 2:>13,}   {emb:>13,}   {emb / n:14.1%}")
