from mk import *
p = Patch("9.11")
p.code("the same 100 comparisons", "The same 100 comparisons, run twice with the order swapped (executed)", '''
a_first = 62           # A wins 62 of 100 when shown first (the measured inputs of this example)
b_first = 45           # A wins 45 of 100 when B is shown first
print(f"A shown first : A wins {a_first}% of the time")
print(f"B shown first : A wins {b_first}% of the time\\n")
print(f"order-averaged A win rate = ({a_first} + {b_first}) / 2 = {(a_first + b_first) / 2}%")
print(f"position bias magnitude   = {a_first} - {b_first}        = {a_first - b_first} points")
''', "Read the two input lines before the two output lines: the inputs are the example's judge results; the arithmetic is what you run on yours.")
p.save()
