import { FACE, TILE, cellAt, cellBase, cellIndex } from './world-native-grid.js';
import { KIT_DECK, ARCADE_VOID, FACADE_TERRACE, FACADE_TALL_LO } from './kit-catalog.js';
import { NativeLand, EYE } from './spatial-native.js';
import { walkGraph } from './walk-graph.js';
export { walkPorts } from './walk-graph.js';

// A survey is read-only. Work in page-local metres, so the exact same camera is
// selected however far the page is from zero. Never count an unloaded page as sky.
const reach = 28;
const limit = (x, hi) => Math.min(hi, Math.max(0, x));
function outlook(land, states, p) {
  const eye = p.y + EYE;
  function cast(yaw, pitch) {
    const dx = -Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = -Math.cos(yaw) * Math.cos(pitch);
    const h = land.raycast(p.x, eye, p.z, dx, dy, dz, reach, true);
    return { hit:h, t: h?.distance ?? reach, certifiedHit: Boolean(h && !h.unknown), dx, dy, dz };
  }
  const centre = cast(p.yaw, p.pitch), left = cast(p.yaw - .48, .04), right = cast(p.yaw + .48, .04);
  if (centre.t < 3) return -Infinity;
  // Long central perspective with a nearby jamb/return on one side, not a
  // point-blank wall or the visual equivalent of looking out of the volume.
  const jamb = Math.min(...[left, right].map(h => h.certifiedHit ? h.t : reach));
  const relief = limit(centre.t - jamb, 13);
  // Openings are visible even when the walker cannot use them (e.g. behind a
  // solid parapet). Score the measured clearance above a short sequence of
  // *visible* middle-ground points, not just the end of one opaque corridor.
  const above = (x,y,z,dx=0,dy=1,dz=0) => land.raycast(x,y,z,dx,dy,dz,18,true)?.distance ?? 18;
  const near=above(p.x,eye,p.z); let opening=0, feature=0;
  for (const t of [4,8,13,19]) {
    if (t >= centre.t-.05) break;
    const x=p.x+centre.dx*t, y=eye+centre.dy*t, z=p.z+centre.dz*t;
    const v=above(x,y,z), sun=above(x,y,z,-.42,.78,.46);
    opening=Math.max(opening,.5*limit(v-near,12)+.4*limit(sun-4,10));
    const mid=states[cellIndex(cellAt(x),cellAt(y),cellAt(z))];
    if(mid?.wetMask || mid?.flight || /nave|bridge|cistern|atrium/.test(mid?.section))feature=1;
  }
  let silhouette=0, farthest=0; const storeys=new Set();
  for(const [az,tilt] of [[-.40,-.18],[.40,-.18],[0,.24],[-.32,.19],[.32,.19]]) {
    const h=cast(p.yaw+az,p.pitch+tilt);
    if(!h.certifiedHit || h.t<4)continue;
    storeys.add(h.hit.gy); farthest=Math.max(farthest,h.t);
    const s=states[cellIndex(h.hit.gx,h.hit.gy,h.hit.gz)];
    if(s?.flight||s?.section==='bridge')silhouette+=2;
    else if(s?.pier||s?.section?.startsWith('nave_'))silhouette++;
  }
  return .28*Math.min(22,centre.t) + .4*relief + opening + 1.8*feature + Number(centre.certifiedHit)
    + Math.min(silhouette,5) + .8*Math.min(storeys.size,4) + .05*farthest;
}

export function selectSpawn(states, tiles) {
  const { mask, arcs, labels, groups } = walkGraph(states);
  const candidates = [];
  for (let n=0; n<mask.length; n++) {
    if (!mask[n]) continue;
    const i=n>>1, s=states[i], g=groups[labels[n]];
    // A port leading off this page is unverified. It is not proof that a
    // tiny, single-level component leads into the rest of the city.
    if (g.size<2 || (tiles && g.levels<2 && g.size<48) || s.wetMask || s.flight || s.walkPorts & 48) continue;
    const q=31-Math.clz32(mask[n]&-mask[n]), u=mask[n]===15?0:(q&1?1:-1), v=mask[n]===15?0:(q&2?1:-1);
    for (let d=0; d<4; d++) {
      let j=arcs[n*6+d], depth=0, feature=0;
      // A gallery can look through its protected side at a court even when
      // the balustrade correctly forbids a walk edge in that direction.
      const overlook=[ARCADE_VOID,FACADE_TERRACE,FACADE_TALL_LO].includes(s.faces?.[d]);
      if (j<0&&!overlook) continue;
      while (j>=0 && depth<6) {
        const t=states[j>>1]; depth++;
        if(t.wetMask || /stair|bridge|arcade|cistern|nave|atrium/.test(t.role)) feature+=1/depth;
        j=arcs[j*6+d];
      }
      const [dx,,dz]=FACE[d];
      candidates.push({ x:(i&7)*TILE+u-.32*dx, y:cellBase(i>>6)+KIT_DECK, z:((i>>3)&7)*TILE+v-.32*dz,
        yaw:-d*Math.PI/2, pitch:overlook?-.09:.025, score: Math.log2(1+g.size) + (overlook?3.5:.7*Math.min(4,depth)) + feature + Math.min(g.levels,3)*.65 });
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  if (!candidates.length) return null;
  if (!tiles) { const {score,...pose}=candidates[0]; return pose; }
  const land=new NativeLand(); land.install({cx:0,cy:0,cz:0,detail:true,tiles});
  let best=null, quality=-Infinity, evaluated=0, safe=null;
  for (const p of candidates) {
    // Support, body clearance and dry footing are hard constraints, not score bonuses.
    const floor=land.raycast(p.x,p.y+.17,p.z,0,-1,0,.26);
    if (!floor || !land.clear(p.x,p.y+.17-floor.distance+.0001,p.z) || land.waterSurface(p.x,p.y,p.z)!==undefined) continue;
    const y=p.y+.17-floor.distance;
    safe??={x:p.x,y,z:p.z,yaw:p.yaw,pitch:0};
    for (const slant of [-.23,.12,.32]) {
      const pose={x:p.x,y,z:p.z,yaw:p.yaw+slant,pitch:p.pitch};
      const value=p.score+outlook(land,states,pose);
      if (value>quality) {quality=value;best=pose;}
    }
    if (++evaluated===32) break;
  }
  return best ?? safe;
}
