// Offline fork of Steve Darlow's Pocket Avatar v1.7.1 (Apache-2.0).
// This entry is built in the disposable clone, never in the site bundle.
import { useAssets } from './assets';
import { PhotoAvatar } from './photo/photo';
import { Pen } from './photo/pen';
import { packed, opened } from './keep';

export async function bake(cached) {
  useAssets('/files/', false);
  const load = path => fetch(path).then(r => r.blob());
  const photo = new PhotoAvatar((phase, progress) => { if (phase !== 'load') console.log(phase, progress); });
  photo.cpu = true;
  await photo.load();
  await photo.photo(await load('/kuro.webp'), undefined, await load('/opened.png'), true, cached ? await opened(await load('/made')) : undefined);
  if (!cached) await fetch('/made', {method: 'POST', body: await packed(photo.made)});
  const net = await fetch('/files/photo/m/one-6055d231.json').then(r => r.json());
  net.bin = await (await load('/files/photo/m/one-2c3ffa1b.data')).arrayBuffer();
  const pen = await Pen.make(net);
  pen.person(photo.one);
  const canvas = document.createElement('canvas');
  const first = pen.stage({pic: photo.pic, maps: photo.maps, most: 640});
  [canvas.width,canvas.height] = pen.size;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(first,0,0);
  const live = photo.think.live();
  const want = await live.begin(undefined, 0, new Float32Array(640*80), 0);
  live.end();
  const kp_s = (await photo.think.call('poses')).kp_s;
  const frames = [];
  for (let y=0;y<4;y++) for (let x=0;x<6;x++) {
    const point = await photo.think.call('lattice', [x/5, y/3]);
    const kp = await photo.work({stitch:{n:1,kp_s,kp_d:point}});
    const p = pen.draw({kp});
    ctx.putImageData(new ImageData(p.rgba,p.w,p.h),p.x,p.y);
    frames.push(canvas.toDataURL());
  }
  return {frames, kp:[...want.kp_cond.data], cond:[...want.aud_cond.data.slice(0,79)]};
}

