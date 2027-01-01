# How the Spanish voices were recorded

`src/audio/voices` is made with [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) (Apache 2.0), on a computer without a graphics card: about 45 seconds for 12 lines. Work in a folder outside the repository, with these scripts and the two chosen voices in it. All takes and voices are in the shared folder of the project: `sound/voices/`.

1. `pip install qwen-tts faster-whisper soundfile`, and download the models `Qwen/Qwen3-TTS-12Hz-1.7B-Base` and `Systran/faster-whisper-small` (and `...-VoiceDesign` for `design.py`, only for new voices).
2. `node <repository>/tools/voices/lines.ts` writes `lines.json`: everything that `UMPIRE` and `COMMENTATOR` ask for. The numbers of a tiebreak are recorded in pairs and cut apart, so the first one sounds as if more is coming.
3. `python make.py umpire` and `python make.py commentator` record what is not in `out/` yet.
4. `python check.py umpire` shows where a speech recogniser hears something else. `python again.py umpire "Doce iguales."` records such a line again and keeps the best of six takes. `split_takes.py` does that for two parts with a pause between them.
5. `python pack.py <repository>` makes all lines equally loud and writes the two files and `clips.ts`.

"Juego." by itself sounds like "fuego", so that one is cut out of "Juego. Tres juegos a dos." (record it with `split_takes.py`).
