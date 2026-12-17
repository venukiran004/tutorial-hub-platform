"""Numbers behind add_traces.py: python trace_data.py out.json (needs BERT, GPT-2 and GloVe from Hugging Face)."""
import sys
import json, torch, numpy as np
from transformers import AutoTokenizer, AutoModel, AutoModelForMaskedLM, AutoModelForCausalLM
torch.set_num_threads(2); D={}
bt=AutoTokenizer.from_pretrained("bert-base-uncased"); bm=AutoModelForMaskedLM.from_pretrained("bert-base-uncased",attn_implementation="eager").eval()
gt=AutoTokenizer.from_pretrained("gpt2"); gm=AutoModelForCausalLM.from_pretrained("gpt2").eval()
s="the doctor told the nurse that she was late"
e=bt(s,return_tensors="pt"); ids=e.input_ids[0]
with torch.no_grad():
    A=torch.stack(bm(**e,output_attentions=True).attentions)[:,0]   # L,H,T,T
toks=bt.convert_ids_to_tokens(ids); print(toks, A.shape)
T=len(toks)
# candidate heads for legible patterns
prev=torch.stack([A[:,:,i,i-1] for i in range(2,T-1)]).mean(0); nxt=torch.stack([A[:,:,i,i+1] for i in range(1,T-2)]).mean(0); sep=A[:,:,1:-1,-1].mean(-1)
for n,M in (("prev",prev),("next",nxt),("sep",sep)): v,i=M.flatten().topk(3); print(n,[(int(k)//12,int(k)%12,round(x.item(),2)) for x,k in zip(v,i)])
she=toks.index("she")
for w in ("doctor","nurse"): v,i=A[:,:,she,toks.index(w)].flatten().topk(3); print(w,[(int(k)//12,int(k)%12,round(x.item(),2)) for x,k in zip(v,i)])
cand={"prev":prev.flatten().argmax().item(),"next":nxt.flatten().argmax().item(),"sep":sep.flatten().argmax().item(),"nurse":A[:,:,she,toks.index("nurse")].flatten().argmax().item()}
D["heads"]={k:[v//12,v%12,[[round(x,2) for x in r] for r in A[v//12,v%12].tolist()]] for k,v in cand.items()}; D["htoks"]=toks
# mlm vs causal
s="The capital of France is Paris."
e=bt(s,return_tensors="pt"); ids=e.input_ids[0]; rows=[]
with torch.no_grad():
    for i in range(1,len(ids)-1):
        x=ids.clone(); x[i]=bt.mask_token_id; p=bm(x[None]).logits[0,i].softmax(-1); rows.append([bt.decode([ids[i]]),bt.decode([p.argmax()]),round(p.max().item(),2),round(p[ids[i]].item(),3)])
    g=gt(s,return_tensors="pt").input_ids; P=gm(g).logits[0].softmax(-1); r2=[]
    for i in range(1,g.shape[1]): r2.append([gt.decode(g[0,i]),gt.decode([P[i-1].argmax()]),round(P[i-1].max().item(),2),round(P[i-1][g[0,i]].item(),3)])
D["mlm"]=rows; D["clm"]=r2; print(rows); print(r2)
# logit lens
from transformers import AutoModelForCausalLM
name="gpt2"; s="The Eiffel Tower is in the city of"
x=gt(s,return_tensors="pt"); 
with torch.no_grad():
    o=gm(**x,output_hidden_states=True); L=[]
    for k,h in enumerate(o.hidden_states):
        z=h[0,-1] if k==len(o.hidden_states)-1 else gm.transformer.ln_f(h[0,-1]); p=gm.lm_head(z).softmax(-1); t=p.topk(3); par=gt.encode(" Paris")[0]
        L.append([[ [gt.decode([i]),round(v.item(),3)] for v,i in zip(t.values,t.indices)], round(p[par].item(),4), int((p>p[par]).sum())+1, round(h[0,-1].norm().item(),1)])
D["lens"]=L
for k,l in enumerate(L): print(k,l)
# embeddings
from sentence_transformers import SentenceTransformer
m=SentenceTransformer("sentence-transformers/average_word_embeddings_glove.6B.300d")
groups={"country":["france","germany","italy","japan","spain"],"capital":["paris","berlin","rome","tokyo","madrid"],"animal":["cat","dog","horse","cow","sheep"],"move":["walk","walked","run","ran"]}
W=[w for g in groups.values() for w in g]; V=m.encode(W); V=V/np.linalg.norm(V,axis=1,keepdims=True); U,S,Vt=np.linalg.svd(V-V.mean(0),full_matrices=False); Y=U[:,:2]*S[:2]
D["emb"]={w:[round(float(a),3) for a in y] for w,y in zip(W,Y)}; D["groups"]=groups; D["var"]=float((S[:2]**2).sum()/(S**2).sum()); print(D["emb"],D["var"])
json.dump(D,open(sys.argv[1],"w"),ensure_ascii=False)
