import { clamp } from './core.mjs';

function rumble(pad, duration, strong, weak) {
  const actuator = pad.vibrationActuator ?? pad.hapticActuators?.[0];
  if (!actuator) return null;
  const pulse = () => Promise.resolve(actuator.pulse?.(Math.max(strong, weak), duration)).catch(() => {});
  try {
    const effects = actuator.effects;
    if (actuator.playEffect && (!effects?.length || effects.includes('dual-rumble'))) {
      Promise.resolve(actuator.playEffect('dual-rumble', { duration, startDelay: 0, strongMagnitude: strong, weakMagnitude: weak })).catch(pulse).catch(() => {});
    } else if (actuator.playEffect && effects.includes('trigger-rumble')) {
      Promise.resolve(actuator.playEffect('trigger-rumble', { duration, startDelay: 0, leftTrigger: weak, rightTrigger: weak })).catch(pulse).catch(() => {});
    } else {
      pulse();
    }
    return actuator;
  } catch { return null; }
}

export function feedbackDevice(prefs, view) {
  const { navigator, document } = view;
  const Audio = view.AudioContext || view.webkitAudioContext;
  let audio, noise, pendingSound, activeActuator, buzzingPhone = false, pendingPhone;
  let nextSound = 0, nextPhone = 0, nextPad = 0;

  function vibrate(pattern) {
    try { buzzingPhone = navigator.vibrate(pattern); } catch { /* No accessible vibration motor. */ }
  }

  function flushSound() {
    if (!pendingSound || !noise || audio.state !== 'running') return;
    const queued = pendingSound;
    pendingSound = null;
    const now = view.performance.now();
    if (prefs.sound && !document.hidden && now - queued.at < 280) {
      nextSound = now + 23;
      sound(queued.speed, queued.strength, queued.landing, queued.accent);
    }
  }

  function unlock(fromGesture = false) {
    if (pendingPhone && navigator.userActivation?.hasBeenActive && prefs.haptic && !document.hidden) {
      if (view.performance.now() - pendingPhone.time < 140) vibrate(pendingPhone.duration);
      pendingPhone = null;
    }
    if (!prefs.sound || !Audio || (!fromGesture && navigator.userActivation?.hasBeenActive === false)) return;
    try {
      audio ??= new Audio();
      if (audio.state !== 'running') audio.resume().then(flushSound).catch(() => {});
      if (!noise) {
        noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * .105), audio.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      flushSound();
    } catch { /* Hardware feedback is optional to the interaction. */ }
  }

  function sound(speed, strength, landing, accent) {
    if (!prefs.sound || !noise || audio.state !== 'running') return;
    const time = audio.currentTime;
    const strike = audio.createBufferSource();
    strike.buffer = noise;
    function resonance(frequency, q, volume, duration) {
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = q;
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
      strike.connect(filter).connect(gain).connect(audio.destination);
    }
    resonance(landing ? 1750 : 2200 + Math.abs(speed) * 26, 1.2, strength * .36, landing ? .038 : .022);
    resonance(landing ? 380 : accent ? 560 : 820, 2.4, strength * .52, landing ? .092 : .047);
    strike.start(time);
    strike.stop(time + (landing ? .095 : .05));
  }

  function tick({ speed = 0, count = 1, accent = false, landing = false, pad = null }) {
    if (document.hidden) return;
    const now = view.performance.now();
    const density = clamp(Math.abs(speed) / 48 + (count - 1) * .11, 0, 1);
    const strength = landing ? .94 : (accent ? .65 : .31) + .23 * density;
    if (prefs.sound && Audio) {
      if (noise && audio.state === 'running') {
        flushSound();
        if (landing || now >= nextSound) {
          nextSound = now + 23;
          sound(speed, strength, landing, accent);
        }
      } else if (landing || !pendingSound?.landing || now - pendingSound.at >= 280) {
        // Keep a single fresh strike for the first touch, not a backlog of clicks.
        pendingSound = { at: now, speed, strength, landing, accent };
      }
    }
    if (!prefs.haptic) return;
    if (pad) {
      if (landing || now >= nextPad) {
        const duration = landing ? 90 : accent ? 37 : 23;
        nextPad = now + duration + 12;
        activeActuator = rumble(pad, duration, landing ? .86 : strength * .66, landing ? .96 : strength);
      }
      return;
    }
    if (typeof navigator.vibrate !== 'function' || (!landing && now < nextPhone)) return;
    const duration = Math.round((accent ? 23 : 13) + 8 * density);
    nextPhone = now + (landing ? 87 : duration + 18);
    if (navigator.userActivation?.hasBeenActive === false) {
      // The first touch may activate the page only on release.
      pendingPhone = { time: now, duration };
      return;
    }
    vibrate(landing ? [27, 15, 40] : duration);
  }

  function stop() {
    pendingSound = pendingPhone = null;
    if (buzzingPhone) vibrate(0);
    buzzingPhone = false;
    try { Promise.resolve(activeActuator?.reset?.()).catch(() => {}); } catch { /* Already disconnected. */ }
    activeActuator = null;
  }

  return { unlock, tick, stop, soundSupported: !!Audio };
}
