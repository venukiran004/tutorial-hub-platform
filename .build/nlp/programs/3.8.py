# %% use
running NLI
# %% after:running NLI | Five premise and hypothesis pairs (executed)
def verdict(premise, hypothesis):
    label, p = max(nli(premise, hypothesis).items(), key=lambda kv: kv[1])
    return f"{label:13s} {p:.3f}"
for p, h in (("A man is playing a guitar on stage.", "A man is performing music."), ("A man is playing a guitar on stage.", "A man is sleeping at home."),
             ("A man is playing a guitar on stage.", "The man is a professional musician."),
             ("The company reported record profits.", "The company lost money."), ("Two dogs are running in a field.", "Animals are outdoors.")):
    print(f"{p:38s}{h:38s}{verdict(p, h)}")

# %% 1 | Checking a summary sentence by sentence (executed)
source = ("The company reported revenue of 4.2 million dollars in the first quarter, up from 3.1 million in the same quarter "
          "last year. The chief executive said the growth came from enterprise customers.")
for claim in ("Revenue rose to 4.2 million dollars in Q1.", "Revenue grew year over year.", "Growth was driven by enterprise customers.",
              "Revenue fell to 4.2 million dollars.", "The company expects 6 million next quarter."):
    print(f"{claim:46s}{verdict(source, claim)}")

# %% 2 | Zero-shot classification, written out (executed)
for topic in ("travel", "sports", "cooking"):
    h = f"This example is about {topic}."
    print(f"{h:34s}entailment {nli('I want to book a flight to Paris', h)['ENTAILMENT']:.4f}")

# %% 3 | Synonym replacement with no checks (executed)
import random
from nltk import pos_tag, word_tokenize
from nltk.corpus import wordnet, stopwords
stop = set(stopwords.words("english"))
def synonym_replace(sentence, n=2, seed=0):
    rng = random.Random(seed); words = word_tokenize(sentence)
    spots = [i for i, w in enumerate(words) if w.lower() not in stop and wordnet.synsets(w)]
    for i in rng.sample(spots, min(n, len(spots))):
        options = sorted({l.name().replace("_", " ") for s in wordnet.synsets(words[i]) for l in s.lemmas()} - {words[i]})
        if options: words[i] = rng.choice(options)
    return " ".join(words)
originals = ["The movie was absolutely terrible and I hated every minute", "The service at this restaurant was excellent",
             "I would not recommend this product to anyone"]
augmented = [(s, synonym_replace(s, seed=k)) for s in originals for k in (1, 2, 3)]
for s, a in augmented: print(a)

# %% 4 | Keep only what the original entails (executed)
kept = 0
for s, a in augmented:
    v = verdict(s, a); keep = v.startswith("ENTAILMENT"); kept += keep
    print(f"{'keep   ' if keep else 'discard'} {v}  {a}")
print(f"{kept} of {len(augmented)} kept")

# %% out:Augmentation at three levels: characters, words, the whole sentence
