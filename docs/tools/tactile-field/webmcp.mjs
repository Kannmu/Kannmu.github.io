import { registerWebMCP, schema } from '../shared/webmcp.mjs';

// Release copies this site-only bridge next to both routes. The machine is
// described by the same seed parser and pure blueprint compiler as the canvas.
const prefixes = ['X', 'M', 'L', 'G', 'K', 'P', 'S'];
const toyCode = { type: 'string', minLength: 7, maxLength: 9 };
const label = { type: 'string', minLength: 1, maxLength: 128 };
const labels = { type: 'array', maxItems: 128, items: label };

export function registerActions({ parseToyCode, lookForToy, describeMachine }) {
  return registerWebMCP({
    name: 'tactile_field_describe_seed',
    description: 'Describe a generated touch machine from its code (for example X-4K9P2 or M-4K9P2). Returns its arrangement, parts, coupling laws, transducers, structural hash and bilingual play hint without changing the open toy or playing sound.',
    inputSchema: schema({ code: toyCode }),
    outputSchema: schema({
      code: toyCode,
      family: { type: 'string', enum: prefixes, description: 'Share-code prefix, not a toy category.' },
      material: { type: 'string', enum: ['ceramic', 'metal', 'wood', 'glass', 'silicone', 'switch', 'stone', 'spring'] },
      backgroundColor: { type: 'string', pattern: '^#[0-9a-f]{6}$' },
      paradigm: { type: 'string', enum: ['singular', 'deck', 'overlay'] },
      symmetry: label, boundary: label, nodes: labels, laws: labels, transducers: labels,
      wlHash: label, hint: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string', minLength: 1, maxLength: 512 }, description: 'English, then Simplified Chinese.' },
    }),
    execute({ code }) {
      const seed = parseToyCode(code);
      if (!seed) throw new RangeError('Use a Tactile Field share code such as X-4K9P2.');
      const { material, palette } = lookForToy(seed);
      const { paradigm, symmetry, boundary, nodes, laws, transducers, wlHash, hint } = describeMachine(seed);
      return { code: seed.code, family: seed.code[0], material, backgroundColor: palette.background,
        paradigm, symmetry, boundary, nodes, laws, transducers, wlHash, hint };
    },
  });
}
