"""Cleans the recordings, and puts all lines of one speaker in one file. pack.py <repo>; `check` writes trimmed wavs and measures them."""
import sys,json,hashlib,os,subprocess,numpy as np,soundfile as sf
repo=sys.argv[1]; L=json.load(open('lines.json')); SR=24000; GAP=0.3
name=lambda who,t: f"out/{who}/{hashlib.sha1(t.encode()).hexdigest()[:10]}.wav"
def env(x,ms=10):
    n=int(SR*ms/1000); k=len(x)//n; return np.sqrt((x[:k*n].reshape(k,n)**2).mean(1)),n
def trim(x):
    e,n=env(x); on=np.where(e>max(e.max()*0.02,0.002))[0]
    a=max(0,on[0]*n-int(.012*SR)); b=min(len(x),(on[-1]+1)*n+int(.05*SR)); return x[a:b].copy()
def split(x):
    """At the longest pause, for two numbers."""
    e,n=env(x); q=e<e.max()*0.06; best=(0,0); i=0
    while i<len(q):
        if q[i]:
            j=i
            while j<len(q) and q[j]: j+=1
            if i>5 and j<len(q)-5 and j-i>best[1]-best[0]: best=(i,j)
            i=j
        else: i+=1
    m=(best[0]+best[1])//2*n; return x[:m],x[m:],(best[1]-best[0])*n/SR
def polish(x,peak=.8):
    x=trim(x); e,n=env(x,50 if len(x)>SR*.2 else 10); loud=e[e>e.max()*.3]; x=x*(0.17/np.sqrt((loud**2).mean()))
    # a soft ceiling, so that shouting doesn't crackle
    x=np.where(abs(x)<.6,x,np.sign(x)*(.6+.3*np.tanh((abs(x)-.6)/.3)))
    f=int(.006*SR); x[:f]*=np.linspace(0,1,f); g=int(.03*SR); x[-g:]*=np.linspace(1,0,g); return x
clips={}
for who in ('umpire','commentator'):
    got={}
    for t in L[who]:
        x,sr=sf.read(name(who,t)); assert sr==SR
        parts=t.split(', ')
        if t=='Juego.':
            # By itself it sounds like "fuego": this one comes from a whole call.
            x,sr=sf.read(name(who,'Juego. Tres juegos a dos.')); got[t]=polish(split(trim(x))[0]); continue
        if t in L['pairs']:
            a,b,p=split(trim(x)); 
            if p<.05: print('no pause in',t,p)
            got[parts[0]+',']=polish(a); got[parts[1]]=polish(b)
        else: got[t]=polish(x)
    # The first one is too much like "dos".
    if 'Doce,' in got: got['Doce,']=got['doce.']
    out=[np.zeros(int(GAP*SR))]; at=GAP; c={}
    os.makedirs(f'cut/{who}',exist_ok=True)
    for t,x in got.items():
        c[t]=[round(at-.01,3),round(len(x)/SR+.04,3)]; out+= [x,np.zeros(int(GAP*SR))]; at+=len(x)/SR+GAP
        sf.write(f"cut/{who}/{hashlib.sha1(t.encode()).hexdigest()[:10]}.wav",x,SR)
    sf.write(f'{who}.wav',np.concatenate(out),SR); clips[who]=c
    json.dump({hashlib.sha1(t.encode()).hexdigest()[:10]:t for t in got},open(f'cut/{who}.json','w'))
    subprocess.run(['ffmpeg','-y','-v','error','-i',f'{who}.wav','-ac','1','-c:a','libmp3lame','-b:a','48k',f'{repo}/src/audio/voices/{who}.mp3'],check=True)
    print(who,len(got),'lines',round(at),'s',os.path.getsize(f'{repo}/src/audio/voices/{who}.mp3')//1024,'KB, longest',sorted(((round(len(x)/SR,2),t) for t,x in got.items()))[-6:], 'shortest',sorted(((round(len(x)/SR,2),t) for t,x in got.items()))[:5])
rows=lambda c: ''.join(f"    {json.dumps(t,ensure_ascii=False)}: [{a}, {n}],\n" for t,(a,n) in c.items())
open(f'{repo}/src/audio/voices/clips.ts','w').write("/** Where every line is in the recordings: from which second, and for how long. Written by `tools/voices/pack.py`. */\nexport const RATE = 24000;\n\nexport const CLIPS: Record<'umpire' | 'commentator', Readonly<Record<string, readonly [number, number]>>> = {\n"+''.join(f"  {w}: {{\n{rows(clips[w])}  }},\n" for w in clips)+"};\n")
