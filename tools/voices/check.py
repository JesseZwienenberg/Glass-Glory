"""What does a recogniser hear? Concatenating is avoided: every line alone, with some silence around it."""
import os,sys,json,glob,re,unicodedata,hashlib,numpy as np,soundfile as sf
from faster_whisper import WhisperModel
who=sys.argv[1]; L=json.load(open('lines.json'))[who]
m=WhisperModel(glob.glob(os.path.expanduser('~/.cache/huggingface/hub/models--Systran--faster-whisper-small/snapshots/*'))[0],device='cpu',compute_type='int8',cpu_threads=4)
W='cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince'.split()
def norm(t):
    t=re.sub(r'(\d)-(\d)',r'\1 \2',t.lower()); t=re.sub(r'\d+',lambda k: {30:'treinta',40:'cuarenta'}.get(int(k[0]),W[int(k[0])] if int(k[0])<16 else k[0]),t)
    t=unicodedata.normalize('NFD',t); return re.sub('[^a-z]','',t)
bad=0
for t in L:
    f=f"out/{who}/{hashlib.sha1(t.encode()).hexdigest()[:10]}.wav"
    try: x,sr=sf.read(f,dtype='float32')
    except Exception: continue
    x=np.concatenate([np.zeros(sr//3),x,np.zeros(sr//3)]); n=int(len(x)*16000/sr); y=np.interp(np.arange(n)*sr/16000,np.arange(len(x)),x).astype('float32')
    s,_=m.transcribe(y,language='es',beam_size=3,initial_prompt='Partido de pádel: remate, víbora, bandeja, globo, chiquita, rulo, tie-break.',condition_on_previous_text=False); h=' '.join(q.text.strip() for q in s)
    if norm(h)!=norm(t): bad+=1; print(f'{len(x)/sr-.66:.1f}s  {t}   ->   {h}',flush=True)
print(bad,'of',len(L),'differ')
