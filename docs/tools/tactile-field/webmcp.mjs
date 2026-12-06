import { registerWebMCP, schema } from '../shared/webmcp.mjs';

// Release copies this module next to the tool routes; it is not part of standalone dist.
const toyCode = { type: 'string', minLength: 7, maxLength: 9 };

export function registerActions({ parseToyCode, lookForToy }) {
  registerWebMCP({
    name: 'tactile_field_describe_seed',
    description: 'Read a Tactile Field toy code such as M-4K9P2 to get its canonical code, family, material and background color without changing the current toy or playing sound.',
    inputSchema: schema({ code: toyCode }),
    outputSchema: schema({
      code: toyCode,
      family: { type: 'string', enum: ['M', 'L', 'G', 'K', 'P', 'S'] },
      material: { type: 'string', enum: ['ceramic', 'metal', 'wood', 'glass', 'silicone', 'switch', 'stone', 'spring'] },
      backgroundColor: { type: 'string', pattern: '^#[0-9a-f]{6}$' },
    }),
    execute({ code }) {
      const seed = parseToyCode(code);
      if (!seed) throw new RangeError('Use a Tactile Field toy code such as M-4K9P2.');
      const { material, palette } = lookForToy(seed);
      return { code: seed.code, family: seed.family, material, backgroundColor: palette.background };
    },
  });
}
