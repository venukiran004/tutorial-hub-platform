from mk import *
p = Patch("11.10")
p.code("Measured: 12 steps", "12 steps, with the context growing (executed)", '''
PRICE_IN, PRICE_OUT = 5.0, 15.0
cost = lambda tin, tout: (tin * PRICE_IN + tout * PRICE_OUT) / 1e6
total, rows = 0.0, []
for step in range(1, 13):
    tin = 3200 + 950 * (step - 1)                     # every thought and tool result re-enters the context
    tout = 400 if step == 12 else 150
    total += cost(tin, tout)
    rows.append((step, tin, tout, cost(tin, tout), total))
print(f"{'step':6} {'input':>8} {'output':>8} {'$ this step':>12} {'$ cumulative':>13}")
for r in rows[:4] + rows[-3:]:
    print(f"{r[0]:<6} {r[1]:8} {r[2]:8} {r[3]:12.5f} {r[4]:13.5f}")
single = cost(3200, 400)
print(f"\\n12 steps: ${total:.5f} against ${single:.5f} for one call = {total / single:.1f}x")
''', "The prompt goes from 3,200 to 13,650 tokens, because every thought and tool result re-enters the context.")
p.save()
