import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const local = process.env.KANNMU_LOCAL_ROOT && join(process.env.KANNMU_LOCAL_ROOT, 'games', 'undercover-pair-lab', 'src');
const published = new URL('../../../public/games/undercover-pair-lab/', import.meta.url);
const files = ['app.mjs', 'engine.mjs', 'style.css', 'card-back.svg'];

test('published Undercover Game files are generated from canonical local source', t => {
  if (!local || !existsSync(local)) return t.skip('Set KANNMU_LOCAL_ROOT to test the external local Game source.');
  for (const file of files) {
    assert.equal(readFileSync(new URL(file, published), 'utf8'), readFileSync(join(local, file), 'utf8'), file);
  }
  const engine = readFileSync(join(local, 'engine.mjs'), 'utf8');
  assert.doesNotMatch(engine, /(?:public|tools)\//);
  assert.match(readFileSync(join(local, 'app.mjs'), 'utf8'), /\/games\/shared\/csv-export\.mjs/);
});
