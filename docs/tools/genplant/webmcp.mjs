import { registerWebMCP, schema } from '../shared/webmcp.mjs';

const fraction = { type: 'number', minimum: 0, maximum: 1 };
const text = { type: 'string', minLength: 1, maxLength: 80 };

export function registerActions({ describePlant }) {
  registerWebMCP({
    name: 'genplant_describe_plant',
    description: 'Get the GenPlant specimen name, trait labels and specimen number for a numeric seed. Set gravitropism, leafiness or bloom to preview how traits change. Labels are the same as in GenPlant.',
    inputSchema: schema({
      baseSeed: { type: 'integer', minimum: 1, maximum: 10_000_000_000 },
      gravitropism: { type: 'number', minimum: -1, maximum: 1 },
      leafiness: fraction,
      bloom: fraction,
    }, ['baseSeed']),
    outputSchema: schema({ name: text, traits: text, specimen: text }),
    execute({ baseSeed, gravitropism, leafiness, bloom }) {
      return describePlant(baseSeed, { gravitropism, leafiness, bloom });
    },
  });
}
