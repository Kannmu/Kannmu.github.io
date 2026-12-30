import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const text = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('catalog transitions are registered and shared by the site chrome', () => {
  const stylesheet = text('../public/css/site-transitions.css');
  const chrome = text('../src/render/site-chrome-assets.js');
  assert.match(stylesheet, /@view-transition\s*\{\s*navigation:\s*auto/);
  assert.match(stylesheet, /prefers-reduced-motion:\s*no-preference/);
  assert.match(chrome, /site-transitions\.css/);
});
