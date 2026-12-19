from mk import *
p = Patch("10.12")
p.code("Verified — smallest drop", "The smallest drop a 2-sigma alert can see, at p = 0.95 (executed)", '''
import math
p_rate = 0.95
for n in (50, 200, 1000):
    drop = 2 * math.sqrt(p_rate * (1 - p_rate) / n)
    print(f"  N={n:<5}/day  smallest drop a 2-sigma alert can see: {100 * drop:.1f} pts")
''', "So a 200-sample daily evaluation cannot distinguish 95% from 93%.")
p.save()
