# %% 1 | Function evaluations by solver (executed)
import torch, torch.nn as nn
from torchdiffeq import odeint, odeint_adjoint
class Dynamics(nn.Module):
    def __init__(self, stiff=False):
        super().__init__()
        torch.manual_seed(0)
        self.net, self.nfe, self.stiff = nn.Sequential(nn.Linear(4, 32), nn.Tanh(), nn.Linear(32, 4)), 0, stiff
    def forward(self, t, h):
        self.nfe += 1                                            # one call = one "layer" of depth
        return -50 * h + torch.sin(20 * h) if self.stiff else self.net(h)
torch.manual_seed(1)
h0, span = torch.randn(1, 4), torch.tensor([0.0, 1.0])
for name, kw in [("euler", dict(method="euler", options={"step_size": 0.125})), ("rk4", dict(method="rk4", options={"step_size": 0.125})),
                 ("dopri5", dict(method="dopri5", rtol=1e-3, atol=1e-3)), ("dopri5", dict(method="dopri5", rtol=1e-7, atol=1e-7))]:
    f = Dynamics()
    h1 = odeint(f, h0, span, **kw)[-1]
    how = f"rtol={kw['rtol']}" if "rtol" in kw else "fixed step 0.125"
    print(f"{name:7s} {how:17s} NFE={f.nfe:<4d} h(1)={[round(v, 5) for v in h1[0].tolist()]}")

# %% 2 | The same solver on stiff dynamics (executed)
for label, stiff in (("gentle", False), ("stiff", True)):
    f = Dynamics(stiff)
    odeint(f, h0, span, method="dopri5", rtol=1e-5, atol=1e-5)
    print(f"dopri5 on {label:6s} dynamics: NFE={f.nfe}")

# %% 3 | Direct backpropagation against the adjoint (executed)
def grads(solver, **kw):
    f = Dynamics()
    solver(f, h0, span, method="rk4", options={"step_size": 0.05}, **kw)[-1].pow(2).sum().backward()
    return f.nfe, torch.cat([p.grad.flatten() for p in f.parameters()])
n1, g1 = grads(odeint)
n2, g2 = grads(odeint_adjoint)
print(f"direct backprop : NFE={n1:<4d} grad norm={g1.norm():.6f}")
print(f"adjoint         : NFE={n2:<4d} grad norm={g2.norm():.6f}")
print(f"max |gradient difference| = {(g1 - g2).abs().max():.1e}")

# %% 4 | Forward, then back to the start (executed)
f = Dynamics()
kw = dict(method="dopri5", rtol=1e-7, atol=1e-7)
h1 = odeint(f, h0, span, **kw)[-1]
back = odeint(f, h1, torch.tensor([1.0, 0.0]), **kw)[-1]
print("h(0)           :", [round(v, 5) for v in h0[0].tolist()])
print("h(1) then back :", [round(v, 5) for v in back[0].tolist()])
print(f"max |difference| below 1e-5: {(h0 - back).abs().max().item() < 1e-5}")
