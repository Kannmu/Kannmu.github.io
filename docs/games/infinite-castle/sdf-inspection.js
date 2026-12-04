export const INSPECTION = Object.freeze({ lit: 0, clay: 1, zebra: 2, normals: 3, cells: 4, depth: 5 });

export function parseInspection(value) {
  if (value === '1') return 'clay'; // Preserve links to the original inspection view.
  return Object.hasOwn(INSPECTION, value) ? value : 'lit';
}

export const inspectionWGSL = `
const swatches=array<vec3f,8>(vec3f(.79,.65,.49),vec3f(.55,.30,.27),
  vec3f(.96,.90,.76),vec3f(.44,.52,.63),vec3f(.95,.69,.22),
  vec3f(.98,.84,.46),vec3f(.53,.62,.61),vec3f(.64,.72,.48));
const depthColors=array<vec3f,5>(vec3f(1.,.87,.23),vec3f(.98,.36,.18),
  vec3f(.72,.24,.77),vec3f(.20,.51,.97),vec3f(.13,.81,.66));
fn inspectColor(part:Prim,normal:vec3f,world:vec3f,direction:vec3f,distance:f32,cell:vec3i,shape:u32)->vec3f {
  let tone=min(1.,.68+dot(abs(normal),vec3f(.02,.28,.15))+.055*normal.y);
  switch sc.tick.w {
    case ${INSPECTION.normals}u: {return normal*.5+.5;}
    case ${INSPECTION.zebra}u: {
      let axis=normalize(vec3f(.52,.73,.44));
      // Reflection stripes also have a world-space phase: a parallel face
      // displaced across a joint can shift the band without tilting its normal.
      let phase=dot(axis,6.*reflect(direction,normal)+world*.30);
      let footprint=2.*sc.screen.z/sc.screen.y;
      let grazing=max(.12,abs(dot(normal,direction)));
      let feather=clamp(6.2831853*footprint*(6.+.30*distance/grazing),.04,1.);
      let band=smoothstep(-feather,feather,cos(6.2831853*phase));
      return vec3f(mix(.13,.93,band)*mix(.82,1.,tone));
    }
    case ${INSPECTION.cells}u: {
      let h=spatialHash(cell,shape);
      let hue=f32(h&1023u)/1024.;
      let rgb=clamp(abs(fract(vec3f(hue)+vec3f(0.,.6666667,.3333333))*6.-3.)-1.,vec3f(0.),vec3f(1.));
      return mix(vec3f(.28),vec3f(.96),rgb)*tone;
    }
    case ${INSPECTION.depth}u: {
      // Log distance leaves distinct colors for both close joints and distant decks.
      let level=clamp(log2(1.+distance*4.)*.43,0.,4.);
      let i=min(u32(level),3u);
      return mix(depthColors[i],depthColors[i+1u],level-f32(i));
    }
    default: {
      let kind=select(u32(part.m.x),1u,part.m.x==8.&&normal.y<.5);
      return swatches[kind-1u]*tone;
    }
  }
}
`;
