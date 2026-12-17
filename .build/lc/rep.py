"""rep.py file <<< lines 'old => new' (exact, each must occur once)"""
import sys
p=sys.argv[1];s=open(p,encoding='utf8').read();bad=0
for l in sys.stdin.buffer.read().decode('utf8').splitlines():
    if ' ==> ' not in l: continue
    a,b=l.split(' ==> ')
    if s.count(a)!=1: print("HITS",s.count(a),a); bad=1; continue
    s=s.replace(a,b)
open(p,'w',encoding='utf8',newline='\n').write(s)
