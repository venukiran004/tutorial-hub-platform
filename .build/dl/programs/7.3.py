# %% 1 | Three formats side by side (executed)
import torch
print("               largest   smallest normal   spacing at 1 (eps)")
for t in (torch.float16, torch.bfloat16, torch.float32):
    f = torch.finfo(t); print(f"{str(t)[6:]:9s}  {f.max:11.3e}   {f.tiny:15.3e}   {f.eps:18.3e}")

# %% 2 | Underflow, rescue and overflow (executed)
g = torch.tensor(1e-8)
print("gradient 1e-8 stored in fp16    :", g.half().item())
print("the same, multiplied by 1024    :", f"{(g * 1024).half().item():.3e}")
a = torch.tensor(1e5)
print("activation 1e5 stored in fp16   :", a.half().item())
print("the same in bfloat16            :", a.bfloat16().item())
