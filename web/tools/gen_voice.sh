#!/usr/bin/env bash
# Boss voice lines (RUN TTS, ElevenLabs v3) from art/voice/lines.tsv -> art/voice/raw/<id>.mp3. Skips existing.
cd "$(dirname "$0")/.."
mkdir -p art/voice/raw
while IFS=$'\t' read -r id voice text; do
  [ -z "$id" ] && continue
  out="art/voice/raw/$id.mp3"
  [ -s "$out" ] && { echo "$id exists"; continue; }
  for try in 1 2 3 4 5; do
    if rundot generate tts --voice-id "$voice" --text "$text" --stability 0.35 --out "$out" > "art/voice/raw/$id.log" 2>&1 && [ -s "$out" ]; then echo "$id ok"; break; fi
    w=$(grep -oE "retry in [0-9]+" "art/voice/raw/$id.log" | grep -oE "[0-9]+" | head -1); sleep $(( ${w:-20} + 3 ))
  done
  [ -s "$out" ] || echo "$id FAIL: $(tail -c 200 art/voice/raw/$id.log)"
done < art/voice/lines.tsv
