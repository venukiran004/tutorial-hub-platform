# %% use
Jaro
And the Winkler bonus

# %% 1 | Six pairs through both functions (executed)
for a, b in (("MARTHA", "MARHTA"), ("DIXON", "DICKSONX"), ("JELLYFISH", "SMELLYFISH"), ("Jon", "John"), ("Smith", "Smyth"), ("abcd", "dcba")):
    print(f"{a + ' / ' + b:24} Jaro {jaro(a, b):.4f}   Jaro-Winkler {jaro_winkler(a, b):.4f}")

# %% 2 | The bonus, term by term (executed)
for a, b, prefix in (("Jon", "John", 2), ("Smith", "Smyth", 2), ("DIXON", "DICKSONX", 2)):
    j = jaro(a, b); print(f"{a} / {b}: {j:.4f} + {prefix} x 0.1 x (1 - {j:.4f}) = {j + prefix * 0.1 * (1 - j):.4f}")

# %% out:And the two libraries that ship it
