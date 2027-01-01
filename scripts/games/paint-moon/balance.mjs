// An event-driven planning estimate, not a second economy. Compare payback
// times at each purchase, ignoring golden stars and human reaction time.
import { MAX_LEVEL, goal, power, price, rate } from '../../../public/games/paint-moon/rules.mjs';

function plan(round, taps) {
  const s = { round, levels: [0, 0, 0, 0, 0] };
  let budget = 0, remaining = goal(s), time = 0;
  while (remaining > 0) {
    const speed = rate(s) + power(s, 0) * taps;
    const options = s.levels.flatMap((n, i) => {
      if (n >= MAX_LEVEL) return [];
      const due = price(i, n);
      const wait = Math.max(0, due - budget) / speed;
      const gain = (power(s, i, n + 1) - power(s, i)) * (i === 0 ? taps : 1);
      return [{ i, due, wait, score: wait + due / gain }];
    }).sort((a, b) => a.score - b.score);
    if (!options.length || options[0].score >= remaining / speed) return time + remaining / speed;
    const { i, due, wait } = options[0];
    time += wait;
    remaining -= speed * wait;
    budget += speed * wait - due;
    s.levels[i]++;
  }
  return time;
}

for (const taps of [0.2, 2, 1000 / 240]) {
  const times = Array.from({ length: 18 }, (_, i) => plan(i, taps));
  const hours = count => (times.slice(0, count).reduce((a, b) => a + b) / 3600).toFixed(2);
  console.log(`${taps.toFixed(2)} strokes/s: first ${(times[0] / 60).toFixed(1)} min, ten ${hours(10)} h, collection ${hours(18)} h`);
}
