export const REWARD_PRESETS=Object.freeze({
  dense:Object.freeze({geodesic_delta_m:.10,just_completed:.30,collided:-.04,oscillation_penalty:-.06,success:1}),
  sparse:Object.freeze({success:1}),
  explore:Object.freeze({new_area_m2:.01,new_visible_cells:.025,loop_closed:.15,oscillation_penalty:-.05,success:.5}),
});
// Custom weights replace a preset; each underlying signal remains available to
// the trainer. Null means inapplicable (zero contribution), never a fake distance.
export function composeReward(t,spec,initial=false) {
  const assertions=t.verification;
  const signals={...t.kinematics,...t.navigation,...t.exploration,...t.perception,...t.subgoals,step_cost:1,
    success:Boolean(assertions?.length&&t.subgoals.completed===t.subgoals.total),
    verification_score:assertions?.length?assertions.reduce((a,b)=>a+b.score_0_1,0)/assertions.length:null};
  const weights=typeof spec==='string'?REWARD_PRESETS[spec]:spec;
  const reward_breakdown=Object.fromEntries(Object.keys(weights).sort().map(k=>[k,initial?0:(Number(signals[k]??0)*weights[k]||0)]));
  return {reward:Object.values(reward_breakdown).reduce((a,b)=>a+b,0),reward_breakdown};
}
