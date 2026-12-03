import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';

const game = new URL('../../docs/games/infinite-castle/', import.meta.url);

test('publishes the module entry, engine and worker without old bundle artifacts', () => {
  const files = readdirSync(game, { recursive: true }).map(path => path.replaceAll('\\', '/'));
  for (const entry of ['app.js', 'sdf-game.js', 'sdf-sector.worker.js']) {
    assert.ok(files.includes(entry), `Missing module: ${entry}`);
  }
  assert.deepEqual(files.filter(path => path.endsWith('.min.js') || /^legacy(?:\/|$)/.test(path)), []);
});
