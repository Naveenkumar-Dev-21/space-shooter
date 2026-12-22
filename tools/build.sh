#!/usr/bin/env bash
# Build a standalone executable with PyInstaller (output: dist/HelixVanguard/).
# Usage: tools/build.sh      (run from the project root, inside the virtualenv)
set -euo pipefail
cd "$(dirname "$0")/.."
SEP=":"; [[ "${OS:-}" == "Windows_NT" ]] && SEP=";"
pyinstaller --noconfirm --windowed --name HelixVanguard \
  --add-data "assets${SEP}assets" \
  --exclude-module tkinter \
  main.py
echo "Built: dist/HelixVanguard/"
