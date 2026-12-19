from mk import *
p = Patch("10.11")
p.code("Priced at $3.00", "Priced at $3.00 / $15.00 per million (executed)", '''
PRICE_IN, PRICE_OUT = 3.00, 15.00
REQUESTS_PER_DAY = 100_000
cost = lambda tin, tout: (tin * PRICE_IN + tout * PRICE_OUT) / 1e6
gen, judge = cost(1842, 214), cost(2356, 150)
print(f"one generation :  1842 in / 214 out = ${gen:.5f}")
print(f"one judge call :  2356 in / 150 out = ${judge:.5f}")
print(f"  -> the judge is {judge / gen:.0%} of the call it scores, because it reads the context too\\n")
print(f"{'judge sample rate':20} {'judge $/day':>12} {'gen $/day':>12} {'overhead':>10}")
for rate in (1.0, 0.10, 0.05, 0.02):
    jd, gd = judge * REQUESTS_PER_DAY * rate, gen * REQUESTS_PER_DAY
    print(f"{rate:<20.0%} {jd:12.2f} {gd:12.2f} {jd / gd:10.1%}")
''', "The judge must read the retrieved context, the answer and a rubric, so its input is larger than the generation's. 100,000 requests a day.")
p.save()
