import { registerWebMCP, schema } from '../shared/webmcp.mjs';

const dimension = { type: 'integer', minimum: 1, maximum: 1_000_000 };

export function registerActions({ frameSizeIssue, shapeFrameLimits, fitFixedFrameGap }) {
  registerWebMCP({
    name: 'pholo_check_frame',
    description: 'Check whether pixel dimensions fit the PhoLo rectangle or shape canvas limits. An issue of edge means a side is too long; area means there are too many total pixels.',
    inputSchema: schema({ width: dimension, height: dimension, mode: { type: 'string', enum: ['rectangle', 'shape'] } }, ['width', 'height']),
    outputSchema: schema({ valid: { type: 'boolean' }, issue: { type: ['string', 'null'], enum: ['edge', 'area', null] } }),
    execute({ width, height, mode = 'rectangle' }) {
      const issue = frameSizeIssue({ width, height }, mode === 'shape' ? shapeFrameLimits : undefined);
      return { valid: issue === null, issue };
    },
  });
  registerWebMCP({
    name: 'pholo_fit_frame_gap',
    description: 'Find the gap in pixels PhoLo can use between photos in a fixed rectangle, given a requested gap and each photo’s width-to-height ratio. This does not load images or generate a layout.',
    inputSchema: schema({
      width: dimension,
      height: dimension,
      gap: { type: 'integer', minimum: 0, maximum: 65_536 },
      aspects: { type: 'array', minItems: 2, maxItems: 25, items: { type: 'number', minimum: 0.0001, maximum: 10_000 } },
      order: { type: 'string', enum: ['auto', 'row', 'column'] },
    }, ['width', 'height', 'gap', 'aspects']),
    outputSchema: schema({ gap: { type: 'integer', minimum: 0 } }),
    execute({ width, height, gap, aspects, order = 'auto' }) {
      const issue = frameSizeIssue({ width, height });
      if (issue) throw new RangeError('Use a valid PhoLo rectangle frame.');
      return { gap: fitFixedFrameGap(gap, width, height, aspects, order) };
    },
  });
}
