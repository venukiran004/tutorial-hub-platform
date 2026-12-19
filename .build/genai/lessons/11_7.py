from mk import *
p = Patch("11.7")
p.code("A support assistant, decomposed", "A support assistant, decomposed (executed)", '''
PRICE_IN, PRICE_OUT = 5.0, 15.0                      # $ per million tokens
parts = {"system prompt + instructions": 600, "10 few-shot examples": 2500, "retrieved context (8 chunks)": 3200,
         "conversation history (full)": 1500, "user message": 200}
for name, n in parts.items():
    print(f"  {name:32} {n:6,} tokens")
n_in, n_out = sum(parts.values()), 400
call = (n_in * PRICE_IN + n_out * PRICE_OUT) / 1e6
print(f"  {'INPUT total':32} {n_in:6,} tokens\\n  {'OUTPUT (answer)':32} {n_out:6,} tokens")
print(f"\\n  per call = ${n_in * PRICE_IN / 1e6:.3f} + ${n_out * PRICE_OUT / 1e6:.3f} = ${call:.3f}  ->  ${call * 1e6:,.0f} / month at 1,000,000 calls")
''', "The few-shot examples, the retrieved chunks and the history are 7,200 of the 8,000 input tokens.")
p.code("Measured: the input share", "The input share through the chain of savings (executed)", '''
steps = [("Baseline", {}), ("Trim few-shot 10->3", {"10 few-shot examples": 750}), ("Rerank chunks 8->3", {"retrieved context (8 chunks)": 1200}),
         ("Summarize history", {"conversation history (full)": 450})]
current = dict(parts)
for name, change in steps:
    current.update(change)
    cin = sum(current.values()) * PRICE_IN
    cout = n_out * PRICE_OUT
    print(f"  {name:24} input {cin / (cin + cout):6.1%} of cost, output {cout / (cin + cout):6.1%}   (input {sum(current.values()):,} tokens)")
''', "Output goes from an eighth of the bill to over a quarter, without changing by a single token.")
p.save()
