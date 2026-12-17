from transformers import AutoTokenizer

tok = AutoTokenizer.from_pretrained("bert-base-cased")
words  = ["Ranganathan", "visited", "Kathmandu"]
labels = ["B-PER", "O", "B-LOC"]

enc = tok(words, is_split_into_words=True)
previous = None
for piece, w in zip(tok.convert_ids_to_tokens(enc["input_ids"]), enc.word_ids()):
    if w is None:
        lab = -100                       # special tokens: ignored by the loss
    elif w != previous:
        lab = labels[w]                  # the first piece carries the word's label
    else:
        lab = -100                       # later pieces: ignored (or I-XXX, if you prefer)
    previous = w
    print(f"{piece:8} word {str(w):5} label {lab}")
