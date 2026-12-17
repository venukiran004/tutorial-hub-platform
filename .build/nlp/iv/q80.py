import html
import re
import unicodedata

def normalise(text):
    text = html.unescape(unicodedata.normalize("NFKC", text))
    text = re.sub(r"https?://\S+", "<URL>", text)
    text = re.sub(r"@\w+", "<USER>", text)
    text = re.sub(r"(.)\1{2,}", r"\1\1", text)      # three or more repeats become two
    return re.sub(r"\s+", " ", text).strip()

print(normalise("@sam  I looooove this &amp; the ﬁt 😊 https://t.co/x1"))
