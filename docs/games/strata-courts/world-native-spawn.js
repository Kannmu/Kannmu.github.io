import { FACE,cellIndex } from './world-native-grid.js';
import { KIT_DECK } from './kit-catalog.js';

const open=s=>['air','terrace','court','bridge','water','roof','landing','stair'].includes(s.role);
const noSpawn=new Set(['landing','stair','bridge','flight-low','flight-mid','flight-high','flight-cap']);
const canSpawn=s=>s.ports && !noSpawn.has(s.role);
export const walkPorts=s=>s.ports|((s.up==='flight'||s.up==='half-flight')?16:0)|((s.down==='flight'||s.down==='half-flight')?32:0);
const at=(x,y,z)=>x<0||x>=8||y<0||y>=8||z<0||z>=8 ? -1 : cellIndex(x,y,z);

// Read-only survey of the solved district. Prefer a real connected component
// with exits, a clear first walk, peripheral views and a shaft open to the sky.
export function selectSpawn(states,sample) {
  // Follow exits into nearby chunks before comparing birth sites. Limit the
  // read-only survey to reachable cells inside a 24 x 12 x 24 window; no
  // surrounding chunk is materialized or pinned. A flight is consequently
  // counted only if the player can actually walk to its approach.
  const width=24, depth=12, offset=8, ymin=-2;
  const idx=(x,y,z)=>x+offset+width*(z+offset+width*(y-ymin));
  const components=new Int16Array(width*width*depth).fill(-1),quality=[];
  for(let i=0;i<states.length;i++) if(states[i].ports) {
    const root=idx(i%8,i>>6,i>>3&7);
    if(components[root]!==-1) continue;
    const id=quality.length,queue=[root],levels=new Set();let exits=0, switchback=false;
    components[root]=id;
    for(let n=0;n<queue.length;n++) {
      const j=queue[n],x=j%width-offset,z=Math.floor(j/width)%width-offset,y=Math.floor(j/(width*width))+ymin;
      const s=sample(x,y,z),ports=walkPorts(s);
      levels.add(y);
      switchback ||= s.role==='flight-low'||s.role==='flight-cap';
      for(let d=0;d<6;d++) if(ports&1<<d) {
        const [dx,dy,dz]=FACE[d],nx=x+dx,ny=y+dy,nz=z+dz;
        if(nx < -offset || nx>=width-offset || nz < -offset || nz>=width-offset || ny<ymin || ny>=ymin+depth) {exits++;continue;}
        const k=idx(nx,ny,nz);
        if(components[k]===-1) {components[k]=id;queue.push(k);}
      }
    }
    quality.push(3*Math.log2(1+queue.length)+2*Math.log2(1+exits)+Math.min(levels.size-1,2)*60+(switchback?150:0));
  }
  let best=-Infinity,spawn=null;
  for(let i=0;i<states.length;i++) {
    const s=states[i];
    if(!canSpawn(s)) continue;
    const x=i%8,y=i>>6,z=i>>3&7;
    for(let d=0;d<4;d++) if(s.ports & 1<<d) {
      const [dx,,dz]=FACE[d];
      let sight=0,sky=0,width=0;
      for(;sight<6;sight++) {
        const fx=x+(sight+1)*dx,fz=z+(sight+1)*dz,n=sample(fx,y,fz);
        if(!(n.ports & 1<<((d+2)&3))) break;
        if(sight<3 && open(n)) {
          for(const sign of [-1,0,1]) {
            const tx=fx+dz*sign,tz=fz+dx*sign,view=sample(tx,y,tz);
            if(!open(view)) continue;
            width+=view.role==='air'?2:1;
            for(let h=1;h<=4;h++) {
              if(sample(tx,y+h,tz).role!=='air') break;
              sky+=1/h;
            }
          }
        }
        if(!(n.ports & 1<<d)) {sight++;break;}
      }
      const inside=sight && at(x+dx,y,z+dz)>=0;
      // A street inside a deep cul-de-sac is not a good opening view even if
      // its center line is long. A railing may frame a side view, never an exit.
      const score=quality[components[idx(x,y,z)]]+Math.min(sight,4)*2+Math.min(sky,10)*2.5+
        Math.min(width,10)*1.3+(open(s)?7:0)+(inside?3:0)-.12*(Math.abs(x-3.5)+Math.abs(z-3.5));
      if(score>best) {best=score;spawn={x:x*4+2,y:y*4+KIT_DECK,z:z*4+2,yaw:-d*Math.PI/2};}
    }
  }
  return spawn;
}
