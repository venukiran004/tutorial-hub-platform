"""split.py file: writes every '#### 1_1' section of a batch file to lessons/1_1.py, with the two usual first lines."""
import re, sys
from pathlib import Path
here = Path(__file__).parent / "lessons"
parts = re.split(r"^#### (\d+_\d+)\n", Path(sys.argv[1]).read_text(encoding="utf8"), flags=re.M)
for name, body in zip(parts[1::2], parts[2::2]):
    (here / f"{name}.py").write_text(f'from mk import *\np = Patch("{name.replace("_", ".")}")\n{body.strip()}\np.save()\n', encoding="utf8", newline="\n")
print(" ".join(parts[1::2]))
