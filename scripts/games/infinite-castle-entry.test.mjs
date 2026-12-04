import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { INSPECTION, parseInspection } from '../../docs/games/infinite-castle/sdf-inspection.js';

const game = new URL('../../docs/games/infinite-castle/', import.meta.url);

test('publishes the module entry, engine and worker without old bundle artifacts', () => {
  const files = readdirSync(game, { recursive: true }).map(path => path.replaceAll('\\', '/'));
  for (const entry of ['app.js', 'sdf-game.js', 'sdf-sector.worker.js']) {
    assert.ok(files.includes(entry), `Missing module: ${entry}`);
  }
  assert.deepEqual(files.filter(path => path.endsWith('.min.js') || /^legacy(?:\/|$)/.test(path)), []);
});

test('inspection URLs map to unique shader IDs and preserve legacy links', () => {
  assert.equal(INSPECTION.lit, 0);
  assert.equal(parseInspection('1'), 'clay');
  assert.deepEqual(Object.values(INSPECTION), [0, 1, 2, 3, 4, 5]);
  for (const view of Object.keys(INSPECTION)) assert.equal(parseInspection(view), view);
  for (const bad of [null, '', '2', 'unknown', 'constructor', '__proto__']) assert.equal(parseInspection(bad), 'lit');
});
