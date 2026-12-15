# %% hidden | hidden
import numpy as np, torch, torch.nn as nn
# %% use | hidden
Forward, caching every hidden state
Backward through time
# %% hidden | hidden
RNNScratch.backward = backward
# %% 1 | Every gradient against PyTorch, in double precision (executed)
import numpy as np, torch, torch.nn as nn
np.random.seed(0)
T, d, h = 8, 5, 6
X, dH, ours = np.random.randn(T, d), np.random.randn(T, h), RNNScratch(d, h)
ours.forward(X); dWxh, dWhh, db, dX = ours.backward(dH)
ref = nn.RNN(d, h).double()
with torch.no_grad():
    ref.weight_ih_l0.copy_(torch.tensor(ours.Wxh)); ref.weight_hh_l0.copy_(torch.tensor(ours.Whh))
    ref.bias_ih_l0.copy_(torch.tensor(ours.b)); ref.bias_hh_l0.zero_()
Xt = torch.tensor(X, requires_grad=True)
ref(Xt)[0].backward(torch.tensor(dH))
for name, a, b in (("dWxh", dWxh, ref.weight_ih_l0.grad), ("dWhh", dWhh, ref.weight_hh_l0.grad), ("db", db, ref.bias_ih_l0.grad), ("dX", dX, Xt.grad)):
    print(f"{name:4s}: max |difference| {np.abs(a - b.numpy()).max():.1e}")

# %% 2 | The gradient each input receives, RNN against LSTM (executed)
for T in (10, 30, 60):
    for name, cell in (("rnn ", nn.RNN), ("lstm", nn.LSTM)):
        torch.manual_seed(0)
        m, x = cell(8, 16, batch_first=True), torch.randn(1, T, 8, requires_grad=True)
        m(x)[0][0, -1].sum().backward()
        g = x.grad[0].norm(dim=1)
        print(f"T={T} {name}: at step 0 {g[0]:.3e}, at step {T-1} {g[-1]:.3e}")
