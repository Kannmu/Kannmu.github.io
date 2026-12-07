import { FNV32_OFFSET, fnv32Step } from '../shared/world-hash.mjs';
import {shapes} from './sdf-assembly.js';
import {primitiveBuffer, spans, shapeWGSL} from './sdf-shape.js';
import {intersections} from './sdf-intersections.js';
import {transferWGSL} from './sdf-cascade.js';

// The test checks the offline algorithm revision and the full WGSL bake digest.
const bakeVersion = 1;
export const bakeRevision = '95dfd82df65f5341';
const shaderContext = source => source.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ').trim();
const magic = 0x54424349; // ICBT, little endian.
export const transportFaceCount = shapes.length * 6;
export const transportHeaderBytes = 44;
const profileBytes = transportFaceCount * Uint32Array.BYTES_PER_ELEMENT;
const patchBytes = transportFaceCount * 12 * Float32Array.BYTES_PER_ELEMENT;

export const transportKey = (() => {
  let key = FNV32_OFFSET;
  const encoder = new TextEncoder();
  for (const data of [primitiveBuffer, Uint32Array.from(spans.flat()),
    encoder.encode(`${bakeVersion}\0${bakeRevision}\0${shaderContext(shapeWGSL)}\0${shaderContext(intersections)}\0${shaderContext(transferWGSL)}`)]) {
    for (const byte of new Uint8Array(data.buffer, data.byteOffset, data.byteLength)) key = fnv32Step(key, byte);
  }
  return key >>> 0;
})();

export function transportHeader(shaderDigest) {
  if (shaderDigest.length !== 32) throw Error('Expected a SHA-256 transport bake digest');
  const header = new DataView(new ArrayBuffer(transportHeaderBytes));
  header.setUint32(0, magic, true);
  header.setUint16(4, bakeVersion, true);
  header.setUint16(6, transportFaceCount, true);
  header.setUint32(8, transportKey, true);
  new Uint8Array(header.buffer).set(shaderDigest, 12);
  return header.buffer;
}

export function decodeTransport(buffer) {
  if (buffer.byteLength !== transportHeaderBytes + profileBytes + patchBytes) {
    throw Error('Castle transport asset has an unexpected length; regenerate the transport bake');
  }
  const header = new DataView(buffer);
  if (header.getUint32(0, true) !== magic || header.getUint16(4, true) !== bakeVersion ||
      header.getUint16(6, true) !== transportFaceCount || header.getUint32(8, true) !== transportKey) {
    throw Error('Castle transport asset does not match the current geometry; regenerate the transport bake');
  }
  return {profiles: new Uint32Array(buffer, transportHeaderBytes, transportFaceCount),
    patches: new Float32Array(buffer, transportHeaderBytes + profileBytes),
    bakeDigest: new Uint8Array(buffer, 12, 32)};
}

export async function loadTransport(signal) {
  const url = new URL('./transport.bin', import.meta.url);
  url.searchParams.set('v', transportKey.toString(16));
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw Error(`Could not load Castle transport (${response.status})`);
  // The committed bytes are a gzip member, independent of server encoding.
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return decodeTransport(await new Response(stream).arrayBuffer());
}
