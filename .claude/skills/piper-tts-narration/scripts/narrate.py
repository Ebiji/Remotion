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

def tts_piper(text, path, model, length_scale, speaker, noise_scale=0.667, noise_w=0.8):
    from piper import PiperVoice, SynthesisConfig
    voice = PiperVoice.load(model)
    with wave.open(path, "wb") as w:
        voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=length_scale, speaker_id=speaker, noise_scale=noise_scale, noise_w_scale=noise_w))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cues"); ap.add_argument("out")
    ap.add_argument("--piper", help="Piper の .onnx モデル。省略時は Open JTalk")
    ap.add_argument("--speaker", type=int, default=0)  # Piper: ja_JP-hi_fi_captain は 0=女性, 1=男性
    ap.add_argument("--noise-scale", type=float, default=0.667)  # Piper: 大きいほど抑揚が増える
    ap.add_argument("--noise-w", type=float, default=0.8)        # Piper: 大きいほど間・リズムが揺れる
    ap.add_argument("--pitch", type=float, default=0.0)          # 半音。速さは変えずに声を上げる(元気に)
    ap.add_argument("--speed", type=float, default=1.05)      # Open JTalk
    ap.add_argument("--half-tone", type=float, default=1.0)   # Open JTalk
    ap.add_argument("--length-scale", type=float, default=0.95)  # Piper(小さいほど速い)
    a = ap.parse_args()
    spec = json.load(open(a.cues)); total = float(spec.get("total", 10))
    r = 2 ** (a.pitch / 12)
    pitch_fx = f",asetrate={int(48000*r)},aresample=48000,atempo={1/r:.5f}" if a.pitch else ""
    tmp = tempfile.mkdtemp(); inputs, filt, labels = [], [], []
    for i, c in enumerate(spec["cues"]):
        p = os.path.join(tmp, f"{i}.wav")
        (tts_piper(c["text"], p, a.piper, a.length_scale, a.speaker, a.noise_scale, a.noise_w) if a.piper
         else tts_openjtalk(c["text"], p, a.speed, a.half_tone))
        with wave.open(p) as w: print(f'{c["start"]:>5}s  {w.getnframes()/w.getframerate():.2f}s  {c["text"]}')
        inputs += ["-i", p]
        filt.append(f'[{i}]aresample=48000{pitch_fx},adelay={int(c["start"]*1000)},volume={c.get("gain",1.6)}[a{i}]')
        labels.append(f"[a{i}]")
    n = len(labels)
    fc = ";".join(filt) + f';{"".join(labels)}amix=inputs={n}:normalize=0:duration=longest,apad=whole_dur={total},acompressor=threshold=-18dB:ratio=3:attack=5:release=80,highshelf=f=3500:g=3,alimiter=limit=0.95[o]'
    subprocess.run(["ffmpeg","-y","-v","error",*inputs,"-filter_complex",fc,"-map","[o]","-t",str(total),a.out],check=True)
    print("->", a.out)

if __name__ == "__main__": main()
