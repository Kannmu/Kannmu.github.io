// Decode clips from a Uint8Array or an asynchronous range reader. Active
// sources retain their buffers even after these cache references are evicted.
export function audioClipCache(context, bytes, budget) {
  const pending = new Map(), recent = new Map();
  let used = 0;
  const size = buffer => buffer.length * buffer.numberOfChannels * Float32Array.BYTES_PER_ELEMENT;
  return async function decode(offset, length) {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) ||
        offset < 0 || length < 1 || offset + length > bytes.length) throw RangeError('Invalid audio clip');
    const key = offset + '/' + length;
    if (recent.has(key)) {
      const buffer = recent.get(key);
      recent.delete(key);
      recent.set(key, buffer);
      return buffer;
    }
    if (pending.has(key)) return pending.get(key);
    // decodeAudioData detaches its argument. Only give it a copy of this clip.
    const job = (async () => {
      const clip = bytes instanceof Uint8Array ? bytes.subarray(offset, offset + length) :
        await bytes.read(offset, length);
      if (!(clip instanceof Uint8Array) || clip.length !== length) throw RangeError('Invalid audio clip data');
      return context.decodeAudioData(new Uint8Array(clip).buffer);
    })();
    pending.set(key, job);
    try {
      const buffer = await job;
      recent.set(key, buffer);
      used += size(buffer);
      while (used > budget && recent.size) {
        const oldest = recent.keys().next().value;
        used -= size(recent.get(oldest));
        recent.delete(oldest);
      }
      return buffer;
    } finally { pending.delete(key); }
  };
}
