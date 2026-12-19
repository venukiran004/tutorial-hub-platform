from mk import *
p = Patch("3.3")
p.put("blocks/19/code", p.L["blocks"][19]["code"].replace('model_path="llama-2-7b.Q4_K_M.gguf"', 'model_path="qwen2.5-7b-instruct-q4_k_m.gguf"'))
p.save()
