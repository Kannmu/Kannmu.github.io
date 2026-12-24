import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

// Keep the large inputs out of Vite's module graph. Only uncompressed JSON
// ships to Pages, so plain static hosting and response.json() still work.
const snapshots = 'src/data/site/research';
const suffix = '.json.gz';

export function getStaticPaths() {
  return readdirSync(snapshots).filter(file => file.endsWith(suffix))
    .map(file => ({ params: { id: file.slice(0, -suffix.length) }, props: { file } }));
}

export function GET({ props }) {
  const body = gunzipSync(readFileSync(`${snapshots}/${props.file}`));
  return new Response(body, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
