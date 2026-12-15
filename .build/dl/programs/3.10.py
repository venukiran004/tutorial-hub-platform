# %% 1 | Merge the runs, then delete the blanks (executed)
from itertools import groupby
def collapse(frames, blank="-"):
    return "".join(s for s, _ in groupby(frames) if s != blank)
for f in ("h-eel-lll-o", "hello", "h-e-l-l-o", "heelllloo", "hel-lo"):
    print(f"{f:12s} -> {collapse(f)!r}")
