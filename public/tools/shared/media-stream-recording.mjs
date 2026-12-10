/** An empty MIME preference lets the browser choose its native default. */
export function supportsRecordingType(mime, Recorder = globalThis.MediaRecorder) {
  return typeof Recorder === 'function' && (!mime || Boolean(Recorder.isTypeSupported?.(mime)));
}

/**
 * Start encoding an existing MediaStream, trying MIME preferences in order.
 * `settings` are MediaRecorder options except mimeType; `timeslice` is in ms.
 * The caller owns the stream and decides on persistence, stop policy and cleanup.
 * `signal` detaches callbacks, not the recorder. Call stop() to flush final data.
 */
export function startStreamRecorder(stream, {
  Recorder = globalThis.MediaRecorder, mimeTypes = [''], settings = {}, timeslice, signal,
  onData, onError, onStop,
} = {}) {
  signal?.throwIfAborted();
  let cause;
  for (const mimeType of mimeTypes) {
    if (!supportsRecordingType(mimeType, Recorder)) continue;
    let recorder;
    try {
      recorder = new Recorder(stream, { ...settings, mimeType });
      recorder.start(timeslice);
    } catch (error) {
      // A reported MIME type may still fail at runtime because of the stream or encoder.
      cause = error;
      continue;
    }
    // MediaRecorder queues events, so install listeners before leaving this task.
    if (onData) recorder.addEventListener('dataavailable', event => onData(event.data), { signal });
    if (onError) recorder.addEventListener('error', onError, { signal });
    if (onStop) recorder.addEventListener('stop', onStop, { signal, once: true });
    return { recorder, mimeType };
  }
  throw new Error('No supported recording configuration', { cause });
}

/**
 * Mix existing audio streams at equal gain into one destination stream.
 * Each input should contain the one audio track to use. The caller starts and
 * closes the AudioContext and owns its input tracks. No speaker output is wired.
 */
export function mixAudioStreams(context, inputs) {
  if (!inputs.length) throw new RangeError('At least one audio stream is required');
  const destination = context.createMediaStreamDestination();
  const nodes = [];
  try {
    for (const stream of inputs) {
      const source = context.createMediaStreamSource(stream);
      nodes.push(source);
      const gain = context.createGain();
      nodes.push(gain);
      gain.gain.value = 1 / inputs.length;
      source.connect(gain).connect(destination);
    }
    return destination.stream;
  } catch (error) {
    for (const node of nodes) node.disconnect();
    destination.stream.getTracks().forEach(track => track.stop());
    throw error;
  }
}
