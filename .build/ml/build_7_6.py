"""Lesson 7.6 — Association Rules: Support, Confidence, Lift, Apriori and FP-Growth."""
from mk import (CALLOUT, Chain, DATA_BLOCK, DL, EX, H2, IQ, MATH, P, PLOT, Q, TABLE, emit, lesson)

C = Chain()

LOAD = '''
from collections import Counter
baskets = make_baskets()
n = len(baskets)
print(f"{n:,} baskets, {sum(map(len, baskets)) / n:.2f} items each on average")
print("first three:", baskets[:3])
item_support = {i: c / n for i, c in Counter(i for b in baskets for i in b).most_common()}
print({i: round(s, 3) for i, s in item_support.items()})
'''

HAND = '''
def support(items):
    items = set(items)
    return sum(items <= set(b) for b in baskets) / n

def rule(a, b):
    s_ab, s_a, s_b = support(a + b), support(a), support(b)
    conf = s_ab / s_a
    return {"rule": f"{a} -> {b}", "support": round(s_ab, 4), "confidence": round(conf, 3),
            "consequent support": round(s_b, 3), "lift": round(conf / s_b, 2)}

import pandas as pd
print(pd.DataFrame([rule(["pasta"], ["tomato sauce"]), rule(["nappies"], ["beer"]),
                    rule(["bread"], ["butter"]), rule(["bread"], ["milk"]), rule(["beer"], ["milk"])]).to_string(index=False))
'''

SCRATCH = '''
from itertools import combinations
from math import comb

def apriori_scratch(baskets, min_support):
    """Level-wise search: a set can only be frequent if every subset of it is (the Apriori property)."""
    sets = [frozenset(b) for b in baskets]
    level = [frozenset([i]) for i in sorted({i for b in sets for i in b})]
    frequent, k, log = {}, 1, []
    while level:
        counts = {c: sum(c <= b for b in sets) for c in level}            # one pass over the data per level
        kept = {c: v / len(sets) for c, v in counts.items() if v / len(sets) >= min_support}
        log.append((k, len(level), len(kept)))
        frequent.update(kept)
        k += 1
        joined = {a | b for a in kept for b in kept if len(a | b) == k}   # join frequent (k-1)-sets
        level = [c for c in joined if all(frozenset(s) in kept for s in combinations(c, k - 1))]   # prune
    return frequent, log

frequent, log = apriori_scratch(baskets, min_support=0.02)
for k, tried, kept in log:
    print(f"size {k}: counted {tried:>3} candidates (of {comb(15, k):>4} possible), {kept:>2} frequent")
print("frequent itemsets of size 3:", [sorted(s) for s in frequent if len(s) == 3])
'''

LIB = '''
import time
from mlxtend.preprocessing import TransactionEncoder
from mlxtend.frequent_patterns import apriori, fpgrowth, association_rules

te = TransactionEncoder()
onehot = pd.DataFrame(te.fit_transform(baskets), columns=te.columns_)
fi_a = apriori(onehot, min_support=0.02, use_colnames=True)
fi_f = fpgrowth(onehot, min_support=0.02, use_colnames=True)
same = set(map(frozenset, fi_a.itemsets)) == set(map(frozenset, fi_f.itemsets)) == set(frequent)
print(f"{len(fi_a)} frequent itemsets; apriori, fpgrowth and the scratch version agree: {same}")

rules = association_rules(fi_f, num_itemsets=len(onehot), metric="confidence", min_threshold=0.3)
rules["rule"] = rules.antecedents.map(lambda s: ", ".join(sorted(s))) + " -> " + rules.consequents.map(lambda s: ", ".join(sorted(s)))
cols = ["rule", "support", "confidence", "lift", "leverage", "conviction"]
print(f"{len(rules)} rules with confidence >= 0.3; {rules.consequents.map(lambda c: c == {'milk'}).sum()} of them predict milk alone")
one = rules[(rules.antecedents.map(len) == 1) & (rules.consequents.map(len) == 1)].sort_values("lift", ascending=False)
print(one[cols].head(10).round(3).to_string(index=False))
top = rules.sort_values("lift", ascending=False).iloc[0]
print(f"strongest rule overall: {top.rule}  confidence {top.confidence:.3f}  lift {top.lift:.2f}")
'''

SPEED = '''
import numpy as np
big = pd.concat([onehot] * 40, ignore_index=True)                  # 40x the baskets, same 15 products
rng = np.random.default_rng(0)                                     # and a shop with 300 products
wide = pd.DataFrame(rng.random((50_000, 300)) < rng.uniform(0.002, 0.05, 300), columns=[f"p{i}" for i in range(300)])
for label, data, s in (("15 products", big, 0.005), ("15 products", big, 0.001), ("300 products", wide, 0.002)):
    for name, f in (("apriori", apriori), ("fpgrowth", fpgrowth)):
        t, found = timeit_once(f, data, s)
        print(f"{label:12s} {len(data):>7,} baskets  min_support {s:<6} {name:9s} {t:6.2f} s  {found:>5} itemsets")
'''

b_load = C.code("The baskets (executed)", LOAD)
b_hand = C.code("Support, confidence and lift by hand (executed)", HAND)
b_scratch = C.code("Apriori from scratch (executed)", SCRATCH)
b_lib = C.code("The same search with mlxtend, and the rules it yields (executed)", LIB)
C.prev.append("import time\ndef timeit_once(f, d, s):\n    t = time.perf_counter(); r = f(d, min_support=s, use_colnames=True); return time.perf_counter() - t, len(r)")
b_speed = C.code("Apriori against FP-Growth on 40 times the data (executed; times vary by machine)", SPEED, keep=False,
                 caption="`timeit_once(f, d, s)` times one call of `f(d, min_support=s, use_colnames=True)` and returns the time and the number of itemsets found.")

PTS = '''
r = association_rules(fpgrowth(onehot, min_support=0.005, use_colnames=True), num_itemsets=len(onehot),
                      metric="support", min_threshold=0.005)
r = r[(r.antecedents.map(len) == 1) & (r.consequents.map(len) == 1)]
pts = [{"x": float(s), "y": float(c), "lift": float(l), "name": f"{next(iter(a))} -> {next(iter(b))}"}
       for a, b, s, c, l in zip(r.antecedents, r.consequents, r.support, r.confidence, r.lift)]
print(json.dumps(pts))
'''
pts = C.json(PTS)
def tone(p):
    return "good" if p["lift"] >= 1.5 else "crit" if p["lift"] < 0.9 else "muted"
KEY = {"pasta -> tomato sauce", "nappies -> beer", "bread -> butter", "tomato sauce -> pasta"}
xmax = max(p["x"] for p in pts) * 1.08
def points(filt=lambda p: True, labels=False):
    out = []
    for p in pts:
        if not filt(p):
            continue
        d = {"x": p["x"], "y": p["y"], "tone": tone(p), "r": 4}
        if labels and p["name"] in KEY:
            d["label"] = p["name"]
            d["r"] = 6
        out.append(d)
    return out
n_all = len(pts)
s_ok = [p for p in pts if p["x"] >= 0.02]
sc_ok = [p for p in s_ok if p["y"] >= 0.3]
sc_lift = [p for p in sc_ok if p["lift"] >= 1.2]
milk = [p for p in sc_ok if p["name"].endswith("-> milk")]
frames = [
    {"label": "all rules", "points": points(labels=True),
     "vars": f"{n_all} one-item rules with support ≥ 0.005",
     "note": f"**Every one-item rule A → B with support of at least 0.5%: {n_all} of them.** Horizontal position is support (how often A and B appear together), height is confidence (how often B appears when A does). Green dots have lift ≥ 1.5, grey are near 1, red below 0.9. Confidence alone would put many grey dots at the top."},
    {"label": "min support", "points": points(lambda p: p["x"] >= 0.02, labels=True),
     "vlines": [{"x": 0.02, "tone": "warn", "label": "support 0.02"}],
     "vars": f"{len(s_ok)} rules with support ≥ 0.02",
     "note": f"**A minimum support of 2% drops rules about rare combinations**, leaving {len(s_ok)}. This is the threshold Apriori and FP-Growth search with; it keeps the search fast and the rules worth acting on, but it also removes rare and possibly valuable patterns."},
    {"label": "min confidence", "points": points(lambda p: p["x"] >= 0.02 and p["y"] >= 0.3, labels=True),
     "vlines": [{"x": 0.02, "tone": "warn"}], "hlines": [{"y": 0.3, "tone": "warn", "label": "confidence 0.3"}],
     "vars": f"{len(sc_ok)} rules with support ≥ 0.02 and confidence ≥ 0.3, of which {len(milk)} predict milk",
     "note": f"**Requiring confidence of 30% leaves {len(sc_ok)} rules — and {len(milk)} of them end in milk.** Milk is in 45% of all baskets, so almost anything 'predicts' it with high confidence. These rules are true and useless: the grey dots."},
    {"label": "lift > 1.2", "points": points(lambda p: p["x"] >= 0.02 and p["y"] >= 0.3 and p["lift"] >= 1.2, labels=True),
     "vlines": [{"x": 0.02, "tone": "warn"}], "hlines": [{"y": 0.3, "tone": "warn"}],
     "vars": f"{len(sc_lift)} rules also with lift ≥ 1.2",
     "note": f"**Adding lift ≥ 1.2 keeps the {len(sc_lift)} rules where A really raises the chance of B.** What remains are the planted associations — pasta and tomato sauce, bread and butter, beer and crisps — and none of the milk rules. Lift asks the right question: how much more likely is B *because* A is in the basket?"},
]
trace = PLOT("Filtering rules: support, then confidence, then lift",
             "Each dot is a rule A → B between two single items. The thresholds are applied one at a time.",
             frames, xlim=[0, xmax], ylim=[0, 1], xlabel="support of A and B together", ylabel="confidence P(B | A)", hint="Four steps")

EXSOL = '''
import numpy as np, pandas as pd
from mlxtend.preprocessing import TransactionEncoder
from mlxtend.frequent_patterns import fpgrowth, association_rules

baskets = make_baskets()
rng = np.random.default_rng(0)
idx = rng.permutation(len(baskets))
train = [baskets[i] for i in idx[:2400]]
test = [baskets[i] for i in idx[2400:] if len(baskets[i]) >= 2]

te = TransactionEncoder()
oh = pd.DataFrame(te.fit_transform(train), columns=te.columns_)
rules = association_rules(fpgrowth(oh, min_support=0.01, use_colnames=True), num_itemsets=len(oh),
                          metric="lift", min_threshold=1.2)
rules = rules[rules.consequents.map(len) == 1]
base = oh.mean()                                          # P(item) in the training baskets

def applicable(basket):
    return rules[rules.antecedents.map(lambda a: a <= basket) & rules.consequents.map(lambda c: not (c & basket))]

def popularity(basket, k=3):
    return [i for i in base.sort_values(ascending=False).index if i not in basket][:k]

def rules_only(basket, k=3):                              # rank items that some rule predicts, by confidence
    ok = applicable(basket)
    best = ok.assign(item=ok.consequents.map(lambda c: next(iter(c)))).groupby("item").confidence.max()
    ranked = best.sort_values(ascending=False).index.tolist()
    return (ranked + [i for i in popularity(basket, 15) if i not in ranked])[:k]

def rules_and_base_rates(basket, k=3):                    # estimate P(item | basket) for EVERY item
    score = {i: base[i] for i in base.index if i not in basket}
    for c, conf in zip(applicable(basket).consequents, applicable(basket).confidence):
        score[next(iter(c))] = max(score[next(iter(c))], conf)
    return sorted(score, key=score.get, reverse=True)[:k]

methods = {"popularity": popularity, "rules only": rules_only, "rules + base rates": rules_and_base_rates}
hits = dict.fromkeys(methods, 0)
for b in test:
    hidden = b[rng.integers(len(b))]                      # hide one item; can we guess it?
    rest = set(b) - {hidden}
    for name, f in methods.items():
        hits[name] += hidden in f(rest)
for name, v in hits.items():
    print(f"{name:20s} hit rate @3: {v / len(test):.3f}  ({v} of {len(test)})")
for b in (["pasta"], ["nappies"], ["bread", "butter"]):
    print(b, "->", rules_and_base_rates(set(b)))
'''

blocks = [
    H2("01", "idea", "Rules from co-occurrence"),
    P("**Association rule learning finds items that appear together more often than chance.** A supermarket wants to know which products to place near each other, bundle or recommend at the checkout; a website wants 'people who viewed this also viewed'. There are no labels and nothing to predict: the output is a list of rules such as *pasta → tomato sauce*, each with numbers saying how common and how strong it is."),
    DATA_BLOCK("make_baskets", what="the baskets"),
    b_load,
    H2("02", "measures", "Three numbers per rule"),
    DL(("Support", "The share of baskets containing every item in the set. For a rule A → B, support is P(A and B): how often the rule applies at all."),
       ("Confidence", "P(B | A) = support(A and B) / support(A): of the baskets with A, the share that also contain B."),
       ("Lift", "confidence / support(B) = P(A and B) / (P(A) P(B)). Above 1, A makes B more likely; 1 means independent; below 1, A makes B less likely.")),
    MATH(r"\text{lift}(A\to B)=\frac{P(B\mid A)}{P(B)}=\frac{P(A\cap B)}{P(A)\,P(B)}",
         "Lift compares the confidence with what you would see if A and B were unrelated. It is symmetric: lift(A → B) = lift(B → A)."),
    b_hand,
    P("**Read the rows against each other.** *pasta → tomato sauce* has confidence 0.55 and lift 3.8: tomato sauce is in 14% of baskets overall but 55% of baskets with pasta. *bread → milk* has confidence 0.45 — slightly higher than *nappies → beer*'s 0.44 — but lift 0.97: milk is in 46% of all baskets, with or without bread. Confidence measured how often milk appears; lift measured whether bread has anything to do with it."),
    CALLOUT("trap", "High confidence is not a strong rule",
            "A popular consequent gives high confidence to almost any rule. Always check lift (or leverage) before acting on a rule, and remember that lift is computed from co-occurrence: it says items are bought together, not that one causes the other or that placing them together will raise sales. That needs an experiment."),
    H2("03", "apriori", "Apriori: searching without counting everything"),
    P("**With 15 products there are 2¹⁵ − 1 = 32,767 possible itemsets; with 10,000 products, far too many to count.** Apriori uses one fact: if an itemset is frequent, every subset of it is frequent too. So it counts single items, keeps the frequent ones, builds pairs only from frequent items, keeps the frequent pairs, builds triples only from those — and stops when nothing survives."),
    b_scratch,
    P("**The pruning is what makes it work**: of 105 possible pairs, only those built from frequent single items are counted, and of 455 possible triples only the handful whose every pair was frequent. Each level needs one pass over the data, which is Apriori's cost on large datasets."),
    b_lib,
    P("**The library finds exactly the same itemsets as the 20-line version.** `association_rules` then turns each frequent itemset into rules and computes the measures. Sorted by lift, the planted associations come first: pasta and tomato sauce, parmesan with both, nappies and beer, beer and crisps, coffee and biscuits — and the strongest rule of all has two items on the left: with parmesan and pasta already in the basket, tomato sauce follows 92% of the time. Most of the remaining rules end in milk, with lift just below 1. **Leverage** is P(A and B) − P(A)P(B), the extra share of baskets the association accounts for; **conviction** grows as the rule's failures become rarer than independence would predict."),
    H2("04", "fpgrowth", "FP-Growth: two passes, no candidates"),
    P("**FP-Growth compresses the baskets into a prefix tree (the FP-tree)**, in which baskets sharing their most frequent items share a path, and then mines frequent itemsets from the tree recursively without generating candidates. It reads the data twice — once to count items, once to build the tree — however long the itemsets get."),
    b_speed,
    P("**The timings tell a more useful story than 'FP-Growth is faster'.** With 15 products and a moderate support, Apriori is as fast or faster: there are few candidates to count. Lower the support and the candidates multiply, and FP-Growth pulls ahead. With 300 products, Apriori takes more than three times as long — and when we tried a support of 0.001 on a similar 300-product dataset, mlxtend's `apriori` asked for about 92 GiB of memory for its candidate matrix and failed, while `fpgrowth` finished. Real catalogues have thousands of products, which is why FP-Growth is the usual default."),
    TABLE(["", "Apriori", "FP-Growth"],
          [["Idea", "Level-wise candidate generation and pruning", "Compress into an FP-tree, mine it recursively"],
           ["Passes over the data", "One per itemset size", "Two"],
           ["Memory", "Candidate sets; can explode at low support", "The tree; can be large for very diverse baskets"],
           ["Output", "All frequent itemsets", "The same frequent itemsets"],
           ["Use when", "Teaching, small data, easy to explain", "Default for real data, especially at low support"]],
          caption="Both find the same frequent itemsets; they differ only in how. Rules and their measures are computed afterwards in the same way."),
    trace,
    CALLOUT("insight", "Choosing thresholds",
            "Support is chosen for practicality — rules must apply often enough to matter, and low support makes the search slow and the rule list huge. Confidence is chosen for usefulness — how often the recommendation should be right. Lift filters out the merely popular. Start with a support that gives a few hundred itemsets, inspect, and move from there; there is no statistically correct value."),
    EX("Turn rules into checkout recommendations", "core", 30,
       ["Mine rules on 80% of the baskets. For each held-out basket with at least two items, hide one item at random and recommend three items from the rest of the basket. Score the hit rate: how often the hidden item is among the three. Compare three methods: popularity, rules alone, and rules combined with base rates."],
       ["Use FP-Growth with min_support 0.01 and keep rules with lift ≥ 1.2", "Method 1: the three most popular items not in the basket",
        "Method 2: items predicted by applicable rules, ranked by confidence, topped up with popular items",
        "Method 3: score every item by its base rate, raised to a rule's confidence where a rule applies", "Report all three hit rates on the same hidden items"],
       "Filter rules with `rules.antecedents.map(lambda a: a <= basket)`; a frozenset comparison does the subset test.",
       C.solution("basket_recommender.py", EXSOL, [
           P("**Rules alone barely beat popularity (0.510 against 0.500).** The hidden item is most often milk, bread, eggs or bananas — the popular items — and a rule-only ranking pushes them aside for less likely items such as parmesan, whose rule confidence (about 0.5) is lower than milk's base rate."),
           P("**Combining the two wins clearly (0.590)**: every item is scored by an estimate of P(item | basket) — its base rate, raised where a rule says the basket makes it more likely. That is the honest lesson of the exercise: rules are evidence to combine with base rates, not a replacement for them, and without a baseline the rule-only recommender would have looked fine."),
           P("**The recommendations mix both sources**: pasta brings tomato sauce first, then milk and bread; nappies bring milk and beer. For a real shop the next step would be an A/B test at the checkout, since predicting what is in a basket does not prove that showing the item changes what people buy."),
       ])),
    CALLOUT("scenario", "Where association rules are used and where they are not",
            "**Used**: product placement and bundles, 'frequently bought together', cross-selling in banking (accounts held together), co-occurring diagnoses or prescriptions, web navigation paths. **Not enough on their own**: personalised recommendations at scale, where collaborative filtering and learned embeddings (Lesson 11.4) use far more signal than co-occurrence in a single basket. Rules remain valuable because they are transparent: a merchandiser can read and question every one."),
]

L = lesson(
    "7.6",
    lede="**Which items are bought together more often than chance?** Association rules answer with three numbers — support, confidence and lift — and two algorithms find them without counting every possible combination. This lesson computes the measures by hand, writes Apriori from scratch, checks it against mlxtend's Apriori and FP-Growth, and shows why confidence alone recommends milk to everyone.",
    objectives=[
        "Compute support, confidence, lift, leverage and conviction for a rule and interpret each",
        "Explain the Apriori property and implement level-wise frequent itemset mining",
        "Use mlxtend's apriori, fpgrowth and association_rules, and compare the two algorithms",
        "Filter rules so that popular items do not dominate, and choose thresholds sensibly",
        "Evaluate a rule-based recommender against a popularity baseline, and combine the two",
    ],
    prerequisites=["7.1", "7.3"],
    blocks=blocks,
    takeaways=[
        "**Support** says how often a rule applies; **confidence** how often it is right; **lift** whether A matters at all.",
        "**Popular consequents give high confidence and lift near 1** — filter by lift or leverage.",
        "**The Apriori property**: every subset of a frequent itemset is frequent, so infrequent sets prune the search.",
        "**Apriori makes one pass per itemset size; FP-Growth makes two** and generates no candidates.",
        "**Both algorithms find the same itemsets**; FP-Growth is the usual choice on real data.",
        "**Support is a practical threshold, not a statistical one**; low support explodes the rule list.",
        "**Rules describe co-occurrence, not cause**; test placements and recommendations with an experiment.",
    ],
    quiz=[
        Q("Bread → milk has confidence 0.45, and milk appears in 45% of all baskets. What is the lift?",
          ["About 0.45, the same as the rule's confidence", "About 1.0, so bread tells us nothing about milk",
           "About 2.2, since confidence is double the bread rate", "It cannot be computed without the support of bread"], 1,
          "Lift = confidence / support(milk) = 0.45 / 0.45 ≈ 1: milk is just as likely with or without bread, so the rule carries no information."),
        Q("Why does Apriori never count the triple {pasta, beer, tea} if {beer, tea} is infrequent?",
          ["Triples are never counted by the Apriori algorithm", "A superset of an infrequent set cannot be frequent",
           "Apriori only ever counts itemsets that contain milk", "Pasta, beer and tea have too few distinct customers"], 1,
          "If {beer, tea} appears in fewer than the minimum share of baskets, any basket containing all three items also contains that pair, so the triple is even rarer."),
        Q("What is the main practical difference between FP-Growth and Apriori?",
          ["FP-Growth finds association rules that Apriori is unable to find", "FP-Growth avoids candidate generation and reads the data twice",
           "FP-Growth uses lift rather than support as its search threshold", "FP-Growth only works with baskets of at most two items in them"], 1,
          "Both return the same frequent itemsets for the same minimum support. FP-Growth builds a compressed tree in two passes and mines it, instead of generating and counting candidates level by level."),
        Q("A rule has lift 3. What can you conclude?",
          ["Showing B next to A will triple the sales of B", "A and B appear together three times as often as chance",
           "Customers buy B three times for every purchase of A", "The rule will be correct in 3 of every 4 baskets with A"], 1,
          "Lift compares observed co-occurrence with independence. It says nothing about cause, so whether placing B next to A changes behaviour has to be tested."),
    ],
    interview=[
        IQ("core", "Explain support, confidence and lift. Which would you use to rank rules?",
           "Support is the share of transactions containing the itemset, confidence is P(B | A), and lift is confidence divided by the base rate of B. I would filter by support so rules apply often enough to matter, then rank by lift (or leverage) rather than confidence, because confidence is inflated by popular items: anything 'predicts' milk if milk is in half of all baskets.",
           "The popular-item trap is what the interviewer is checking for."),
        IQ("core", "How does Apriori avoid examining every itemset?",
           "By the downward-closure property: every subset of a frequent itemset is frequent, so once a set is infrequent no superset needs counting. Apriori counts single items, keeps the frequent ones, joins them into candidate pairs, prunes any candidate with an infrequent subset, counts, and repeats until no candidates remain.",
           "Naming downward closure and the join-and-prune step is the full answer."),
        IQ("advanced", "Market-basket analysis says beer and nappies have lift 2.8. The store wants to put them together. What do you say?",
           "That the rule shows co-occurrence, not that adjacency will raise sales — they may already be bought together precisely because shoppers seek both. I would check the rule's support and stability across weeks and stores, then propose a randomised test: move them together in some stores and compare sales of both with control stores.",
           "Distinguishing association from intervention, and proposing an experiment, is the senior answer."),
    ],
)

emit(L, "courses/ml/lessons/07_unsupervised/7.6.js", "Association Rules: Support, Confidence, Lift, Apriori and FP-Growth")
