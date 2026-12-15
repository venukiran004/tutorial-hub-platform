/* ============================================================================
   LESSON 4.5 — Logistic Regression
   ========================================================================= */
EC.receiveLesson({
  id: "4.5",

  lede: "**Logistic regression is a linear model for the log-odds: ln(p/(1 − p)) = xᵀβ.** That one assumption gives you the sigmoid, the odds-ratio reading of every coefficient, a loss that is exactly the Bernoulli negative log-likelihood, and a gradient — Xᵀ(p − y) — that has the same shape as linear regression's. This lesson derives all four on the whiteboard, then fits the churn target three ways (gradient descent, Newton's method, and lbfgs) to the same optimum of 314.265 nats, reads the coefficients as odds ratios against the values the data was generated with, and shows the failures that are specific to this model: perfect separation, where the unpenalised coefficient runs to 130 and only a penalty stops it, and a collinear plan/fee pair that flips a sign until you look at the VIF.",

  objectives: [
    "Derive the sigmoid from the log-odds assumption, its derivative σ(1 − σ), and cross-entropy from maximum likelihood",
    "Derive the gradient Xᵀ(p − y), explain why there is no closed form, and why the loss is nevertheless convex",
    "Fit with gradient descent and Newton's method, read coefficients as odds ratios, and tune C",
    "Recognise perfect separation, the linearity-of-the-logit assumption, and the softmax extension"
  ],

  prerequisites: ["4.1", "1.4", "2.5"],

  blocks: [

    { t: "h2", n: "01", text: "From odds to the sigmoid", id: "sigmoid" },

    {"kind": "steps", "title": "From odds to the sigmoid, in one line of algebra", "caption": "The sigmoid is not chosen for its shape — it is what you get by asserting that the **log-odds** are linear and then solving for p. That is why logistic regression's coefficients are read as log-odds, and why exponentiating one gives an odds ratio rather than a probability change.", "items": [{"label": "Model the log-odds as linear", "desc": "log(p / (1 - p)) = Xb — the assumption, stated", "code": "1", "tone": "accent"}, {"label": "Exponentiate", "desc": "p / (1 - p) = exp(Xb): the odds", "code": "2", "tone": "good"}, {"label": "Solve for p", "desc": "p = 1 / (1 + exp(-Xb))", "code": "3", "tone": "good"}, {"label": "That is the sigmoid", "desc": "derived, not assumed; bounded in (0, 1) by construction", "code": "4", "tone": "violet"}, {"label": "So a coefficient is a log-odds change", "desc": "and exp(coefficient) is an odds ratio, not a probability", "code": "read", "tone": "teal"}], "t": "diagram", "id": "dg-4_5-01-0"},



























    { t: "code", lang: "text", title: "The assumption and everything it implies",
      code: `odds(p) = p / (1 - p)                          in (0, ∞): 0.2 -> 0.25,  0.5 -> 1,  0.8 -> 4
logit(p) = ln( p / (1 - p) )                    in (-∞, ∞): the natural scale for a linear model

ASSUME    logit(p) = β₀ + β₁x₁ + ... + βₚxₚ = xᵀβ          (linear in the log-odds -- not in p)

solve for p:   p / (1 - p) = e^{xᵀβ}   ⇒   p = e^{xᵀβ} / (1 + e^{xᵀβ}) = 1 / (1 + e^{-xᵀβ}) = σ(xᵀβ)

CONSEQUENCE 1   e^{βⱼ} is the odds ratio: one unit more of xⱼ multiplies the odds by e^{βⱼ}, whatever the other features are
CONSEQUENCE 2   σ'(z) = e^{-z} / (1 + e^{-z})²  =  [1 / (1 + e^{-z})] · [e^{-z} / (1 + e^{-z})]  =  σ(z) (1 - σ(z))
CONSEQUENCE 3   the decision boundary p = 0.5 is xᵀβ = 0: a hyperplane. Any other threshold t is xᵀβ = logit(t): the same hyperplane, shifted`,
      caption: "The model is linear — in the log-odds. The sigmoid is not a design choice bolted on to squash outputs into [0, 1]; it is what you get when you solve the linear log-odds assumption for p. Its derivative σ(1 − σ) is the reason the gradient in section 02 comes out clean."
    },

    { t: "viz",
      title: "The sigmoid, and one worked point",
      caption: "With β₀ = −4 and β₁ = 1.5 (hours studied → pass), three hours gives z = 0.5 and p = σ(0.5) = 0.6225. The slope there is σ(1 − σ) = 0.235 per unit of z; the steepest slope, 0.25, is at z = 0. Each extra hour multiplies the odds of passing by e^{1.5} = 4.48.",
      svg: `<svg viewBox="0 0 880 300" role="img" aria-label="The logistic sigmoid curve from z equals minus six to six, rising from near zero to near one, with the point z equals 0.5, p equals 0.62 marked and its tangent line drawn with slope 0.235.">
  <g style="stroke:var(--line)" stroke-width="1"><line x1="80" y1="250" x2="840" y2="250"/><line x1="80" y1="50" x2="80" y2="250"/><line x1="80" y1="150" x2="840" y2="150" stroke-dasharray="3 5"/><line x1="80" y1="50" x2="840" y2="50" stroke-dasharray="3 5"/></g>
  <g class="s-sub">
    <text x="72" y="254" text-anchor="end">0</text><text x="72" y="154" text-anchor="end">0.5</text><text x="72" y="54" text-anchor="end">1</text>
    <text x="76" y="270">−6</text><text x="203" y="270">−4</text><text x="329" y="270">−2</text><text x="457" y="270">0</text><text x="583" y="270">2</text><text x="709" y="270">4</text><text x="836" y="270">6</text>
    <text x="440" y="292">z = xᵀβ</text>
  </g>
  <line x1="365" y1="220" x2="618" y2="32" style="stroke:var(--warn)" stroke-width="1.4" stroke-dasharray="6 4"/>
  <polyline fill="none" style="stroke:var(--accent)" stroke-width="2.4" points="80,250 112,249 143,249 175,248 207,246 238,244 270,241 302,235 333,226 365,214 397,196 428,174 460,150 492,126 523,104 555,86 587,74 618,65 650,59 682,56 713,54 745,52 777,51 808,51 840,50"/>
  <circle cx="492" cy="126" r="5" style="fill:var(--warn)"/>
  <circle cx="460" cy="150" r="3.5" style="fill:var(--ink-3)"/>
  <g class="s-label" style="font-weight:600">
    <text x="505" y="118" style="fill:var(--warn)">z = 0.5, p = 0.6225</text>
    <text x="640" y="40" style="fill:var(--warn)">tangent: slope σ(1 − σ) = 0.235</text>
  </g>
  <text x="470" y="170" class="s-sub">z = 0: p = 0.5, slope 0.25 (the maximum)</text>
  <text x="110" y="44" class="s-label" style="fill:var(--accent);font-weight:600">p = σ(z) = 1 / (1 + e⁻ᶻ)</text>
</svg>`
    },

    { t: "dl", items: [
      ["Odds / log-odds (logit)", "p/(1 − p) and its logarithm. Logistic regression is linear on the logit scale; the sigmoid maps back to probability."],
      ["Odds ratio", "e^{βⱼ}: the multiplicative change in odds per unit of xⱼ, holding the others fixed. For a standardised feature, per standard deviation."],
      ["Log-loss / binary cross-entropy", "−Σ[y ln p + (1 − y) ln(1 − p)]: the Bernoulli negative log-likelihood. Minimising it *is* maximum likelihood."],
      ["Gradient Xᵀ(p − y)", "The same form as linear regression's Xᵀ(ŷ − y), with the predicted probability in place of the prediction. No closed form because p is non-linear in β."],
      ["Convex", "The Hessian XᵀSX with S = diag(pᵢ(1 − pᵢ)) is positive semi-definite, so any local optimum is global. Gradient descent, Newton and lbfgs all arrive at the same β."],
      ["Perfect separation", "A hyperplane classifies the training data perfectly; the likelihood rises without bound as the coefficient grows; the MLE does not exist. Regularisation fixes it."],
      ["C and alpha", "The penalty strength, in two spellings. Since scikit-learn 1.10, `LogisticRegression(alpha=λ)` sets it directly; the older `C` (still used by SVC, LIBLINEAR and most code you will read) is its inverse, C = 1/λ, deprecated for logistic regression and due to be removed in 1.14. Small C = large alpha = strong penalty. The default, alpha = 1 (C = 1), is L2 — the default model is *already* regularised."],
      ["Softmax", "The K-class generalisation: P(y = k) = e^{xᵀβₖ}/Σⱼe^{xᵀβⱼ}. `LogisticRegression` fits it directly (multinomial); one-vs-rest is the alternative."]
    ]},

    { t: "h2", n: "02", text: "The loss and its gradient, derived", id: "gradient" },

    {"kind": "flow", "title": "The gradient that falls out of the likelihood", "caption": "Write the Bernoulli likelihood, take its negative log, differentiate — and the sigmoid's derivative cancels the log's, leaving **X'(p − y)**: the features weighted by the residual, with no second-order term in sight. The same form appears in linear regression with p replaced by the prediction, which is why both fit with the same optimiser.", "cols": 3, "nodes": [{"id": "l", "label": "Bernoulli likelihood", "sub": "p^y (1-p)^(1-y) per row", "tone": "violet"}, {"id": "n", "label": "Negative log", "sub": "-[y log p + (1-y) log(1-p)]", "tone": "accent"}, {"id": "d", "label": "Differentiate", "sub": "the sigmoid's derivative cancels", "tone": "accent"}, {"id": "g", "label": "X'(p - y)", "sub": "features times residual: that is all", "tone": "good"}, {"id": "c", "label": "Convex in β", "sub": "one basin; any solver finds it", "tone": "good"}, {"id": "s", "label": "Same shape as OLS", "sub": "with p in place of the prediction", "tone": "teal"}], "edges": [["l", "n"], ["n", "d"], ["d", "g"], ["g", "c"], ["c", "s"]], "t": "diagram", "id": "dg-4_5-02-1"},













    { t: "code", lang: "text", title: "Maximum likelihood to cross-entropy to Xᵀ(p − y)",
      code: `each label is Bernoulli:   P(y | x) = p^y (1 - p)^{1 - y}          with p = σ(xᵀβ)
likelihood of n independent rows:   L(β) = Π pᵢ^{yᵢ} (1 - pᵢ)^{1 - yᵢ}
negative log-likelihood:            ℓ(β) = -Σ [ yᵢ ln pᵢ + (1 - yᵢ) ln(1 - pᵢ) ]           <- log-loss. Minimising it IS maximum likelihood.

gradient for one row, with z = xᵀβ, p = σ(z):
   ∂ℓ/∂p = -y/p + (1 - y)/(1 - p) = (p - y) / [p (1 - p)]
   ∂p/∂z = p (1 - p)                                                  <- consequence 2 of section 01
   ∂ℓ/∂z = (p - y) / [p (1 - p)] · p (1 - p) = p - y                <- the p(1 - p) cancels exactly
   ∂ℓ/∂β = (p - y) x
over all rows:   ∇ℓ = Xᵀ (p - y)                                      <- linear regression's gradient with p where ŷ was

setting ∇ℓ = 0:  Xᵀ(σ(Xβ) - y) = 0 is non-linear in β  ->  no closed form.
Hessian:  H = Xᵀ S X,  S = diag(pᵢ(1 - pᵢ))  ->  vᵀHv = Σ pᵢ(1 - pᵢ)(xᵢᵀv)² ≥ 0  ->  convex  ->  one optimum, reached by any descent method.

one step by hand (β = [-4, 1.5], x = [1, 3], y = 1):   p = 0.6225;   ∇ = (0.6225 - 1)·[1, 3] = [-0.378, -1.133]
   β ← β - α∇ moves both coefficients UP: p rises toward the label. A true positive pulls the boundary away from itself.`,
      caption: "The cancellation in the third line is why the pair (sigmoid, cross-entropy) is standard: with squared error instead, ∂ℓ/∂z would keep a factor p(1 − p) that vanishes when the model is confidently wrong — a saturated sigmoid has no gradient — and the loss would not be convex. Section 04 shows that non-convexity on six data points."
    },

    { t: "code", lang: "python", title: "Three optimisers, one optimum: the churn target on five standardised features, no penalty (executed, 863 rows, 15.4 % positive)",
      hl: [2, 5, 6, 9, 10, 13],
      code: `# gradient descent, step 0.001 on the summed gradient
# iteration      1: NLL 506.122   ||grad|| 322.2
#               10: NLL 336.852   ||grad||  66.0
#              100: NLL 314.292   ||grad||   1.16
#            1,000: NLL 314.265   ||grad||   0.000        <- converged at ~1,000 steps

# Newton's method: β ← β − H⁻¹∇ with H = XᵀSX (this is IRLS -- iteratively reweighted least squares)
# iteration 1: NLL 341.057   2: 317.280   3: 314.346   4: 314.265   5: 314.265 (||grad|| 0.09)   6: 314.265 (0.0001)     <- six steps

LogisticRegression(alpha=0).fit(Xs, y)           # lbfgs: NLL 314.265   (no penalty; was penalty=None before 1.10)
# all three:  [intercept, tenure, fee, logins, tickets, discount] = [-2.123, -0.651, -0.224, -0.758, 0.391, 0.019]
# (standardised, so these are log-odds per standard deviation; e^{-0.758} = 0.47: one sd more logins halves the odds of churning)`,
      caption: "Convexity is what lets three unrelated algorithms land on the same six numbers to three decimals. Newton's method takes six steps because it uses the curvature; gradient descent takes a thousand because it does not; lbfgs approximates the curvature from recent gradients and is the default because it scales to many features where the p × p Hessian does not. The choice of solver changes the time, never the answer."
    },


    /* trace:logit-fit — generated by .build/ml/add_traces.py; edit that script, not this block */
    {
      t: "trace",
      kind: "plot",
      title: "Gradient descent fitting a logistic regression, one snapshot at a time",
      caption: "60 points on one feature, two overlapping classes. The curve is the predicted probability of class 1 at each stage of batch gradient descent (η = 0.5).",
      xlim: [-4, 5],
      ylim: [-0.05, 1.05],
      xlabel: "x",
      ylabel: "P(y = 1)",
      hint: "Five steps",
      frames: [
        {
          label: "start",
          series: [
            {
              pts: [
                [-4.0, 0.5],
                [-3.925, 0.5],
                [-3.85, 0.5],
                [-3.775, 0.5],
                [-3.7, 0.5],
                [-3.625, 0.5],
                [-3.55, 0.5],
                [-3.475, 0.5],
                [-3.4, 0.5],
                [-3.325, 0.5],
                [-3.25, 0.5],
                [-3.175, 0.5],
                [-3.1, 0.5],
                [-3.025, 0.5],
                [-2.95, 0.5],
                [-2.875, 0.5],
                [-2.8, 0.5],
                [-2.725, 0.5],
                [-2.65, 0.5],
                [-2.575, 0.5],
                [-2.5, 0.5],
                [-2.425, 0.5],
                [-2.35, 0.5],
                [-2.275, 0.5],
                [-2.2, 0.5],
                [-2.125, 0.5],
                [-2.05, 0.5],
                [-1.975, 0.5],
                [-1.9, 0.5],
                [-1.825, 0.5],
                [-1.75, 0.5],
                [-1.675, 0.5],
                [-1.6, 0.5],
                [-1.525, 0.5],
                [-1.45, 0.5],
                [-1.375, 0.5],
                [-1.3, 0.5],
                [-1.225, 0.5],
                [-1.15, 0.5],
                [-1.075, 0.5],
                [-1.0, 0.5],
                [-0.925, 0.5],
                [-0.85, 0.5],
                [-0.775, 0.5],
                [-0.7, 0.5],
                [-0.625, 0.5],
                [-0.55, 0.5],
                [-0.475, 0.5],
                [-0.4, 0.5],
                [-0.325, 0.5],
                [-0.25, 0.5],
                [-0.175, 0.5],
                [-0.1, 0.5],
                [-0.025, 0.5],
                [0.05, 0.5],
                [0.125, 0.5],
                [0.2, 0.5],
                [0.275, 0.5],
                [0.35, 0.5],
                [0.425, 0.5],
                [0.5, 0.5],
                [0.575, 0.5],
                [0.65, 0.5],
                [0.725, 0.5],
                [0.8, 0.5],
                [0.875, 0.5],
                [0.95, 0.5],
                [1.025, 0.5],
                [1.1, 0.5],
                [1.175, 0.5],
                [1.25, 0.5],
                [1.325, 0.5],
                [1.4, 0.5],
                [1.475, 0.5],
                [1.55, 0.5],
                [1.625, 0.5],
                [1.7, 0.5],
                [1.775, 0.5],
                [1.85, 0.5],
                [1.925, 0.5],
                [2.0, 0.5],
                [2.075, 0.5],
                [2.15, 0.5],
                [2.225, 0.5],
                [2.3, 0.5],
                [2.375, 0.5],
                [2.45, 0.5],
                [2.525, 0.5],
                [2.6, 0.5],
                [2.675, 0.5],
                [2.75, 0.5],
                [2.825, 0.5],
                [2.9, 0.5],
                [2.975, 0.5],
                [3.05, 0.5],
                [3.125, 0.5],
                [3.2, 0.5],
                [3.275, 0.5],
                [3.35, 0.5],
                [3.425, 0.5],
                [3.5, 0.5],
                [3.575, 0.5],
                [3.65, 0.5],
                [3.725, 0.5],
                [3.8, 0.5],
                [3.875, 0.5],
                [3.95, 0.5],
                [4.025, 0.5],
                [4.1, 0.5],
                [4.175, 0.5],
                [4.25, 0.5],
                [4.325, 0.5],
                [4.4, 0.5],
                [4.475, 0.5],
                [4.55, 0.5],
                [4.625, 0.5],
                [4.7, 0.5],
                [4.775, 0.5],
                [4.85, 0.5],
                [4.925, 0.5],
                [5.0, 0.5]
              ],
              tone: "accent",
              label: "p(class 1)"
            }
          ],
          points: [
            { x: 1.041, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -3.556, y: 0.022, tone: "accent", r: 3 },
            { x: -0.582, y: 0.03, tone: "accent", r: 3 },
            { x: -1.568, y: 0.038, tone: "accent", r: 3 },
            { x: -1.453, y: 0.046, tone: "accent", r: 3 },
            { x: -1.216, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -3.02, y: 0.022, tone: "accent", r: 3 },
            { x: -1.232, y: 0.03, tone: "accent", r: 3 },
            { x: -1.865, y: 0.038, tone: "accent", r: 3 },
            { x: 2.323, y: 0.046, tone: "accent", r: 3 },
            { x: -0.774, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -1.353, y: 0.022, tone: "accent", r: 3 },
            { x: -1.281, y: 0.03, tone: "accent", r: 3 },
            { x: -1.668, y: 0.038, tone: "accent", r: 3 },
            { x: -2.055, y: 0.046, tone: "accent", r: 3 },
            { x: -1.391, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -0.518, y: 0.022, tone: "accent", r: 3 },
            { x: -1.239, y: 0.03, tone: "accent", r: 3 },
            { x: -0.042, y: 0.038, tone: "accent", r: 3 },
            { x: -1.2, y: 0.046, tone: "accent", r: 3 },
            { x: -0.976, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: 0.546, y: 0.022, tone: "accent", r: 3 },
            { x: -0.455, y: 0.03, tone: "accent", r: 3 },
            { x: -1.505, y: 0.038, tone: "accent", r: 3 },
            { x: -1.183, y: 0.046, tone: "accent", r: 3 },
            { x: -0.459, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: 0.935, y: 0.022, tone: "accent", r: 3 },
            { x: -1.27, y: 0.03, tone: "accent", r: 3 },
            { x: -1.244, y: 0.038, tone: "accent", r: 3 },
            { x: 0.002, y: 0.046, tone: "accent", r: 3 },
            { x: 0.614, y: 0.954, tone: "crit", r: 3 },
            { x: 1.208, y: 0.962, tone: "crit", r: 3 },
            { x: 2.383, y: 0.97, tone: "crit", r: 3 },
            { x: 2.08, y: 0.978, tone: "crit", r: 3 },
            { x: 1.592, y: 0.986, tone: "crit", r: 3 },
            { x: 2.17, y: 0.954, tone: "crit", r: 3 },
            { x: -1.328, y: 0.962, tone: "crit", r: 3 },
            { x: 2.521, y: 0.97, tone: "crit", r: 3 },
            { x: 0.54, y: 0.978, tone: "crit", r: 3 },
            { x: -0.169, y: 0.986, tone: "crit", r: 3 },
            { x: 1.776, y: 0.954, tone: "crit", r: 3 },
            { x: 2.201, y: 0.962, tone: "crit", r: 3 },
            { x: 1.055, y: 0.97, tone: "crit", r: 3 },
            { x: 0.424, y: 0.978, tone: "crit", r: 3 },
            { x: 1.526, y: 0.986, tone: "crit", r: 3 },
            { x: 1.447, y: 0.954, tone: "crit", r: 3 },
            { x: 2.906, y: 0.962, tone: "crit", r: 3 },
            { x: 2.247, y: 0.97, tone: "crit", r: 3 },
            { x: 1.694, y: 0.978, tone: "crit", r: 3 },
            { x: 2.612, y: 0.986, tone: "crit", r: 3 },
            { x: 1.294, y: 0.954, tone: "crit", r: 3 },
            { x: 0.574, y: 0.962, tone: "crit", r: 3 },
            { x: 2.084, y: 0.97, tone: "crit", r: 3 },
            { x: 2.083, y: 0.978, tone: "crit", r: 3 },
            { x: 1.285, y: 0.986, tone: "crit", r: 3 },
            { x: 0.717, y: 0.954, tone: "crit", r: 3 },
            { x: 1.729, y: 0.962, tone: "crit", r: 3 },
            { x: -0.994, y: 0.97, tone: "crit", r: 3 },
            { x: 2.19, y: 0.978, tone: "crit", r: 3 },
            { x: 1.991, y: 0.986, tone: "crit", r: 3 }
          ],
          hlines: [{ y: 0.5, tone: "muted" }],
          vars: "w = 0.000   b = 0.000   log-loss = 0.693   accuracy = 50%",
          note: "**Start at w = 0, b = 0: the model says 0.5 for everyone.** Log-loss is ln 2 = 0.693, the loss of a coin flip. Class-0 points are drawn along the bottom and class-1 points along the top, each at its x. Gradient descent with η = 0.5 now nudges w and b to lower the loss."
        },
        {
          label: "step 5",
          series: [
            {
              pts: [
                [-4.0, 0.0306],
                [-3.925, 0.0326],
                [-3.85, 0.0346],
                [-3.775, 0.0368],
                [-3.7, 0.0392],
                [-3.625, 0.0417],
                [-3.55, 0.0443],
                [-3.475, 0.0471],
                [-3.4, 0.05],
                [-3.325, 0.0531],
                [-3.25, 0.0564],
                [-3.175, 0.0599],
                [-3.1, 0.0636],
                [-3.025, 0.0675],
                [-2.95, 0.0717],
                [-2.875, 0.0761],
                [-2.8, 0.0807],
                [-2.725, 0.0855],
                [-2.65, 0.0907],
                [-2.575, 0.0961],
                [-2.5, 0.1017],
                [-2.425, 0.1077],
                [-2.35, 0.114],
                [-2.275, 0.1206],
                [-2.2, 0.1276],
                [-2.125, 0.1349],
                [-2.05, 0.1425],
                [-1.975, 0.1505],
                [-1.9, 0.1588],
                [-1.825, 0.1675],
                [-1.75, 0.1766],
                [-1.675, 0.1861],
                [-1.6, 0.196],
                [-1.525, 0.2062],
                [-1.45, 0.2169],
                [-1.375, 0.2279],
                [-1.3, 0.2394],
                [-1.225, 0.2512],
                [-1.15, 0.2634],
                [-1.075, 0.276],
                [-1.0, 0.2889],
                [-0.925, 0.3022],
                [-0.85, 0.3158],
                [-0.775, 0.3298],
                [-0.7, 0.344],
                [-0.625, 0.3586],
                [-0.55, 0.3734],
                [-0.475, 0.3885],
                [-0.4, 0.4037],
                [-0.325, 0.4192],
                [-0.25, 0.4348],
                [-0.175, 0.4506],
                [-0.1, 0.4664],
                [-0.025, 0.4824],
                [0.05, 0.4983],
                [0.125, 0.5143],
                [0.2, 0.5302],
                [0.275, 0.5461],
                [0.35, 0.5619],
                [0.425, 0.5775],
                [0.5, 0.593],
                [0.575, 0.6083],
                [0.65, 0.6234],
                [0.725, 0.6383],
                [0.8, 0.6529],
                [0.875, 0.6672],
                [0.95, 0.6813],
                [1.025, 0.695],
                [1.1, 0.7083],
                [1.175, 0.7213],
                [1.25, 0.734],
                [1.325, 0.7463],
                [1.4, 0.7582],
                [1.475, 0.7697],
                [1.55, 0.7808],
                [1.625, 0.7915],
                [1.7, 0.8019],
                [1.775, 0.8118],
                [1.85, 0.8214],
                [1.925, 0.8306],
                [2.0, 0.8394],
                [2.075, 0.8478],
                [2.15, 0.8559],
                [2.225, 0.8636],
                [2.3, 0.8709],
                [2.375, 0.8779],
                [2.45, 0.8846],
                [2.525, 0.891],
                [2.6, 0.897],
                [2.675, 0.9028],
                [2.75, 0.9082],
                [2.825, 0.9134],
                [2.9, 0.9183],
                [2.975, 0.923],
                [3.05, 0.9274],
                [3.125, 0.9316],
                [3.2, 0.9356],
                [3.275, 0.9393],
                [3.35, 0.9428],
                [3.425, 0.9462],
                [3.5, 0.9493],
                [3.575, 0.9523],
                [3.65, 0.9551],
                [3.725, 0.9578],
                [3.8, 0.9603],
                [3.875, 0.9627],
                [3.95, 0.9649],
                [4.025, 0.967],
                [4.1, 0.969],
                [4.175, 0.9708],
                [4.25, 0.9726],
                [4.325, 0.9742],
                [4.4, 0.9758],
                [4.475, 0.9773],
                [4.55, 0.9786],
                [4.625, 0.9799],
                [4.7, 0.9812],
                [4.775, 0.9823],
                [4.85, 0.9834],
                [4.925, 0.9844],
                [5.0, 0.9853]
              ],
              tone: "accent",
              label: "p(class 1)"
            }
          ],
          points: [
            { x: 1.041, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -3.556, y: 0.022, tone: "accent", r: 3 },
            { x: -0.582, y: 0.03, tone: "accent", r: 3 },
            { x: -1.568, y: 0.038, tone: "accent", r: 3 },
            { x: -1.453, y: 0.046, tone: "accent", r: 3 },
            { x: -1.216, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -3.02, y: 0.022, tone: "accent", r: 3 },
            { x: -1.232, y: 0.03, tone: "accent", r: 3 },
            { x: -1.865, y: 0.038, tone: "accent", r: 3 },
            { x: 2.323, y: 0.046, tone: "accent", r: 3 },
            { x: -0.774, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -1.353, y: 0.022, tone: "accent", r: 3 },
            { x: -1.281, y: 0.03, tone: "accent", r: 3 },
            { x: -1.668, y: 0.038, tone: "accent", r: 3 },
            { x: -2.055, y: 0.046, tone: "accent", r: 3 },
            { x: -1.391, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -0.518, y: 0.022, tone: "accent", r: 3 },
            { x: -1.239, y: 0.03, tone: "accent", r: 3 },
            { x: -0.042, y: 0.038, tone: "accent", r: 3 },
            { x: -1.2, y: 0.046, tone: "accent", r: 3 },
            { x: -0.976, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: 0.546, y: 0.022, tone: "accent", r: 3 },
            { x: -0.455, y: 0.03, tone: "accent", r: 3 },
            { x: -1.505, y: 0.038, tone: "accent", r: 3 },
            { x: -1.183, y: 0.046, tone: "accent", r: 3 },
            { x: -0.459, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: 0.935, y: 0.022, tone: "accent", r: 3 },
            { x: -1.27, y: 0.03, tone: "accent", r: 3 },
            { x: -1.244, y: 0.038, tone: "accent", r: 3 },
            { x: 0.002, y: 0.046, tone: "accent", r: 3 },
            { x: 0.614, y: 0.954, tone: "crit", r: 3 },
            { x: 1.208, y: 0.962, tone: "crit", r: 3 },
            { x: 2.383, y: 0.97, tone: "crit", r: 3 },
            { x: 2.08, y: 0.978, tone: "crit", r: 3 },
            { x: 1.592, y: 0.986, tone: "crit", r: 3 },
            { x: 2.17, y: 0.954, tone: "crit", r: 3 },
            { x: -1.328, y: 0.962, tone: "crit", r: 3 },
            { x: 2.521, y: 0.97, tone: "crit", r: 3 },
            { x: 0.54, y: 0.978, tone: "crit", r: 3 },
            { x: -0.169, y: 0.986, tone: "crit", r: 3 },
            { x: 1.776, y: 0.954, tone: "crit", r: 3 },
            { x: 2.201, y: 0.962, tone: "crit", r: 3 },
            { x: 1.055, y: 0.97, tone: "crit", r: 3 },
            { x: 0.424, y: 0.978, tone: "crit", r: 3 },
            { x: 1.526, y: 0.986, tone: "crit", r: 3 },
            { x: 1.447, y: 0.954, tone: "crit", r: 3 },
            { x: 2.906, y: 0.962, tone: "crit", r: 3 },
            { x: 2.247, y: 0.97, tone: "crit", r: 3 },
            { x: 1.694, y: 0.978, tone: "crit", r: 3 },
            { x: 2.612, y: 0.986, tone: "crit", r: 3 },
            { x: 1.294, y: 0.954, tone: "crit", r: 3 },
            { x: 0.574, y: 0.962, tone: "crit", r: 3 },
            { x: 2.084, y: 0.97, tone: "crit", r: 3 },
            { x: 2.083, y: 0.978, tone: "crit", r: 3 },
            { x: 1.285, y: 0.986, tone: "crit", r: 3 },
            { x: 0.717, y: 0.954, tone: "crit", r: 3 },
            { x: 1.729, y: 0.962, tone: "crit", r: 3 },
            { x: -0.994, y: 0.97, tone: "crit", r: 3 },
            { x: 2.19, y: 0.978, tone: "crit", r: 3 },
            { x: 1.991, y: 0.986, tone: "crit", r: 3 }
          ],
          hlines: [{ y: 0.5, tone: "muted" }],
          vlines: [{ x: 0.058, tone: "warn", label: "p = 0.5" }],
          vars: "w = 0.851   b = -0.049   log-loss = 0.397   accuracy = 88%",
          note: "**After 5 steps the curve has tilted.** w = 0.85: higher x now means higher probability. Log-loss has fallen to 0.397, and thresholding at 0.5 already classifies 88% of the points correctly."
        },
        {
          label: "step 25",
          series: [
            {
              pts: [
                [-4.0, 0.0025],
                [-3.925, 0.0028],
                [-3.85, 0.0031],
                [-3.775, 0.0034],
                [-3.7, 0.0038],
                [-3.625, 0.0043],
                [-3.55, 0.0047],
                [-3.475, 0.0053],
                [-3.4, 0.0059],
                [-3.325, 0.0065],
                [-3.25, 0.0073],
                [-3.175, 0.0081],
                [-3.1, 0.009],
                [-3.025, 0.01],
                [-2.95, 0.0111],
                [-2.875, 0.0124],
                [-2.8, 0.0138],
                [-2.725, 0.0153],
                [-2.65, 0.017],
                [-2.575, 0.0189],
                [-2.5, 0.021],
                [-2.425, 0.0233],
                [-2.35, 0.0259],
                [-2.275, 0.0288],
                [-2.2, 0.0319],
                [-2.125, 0.0354],
                [-2.05, 0.0393],
                [-1.975, 0.0435],
                [-1.9, 0.0483],
                [-1.825, 0.0534],
                [-1.75, 0.0591],
                [-1.675, 0.0654],
                [-1.6, 0.0723],
                [-1.525, 0.0799],
                [-1.45, 0.0881],
                [-1.375, 0.0972],
                [-1.3, 0.107],
                [-1.225, 0.1177],
                [-1.15, 0.1294],
                [-1.075, 0.142],
                [-1.0, 0.1556],
                [-0.925, 0.1702],
                [-0.85, 0.1859],
                [-0.775, 0.2028],
                [-0.7, 0.2207],
                [-0.625, 0.2397],
                [-0.55, 0.2599],
                [-0.475, 0.2811],
                [-0.4, 0.3033],
                [-0.325, 0.3265],
                [-0.25, 0.3506],
                [-0.175, 0.3754],
                [-0.1, 0.401],
                [-0.025, 0.427],
                [0.05, 0.4535],
                [0.125, 0.4803],
                [0.2, 0.5071],
                [0.275, 0.534],
                [0.35, 0.5606],
                [0.425, 0.5869],
                [0.5, 0.6127],
                [0.575, 0.6379],
                [0.65, 0.6623],
                [0.725, 0.6859],
                [0.8, 0.7086],
                [0.875, 0.7303],
                [0.95, 0.751],
                [1.025, 0.7705],
                [1.1, 0.789],
                [1.175, 0.8063],
                [1.25, 0.8226],
                [1.325, 0.8377],
                [1.4, 0.8518],
                [1.475, 0.8649],
                [1.55, 0.877],
                [1.625, 0.8881],
                [1.7, 0.8983],
                [1.775, 0.9077],
                [1.85, 0.9164],
                [1.925, 0.9242],
                [2.0, 0.9314],
                [2.075, 0.938],
                [2.15, 0.944],
                [2.225, 0.9494],
                [2.3, 0.9543],
                [2.375, 0.9588],
                [2.45, 0.9628],
                [2.525, 0.9665],
                [2.6, 0.9698],
                [2.675, 0.9728],
                [2.75, 0.9755],
                [2.825, 0.9779],
                [2.9, 0.9801],
                [2.975, 0.9821],
                [3.05, 0.9839],
                [3.125, 0.9855],
                [3.2, 0.987],
                [3.275, 0.9883],
                [3.35, 0.9895],
                [3.425, 0.9905],
                [3.5, 0.9915],
                [3.575, 0.9924],
                [3.65, 0.9931],
                [3.725, 0.9938],
                [3.8, 0.9945],
                [3.875, 0.995],
                [3.95, 0.9955],
                [4.025, 0.996],
                [4.1, 0.9964],
                [4.175, 0.9968],
                [4.25, 0.9971],
                [4.325, 0.9974],
                [4.4, 0.9976],
                [4.475, 0.9979],
                [4.55, 0.9981],
                [4.625, 0.9983],
                [4.7, 0.9985],
                [4.775, 0.9986],
                [4.85, 0.9988],
                [4.925, 0.9989],
                [5.0, 0.999]
              ],
              tone: "accent",
              label: "p(class 1)"
            }
          ],
          points: [
            { x: 1.041, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -3.556, y: 0.022, tone: "accent", r: 3 },
            { x: -0.582, y: 0.03, tone: "accent", r: 3 },
            { x: -1.568, y: 0.038, tone: "accent", r: 3 },
            { x: -1.453, y: 0.046, tone: "accent", r: 3 },
            { x: -1.216, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -3.02, y: 0.022, tone: "accent", r: 3 },
            { x: -1.232, y: 0.03, tone: "accent", r: 3 },
            { x: -1.865, y: 0.038, tone: "accent", r: 3 },
            { x: 2.323, y: 0.046, tone: "accent", r: 3 },
            { x: -0.774, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -1.353, y: 0.022, tone: "accent", r: 3 },
            { x: -1.281, y: 0.03, tone: "accent", r: 3 },
            { x: -1.668, y: 0.038, tone: "accent", r: 3 },
            { x: -2.055, y: 0.046, tone: "accent", r: 3 },
            { x: -1.391, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -0.518, y: 0.022, tone: "accent", r: 3 },
            { x: -1.239, y: 0.03, tone: "accent", r: 3 },
            { x: -0.042, y: 0.038, tone: "accent", r: 3 },
            { x: -1.2, y: 0.046, tone: "accent", r: 3 },
            { x: -0.976, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: 0.546, y: 0.022, tone: "accent", r: 3 },
            { x: -0.455, y: 0.03, tone: "accent", r: 3 },
            { x: -1.505, y: 0.038, tone: "accent", r: 3 },
            { x: -1.183, y: 0.046, tone: "accent", r: 3 },
            { x: -0.459, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: 0.935, y: 0.022, tone: "accent", r: 3 },
            { x: -1.27, y: 0.03, tone: "accent", r: 3 },
            { x: -1.244, y: 0.038, tone: "accent", r: 3 },
            { x: 0.002, y: 0.046, tone: "accent", r: 3 },
            { x: 0.614, y: 0.954, tone: "crit", r: 3 },
            { x: 1.208, y: 0.962, tone: "crit", r: 3 },
            { x: 2.383, y: 0.97, tone: "crit", r: 3 },
            { x: 2.08, y: 0.978, tone: "crit", r: 3 },
            { x: 1.592, y: 0.986, tone: "crit", r: 3 },
            { x: 2.17, y: 0.954, tone: "crit", r: 3 },
            { x: -1.328, y: 0.962, tone: "crit", r: 3 },
            { x: 2.521, y: 0.97, tone: "crit", r: 3 },
            { x: 0.54, y: 0.978, tone: "crit", r: 3 },
            { x: -0.169, y: 0.986, tone: "crit", r: 3 },
            { x: 1.776, y: 0.954, tone: "crit", r: 3 },
            { x: 2.201, y: 0.962, tone: "crit", r: 3 },
            { x: 1.055, y: 0.97, tone: "crit", r: 3 },
            { x: 0.424, y: 0.978, tone: "crit", r: 3 },
            { x: 1.526, y: 0.986, tone: "crit", r: 3 },
            { x: 1.447, y: 0.954, tone: "crit", r: 3 },
            { x: 2.906, y: 0.962, tone: "crit", r: 3 },
            { x: 2.247, y: 0.97, tone: "crit", r: 3 },
            { x: 1.694, y: 0.978, tone: "crit", r: 3 },
            { x: 2.612, y: 0.986, tone: "crit", r: 3 },
            { x: 1.294, y: 0.954, tone: "crit", r: 3 },
            { x: 0.574, y: 0.962, tone: "crit", r: 3 },
            { x: 2.084, y: 0.97, tone: "crit", r: 3 },
            { x: 2.083, y: 0.978, tone: "crit", r: 3 },
            { x: 1.285, y: 0.986, tone: "crit", r: 3 },
            { x: 0.717, y: 0.954, tone: "crit", r: 3 },
            { x: 1.729, y: 0.962, tone: "crit", r: 3 },
            { x: -0.994, y: 0.97, tone: "crit", r: 3 },
            { x: 2.19, y: 0.978, tone: "crit", r: 3 },
            { x: 1.991, y: 0.986, tone: "crit", r: 3 }
          ],
          hlines: [{ y: 0.5, tone: "muted" }],
          vlines: [{ x: 0.18, tone: "warn", label: "p = 0.5" }],
          vars: "w = 1.434   b = -0.258   log-loss = 0.348   accuracy = 88%",
          note: "**After 25 steps the S-shape is clear.** The steepness w = 1.43 sets how quickly the probability moves from 0 to 1; the midpoint, where p = 0.5, sits at x = −b/w = 0.18. Log-loss 0.348."
        },
        {
          label: "step 100",
          series: [
            {
              pts: [
                [-4.0, 0.0012],
                [-3.925, 0.0014],
                [-3.85, 0.0015],
                [-3.775, 0.0017],
                [-3.7, 0.0019],
                [-3.625, 0.0022],
                [-3.55, 0.0025],
                [-3.475, 0.0028],
                [-3.4, 0.0031],
                [-3.325, 0.0035],
                [-3.25, 0.0039],
                [-3.175, 0.0044],
                [-3.1, 0.005],
                [-3.025, 0.0056],
                [-2.95, 0.0063],
                [-2.875, 0.0071],
                [-2.8, 0.008],
                [-2.725, 0.009],
                [-2.65, 0.0101],
                [-2.575, 0.0113],
                [-2.5, 0.0127],
                [-2.425, 0.0143],
                [-2.35, 0.0161],
                [-2.275, 0.0181],
                [-2.2, 0.0203],
                [-2.125, 0.0228],
                [-2.05, 0.0256],
                [-1.975, 0.0287],
                [-1.9, 0.0322],
                [-1.825, 0.0361],
                [-1.75, 0.0405],
                [-1.675, 0.0453],
                [-1.6, 0.0507],
                [-1.525, 0.0567],
                [-1.45, 0.0634],
                [-1.375, 0.0708],
                [-1.3, 0.079],
                [-1.225, 0.0881],
                [-1.15, 0.0981],
                [-1.075, 0.1091],
                [-1.0, 0.1211],
                [-0.925, 0.1343],
                [-0.85, 0.1487],
                [-0.775, 0.1643],
                [-0.7, 0.1812],
                [-0.625, 0.1994],
                [-0.55, 0.219],
                [-0.475, 0.2399],
                [-0.4, 0.2622],
                [-0.325, 0.2857],
                [-0.25, 0.3105],
                [-0.175, 0.3364],
                [-0.1, 0.3633],
                [-0.025, 0.3911],
                [0.05, 0.4196],
                [0.125, 0.4487],
                [0.2, 0.4781],
                [0.275, 0.5077],
                [0.35, 0.5373],
                [0.425, 0.5665],
                [0.5, 0.5954],
                [0.575, 0.6235],
                [0.65, 0.6509],
                [0.725, 0.6773],
                [0.8, 0.7026],
                [0.875, 0.7267],
                [0.95, 0.7496],
                [1.025, 0.7712],
                [1.1, 0.7914],
                [1.175, 0.8103],
                [1.25, 0.8278],
                [1.325, 0.844],
                [1.4, 0.859],
                [1.475, 0.8727],
                [1.55, 0.8853],
                [1.625, 0.8968],
                [1.7, 0.9073],
                [1.775, 0.9167],
                [1.85, 0.9254],
                [1.925, 0.9331],
                [2.0, 0.9401],
                [2.075, 0.9465],
                [2.15, 0.9522],
                [2.225, 0.9573],
                [2.3, 0.9619],
                [2.375, 0.966],
                [2.45, 0.9697],
                [2.525, 0.973],
                [2.6, 0.9759],
                [2.675, 0.9785],
                [2.75, 0.9809],
                [2.825, 0.983],
                [2.9, 0.9849],
                [2.975, 0.9865],
                [3.05, 0.988],
                [3.125, 0.9893],
                [3.2, 0.9905],
                [3.275, 0.9916],
                [3.35, 0.9925],
                [3.425, 0.9933],
                [3.5, 0.9941],
                [3.575, 0.9947],
                [3.65, 0.9953],
                [3.725, 0.9958],
                [3.8, 0.9963],
                [3.875, 0.9967],
                [3.95, 0.9971],
                [4.025, 0.9974],
                [4.1, 0.9977],
                [4.175, 0.9979],
                [4.25, 0.9982],
                [4.325, 0.9984],
                [4.4, 0.9986],
                [4.475, 0.9987],
                [4.55, 0.9989],
                [4.625, 0.999],
                [4.7, 0.9991],
                [4.775, 0.9992],
                [4.85, 0.9993],
                [4.925, 0.9994],
                [5.0, 0.9994]
              ],
              tone: "accent",
              label: "p(class 1)"
            }
          ],
          points: [
            { x: 1.041, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -3.556, y: 0.022, tone: "accent", r: 3 },
            { x: -0.582, y: 0.03, tone: "accent", r: 3 },
            { x: -1.568, y: 0.038, tone: "accent", r: 3 },
            { x: -1.453, y: 0.046, tone: "accent", r: 3 },
            { x: -1.216, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -3.02, y: 0.022, tone: "accent", r: 3 },
            { x: -1.232, y: 0.03, tone: "accent", r: 3 },
            { x: -1.865, y: 0.038, tone: "accent", r: 3 },
            { x: 2.323, y: 0.046, tone: "accent", r: 3 },
            { x: -0.774, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -1.353, y: 0.022, tone: "accent", r: 3 },
            { x: -1.281, y: 0.03, tone: "accent", r: 3 },
            { x: -1.668, y: 0.038, tone: "accent", r: 3 },
            { x: -2.055, y: 0.046, tone: "accent", r: 3 },
            { x: -1.391, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -0.518, y: 0.022, tone: "accent", r: 3 },
            { x: -1.239, y: 0.03, tone: "accent", r: 3 },
            { x: -0.042, y: 0.038, tone: "accent", r: 3 },
            { x: -1.2, y: 0.046, tone: "accent", r: 3 },
            { x: -0.976, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: 0.546, y: 0.022, tone: "accent", r: 3 },
            { x: -0.455, y: 0.03, tone: "accent", r: 3 },
            { x: -1.505, y: 0.038, tone: "accent", r: 3 },
            { x: -1.183, y: 0.046, tone: "accent", r: 3 },
            { x: -0.459, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: 0.935, y: 0.022, tone: "accent", r: 3 },
            { x: -1.27, y: 0.03, tone: "accent", r: 3 },
            { x: -1.244, y: 0.038, tone: "accent", r: 3 },
            { x: 0.002, y: 0.046, tone: "accent", r: 3 },
            { x: 0.614, y: 0.954, tone: "crit", r: 3 },
            { x: 1.208, y: 0.962, tone: "crit", r: 3 },
            { x: 2.383, y: 0.97, tone: "crit", r: 3 },
            { x: 2.08, y: 0.978, tone: "crit", r: 3 },
            { x: 1.592, y: 0.986, tone: "crit", r: 3 },
            { x: 2.17, y: 0.954, tone: "crit", r: 3 },
            { x: -1.328, y: 0.962, tone: "crit", r: 3 },
            { x: 2.521, y: 0.97, tone: "crit", r: 3 },
            { x: 0.54, y: 0.978, tone: "crit", r: 3 },
            { x: -0.169, y: 0.986, tone: "crit", r: 3 },
            { x: 1.776, y: 0.954, tone: "crit", r: 3 },
            { x: 2.201, y: 0.962, tone: "crit", r: 3 },
            { x: 1.055, y: 0.97, tone: "crit", r: 3 },
            { x: 0.424, y: 0.978, tone: "crit", r: 3 },
            { x: 1.526, y: 0.986, tone: "crit", r: 3 },
            { x: 1.447, y: 0.954, tone: "crit", r: 3 },
            { x: 2.906, y: 0.962, tone: "crit", r: 3 },
            { x: 2.247, y: 0.97, tone: "crit", r: 3 },
            { x: 1.694, y: 0.978, tone: "crit", r: 3 },
            { x: 2.612, y: 0.986, tone: "crit", r: 3 },
            { x: 1.294, y: 0.954, tone: "crit", r: 3 },
            { x: 0.574, y: 0.962, tone: "crit", r: 3 },
            { x: 2.084, y: 0.97, tone: "crit", r: 3 },
            { x: 2.083, y: 0.978, tone: "crit", r: 3 },
            { x: 1.285, y: 0.986, tone: "crit", r: 3 },
            { x: 0.717, y: 0.954, tone: "crit", r: 3 },
            { x: 1.729, y: 0.962, tone: "crit", r: 3 },
            { x: -0.994, y: 0.97, tone: "crit", r: 3 },
            { x: 2.19, y: 0.978, tone: "crit", r: 3 },
            { x: 1.991, y: 0.986, tone: "crit", r: 3 }
          ],
          hlines: [{ y: 0.5, tone: "muted" }],
          vlines: [{ x: 0.255, tone: "warn", label: "p = 0.5" }],
          vars: "w = 1.579   b = -0.403   log-loss = 0.346   accuracy = 88%",
          note: "**After 100 steps, little is changing.** Log-loss 0.346; accuracy 88%. The decision boundary is a single point on this axis, x = 0.26; in two dimensions it would be a line, which is why logistic regression is a linear classifier even though its output curve is not straight."
        },
        {
          label: "step 2000",
          series: [
            {
              pts: [
                [-4.0, 0.0012],
                [-3.925, 0.0013],
                [-3.85, 0.0015],
                [-3.775, 0.0017],
                [-3.7, 0.0019],
                [-3.625, 0.0021],
                [-3.55, 0.0024],
                [-3.475, 0.0027],
                [-3.4, 0.0031],
                [-3.325, 0.0034],
                [-3.25, 0.0039],
                [-3.175, 0.0044],
                [-3.1, 0.0049],
                [-3.025, 0.0055],
                [-2.95, 0.0062],
                [-2.875, 0.007],
                [-2.8, 0.0079],
                [-2.725, 0.0088],
                [-2.65, 0.01],
                [-2.575, 0.0112],
                [-2.5, 0.0126],
                [-2.425, 0.0141],
                [-2.35, 0.0159],
                [-2.275, 0.0179],
                [-2.2, 0.0201],
                [-2.125, 0.0225],
                [-2.05, 0.0253],
                [-1.975, 0.0284],
                [-1.9, 0.0319],
                [-1.825, 0.0357],
                [-1.75, 0.0401],
                [-1.675, 0.0449],
                [-1.6, 0.0502],
                [-1.525, 0.0562],
                [-1.45, 0.0629],
                [-1.375, 0.0702],
                [-1.3, 0.0784],
                [-1.225, 0.0874],
                [-1.15, 0.0973],
                [-1.075, 0.1082],
                [-1.0, 0.1202],
                [-0.925, 0.1334],
                [-0.85, 0.1477],
                [-0.775, 0.1632],
                [-0.7, 0.1801],
                [-0.625, 0.1983],
                [-0.55, 0.2178],
                [-0.475, 0.2387],
                [-0.4, 0.2609],
                [-0.325, 0.2844],
                [-0.25, 0.3092],
                [-0.175, 0.3351],
                [-0.1, 0.362],
                [-0.025, 0.3898],
                [0.05, 0.4184],
                [0.125, 0.4475],
                [0.2, 0.477],
                [0.275, 0.5066],
                [0.35, 0.5362],
                [0.425, 0.5656],
                [0.5, 0.5945],
                [0.575, 0.6227],
                [0.65, 0.6502],
                [0.725, 0.6766],
                [0.8, 0.702],
                [0.875, 0.7262],
                [0.95, 0.7492],
                [1.025, 0.7708],
                [1.1, 0.7911],
                [1.175, 0.81],
                [1.25, 0.8276],
                [1.325, 0.8439],
                [1.4, 0.8589],
                [1.475, 0.8727],
                [1.55, 0.8853],
                [1.625, 0.8968],
                [1.7, 0.9073],
                [1.775, 0.9168],
                [1.85, 0.9254],
                [1.925, 0.9332],
                [2.0, 0.9402],
                [2.075, 0.9465],
                [2.15, 0.9522],
                [2.225, 0.9573],
                [2.3, 0.9619],
                [2.375, 0.966],
                [2.45, 0.9697],
                [2.525, 0.973],
                [2.6, 0.976],
                [2.675, 0.9786],
                [2.75, 0.981],
                [2.825, 0.983],
                [2.9, 0.9849],
                [2.975, 0.9866],
                [3.05, 0.9881],
                [3.125, 0.9894],
                [3.2, 0.9906],
                [3.275, 0.9916],
                [3.35, 0.9925],
                [3.425, 0.9934],
                [3.5, 0.9941],
                [3.575, 0.9948],
                [3.65, 0.9953],
                [3.725, 0.9959],
                [3.8, 0.9963],
                [3.875, 0.9967],
                [3.95, 0.9971],
                [4.025, 0.9974],
                [4.1, 0.9977],
                [4.175, 0.998],
                [4.25, 0.9982],
                [4.325, 0.9984],
                [4.4, 0.9986],
                [4.475, 0.9987],
                [4.55, 0.9989],
                [4.625, 0.999],
                [4.7, 0.9991],
                [4.775, 0.9992],
                [4.85, 0.9993],
                [4.925, 0.9994],
                [5.0, 0.9994]
              ],
              tone: "accent",
              label: "p(class 1)"
            }
          ],
          points: [
            { x: 1.041, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -3.556, y: 0.022, tone: "accent", r: 3 },
            { x: -0.582, y: 0.03, tone: "accent", r: 3 },
            { x: -1.568, y: 0.038, tone: "accent", r: 3 },
            { x: -1.453, y: 0.046, tone: "accent", r: 3 },
            { x: -1.216, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -3.02, y: 0.022, tone: "accent", r: 3 },
            { x: -1.232, y: 0.03, tone: "accent", r: 3 },
            { x: -1.865, y: 0.038, tone: "accent", r: 3 },
            { x: 2.323, y: 0.046, tone: "accent", r: 3 },
            { x: -0.774, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -1.353, y: 0.022, tone: "accent", r: 3 },
            { x: -1.281, y: 0.03, tone: "accent", r: 3 },
            { x: -1.668, y: 0.038, tone: "accent", r: 3 },
            { x: -2.055, y: 0.046, tone: "accent", r: 3 },
            { x: -1.391, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: -0.518, y: 0.022, tone: "accent", r: 3 },
            { x: -1.239, y: 0.03, tone: "accent", r: 3 },
            { x: -0.042, y: 0.038, tone: "accent", r: 3 },
            { x: -1.2, y: 0.046, tone: "accent", r: 3 },
            { x: -0.976, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: 0.546, y: 0.022, tone: "accent", r: 3 },
            { x: -0.455, y: 0.03, tone: "accent", r: 3 },
            { x: -1.505, y: 0.038, tone: "accent", r: 3 },
            { x: -1.183, y: 0.046, tone: "accent", r: 3 },
            { x: -0.459, y: 0.013999999999999999, tone: "accent", r: 3 },
            { x: 0.935, y: 0.022, tone: "accent", r: 3 },
            { x: -1.27, y: 0.03, tone: "accent", r: 3 },
            { x: -1.244, y: 0.038, tone: "accent", r: 3 },
            { x: 0.002, y: 0.046, tone: "accent", r: 3 },
            { x: 0.614, y: 0.954, tone: "crit", r: 3 },
            { x: 1.208, y: 0.962, tone: "crit", r: 3 },
            { x: 2.383, y: 0.97, tone: "crit", r: 3 },
            { x: 2.08, y: 0.978, tone: "crit", r: 3 },
            { x: 1.592, y: 0.986, tone: "crit", r: 3 },
            { x: 2.17, y: 0.954, tone: "crit", r: 3 },
            { x: -1.328, y: 0.962, tone: "crit", r: 3 },
            { x: 2.521, y: 0.97, tone: "crit", r: 3 },
            { x: 0.54, y: 0.978, tone: "crit", r: 3 },
            { x: -0.169, y: 0.986, tone: "crit", r: 3 },
            { x: 1.776, y: 0.954, tone: "crit", r: 3 },
            { x: 2.201, y: 0.962, tone: "crit", r: 3 },
            { x: 1.055, y: 0.97, tone: "crit", r: 3 },
            { x: 0.424, y: 0.978, tone: "crit", r: 3 },
            { x: 1.526, y: 0.986, tone: "crit", r: 3 },
            { x: 1.447, y: 0.954, tone: "crit", r: 3 },
            { x: 2.906, y: 0.962, tone: "crit", r: 3 },
            { x: 2.247, y: 0.97, tone: "crit", r: 3 },
            { x: 1.694, y: 0.978, tone: "crit", r: 3 },
            { x: 2.612, y: 0.986, tone: "crit", r: 3 },
            { x: 1.294, y: 0.954, tone: "crit", r: 3 },
            { x: 0.574, y: 0.962, tone: "crit", r: 3 },
            { x: 2.084, y: 0.97, tone: "crit", r: 3 },
            { x: 2.083, y: 0.978, tone: "crit", r: 3 },
            { x: 1.285, y: 0.986, tone: "crit", r: 3 },
            { x: 0.717, y: 0.954, tone: "crit", r: 3 },
            { x: 1.729, y: 0.962, tone: "crit", r: 3 },
            { x: -0.994, y: 0.97, tone: "crit", r: 3 },
            { x: 2.19, y: 0.978, tone: "crit", r: 3 },
            { x: 1.991, y: 0.986, tone: "crit", r: 3 }
          ],
          hlines: [{ y: 0.5, tone: "muted" }],
          vlines: [{ x: 0.258, tone: "warn", label: "p = 0.5" }],
          vars: "w = 1.582   b = -0.408   log-loss = 0.346   accuracy = 88%",
          note: "**Converged after 2,000 steps: w = 1.582, b = -0.408.** scikit-learn's LogisticRegression with negligible penalty gives w = 1.582, b = -0.408: the same optimum, reached by a smarter solver. The classes overlap, so no steeper curve can do better; that is what keeps w finite."
        }
      ]
    },
    /* end trace:logit-fit */

    { t: "h2", n: "03", text: "Reading the coefficients", id: "coefficients" },

    {"kind": "matrix", "title": "The sign that flipped: fee and plan in the same model", "caption": "The fee is 7.99, 12.99 or 19.99 **by plan**, plus half a pound of noise — so fee and the plan dummies are nearly the same information. VIF is 77 for fee and 84 for plan_pro. The pair's joint effect is estimated fine; its split between them is arbitrary. Check VIF before reading an odds ratio.", "cols": ["With fee in the model", "Without fee"], "rows": ["plan_plus", "plan_pro", "VIF, fee", "VIF, plan_pro", "Joint effect"], "cells": [[{"text": "+0.655: churn more?", "tone": "crit"}, {"text": "-0.01", "tone": "good"}], [{"text": "+0.547", "tone": "crit"}, {"text": "-1.04: near the generator", "tone": "good"}], [{"text": "77", "tone": "crit"}, "the near-duplication is the cause"], [{"text": "84", "tone": "crit"}, "same"], [{"text": "estimated fine", "tone": "good"}, "only the split is arbitrary"]], "t": "diagram", "id": "dg-4_5-03-2"},






















    { t: "code", lang: "python", title: "Odds ratios in raw units against the values the data was generated with (executed; no penalty; plan, region and channel as dummies; fee excluded — see below)",
      hl: [2, 3, 4, 6, 7, 10],
      code: `#                        β         odds ratio      generator's true β
# tenure_months        -0.0372        0.964            -0.035           each month of tenure cuts the odds of churn by 3.6 %
# logins_30d           -0.1581        0.854            -0.10            each login per month cuts them by 15 %
# support_tickets      +0.4626        1.588            +0.55            each ticket multiplies them by 1.59
# discount_pct         -0.0314        0.969             0
# plan_pro (vs basic)  -1.0446        0.352            -1.0             a pro customer has 35 % of a basic customer's odds
# plan_plus (vs basic) -0.0097        0.990            -0.5             <- off by half a unit: 335 plus customers, wide interval
# channel_paid         +0.7147        2.044            +0.5
# region_south         -0.3207        0.726             0 (north +0.5)   <- the north effect is spread across the three other dummies
# intercept            +0.374                                            log-odds of a basic, organic, east-region customer with all numerics at zero`,
      caption: "'Each ticket multiplies the odds of churn by 1.59, holding tenure, logins, plan and channel fixed' is the sentence a stakeholder can act on, and it is a *multiplicative* statement about odds, not an additive one about probability: from p = 0.1 (odds 0.11) a ticket moves to odds 0.18, p = 0.15; from p = 0.5 (odds 1) to odds 1.59, p = 0.61. Same odds ratio, different probability change — the model is linear in log-odds only."
    },

    { t: "callout", kind: "trap", title: "The sign that flipped: fee and plan together", body: [
      { t: "p", text: "With `monthly_fee` in the model alongside the plan dummies, `plan_plus` came out at **+0.655** (odds ratio 1.92 — plus customers churn *more* than basic?) and `plan_pro` at +0.547. Without fee, plus is −0.01 and pro is −1.04, close to the generator. The fee is 7.99, 12.99 or 19.99 by plan plus half a pound of noise, so fee and the plan dummies are almost the same information: **VIF 77 for fee, 84 for plan_pro**. The pair's *joint* effect is estimated fine; its split between them is arbitrary, exactly as in 4.1's collinear example, and a logistic coefficient is as vulnerable as a linear one. Check VIF before you read an odds ratio, and do not put a variable and its near-function in the model together." }
    ]},

    { t: "code", lang: "text", title: "Is the logit actually linear in tenure? Binned empirical log-odds (executed)",
      code: `d.groupby(pd.qcut(d.tenure_months, 8)).churned.mean()  ->  logit = ln(mean / (1 - mean))
# tenure bin        churn rate   n     empirical logit
# (1, 8.75]          0.306      108       -0.82
# (8.75, 16]         0.216      116       -1.29
# (16, 23]           0.209      110       -1.33
# (23, 30]           0.129      101       -1.91
# (30, 38]           0.123      106       -1.97
# (38, 46]           0.090      111       -2.31
# (46, 53]           0.117      103       -2.03       <- one bin against the trend: 12 events in 103 rows
# (53, 60]           0.037      108       -3.26
# roughly a straight line of slope ≈ -0.04 per month: consistent with β = -0.037. Curvature here would call for a spline or a log(tenure) term (4.4).`,
      caption: "The assumption is linearity on the logit scale, and this is the check: bin a feature, compute the empirical log-odds per bin, look for a line. The equivalent of 4.2's residual-by-bin plot. When it bends, the fixes are the same as for linear regression — a transform, a spline, an interaction — because this is a linear model."
    },

    { t: "h2", n: "04", text: "Regularisation, separation and the non-convex alternative", id: "failures" },

    {"kind": "trace", "title": "Sweeping C, and the separation that has no finite answer", "caption": "On 863 rows with 11 columns the penalty barely matters — log-loss moves from 0.3726 to 0.3757 across five decades of C, because there is little variance to remove. Tune it anyway; it costs nothing. The second block is the pathology: with **perfectly separable** data the likelihood keeps improving as the coefficient grows, so the unpenalised MLE does not exist — the coefficient went 2.67 to 15.11 and the training loss to 0.0544 on its way to infinity. Any penalty at all makes the problem well-posed.", "left": "C", "codeW": 150, "vars": ["log-loss", "AUC", "||coef||", "max |coef|"], "steps": [{"code": "0.001", "state": ["0.4176", "0.7487", "0.11", "0.06"], "tone": "crit", "note": "almost the base rate"}, {"code": "0.01", "state": ["0.3851", "0.7536", "0.51", "0.30"], "tone": "warn"}, {"code": "0.1", "state": ["0.3726", "0.7558", "0.96", "0.61"], "changed": [0], "tone": "good", "note": "best, by a hair"}, {"code": "1 (default)", "state": ["0.3742", "0.7550", "1.11", "0.73"], "tone": "good"}, {"code": "1000", "state": ["0.3757", "0.7520", "1.28", "0.76"], "tone": "accent", "note": "effectively none"}, {"code": "separable, C = 1", "state": ["0.2502", "", "", "2.67"], "tone": "warn"}, {"code": "separable, C = 100", "state": ["0.0544", "", "", "15.11"], "changed": [3], "tone": "crit", "note": "diverging"}], "t": "diagram", "id": "dg-4_5-04-3"},













    { t: "code", lang: "python", title: "C from 0.001 to 1,000 on the churn target with dummies, 5-fold out-of-fold predictions (executed)",
      hl: [4, 5],
      code: `#   C        log-loss    AUC      Brier    ||coef||   max |coef|
#   0.001     0.4176    0.7487    0.1272     0.11       0.06      <- everything shrunk to nothing: the model is almost the base rate
#   0.01      0.3851    0.7536    0.1179     0.51       0.30
#   0.1       0.3726    0.7558    0.1135     0.96       0.61      <- best, by a hair
#   1         0.3742    0.7550    0.1136     1.11       0.73      <- the default
#   10        0.3753    0.7529    0.1139     1.23       0.76
#   1000      0.3757    0.7520    0.1140     1.28       0.76      <- effectively unpenalised
# 863 rows, 11 columns: the same story as 4.3 -- little variance to remove, so the penalty barely matters. Tune C anyway; it costs nothing.`,
      caption: "C is 1/λ, so the table runs from strongest penalty to none. The important row is the last: the default C = 1 is a regularised model, and a coefficient read from it is shrunk. **For odds ratios you intend to interpret, fit with `penalty=None`** (or a very large C) and report intervals from statsmodels' `Logit`; for prediction, tune C by CV as you would any hyperparameter."
    },

    { t: "code", lang: "python", title: "Perfect separation: 40 points, y = 1 exactly when x > 0.2 (executed)",
      hl: [3, 4, 6, 7],
      code: `#   C           coef      intercept    train log-loss
#   1            2.67       -0.69         0.2502
#   100         15.11       -2.69         0.0544
#   10,000      68.41      -11.52         0.0035
#   1,000,000  126.24      -20.91         0.0002        <- still growing; the loss still falling
#   no penalty:    coef 130.4 after 17 iterations, and the solver stops only because the gradient is numerically zero on a saturated sigmoid
#   the boundary is at x = -intercept/coef = 0.166 in every row; only the STEEPNESS is unidentified`,
      caption: "When a hyperplane separates the classes perfectly, every row's p can be pushed toward its label by making β larger in the same direction, so the likelihood increases without bound and the maximum does not exist. Symptoms: coefficients in the hundreds, convergence warnings, probabilities of 0.0000 and 1.0000. It happens with small data and many features, and with a leaking feature — 1.5's `refund_issued` nearly separates the churn target. The fix is a penalty (any finite C), Firth's correction for inference, or removing the offending feature."
    },

    { t: "code", lang: "text", title: "Why not squared error through the sigmoid? A six-point counter-example (executed)",
      code: `x = [3.65, -6.16, 1.92, 0.14, 2.64, 0.77],   y = [1, 1, 1, 0, 1, 1],   model p = σ(w x), no intercept
mean squared error  (p - y)²   has TWO local minima in w:   w = 0.11 (MSE 0.2445)  and  w = 2.04 (MSE 0.2259)
log-loss                        has ONE:                     w = 0.09
gradient descent on MSE started from w > 1 finds the wrong minimum and stays; on log-loss any start finds the only one.`,
      caption: "Squared error on a sigmoid output is not convex because the sigmoid is not; the p(1 − p) factor that cancelled in the cross-entropy gradient survives and multiplies the squared-error gradient, flattening the loss wherever the model is confident. Log-loss is convex, smooth, and the likelihood — three reasons it is the objective, and the same three reasons accuracy is not (it is a step function with zero gradient everywhere)."
    },

    { t: "code", lang: "python", title: "Softmax: predict plan (basic/plus/pro) from four numerics, 5-fold (executed)",
      hl: [2, 3, 8, 9, 10],
      code: `#                  log-loss    accuracy      (majority-class accuracy 0.460)
# multinomial       0.6610      0.694        <- one softmax over three linear scores, fitted jointly: probabilities sum to 1 by construction
# one-vs-rest       0.6945      0.676        <- three independent binary models, probabilities renormalised afterwards

# softmax coefficients, 3 classes × 4 standardised features (scikit-learn's symmetric parametrisation: each column sums to 0)
#             tenure    logins   tickets  discount
#   basic     -0.002    -2.000    -0.071    -0.021        <- logins is the whole story (generator: Poisson 8 / 12 / 18 by plan)
#   plus      -0.074     0.039    -0.111     0.110
#   pro        0.076     1.961     0.182    -0.089
# row 0: logits [0.953, 0.696, -1.650]  ->  softmax  e^z / Σe^z  =  [0.541, 0.419, 0.040]  =  predict_proba`,
      caption: "For K classes, fit K linear scores and normalise their exponentials: P(y = k) = e^{zₖ}/Σⱼe^{zⱼ}. The binary sigmoid is the K = 2 case with one score fixed at zero. Multinomial is the default in scikit-learn and is better calibrated than one-vs-rest because it is one likelihood, not three; one-vs-rest is what you use when the base estimator has no multiclass form (SVM, 5.3)."
    },

    { t: "code", lang: "python", title: "class_weight='balanced' moves the intercept, not the ranking (executed)",
      code: `#                        intercept    mean p̂    base rate    AUC      log-loss    recall at 0.5
# class_weight=None        -2.164       0.154      0.154      0.7550    0.3742        0.128
# class_weight=balanced    -0.443       0.422      0.154      0.7531    0.5816        0.722
# the same ranking (AUC), a much better recall at 0.5, and probabilities that are no longer probabilities (mean 0.42 against a rate of 0.15)`,
      caption: "Re-weighting the minority class is nearly equivalent to shifting the intercept by ln(w₁/w₀) — which is what a threshold change does for free (2.3). Use it when you want the default 0.5 threshold to mean 'balanced cost', and never read the output as a calibrated probability afterwards; 8.2 treats imbalance in full."
    },

    { t: "ladder",
      title: "A churn model whose coefficients will be shown to the retention team",
      rungs: [
        { level: "bad", label: "Default fit, raw features, coefficients pasted into a slide", code: `LogisticRegression().fit(X_raw, y).coef_`,
          note: "**Shrunk (C = 1), in mixed units, with collinear fee and plan, possibly on a leaking column.** The numbers are wrong in four independent ways and each looks like a finding." },
        { level: "ok", label: "Pipeline, standardised, C tuned, odds ratios reported", code: `GridSearchCV(make_pipeline(pre, LogisticRegression(max_iter=2000)), {"logisticregression__alpha": np.logspace(-2, 3, 11)}, cv=5, scoring="neg_log_loss")
np.exp(best.coef_)      # odds ratios per standard deviation`,
          note: "**A sound predictive model.** The odds ratios are still from a penalised fit, with no intervals, and fee-versus-plan is still unresolved." },
        { level: "best", label: "Prediction and inference as two fits; VIF and separation checked; intervals reported", code: `# prediction: the tuned pipeline above
# inference:  drop fee (VIF 77), fit unpenalised, report exp(coef) with 95 % CIs
sm.Logit(y, sm.add_constant(X_inf)).fit()      # .conf_int() -> exp() -> odds ratios with intervals; .summary() flags separation as non-convergence
# every coefficient that will be shown: check the binned logit is linear, and that the feature is not post-outcome (1.5)`,
          note: "**The predictive model predicts; the inferential model explains, with intervals, on a design where each coefficient means one thing.** That separation is the professional habit." }
      ]
    },

    { t: "h2", n: "05", text: "Practice", id: "practice" },

    { t: "exercise",
      kind: "Compute",
      title: "Newton by hand, then a separation you must diagnose",
      difficulty: "core",
      minutes: 32,
      body: [
        { t: "p", text: "**(a)** With β = [−4, 1.5] and a student who studied 3 hours and failed (y = 0), compute p, the gradient, and the Hessian contribution xxᵀ·p(1 − p) for this one row; state which direction a step moves β and why. **(b)** Implement Newton's method (IRLS) on the churn numerics and confirm it reaches NLL 314.265 in six iterations; then run gradient descent with step 0.01 instead of 0.001 and report what happens. **(c)** Add `refund_issued` to the churn features and fit with no penalty (`alpha=0`); report the coefficient, its odds ratio, the training log-loss, and any warning; then fit with C = 1 and explain, in terms of separation, what changed and why the odds ratio is not a finding." }
      ],
      requirements: [
        "(a) p, ∇, the 2×2 Hessian term, and the direction of the step.",
        "(b) the Newton trace, and the gradient-descent behaviour at the larger step.",
        "(c) the two fits and the separation diagnosis."
      ],
      hint: "(a) ∇ = (p − y)x with y = 0 is now positive. (b) IRLS: solve (XᵀSX)δ = Xᵀ(y − p) each iteration. (c) `refund_issued` is 1 for 85 % of churners and 2 % of others — not perfect separation, but quasi-separation on the subset where it is 1.",
      solution: {
        lang: "python",
        title: "logistic_practice.py (executed where marked)",
        code: `# (a) z = -4 + 1.5*3 = 0.5, p = 0.6225, y = 0
#   gradient = (p - y) x = 0.6225 * [1, 3] = [0.623, 1.868]         positive: the step β ← β − α∇ moves both DOWN, pulling p toward 0
#   Hessian term = p(1-p) x xᵀ = 0.235 * [[1, 3], [3, 9]] = [[0.235, 0.705], [0.705, 2.115]]     positive semi-definite (rank 1), as every row's is
#   with y = 1 (the lesson) the same magnitudes point the other way; the model is pulled toward each label in proportion to how wrong it is

# (b) executed: Newton reaches 341.06 -> 317.28 -> 314.35 -> 314.265 -> 314.265 -> 314.265 (||grad|| 0.0001) in six steps.
#   gradient descent at step 0.01 on the SUMMED gradient (863 rows): the first step overshoots (||∇|| = 322 -> a 3.2-unit move) and
#   the iterates oscillate or diverge; the fix is the mean gradient (divide by n) or a line search, which is what lbfgs does.
#   the summed gradient's scale grows with n; the step size that worked at n = 863 is wrong at n = 86,300. Normalise the loss by n.

# (c) sketch -- run it:
X_leak = np.c_[Xs, d.refund_issued.values]
m0 = LogisticRegression(alpha=0, max_iter=5000).fit(X_leak, y)                 # expect a refund coefficient of +4 to +6 (odds ratio in the hundreds),
                                                                          # training log-loss far below 314/863 = 0.364, and possibly a convergence warning
m1 = LogisticRegression(alpha=1).fit(X_leak, y)                           # a smaller coefficient, similar ranking
# diagnosis: refund_issued is 1 for 85 % of churners and 2 % of others, so on the rows where it is 1 the classes are nearly separated
# (quasi-separation): the likelihood keeps improving as that coefficient grows and the unpenalised estimate is unstable and huge.
# the odds ratio is not a finding because (i) refunds are issued AFTER churn -- it is the outcome, recoded (1.5) -- and (ii) even
# if it were legitimate, a quasi-separated coefficient's magnitude is an artefact of the sample, not an effect size.`,
        notes: [
          { t: "p", text: "**(a)**: the same x and the same |∇| for y = 0 and y = 1, opposite signs — the update is 'move toward the label, proportionally to the error', for every row at once." },
          { t: "p", text: "**(b)** is a step-size lesson disguised as an optimiser lesson: the summed gradient's scale depends on n, which is why every library normalises the loss and why lbfgs's line search exists." },
          { t: "p", text: "**(c)** combines the two failures specific to this lesson — separation and a post-outcome feature — and they arrive together in practice, because a leak is the commonest cause of separation." }
        ]
      }
    },

    { t: "quiz",
      inline: true,
      title: "Quick check",
      questions: [
        {
          stem: "Gradient descent, Newton's method and lbfgs reached the same coefficients to three decimals. What guarantees that?",
          options: [
            "They use the same learning rate",
            "The log-loss is convex — its Hessian XᵀSX has vᵀHv = Σpᵢ(1 − pᵢ)(xᵢᵀv)² ≥ 0 — so it has one optimum and every descent method converges to it; the solver changes the time (1,000 steps, 6, or a few dozen), never the answer",
            "scikit-learn checks the answer",
            "The features were standardised"
          ],
          answer: 1,
          why: "Squared error through the sigmoid is not convex (two minima on six points); cross-entropy is. That is the reason for the pairing."
        }
      ]
    },

    { t: "callout", kind: "scenario", title: "Incident: a coefficient that changed sign when a feature was added",
      body: [
        { t: "p", text: "**Symptom.** Analysts reported that a higher fee reduced churn, contradicting the previous quarter's report that it increased it." },
        { t: "p", text: "**Mechanism.** Fee and plan were correlated. Adding plan to the model changed what the fee coefficient meant — the effect of fee within a plan rather than across plans." },
        { t: "p", text: "**Fix.** Coefficients are reported with the model specification they belong to, and causal claims are made only with designs that support them." }
      ] }
  ],

  takeaways: [
    "**One assumption — logit(p) = xᵀβ — gives the sigmoid, the odds-ratio reading, and a linear decision boundary** xᵀβ = logit(t).",
    "**σ'(z) = σ(1 − σ)**; cross-entropy is the Bernoulli negative log-likelihood; their gradient is **Xᵀ(p − y)**, the p(1 − p) cancelling exactly.",
    "**No closed form, but convex**: gradient descent (~1,000 steps), Newton/IRLS (6 steps) and lbfgs all reach NLL 314.265 and the same six coefficients.",
    "**e^{βⱼ} multiplies the odds per unit of xⱼ**: tickets 1.59, logins 0.85, pro plan 0.35 — multiplicative in odds, not additive in probability.",
    "**Check VIF before reading an odds ratio**: fee and plan (VIF 77 and 84) flipped plan_plus from −0.01 to +0.66.",
    "**Check the logit is linear** with binned empirical log-odds; fix curvature with the same tools as linear regression.",
    "**C = 1/λ, and the default is regularised**; tune C for prediction, fit with no penalty (`alpha=0`; `penalty=None` before scikit-learn 1.10) and with intervals for inference.",
    "**Perfect separation**: coefficients run to 130 and the MLE does not exist; a penalty, Firth, or removing the feature (usually a leak) fixes it.",
    "**Softmax for K classes**, fitted jointly (log-loss 0.661 vs one-vs-rest 0.695); the sigmoid is K = 2.",
    "**class_weight shifts the intercept** (−2.16 → −0.44), keeps the ranking, and destroys calibration — a threshold change in disguise."
  ],

  quiz: {
    title: "Knowledge check",
    questions: [
      {
        stem: "Derive the gradient of the log-loss with respect to β for one row.",
        options: ["∇ = (y − p)² x", "∇ = (p − y) x", "∇ = Xᵀ(y − Xβ)", "∇ = σ(z)(1 − σ(z))"],
        answer: 1,
        why: "The cancellation of p(1 − p) is the reason the sigmoid and cross-entropy are paired."
      },
      {
        stem: "Why can linear regression not simply be used for a binary target?",
        options: ["It can; the results are identical to logistic", "Unbounded outputs, a non-convex fit, no likelihood", "Because the binary target is not normally distributed", "Because a sigmoid output makes training faster"],
        answer: 1,
        why: "The linear probability model is used in some econometrics for its interpretability, but for prediction and calibration the logit is the tool."
      },
      {
        stem: "A coefficient on `support_tickets` is +0.46. Interpret it for a stakeholder, correctly.",
        options: ["Each ticket raises the churn probability by 46%", "Each ticket multiplies the odds of churn by 1.59", "Each ticket adds 0.46 to the churn probability", "Tickets are the most important feature in the model"],
        answer: 1,
        why: "An odds ratio is the correct unit; a percentage-point change must be computed at a reference point."
      },
      {
        stem: "The fit warns of non-convergence and one coefficient is 130. What happened and what do you do?",
        options: ["Increase max_iter until the solver converges", "Near-perfect separation: check for a leak, then regularise", "The learning rate is too high for the solver", "Remove the intercept so the coefficients settle"],
        answer: 1,
        why: "Separation with 40 points: coef 2.67 at C = 1, 126 at C = 10⁶, 130 unpenalised — and a leak is the commonest cause."
      },
      {
        stem: "How does logistic regression extend to three classes, and which of the two ways is preferable?",
        options: ["Only one-vs-rest is possible for three classes", "Softmax: one joint model, the better default", "Fit K − 1 pairwise binary models and vote", "Switch to a decision tree for multiple classes"],
        answer: 1,
        why: "The binary sigmoid is softmax with K = 2 and one score fixed at zero."
      }
    ]
  },

  interview: {
    title: "Interview lens",
    sub: "Answer out loud before opening",
    questions: [
      {
        level: "core",
        q: "Explain logistic regression from first principles, including the loss and its gradient.",
        strong: "It assumes the log-odds of the positive class are linear in the features, logit(p) = xᵀβ. Solving that for p gives the sigmoid, p = 1/(1 + e^{−xᵀβ}), so the sigmoid is a consequence, not a choice, and e^{βⱼ} is the odds ratio per unit of xⱼ. Each label is Bernoulli with probability p, so the likelihood is Πp^y(1 − p)^{1−y} and its negative log is the cross-entropy, −Σ[y ln p + (1 − y) ln(1 − p)]; minimising log-loss is maximum likelihood. Differentiating: ∂ℓ/∂p is (p − y)/(p(1 − p)), ∂p/∂z is p(1 − p) because σ' = σ(1 − σ), they cancel to p − y, and the gradient in β is Xᵀ(p − y) — the same shape as linear regression's. There is no closed form because p is non-linear in β, but the Hessian XᵀSX is positive semi-definite so the loss is convex and any method finds the one optimum: on the churn data gradient descent in a thousand steps, Newton in six, lbfgs by default, all to the same coefficients.",
        answer: [
          { t: "p", text: "Assumption → sigmoid → odds ratio → likelihood → loss → gradient with the cancellation → convexity, with the executed convergence." }
        ]
      },
      {
        level: "core",
        q: "What is perfect separation and how do you deal with it?",
        strong: "When some hyperplane classifies every training row correctly, every row's probability can be pushed toward its label by scaling β up along that direction, so the likelihood keeps increasing and never reaches a maximum — the MLE does not exist. You see coefficients in the hundreds, non-convergence warnings, and predicted probabilities of exactly 0 and 1. On forty separable points the coefficient was 2.7 at C = 1, 126 at C = 10⁶ and 130 unpenalised, with the boundary in the same place throughout — only the steepness is unidentified. It happens with small data and many features, and very often because a feature leaks the outcome; so the first thing I do is ask whether the separating feature is post-outcome. If it is legitimate, any finite regularisation gives a finite estimate, Firth's penalised likelihood gives one with usable inference, and I never report the unpenalised odds ratio, because its magnitude is an artefact of the sample.",
        answer: [
          { t: "p", text: "Mechanism, symptoms, executed numbers, the leak connection, and the three fixes." }
        ]
      },
      {
        level: "advanced",
        q: "Your logistic coefficient on 'plus plan' is positive in one specification and negative in another. What is going on and what do you report?",
        strong: "Almost certainly collinearity between the plan dummies and something that is a function of plan — in the churn data, the monthly fee is 7.99, 12.99 or 19.99 by plan plus noise, so with fee in the model the VIFs were 77 for fee and 84 for plan_pro, and plan_plus came out at +0.66 with fee included and −0.01 without. The joint effect of the pair is well estimated; how it splits between them is decided by noise, exactly as in linear regression, and a logistic coefficient is no more protected than an OLS one. I would report from a specification where each coefficient has one meaning — drop fee, or drop plan, depending on which question is being asked — fitted without a penalty so the estimate is not shrunk, with confidence intervals from the Hessian, and I would say explicitly that fee and plan cannot be separated by this data. And I keep that inferential model distinct from the predictive pipeline, where I would keep both columns and tune C, because for prediction the split does not matter.",
        answer: [
          { t: "p", text: "Collinearity diagnosed with VIF, the executed flip, the fix, and the prediction-versus-inference separation." }
        ]
      }
    ]
  }
});
