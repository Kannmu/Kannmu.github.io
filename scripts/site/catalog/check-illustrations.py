#!/usr/bin/env python3
"""Run the same illustration contract locally and in CI."""
import subprocess
from pathlib import Path

if __name__ == '__main__':
    subprocess.run(['node', str(Path(__file__).with_suffix('.mjs'))], check=True)
