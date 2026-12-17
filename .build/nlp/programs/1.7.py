# %% 1 | table
[["Text span", "Label", "The label covers"],
 ["Apple Inc.", "`ORG`", "Companies, agencies, institutions"],
 ["Steve Jobs", "`PERSON`", "People, including fictional ones"],
 ["Cupertino", "`GPE`", "Countries, cities, states"],
 ["California", "`GPE`", "Countries, cities, states"],
 ["April 1, 1976", "`DATE`", "Absolute or relative dates"]]

# %% 2 | From tags back to spans (executed)
tokens = "Apple Inc. was founded by Steve Jobs in Cupertino".split()
tags = ["B-ORG", "I-ORG", "O", "O", "O", "B-PER", "I-PER", "O", "B-GPE"]

def spans(tags):
    """(type, first token, last token) for every entity in a BIO sequence."""
    found, start = [], None
    for i, tag in enumerate(tags + ["O"]):
        if start is not None and not (tag.startswith("I-") and tag[2:] == tags[start][2:]):
            found.append((tags[start][2:], start, i - 1)); start = None
        if tag.startswith("B-"): start = i
    return found

for token, tag in zip(tokens, tags): print(f"{token:10s} {tag}")
print(spans(tags))

# %% 3 | Two names in a row: IO against BIO (executed)
words = ["met", "Steve", "Jobs", "Tim", "Cook", "today"]
io = ["O", "PER", "PER", "PER", "PER", "O"]
bio = ["O", "B-PER", "I-PER", "B-PER", "I-PER", "O"]
runs = [[i for i, t in enumerate(io) if t == "PER"]]                 # without B- a run can only be one entity
print("IO :", [" ".join(words[i] for i in r) for r in runs])
print("BIO:", [" ".join(words[a:b + 1]) for _, a, b in spans(bio)])

# %% 4 | Number of tags in each scheme (executed)
for n in (4, 9, 18): print(f"{n:2d} entity types: IO {n + 1:2d} tags, BIO {2 * n + 1:2d}, BIOES {4 * n + 1:2d}")

# %% 5 | One wrong token, scored two ways (executed)
gold = ["B-PER", "I-PER", "I-PER", "O", "B-ORG", "I-ORG"]
pred = ["B-PER", "I-PER", "O", "O", "B-ORG", "I-ORG"]
g, p = set(spans(gold)), set(spans(pred))
precision, recall = len(g & p) / len(p), len(g & p) / len(g)
print("gold spans:", sorted(g)); print("predicted :", sorted(p))
print(f"token accuracy {sum(a == b for a, b in zip(gold, pred)) / len(gold):.1%}")
print(f"span precision {precision:.2f}, recall {recall:.2f}, F1 {2 * precision * recall / (precision + recall):.2f}")

# %% 6 | Which tag may follow which? (executed)
names = ["O", "B-PER", "I-PER", "B-ORG", "I-ORG"]
def allowed(a, b): return not b.startswith("I-") or a[2:] == b[2:]         # I-X needs B-X or I-X before it
print("from \\ to " + "".join(f"{b:7s}" for b in names))
for a in names: print(f"{a:10s}" + "".join(f"{'ok' if allowed(a, b) else '--':7s}" for b in names))
print(sum(not allowed(a, b) for a in names for b in names), "of 25 transitions are invalid")

# %% 7 | table
[["Approach", "Good when", "Main cost"],
 ["Rules and regular expressions", "The pattern is fixed: dates, invoice numbers", "Misses everything you did not write a rule for"],
 ["CRF or BiLSTM-CRF", "A few thousand labelled sentences, small hardware", "Hand-made features, or a separate training run"],
 ["spaCy NER", "Standard entity types, high speed on a CPU", "Needs training data for your own types"],
 ["Fine-tuned transformer", "Accuracy matters most", "Slower; a GPU helps"],
 ["LLM with a prompt", "No labels yet, or the types change often", "Cost per call, and output that varies"]]
