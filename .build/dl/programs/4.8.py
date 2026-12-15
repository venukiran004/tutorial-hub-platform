# %% 1 | The data (executed)
import numpy as np, torch, torch.nn as nn
from sklearn.datasets import fetch_california_housing
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
data = fetch_california_housing(data_home="sk")
X, y = data.data, data.target
print(f"{len(X):,} census blocks, {X.shape[1]} features: {', '.join(data.feature_names)}")
print(f"target in $100,000s, range [{y.min():.2f}, {y.max():.2f}], at the cap: {(y >= 5).sum():,} blocks ({(y >= 5).mean():.1%})")
raw_train, raw_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
scaler = StandardScaler().fit(raw_train)
X_train, X_test = scaler.transform(raw_train), scaler.transform(raw_test)
# %% use | hidden
The architecture
# %% after:Fit on train, transform both | Train statistics applied to both sides (executed)
print(f"train after scaling: mean {X_train.mean():+.4f}, sd {X_train.std():.4f}")
print(f"test  after scaling: mean {X_test.mean():+.4f}, sd {X_test.std():.4f}")
own = StandardScaler().fit_transform(raw_test)
print(f"test scaled by ITSELF, the leak: mean {own.mean():+.4f}, sd {own.std():.4f}")

# %% 2 | Sixty epochs, watching the test error (executed)
from sklearn.metrics import mean_absolute_error, r2_score
rmse = lambda p: np.sqrt(((p - y_test)**2).mean())
def train(Xa, Xb, epochs=60, verbose=False):
    torch.manual_seed(0)
    Xa, Xb, ya = (torch.tensor(v, dtype=torch.float32) for v in (Xa, Xb, y_train))
    model, history = HousePriceANN(), []
    opt = torch.optim.Adam(model.parameters(), lr=1e-3)
    for epoch in range(epochs):
        model.train()
        for b in torch.randperm(len(Xa)).split(256):
            opt.zero_grad(); nn.functional.mse_loss(model(Xa[b])[:, 0], ya[b]).backward(); opt.step()
        model.eval()
        with torch.no_grad(): pred = model(Xb)[:, 0].numpy()
        history.append(rmse(pred))
        if verbose and epoch in (0, 20, 40, epochs - 1):
            print(f"epoch {epoch:2d}: test RMSE {history[-1]:.4f}   R2 {r2_score(y_test, pred):.4f}")
    return pred, history
pred, history = train(X_train, X_test, verbose=True)
print(f"lowest test RMSE {min(history):.4f} at epoch {int(np.argmin(history))}")

# %% 3 | Against the baselines that matter (executed)
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import LinearRegression
rows = {"Neural network": pred, "Linear regression": LinearRegression().fit(X_train, y_train).predict(X_test),
        "Gradient boosting": HistGradientBoostingRegressor(random_state=0).fit(X_train, y_train).predict(X_test),
        "Predict the mean": np.full(len(y_test), y_train.mean())}
for name, p in rows.items():
    print(f"{name:18s} RMSE {rmse(p):.4f} (${rmse(p) * 1e5:>9,.0f})   R2 {r2_score(y_test, p):+.4f}   MAE {mean_absolute_error(y_test, p):.4f}")

# %% 4 | The same network without scaling (executed)
for name, p in (("unscaled", train(raw_train, raw_test)[0]), ("scaled  ", pred)):
    print(f"{name}: RMSE {rmse(p):.4f}   R2 {r2_score(y_test, p):.4f}")
