import {
  OP,
  NO_ACK,
  WAIT_SYNC,
  bytes,
  join,
  u16,
  u32,
  integer,
  Link,
  medium,
  guard,
  sense,
  rate,
  direct,
  sequence,
  encodeTrims,
} from './protocol.mjs';
import { envelopeRate, sameCarrier, transform, targets, participants, rawFrame, jointFocus, phase, illumination, spatialDrive, dynamicTrapFrames, trapMode, trapMaster } from './field.mjs';
import { compileSequence, options, sample, compileDynamicSequence, microSequence, TrapMotion } from './path.mjs';
import { echoReference, polarity, Vibrometer } from './vibrometry.mjs';
import { AudioSource, Capture, unpack, analyze } from './signal.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const send = (b, ...args) => b.link.send(...args);
// Two resident RAW frames: the board times the burst and holds silence
// through the last gate, even when the browser stalls or USB disconnects.
function burst(b, s, on) {
  // Choose an integral number of sequencer updates per burst. At fixed
  // 10 kHz a 210 µs node would otherwise stay on until the 300 µs tick.
  const stepUs = Math.max(25, Math.round(s.pulse * 1e6 / b.profile.carrier));
  const ticks = Math.max(1, Math.floor(stepUs / 100));
  const hz = Math.min(10000, Math.floor(ticks * 1e6 / stepUs));
  const timing = { hz, stepUs, loops: 1, interpolation: 0 };
  return sequence(timing, 0, [], [on, on.map(([p]) => [p, 0])], options(s) | 16, b.profile.arena);
}
const lighting = (b, s, n) =>
  b.independent ? illumination({ ...s, color: b.color, paint: 'fixed' }, 0, n.amp, 0) : n.rgb;
export function drive(s, b, n, t, steer = false, live = false, joint) {
  const rgb = lighting(b, s, n),
    env = s.engine === 'env';
  // Firmware PHASE reuses the last RAW levels. Seed a fresh session with RAW.
  const plane =
    env &&
    !steer &&
    s.beam === 'plane' &&
    s.calibrated &&
    !b.bias &&
    !s.theta &&
    !b.angles.some(Boolean) &&
    s.scan === 'off' &&
    s.taper === 'none';
  const kind = plane
    ? 3
    : spatialDrive(s)
      ? 2
      : steer || (live && s.engine === 'phase')
        ? 1
        : 0;
  const data = plane ? null : kind === 2 ? targets(s, n, b) : rawFrame(s, b, n, t, joint);
  return direct(kind, data, steer ? +s.calibrated : options(s), steer ? 255 : s.gain, rgb);
}
export async function poll(b) {
  if (!b.link || b.polling) return;
  b.polling = true;
  const job = b.job;
  try {
    const status = await send(b, OP.STATUS);
    b.status = status;
    b.sync = await send(b, OP.SYNC_GET);
    if (b.armed && (b.sync.edge & 2 || b.waitCapture?.rows.length)) {
      b.armed = false;
      if (b.pendingRate && status.mode === 2) await send(b, OP.SEQ_RATE, b.pendingRate);
      b.pendingRate = null;
    }
    if (status.mode === 3 && !b.env) b.env = await send(b, OP.ENV_STATUS);
    if (status.mode !== 3) b.env = null;
    const changed = status.generation !== b.profile.generation;
    if (b.resonance && (job?.sweep || changed || status.mode === 4 ||
        [1, 2, 3, 4, 7].includes(b.resonance.state)))
      b.resonance = await send(b, OP.RES_STATUS);
    if (!job?.sweep && (job || changed || (status.state && (status.mode === 4 || status.state !== b.cal?.state))))
      b.cal = await send(b, OP.CAL_STATUS);
    // The panel can calibrate without a browser job. STATUS and CAL_STATUS
    // can also straddle a commit, so only a changed generation authorizes reload.
    if (changed) await readTrims(b, status.generation);
    if (job && b.job === job && !status.mode) {
      if (job.sweep) {
        if (b.resonance.state === 6) {
          b.job = null;
          throw Error('RES FAIL');
        }
        // Saving an unchanged peak deliberately does not wear the EEPROM.
        if (b.resonance.state === 5 && b.resonance.saved === b.profile.carrier) b.job = null;
      } else if (b.profile.generation !== job.generation) b.job = null;
      else if (b.cal.state === 6) {
        b.job = null;
        throw Error('CAL FAIL');
      }
    }
    if (status.mode !== 2) b.liveBytes = 0;
  } finally {
    b.polling = false;
  }
}
export async function readTrims(b, generation = b.status.generation) {
  const profile = await send(b, OP.DESCRIBE);
  if (profile.generation !== generation) throw Error('EEPROM: retry');
  const trims = await send(b, OP.CAL_READ);
  if (profile.carrier !== b.profile.carrier) {
    b.cap = b.lastGates = b.background = b.suggested = null;
    b.cal = null;
  }
  b.profile = profile;
  b.trims = trims;
  b.draft = structuredClone(trims);
}
export async function connect(b, port, fail, disconnect) {
  const link = new Link(
    port,
    (packet) => {
      if (!b.cap?.config.continuous || b.cap.epoch == null || b.cap.broken) return;
      try {
        b.cap.append(packet);
      } catch (e) {
        void link.send(OP.MIC_STOP).catch(fail);
        fail(e);
      }
    },
    fail,
    () => {
      if (b.link === link) {
        b.link = null;
        disconnect();
      }
    },
  );
  const data = await link.open();
  Object.assign(b, data, {
    link,
    draft: structuredClone(data.trims),
    speed: data.profile.speed,
    syncMode: data.sync.mode,
    trim: data.sync.trim,
    job: null,
    liveBytes: 0,
    armed: false,
    cap: null,
    lastGates: null,
    background: null,
    suggested: null,
    cal: null,
    env: null,
  });
}
export async function configure(b) {
  await send(b, OP.MEDIUM, medium(b));
  await send(b, OP.GUARD, guard(b));
}
export async function synchronize(b) {
  await send(b, OP.SYNC_SET, bytes(b.syncMode, b.trim, 0, 0));
  b.sync = await send(b, OP.SYNC_GET);
}
export class Session {
  epoch = 0;
  active = [];
  audio = new AudioSource();
  constructor(boards, error, change) {
    Object.assign(this, { boards, error, change });
  }
  check(id) {
    if (id !== this.epoch) throw new DOMException('Cancelled', 'AbortError');
  }
  async stop(hard = false) {
    this.epoch++;
    this.tweezers?.close();
    this.tweezers = null;
    this.next = null;
    this.active = [];
    this.running = false;
    this.busy = false;
    this.audio.close();
    this.change();
    await Promise.all(
      this.boards
        .filter((b) => b.link)
        .map(async (b) => {
          b.armed = false;
          b.waitCapture = null;
          b.pendingRate = null;
          b.liveBytes = 0;
          b.solo = false;
          b.lastGates = null;
          if (b.cap) {
            b.cap.epoch = null;
            b.cap.consume = null;
          }
          if (hard) {
            b.job = null;
            await send(b, OP.ESTOP);
          } else {
            await send(b, OP.STOP);
            if (b.cap) await send(b, OP.MIC_STOP);
          }
        }),
    );
  }
  async idle(b, id) {
    this.check(id);
    if (b.cap) b.cap.epoch = null;
    await send(b, OP.STOP);
    this.check(id);
    await send(b, OP.MIC_STOP);
    this.check(id);
    b.solo = false;
    b.armed = false;
    b.waitCapture = null;
    b.pendingRate = null;
    b.liveBytes = 0;
    b.lastGates = null;
    return this.credit(b, id);
  }
  async credit(b, id) {
    for (let i = 0; i < 40; i++) {
      this.check(id);
      b.status = await send(b, OP.STATUS);
      if (!b.status.mode && b.status.link & 1) return;
      await sleep(5);
    }
    throw Error('IDLE / CREDIT');
  }
  async stage(b, id, image) {
    this.check(id);
    await send(b, OP.SEQ_BEGIN, image.head);
    for (const chunk of image.chunks) {
      this.check(id);
      await send(b, OP.SEQ_WRITE, chunk);
    }
  }
  async calibrate(b, commit, sweep = false) {
    if (sweep && (!b.resonance || b.sync?.mode)) throw Error('RES_START: PA9 → 0');
    const data = commit ? encodeTrims(b.draft) : undefined;
    const id = ++this.epoch;
    await this.idle(b, id);
    this.check(id);
    await send(b, OP.MEDIUM, medium(b));
    this.check(id);
    const generation = b.status.generation;
    await send(b, sweep ? OP.RES_START : commit ? OP.CAL_COMMIT : OP.CAL_START, data);
    this.check(id);
    if (!sweep) b.cal = null;
    b.job = { generation, sweep };
  }
  async run(s, path, hot = false) {
    if (this.busy) return;
    const boards = participants(this.boards, s).filter((b) => b.enabled && b.link);
    if (!boards.length) throw Error('USB');
    if (!sameCarrier(boards)) throw Error('Carrier mismatch / 多板载波频率不同');
    if (s.mode === 'tweezers') {
      if (this.running || hot || boards.length !== 1 || s.layout !== 'up') throw Error('Catch: face up');
      const driver = new DynamicTweezersDriver(this, s, boards[0]);
      this.tweezers = driver;
      return driver.start();
    }
    if (hot && this.active.some((b) => b.armed)) throw Error('WAIT_SYNC');
    const seq = s.engine.endsWith('Seq'),
      env = s.engine === 'env';
    if (s.wait && ((!seq && !env) || boards.some((b) => b.sync?.mode)))
      throw Error('WAIT_SYNC → PA9 0 + SEQ / ENV');
    const loc = sample(path, s, 0);
    const first = env ? { ...loc, amp: 128 } : loc;
    const solved = new Map();
    const jointAt = (i, n) => {
      if (!s.iterations || boards.length < 2) return null;
      if (!solved.has(i)) solved.set(i, jointFocus(s, boards, n));
      return solved.get(i);
    };
    const joint = seq ? null : jointFocus(s, boards, first);
    const programs = boards.map((b) =>
      seq
        ? compileSequence(s, b, path, hot ? b.liveBytes : 0, jointAt)
        : drive(s, b, first, 0, false, false, joint),
    );
    if (env && s.signal === 'file' && !this.audio.samples) throw Error('Audio file ?');
    if (hot && (boards.length !== this.active.length || boards.some((b) => !this.active.includes(b))))
      throw Error('SEQ_PLAY: USB');
    const id = ++this.epoch;
    this.busy = true;
    this.active = boards;
    this.running = false;
    this.change();
    const command = (b, ...args) => {
      this.check(id);
      return send(b, ...args);
    };
    try {
      if (env) {
        this.audio.reset(s.seek);
        if (s.signal === 'mic') {
          await this.audio.microphone();
          if (id !== this.epoch) this.audio.close();
          this.check(id);
        }
      }
      await Promise.all(
        boards.map(async (b, i) => {
          if (!hot) await this.idle(b, id);
          if (b.status?.generation !== b.profile.generation) throw Error('CAL: retry');
          await command(b, OP.MEDIUM, medium(b));
          await command(b, OP.GUARD, guard(b));
          const p = programs[i];
          if (seq) {
            await this.stage(b, id, p);
            if (s.engine === 'spaceSeq') await command(b, OP.SEQ_TRANSFORM, transform(b, s));
          } else if (env) {
            b.lastLight = null;
            const header = join(
              u32(integer(s.input, 1000, 192000)),
              u16(Math.floor(envelopeRate(b, s))),
              u16(integer(s.prebuffer, 32, 32768)),
            );
            await command(b, OP.ENV_BEGIN, join(header, p));
          }
        }),
      );
      const feed = async (count) => {
        for (let i = 0; i < count; i += 1088) {
          const buf = this.audio.render(s, Math.min(count - i, 1088));
          await Promise.all(boards.map((b) => command(b, OP.ENV_FEED, buf)));
        }
      };
      if (env) await feed(s.prebuffer);
      if (s.wait) await Promise.all(boards.map((b) => command(b, OP.SYNC_GET)));
      if (s.withMic) await Promise.all(boards.map((b) => this.armMic(b, s, id)));
      else if (hot) await Promise.all(boards.filter((b) => b.cap?.epoch != null).map((b) => this.stopMic(b)));
      await Promise.all(
        boards.map(async (b, i) => {
          if (seq || env) {
            await command(b, seq ? OP.SEQ_PLAY : OP.ENV_PLAY, undefined, s.wait ? WAIT_SYNC : 0);
            this.check(id);
            b.armed = s.wait;
            if (seq) {
              b.liveBytes = programs[i].size;
              b.sentRate = rate(s);
              if (!s.wait) await command(b, OP.SEQ_RATE, rate(s));
              else b.pendingRate = rate(s);
            }
          } else await command(b, OP.DIRECT, programs[i]);
        }),
      );
      this.check(id);
      this.running = true;
      this.busy = false;
      this.engine = s.engine;
      this.period = seq
        ? (Math.max(1, programs[0].size / [168, 84, 16][programs[0].head[0]] - Number(s.hold)) * s.stepUs) / 1e6
        : 0;
      this.change();
      if (env) this.pump(id, boards, s, feed).catch((e) => this.fail(id, e));
      if (s.withMic && !s.continuous)
        for (const b of boards) this.watchGates(b, s, id).catch((e) => this.fail(id, e));
    } catch (e) {
      this.fail(id, e);
    }
  }
  fail(id, e) {
    if (id !== this.epoch) return;
    this.stop(true).catch(this.error);
    this.error(e);
  }
  async pump(id, boards, s, feed) {
    while (id === this.epoch) {
      const metrics = await Promise.all(boards.map((b) => send(b, OP.ENV_STATUS)));
      this.check(id);
      boards.forEach((b, i) => {
        b.env = metrics[i];
      });
      const max = Math.max(...metrics.map((m) => m.buffered));
      const deficit = Math.max(s.prebuffer, Math.ceil(s.input * 0.028)) - max;
      if (deficit > 0) await feed(deficit);
      await sleep(5);
    }
  }
  async live(s, n, t, update = false) {
    if (this.tweezers || !this.running || this.engine !== s.engine) return;
    if (this.writing) {
      if (update) this.next = [s, n, t, update];
      return;
    }
    const id = this.epoch;
    this.writing = true;
    try {
      const steering = this.engine === 'env',
        next = steering ? { ...n, amp: 128 } : n;
      const joint = this.engine.endsWith('Seq') ? null : jointFocus(s, this.active, next);
      await Promise.all(
        this.active.map(async (b) => {
          if (b.armed) return;
          if (this.engine.endsWith('Seq')) {
            if (update && this.engine === 'spaceSeq') await send(b, OP.SEQ_TRANSFORM, transform(b, s), NO_ACK);
            const nextRate = rate(s);
            if (update && String(b.sentRate) !== String(nextRate)) {
              this.check(id);
              await send(b, OP.SEQ_RATE, nextRate, NO_ACK);
              b.sentRate = nextRate;
            }
          } else {
            await send(b, OP.DIRECT, drive(s, b, next, t, steering, true, joint), NO_ACK);
            if (steering) {
              const rgb = lighting(b, s, n);
              this.check(id);
              if (String(b.lastLight) !== String(rgb)) {
                await send(b, OP.RGB, bytes(...rgb), NO_ACK);
                b.lastLight = rgb;
              }
            }
          }
        }),
      );
    } catch (e) {
      this.fail(id, e);
    } finally {
      this.writing = false;
      const next = this.next;
      this.next = null;
      if (next && id === this.epoch) void this.live(...next);
    }
  }
  async stopMic(b) {
    if (b.cap) b.cap.epoch = null;
    b.lastGates = null;
    b.waitCapture = null;
    if (!this.active.includes(b)) b.armed = false;
    await send(b, OP.MIC_STOP);
  }
  async armMic(b, s, id) {
    this.check(id);
    b.cap = new Capture(s, b.profile.carrier);
    b.cap.epoch = id;
    await send(b, OP.MIC_START, sense(s), s.wait ? WAIT_SYNC : 0);
    this.check(id);
    b.armed = s.wait;
    b.waitCapture = s.wait ? b.cap : null;
  }
  async watchGates(b, s, id) {
    for (;;) {
      const capture = b.cap;
      await this.readGates(b, capture, id);
      if (capture.epoch !== id || b.cap !== capture) return;
      if (s.wait || !['z', 'xyz', 'gain', 'cutoff'].includes(s.feedback)) return;
      // Keep the last completed snapshot visible while the next cycle is in flight.
      b.lastGates = b.cap;
      await sleep(50);
      this.check(id);
      if (!s.withMic || s.continuous || capture.epoch !== id || b.lastGates !== capture || b.cap !== capture)
        return;
      await this.armMic(b, s, id);
    }
  }
  async readGates(b, c, id, deadline = Infinity) {
    for (;;) {
      this.check(id);
      if (b.cap !== c || c.epoch !== id) return;
      try {
        // CDC dispatches requests in order. Queue the timestamp behind the
        // read, without another host round-trip on the scan's critical path.
        const read = send(b, OP.MIC_READ, bytes(0, c.config.count));
        if (!Number.isFinite(deadline)) {
          await read;
          this.check(id);
          if (c.epoch !== id || b.cap !== c) return;
        }
        const [data, origin] = await Promise.all([read, send(b, OP.MIC_ORIGIN)]);
        this.check(id);
        if (c.epoch !== id || b.cap !== c) return;
        if (data.length !== c.config.count * (c.config.baseband ? 8 : 16)) throw Error('MIC_READ: bytes');
        c.origin = origin;
        c.rows = unpack(data, c.config.baseband);
        return c;
      } catch (e) {
        if (c.epoch !== id || b.cap !== c) return;
        if (e.code !== 5 || performance.now() >= deadline) throw e;
        await sleep(Number.isFinite(deadline) ? 2 : 12);
      }
    }
  }
  async ping(b, s, id, directFrame, prepare) {
    await this.armMic(b, s, id);
    this.check(id);
    const cap = b.cap;
    const due = performance.now() + (s.start + (s.count - 1) * s.step + s.width) * 1000 / b.profile.carrier;
    if (directFrame) await send(b, OP.DIRECT, directFrame);
    else await send(b, OP.SEQ_PLAY);
    this.check(id);
    if (prepare) await prepare();
    // The timer only reduces USB polling. MIC_READ determines readiness.
    const remaining = due - performance.now();
    if (remaining > 0) await sleep(remaining);
    if (!await this.readGates(b, cap, id, due + 500)) throw new DOMException('Cancelled', 'AbortError');
    return cap;
  }
  async listen(b, plan, output) {
    const id = ++this.epoch;
    this.active = [b];
    const command = (...args) => { this.check(id); return send(b, ...args); };
    const { frame, gates, shots, carrier } = plan;
    await this.idle(b, id);
    const { generation, missed } = b.status;
    if (generation !== b.profile.generation || !b.status.locked || b.status.faults) throw Error('CAL / LOCK / FAULT');
    await command(OP.GUARD, guard(b));
    const verify = async (mode) => {
      const status = await command(OP.STATUS);
      this.check(id);
      b.status = status;
      if (status.mode !== mode || !status.locked || status.faults || status.generation !== generation ||
          status.link & 32 || status.missed !== missed) throw Error('TX / CAL / RX');
    };
    const scans = [], images = [0, 128].map((p) => burst(b, gates, frame(p)));
    for (let k = 0; k < shots; k++) {
      await this.stage(b, id, images[polarity(k) < 0 ? 1 : 0]);
      const cap = await this.ping(b, gates, id);
      await verify(2);
      scans.push(cap.rows);
      plan.done = k + 1;
    }
    const ref = plan.ref = echoReference(plan, scans);
    await this.idle(b, id);
    this.check(id);
    if (!ref.locked) return;
    const dsp = plan.dsp = new Vibrometer(carrier, ref.weights, output);
    // Hot-replace the same finite frame only while RX and TX are healthy.
    // The MCU fades out independently if the browser or USB disappears.
    const image = sequence({ hz: 10, stepUs: 5000000, loops: 1, interpolation: 0 },
      0, [], [frame(ref.offset)], 1, b.profile.arena);
    await this.armMic(b, { start: 0, step: 4, width: 4, count: 1, continuous: true, baseband: false }, id);
    this.check(id);
    const cap = b.cap;
    cap.consume = (row) => dsp.push(row);
    let last = 0;
    const checkStream = async (mode) => {
      await sleep(150);
      await verify(mode);
      if (b.status.sense !== 0x81 || (mode && !(b.status.link & 2))) throw Error('TX / I/Q');
      if (b.cap !== cap || cap.broken || cap.total === last) throw Error('I/Q USB');
      last = cap.total;
    };
    while (dsp.learned < 24) await checkStream(0);
    const renew = async () => {
      await this.stage(b, id, image);
      await command(OP.SEQ_PLAY);
      return performance.now() + 2000;
    };
    cap.consume = () => {};
    let next = await renew();
    await checkStream(2);
    this.check(id);
    dsp.start();
    cap.consume = (row) => dsp.push(row);
    for (;;) {
      await checkStream(2);
      if (performance.now() >= next) next = await renew();
    }
  }
  async depth(b, plan, update) {
    const id = ++this.epoch;
    await this.idle(b, id);
    this.check(id);
    const { generation, missed } = b.status;
    if (generation !== b.profile.generation) throw Error('CAL');
    await configure(b);
    const state = plan.bands.map(({ gates, frames }) => ({
      images: frames.map((frame) => burst(b, gates, frame)), rows: [], origins: [], delivered: 0,
    }));
    await this.stage(b, id, state[0].images[0]);
    const url = new URL('./aperture.mjs', import.meta.url);
    url.search = new URL(import.meta.url).search;
    const worker = new Worker(url, { type: 'module' });
    let pending = false, preferred = 0, fault;
    // One slower long-range shot after each four short shots. Keep one
    // latest snapshot per band, never queue outdated windows in the worker.
    const dispatch = () => {
      if (pending || id !== this.epoch) return;
      const band = state[preferred].ready ? preferred : 1 - preferred;
      const s = state[band];
      if (!s.ready) return;
      preferred = 1 - band;
      s.ready = false;
      pending = true;
      worker.postMessage({ band, rows: s.rows, origins: s.origins, origin: s.origin });
    };
    try {
      worker.onerror = (e) => { fault = Error(e.message || '3D Worker'); };
      worker.onmessage = ({ data }) => {
        if (id !== this.epoch) return;
        pending = false;
        const band = plan.bands[data.band], s = state[data.band], now = performance.now();
        if (!s.delivered) s.start = now;
        else if (now > s.start) band.fps = 1000 * s.delivered / (now - s.start);
        s.delivered++;
        band.points = data.points;
        band.channels = data.channels;
        update();
        dispatch();
      };
      worker.postMessage({ plan });
      let index = 0;
      for (;;) {
        this.check(id);
        if (fault) throw fault;
        const band = plan.bands[index], s = state[index];
        const i = band.shots % s.images.length;
        const nextBand = (plan.shots + 2) % 5 === 0 ? 1 : 0;
        const images = state[nextBand].images;
        const next = images[(plan.bands[nextBand].shots + Number(index === nextBand)) % images.length];
        const cap = await this.ping(b, band.gates, id, null, async () => {
          // v8 stages in an independent bank. Acknowledge staging and
          // verify sequencer/calibration state before another MIC_START.
          const [, , status] = await Promise.all([
            send(b, OP.SEQ_BEGIN, next.head), send(b, OP.SEQ_WRITE, next.chunks[0]), send(b, OP.STATUS),
          ]);
          this.check(id);
          b.status = status;
          if (status.mode !== 2 || status.generation !== generation || status.link & 32 || status.missed !== missed)
            throw Error('SEQ / CAL / RX');
        });
        this.check(id);
        if (fault) throw fault;
        s.rows[i] = cap.rows;
        s.origins[i] = s.origin = cap.origin;
        plan.shots++;
        band.shots++;
        if (!i) {
          const now = performance.now();
          if (s.last) band.seconds = (now - s.last) / 1000;
          s.last = now;
        }
        if (s.rows.length === s.images.length) {
          s.ready = true;
          dispatch();
        } else if (index === 0) update();
        index = nextBand;
      }
    } finally {
      worker.terminate();
    }
  }
  async measure(b, s, channel, id = this.epoch) {
    if (s.continuous || s.wait) {
      if (s.wait) {
        this.check(id);
        await send(b, OP.SYNC_GET);
      }
      await this.armMic(b, s, id);
      if (!s.continuous) await this.readGates(b, b.cap, id);
      return;
    }
    const sum = [],
      pairs = s.differential ? 2 : 1;
    const frame = rawFrame(
      { ...s, mode: 'sonar', beam: s.probe === 'focus' ? 'focus' : 'plane' },
      b,
      { p: s.center, amp: s.level },
      0,
    );
    for (let i = 0; i < s.averages * pairs; i++) {
      const reverse = s.differential && i % 2;
      const data = frame.map(([p, l], j) => [
        phase(p + (reverse ? 128 : 0)),
        s.probe === 'single' && channel !== j ? 0 : l,
      ]);
      let cap;
      try {
        if (s.pulse) await this.stage(b, id, burst(b, s, data.map(([p, v]) => [p, Math.round((v * s.gain) / 255)])));
        cap = await this.ping(b, s, id, s.pulse ? null : direct(0, data, options(s), s.gain, [0, 0, 0]));
      } finally {
        if (id === this.epoch && b.link) await this.idle(b, id);
      }
      cap.rows.forEach((row, j) => {
        sum[j] = row.map((x, k) => (sum[j]?.[k] ?? 0) + (reverse ? -x : x) / (s.averages * pairs));
      });
    }
    this.check(id);
    b.cap.rows = sum;
    if (s.probe === 'single' && s.pulse) b.cap.tx = b.profile.coordinates[channel];
    return analyze(b.cap, b.speed, s.fft);
  }
}

// v8 runs the fast loop. Only the single writer below advances motion; a
// delayed PLAY ack stalls the clock, never a queue of obsolete coordinates.
export class DynamicTweezersDriver {
  constructor(session, s, b) {
    this.motion = new TrapMotion(s);
    Object.assign(this, { session, b, s, id: ++session.epoch, stage: 'catch', master: 80 });
  }
  close() {
    clearInterval(this.timer);
  }
  async command(...args) {
    this.session.check(this.id);
    await send(this.b, ...args);
    this.session.check(this.id);
  }
  async gain(master) {
    const brightness = this.b.brightness;
    master = trapMaster(master);
    if (this.master === master && this.brightness === brightness) return;
    await this.command(OP.GUARD, guard({ steps: 16, brightness, master }));
    Object.assign(this, { master, brightness });
  }
  async play(image, hot) {
    const flags = hot ? NO_ACK : 0;
    await this.command(OP.SEQ_BEGIN, image.head, flags);
    for (const chunk of image.chunks) await this.command(OP.SEQ_WRITE, chunk, flags);
    await this.command(OP.SEQ_PLAY, undefined, 0);
    this.b.liveBytes = image.size;
  }
  async update(hot = true) {
    const { motion, b, s } = this, { p, rgb } = motion.location;
    const mode = this.stage === 'catch' ? 'catch' : trapMode(s.trap, p);
    const key = [mode, s.hz, b.profile.generation, ...p].join();
    if (key !== this.key) {
      if (!b.trims.channels.some((c) => c.enabled && c.gain)) throw Error('0 TX');
      const cycle = dynamicTrapFrames(mode, b, p);
      await this.play(microSequence(b, s.hz, cycle, b.liveBytes), hot);
      this.key = key;
      this.mode = mode;
    }
    if (String(rgb) !== String(this.rgb)) {
      await this.command(OP.RGB, bytes(...rgb), NO_ACK);
      this.rgb = rgb;
    }
  }
  async start() {
    const { session, b, id } = this;
    Object.assign(session, { busy: true, active: [b], engine: 'phaseSeq', period: 0 });
    session.change();
    try {
      await session.idle(b, id);
      await this.command(OP.MEDIUM, medium(b));
      if (b.status.faults) throw Error(`FAULT ${b.status.faults}`);
      await this.gain(80);
      await this.update(false);
      session.check(id);
      this.last = performance.now();
      this.timer = setInterval(() => void this.tick(), 12);
      Object.assign(session, { busy: false, running: true });
      session.change();
    } catch (e) {
      session.fail(id, e);
    }
  }
  lock() {
    if (this.stage !== 'catch' || !this.session.running) return;
    this.lockRequested = true;
  }
  async tighten() {
    this.lockRequested = false;
    this.stage = 'lock';
    this.session.change();
    await this.update();
    const start = performance.now(), target = trapMaster(this.s.workMaster);
    for (let i = 1; i <= 6; i++) {
      await sleep(Math.max(0, start + 50 * i - performance.now()));
      this.session.check(this.id);
      await this.gain(80 + (target - 80) * i / 6);
    }
    this.stage = 'track';
    this.session.change();
  }
  follow(route = null) {
    if (this.stage === 'track') this.pending = { route };
  }
  get location() {
    if (!this.resident) return this.motion.location;
    return { amp: 128, ...this.onboardAt(performance.now()) };
  }
  onboardAt(now) {
    const { start, period } = this.resident, route = this.motion.route;
    return route.at(Math.max(0, now - start) / 1000 / period * route.duration);
  }
  async tick(now = performance.now()) {
    if (this.inFlight || this.session.epoch !== this.id) return;
    this.inFlight = true;
    const { s, motion, b } = this, dt = (now - this.last) / 1000;
    this.last = now;
    try {
      if (this.lockRequested) return await this.tighten();
      if (this.stage === 'track') await this.gain(s.workMaster);
      if (this.pending) {
        if (this.resident) {
          // PHASE has no segment readback. Estimate the exit position and
          // tangent from PLAY acknowledgement, rather than jumping to home.
          const time = performance.now();
          motion.p = this.onboardAt(time).p;
          const prev = this.onboardAt(time - 1).p;
          motion.v = motion.p.map((x, i) => (x - prev[i]) * 1000);
          this.resident = this.key = null;
        }
        motion.follow(this.pending.route);
        this.pending = null;
        this.upload = s.resident && motion.route && compileDynamicSequence(s, b, motion.route, b.liveBytes);
        this.session.change();
      }
      if (this.resident) return;
      if (this.stage === 'track') motion.advance(dt);
      await this.update();
      if (this.upload && motion.node && !this.pending) {
        const { image, period } = this.upload;
        this.upload = null;
        await this.play(image, false);
        this.resident = { period, start: performance.now() };
        this.session.change();
      }
    } catch (e) {
      this.session.fail(this.id, e);
    } finally {
      this.inFlight = false;
    }
  }
}
