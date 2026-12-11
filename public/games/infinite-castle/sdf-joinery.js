// Face profiles are authored in (u,v): for side faces u is transverse and v is up;
// for ±Y faces the coordinates are world X/Z in the module's canonical yaw.
import {CELL, FLOOR, WALK, HALL, SHAFT, TIMBER, ATRIUM, FLOOR_JOIN, COVERED_WALK} from './sdf-lattice.js';

export const CHAMFER=4, FRAME=8, FLIGHT=16, HANDRAIL=32, GABLE=64;
export const TREAD_RISE=3/16, TREAD_RUN=4.5/16, TREAD_HALF=TREAD_RISE/2;
export const FLIGHT_HALF=.80, FLIGHT_AXIS=.82, RUN_HALF=2.25;
export const STAIR_INNER=.12, STAIR_OUTER=1.36, STAIR_RAIL_RISE=.95;
export const STAIR_RAIL_HALF=.055, STAIR_RAIL_WIDTH=.045, STAIR_POST_HALF=.032, STAIR_POSTS=[1,5,10,14];
export const STAIR_STRINGER_DROP=.21, STAIR_STRINGER_X=1.67, STAIR_STRINGER_HALF=.085, STAIR_STRINGER_WIDTH=.05;
export const STAIR_SLOPE=3/4.5;
export const WALK_HALF=1.42, RAIL_AXIS=1.36, HALL_HALF=2.68, WELL_HALF=1.76;
export const SCREEN_AXIS=WALK_HALF-.085, SCREEN_STILE=.073;
export const DECK_DEPTH=.21, HEADER_BOTTOM=1.94, HEADER_TOP=2.14;
export const WALK_RAILS=[[FLOOR+.95,.055,.045,2],[FLOOR+.44,.035,.032,1]];
export const ROOF_Y=2.60, ROOF_HALF=2.15, ROOF_PITCH=.215, ROOF_THICK=.069;
export const RIDGE_HALF=.095, RIDGE_RISE=.095;
export const ATRIUM_AXIS=2.45, ATRIUM_PAD=.085, FLOOR_JOIN_HALF=2.40;
export const walkPort=label=>label===WALK||label===COVERED_WALK;

/** @typedef {'deck'|'cap-rail'|'mid-rail'|'header'|'roof'|'core'|'rib'|'bearing'|'tread'|'stair-rail'|'newel'|'stringer'} SectionRole */
/** @typedef {{kind:'rect',role:SectionRole,u0:number,u1:number,v0:number,v1:number}} RectSection */
/** @typedef {{kind:'roof',role:'roof',half:number,center:number,pitch:number,thickness:number,ridgeHalf:number,ridgeRise:number}} RoofSection */
/** @typedef {ReadonlyArray<RectSection|RoofSection>} Section */

/** @returns {RectSection} */
const rect=(role,u0,u1,v0,v1)=>Object.freeze({kind:'rect',role,u0,u1,v0,v1});
const deck=w=>rect('deck',-w,w,FLOOR-DECK_DEPTH,FLOOR);
const capRail=(u,w,y,hy,role)=>rect(role,u-w,u+w,y-hy,y+hy);
const rails=WALK_RAILS.flatMap(([y,hy,w,m])=>[-1,1].map(s=>capRail(s*RAIL_AXIS,w,y,hy,m===2?'cap-rail':'mid-rail')));
const pads=(axis,half)=>[-1,1].flatMap(x=>[-1,1].map(z=>rect('bearing',x*axis-half,x*axis+half,z*axis-half,z*axis+half)));
const spine=[rect('core',-.49,.49,-.49,.49),
  rect('rib',-.33,.33,-.545,-.49),rect('rib',-.33,.33,.49,.545),
  rect('rib',-.545,-.49,-.33,.33),rect('rib',.49,.545,-.33,.33)];
const zAtShaftTop=delta=>-(delta/STAIR_SLOPE);
const railZ=zAtShaftTop(-STAIR_RAIL_RISE),railZHalf=STAIR_RAIL_HALF/STAIR_SLOPE;
const stringZ=zAtShaftTop(STAIR_STRINGER_DROP),stringZHalf=STAIR_STRINGER_HALF/STAIR_SLOPE;
const crossingPosts=STAIR_POSTS.flatMap(j=>{
  const top=TREAD_RISE*(j+.5)-1.5,high=top+STAIR_RAIL_RISE-STAIR_RAIL_HALF+STAIR_SLOPE*STAIR_POST_HALF;
  return top<0&&high>0?[RUN_HALF-(j+.5)*TREAD_RUN]:[];
});
const shaft=[rect('tread',FLIGHT_AXIS-FLIGHT_HALF,FLIGHT_AXIS+FLIGHT_HALF,-TREAD_RUN,0),
  ...[STAIR_INNER,STAIR_OUTER].flatMap(x=>[
    rect('stair-rail',x-STAIR_RAIL_WIDTH,x+STAIR_RAIL_WIDTH,railZ-railZHalf,railZ+railZHalf),
    ...crossingPosts.map(z=>rect('newel',x-STAIR_POST_HALF,x+STAIR_POST_HALF,z-STAIR_POST_HALF,z+STAIR_POST_HALF)),
  ]),rect('stringer',STAIR_STRINGER_X-STAIR_STRINGER_WIDTH,STAIR_STRINGER_X+STAIR_STRINGER_WIDTH,stringZ-stringZHalf,stringZ+stringZHalf)];

/** @type {Readonly<Record<number, Section>>} */
const SECTION=Object.freeze({
  0:Object.freeze([]),
  [WALK]:Object.freeze([deck(WALK_HALF),...rails]),
  [COVERED_WALK]:Object.freeze([deck(WALK_HALF),...rails,rect('header',-WALK_HALF,WALK_HALF,HEADER_BOTTOM,HEADER_TOP),
    Object.freeze({kind:'roof',role:'roof',half:ROOF_HALF,center:ROOF_Y,pitch:ROOF_PITCH,thickness:ROOF_THICK,
      ridgeHalf:RIDGE_HALF,ridgeRise:RIDGE_RISE})]),
  [HALL]:Object.freeze([deck(HALL_HALF),rect('header',-HALL_HALF,HALL_HALF,HEADER_BOTTOM,HEADER_TOP)]),
  [SHAFT]:Object.freeze(shaft),
  [TIMBER]:Object.freeze(spine),
  [ATRIUM]:Object.freeze(pads(ATRIUM_AXIS,ATRIUM_PAD)),
  [FLOOR_JOIN]:Object.freeze([rect('bearing',-FLOOR_JOIN_HALF,FLOOR_JOIN_HALF,-FLOOR_JOIN_HALF,FLOOR_JOIN_HALF)]),
});

/** The shaft's labels 3-6 encode yaw in topology, not a different set of parts. @returns {Section} */
export function sectionFor(label){
  const section=SECTION[label]??(label>SHAFT&&label<TIMBER?SECTION[SHAFT]:undefined);
  if(!section)throw new RangeError(`Unknown section ${label}`);
  return section;
}

// Helpers for expressing owned stock with CSG rectangles, without fragmenting
// a rebated member into little boxes or changing the orientation of its grain.

export function stockBounds(c,h){return [c.map((v,k)=>v-h[k]),c.map((v,k)=>v+h[k])];}
export function stockSize([lo,hi]){return [lo.map((v,k)=>(v+hi[k])*.5),lo.map((v,k)=>(hi[k]-v)*.5)];}

export function walkGuard(sockets,box,screened=false){
  const cuts=[-CELL/2,-RAIL_AXIS,RAIL_AXIS,CELL/2];
  for(const axis of [0,2])for(const side of [-1,1]){
    const sideAxis=2-axis,wall=!walkPort(sockets[2*sideAxis+Number(side<0)]);
    const runs=[walkPort(sockets[2*axis+1]),wall&&!screened,walkPort(sockets[2*axis])];
    for(let i=0;i<3;i++){
      if(!runs[i])continue;
      const first=i;while(i<2&&runs[i+1])i++;
      for(const [y,hy,w,material] of WALK_RAILS){
        const lap=screened&&wall?RAIL_AXIS-(SCREEN_AXIS+SCREEN_STILE):axis===0?w:-w;
        const lo=cuts[first]-(first>0?lap:0),hi=cuts[i+1]+(i<2?lap:0);
        const c=[0,y,0],h=[w,hy,w];
        c[sideAxis]=side*RAIL_AXIS;c[axis]=(lo+hi)/2;h[axis]=(hi-lo)/2;
        box(c,h,material);
      }
    }
  }
}

export function boxDistance(x,y,z){
  return Math.hypot(Math.max(0,x),Math.max(0,y),Math.max(0,z))+Math.min(0,Math.max(x,y,z));
}
export function frameDistance(x,y,z,end,height,axis,width){
  const a=Math.abs(x),b=Math.abs(z),v=Math.abs(y)-height;
  return Math.min(boxDistance(a-end,v,Math.abs(b-axis)-width),boxDistance(Math.abs(a-axis)-width,v,b-end));
}
