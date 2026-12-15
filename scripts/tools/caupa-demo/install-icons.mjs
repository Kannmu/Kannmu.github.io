// Reuse the catalog plate for the offline install icon, without shell controls or type.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { functional } from '../../../src/lib/catalog-art/functional.mjs';
const directory = 'public/tools/caupa-demo/app/assets';
await mkdir(directory, { recursive: true });
for (const width of [192, 512]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}" viewBox="0 -32 160 160">
    <style>.catalog-illustration__accent{fill:#b44108;stroke:none}.catalog-illustration__accent-stroke{stroke:#b44108}</style>
    <rect y="-32" width="160" height="160" fill="#eceae3"/>
    <g fill="none" stroke="#242726" color="#242726" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">${functional['phased-array']}</g></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(`${directory}/install-${width}.png`);
}
