"""One-command local bake. Run with only the final portrait and sheet staged in TEMP."""
from pathlib import Path
import subprocess, sys

for name in ('kuro.webp','sheet.png'):
    if not Path(name).is_file(): raise SystemExit(f'Missing {name}')
for script in ('prepare.py','bake.py','finish.py'):
    subprocess.run([sys.executable,'-B',Path(__file__).with_name(script)],check=True)
