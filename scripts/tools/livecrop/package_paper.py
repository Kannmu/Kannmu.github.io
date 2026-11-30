"""Build the public preprint and a self-contained archive of its source."""
import argparse
from datetime import date
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile


HERE = Path(__file__).resolve().parent
DOCS = HERE.parents[2] / 'docs'
SOURCE_TYPES = {'.tex', '.sty', '.bib', '.md', '.txt', '.jpg', '.png', '.pdf'}


def package(source, stem, version, released):
    files = [p for p in sorted(source.rglob('*')) if p.is_file() and p.suffix.lower() in SOURCE_TYPES]
    env = dict(os.environ, SOURCE_DATE_EPOCH=str((released - date(1970, 1, 1)).days * 86400), FORCE_SOURCE_DATE='1')
    with tempfile.TemporaryDirectory(prefix='livecrop-paper-') as folder:
        build = Path(folder)
        for path in files:
            target = build / path.relative_to(source)
            target.parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(path, target)
        latex = ['pdflatex', '-halt-on-error', '-interaction=batchmode', f'{stem}.tex']
        for command in (latex, ['bibtex', stem], latex, latex):
            result = subprocess.run(command, cwd=build, env=env)
            if result.returncode:
                report = build / f'{stem}.{"blg" if command[0] == "bibtex" else "log"}'
                if report.is_file(): print('\n'.join(report.read_text(errors='replace').splitlines()[-40:]))
                result.check_returncode()
        pdf = build / f'{stem}.pdf'
        log = (build / f'{stem}.log').read_text(errors='replace')
        if (not pdf.read_bytes().startswith(b'%PDF-') or 'Overfull' in log or
                'undefined references' in log or 'undefined citations' in log or
                'Rerun to get cross-references right' in log):
            raise ValueError('The preprint has unresolved references or content outside the page margins')
        shutil.copyfile(pdf, DOCS / 'tools/livecrop' / pdf.name)
    target = DOCS / 'downloads' / f'{stem}-{version}-tex.zip'
    target.parent.mkdir(exist_ok=True, parents=True)
    with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as archive:
        for path in files:
            info = zipfile.ZipInfo(path.relative_to(source).as_posix(), (released.year, released.month, released.day, 0, 0, 0))
            archive.writestr(info, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
    print(f'Built {pdf.name} and {target.name}.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('edition', choices=('rect', 'quad', 'auto'), default='rect', nargs='?')
    args = parser.parse_args()
    if args.edition == 'rect':
        package(HERE / 'paper', 'livecrop-lite', '1.0.0', date(2026, 11, 30))
    elif args.edition == 'quad':
        package(HERE / 'quad-paper', 'livecrop-quad', '2.0.0', date(2026, 11, 30))
    else:
        package(HERE / 'auto-paper', 'livecrop-auto', '3.0.0', date(2026, 11, 30))
