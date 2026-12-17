from datasets import Dataset
from sentence_transformers import (SentenceTransformer, SentenceTransformerTrainer,
                                   SentenceTransformerTrainingArguments, losses)

model = SentenceTransformer("all-MiniLM-L6-v2")
# (anchor, positive) pairs: every other positive in the batch serves as a negative
train = Dataset.from_dict({
    "anchor":   ["reset my password", "where is my parcel", "cancel my plan", "card was declined"],
    "positive": ["I cannot log in to my account", "track a delivery", "stop the subscription", "payment failed"]})

loss = losses.MultipleNegativesRankingLoss(model)
args = SentenceTransformerTrainingArguments(output_dir="st-out", num_train_epochs=1, learning_rate=2e-5,
                                            per_device_train_batch_size=4, report_to="none")
trainer = SentenceTransformerTrainer(model=model, args=args, train_dataset=train, loss=loss)
trainer.train()
print(model.encode(["I forgot my password"]).shape)
