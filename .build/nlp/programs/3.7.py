# %% 0 | hidden
import spacy
nlp = spacy.load("en_core_web_sm")
# %% use
dependency-based relation extraction
# %% 1 | table
[["Mention", "Where", "Kind", "Found by"], ["Barack Obama", "sentence 1", "proper name", "named entity recogniser"], ["He", "sentence 2", "pronoun", "part-of-speech tagger"], ["The former senator", "sentence 3", "definite description", "noun chunker"]]
# %% 2 | Three detectors over the same passage (executed)
text = "Barack Obama was born in Hawaii. He served as the 44th president. The former senator won the 2008 election."
doc = nlp(text)
print("entities   :", [e.text for e in doc.ents])
print("noun chunks:", [c.text for c in doc.noun_chunks])
print("pronouns   :", [t.text for t in doc if t.pos_ == "PRON"])

# %% 3 | Extraction without coreference (executed)
passage = "Apple released the iPhone. It costs $999."
print([(e.text, e.label_) for e in nlp(passage).ents])
for sentence in nlp(passage).sents: print(sentence.text, extract_relations(sentence.text))

# %% 4 | Asking a language model which reading is likelier (executed)
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
tok = AutoTokenizer.from_pretrained("gpt2-medium"); lm = AutoModelForCausalLM.from_pretrained("gpt2-medium").eval()
def score(text):
    ids = tok(text, return_tensors="pt")["input_ids"]
    with torch.no_grad(): return -lm(ids, labels=ids).loss.item() * (ids.shape[1] - 1)
for adjective in ("big", "small"):
    s = {c: score(f"The trophy doesn't fit in the suitcase because the {c} is too {adjective}.") for c in ("trophy", "suitcase")}
    print(f"too {adjective:6s}" + "   ".join(f"{c} {v:.2f}" for c, v in s.items()), "  chooses", max(s, key=s.get))

# %% after:dependency-based relation extraction | Eight sentences (executed)
for s in ("Google acquired YouTube in 2006.", "Elon Musk founded SpaceX in 2002.", "Apple is headquartered in Cupertino.",
          "YouTube was acquired by Google.", "Google acquired YouTube and DoubleClick.", "Google, the search giant, acquired YouTube.",
          "Google did not acquire Yahoo.", "Google acquired YouTube, and Microsoft acquired GitHub."):
    print(f"{s:56s}{extract_relations(s)}")

# %% 5 | Where the agent hides (executed)
for t in nlp("YouTube was acquired by Google."): print(f"{t.text:10s} {t.pos_:6s} {t.dep_:10s} head = {t.head.text}")

# %% out:REBEL: generate the triples directly
# %% out:A coreference baseline from agreement, role and recency
