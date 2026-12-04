import { fieldAt, unpack } from './sdf-lattice.js';
import { shapes } from './sdf-assembly.js';
import { moduleDistance, primitives, spans } from './sdf-shape.js';
import { CHAMFER, FRAME, FLIGHT, HANDRAIL, GABLE } from './sdf-joinery.js';
import { primitiveKinds, rayEnds } from './sdf-inspection.js';

const analyticKinds = new Map([[CHAMFER, 3], [FRAME, 4], [FLIGHT, 5], [HANDRAIL, 6], [GABLE, 7]]);
const materials = ['', 'wood', 'lacquer', 'paper', 'tile', 'brass', 'lamp', 'stone', 'tatami'];

// Seven 16-byte rows mirror the WGSL record. Only the header and travel are
// written for a miss; never expose stale values from an earlier hit.
export function decodeProbe(buffer, pixel, field) {
  const u = new Uint32Array(buffer);
  const i = new Int32Array(buffer);
  const f = new Float32Array(buffer);
  const cell = [i[0], i[1], i[2]];
  const hit = u[3] === 0;
  const model = {
    termination: rayEnds[u[3]], cell, pixel, steps: u[6], travel: f[11], distance: hit ? f[11] : null,
    point: null, local: null, normal: null, facing: null, part: null, module: null, samples: null,
  };
  if (!hit) return model;

  const assembly = u[4], word = u[5], index = u[7], shape = assembly & 65535;
  const rotation = (assembly >>> 16) & 31;
  const [start, count] = spans[shape];
  const primitive = primitives[index], flags = primitive[3];
  const { family, cap, base } = shapes[shape];
  const coating = f[23], local = [...f.subarray(16, 19)];
  const metal = coating < -1, lamp = unpack(word).light;
  return Object.assign(model, {
    point: [...f.subarray(8, 11)], local, normal: [...f.subarray(12, 15)], facing: f[15],
    part: {
      index, slot: index - start, kind: primitiveKinds[analyticKinds.get(flags) ?? (primitive[18] > 0 ? 2 : flags & 1)],
      fixture: (flags & 2) !== 0, material: materials[f[19]],
    },
    module: { shape, family, rotation, cap, base, partCount: count, word, assembly, lamp },
    samples: {
      atlasDistance: f[24], collisionDistance: moduleDistance(shape, ...local, .65, lamp !== 0),
      overlapInside: u[25], overlapOutside: u[26], density: fieldAt(field, ...cell).density,
      albedo: [...f.subarray(20, 23)], coating, emission: Math.max(0, coating), metal,
      roughness: coating < 0 ? Math.max(.18, Math.min(.9, Math.abs(coating) - +metal)) : null,
      ambientFactor: f[27],
    },
  });
}
