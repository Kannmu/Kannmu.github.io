import { BAND_HEIGHT, WIDTH, bandAt, bandBase, coord } from './legacy/grid.js';

export const VISTA_RANGE=1600, VISTA_JOIN=600;
const squaredGap=(delta,half)=>Math.max(0,Math.abs(delta)-half)**2;

// Collision reservations precede the visual district budget. Select the rest
// by distance within octants, then use heading only to order worker requests.
export function playableJobs(shared,pose,limit,previous,coarse) {
  const {x,y,z,yaw=0,pitch=0}=pose,cx=Math.floor(x/WIDTH),cy=bandAt(y),cz=Math.floor(z/WIDTH);
  const cp=Math.cos(pitch),fx=-Math.sin(yaw)*cp,fy=Math.sin(pitch),fz=-Math.cos(yaw)*cp;
  const detail=shared.filter(j=>j.detail), keys=new Set(detail.map(j=>j.key));
  const candidates=[];
  for(let iy=cy-7;iy<=cy+7;iy++) for(let iz=cz-4;iz<=cz+4;iz++) for(let ix=cx-4;ix<=cx+4;ix++) {
    const dx=(ix+.5)*WIDTH-x,dy=bandBase(iy)+BAND_HEIGHT*.5-y,dz=(iz+.5)*WIDTH-z;
    const g2=squaredGap(dx,WIDTH/2)+squaredGap(dy,BAND_HEIGHT/2)+squaredGap(dz,WIDTH/2);
    if(g2>220**2) continue;
    const key=coord(ix,iz,iy); if(keys.has(key)) continue;
    const distance=Math.sqrt(g2), d=Math.hypot(dx,dy,dz),depth=dx*fx+dy*fy+dz*fz;
    candidates.push({key,cx:ix,cy:iy,cz:iz,lod:1,detail:false,skyline:false,proxy:false,distance,
      sector:(dx>=0?1:0)|(dz>=0?2:0)|(dy>=0?4:0), rank:distance+.02*d-(previous?.has(key)?16:0),score:distance-.17*depth});
  }
  candidates.sort((a,b)=>a.rank-b.rank || a.cy-b.cy || a.cz-b.cz || a.cx-b.cx);
  for(const j of candidates) {
    if(detail.length>=(coarse?7:9) || j.distance>WIDTH) break;
    j.detail=true;j.lod=0;detail.push(j);keys.add(j.key);
  }
  const rings=Array.from({length:3},()=>Array.from({length:8},()=>[]));
  for(const j of candidates) if(!keys.has(j.key)) rings[Math.min(2,Math.floor(j.distance/(220/3)))][j.sector].push(j);
  const outline=[];
  for(let ring=0;ring<rings.length;ring++) {
    const sectors=rings[ring],stop=outline.length+Math.ceil((limit-detail.length-outline.length)/(rings.length-ring));
    for(let i=0;outline.length<stop;i++) {
      let found=false;
      for(const sector of sectors) if(sector[i]) {
        found=true;outline.push(sector[i]);if(outline.length===stop) break;
      }
      if(!found) break;
    }
  }
  return [...detail,...outline.sort((a,b)=>a.score-b.score)];
}

// Cells are aligned to the 128m macro solve sectors. A centre-only test loses
// buildings along the inside/outside boundary; both box distances are exact.
// Heading, device and quality tier cannot remove an occupied cell from the shell.
export function vistaJobs({x,y,z,yaw=0,pitch=0}) {
  const cp=Math.cos(pitch),fx=-Math.sin(yaw)*cp,fy=Math.sin(pitch),fz=-Math.cos(yaw)*cp;
  const jobs=[];
  for(const [lod,step,inner,outer] of [[2,128,0,652],[3,256,555,VISTA_RANGE]]) {
    const h=step*.5,radius=h*Math.sqrt(3),inner2=inner*inner,outer2=outer*outer;
    for(let iy=Math.floor((y-outer)/step);iy<=Math.floor((y+outer)/step);iy++) {
      const wy=(iy+.5)*step,dy=wy-y,gy=squaredGap(dy,h);
      for(let iz=Math.floor((z-outer)/step);iz<=Math.floor((z+outer)/step);iz++) {
        const wz=(iz+.5)*step,dz=wz-z,gyz=gy+squaredGap(dz,h);
        if(gyz>outer2) continue;
        for(let ix=Math.floor((x-outer)/step);ix<=Math.floor((x+outer)/step);ix++) {
          const wx=(ix+.5)*step,dx=wx-x,near2=gyz+squaredGap(dx,h);
          if(near2>outer2 || (Math.abs(dx)+h)**2+(Math.abs(dy)+h)**2+(Math.abs(dz)+h)**2<inner2) continue;
          const distance=Math.hypot(dx,dy,dz),facing=(dx*fx+dy*fy+dz*fz)/Math.max(1,distance);
          const score=Math.sqrt(near2)/outer-.18*facing;
          jobs.push({key:`vista:${lod}:${ix},${iy},${iz}`,lod,proxy:true,ix,iy,iz,worldX:wx,worldY:wy,worldZ:wz,
            step,height:step,radius,distance,score});
        }
      }
    }
  }
  return jobs.sort((a,b)=>a.score-b.score);
}
