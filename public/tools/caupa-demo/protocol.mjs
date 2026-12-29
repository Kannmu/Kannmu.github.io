// v8 USB CDC, little endian. Wire lengths exclude the 12-byte header.
export const OP = {
  DESCRIBE: 1,
  STATUS: 2,
  ESTOP: 3,
  SYNC_SET: 4,
  SYNC_GET: 5,
  MEDIUM: 6,
  DIRECT: 0x20,
  GUARD: 0x21,
  RGB: 0x22,
  STOP: 0x23,
  SEQ_BEGIN: 0x28,
  SEQ_WRITE: 0x29,
  SEQ_PLAY: 0x2a,
  SEQ_RATE: 0x2b,
  SEQ_TRANSFORM: 0x2c,
  SEQ_TARGET: 0x2d,
  ENV_BEGIN: 0x30,
  ENV_PLAY: 0x31,
  ENV_FEED: 0x32,
  ENV_STATUS: 0x33,
  MIC_START: 0x40,
  MIC_STOP: 0x41,
  MIC_READ: 0x42,
  MIC_DATA: 0x43,
  MIC_ORIGIN: 0x44,
  CAL_START: 0x60,
  CAL_STATUS: 0x61,
  CAL_READ: 0x62,
  CAL_COMMIT: 0x63,
  RES_START: 0x64,
  RES_STATUS: 0x65,
};
export const NO_ACK = 1,
  WAIT_SYNC = 2;
const results = ['OK', 'INVALID', 'BUSY', 'UNLOCKED', 'IO_ERROR', 'NOT_READY', 'UNSUPPORTED'];
const name = (op) => Object.keys(OP).find((k) => OP[k] === op) ?? op;
const view = (a) => new DataView(a.buffer, a.byteOffset, a.byteLength);
export function integer(x, min, max) {
  if (!Number.isInteger(x) || x < min || x > max) throw new RangeError(`${x} ∉ [${min}, ${max}]`);
  return x;
}
export const bytes = (...list) => Uint8Array.from(list, (x) => integer(x, 0, 255));
function word(value, size, signed = false) {
  const out = new Uint8Array(size);
  const half = 2 ** (8 * size - 1);
  integer(value, signed ? -half : 0, (signed ? half : 2 * half) - 1);
  view(out)[`set${signed ? 'Int' : 'Uint'}${8 * size}`](0, value, true);
  return out;
}
export const u32 = (v) => word(v, 4),
  u16 = (v) => word(v, 2);
export function join(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}
export const position = (p) => join(...p.map((mm) => word(Math.round(mm * 1000), 4, true)));
export const source = (s) => join(position(s.p), bytes(s.amp, s.phase, 0, 0));
export const node = (n) => join(position(n.p), bytes(n.amp, ...n.rgb));
export const MICROPHONE_PCM_RATE = 40000;
export const MICROPHONE_PCM_FLAGS = 0x13;
export const sense = (s) =>
  join(
    u16(s.start),
    u16(integer(s.step, s.width, 65535)),
    bytes(integer(s.width, 1, 64), integer(s.count, 1, 64), +s.continuous + 2 * s.baseband + 16 * !!s.pcm, 0),
  );
export const rate = (s) =>
  join(u32(integer(Math.round(s.rate * 65536), 0, 16 * 65536)), u32(integer(s.ease, 0, 60000)));
export const guard = (b) => bytes(integer(b.steps, 2, 32), b.brightness, b.master);
export const medium = (b) => u32(integer(Math.round(b.speed * 1e6), 2e8, 5e8));
export function aperture(frame, phaseOnly) {
  integer(frame.length, 84, 84);
  if (phaseOnly && frame instanceof Uint8Array) return frame;
  return bytes(...frame.flatMap(([p, l]) => (phaseOnly ? [p] : [p, integer(l, 0, 128)])));
}
export function direct(kind, data, options, gain, rgb) {
  const count = kind === 2 ? integer(data.length, 1, 8) : 0;
  return join(
    bytes(integer(kind, 0, 3), options, gain, count, ...rgb, 0),
    kind === 3 ? bytes() : count ? join(...data.map(source)) : aperture(data, kind === 1),
  );
}
export function sequence(s, kind, kernel, frames, options, arena) {
  const spatial = kind === 2;
  const n = integer(frames.length, 1, Math.floor(arena / [168, 84, 16][kind]));
  const head = join(
    bytes(
      kind,
      spatial ? options : options & ~4,
      spatial ? s.interpolation : Math.min(1, s.interpolation),
      spatial ? integer(kernel.length, 1, 8) : 0,
    ),
    u16(n),
    u16(integer(s.hz, 1, 10000)),
    u32(s.loops),
    u32(integer(s.stepUs, 25, 1e9)),
    u32(spatial ? s.maxSpeed : 0),
    u32(spatial ? s.maxAccel : 0),
    ...kernel.map(source),
  );
  const body = join(...frames.map((f) => (spatial ? node(f) : aperture(f, kind === 1))));
  const chunks = [];
  for (let i = 0; i < body.length; i += 1084) chunks.push(join(u32(i), body.subarray(i, i + 1084)));
  return { head, chunks, size: body.length };
}
export function encodeTrims(t) {
  integer(t.channels.length, 84, 84);
  integer(t.rgb.length, 3, 3);
  return bytes(
    ...t.channels.flatMap(({ phase, gain, enabled }) => [phase, gain, integer(enabled, 0, 1)]),
    ...t.rgb,
    0,
  );
}
export function packet(op, seq, data = bytes(), flags = 0) {
  if (flags & WAIT_SYNC && ![OP.SEQ_PLAY, OP.ENV_PLAY, OP.MIC_START].includes(op)) throw Error('WAIT_SYNC');
  return join(
    bytes(0x4d, 0x38, op, 0),
    u32(seq),
    u16(integer(data.length, 0, 1088)),
    u16(integer(flags, 0, 3)),
    data,
  );
}
export class Decoder {
  rest = bytes();
  push(chunk) {
    const b = join(this.rest, chunk),
      d = view(b),
      messages = [];
    let i = 0;
    while (i + 12 <= b.length) {
      const length = d.getUint16(i + 8, true);
      if (d.getUint16(i, true) !== 0x384d || length > 1088 || d.getUint16(i + 10, true) !== 0 || b[i + 3] > 6) {
        i++;
        continue;
      }
      if (i + 12 + length > b.length) break;
      messages.push({
        op: b[i + 2],
        result: b[i + 3],
        seq: d.getUint32(i + 4, true),
        data: b.slice(i + 12, i + 12 + length),
      });
      i += 12 + length;
    }
    this.rest = b.slice(i);
    return messages;
  }
}
const sizes = {
  DESCRIBE: 1040,
  STATUS: 28,
  SYNC_GET: 32,
  ENV_STATUS: 12,
  MIC_ORIGIN: 4,
  CAL_STATUS: 112,
  CAL_READ: 256,
  RES_STATUS: 32,
};
export function decode(op, b) {
  const d = view(b),
    u = (i) => d.getUint32(i, true),
    h = (i) => d.getUint16(i, true),
    signed = (i) => d.getInt32(i, true),
    f = (i) => d.getFloat32(i, true);
  if (op !== OP.MIC_DATA && op !== OP.MIC_READ && (sizes[name(op)] ?? 0) !== b.length)
    throw Error(`${name(op)}: ${b.length} B`);
  switch (op) {
    case OP.DESCRIBE: {
      const model = new TextDecoder().decode(b.subarray(0, 8)).replace(/\0+$/, '');
      if (model !== 'UMH-84' || h(8) !== 8 || h(10) !== 84 || u(12) < 36000 || u(12) > 44000 || u(16) !== 1e6 || u(24) !== 65536)
        throw Error('UMH-84 v8 ?');
      return {
        model,
        version: h(8),
        channels: h(10),
        carrier: u(12),
        timebase: u(16),
        speed: u(20) / 1e6,
        arena: u(24),
        generation: u(28),
        coordinates: Array.from({ length: 84 }, (_, i) => [32, 36, 40].map((j) => signed(i * 12 + j))),
      };
    }
    case OP.STATUS:
      return {
        now: u(0),
        faults: u(4),
        generation: u(8),
        missed: u(12),
        fifo: h(16),
        load: h(18),
        mode: b[20],
        link: b[21],
        ready: b[22],
        sense: b[23],
        role: b[24],
        locked: b[25],
        state: b[26],
        progress: b[27],
      };
    case OP.SYNC_GET:
      return {
        time: String(d.getBigUint64(0, true)),
        tick: u(8),
        edge: u(12),
        mode: b[16],
        flags: b[17],
        trim: b[18],
        phase: b[19],
        drift: signed(20),
        age: u(24) === 0xffffffff ? null : u(24),
        losses: u(28),
      };
    case OP.ENV_STATUS:
      return { buffered: u(0), fifo: h(4), started: h(6), ppm: signed(8) };
    case OP.RES_STATUS:
      return {
        state: b[0], progress: b[1], quality: b[2], receivers: b[3] & 15,
        saved: u(4), test: u(8), best: u(12),
        score: f(16), peak: f(20), nominal: f(24), distance: f(28),
      };
    case OP.CAL_STATUS:
      return {
        state: b[0],
        progress: b[1],
        quality: b[2],
        // A zero reserved byte on earlier boards is not a failed RX screen.
        receivers: b[111] & 0x80 ? b[111] & 15 : null,
        dead: b[3],
        distance: f(4),
        rms: f(8),
        gain: f(12),
        amplitude: b.slice(16, 100),
        bad: Array.from({ length: 84 }, (_, i) => !!(b[100 + (i >> 3)] & (1 << (i % 8)))),
      };
    case OP.CAL_READ:
      return {
        channels: Array.from({ length: 84 }, (_, i) => ({
          phase: b[i * 3],
          gain: b[i * 3 + 1],
          enabled: b[i * 3 + 2],
        })),
        rgb: [...b.slice(252, 255)],
      };
    case OP.MIC_ORIGIN:
      return u(0);
    case OP.MIC_READ:
      return b;
    case OP.MIC_DATA:
      return {
        first: u(0),
        origin: u(4),
        count: b[8],
        flags: b[9],
        width: b[10],
        overflow: b[11],
        data: b.subarray(12),
      };
  }
}

// One continuously draining reader per board. Web Streams serializes writes; an ESTOP
// need not wait for a pending ACK or for the rest of a sequence upload.
export class Link {
  seq = 0;
  pending = new Map();
  constructor(port, onData, onError, onClose) {
    Object.assign(this, { port, onData, onError, onClose });
  }
  async open() {
    await this.port.open({ baudRate: 115200, bufferSize: 262144 });
    this.writer = this.port.writable.getWriter();
    this.reader = this.port.readable.getReader();
    this.reading = this.read();
    try {
      const profile = await this.send(OP.DESCRIBE);
      const trims = await this.send(OP.CAL_READ);
      const status = await this.send(OP.STATUS);
      const sync = await this.send(OP.SYNC_GET);
      const resonance = await this.send(OP.RES_STATUS).catch((error) => {
        if (error.code === 6) return null; // original fixed-carrier v8
        throw error;
      });
      return { profile, trims, status, sync, resonance };
    } catch (e) {
      await this.close();
      throw e;
    }
  }
  async read() {
    const decoder = new Decoder();
    try {
      for (;;) {
        const { value, done } = await this.reader.read();
        if (done) break;
        for (const { op, seq, result, data } of decoder.push(value)) {
          const request = this.pending.get(seq);
          if (op === OP.MIC_DATA) {
            const stream = decode(op, data);
            if (stream.first !== seq) throw Error('MIC_DATA seq');
            this.onData(stream);
          } else if (request?.op === op) {
            this.pending.delete(seq);
            if (result) request.reject(this.error(op, result));
            else {
              try {
                request.resolve(decode(op, data));
              } catch (e) {
                request.reject(e);
              }
            }
          } else if (result) this.onError(this.error(op, result));
        }
      }
    } catch (e) {
      if (!this.closing) this.onError(e);
    } finally {
      this.closed = true;
      for (const p of this.pending.values()) p.reject(Error('USB'));
      this.pending.clear();
      this.reader.releaseLock();
      if (!this.closing) {
        this.onClose();
        void this.close();
      }
    }
  }
  error(op, code) {
    return Object.assign(Error(`${name(op)}: ${results[code]}`), { code });
  }
  async send(op, data, flags = 0) {
    if (this.closed || this.closing) throw Error('USB');
    const seq = (this.seq = (this.seq + 1) >>> 0);
    const frame = packet(op, seq, data, flags);
    if (flags & NO_ACK || op === OP.ENV_FEED) return this.writer.write(frame);
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        this.pending.set(seq, { op, resolve, reject });
        timer = setTimeout(() => reject(Error(`${name(op)}: USB timeout`)), 3000);
        this.writer.write(frame).catch(reject);
      });
    } finally {
      clearTimeout(timer);
      this.pending.delete(seq);
    }
  }
  async close() {
    if (this.closing) return;
    this.closing = true;
    if (!this.closed) await this.reader.cancel().catch(() => {});
    await this.reading;
    this.writer.releaseLock();
    await this.port.close().catch(() => {});
  }
}
