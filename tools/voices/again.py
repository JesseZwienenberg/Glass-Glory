"""Lines that came out badly get six takes each; the one the recogniser understands best (and then the steadiest length) stays. again.py <who> <line>..."""
import os,sys,glob,re,unicodedata,hashlib,difflib,numpy as np,soundfile as sf,torch
from qwen_tts import Qwen3TTSModel
from faster_whisper import WhisperModel
who=sys.argv[1]; src=open('make.py').read(); ns={}
exec(src[src.index('REF='):src.index('name=')],{'who':who},ns); REF=ns['REF']
c=open('check.py').read(); exec(c[c.index("W='"):c.index('bad=0')])
torch.set_num_threads(4)
m=Qwen3TTSModel.from_pretrained(glob.glob(os.path.expanduser('~/.cache/huggingface/hub/models--Qwen--Qwen3-TTS-12Hz-1.7B-Base/snapshots/*'))[0],device_map='cpu',dtype=torch.bfloat16)
p=m.create_voice_clone_prompt(ref_audio=REF[0],ref_text=REF[1])
ear=WhisperModel(glob.glob(os.path.expanduser('~/.cache/huggingface/hub/models--Systran--faster-whisper-small/snapshots/*'))[0],device='cpu',compute_type='int8',cpu_threads=4)
def hears(x,sr):
    x=np.concatenate([np.zeros(sr//3),x,np.zeros(sr//3)]); n=int(len(x)*16000/sr); y=np.interp(np.arange(n)*sr/16000,np.arange(len(x)),x).astype('float32')
    s=list(ear.transcribe(y,language='es',beam_size=3,initial_prompt='Partido de pádel: remate, víbora, bandeja, globo, chiquita, rulo, tie-break.',condition_on_previous_text=False)[0]); return ' '.join(q.text.strip() for q in s), float(np.mean([q.avg_logprob for q in s] or [-9]))
for k,t in enumerate(sys.argv[2:]):
    torch.manual_seed(77+k); w,sr=m.generate_voice_clone(text=[t]*6,language=['Spanish']*6,voice_clone_prompt=p*6,max_new_tokens=90,non_streaming_mode=True)
    r=[]
    for x in w:
        h,l=hears(x,sr); r.append((difflib.SequenceMatcher(None,norm(h),norm(t)).ratio()+.1*l-.15*abs(len(x)/sr-np.median([len(q)/sr for q in w])),h,x))
    b=max(r,key=lambda q:q[0]); print(t,'->',b[1],round(len(b[2])/sr,1),'| all:',[q[1] for q in r],flush=True)
    sf.write(f"out/{who}/{hashlib.sha1(t.encode()).hexdigest()[:10]}.wav",b[2],sr)
