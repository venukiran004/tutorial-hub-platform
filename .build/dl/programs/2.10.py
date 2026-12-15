# %% hidden | hidden
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
# %% use | hidden
Conv2D.forward
Conv2D.backward
# %% hidden | hidden
Conv2D.backward = backward
# %% 1 | The NumPy layer against PyTorch, same weights and input (executed)
import numpy as np, torch, torch.nn.functional as F
np.random.seed(0)
layer = Conv2D(3, 4, 3, stride=1, padding=1)
X = np.random.randn(2, 3, 8, 8)
ours = layer.forward(X)
Xt, Wt, bt = (torch.tensor(a, requires_grad=True) for a in (X, layer.W, layer.b.ravel()))
theirs = F.conv2d(Xt, Wt, bt, padding=1)
print("output shapes  :", ours.shape, tuple(theirs.shape))
print(f"forward  max |difference| = {np.abs(ours - theirs.detach().numpy()).max():.1e}")
g = np.random.randn(*ours.shape)
dX = layer.backward(g)
theirs.backward(torch.tensor(g))
for name, a, b in (("dX", dX, Xt.grad), ("dW", layer.dW, Wt.grad), ("db", layer.db.ravel(), bt.grad)):
    print(f"backward max |{name} difference| = {np.abs(a - b.numpy()).max():.1e}")

# %% 2 | Max pooling, forward and backward (executed)
class MaxPool2D:
    def __init__(self, k=2): self.k = k
    def forward(self, X):
        B, C, H, W = X.shape; k = self.k
        self.shape = X.shape
        w = X.reshape(B, C, H // k, k, W // k, k).transpose(0, 1, 2, 4, 3, 5).reshape(B, C, H // k, W // k, k * k)
        self.idx = w.argmax(-1)                                  # remember which element won
        return np.take_along_axis(w, self.idx[..., None], -1)[..., 0]
    def backward(self, dout):
        B, C, H, W = self.shape; k = self.k
        g = np.zeros((*dout.shape, k * k))
        np.put_along_axis(g, self.idx[..., None], dout[..., None], -1)   # only the winner gets gradient
        return g.reshape(B, C, H // k, W // k, k, k).transpose(0, 1, 2, 4, 3, 5).reshape(B, C, H, W)
X = np.random.randn(2, 3, 8, 8); pool = MaxPool2D()
Xt = torch.tensor(X, requires_grad=True); ref = F.max_pool2d(Xt, 2)
out = pool.forward(X); ref.sum().backward()
print("shapes", out.shape, tuple(ref.shape), " forward identical:", np.array_equal(out, ref.detach().numpy()),
      " backward identical:", np.array_equal(pool.backward(np.ones_like(out)), Xt.grad.numpy()))

# %% 3 | The initial scale, predicted and measured (executed)
np.random.seed(0)
for c_in, c_out in ((3, 64), (64, 64), (256, 64)):
    layer = Conv2D(c_in, c_out, 3)
    print(f"Conv2D({c_in:3d}, {c_out}, 3): target std {np.sqrt(2 / (c_in * 9)):.4f}, actual {layer.W.std():.4f}, biases all zero: {not layer.b.any()}")

# %% 4 | How fast is it? (executed on one CPU; your milliseconds will differ)
import time
def ms(fn, n=3):
    fn(); t = time.perf_counter()
    for _ in range(n): fn()
    return (time.perf_counter() - t) / n * 1000
for shape, c in (((8, 64, 32, 32), 64), ((16, 128, 56, 56), 128)):
    X = np.random.randn(*shape); ours = Conv2D(c, c, 3, padding=1)
    conv, Xt = nn.Conv2d(c, c, 3, padding=1), torch.tensor(X, dtype=torch.float32)
    with torch.no_grad():
        a, b = ms(lambda: ours.forward(X)), ms(lambda: conv(Xt))
    macs = shape[0] * shape[2] * shape[3] * c * c * 9
    print(f"input {str(shape):18s} {macs / 1e9:5.2f} G multiply-adds   NumPy {a:7.1f} ms   nn.Conv2d {b:6.1f} ms   {a / b:5.1f}x")
