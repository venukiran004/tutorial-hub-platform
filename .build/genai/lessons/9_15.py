from mk import *
p = Patch("9.15")
p.code("verified", "Total latency of one answer (executed)", '''
ttft_ms, tpot_ms, output_tokens = 400, 25, 200
total = ttft_ms + tpot_ms * output_tokens
print(f"TTFT   = {ttft_ms} ms\\nTPOT   = {tpot_ms} ms/token\\noutput = {output_tokens} tokens\\n")
print(f"total = {ttft_ms} + ({tpot_ms} x {output_tokens}) = {total:,} ms")
''', "5.4 seconds. The arithmetic is trivial; what it means depends entirely on one product decision: streaming or not.")
p.save()
