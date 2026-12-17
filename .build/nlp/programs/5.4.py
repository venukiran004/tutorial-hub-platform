# %% 1 | Parameters, tokens and compute of five models (executed)
models = {"Gopher": (280e9, 300e9), "Chinchilla": (70e9, 1400e9), "GPT-3": (175e9, 300e9), "LLaMA 65B": (65e9, 1400e9), "Llama 3 8B": (8e9, 15000e9)}
print("model         parameters      tokens   tokens / parameter   training FLOPs")
for name, (N, D) in models.items(): print(f"{name:12s} {N / 1e9:9.0f}B {D / 1e9:10.0f}B {D / N:20.1f} {6 * N * D:16.2e}")

# %% 2 | The optimal split of a compute budget (executed)
import math
for C in (1e21, 1e22, 1e23, 1e24, 1e25):
    N = math.sqrt(C / (6 * 20)); D = 20 * N                     # C = 6 N D and D = 20 N
    print(f"compute {C:.0e}: {N / 1e9:5.1f}B parameters, {D / 1e9:6.0f}B tokens")

# %% 3 | How far each model is from 20 tokens per parameter (executed)
for name, (N, D) in models.items():
    print(f"{name:12s} saw {D / N:7.1f} tokens per parameter; 20 would be {20 * N / 1e9:5.0f}B tokens, it had {D / (20 * N):.2f} of that")

# %% 4 | A power law in parameters (executed)
previous = None
for e in range(6, 13):
    loss = (8.8e13 / 10 ** e) ** 0.076 + 1.69
    print(f"1e{e} parameters: loss {loss:.4f}" + (f"   down {previous - loss:.4f}" if previous else "")); previous = loss

# %% 5 | table
[["Ability", "Scale at which it was reported to appear"], ["Few-shot learning", "Around 1B parameters"], ["Code generation", "Around 10B"], ["Chain-of-thought reasoning", "Around 100B"]]

# %% 6 | One smooth skill, scored two ways (executed)
skill = lambda e: 1 / (1 + math.exp(-1.1 * (e - 10.5)))            # per-token accuracy, smooth in log10(parameters)
print("parameters   one token right   all five right")
for e in range(7, 14): print(f"      1e{e:<4d} {skill(e):17.4f} {skill(e) ** 5:16.6f}")

# %% 7 | The longer the answer, the sharper the jump (executed)
print("tokens that must be right      1e10       1e11       1e12   growth from 1e11 to 1e12")
for k in (1, 2, 5, 10, 20):
    p = [skill(e) ** k for e in (10, 11, 12)]
    print(f"{k:24d}  {p[0]:9.6f}  {p[1]:9.6f}  {p[2]:9.6f}   {p[2] / p[1]:8.1f}x")
