from mk import *
p = Patch("12.5")
p.code("What a tokeniser shift does", "What a tokeniser shift does to the cost alert (executed)", '''
INPUT_SHARE = 0.794          # share of this route's cost that comes from input tokens
ALERT = 0.15
for shift in (0.049, 0.10, 0.20):
    cost_change = shift * INPUT_SHARE
    print(f"  a {shift:.1%} token-count shift -> cost {cost_change:+.1%} -> a {ALERT:.0%} alert {'FIRES' if cost_change >= ALERT else 'does NOT fire'}")
''', "The 4.9% spread measured across five tokenisers in 12.4 produces a 3.9% cost change on a route where input is about 80% of the cost.")
p.save()
