from mk import *
p = Patch("9.12")
p.code("g91.py §G", "The three steps (executed)", '''
TABLE = {("pass", "pass"): 50, ("pass", "fail"): 12, ("fail", "pass"): 8, ("fail", "fail"): 30}   # (judge, human): count
n = sum(TABLE.values())
judge = {j: sum(v for (jj, _), v in TABLE.items() if jj == j) for j in ("pass", "fail")}
human = {h: sum(v for (_, hh), v in TABLE.items() if hh == h) for h in ("pass", "fail")}
po = (TABLE[("pass", "pass")] + TABLE[("fail", "fail")]) / n
pe = sum(judge[l] * human[l] for l in ("pass", "fail")) / n ** 2
kappa = (po - pe) / (1 - pe)
print(f"step 1 -- observed agreement (the diagonal): p_o = {po:.2f}")
print(f"step 2 -- chance agreement (from the margins): p_e = ({judge['pass']} x {human['pass']} + {judge['fail']} x {human['fail']}) / {n * n} = {pe:.4f}")
print(f"step 3 -- kappa = ({po:.2f} - {pe:.4f}) / (1 - {pe:.4f}) = {kappa:.4f}")
''', "Step 2 is the one worth understanding: chance agreement comes from the margins, not from the diagonal.")
p.save()
