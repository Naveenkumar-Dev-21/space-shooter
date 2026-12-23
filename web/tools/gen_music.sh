#!/usr/bin/env bash
# Generate the original soundtrack with the RUN CLI (ElevenLabs). Skips tracks that already exist.
cd "$(dirname "$0")/.."
gen() { # name duration prompt
  local out="art/music/$1.mp3"
  [ -s "$out" ] && { echo "$1 exists"; return; }
  for try in 1 2 3 4 5 6; do
    if rundot generate music --duration "$2" --prompt "$3" --out "$out" > "art/music/$1.log" 2>&1 && [ -s "$out" ]; then echo "$1 ok"; return; fi
    w=$(grep -oE "retry in [0-9]+" "art/music/$1.log" | grep -oE "[0-9]+" | head -1); sleep $(( ${w:-40} + 5 ))
  done
  echo "$1 FAIL: $(tail -c 300 art/music/$1.log)"
}
gen title 90 "Instrumental video game title theme, wintry sci-fi anthem: shimmering celesta and sleigh-bell sparkle over warm analog synth pads, a heroic brass-like synth melody, slow build into a soaring chorus, 100 BPM, seamless loop, no vocals"
gen level1 120 "Instrumental arcade space shooter stage music in a blizzard: driving synthwave bass and punchy drums at 140 BPM, icy arpeggios, distant choir pads, sleigh bells as hi-hat accents, energetic and focused, seamless loop, no vocals"
gen level2 120 "Instrumental arcade space shooter stage music, aurora night: fast 150 BPM electronic rock with crunchy guitars and shimmering synth leads, glassy bells, rising tension, heroic and bright, seamless loop, no vocals"
gen boss 120 "Instrumental epic boss battle music for a winter sci-fi shooter: Krampus and a corrupted Santa sleigh, dark orchestral hybrid at 160 BPM, pounding taiko and trap drums, menacing low brass, twisted Christmas bell motif in a minor key, choir stabs, relentless, seamless loop, no vocals"
gen ending 60 "Instrumental victory theme for a winter sci-fi shooter: triumphant warm synth brass fanfare that settles into gentle celesta and music-box snowfall, hopeful and festive, no vocals"
