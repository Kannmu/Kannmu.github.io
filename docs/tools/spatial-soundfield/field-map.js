// An energy map, in the same coordinates as the draggable buttons. The canvas
// is decorative; all controls and sound names remain in the regular DOM.
export function createLiveMap(canvas, plane) {
  const context = canvas.getContext('2d');
  const signals = new Map();
  const pulses = [];
  let layout, lastTime = 0;

  function resize() {
    if (!context) return;
    const bounds = canvas.getBoundingClientRect();
    const board = plane.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 1.5) * .67;
    canvas.width = Math.max(1, Math.round(bounds.width * ratio));
    canvas.height = Math.max(1, Math.round(bounds.height * ratio));
    layout = {
      x: (board.left + board.width / 2 - bounds.left) * ratio,
      y: (board.top + board.height / 2 - bounds.top) * ratio,
      scale: board.width * .47 * ratio,
    };
  }

  function glow(x, y, radius, hue, level) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `hsl(${hue} 70% 51% / ${level})`);
    gradient.addColorStop(.42, `hsl(${hue} 60% 53% / ${level * .5})`);
    gradient.addColorStop(1, `hsl(${hue} 62% 55% / 0)`);
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }

  function draw(time, sources, masterLevel) {
    if (!context || !layout?.scale) return;
    const dt = lastTime ? Math.min(150, Math.max(0, time - lastTime)) : 48;
    lastTime = time;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const previousIds = new Set(signals.keys());
    for (const { meter, track, hue } of sources) {
      if (!meter) continue;
      const { uid, rms, bands, x, y } = meter;
      previousIds.delete(uid);
      const signal = signals.get(uid) ?? { level: 0, pulseTime: -Infinity };
      const listeningRms = Math.max(0, rms || 0) * masterLevel;
      // Compress the visual range so a soft rain bed stays visible alongside speech peaks.
      const strength = Math.min(1, Math.log1p(1350 * listeningRms) / Math.log(100));
      const previous = signal.level;
      signal.level += (strength - signal.level) * (1 - Math.exp(-dt / (strength > signal.level ? 100 : 360)));
      signals.set(uid, signal);
      if (signal.level < .007 || !Number.isFinite(x) || !Number.isFinite(y)) continue;
      const low = (bands?.low || 0) / Math.max(.0001, (bands?.low || 0) + (bands?.mid || 0) + (bands?.high || 0));
      const radius = layout.scale * (.27 + .65 * (track?.spread ?? .2) + .25 * low + .24 * signal.level);
      const px = layout.x + layout.scale * x;
      const py = layout.y - layout.scale * y;
      glow(px, py, radius, hue, Math.min(.50, signal.level * .60));
      if (strength > .13 && signal.level - previous > .026 && time - signal.pulseTime > 620 && pulses.length < 32) {
        signal.pulseTime = time;
        pulses.push({ uid, x, y, hue, time, strength, spread: track?.spread ?? .2 });
      }
    }
    previousIds.forEach((id) => signals.delete(id));
    for (let i = pulses.length - 1; i >= 0; i--) {
      const pulse = pulses[i];
      const age = (time - pulse.time) / 1050;
      if (age >= 1 || !signals.has(pulse.uid) || !masterLevel) {
        pulses.splice(i, 1);
        continue;
      }
      context.beginPath();
      context.arc(layout.x + pulse.x * layout.scale, layout.y - pulse.y * layout.scale,
        layout.scale * (.10 + age * (.69 + pulse.spread * .27)), 0, Math.PI * 2);
      const opacity = .26 * pulse.strength * (1 - age) ** 1.7;
      context.strokeStyle = `hsl(${pulse.hue} 64% 59% / ${opacity})`;
      context.lineWidth = 1.25;
      context.stroke();
    }
  }

  function clear() {
    lastTime = 0;
    signals.clear();
    pulses.length = 0;
    context?.clearRect(0, 0, canvas.width, canvas.height);
  }

  return { resize, draw, clear };
}
