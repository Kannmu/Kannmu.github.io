import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { places, connections, facing, rad, wrap } from '../../../public/games/tidekeep/routes.mjs';

const base = new URL('../../../public/games/tidekeep/',import.meta.url);
const survey = JSON.parse(readFileSync(new URL('survey.json',base)));
const graph = connections(survey);

test('Every stop has a measured viewpoint, a depth texture and a colour texture', () => {
  const keys = Object.keys(places);
  assert.equal(keys.length,33);
  assert.deepEqual(Object.keys(survey).sort(), keys.sort());
  const files = ['poster.webp'];
  for (const [key,point] of Object.entries(survey)) {
    assert.equal(point.length,5);
    assert.ok(point.every(Number.isFinite));
    assert.ok(places[key].every(Boolean));
    const png = readFileSync(new URL(key+'.png',base));
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1024,512]);
    const rgb = readFileSync(new URL(key+'.webp',base));
    assert.equal(rgb.toString('ascii',8,12),'WEBP');
    assert.equal(rgb.toString('ascii',12,16),'VP8 ');
    assert.deepEqual([rgb.readUInt16LE(26),rgb.readUInt16LE(28)],[5120,2560]);
    files.push(key+'.webp',key+'.png');
  }
  assert.deepEqual(readdirSync(base).filter(f => /\.(png|webp)$/.test(f)).sort(),files.sort());
});

test('Every branch can be selected by heading and leads back to the boat', () => {
  const found = new Set(['skiff']);
  for (const k of found) {
    const edges = graph[k];
    for (const edge of edges) {
      assert.equal(facing(edges,edge.heading)?.to,edge.to);
      const back = graph[edge.to].find(e => e.to===k);
      assert.ok(back);
      assert.ok(Math.abs(wrap(edge.heading-back.heading-Math.PI))<1e-6);
      found.add(edge.to);
    }
  }
  assert.equal(found.size,Object.keys(places).length);
  assert.equal(facing(graph.skiff,survey.skiff[3]*rad).to,'quay');
  assert.equal(facing(graph.quay,survey.quay[3]*rad).to,'pier');
  assert.equal(facing(graph.rock,graph.rock[0].heading+Math.PI),undefined);
});
