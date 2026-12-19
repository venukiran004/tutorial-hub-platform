from mk import *
p = Patch("8.5")
p.code("g85.py §A", "What a rating gap means, and what a win is worth (executed)", '''
import math

def expected(ra, rb):
    return 1.0 / (1.0 + 10 ** ((rb - ra) / 400))

print(f"  {'rating gap':20} {'P(A wins)':>10}   Elo move on a win (K=32)")
for gap in (0, 25, 50, 100, 200, 400):
    p_win = expected(1500 + gap, 1500)
    print(f"  {'+' + str(gap):20} {p_win:10.4f}   {32 * (1 - p_win):18.2f}")
''', "A 400-point gap means the favourite wins 90.9% of the time. That is the definition of the scale.")
p.code("g85.py §B", "An interval on a win rate, converted to Elo (executed)", '''
p_true = expected(1520, 1500)
print(f"  two models 20 Elo apart: P(better one wins) = {p_true:.4f}\\n")
print(f"  {'comparisons':12} {'se of win rate':>15} {'95% CI halfwidth':>17} {'Elo halfwidth':>14}")
for n in (100, 500, 1000, 5000, 10000, 50000):
    se = math.sqrt(p_true * (1 - p_true) / n)
    hw = 1.96 * se
    elo_hw = hw * 400 / (math.log(10) * p_true * (1 - p_true))      # chain rule through the Elo curve
    print(f"  {n:<12} {se:15.5f} {hw:17.5f} {elo_hw:14.1f}")
need = (1.96 * 400 / (math.log(10) * math.sqrt(p_true * (1 - p_true)) * 20)) ** 2
print(f"\\n  to resolve a 20-Elo gap needs ~{need:.0f} comparisons.")
''', "At 100 comparisons the interval is ±68 Elo, more than three times the gap being measured.")
p.save()
