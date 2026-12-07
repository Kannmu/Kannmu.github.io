// Part of the Strata 4 m prototype ABI. These conservative ranges are derived
// data: both the authoring compiler and the production packet decoder use this
// same function. The three masks admit every bin crossed by an oblique ray.
export function appendCandidateMasks(words, first, count, shapes) {
  if (count < 6) return;
  for (let axis = 0; axis < 3; axis++) for (let hi = 0; hi < 4; hi++) for (let lo = 0; lo <= hi; lo++) {
    let mask = 0;
    for (let j = 0; j < count; j++) {
      const at = 8 * words[first + j] + axis, center = shapes[at], half = shapes[at + 4];
      if (center - half <= hi + 1.00001 && center + half >= lo - .00001) mask |= 1 << j;
    }
    words.push(mask >>> 0);
  }
}
