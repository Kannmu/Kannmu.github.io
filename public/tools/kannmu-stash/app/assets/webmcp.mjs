import { registerWebMCP, schema } from '../../../shared/webmcp.mjs';
import { cleanText, restorePdfLineBreaks } from '../../../shared/text-clean.mjs';
import { cleanTrackingUrl } from '../../../shared/url-tools.mjs';
import { colorFormats, parseColor } from '../../../shared/color-values.mjs';

const text = { type: 'string', maxLength: 3_500 };
const transformed = schema({ text });

export function registerStashTransforms() {
  registerWebMCP({
    name: 'kannmu_stash_clean_text',
    description: 'Apply a local text cleanup to the explicitly supplied string. Use trim to remove empty lines and trim each line, paragraphs to join PDF line wraps while keeping paragraph breaks, or single to join them as a single paragraph.',
    inputSchema: schema({ text, mode: { type: 'string', enum: ['trim', 'paragraphs', 'single'] } }),
    outputSchema: transformed,
    execute: ({ text, mode }) => ({ text: mode === 'trim' ? cleanText(text) : restorePdfLineBreaks(text, mode) }),
  });
  registerWebMCP({
    name: 'kannmu_stash_clean_links',
    description: 'Remove known tracking parameters from explicitly supplied HTTP or HTTPS links, one per line. Preserves unrelated parameters and fragments. Does not visit links.',
    inputSchema: transformed,
    outputSchema: transformed,
    execute: ({ text }) => ({ text: cleanTrackingUrl(text) }),
  });
  const colorString = { type: 'string', maxLength: 180 };
  registerWebMCP({
    name: 'kannmu_stash_color_formats',
    description: 'Convert an explicitly supplied HEX, RGB(A), or HSL(A) color into HEX, RGB, and HSL representations, including alpha if present.',
    inputSchema: schema({ color: colorString }),
    outputSchema: schema({ hex: colorString, rgb: colorString, hsl: colorString }),
    execute: ({ color }) => {
      const parsed = parseColor(color);
      if (!parsed) throw new TypeError('Expected a HEX, RGB(A), or HSL(A) color.');
      return colorFormats(parsed);
    },
  });
}
