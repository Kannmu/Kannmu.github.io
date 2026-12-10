import { ATRIUM, HALL, TIMBER, OPEN_WALK, COVERED_WALK, FLOOR_JOIN, SHAFT, hash, modules } from './sdf-lattice.js';
import { shapes } from './sdf-assembly.js';
import { CHAMFER, FRAME, FLIGHT, HANDRAIL, GABLE } from './sdf-joinery.js';
import {ROOF, TURNED, EAVE} from './sdf-kernel.js';

// Keep the original URL and shader IDs stable. Later views are grouped by source.
export const INSPECTION = Object.freeze({ lit: 0, clay: 1, zebra: 2, normals: 3, cells: 4, depth: 5,
  parts: 6, solids: 7, facing: 8, overlap: 9, atlas: 10,
  modules: 11, orientation: 12, variants: 13, sockets: 14, density: 15, degree: 16,
  steps: 17, 'ray-end': 18, albedo: 19, roughness: 20, emission: 21, occlusion: 22,
  direct: 23, indirect: 24, specular: 25, shadow: 26, reconstruct: 27 });
export const inspectionNames = Object.keys(INSPECTION);
export const lightingView = mode => mode >= INSPECTION.direct && mode <= INSPECTION.shadow;
export const rayEnds = Object.freeze(['hit', 'unloaded', 'range', 'budget']);
export const primitiveKinds = Object.freeze(['box', 'cylinder', 'repeat', 'chamfer', 'frame', 'flight', 'handrail', 'gable', 'roof', 'turned', 'difference', 'blend']);
export const moduleFamilies = Object.freeze([...new Set(modules.map(m => m.family))]);

const heat = ['#253568', '#467bdb', '#4ad4ba', '#f4da6c', '#f36f64'];
const signed = ['#4f9ef5', '#282c35', '#f2ab4f'];
const materials = ['#c9a67d', '#8c4d45', '#f5e6c2', '#7085a1', '#f2b038', '#fad675', '#879e9c', '#a3b87a'];
const finishes = ['#ff4bb0', ...heat];
const depth = ['#ffde3b', '#fa5c2e', '#b83dc4', '#3382f7', '#21cfa8'];
const solids = ['#6bafea', '#a690fb', '#52d1bd', '#f1c257', '#ec8858', '#f58fb1', '#b7df56', '#f06e7a', '#b9c9de', '#fbab4c', '#ce7bf0', '#43c1d9'];
const facing = ['#fb55a7', '#eac65c', '#47c9c4'];
const overlap = ['#29344a', '#f1c75b', '#fa548c'];
const families = ['#25304a', '#4ed3be', '#f7be57', '#c19af7', '#6fa6f3', '#f67881', '#ef965a', '#eb91c1', '#b3dd70', '#e2e8f4', '#91beef', '#dbb991'];
const orientation = ['#57c6df', '#f6c350', '#d289f0', '#80d68d', '#ff4bb0'];
const variants = ['#6d87aa', '#f9bd51', '#52d8bd', '#ef7a9e'];
const sockets = ['#212938', '#617899', '#58cce4', '#efc158', '#a992f5', '#dd8755', '#7ed791', '#8f557c', '#ff4c89', '#a1b6ff', '#e7e2c0'];
const ends = ['#55cbb2', '#8f557c', '#405a7c', '#f5be56'];
const shadows = ['#222938', '#4f63ca', '#e9a34f', '#73e2b9'];
const background = '#171c24';
const partColorSalt = 0x6e2d115d;
const partSwatches = [0, 1, 2].map(slot => {
  const hue = (hash(slot, 0, 0, partColorSalt) & 1023) / 1024;
  return '#' + [0, 2 / 3, 1 / 3].map(offset => {
    const channel = Math.max(0, Math.min(1, Math.abs(((hue + offset) % 1) * 6 - 3) - 1));
    return Math.round(255 * (.28 + .68 * channel)).toString(16).padStart(2, '0');
  }).join('');
});

export const inspectionPalettes = Object.freeze({
  clay: materials, zebra: ['#212121', '#ededed'], normals: ['#ff8080', '#80ff80', '#8080ff'],
  cells: ['#60c2cf', '#52294f'], depth, parts: partSwatches, solids,
  facing, overlap, atlas: signed, modules: families.slice(1), orientation, variants, sockets, density: signed,
  degree: ['#242c42', ...heat], steps: heat, 'ray-end': ends, albedo: ['#803d2a', '#eee3b9'],
  roughness: finishes, emission: heat, occlusion: heat, direct: heat, indirect: heat, specular: heat,
  shadow: shadows, reconstruct: heat,
});

export function parseInspection(value) {
  if (value === '1') return 'clay'; // Preserve links to the original inspection view.
  return Object.hasOwn(INSPECTION, value) ? value : 'lit';
}

const rgb = hex => `vec3f(${[1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(6))})`;
const palette = (name, colors) => `const ${name}=array<vec3f,${colors.length}>(${colors.map(rgb).join(',')});`;

export const debugPalettesWGSL = `
${palette('heatColors', heat)}
${palette('signedColors', signed)}
${palette('shadowColors', shadows)}
const inspectBackground=${rgb(background)};
fn heat(value:f32)->vec3f {
  let t=clamp(value,0.,1.)*4.;let i=min(u32(t),3u);
  return mix(heatColors[i],heatColors[i+1u],t-f32(i));
}
fn signedHeat(value:f32,negative:f32,positive:f32)->vec3f {
  if(value<0.){return mix(signedColors[1],signedColors[0],clamp(-value/negative,0.,1.));}
  return mix(signedColors[1],signedColors[2],clamp(value/positive,0.,1.));
}
`;

export const inspectionWGSL = debugPalettesWGSL + `
${palette('swatches', materials)}
${palette('depthColors', depth)}
${palette('solidColors', solids)}
${palette('facingColors', facing)}
${palette('overlapColors', overlap)}
${palette('familyColors', families)}
${palette('orientationColors', orientation)}
${palette('variantColors', variants)}
${palette('socketColors', sockets)}
${palette('endColors', ends)}
const familyOf=array<u32,${modules.length}>(${modules.map(m => `${moduleFamilies.indexOf(m.family)}u`).join(',')});
const variantOf=array<u32,${shapes.length}>(${shapes.map(m => `${+(m.sockets[2]===FLOOR_JOIN)+2*+(m.sockets[3]===FLOOR_JOIN)}u`).join(',')});
const socketOf=array<u32,${modules.length}>(${modules.map(m=>`${m.sockets.reduce((n,s,i)=>n|(s<<(4*i)),0)}u`).join(',')});
fn socket(word:u32,f:u32)->u32 {
  let rot=(word>>6)&3u;let id=(word&63u)|((word>>2)&448u);let local=faceId(toLocal(rot,vec3f(face(f))));
  let label=(socketOf[id]>>(4u*local))&15u;return select(label,label+rot,label==${SHAFT}u);
}
fn solidKind(index:u32,part:Prim,p:vec3f)->u32 {
  if(operands(part)>0u){let d=oneShape(part,p);if(expression(index,p)>d+.0001){return 10u;}if(expression(index,p)<d-.0001){return 11u;}}
  switch primKind(part) {
    case ${CHAMFER}u:{return 3u;}
    case ${FRAME}u:{return 4u;}
    case ${FLIGHT}u:{return 5u;}
    case ${HANDRAIL}u:{return 6u;}
    case ${GABLE}u:{return 7u;}
    case ${EAVE}u:{return 7u;}
    case ${ROOF}u:{return 8u;}
    case ${TURNED}u:{return 9u;}
    default:{return select(u32(part.c.w)&1u,2u,part.m.z>0.);}
  }
}
fn idColor(id:u32)->vec3f {
  let hue=f32(spatialHash(vec3i(i32(id),0,0),${partColorSalt}u)&1023u)/1024.;
  let rgb=clamp(abs(fract(vec3f(hue)+vec3f(0.,.6666667,.3333333))*6.-3.)-1.,vec3f(0.),vec3f(1.));
  return mix(vec3f(.28),vec3f(.96),rgb);
}
fn nearestFace(point:vec3f)->u32 {
  let a=abs(point);var axis=0u;
  if(a.y>a[axis]){axis=1u;}
  if(a.z>a[axis]){axis=2u;}
  return 2u*axis+u32(point[axis]<0.);
}
fn socketColor(trace:Trace,offset:vec3f)->vec3f {
  let f=nearestFace(offset);
  if(abs(offset[f/2u])<2.4){return socketColors[0];}
  let neighbor=resident(trace.cell+face(f));
  if(neighbor.x==0xffffffffu){return socketColors[7];}
  let label=socket(trace.word.y,f);
  if(socket(neighbor.y,f^1u)!=label){return socketColors[8];}
  switch label {
    case 0u:{return socketColors[1];}
    case ${OPEN_WALK}u:{return socketColors[2];}
    case ${COVERED_WALK}u:{return socketColors[9];}
    case ${FLOOR_JOIN}u:{return socketColors[10];}
    case ${HALL}u:{return socketColors[3];}
    case ${TIMBER}u:{return socketColors[5];}
    case ${ATRIUM}u:{return socketColors[6];}
    default:{return socketColors[4];}
  }
}
fn coverCounts(id:u32,index:u32,p:vec3f,normal:vec3f,fixtures:bool)->vec2u {
  // Both solids must contain the same point. An adjacent shoulder or thin
  // sheet on the far side of the winning member is not a penetration.
  let inside=p-normal*.003;let inOwner=expression(index,inside)<-.0001;
  let header=tree[id];var j=u32(header.low.w);var counts=vec2u(0);
  while(j<u32(header.high.w)){
    let node=tree[j];
    if(any(p<nodeMin(node)-vec3f(.003))||any(p>nodeMax(node)+vec3f(.003))){j=nextNode(node,j);continue;}
    if(node.low.w>0.){
      let i=leafIndex(node);let other=prims[i];
      if(i!=index&&(fixtures||(u32(other.c.w)&2u)==0u)){
        counts+=vec2u(u32(inOwner&&expression(i,inside)<-.0001),u32(expression(i,p)<-.0001));
      }
    }
    j++;
  }
  return counts;
}
fn inspectMiss(trace:Trace)->vec3f {
  switch sc.tick.w {
    case ${INSPECTION.cells}u:{if(trace.stop==1u){return vec3f(.32,.16,.31);}}
    case ${INSPECTION.steps}u:{return heat(f32(trace.visits)/f32(PRIMARY_STEPS));}
    case ${INSPECTION['ray-end']}u:{return endColors[trace.stop];}
    case ${INSPECTION.sockets}u:{if(trace.stop==1u){return socketColors[7];}}
    default:{}
  }
  return inspectBackground;
}
fn inspectColor(trace:Trace,part:Prim,local:vec3f,localNormal:vec3f,normal:vec3f,world:vec3f,direction:vec3f)->vec3f {
  let distance=trace.hit.x;
  let orientation=(trace.word.x>>16)&31u;
  let id=trace.word.x&65535u;
  let tone=min(1.,.68+dot(abs(normal),vec3f(.02,.28,.15))+.055*normal.y);
  switch sc.tick.w {
    case ${INSPECTION.normals}u: {return normal*.5+.5;}
    case ${INSPECTION.zebra}u: {
      let axis=normalize(vec3f(.52,.73,.44));
      let phase=dot(axis,6.*reflect(direction,normal)+world*.30);
      let footprint=2.*sc.screen.z/sc.screen.y;
      let grazing=max(.12,abs(dot(normal,direction)));
      let feather=clamp(6.2831853*footprint*(6.+.30*distance/grazing),.04,1.);
      let band=smoothstep(-feather,feather,cos(6.2831853*phase));
      return vec3f(mix(.13,.93,band)*mix(.82,1.,tone));
    }
    case ${INSPECTION.cells}u: {
      let h=spatialHash(trace.cell,trace.word.x);
      let hue=f32(h&1023u)/1024.;
      let rgb=clamp(abs(fract(vec3f(hue)+vec3f(0.,.6666667,.3333333))*6.-3.)-1.,vec3f(0.),vec3f(1.));
      return mix(vec3f(.28),vec3f(.96),rgb)*tone;
    }
    case ${INSPECTION.depth}u: {
      let level=clamp(log2(1.+distance*4.)*.43,0.,4.);
      let i=min(u32(level),3u);
      return mix(depthColors[i],depthColors[i+1u],level-f32(i));
    }
    case ${INSPECTION.parts}u:{return idColor(u32(trace.hit.y)-spans[id].x)*tone;}
    case ${INSPECTION.solids}u:{return solidColors[solidKind(u32(trace.hit.y),part,local)]*tone;}
    case ${INSPECTION.facing}u:{
      let angle=dot(normal,-direction);
      if(angle<-.035){return facingColors[0];}
      if(angle<=.035){return facingColors[1];}
      return mix(facingColors[2]*.55,facingColors[2],angle);
    }
    case ${INSPECTION.overlap}u:{
      let counts=coverCounts(id,u32(trace.hit.y),local,localNormal,hasFixtures(trace.word.y));
      return overlapColors[select(u32(counts.x>0u),2u,counts.y>0u)]*tone;
    }
    case ${INSPECTION.atlas}u:{return signedHeat(atlasAt(id,local),.15,.15);}
    case ${INSPECTION.modules}u:{return familyColors[familyOf[id]]*tone;}
    case ${INSPECTION.orientation}u:{return orientationColors[min(orientation,4u)]*tone;}
    case ${INSPECTION.variants}u:{return variantColors[variantOf[id]]*tone;}
    case ${INSPECTION.sockets}u:{return socketColor(trace,world-(vec3f(trace.cell)+.5)*6.);}
    case ${INSPECTION.density}u:{return signedHeat(broad(vec3f(trace.cell)),.5,.65)*tone;}
    case ${INSPECTION.degree}u:{
      var degree=0u;
      for(var f=0u;f<6u;f++){
        let kind=socket(trace.word.y,f);
        if((kind>0u&&kind<${TIMBER}u)||kind==${COVERED_WALK}u){degree++;}
      }
      if(degree==0u){return vec3f(.141,.173,.259);}
      return heat(f32(degree-1u)*.25)*tone;
    }
    case ${INSPECTION.steps}u:{return heat(f32(trace.visits)/f32(PRIMARY_STEPS));}
    case ${INSPECTION['ray-end']}u:{return endColors[0];}
    case ${INSPECTION.albedo}u:{
      let rgb=material(part,local,world,localNormal,distance,trace.word.y).rgb;
      return select(rgb*12.92,1.055*pow(rgb,vec3f(1./2.4))-.055,rgb>vec3f(.0031308));
    }
    case ${INSPECTION.roughness}u:{
      let coat=material(part,local,world,localNormal,distance,trace.word.y).w;
      if(coat>=0.){return ${rgb(finishes[0])};}
      return heat((roughnessOf(coat)-.18)/.72);
    }
    case ${INSPECTION.emission}u:{return heat(material(part,local,world,localNormal,distance,trace.word.y).w/2.05);}
    case ${INSPECTION.occlusion}u:{return heat(ambientFactor(world,normal,distance));}
    default:{return swatches[materialKind(part,localNormal)-1u]*tone;}
  }
}
`;
