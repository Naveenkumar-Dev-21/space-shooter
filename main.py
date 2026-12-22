#!/usr/bin/env python3
"""HELIX VANGUARD - launch script.  Run:  python main.py"""
import os
import sys

os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")

from game.app import main

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
