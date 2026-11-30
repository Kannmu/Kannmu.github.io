"""Build the public PDF and a self-contained archive of its sources."""
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

here=Path(__file__).resolve().parent
docs=here.parents[2]/'docs'
paper=here/'paper'
with tempfile.TemporaryDirectory(prefix='livecrop-paper-') as folder:
    build=Path(folder)
    for _ in range(2):
        subprocess.run(['pdflatex','-halt-on-error','-interaction=batchmode',f'-output-directory={build}','livecrop-lite.tex'],cwd=paper,check=True)
    pdf=build/'livecrop-lite.pdf'
    log=(build/'livecrop-lite.log').read_text(errors='replace')
    assert pdf.read_bytes().startswith(b'%PDF-') and 'undefined references' not in log and 'Overfull' not in log
    shutil.copyfile(pdf,docs/'tools/livecrop/livecrop-lite.pdf')
target=docs/'downloads/livecrop-lite-1.0.0-tex.zip';target.parent.mkdir(exist_ok=True,parents=True)
with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(paper.rglob('*')):
        if path.is_file() and path.suffix.lower() in ('.tex','.sty','.md','.txt','.jpg','.pdf'):
            info=zipfile.ZipInfo(path.relative_to(paper).as_posix(),(2026,11,30,0,0,0))
            archive.writestr(info,path.read_bytes(),compress_type=zipfile.ZIP_DEFLATED)
print('Published PDF and LaTeX source archive.')
