"""qlint.py batch: shows quiz questions whose correct option is too long, before anything runs."""
import re,sys
for l in open(sys.argv[1],encoding='utf8'):
    if l.startswith('Q: '):
        st,*o=[x.strip() for x in l[3:].split(' => ')[0].split(';;')]
        a=next(i for i,x in enumerate(o) if x.startswith('*'));n=[len(x.lstrip('*')) for x in o];r=[v for i,v in enumerate(n) if i!=a]
        if n[a]>=1.3*sum(r)/3 or n[a]==max(n) and n.count(max(n))==1: print(n,a,st[:70],'|',o[a])
