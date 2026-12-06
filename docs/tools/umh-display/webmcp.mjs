import { registerWebMCP, schema } from '../shared/webmcp.mjs';

export function registerActions({ beadMassKg }) {
  registerWebMCP({
    name: 'umh_display_bead_mass',
    description: 'Calculate the mass in kilograms of a spherical bead from its diameter and material density using the UMH Display software model. This does not access or configure a device.',
    inputSchema: schema({
      diameterMm: { type: 'number', minimum: 0.5, maximum: 20 },
      densityKgM3: { type: 'number', minimum: 1, maximum: 500 },
    }),
    outputSchema: schema({ massKg: { type: 'number', minimum: 0 } }),
    execute({ diameterMm, densityKgM3 }) {
      return { massKg: beadMassKg(diameterMm, densityKgM3) };
    },
  });
}
