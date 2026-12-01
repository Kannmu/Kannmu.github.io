"""Run the first-person Strata Courts controls and traversal browser regressions."""

import argparse
from pathlib import Path
import subprocess
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--chromium', help='Path to a local Chromium executable')
    parser.add_argument('--shots', type=Path, help='Directory for screenshots')
    args = parser.parse_args()
    options = [args.base]
    if args.chromium:
        options.extend(['--chromium', args.chromium])
    if args.shots:
        options.extend(['--shots', str(args.shots)])
    for name in ('foldlight-fps-smoke.py', 'foldlight-scene-smoke.py'):
        script = Path(__file__).with_name(name)
        subprocess.run([sys.executable, '-B', str(script), *options], check=True)


if __name__ == '__main__':
    main()
