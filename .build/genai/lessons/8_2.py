from mk import *
p = Patch("8.2")
NOTE = "Measured on GPT-2 when this lesson was written and not run again in this pass, because no model is run here. The arithmetic below re-derives the other numbers from this one measurement."
p.rec("g82.py §A", NOTE, "On real text with GPT-2")
p.rec("g82.py §B — the same text under five", "Token counts recorded with the same text; the program that follows re-derives the perplexities from them.", "The same text under five tokenisers")
p.code("g82.py §B — one measured total NLL", "One total NLL, five tokenisations (executed)", '''
import math
total_nll, n_gpt2 = 245.0513, 48                # recorded from GPT-2: total NLL of the text, and its token count
counts = {"bert-base-uncased": 47, "distilbert-base-uncased": 47, "gpt2": 48, "roberta-base": 50, "t5-small": 55}
print(f"gpt2 total NLL for this text: {total_nll:.4f} nats (recorded)\\n")
print(f"{'if tokenised as':38} {'tokens':>6} {'PPL would read':>15}")
ppl = {name: math.exp(total_nll / n) for name, n in counts.items()}
for name, n in counts.items():
    print(f"{name:38} {n:>6} {ppl[name]:>15.4f}")
print(f"\\nSAME model, SAME text, SAME total surprise -- PPL from {min(ppl.values()):.2f} to {max(ppl.values()):.2f}")
''', "A 2.13× range on one model and one text. Published perplexity differences between models are routinely smaller than this.")
p.code("g82.py §C", "Bits per byte, reconciled (executed)", '''
n_bytes = 244
bits = total_nll / math.log(2)
print(f"total NLL  : {total_nll:.4f} nats = {bits:.4f} bits")
print(f"bytes      : {n_bytes}")
print(f"bits-per-byte: {bits / n_bytes:.4f}")
print(f"\\nReconstructed PPL at gpt2's tokenisation: {math.exp(total_nll / n_gpt2):.4f}")
''', "The round-trip check matters: it confirms bits per byte carries the same information, normalised by bytes instead of tokens.")
p.save()
