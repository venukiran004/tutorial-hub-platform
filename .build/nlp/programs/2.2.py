# %% 1 | Three reviews through VADER (executed)
import nltk
nltk.download("vader_lexicon", quiet=True)
from nltk.sentiment.vader import SentimentIntensityAnalyzer
score = lambda text: SentimentIntensityAnalyzer().polarity_scores(text)["compound"]
for text in ("This product is absolutely amazing!", "Terrible experience. Would not recommend", "The food was okay, nothing special."):
    print(f"{score(text):+.3f}  {text}")

# %% 2 | One word, changed a little (executed)
for a, b in (("good", "GOOD"), ("good", "good!!!"), ("good", "not good"), ("good", "very good"), ("bad", "not bad"), ("it was good today", "it was GOOD today")):
    print(f"{a!r:20} {score(a):+.3f}   {b!r:20} {score(b):+.3f}")

# %% 3 | Five sentences a lexicon cannot read (executed)
for text in ("Oh great, another meeting.", "The movie was not bad at all.", "This is better than their last album, which was awful.", "I wanted to love it.", "Unbelievable quality."):
    print(f"{score(text):+.3f}  {text}")
