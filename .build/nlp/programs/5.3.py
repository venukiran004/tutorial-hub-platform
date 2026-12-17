# %% 0 | hidden
import time, torch, math
from transformers import AutoModelForCausalLM, AutoTokenizer
tok = AutoTokenizer.from_pretrained("gpt2")
big, draft = (AutoModelForCausalLM.from_pretrained(n).eval() for n in ("gpt2-medium", "gpt2"))
prompt = tok("The history of natural language processing began in the", return_tensors="pt")["input_ids"]
# %% use
the full loop
# %% 1 | Speculative decoding against plain greedy, GPT-2 medium with GPT-2 as the draft (executed)
print(f"target {sum(p.numel() for p in big.parameters()):,} parameters, draft {sum(p.numel() for p in draft.parameters()):,}")
@torch.no_grad()
def greedy(ids, n_new=48):
    for _ in range(n_new): ids = torch.cat([ids, big(ids).logits[:, -1].argmax(-1, keepdim=True)], 1)
    return ids
greedy(prompt, 3); start = time.perf_counter(); plain = greedy(prompt); base = time.perf_counter() - start
print(f"plain greedy: {base:.2f} s, 48 passes of the target")
for K in (2, 4, 8):
    start = time.perf_counter(); out, stats = speculative(prompt, 48, K); t = time.perf_counter() - start
    new = out.shape[1] - prompt.shape[1]
    print(f"K={K}: {t:5.2f} s   accepted {stats['accepted']}/{stats['proposed']} ({stats['accepted'] / stats['proposed']:.0%})   {stats['passes']} passes, {new / stats['passes']:.2f} tokens each   same text: {torch.equal(out[:, :plain.shape[1]], plain)}")

# %% 2 | Expected tokens per pass of the target (executed)
print("acceptance" + "".join(f"{'K=' + str(K):>8s}" for K in (1, 2, 4, 8)))
for a in (0.3, 0.5, 0.7, 0.8, 0.9):
    print(f"{a:10.1f}" + "".join(f"{(1 - a ** (K + 1)) / (1 - a):8.2f}" for K in (1, 2, 4, 8)))

# %% 3 | Weight memory by precision (executed)
for name, b in (("FP32", 4), ("FP16 or BF16", 2), ("INT8", 1), ("INT4", 0.5)):
    print(f"{name:13s} {b:3.1f} bytes   7B model {7 * b:5.1f} GB   70B model {70 * b:6.1f} GB")
