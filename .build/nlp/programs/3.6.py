# %% use
extracting a token's vector at a chosen layer
# %% after:extracting a token's vector at a chosen layer | Four sentences with bank in the same position (executed)
finance = ["The bank raised its interest rates again.", "The bank approved my loan application."]
river = ["The bank was muddy after the flood.", "The bank was covered in tall reeds."]
def cos(a, b, layer=-1, w1="bank", w2="bank"):
    return torch.cosine_similarity(vec(a, w1, layer), vec(b, w2, layer), dim=0).item()
print(f"finance / finance  {cos(*finance):.4f}")
print(f"river   / river    {cos(*river):.4f}")
for f, r in zip(finance, river): print(f"finance / river    {cos(f, r):.4f}")

# %% 1 | Which layer separates senses best? 45 words from SemCor (executed)
import random
from collections import defaultdict
from nltk.corpus import semcor
uses = defaultdict(list)                                     # (word, sense) -> sentences, labelled by hand
for sent in semcor.tagged_sents(tag="sem")[:12000]:
    words = [w for chunk in sent for w in (chunk.leaves() if hasattr(chunk, "leaves") else chunk)]
    if not 6 <= len(words) <= 40: continue
    for chunk in sent:
        if hasattr(chunk, "label") and hasattr(chunk.label(), "synset") and len(chunk.leaves()) == 1:
            w = chunk.leaves()[0].lower()
            if words.count(w) == 1 and len(tok.tokenize(w)) == 1: uses[w, chunk.label().synset().name()].append(" ".join(words))
senses = defaultdict(list)
for (w, s), sents in sorted(uses.items()):
    if len(sents) >= 6: senses[w].append(random.Random(0).sample(sents, 6))
senses = {w: g for w, g in senses.items() if len(g) >= 2 and w.isalpha()}
words = sorted(senses)[:45]
def all_layers(sentence, w):
    enc = tok(sentence, return_tensors="pt", truncation=True); at = enc["input_ids"][0].tolist().index(tok.convert_tokens_to_ids(w))
    with torch.no_grad(): return torch.stack([h[0, at] for h in mod(**enc).hidden_states])
right, gap, n = torch.zeros(13), torch.zeros(13), 0
for w in words:
    X = torch.stack([all_layers(s, w) for g in senses[w] for s in g]); y = torch.tensor([i for i, g in enumerate(senses[w]) for _ in g])
    X = torch.nn.functional.normalize(X, dim=-1); S = torch.einsum("ald,bld->lab", X, X)
    eye = torch.eye(len(y), dtype=torch.bool); same = (y[:, None] == y) & ~eye
    gap += S[:, same].mean(1) - S[:, y[:, None] != y].mean(1)
    right += (y[S.masked_fill(eye, -9).argmax(-1)] == y).sum(1); n += len(y)
print(f"{len(words)} words, {sum(len(g) for g in (senses[w] for w in words))} senses, {n} sentences; for example", ", ".join(words[:8]))
chance = sum(6 * len(senses[w]) * 5 / (6 * len(senses[w]) - 1) for w in words) / n
print(f"layer   cosine gap   nearest neighbour has the same sense   (chance {chance:.1%})")
for l in range(13): print(f"{l:5d} {gap[l] / len(words):+12.4f} {right[l] / n:12.1%}")

# %% 2 | Five ambiguous words, first layer and last (executed)
tests = {"bank": ("The bank raised its interest rates again.", "We sat on the bank of the river."),
         "bat": ("The bat flew out of the cave at night.", "He swung the bat and missed the ball."),
         "plant": ("The plant needs water and sunlight.", "Workers at the plant went on strike."),
         "light": ("The light in this room is dim.", "The light suitcase was easy to carry."),
         "spring": ("The spring in the mattress is broken.", "The spring brings rain and flowers.")}
for word, (a, b) in tests.items():
    print(f"{word:7s} layer 0 {cos(a, b, 0, word, word):.4f}   layer 12 {cos(a, b, -1, word, word):.4f}")

# %% 3 | A change of role against a change of sense (executed)
subject, obj, other = "The bank raised its interest rates again.", "My brother robbed the bank downtown.", "We sat on the bank of the river."
for layer in (0, 4, 8, 12):
    print(f"layer {layer:2d}   same sense, other role {cos(subject, obj, layer):.4f}   other sense {cos(subject, other, layer):.4f}")
