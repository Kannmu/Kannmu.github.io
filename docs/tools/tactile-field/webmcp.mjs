import { registerWebMCP, schema } from '../shared/webmcp.mjs';

const toyCode = { type: 'string', minLength: 7, maxLength: 9 };
const label = { type: 'string', minLength: 1, maxLength: 512 };
const localized = { type: 'array', minItems: 2, maxItems: 2, items: label, description: 'English, then Simplified Chinese.' };
const axis = { type: 'integer', minimum: 0, maximum: 1023 };

export function registerActions({ parseToyCode, lookForToy, describeMachine }) {
  return registerWebMCP({
    name: 'tactile_field_describe_seed',
    description: 'Describe the starting toy for a share code such as V-4K9P2. Also accepts older codes and returns their canonical V- code. Includes the simulation engine, prototype, bilingual name and gesture hint, axes, material and background color.',
    inputSchema: schema({ code: toyCode }),
    outputSchema: schema({
      code: { ...toyCode, pattern: '^V-[0-9A-HJKMNP-TV-Z]{5,7}$' },
      family: { type: 'string', const: 'V', description: 'Canonical share-code prefix.' },
      material: { type: 'string', enum: ['ceramic', 'metal', 'wood', 'glass', 'silicone', 'switch', 'stone', 'spring'] },
      backgroundColor: { type: 'string', pattern: '^#[0-9a-f]{6}$' },
      engine: { type: 'string', enum: ['cascade', 'linkage', 'billiard', 'sculpture'] },
      prototype: label,
      gesture: { type: 'string', enum: ['tap', 'slide', 'rotate', 'flick', 'tilt'] },
      name: localized,
      hint: localized,
      axes: schema({ shape: axis, form: axis, law: axis }),
    }),
    execute({ code }) {
      const seed = parseToyCode(code);
      if (!seed) throw new RangeError('Use a Tactile Field share code such as V-4K9P2.');
      const { material, palette } = lookForToy(seed);
      const { engine, prototype, gesture, name, hint, axes } = describeMachine(seed);
      return { code: seed.code, family: seed.code[0], material, backgroundColor: palette.background,
        engine, prototype, gesture, name, hint, axes };
    },
  });
}
