import { BAND_HEIGHT,WIDTH } from './legacy/grid.js';
import { visitMacroPlacements } from './macro-wfc.js';
import { DIRECTIONS,SHAPES,buildingOffset,constructParts,makeComposite } from './macro-buildings.js';

// Primitives 0/1/2 are timber, roof, and emissive ribbon. A packet record
// 3..13 is an instance of a fixed metre-space template, NOT a bounding box.
export const VISTA_STRIDE=10;
const roles=['gallery','atrium','hall','tower','span','stair','cluster','crossing','crossing','crossing','crossing'];
export const VISTA_TEMPLATE_FIRST=3,VISTA_TEMPLATE_LAST=13;
const byRole=new Map(roles.slice(0,8).map((role,i)=>[role,3+i]));
const templates=new Map();
function templateId(c) {
  const alongZ=c.role==='crossing' && c.basis[2].some((v,i)=>v && DIRECTIONS[c.crossing][i]);
  return c.transition ? (alongZ ? 13 : 12) : alongZ ? 11 : byRole.get(c.role);
}

// Fit the sloping LOD profile of one flight to the exact min/max tread
// footprint and rise. No envelope is ever shared across a landing or court.
function flightProfile(treads) {
  const a=treads[0], b=treads.at(-1), min=a.min, max=b.max;
  const run=max[0]-min[0], rise=max[1]-min[1], thickness=a.sy;
  let low=0,high=Math.atan2(rise,run);
  for(let i=0;i<32;i++) {
    const angle=(low+high)*.5,cs=Math.cos(angle),sn=Math.sin(angle);
    const height=run*sn/cs+thickness*(cs-sn*sn/cs);
    if(height<rise) low=angle;else high=angle;
  }
  const roll=(low+high)*.5;
  return {x:(min[0]+max[0])*.5,y:(min[1]+max[1])*.5,z:a.z,
    sx:(run-thickness*Math.sin(roll))/Math.cos(roll),sy:thickness,sz:a.sz,yaw:0,roll,kind:0,mood:a.mood};
}

// Built at most 18 times per renderer. The vertex buffer can be instanced
// directly for ALL buildings of this type. Five discrete pagoda eaves and the
// atrium's 45m open core survive all the way to the outermost shell.
export function vistaTemplateParts(id,lod) {
  if(id<3 || id>VISTA_TEMPLATE_LAST || !Number.isInteger(id)) throw RangeError(`Unknown vista template ${id}`);
  const key=id*4+lod;
  if(templates.has(key)) return templates.get(key);
  const role=roles[id-3],shape=SHAPES.find(s=>s.role===role);
  const c=makeComposite(0,[0,0,0],shape,4,0,0,id===11||id===13?2:1,id>=12),center=c.localSize.map(v=>v*.5);
  const raw=constructParts(c,true),parts=[],railGroups=new Map();
  let flight=[];
  const bridge=role==='span' || role==='crossing';
  for(const p of raw) {
    if(p.role==='tread') {flight.push(p);continue;}
    if(flight.length) {parts.push(flightProfile(flight));flight=[];}
    if(p.role==='post') continue;
    if(p.role==='rail') {
      const alongX=p.sx>p.sz, lane=alongX?p.z:p.x;
      if(!railGroups.has(lane)) railGroups.set(lane,[]);
      railGroups.get(lane).push(p);continue;
    }
    if(!bridge && p.role==='bearing' && lod===3) {
      // Only the lowest bearing changes the compound's visible lower bound.
      if(p.y>Math.min(...raw.filter(a=>a.role==='bearing').map(a=>a.y))+.00001) continue;
    }
    if(lod===3 && p.role==='floor' && (role==='tower'||role==='hall')) continue;
    parts.push(p);
  }
  for(const rails of railGroups.values()) {
    const a=rails[0], b=rails.at(-1),alongX=a.sx>a.sz;
    // Top stock across the posts is a continuous strip. The small coplanar
    // intervals between stock ends are occupied by post tops in the near mesh.
    const left=alongX?a.min[0]:a.min[2],right=alongX?b.max[0]:b.max[2];
    parts.push({...a,...(alongX?{x:(left+right)/2,sx:right-left}:{z:(left+right)/2,sz:right-left})});
  }
  const data=new Float32Array(parts.length*10);
  for(let i=0;i<parts.length;i++) {
    const p=parts[i];data.set([p.x-center[0],p.y-center[1],p.z-center[2],p.sx,p.sy,p.sz,p.yaw,p.roll,p.kind,p.mood],i*10);
  }
  templates.set(key,data);return data;
}

// The worker uploads ONE compact transform per occupied compound. Tiles own
// a half-open packet by their actual displaced centre, preventing duplicates
// even if a different packet grid is used for each detail tier.
export function buildVistaPacket(job) {
  const {seed,worldX,worldY,worldZ}=job;
  const width=job.step??(job.lod===3?4*WIDTH:WIDTH),height=job.height??(job.lod===3?8*BAND_HEIGHT:BAND_HEIGHT);
  const low=[worldX-width/2,worldY-height/2,worldZ-width/2];
  const high=[worldX+width/2,worldY+height/2,worldZ+width/2];
  const out=[];
  visitMacroPlacements(seed,low,high,(ox,oy,oz,shape,size,frame,word,crossing,transition)=>{
    const {basis,yaw,roll}=frame, offset=buildingOffset({role:shape.role,word});
    const x=(ox+size[0]*.5)*32+offset[0]*basis[0][0]+offset[2]*basis[2][0];
    const y=(oy+size[1]*.5)*32+offset[0]*basis[0][1]+offset[2]*basis[2][1];
    const z=(oz+size[2]*.5)*32+offset[0]*basis[0][2]+offset[2]*basis[2][2];
    if(x<low[0]||x>=high[0]||y<low[1]||y>=high[1]||z<low[2]||z>=high[2]) return;
    out.push(x-worldX,y-worldY,z-worldZ,1,1,1,yaw,roll,templateId({role:shape.role,basis,crossing,transition}),.28+(word&255)/512);
  });
  return Float32Array.from(out);
}
