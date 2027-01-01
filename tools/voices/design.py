"""Designs the two voices from a description, and writes a few takes of each to ref/. Then pick one of each: `REF` in make.py."""
import glob, os, torch, soundfile as sf
from qwen_tts import Qwen3TTSModel

UMPIRE = "Juez de silla español de España, hombre de unos 50 años, acento castellano peninsular. Voz grave, tranquila, neutra y firme, dicción muy clara, tono formal, anuncia el marcador por megafonía."
COMMENTATOR = "Hombre español de unos 45 años, comentarista de pádel en televisión, acento castellano de Madrid. Voz masculina grave y cálida, de barítono, con energía y entusiasmo pero sin gritar ni chillar. Ritmo ágil, dicción muy clara."
SAYS = {
    'ump': (UMPIRE, "Quince, nada. Treinta iguales. Cuarenta, quince. Juego. Tres juegos a dos. Silencio, por favor.", 1),
    'warm': (COMMENTATOR, "¡Qué punto, señoras y señores! ¡Vaya remate por tres, la bola se va fuera de la pista! ¡Increíble, qué manera de jugar al pádel!", 5),
}
model = Qwen3TTSModel.from_pretrained(glob.glob(os.path.expanduser('~/.cache/huggingface/hub/models--Qwen--Qwen3-TTS-12Hz-1.7B-VoiceDesign/snapshots/*'))[0], device_map='cpu', dtype=torch.bfloat16)
os.makedirs('ref', exist_ok=True)
for name, (who, text, seed) in SAYS.items():
    torch.manual_seed(seed)
    takes, rate = model.generate_voice_design(text=[text] * 4, language=['Spanish'] * 4, instruct=[who] * 4)
    for i, x in enumerate(takes):
        sf.write(f'ref/{name}-{i}.wav', x, rate)
