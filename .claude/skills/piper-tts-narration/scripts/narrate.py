#!/usr/bin/env python3
"""cues.json から、タイムライン通りに配置したナレーション WAV を作る。

cues.json 例:
{"total": 10, "cues": [
  {"text": "訳アリのカニ！", "start": 0.2},
  {"text": "日本直販！", "start": 5.4, "gain": 2.0}
]}

使い方:
  python3 narrate.py cues.json out.wav                      # 日本語: Open JTalk(既定)
  python3 narrate.py cues.json out.wav --piper model.onnx   # Piper(音声モデルは別途用意)
"""
import argparse, json, subprocess, tempfile, wave, os, sys

def tts_openjtalk(text, path, speed, half_tone):
    import pyopenjtalk, numpy as np
    x, sr = pyopenjtalk.tts(text, speed=speed, half_tone=half_tone)
    x = np.clip(x, -32768, 32767).astype(np.int16)   # 戻り値は int16 スケールの float
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(x.tobytes())

def tts_piper(text, path, model, length_scale, speaker):
    from piper import PiperVoice, SynthesisConfig
    voice = PiperVoice.load(model)
    with wave.open(path, "wb") as w:
        voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=length_scale, speaker_id=speaker))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cues"); ap.add_argument("out")
    ap.add_argument("--piper", help="Piper の .onnx モデル。省略時は Open JTalk")
    ap.add_argument("--speaker", type=int, default=0)  # Piper: ja_JP-hi_fi_captain は 0=女性, 1=男性
    ap.add_argument("--speed", type=float, default=1.05)      # Open JTalk
    ap.add_argument("--half-tone", type=float, default=1.0)   # Open JTalk
    ap.add_argument("--length-scale", type=float, default=0.95)  # Piper(小さいほど速い)
    a = ap.parse_args()
    spec = json.load(open(a.cues)); total = float(spec.get("total", 10))
    tmp = tempfile.mkdtemp(); inputs, filt, labels = [], [], []
    for i, c in enumerate(spec["cues"]):
        p = os.path.join(tmp, f"{i}.wav")
        (tts_piper(c["text"], p, a.piper, a.length_scale, a.speaker) if a.piper
         else tts_openjtalk(c["text"], p, a.speed, a.half_tone))
        with wave.open(p) as w: print(f'{c["start"]:>5}s  {w.getnframes()/w.getframerate():.2f}s  {c["text"]}')
        inputs += ["-i", p]
        filt.append(f'[{i}]aresample=48000,adelay={int(c["start"]*1000)},volume={c.get("gain",1.6)}[a{i}]')
        labels.append(f"[a{i}]")
    n = len(labels)
    fc = ";".join(filt) + f';{"".join(labels)}amix=inputs={n}:normalize=0:duration=longest,apad=whole_dur={total},alimiter=limit=0.95[o]'
    subprocess.run(["ffmpeg","-y","-v","error",*inputs,"-filter_complex",fc,"-map","[o]","-t",str(total),a.out],check=True)
    print("->", a.out)

if __name__ == "__main__": main()
