import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mixAudioStreams, startStreamRecorder, supportsRecordingType } from '../../../public/tools/shared/media-stream-recording.mjs';

const input = {};

function dataEvent(value) {
  return Object.assign(new Event('dataavailable'), { data: new Blob([value]) });
}

test('tries encoder preferences in order and lets the browser pick by default', async () => {
  const attempts = [];
  class Recorder extends EventTarget {
    static isTypeSupported = mime => mime !== 'unsupported';
    constructor(stream, options) {
      super();
      assert.equal(stream, input);
      attempts.push(options);
      this.mimeType = options.mimeType;
      if (this.mimeType === 'fails-construction') throw new Error('device mismatch');
    }
    start(timeslice) {
      assert.equal(timeslice, 1000);
      if (this.mimeType === 'fails-start') throw new Error('encoder unavailable');
      queueMicrotask(() => {
        this.dispatchEvent(dataEvent('complete file'));
        this.dispatchEvent(new Event('stop'));
        this.dispatchEvent(new Event('stop')); // a completion callback must run at most once
      });
    }
  }
  const chunks = [];
  const complete = Promise.withResolvers();
  let stops = 0;
  const { recorder, mimeType } = startStreamRecorder(input, {
    Recorder, timeslice: 1000, mimeTypes: ['unsupported', 'fails-construction', 'fails-start', ''],
    settings: { audioBitsPerSecond: 128_000 }, onData: chunk => chunks.push(chunk),
    onStop: () => { stops++; complete.resolve(); },
  });
  assert.ok(recorder instanceof Recorder);
  assert.equal(mimeType, '');
  assert.deepEqual(attempts.map(({ mimeType }) => mimeType), ['fails-construction', 'fails-start', '']);
  assert.ok(attempts.every(options => options.audioBitsPerSecond === 128_000));
  await complete.promise;
  assert.equal(stops, 1);
  assert.equal(await new Blob(chunks).text(), 'complete file');
});

test('returns useful failures and stops forwarding events after abort without stopping the stream', () => {
  const failure = new Error('native encoder unavailable');
  class FailedRecorder { static isTypeSupported = () => true; start() { throw failure; } }
  assert.throws(() => startStreamRecorder(input, { Recorder: FailedRecorder }), { cause: failure });
  assert.equal(supportsRecordingType('video/mp4', class {}), false);
  assert.equal(supportsRecordingType('', class {}), true);
  assert.equal(supportsRecordingType('', null), false);
  class Recorder extends EventTarget {
    start() { this.recording = true; }
    stop() { this.recording = false; }
  }
  const abort = new AbortController();
  let errors = 0;
  const { recorder } = startStreamRecorder(input, {
    Recorder, signal: abort.signal, onError: () => { errors++; }, onData: () => assert.fail('listener not detached'),
  });
  recorder.dispatchEvent(new Event('error'));
  abort.abort();
  recorder.dispatchEvent(dataEvent('ignored'));
  recorder.dispatchEvent(new Event('error'));
  assert.equal(errors, 1);
  assert.equal(recorder.recording, true);
  assert.throws(() => startStreamRecorder(input, { Recorder, signal: abort.signal }), { name: 'AbortError' });
});

function audioGraph() {
  const connections = [];
  const disconnected = [];
  const stopped = [];
  const node = (kind, stream) => ({
    kind, stream, ...(kind === 'gain' ? { gain: { value: 1 } } : {}),
    connect(target) { connections.push([this, target]); return target; },
    disconnect() { disconnected.push(this.kind); },
  });
  const track = { stop: () => stopped.push('mix output') };
  const output = { getTracks: () => [track] };
  const context = {
    destination: node('speakers'),
    createMediaStreamDestination: () => node('recording', output),
    createMediaStreamSource: stream => {
      if (stream === 'invalid') throw new Error('no audio track');
      return node('source', stream);
    },
    createGain: () => node('gain'),
  };
  return { context, output, connections, disconnected, stopped };
}

test('mixes inputs at equal gain into the recording, not the speakers', () => {
  const { context, output, connections } = audioGraph();
  assert.equal(mixAudioStreams(context, ['mic', 'system']), output);
  for (const [source, gain] of connections.filter(([node]) => node.kind === 'source')) {
    assert.ok(['mic', 'system'].includes(source.stream));
    assert.equal(gain.gain.value, 0.5);
  }
  assert.deepEqual(connections.map(([node, target]) => `${node.kind}->${target.kind}`), [
    'source->gain', 'gain->recording', 'source->gain', 'gain->recording',
  ]);
});

test('cleans up a partially connected graph, without stopping input sources', () => {
  const { context, disconnected, stopped } = audioGraph();
  assert.throws(() => mixAudioStreams(context, []), RangeError);
  assert.throws(() => mixAudioStreams(context, ['mic', 'invalid']), /no audio track/);
  assert.deepEqual(disconnected, ['source', 'gain']);
  assert.deepEqual(stopped, ['mix output']);
});
