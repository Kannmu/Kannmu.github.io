// The maintained voice bank lives in the standalone Tactile Field project.
// Publish its exact one-shot renderer without game physics or the mixer.
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
const root = process.env.KANNMU_LOCAL_ROOT || 'local';
const source = await readFile(resolve(root,'tools/tactile-field/src/audio/audio.ts'), 'utf8');
function between(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`Voice source changed near ${start}`);
  return source.slice(a, b);
}
const code = between('const PRESETS =', 'type PresetKey') + between('function randomSequence(', '// Velocity changes');
const js = stripTypeScriptTypes(code,{mode:'transform'}).trimEnd();
const path = new URL('../../../public/tools/shared/tactile-voices.mjs', import.meta.url);
const output = `// Extracted by scripts/tools/tactile-field/extract-voices.mjs\n${js}\nexport { PRESETS, synthesize };\n`;
if (process.argv.includes('--check')) {
  if ((await readFile(path,'utf8')).replaceAll('\r\n','\n') !== output) throw new Error('Re-extract Tactile Field voices');
} else await writeFile(path, output);
