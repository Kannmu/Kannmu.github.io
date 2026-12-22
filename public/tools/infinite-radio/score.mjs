// A deterministic rehearsal score. Only this iterator knows how notes are made.
// Time is absolute from the first attack; one iterator lives for a whole take.
import { hashSeedCodePoints, mixUint32 } from '../../games/shared/world-hash.mjs';

// Root relative to tonic, third, fifth, seventh, ninth. Four eight-bar forms.
const I = [0, 4, 7, 11, 14], ii = [2, 3, 7, 10, 14], V = [7, 4, 7, 10, 14];
const vi = [9, 3, 7, 10, 14], IV = [5, 4, 7, 11, 14], iii = [4, 3, 7, 10, 14];
const VI = [9, 4, 7, 10, 13], iv = [5, 3, 7, 9, 14], II = [2, 4, 7, 10, 14];
const forms = [
  [I, vi, ii, V, iii, VI, ii, V], [I, I, IV, iv, iii, vi, ii, V],
  [IV, iv, I, VI, ii, V, I, I], [vi, II, ii, V, I, VI, ii, V],
];
const fold = (n, floor) => floor + ((n - floor) % 12 + 12) % 12;
const toneOrder = (a, b) => a.seconds - b.seconds || a.voice - b.voice || a.pitch - b.pitch;
// Match the stream's 5 ms timebase and its logarithmic long-note words.
function hold(seconds) {
  const ticks = Math.max(1, Math.round(seconds*200));
  if (ticks <= 128) return ticks/200;
  const index = Math.round(127*Math.log(ticks/129)/Math.log(12000/129));
  return Math.round(129*(12000/129)**(index/127))/200;
}

export function* openStream(seed) {
  let word = hashSeedCodePoints(seed);
  const random = () => mixUint32(word = (word + 0x9e3779b9) >>> 0) / 4294967296;
  const pick = array => array[Math.floor(random() * array.length)];
  const tonic = pick([0, 2, 3, 5, 7, 8, 10]);
  const beat = 60 / (78 + Math.floor(random() * 26));
  const swing = .576 + random() * .072;
  let form, motif, melody = 68, solo;
  for (let bar = 0; ; bar++) {
    const index = bar % 8;
    if (!index) {
      form = pick(forms);
      solo = bar ? pick([2, 3, 4, 6, 6]) : 6;
      motif = Array.from({ length: 5 }, () => Math.floor(random() * 5));
    }
    const chord = form[index];
    const root = tonic + chord[0];
    const tones = [0, ...chord.slice(1)].map(n => root + n);
    const events = [];
    function note(voice, pitch, pulse, length, level) {
      const seconds = Math.round(((bar*4 + pulse)*beat)*200)/200;
      const velocity = 2 + 4*Math.round((level + random()*8 - 6)/4);
      const duration = hold(length*beat);
      events.push({ seconds, voice, pitch, velocity, duration });
    }
    // Brush-like soft snare, ride skip beats, closing pedal and a turn every eight bars.
    for (let j = 0; j < 4; j++) {
      const off = j % 2;
      note(0, !index && !j ? 49 : 51, j, .91, off ? 52 : 42);
      if (off) {
        note(0, 44, j, .25, 47);
        if (random() < .74) note(0, 51, j+swing, .32, 33);
        if (random() < .65) note(0, 37, j+.023, .16, 43);
      } else if (!j || random() < .52) note(0, 36, j, .48, 48);
    }
    if (index === 7) [38, 48, 45, 41].forEach((p, i) => note(0, p, 3+i*.25, .45, 34+5*i));

    const low = fold(root, 30);
    note(1, low, 0, .91, 83);
    note(1, fold(pick(tones.slice(1, 4)), 33), 1, .84, 70);
    note(1, fold(root+7, 31), 2, .91, 77);
    const next = index === 7 ? tonic : tonic + form[index+1][0];
    note(1, fold(next + pick([-1, 1, -1, 7]), 32), 3, .81, 69);

    // Close voicings keep common tones in register. Trade the answering phrase
    // between guitar and Rhodes instead of doubling every chord on all parts.
    const comp = solo === 3 ? 4 : 3;
    const harmony = tones.slice(1).map(n => fold(n, 53)).sort((a, b) => a-b);
    for (const [i, pitch] of harmony.entries()) {
      note(comp, pitch, i*.013, 1.27+random()*.66, 62-i*2);
      if (i !== 1) note(comp, pitch, 2+swing+i*.011, .66, 53);
    }
    if (solo !== 2 && (index % 2 === 0 || random() < .53)) {
      for (const n of [tones[1], tones[3]]) {
        note(2, fold(n, 52), 1+swing, .46, 58);
        note(2, fold(n, 52), 3+swing, .28, 48);
      }
    }
    if (solo !== 4 && comp !== 4 && (index % 2 || !bar)) {
      [tones[1], tones[4]].forEach((p, i) => note(4, fold(p, 63), 2+i*swing, 1.2, 50));
    }
    if (index < 3 || index === 6) note(5, fold(tones[3], 46), .09, 3.55, 39);
    const rhythm = index % 2 ? pick([[0, swing, 1, 2+swing], [swing, 1, 1+swing, 2], [0, 2]])
      : pick([[swing, 1, 2, 2+swing, 3], [0, 1+swing, 2, 3], [1, 1+swing, 2, 3+swing]]);
    for (let i = 0; i < rhythm.length; i++) {
      const degree = index % 2 ? pick([0, 1, 2, 3, 4]) : motif[i];
      const floor = Math.max(57, Math.min(64, melody-5));
      melody = fold(tones[degree], floor);
      note(solo, melody, rhythm[i]+.024, ((rhythm[i+1] ?? 3.98)-rhythm[i])*.89, 62+random()*11);
    }
    yield* events.sort(toneOrder);
  }
}
