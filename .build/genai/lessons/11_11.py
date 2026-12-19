from mk import *
p = Patch("11.11")
p.code("Measured: a $1.00 per-user daily cap", "A $1.00 per-user daily cap against four scenarios (executed)", '''
CAP = 1.00
scenarios = [("baseline", 1000, 18, 0.022), ("one buggy client looping", 1, 50000, 0.022),
             ("traffic grows 10x", 10000, 18, 0.022), ("prompt bloat, same volume", 1000, 18, 0.054)]
print(f"{'scenario':28} {'users':>6} {'calls ea':>9} {'$/call':>9} {'total $':>10} {'per user':>9}  cap fires?")
for name, users, calls, per_call in scenarios:
    per_user = calls * per_call
    print(f"{name:28} {users:6} {calls:9} {per_call:9.5f} {users * per_user:10.2f} {per_user:9.2f}  {'YES' if per_user > CAP else 'no'}")
''', "The cap fires on one of four, and not on either of the two that would surprise you most.")
p.code("Measured: a 10% run-rate overrun", "A 10% run-rate overrun against a $20,000 budget (executed)", '''
BUDGET, DAYS = 20_000, 30
daily = BUDGET * 1.10 / DAYS
for day in (5, 10, 20, 30):
    spent = daily * day
    projected = spent / day * DAYS
    status = "HARD CAP -- stop non-essential traffic" if spent >= BUDGET else (f"WARN -- projected ${projected:,.0f}, over budget" if projected > BUDGET else "ok")
    print(f"  day {day:2}: spent ${spent:8,.0f} of ${BUDGET:,}  ->  {status}")
''', "The warning fires on day 5. The hard cap fires on day 30, when the only option left is switching the feature off.")
p.save()
