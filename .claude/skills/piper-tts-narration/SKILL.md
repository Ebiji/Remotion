---
name: piper-tts-narration
description: 台本からナレーション音声（WAV）を作り、Remotion/HyperFrames/FFmpeg の動画に合成する。Piper (OHF-Voice/piper1-gpl) を中心に、日本語は Open JTalk で代替できる。「ナレーションを付けて」「読み上げ音声」「Piper」「TTS」「声を入れて」「音声合成」の依頼で使う。
---

# piper-tts-narration

文章 → 読み上げ音声 → 動画に合成、までの手順。無料・APIキー不要・GPU不要。

## エンジンの選び方

| エンジン | 導入 | 日本語 | メモ |
|---|---|---|---|
| **Piper** (`OHF-Voice/piper1-gpl`) | `pip install piper-tts`（確認済み） | 音声モデル次第 | モデル(.onnx)は別途ダウンロード |
| **Open JTalk** (`pyopenjtalk`) | `pip install pyopenjtalk` | ◎ そのまま読める | 初回に辞書(約23MB)を GitHub から取得。モデル不要 |

- Piper のモデルは `python3 -m piper.download_voices <言語>-<名前>-<品質>`（例 `en_US-lessac-medium`）で取る。配布元は huggingface.co。
- **クラウドセッションでは huggingface.co が proxy で拒否されることがある**（2026-11 に確認）。その場合 Piper の音声モデルは取れない。環境の許可ホストに追加してもらうか、日本語は Open JTalk を使う。
- 公式の音声一覧(`docs/VOICES.md`)に日本語の声があるかは未確認。使う前に一覧で確かめること。ある前提で進めない。

## 手順

1. 台本を短い cue に分け、`cues.json` に開始秒を書く（例は `scripts/narrate.py` の冒頭）。
   - 1 cue は 1 フレーズ。長い文を 1 つにすると映像の切り替えと合わない。
   - **映像のポップ/叩きつけの 0〜0.2 秒後に声を置く**。先に生成して各 cue の長さを見てから、映像のタイミングを合わせると早い。
2. 音声を作る: `python3 scripts/narrate.py cues.json narration.wav`（Piper なら `--piper model.onnx`）
3. 動画に合成: `scripts/mux.sh video.mp4 narration.wav out.mp4`
4. 音量を確認（mux.sh が出す）。**max_volume が -91 dB なら無音**。

## 読みの注意（日本語）

- 英数字は読み方を書く。`L3` → `エルスリー`。`3kg` → `さんキロ`。
- 短い体言止めは `！` を付けると語尾が上がって強く読まれる。`、` で間を入れられる。
- 元気な売り文句は `--speed 1.05〜1.15`、`--half-tone 1〜2`。上げすぎると不自然。
- 声は機械的。商用で自然さが要るなら、有償の音声か人の録音に差し替える前提で、尺は余裕を持たせる。

## 落とし穴

- **Remotion の mp4 には無音の音声トラックがある**ことがある。`-i video -i wav -c:v copy` だけだと無音トラックが選ばれる。必ず `-map 0:v -map 1:a`（mux.sh はそうしている）。
- `pyopenjtalk.tts` は int16 スケールの float を返す。`/32768` してから別処理をしない（`narrate.py` はそのまま int16 に切る）。
- 効果音（低い衝撃音・短いポン音）は `ffmpeg -f lavfi -i "sine=f=70:d=0.5"` で作れる。文字が出る瞬間に重ねると強く聞こえる。
- ライセンス: piper1-gpl は GPL。モデルごとに別ライセンスがあるので、配布する動画に使う前に確認する。
