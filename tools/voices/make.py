"""Records lines with the two designed voices. make.py <umpire|commentator> [seed]; skips what is there."""
import sys,json,time,glob,os,hashlib,torch,soundfile as sf
from qwen_tts import Qwen3TTSModel
who=sys.argv[1]; seed=int(sys.argv[2]) if len(sys.argv)>2 else 1
REF={'umpire':('ref/ump-a.wav',"Quince, nada. Treinta iguales. Cuarenta, quince. Juego. Tres juegos a dos. Silencio, por favor."),
 'commentator':('ref/warm-1.wav',"¡Qué punto, señoras y señores! ¡Vaya remate por tres, la bola se va fuera de la pista! ¡Increíble, qué manera de jugar al pádel!")}[who]
name=lambda t: f"out/{who}/{hashlib.sha1(t.encode()).hexdigest()[:10]}.wav"
os.makedirs(f'out/{who}',exist_ok=True)
todo=sorted([t for t in json.load(open('lines.json'))[who] if not os.path.exists(name(t))],key=len)
torch.set_num_threads(4)
m=Qwen3TTSModel.from_pretrained(glob.glob(os.path.expanduser('~/.cache/huggingface/hub/models--Qwen--Qwen3-TTS-12Hz-1.7B-Base/snapshots/*'))[0],device_map='cpu',dtype=torch.bfloat16)
p=m.create_voice_clone_prompt(ref_audio=REF[0],ref_text=REF[1])
for i in range(0,len(todo),12):
    b=todo[i:i+12]; torch.manual_seed(seed*1000+i); s=time.time()
    w,sr=m.generate_voice_clone(text=b,language=['Spanish']*len(b),voice_clone_prompt=p*len(b) if len(b)>1 else p,max_new_tokens=90,non_streaming_mode=True)
    for t,x in zip(b,w): sf.write(name(t),x,sr)
    print('done',i+len(b),'of',len(todo),round(time.time()-s),'s',[round(len(x)/sr,1) for x in w],flush=True)
print('finished')
