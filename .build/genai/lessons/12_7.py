from mk import *
p = Patch("12.7")
p.code("Measured: what +44% output costs", "What +44% output costs, by input size (executed)", '''
PRICE_IN, PRICE_OUT = 3.0, 15.0
OLD_OUT, NEW_OUT = 310, 445
print(f"{'input tokens':16} {'cost old':>10} {'cost new':>10} {'increase':>10}")
for n_in in (226, 500, 1000, 1842, 3200, 8000):
    old = (n_in * PRICE_IN + OLD_OUT * PRICE_OUT) / 1e6
    new = (n_in * PRICE_IN + NEW_OUT * PRICE_OUT) / 1e6
    print(f"{n_in:<16} {old:10.6f} {new:10.6f} {new / old - 1:10.1%}")
''', "445/310 is +43.5% output. The cost impact depends entirely on the input size, which the example never states. Prices: $3 and $15 per million tokens.")
p.save()
