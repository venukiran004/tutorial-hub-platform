from mk import *
p = Patch("8.8")
p.code("two of them, from the definition", "Two of them, from the definition (executed)", '''
def recall_at_k(retrieved_ids, relevant_ids, k):
    top = set(retrieved_ids[:k])
    return len(top & set(relevant_ids)) / max(len(relevant_ids), 1)

def mrr(retrieved_ids, relevant_ids):
    for i, rid in enumerate(retrieved_ids, 1):
        if rid in relevant_ids:
            return 1.0 / i
    return 0.0

retrieved, relevant = ["D5", "D3", "D11", "D7", "D2"], {"D3", "D7", "D9"}
print("recall@5 =", round(recall_at_k(retrieved, relevant, 5), 4), "| MRR =", mrr(retrieved, relevant))
''', "MRR stops at the first hit, so it is indifferent to everything below it, which is the property that matters next.")
p.save()
