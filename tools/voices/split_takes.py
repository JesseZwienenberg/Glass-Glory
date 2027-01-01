"""Takes of two parts with a pause between them: keeps the take whose halves are both understood, with the clearest pause."""
import sys; lines=sys.argv[1:]; sys.argv=['x','umpire']
s=open('again.py').read(); exec(s[:s.index('for k,t in')])
p2=open('pack.py').read(); SR=24000; exec(p2[p2.index('def env'):p2.index('def polish')])
for k,t in enumerate(lines):
    torch.manual_seed(311+k); w,sr=m.generate_voice_clone(text=[t]*8,language=['Spanish']*8,voice_clone_prompt=p*8,max_new_tokens=60,non_streaming_mode=True)
    i=t.index(' ') ; want=(t[:i],t[i+1:]); r=[]
    for x in w:
        a,b,q=split(trim(x))
        if min(len(a),len(b))<.15*SR or q<.05: r.append((-9,q,'','',x)); continue
        h=[hears(y,sr)[0] for y in (a,b)]
        r.append((sum(difflib.SequenceMatcher(None,norm(u),norm(v)).ratio() for u,v in zip(h,want))+min(q,.25),q,*h,x))
    b=max(r,key=lambda q:q[0]); print(t,'->',b[2],'|',b[3],'pause',round(b[1],2),'| all:',[(q[2],q[3]) for q in r],flush=True)
    sf.write(f"out/umpire/{hashlib.sha1(t.encode()).hexdigest()[:10]}.wav",b[4],sr)
