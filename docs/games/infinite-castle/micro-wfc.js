import { BAND_HEIGHT, LEVEL, TILE, WIDTH, bandBase } from '../foldlight/grid.js';
import { K, VOLUME, adjacent, coordinates, hashAt, oppositeFace, randomFrom } from '../foldlight/world-grid.js';
import { macroAt, macroVolumeParts } from './macro-wfc.js';
import { DIRECTIONS } from './macro-buildings.js';
import { collapseMicro } from './micro-collapse.js';

const FLOOR = new Set(['floor','deck','tread','landing','gallery']);
const STOCK = new Set(['column','bearing','girder','footing','floor','deck','gallery','landing']);
const SIZE = [TILE, LEVEL, TILE];
const EPS = .00001;
const sides = Array.from({length: VOLUME}, (_, i) => DIRECTIONS.map((_, f) => adjacent(i, f)));
const overlaps = (lo, hi, p) => lo.every((v,k) => p.max[k] > v+EPS && p.min[k] < hi[k]-EPS);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const minus = (p, q) => p.map((v,k) => v-q[k]);
const axisOf = f => DIRECTIONS[f].findIndex(x => x);

function section(p) {
  if (FLOOR.has(p.role)) return 'passage';
  if (p.role === 'body') return 'hall';
  if (p.role === 'roof') return 'eave';
  return 'wall';
}

// Test the *plane*, not the centre of either cell. The two districts derive
// precisely the same apertures even when a 32 m boundary bisects a 4.2 m row.
function sectionOnFace(c, f) {
  const axis = axisOf(f), plane = DIRECTIONS[f][axis] > 0 ? c.hi[axis] : c.lo[axis];
  const crossing = c.parts.filter(p => p.min[axis] < plane-EPS && p.max[axis] > plane+EPS);
  if (!crossing.length) return 'clear';
  return crossing.map(p => section(p)+':'+p.id).sort().join('|');
}

// A load socket is an axial, square-ended tenon. It starts ON actual wood,
// crosses the common face, and seats against the underside of the child slab.
// Its two halves are owned by their respective cells. Never aim a brace into
// a guessed "keep centre" (often empty air or an occupied room).
function socket(parent, child, f, part) {
  const axis=axisOf(f), sign=DIRECTIONS[f][axis], up=DIRECTIONS[child.macro.gravityFace];
  const plane=sign>0 ? parent.hi[axis] : parent.lo[axis];
  const seat=child.center.map((v,k)=>v-1.6*up[k]);
  const beam=seat.map((v,k)=>v-.375*up[k]);
  // Hanging rods run beside, not through, the usable centre of the gallery.
  if (up[axis] && sign*up[axis]<0) beam[axisOf(axis===0?0:1)] += 1.15;
  const start=[...beam];
  for(let k=0;k<3;k++) if(k!==axis) {
    const lo=Math.max(child.lo[k]+.145,part.min[k]+.02), hi=Math.min(child.hi[k]-.145,part.max[k]-.02);
    if(lo>hi || Math.abs(clamp(beam[k],lo,hi)-beam[k])>(up[k] ? .10 : 1.20)) return null;
    start[k]=clamp(beam[k],lo,hi); beam[k]=start[k];
  }
  start[axis]=sign>0?part.max[axis]:part.min[axis];
  if((plane-start[axis])*sign < -EPS) return null;
  const joint=[...start];joint[axis]=plane;
  if(up[axis]) beam[axis]=seat[axis]-(sign*up[axis]>0?.24:0)*up[axis];
  // A post ends flush at the floor surface. For a side bracket the outer
  // longitudinal face of the beam is the bearing, 0.135m above its axis.
  return {root:part.id,f,upper:{from:minus(start,parent.datum),to:minus(joint,parent.datum)},
    lower:{from:minus(joint,child.datum),to:minus(beam,child.datum)},
    kind:up[axis] ? sign*up[axis]>0 ? 'pier' : 'hanger' : 'cantilever'};
}

function option(c, base) {
  return {kind:K.air,role:'clear',dir:0,weight:1,ports:0,form:'terrace',mountFace:c.macro.gravityFace,
    gravityFace:c.macro.gravityFace,gravity:c.macro.gravity,macroType:c.macro.type,
    faces:c.faces,accepts:0,requires:0,level:0,loadIn:[],loadOut:[],supports:[],
    clearance:{above:false,below:false},...base};
}

export function* solveMicroDistrict(seed,cx,cz,cy,topology) {
  const x0=cx*WIDTH,z0=cz*WIDTH,y0=cy*BAND_HEIGHT;
  // The headroom and the last half metre of the bottom module may be in
  // the previous streaming band. Query a halo; only emit cells owned here.
  const parts=macroVolumeParts(seed,[x0-TILE,bandBase(cy)-LEVEL-1,z0-TILE],
    [x0+WIDTH+TILE,bandBase(cy+1)+LEVEL+1,z0+WIDTH+TILE]);
  const clearVolumes=[];
  for(const p of parts) if(FLOOR.has(p.role)) {
    const up=DIRECTIONS[p.gravityFace],a=up.findIndex(x=>x),box={min:[...p.min],max:[...p.max]};
    if(up[a]>0) box.max[a]+=2.25; else box.min[a]-=2.25;
    clearVolumes.push(box);
  }
  const cells=coordinates.map(({x,y,z})=>{
    const lo=[x0+x*TILE,y0+y*LEVEL-.5,z0+z*TILE],hi=lo.map((v,k)=>v+SIZE[k]);
    const center=lo.map((v,k)=>(v+hi[k])*.5),datum=[center[0],y0+y*LEVEL,center[2]];
    const macro=macroAt(seed,center[0],y0+(y+.5)*LEVEL,center[2]);
    const fixed=parts.filter(p=>overlaps(lo,hi,p));
    const c={lo,hi,center,datum,macro,parts:fixed,children:[],blocked:clearVolumes.some(p=>overlaps(lo,hi,p))};
    c.faces=DIRECTIONS.map((_,f)=>sectionOnFace(c,f));
    return c;
  });
  // Inextensible macro stock is the terminal support of the wave. Only expose
  // free bays in the same gravity plate, outside its interiors and courtyards.
  // One incoming face per bay gives the directed load graph a strict rank.
  for(const [i,c] of cells.entries()) {
    if(c.parts.length || c.blocked || ['abyss','atrium','cascade-stair','long-bridge'].includes(c.macro.type)) continue;
    const choices=[];
    for(let f=0;f<6;f++) {
      const j=sides[i][f];if(j<0)continue;
      const parent=cells[j];if(parent.macro.gravityFace!==c.macro.gravityFace)continue;
      for(const p of parent.parts) if(STOCK.has(p.role)) {
        const link=socket(parent,c,oppositeFace[f],p);
        if(link) choices.push({...link,parent:j,child:i});
      }
    }
    if(choices.length) {
      const link=choices[hashAt(seed,Math.floor(c.center[0]),Math.floor(c.center[2]),Math.floor(c.center[1]))%choices.length];
      c.incoming=link;cells[link.parent].children.push(link);
    }
    if((i&63)===63)yield;
  }
  // Adjacent grounded bays can share a passage. The open and closed versions
  // are separate candidates; an opening can never be observed on just one side.
  for(const [i,c] of cells.entries()) if(c.incoming && c.macro.gravityFace===4) {
    for(let f=0;f<4;f++) {
      const j=sides[i][f], other=cells[j];
      if(other?.incoming && other.macro.gravityFace===4 && c.peer===undefined && other.peer===undefined) {
        c.peer=f;other.peer=oppositeFace[f];break;
      }
    }
  }
  const domains=cells.map((c,i)=>{
    const rows=[];
    if(c.parts.length) {
      const root=c.parts.find(p=>STOCK.has(p.role))??c.parts[0];
      const ports=c.faces.reduce((mask,s,f)=>mask|(f<4 && /(?:^|\|)passage:/.test(s)?1<<f:0),0);
      for(let bits=0;bits<2**c.children.length;bits++) {
        const active=c.children.filter((_,k)=>bits&(1<<k));
        rows.push(option(c,{kind:K.deck,role:'composite-member',macroMember:true,macroPart:root,composite:c.macro.composites[0],
          loadIn:[...new Set([root.id,...active.map(l=>l.root)])],loadOut:active.map(l=>l.child),supports:active.map(l=>l.upper),
          supportKind:'macro-stock',ports,accepts:active.reduce((m,l)=>m|(1<<l.f),0),weight:1}));
      }
      return rows;
    }
    rows.push(option(c,{weight:3}));
    const input=c.incoming;
    if(input) {
      const above=sides[i][4],head=cells[above];
      for(const form of ['terrace','engawa','shoji-gallery','gatehouse']) {
        const tall=form==='gatehouse';
        if(tall && (c.macro.gravityFace!==4 || !head || head.blocked || head.parts.length || head.incoming || head.macro.type==='abyss'))continue;
        for(const open of c.peer===undefined?[false]:[false,true]) rows.push(option(c,{kind:K.deck,role:'supported-bay',form,
          ports:open?1<<c.peer:0,loadIn:[input.parent],requires:1<<oppositeFace[input.f],supports:[input.lower],
          supportKind:input.kind,level:tall?1:0,clearance:{above:tall,below:false},
          ...(tall && {composite:{id:`roof:${c.datum}`,owner:i,cells:[i,above]}})}));
      }
    } else if(sides[i][5]>=0 && cells[sides[i][5]].incoming && !c.blocked && c.macro.type!=='abyss') {
      rows.push(option(c,{role:'roof-space',level:-1}));
    }
    return rows;
  });
  function compatible(a,b,f) {
    const back=oppositeFace[f];
    if (a.faces[f] !== b.faces[back]) return false;
    if(Boolean(a.accepts&(1<<f))!==Boolean(b.requires&(1<<back)) ||
      Boolean(a.requires&(1<<f))!==Boolean(b.accepts&(1<<back)))return false;
    if(f===4 && (a.level===1)!==(b.level===-1) || f===5 && (a.level===-1)!==(b.level===1))return false;
    return f>=4 || Boolean(a.ports&(1<<f))===Boolean(b.ports&(1<<back));
  }
  const {modules,stats}=yield* collapseMicro(domains,sides,compatible,randomFrom(hashAt(seed,cx,cz,cy)));
  const reserved=new Set();
  for(const [i,m] of modules.entries()) if(m.role==='roof-space'||m.macroMember)reserved.add(i);
  return {modules,fields:cells.map(c=>c.macro.field),topology,reserved,stats:{volume:{...stats,fallback:null}}};
}
