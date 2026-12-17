# %% 1 | Five scorers, one pair (executed)
from rapidfuzz import fuzz
scorers = ["ratio", "partial_ratio", "token_sort_ratio", "token_set_ratio", "WRatio"]
for name in scorers: print(f"{name:17} {getattr(fuzz, name)('New York Mets', 'the Mets of New York'):5.1f}")

# %% 2 | Sorting the words first (executed)
a, b = "New York Mets", "Mets New York"
print(f"ratio {fuzz.ratio(a, b):.1f}   token_sort_ratio {fuzz.token_sort_ratio(a, b):.1f}   both become {' '.join(sorted(b.split()))!r}")

# %% 3 | The reordered name, and its comma (executed)
from rapidfuzz import utils
for name in scorers[:4]:
    f = getattr(fuzz, name)
    print(f"{name:17} {f('John Smith', 'Smith, John'):5.1f}   lower case, punctuation removed: {f('John Smith', 'Smith, John', processor=utils.default_process):5.1f}")

# %% 4 | Where each scorer breaks (executed)
print(f"{'pair':28} " + "  ".join(f"{n:>16}" for n in scorers[:4]))
for a, b in (("John Smith", "Smith, John"), ("John Smith", "Jon Smyth"), ("Acme Ltd", "Acme Limited"), ("Smith", "Smith Smith Smith"), ("cat", "category")):
    print(f"{a + ' / ' + b:28} " + "  ".join(f"{getattr(fuzz, n)(a, b):16.0f}" for n in scorers[:4]))

# %% 5 | Comparing every pair (executed)
for n in (1_000, 10_000, 100_000, 1_000_000):
    pairs = n * (n - 1) // 2; hours = pairs / 10_000 / 3600
    print(f"{n:9,} records: {pairs:15,} pairs, {hours * 60:11,.1f} minutes or {hours / 24:7,.1f} days at 10,000 pairs per second")

# %% out:The library, with the two arguments that change the cost
