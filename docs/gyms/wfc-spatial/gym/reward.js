export const REWARD_PRESETS = Object.freeze({
  outcome_only: Object.freeze({'verification.score': 1}),
  dense_pbrs: Object.freeze({
    'navigation.geodesic_delta_m': .10, 'subgoals.just_completed': .25,
    'kinematics.collided': -.04, 'exploration.oscillation_penalty': -.07, 'verification.score': 1,
  }),
  exploration_curiosity: Object.freeze({
    'exploration.new_area_m2': .004, 'perception.new_visible_cells': .03,
    'exploration.loop_closed_this_step': .16, 'exploration.oscillation_penalty': -.04, 'verification.score': .5,
  }),
});

export function verificationScore(assertions) {
  return assertions?.length ? assertions.reduce((sum, item) => sum + item.score_0_1, 0) / assertions.length : 0;
}

// Coefficients address numeric/boolean leaves by dot path. An inapplicable signal
// (null/absent) contributes zero rather than changing the component's weight.
export function composeReward(telemetry, preset, overrides = {}) {
  const weights = {...REWARD_PRESETS[preset], ...overrides};
  let reward = 0;
  const reward_breakdown = Object.fromEntries(Object.keys(weights).sort().map(key => {
    const value = key === 'verification.score' ? verificationScore(telemetry.verification) : key.split('.').reduce((value, part) =>
      value && Object.hasOwn(value, part) ? value[part] : undefined, telemetry);
    const contribution = (typeof value === 'boolean' || Number.isFinite(value)) ? Number(value) * weights[key] : 0;
    reward += contribution;
    return [key, contribution || 0];
  }));
  return {reward, reward_breakdown};
}
