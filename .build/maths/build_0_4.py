"""Lesson 0.4 — Sets, Logic and Proof."""
import math

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, TABLE, UL, code, emit, lesson, solution)

# ------------------------------------------------------------ Venn geometry
CA, CB, R = (-0.6, 0.0), (0.6, 0.0), 1.0
T = math.degrees(math.acos(0.6))            # 53.13°: where the circles cross, seen from A's centre


def arc(c, a0, a1, n=40):
    return [[round(c[0] + R * math.cos(math.radians(a0 + (a1 - a0) * k / n)), 4),
             round(c[1] + R * math.sin(math.radians(a0 + (a1 - a0) * k / n)), 4)] for k in range(n + 1)]


A_OUT, A_IN = arc(CA, T, 360 - T), arc(CA, -T, T)
B_OUT, B_IN = arc(CB, 180 + T, 540 - T), arc(CB, 180 - T, 180 + T)
ONLY_A = A_OUT + B_IN[::-1]
ONLY_B = B_OUT + A_IN[::-1]
BOTH = A_IN + B_IN
UNION = A_OUT + B_OUT
BOX = [[-2.3, -1.4], [2.3, -1.4], [2.3, 1.4], [-2.3, 1.4]]
CIRC_A, CIRC_B = arc(CA, 0, 360, 80), arc(CB, 0, 360, 80)

N_U, N_A, N_B, N_AB = 1000, 300, 120, 80


def base(extra_texts=()):
    return {"series": [{"pts": CIRC_A, "tone": "accent"}, {"pts": CIRC_B, "tone": "violet"}, {"pts": BOX + [BOX[0]], "tone": "muted", "width": 1.2}],
            "texts": [{"x": -1.55, "y": 0.95, "text": "A: opened", "tone": "accent"}, {"x": 1.55, "y": 0.95, "text": "B: bought", "tone": "violet"},
                      {"x": -2.0, "y": -1.2, "text": "U"}] + list(extra_texts)}


def counts(which):
    t = {"onlyA": {"x": -1.0, "y": 0, "text": str(N_A - N_AB)}, "both": {"x": 0, "y": 0, "text": str(N_AB)},
         "onlyB": {"x": 1.0, "y": 0, "text": str(N_B - N_AB)}, "none": {"x": 1.75, "y": -1.15, "text": f"{N_U - N_A - N_B + N_AB} neither"}}
    return [t[k] for k in which]


def venn_plot():
    fr = []
    f = base(counts(["onlyA", "both", "onlyB", "none"]))
    f.update(label="the sets", note=f"**A universe and two sets.** U is {N_U:,} customers who were sent an email. A is the {N_A} who opened it, B the {N_B} who bought something. The regions hold counts: {N_AB} did both, so {N_A - N_AB} opened without buying and {N_B - N_AB} bought without opening.")
    fr.append(f)
    f = base(counts(["both"]))
    f.update(label="A ∩ B", regions=[{"rings": [BOTH], "tone": "good", "opacity": 0.45}],
             note=f"**Intersection, A ∩ B: in A and in B.** The overlap holds the {N_AB} customers who opened and bought. In probability, P(A ∩ B) = {N_AB}/{N_U:,} = {N_AB / N_U:.2f} is the chance a random customer did both.")
    fr.append(f)
    f = base(counts(["onlyA", "both", "onlyB"]))
    f.update(label="A ∪ B", regions=[{"rings": [UNION], "tone": "accent", "opacity": 0.3}],
             vars=f"|A ∪ B| = {N_A} + {N_B} − {N_AB} = {N_A + N_B - N_AB}",
             note=f"**Union, A ∪ B: in A or in B or both.** Adding |A| + |B| = {N_A + N_B} counts the overlap twice, so subtract it once: {N_A + N_B - N_AB}. That correction is the **inclusion–exclusion** rule, and P(A ∪ B) = P(A) + P(B) − P(A ∩ B) is the same rule for probabilities.")
    fr.append(f)
    f = base(counts(["onlyA"]))
    f.update(label="A − B", regions=[{"rings": [ONLY_A], "tone": "warn", "opacity": 0.4}],
             note=f"**Difference, A − B (also written A \\ B): in A but not in B.** {N_A} − {N_AB} = {N_A - N_AB} opened without buying. It equals A ∩ Bᶜ, the intersection of A with the complement of B.")
    fr.append(f)
    f = base(counts(["none"]))
    f.update(label="(A ∪ B)ᶜ = Aᶜ ∩ Bᶜ", regions=[{"rings": [BOX, UNION], "tone": "crit", "opacity": 0.25}],
             vars=f"|(A ∪ B)ᶜ| = {N_U} − {N_A + N_B - N_AB} = {N_U - N_A - N_B + N_AB}",
             note=f"**Complement and De Morgan.** The shaded region is everything outside A ∪ B: the {N_U - N_A - N_B + N_AB} who neither opened nor bought. Read it a second way: it is the customers outside A **and** outside B, which is Aᶜ ∩ Bᶜ. \"Not (A or B)\" is \"not A and not B\": that is De Morgan's law.")
    fr.append(f)
    return PLOT("Set operations on one Venn diagram", "Step through the four operations on the same two sets. The numbers are counts of customers in each region, and each operation is a shaded region.",
                fr, xlim=[-2.4, 2.4], ylim=[-1.5, 1.5], width=480, height=313, axes=False, hint="Five steps")


blocks = [
    H2("01", "sets", "Sets: the language events are written in"),
    P("A **set** is a collection of distinct objects, its **elements**. Probability is built on sets: the **sample space** is the set of all possible outcomes, and an **event** is a subset of it. Getting comfortable with set operations is the same as getting comfortable with combining events."),
    DL(("x ∈ A", "x is an element of A. 3 ∈ {1, 2, 3}; 4 ∉ {1, 2, 3}."),
       ("Set-builder notation", "{x : condition} is the set of x satisfying the condition. {x ∈ ℤ : 0 < x < 4} = {1, 2, 3}."),
       ("A ⊆ B", "A is a subset of B: every element of A is in B. Every set is a subset of itself, and the empty set ∅ is a subset of every set."),
       ("|A|", "The number of elements, the cardinality. |{1, 2, 3}| = 3, |∅| = 0."),
       ("Universe U", "The set everything is drawn from in a given problem. In probability it is the sample space Ω.")),
    H2("02", "ops", "Operations, drawn"),
    P("Four operations combine sets, and each corresponds to a word that appears in probability questions: **and** (intersection), **or** (union), **but not** (difference) and **not** (complement)."),
    venn_plot(),
    MATH(r"|A \cup B| = |A| + |B| - |A \cap B| \qquad\qquad P(A \cup B) = P(A) + P(B) - P(A \cap B)"),
    P("Two sets are **disjoint** when A ∩ B = ∅; then the correction term is zero and the counts simply add. In probability, disjoint events are called **mutually exclusive**."),
    code("Python's set type implements every operation", """
        U = set(range(1, 13))                 # months of the year
        A = {12, 1, 2}                        # winter
        B = {m for m in U if m % 2 == 0}      # even-numbered months

        print("A & B (intersection):", sorted(A & B))
        print("A | B (union):       ", sorted(A | B))
        print("A - B (difference):  ", sorted(A - B))
        print("U - (A | B) (complement of union):", sorted(U - (A | B)))
        print("inclusion-exclusion:", len(A | B), "==", len(A) + len(B) - len(A & B))
        print("A is a subset of U:", A <= U, "  A and B disjoint:", A.isdisjoint(B))
    """),
    H2("03", "laws", "Set identities, and checking them exhaustively"),
    P("A handful of identities let you rewrite an event into a form that is easier to compute. The most useful are De Morgan's laws, which turn the complement of a union into an intersection of complements, and the reverse:"),
    MATH(r"(A \cup B)^c = A^c \cap B^c \qquad (A \cap B)^c = A^c \cup B^c \qquad A \cap (B \cup C) = (A \cap B) \cup (A \cap C)"),
    P("De Morgan's first law is how \"at least one\" problems are solved. P(at least one success in n tries) is P(A₁ ∪ … ∪ Aₙ), a union that is messy to count directly. Its complement is \"no successes\", an intersection of failures, which under independence is just a product: 1 − (1 − p)ⁿ."),
    P("For finite sets an identity can be **checked exhaustively**: try every possible choice of A, B and C inside a small universe. That is not a proof for all sets, but a single failure is a disproof, and it catches most mistakes in a derivation."),
    code("Every pair of subsets of a 4-element universe, checked", """
        from itertools import combinations

        U = frozenset(range(4))
        subsets = [frozenset(c) for k in range(5) for c in combinations(U, k)]
        comp = lambda S: U - S

        pairs = [(A, B) for A in subsets for B in subsets]
        print("subsets:", len(subsets), " pairs checked:", len(pairs))
        print("(A ∪ B)ᶜ == Aᶜ ∩ Bᶜ for all:", all(comp(A | B) == comp(A) & comp(B) for A, B in pairs))
        print("(A ∩ B)ᶜ == Aᶜ ∪ Bᶜ for all:", all(comp(A & B) == comp(A) | comp(B) for A, B in pairs))
        bad = [(set(A), set(B)) for A, B in pairs if comp(A | B) != comp(A) | comp(B)]
        print("the false 'law' (A ∪ B)ᶜ == Aᶜ ∪ Bᶜ fails on", len(bad), "pairs, e.g.", bad[1])
    """),
    H2("04", "products", "Cartesian products and counting"),
    P("The **Cartesian product** A × B is the set of all ordered pairs (a, b) with a ∈ A and b ∈ B, so |A × B| = |A| · |B|. Rolling two dice has sample space {1, …, 6} × {1, …, 6}, with 36 equally likely outcomes. A set with n elements has 2ⁿ subsets, because each element is independently in or out: the **power set** of a 4-element set has 16 members, which is the 16 printed above."),
    code("Two dice as a Cartesian product", """
        from itertools import product
        from fractions import Fraction

        omega = list(product(range(1, 7), repeat=2))
        sum7 = [w for w in omega if sum(w) == 7]
        doubles = [w for w in omega if w[0] == w[1]]
        print("|Ω| =", len(omega))
        print("P(sum is 7) =", Fraction(len(sum7), len(omega)))
        print("P(double) =", Fraction(len(doubles), len(omega)))
        print("sum 7 and double disjoint:", set(sum7).isdisjoint(doubles))
    """),
    H2("05", "logic", "Logic: statements and implications"),
    P("A **proposition** is a statement that is either true or false. Propositions combine with **and** (∧), **or** (∨, inclusive) and **not** (¬), exactly as sets combine with ∩, ∪ and complement. The connective that causes trouble is **implication**, p ⇒ q, \"if p then q\": it is false only when p is true and q is false."),
    TABLE(["p", "q", "p ⇒ q", "converse q ⇒ p", "contrapositive ¬q ⇒ ¬p"],
          [["T", "T", "T", "T", "T"], ["T", "F", "**F**", "T", "**F**"], ["F", "T", "T", "**F**", "T"], ["F", "F", "T", "T", "T"]],
          caption="An implication always has the same truth value as its contrapositive, but not as its converse."),
    UL("**The contrapositive is equivalent.** \"If a test is significant at 1%, it is significant at 5%\" is the same claim as \"if it is not significant at 5%, it is not significant at 1%\".",
       "**The converse is a different claim.** \"If it rained, the grass is wet\" does not give \"if the grass is wet, it rained\". Inferring the converse is called **affirming the consequent**.",
       "**Necessary and sufficient.** p ⇒ q means p is sufficient for q and q is necessary for p. Independence is sufficient for zero correlation, but not necessary (lesson 3.7)."),
    CALLOUT("trap", "Statistical reasoning that affirms the consequent",
            "\"If the treatment works, we would see a difference. We saw a difference, so the treatment works\" is the converse fallacy. A difference can also come from chance, bias or confounding. Hypothesis testing is built the other way round, on the contrapositive: if H₀ were true, data this extreme would be rare; we saw such data, so we doubt H₀ (lesson 5.4). Even that argument only makes H₀ doubtful; it never proves the alternative."),
    P("**Quantifiers** say how many: ∀ (\"for all\") and ∃ (\"there exists\"). Negating a quantified statement swaps the quantifier and negates the inside, which is De Morgan again: ¬(∀x: P(x)) is ∃x: ¬P(x). That is why one counterexample disproves a universal claim, while no number of examples proves it."),
    code("Truth tables, generated rather than memorised", """
        from itertools import product

        implies = lambda p, q: (not p) or q
        print(" p     q     p=>q  q=>p  ~q=>~p")
        for p, q in product([True, False], repeat=2):
            print(f"{p!s:<6}{q!s:<6}{implies(p, q)!s:<6}{implies(q, p)!s:<6}{implies(not q, not p)!s}")
        same = all(implies(p, q) == implies(not q, not p) for p, q in product([True, False], repeat=2))
        print("implication == contrapositive in every row:", same)
    """),
    H2("06", "proof", "Five proof patterns you will meet"),
    P("Statistics texts justify results with a small set of proof patterns. Recognising the pattern makes a derivation much easier to follow."),
    DL(("Direct proof", "Assume the premise and derive the conclusion step by step. The derivation Σ(xᵢ − x̄) = 0 in lesson 0.3 is a direct proof."),
       ("Contrapositive", "To prove p ⇒ q, prove ¬q ⇒ ¬p instead. Example: if n² is even then n is even. Contrapositive: if n is odd, n = 2k + 1, then n² = 4k² + 4k + 1 is odd."),
       ("Contradiction", "Assume the conclusion is false and derive something impossible. The classic: if √2 = a/b in lowest terms, then a² = 2b², so a is even, so b is even too, contradicting \"lowest terms\"."),
       ("Induction", "Prove a statement for n = 1, then prove that if it holds for n it holds for n + 1. Example: Σᵢ₌₁ⁿ i = n(n + 1)/2 holds at n = 1, and adding n + 1 to n(n + 1)/2 gives (n + 1)(n + 2)/2."),
       ("Counterexample", "One case where a universal claim fails disproves it. \"Uncorrelated variables are independent\" fails for X uniform on {−1, 0, 1} and Y = X².")),
    CALLOUT("insight", "Simulation checks, proof explains",
            "A simulation that agrees with a formula on a million trials is strong evidence, and a simulation that disagrees has found a bug in one of them. But only a derivation tells you **why** the formula holds and when it stops holding. This course uses both: derive first, then check the derivation with code."),
    EX("Inclusion–exclusion for three sets", "core", 20,
       ["Extend the two-set rule to three sets, check it exhaustively, then use it on a survey."],
       ["Write |A ∪ B ∪ C| in terms of the sizes of the sets and their intersections, by thinking about how often an element in all three is counted",
        "Check the formula on many random triples of subsets of {0, …, 19}",
        "In a survey of 200 people, 90 use product A, 70 use B and 60 use C; 30 use A and B, 25 use A and C, 20 use B and C, and 10 use all three. How many use none?"],
       "An element in exactly one set is counted once by |A| + |B| + |C|. An element in all three is counted 3 times by the singles, subtracted 3 times by the pairs, so the triple term must add it back once.",
       solution("incl_excl.py", """
           import random

           random.seed(0)
           U = range(20)
           ok = True
           for _ in range(10_000):
               A, B, C = ({x for x in U if random.random() < 0.4} for _ in range(3))
               lhs = len(A | B | C)
               rhs = (len(A) + len(B) + len(C) - len(A & B) - len(A & C) - len(B & C)
                      + len(A & B & C))
               ok &= lhs == rhs
           print("holds on 10,000 random triples:", ok)

           union = 90 + 70 + 60 - 30 - 25 - 20 + 10
           print("use at least one:", union, " use none:", 200 - union)
       """, [P("**The formula.** |A ∪ B ∪ C| = |A| + |B| + |C| − |A ∩ B| − |A ∩ C| − |B ∩ C| + |A ∩ B ∩ C|. An element in exactly two sets is counted twice and subtracted once; an element in all three is counted three times, subtracted three times, and added back once. Every element of the union ends up counted exactly once."),
             P("**The survey.** 90 + 70 + 60 − 30 − 25 − 20 + 10 = 155 use at least one product, so 200 − 155 = 45 use none. The same formula with probabilities in place of counts gives P(A ∪ B ∪ C).")])),
    CALLOUT("scenario", "Incident: a reach number counted twice",
            "**Symptom.** A marketing report said a campaign reached 1.42 million unique users across email, app and web, which was more than the 1.2 million users the company had.",
            "**Mechanism.** The figure was |email| + |app| + |web|, three counts added together. Users reached on two or three channels were counted two or three times, because the report treated three overlapping sets as if they were disjoint.",
            "**Fix.** The pipeline switched to counting the union directly, taking the distinct user IDs across all three channel tables (a `UNION` in SQL rather than three `COUNT`s), which gave 0.87 million. The per-channel counts stayed in the report, labelled as overlapping, with the pairwise overlaps beside them so the inclusion–exclusion arithmetic could be checked."),
]

L = lesson(
    "0.4",
    lede="Probability is set theory with numbers attached: an event is a set of outcomes, \"and\" is intersection, \"or\" is union, \"not\" is complement. **This lesson builds those operations on one Venn diagram, derives inclusion–exclusion and De Morgan's laws, and then turns to the logic behind statistical arguments, where confusing a statement with its converse is one of the most common reasoning errors.** It ends with the five proof patterns that later derivations use.",
    objectives=["Use set notation and the four set operations, and compute them in Python",
                "Apply inclusion–exclusion to count or compute the probability of a union",
                "Use De Morgan's laws, including to solve \"at least one\" problems",
                "Distinguish an implication from its converse and contrapositive",
                "Recognise direct proof, contrapositive, contradiction, induction and counterexample"],
    prerequisites=["0.3"],
    blocks=blocks,
    takeaways=["An event is a **subset of the sample space**; and/or/not are intersection/union/complement.",
               "**Inclusion–exclusion:** |A ∪ B| = |A| + |B| − |A ∩ B|, and the same for probabilities.",
               "Disjoint sets (mutually exclusive events) have an empty intersection, so their counts simply add.",
               "**De Morgan:** (A ∪ B)ᶜ = Aᶜ ∩ Bᶜ. \"At least one\" = 1 − \"none\".",
               "|A × B| = |A| · |B|, and an n-element set has 2ⁿ subsets.",
               "p ⇒ q is equivalent to its **contrapositive** ¬q ⇒ ¬p, never to its converse q ⇒ p.",
               "Affirming the consequent (\"we saw a difference, so the treatment works\") is a fallacy.",
               "One counterexample disproves a universal claim; no number of examples proves one.",
               "Exhaustive checks on small cases catch most derivation errors; proofs explain why."],
    quiz=[Q("In a group of 50, 30 like tea, 25 like coffee and 10 like both. How many like neither?",
            ["0", "5", "15", "10"],
            1, "By inclusion–exclusion, 30 + 25 − 10 = 45 like at least one, so 50 − 45 = 5 like neither. Answer 0 forgets to subtract the overlap, which would mean 55 people in a group of 50. 15 and 10 do not start from the group total of 50."),
          Q("Which statement is equivalent to \"if the p-value is below 0.01, it is below 0.05\"?",
            ["If it is below 0.05, it is below 0.01", "If it is not below 0.05, it is not below 0.01", "If it is not below 0.01, it is not below 0.05", "It is below 0.01 or it is below 0.05"],
            1, "That is the contrapositive, ¬q ⇒ ¬p, which always has the same truth value. The first option is the converse, which is false (0.03 is below 0.05 but not below 0.01); the third is the inverse, equivalent to the converse."),
          Q("By De Morgan's law, the complement of A ∩ B is:",
            ["Aᶜ ∩ Bᶜ", "Aᶜ ∪ Bᶜ", "A ∪ B", "A − B"],
            1, "Not (A and B) means not A, or not B, or both: Aᶜ ∪ Bᶜ. Aᶜ ∩ Bᶜ is the complement of the union instead, which is a smaller set."),
          Q("What does one counterexample show about the claim \"all uncorrelated variables are independent\"?",
            ["Nothing until it is replicated", "The claim is false", "The claim is usually true", "The claim needs a larger sample"],
            1, "A universal claim (∀) is false as soon as one case fails, because its negation is an existence claim (∃). X uniform on {−1, 0, 1} with Y = X² is uncorrelated with X but completely determined by it.")],
    interview=[IQ("foundation", "What is the probability of at least one six in four rolls of a fair die?",
                  "A strong answer uses the complement immediately instead of adding cases.",
                  "\"At least one six\" is a union of four events, which is awkward to add directly because they overlap. Its complement is \"no six in any roll\", an intersection, and with independent rolls that is (5/6)⁴ = 0.482. So the answer is 1 − 0.482 = 0.518. That is De Morgan's law turning a union into an intersection of complements."),
               IQ("core", "Are mutually exclusive events independent?",
                  "Interviewers look for the precise answer, with the reason and the exception.",
                  "Almost never. If A and B are mutually exclusive, P(A ∩ B) = 0. Independence needs P(A ∩ B) = P(A)P(B), which is then positive whenever both events have positive probability. So mutually exclusive events with non-zero probabilities are dependent; in fact, knowing A happened tells you B certainly did not. The only exception is when one of the events has probability zero."),
               IQ("core", "A colleague says: \"Our model is accurate, so its predictions should correlate with the outcome. They do correlate, so the model is accurate.\" What is wrong?",
                  "A strong answer names the logical form and gives a concrete way the conclusion fails.",
                  "That is affirming the consequent: from p ⇒ q and q they conclude p. Correlation is necessary for accuracy but not sufficient. A model that is biased by a constant, or that ranks outcomes correctly but is badly calibrated, correlates well but is inaccurate. To support accuracy you test it directly, with an error metric such as RMSE or log-loss on held-out data, and a calibration check.")],
)

emit(L, "courses/maths/lessons/00_foundations/0.4.js", "Sets, Logic and Proof")
