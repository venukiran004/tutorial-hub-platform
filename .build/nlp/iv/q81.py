from transformers import AutoModelForSeq2SeqLM, AutoTokenizer, pipeline

# Name the model every time: defaults change, and an unnamed default is not reproducible
clf = pipeline("text-classification", model="distilbert-base-uncased-finetuned-sst-2-english")
ner = pipeline("token-classification", model="dbmdz/bert-large-cased-finetuned-conll03-english",
               aggregation_strategy="simple")
fill = pipeline("fill-mask", model="bert-base-uncased")
gen = pipeline("text-generation", model="gpt2")

print(clf("The plot was thin but I loved every minute."))
print([(e["entity_group"], e["word"]) for e in ner("Ada Lovelace worked with Babbage in London.")])
print([r["token_str"] for r in fill("Paris is the [MASK] of France.")[:3]])
print(gen("The capital of France is", max_new_tokens=8, do_sample=False)[0]["generated_text"])

# Transformers 5 removed the summarization and translation pipelines: call generate() yourself
name = "Helsinki-NLP/opus-mt-en-fr"
tok, model = AutoTokenizer.from_pretrained(name), AutoModelForSeq2SeqLM.from_pretrained(name)
out = model.generate(**tok("The weather is lovely today.", return_tensors="pt"), max_new_tokens=40)
print(tok.decode(out[0], skip_special_tokens=True))
