"""Build the two self-contained ESM entry points, including the WGSL source."""
import argparse
from pathlib import Path
import shutil
import subprocess
import tempfile

GAME = Path(__file__).resolve().parents[3] / 'public/games/strata-courts'


def build(check):
    runner = shutil.which('npx.cmd') or shutil.which('npx')
    with tempfile.TemporaryDirectory(prefix='strata-esm-') as tmp:
        subprocess.run([runner, '--yes', 'esbuild@0.27.3', 'app.js', 'district.worker.js',
                        '--bundle', '--minify', '--format=esm', '--target=es2022',
                        '--loader:.wgsl=text', '--out-extension:.js=.min.js', f'--outdir={tmp}'], cwd=GAME, check=True)
        for path in Path(tmp).glob('*.min.js'):
            target = GAME / path.name
            # esbuild can emit the WGSL as a quoted string or a template
            # literal. In the latter the LF is literal but the CR is escaped.
            code = path.read_text(encoding='utf-8').replace('\\r\\n', '\\n').replace('\\r\n', '\n')
            if check:
                if code != target.read_text(encoding='utf-8'):
                    raise SystemExit(f'Rebuild stale bundle: {target.name}')
            else:
                target.write_text(code, encoding='utf-8', newline='\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    build(parser.parse_args().check)
