/** The umpire: the phone's own English voice. Without one there is simply no umpire. */

let voice: SpeechSynthesisVoice | null = null;

function find(): SpeechSynthesisVoice | null {
  if (voice) return voice;
  const all = speechSynthesis.getVoices().filter((v) => /^en\b/i.test(v.lang.replace('_', '-')));
  // A voice on the phone itself answers at once and works offline.
  const rank = (v: SpeechSynthesisVoice): number => (v.localService ? 2 : 0) + (/GB/i.test(v.lang) ? 1 : 0);
  voice = all.sort((a, b) => rank(b) - rank(a))[0] ?? null;
  return voice;
}

/** Android only starts loading its voices when somebody asks. */
export function warmUp(): void {
  if ('speechSynthesis' in window) find();
}

/** Returns whether there is a voice to say it. */
export function say(text: string): boolean {
  if (!('speechSynthesis' in window) || document.hidden) return false;
  const v = find();
  if (!v) return false;
  hushVoice();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v;
  u.lang = v.lang;
  u.rate = 0.95;
  u.pitch = 0.9;
  u.volume = 0.7;
  speechSynthesis.speak(u);
  return true;
}

export function hushVoice(): void {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
