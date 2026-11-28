#!/usr/bin/env bash
# 使い方: mux.sh video.mp4 narration.wav out.mp4
# Remotion の mp4 には無音の音声トラックが付くことがある。-map で必ず差し替える。
set -e
ffmpeg -y -v error -i "$1" -i "$2" -map 0:v -map 1:a -c:v copy -ac 2 -c:a aac -b:a 192k "$3"
ffmpeg -i "$3" -af volumedetect -f null - 2>&1 | grep -E "mean_volume|max_volume"
echo "max_volume が -91 dB なら無音。やり直すこと。"
