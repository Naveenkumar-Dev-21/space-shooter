#!/usr/bin/env bash
# Store cover: art/raw/cover_art.png + logo -> public/thumbnail.jpg (512x512) and art/screens/cover_1024.jpg
cd "$(dirname "$0")/.."
F=public/assets/fonts/Orbitron.ttf
T=$(mktemp -d)
# the painting leaves a flat dark band at the top: cover it with solid dark that fades out well below its edge
magick -size 1024x210 xc:'#050914' \( -size 1024x150 gradient:'#050914'-'#05091400' \) -append "$T/fade.png"
magick art/raw/cover_art.png -resize 1024x1024! "$T/fade.png" -geometry +0+0 -composite "$T/base.png"
# glowing logo
magick -size 1024x330 xc:none -font "$F" -gravity north \
  -pointsize 120 -fill '#46d2ff' -annotate +0+28 'HELIX' \
  -pointsize 72 -fill '#c88cff' -annotate +0+150 'VANGUARD' \
  -pointsize 54 -fill '#dff3ff' -annotate +0+236 'WHITEOUT' "$T/logo.png"
magick "$T/logo.png" -blur 0x16 "$T/glow.png"
magick "$T/base.png" "$T/glow.png" -compose screen -composite "$T/glow.png" -compose screen -composite "$T/glow.png" -compose screen -composite "$T/logo.png" -compose over -composite "$T/full.png"
mkdir -p art/screens
magick "$T/full.png" -quality 90 art/screens/cover_1024.jpg
magick "$T/full.png" -resize 512x512 -strip -quality 88 public/thumbnail.jpg
rm -rf "$T"
ls -la public/thumbnail.jpg
