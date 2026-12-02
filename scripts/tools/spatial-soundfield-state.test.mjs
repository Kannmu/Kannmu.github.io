import assert from 'node:assert/strict';
import test from 'node:test';
import { exportLibrary, importLibrary, newTrack, readShare, saveMix, shareHash } from '../../docs/tools/spatial-soundfield/field-state.js';

test('a private backup retains local placements and solo across the entire library', () => {
  const local = newTrack('local-clip', { custom: true, audioKey: 'clip', en: 'room.wav', x: .42, elevation: -.3, tone: .62 });
  const mix = saveMix({ tracks: [local], soloUid: local.uid });
  const preset = { ...mix, id: 'my-room', name: 'Room' };
  const result = importLibrary(JSON.parse(JSON.stringify(exportLibrary({ ...mix, savedPresets: [preset] }))));
  assert.deepEqual(result.field, mix);
  assert.deepEqual(result.presets, [preset]);
});

test('public links omit local recordings but preserve built-in sound controls and solo', () => {
  const local = newTrack('local-clip', { custom: true, audioKey: 'clip', en: 'private.wav' });
  const beat = newTrack('binaural-beta', { x: -.42, y: .25, beat: 13.5, carrier: 260 });
  const state = saveMix({ tracks: [local, beat], soloUid: beat.uid, spatialMode: 'stereo', shelter: .92 });
  const field = readShare(shareHash(state));
  assert.equal(field.tracks.length, 1);
  const { uid, ...track } = field.tracks[0];
  assert.deepEqual({ ...track, uid: beat.uid }, state.tracks[1]);
  assert.equal(field.soloUid, uid);
  assert.equal(field.spatialMode, 'stereo');
  assert.equal(field.shelter, .92);
});
