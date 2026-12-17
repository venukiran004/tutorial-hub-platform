# %% 1 | table
[["Model", "Where the modalities meet", "How"],
 ["CLIP", "late fusion", "two separate encoders; only the final vectors are compared"],
 ["LLaVA", "early fusion, inside the language model", "projected image patches become tokens and share its self-attention"],
 ["Flamingo", "cross-attention", "gated cross-attention layers inserted into a frozen language model"],
 ["BLIP-2 (Q-Former)", "bottleneck", "32 learned queries read the image and pass on a short sequence"],
 ["Perceiver", "bottleneck", "a fixed number of latent vectors reads an input of any size"]]
