// A passive, wet-only Web Audio feedback network. All times are seconds.
// Every path is fixed for its lifetime: changing rooms cannot pitch-bend a
// sound still in flight. Feed input, route output and dispose after decay.
export function diffuseTail(ctx, delays, low, high) {
  if (delays.length < 4 || ![low, high, ...delays].every((v) => v > 0 && Number.isFinite(v))) {
    throw RangeError('Expected positive low/high RT60 and at least four propagation times');
  }
  const input = ctx.createGain(),
    output = ctx.createChannelMerger(2);
  input.channelCount = 1;
  input.channelCountMode = 'explicit';
  input.gain.value = 1 / Math.sqrt(delays.length);
  // Householder scattering: each line receives its own return minus twice
  // the mean. This preserves energy before wall and air absorption.
  const scatter = ctx.createGain();
  scatter.gain.value = -2 / delays.length;
  const lines = delays.map((time, i) => {
    const t = Math.max(128 / ctx.sampleRate, time);
    const delay = ctx.createDelay(t + 0.01);
    delay.delayTime.value = t;
    // Shelving loss. At DC and Nyquist the loop gains are
    // exactly 10^(-3 t / RT60), independent of the path length.
    const attenuation = ctx.createGain(),
      loss = ctx.createBiquadFilter();
    attenuation.gain.value = 10 ** ((-3 * t) / low);
    loss.type = 'highshelf';
    loss.frequency.value = 2100;
    loss.gain.value = 60 * t * (1 / low - 1 / high);
    input.connect(delay);
    scatter.connect(delay);
    delay.connect(attenuation).connect(loss);
    loss.connect(delay);
    loss.connect(scatter);
    const pickup = ctx.createGain();
    pickup.gain.value = (i & 2 ? -1 : 1) * Math.sqrt(2 / delays.length);
    loss.connect(pickup).connect(output, 0, i % 2);
    return delay;
  });
  return {
    input,
    output,
    dispose() {
      input.disconnect();
      for (const delay of lines) delay.disconnect();
      scatter.disconnect();
      output.disconnect();
    },
  };
}
