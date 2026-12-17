# %% 0 | hidden
import torch
torch.set_printoptions(precision=3, sci_mode=False)
# %% 1 | Can a token see what comes after it? (executed)
from transformers import AutoModel, AutoTokenizer
for name in ("bert-base-uncased", "gpt2"):
    tok = AutoTokenizer.from_pretrained(name)
    model = AutoModel.from_pretrained(name, attn_implementation="eager").eval()
    batch = tok("the cat sat on the mat", return_tensors="pt")
    with torch.no_grad(): a = model(**batch, output_attentions=True).attentions[0][0, 0]      # first layer, first head
    print(name, tok.convert_ids_to_tokens(batch["input_ids"][0]))
    print(f"  largest weight on a later token: {a.triu(1).max():.4f}")
    print("  row 2 attends to:", [round(v, 3) for v in a[2].tolist()])

# %% 2 | How BERT's training data is masked (executed)
from collections import Counter
from transformers import DataCollatorForLanguageModeling, AutoModelForMaskedLM
tok = AutoTokenizer.from_pretrained("bert-base-uncased")
torch.manual_seed(0)
ids = torch.randint(2000, 30000, (200, 128))                        # 25,600 ordinary tokens
batch = DataCollatorForLanguageModeling(tok, mlm=True, mlm_probability=0.15)([{"input_ids": row} for row in ids])
chosen = batch["labels"] != -100
new = batch["input_ids"][chosen]
print(f"positions to predict: {chosen.float().mean():.1%} of all tokens")
print(f"  shown as [MASK]: {(new == tok.mask_token_id).float().mean():.1%}")
print(f"  left unchanged : {(new == ids[chosen]).float().mean():.1%}")
print(f"  a random token : {((new != tok.mask_token_id) & (new != ids[chosen])).float().mean():.1%}")
with torch.device("meta"):
    from transformers import BertConfig, BertModel
    for name, c in (("BERT-base", BertConfig()), ("BERT-large", BertConfig(hidden_size=1024, num_hidden_layers=24, num_attention_heads=16, intermediate_size=4096))):
        print(f"{name}: {c.num_hidden_layers} layers, {c.hidden_size} wide, {sum(p.numel() for p in BertModel(c).parameters()):,} parameters")

# %% 3 | Filling one mask, and two (executed)
bert = AutoModelForMaskedLM.from_pretrained("bert-base-uncased").eval()
def fill(text, k=3):
    batch = tok(text, return_tensors="pt")
    with torch.no_grad(): p = bert(**batch).logits[0].softmax(-1)
    for pos in (batch["input_ids"][0] == tok.mask_token_id).nonzero().flatten():
        top = p[pos].topk(k)
        print("   ", ", ".join(f"{tok.decode([i])} {v:.3f}" for v, i in zip(top.values, top.indices)))
for text in ("The [MASK] sat on the mat.", "The cat sat on the [MASK].", "The [MASK] sat on the [MASK]."):
    print(text); fill(text)

# %% 4 | One blank, then three (executed)
for text in ("The capital of France is [MASK].", "The capital of France is [MASK] [MASK] [MASK]."):
    print(text); fill(text)

# %% 5 | Five next-token predictions from one pass (executed)
from transformers import AutoModelForCausalLM
gtok, gpt2 = AutoTokenizer.from_pretrained("gpt2"), AutoModelForCausalLM.from_pretrained("gpt2").eval()
ids = gtok("The cat sat on the", return_tensors="pt")["input_ids"]
with torch.no_grad(): p = gpt2(ids).logits[0].softmax(-1)
print("predictions:", tuple(p.shape), "= (positions, vocabulary)")
for i in range(len(p)):
    top = p[i].topk(2)
    print(f"after {gtok.decode(ids[0, :i + 1])!r:22s}", ", ".join(f"{gtok.decode([t])!r} {v:.3f}" for v, t in zip(top.values, top.indices)))

# %% 6 | One model, three tasks (executed)
from transformers import AutoModelForSeq2SeqLM
t5tok, t5 = AutoTokenizer.from_pretrained("t5-small"), AutoModelForSeq2SeqLM.from_pretrained("t5-small").eval()
def ask(text, **kw):
    out = t5.generate(**t5tok(text, return_tensors="pt"), max_new_tokens=40, do_sample=False, **kw)
    return t5tok.decode(out[0], skip_special_tokens=not text.startswith("The <extra"))
print(f"t5-small, {sum(p.numel() for p in t5.parameters()):,} parameters")
for text in ("translate English to German: The house is wonderful.",
             "summarize: The transformer replaced recurrence with attention, which allowed parallel training and removed the sequential bottleneck.",
             "cola sentence: The course is jumping well."):
    print(text); print("   ->", ask(text))

# %% 7 | Filling spans of any length (executed)
text = "The <extra_id_0> walks in <extra_id_1> park."
print("input:", text)
print("t5-small writes:", ask(text))
