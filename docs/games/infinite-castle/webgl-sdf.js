import * as T from '../../assets/vendor/three/three.module.js';
import { BAND_BOTTOM, BAND_LEVELS, LEVEL, SIZE, TILE } from './legacy/grid.js';
import { ModuleSdfIndex, moduleSdfAtlas, SDF_DIMENSIONS, SDF_HALF, SDF_RESOLUTION } from './module-sdf.js';

export class GLModuleSdf extends ModuleSdfIndex {
  constructor(renderer) {
    super();
    this.renderer = renderer;
    const { width, height, depth, data } = moduleSdfAtlas();
    this.atlas = new T.Data3DTexture(data, width, height, depth);
    this.atlas.format = T.RGBAIntegerFormat;
    this.atlas.internalFormat = 'RGBA8UI';
    this.atlas.needsUpdate = true;
    this.page = new T.Data3DTexture(new Uint16Array(SIZE * BAND_LEVELS * SIZE), SIZE, BAND_LEVELS, SIZE);
    this.table = new T.Data3DTexture(new Uint16Array(SDF_DIMENSIONS.reduce((a, b) => a * b)), ...SDF_DIMENSIONS);
    for (const texture of [this.page, this.table]) {
      texture.type = T.UnsignedShortType;
      texture.format = T.RedIntegerFormat;
      texture.internalFormat = 'R16UI';
    }
    this.table.needsUpdate = true;
    this.offset = new T.Vector3();
    this.uniforms = {
      uSdfAtlas: { value: this.atlas },
      uSdfCells: { value: this.table },
      uSdfRing: { value: new T.Vector3() },
    };
  }
  upload(anchor) {
    this.update(anchor, (origin, data) => {
      this.page.image.data = data;
      this.renderer.copyTextureToTexture(this.page, this.table, null, this.offset.fromArray(origin));
    }, ring => this.uniforms.uSdfRing.value.fromArray(ring));
  }
  dispose() {
    for (const texture of [this.atlas, this.table, this.page]) texture.dispose();
    this.entries.clear();
  }
}

export const sdfGLSL = /* glsl */ `
uniform highp usampler3D uSdfAtlas,uSdfCells;
uniform ivec3 uSdfRing;
const vec3 sdfCell=vec3(${TILE}.,${LEVEL},${TILE}.);
const ivec3 sdfDimensions=ivec3(${SDF_DIMENSIONS.join(',')});
const ivec3 sdfDistrict=ivec3(${SIZE},${BAND_LEVELS},${SIZE});
const ivec3 sdfHalf=sdfDistrict*${SDF_HALF};
vec3 sdfLocal(vec3 p,uint face) {
  if(face==0u) return vec3(p.x,-p.z,p.y);
  if(face==1u) return vec3(-p.y,p.x,p.z);
  if(face==2u) return vec3(p.x,p.z,-p.y);
  if(face==3u) return vec3(p.y,-p.x,p.z);
  if(face==5u) return vec3(p.x,-p.y,-p.z);
  return p;
}
float sdfVisibility(vec3 p,vec3 direction,float reach) {
  vec3 inv=1./max(abs(direction),vec3(.0001));
  float t=.1;
  for(int step=0;step<6;step++) {
    if(t>reach) break;
    vec3 q=(p+direction*t+vec3(0.,${-BAND_BOTTOM},0.))/sdfCell;
    ivec3 c=ivec3(floor(q));
    if(any(lessThan(c,-sdfHalf))||any(greaterThanEqual(c,sdfHalf))) break;
    ivec3 location=(c+uSdfRing*sdfDistrict+sdfDimensions)%sdfDimensions;
    uint word=texelFetch(uSdfCells,location,0).r;
    uint id=word&63u;
    vec3 f=fract(q);
    vec3 walls=mix(f,1.-f,greaterThanEqual(direction,vec3(0.)))*sdfCell*inv;
    float exitCell=min(walls.x,min(walls.y,walls.z))+.025;
    if(id==0u){t+=exitCell;continue;}
    vec3 local=sdfLocal((f-.5)*sdfCell,(word>>6u)&7u)/sdfCell+.5;
    if(any(greaterThanEqual(abs(local-.5),vec3(.5)))){t+=min(exitCell,.75);continue;}
    ivec3 sampleAt=clamp(ivec3(local*${SDF_RESOLUTION}.),ivec3(0),ivec3(${SDF_RESOLUTION - 1}));
    sampleAt.xy += ivec2(int(id & 7u), int(id >> 3u)) * ${SDF_RESOLUTION};
    uvec4 sampleData=texelFetch(uSdfAtlas,sampleAt,0);
    float along=(sampleData.a&5u)!=0u ? local.x : local.z;
    bool aperture=(((word>>9u)&sampleData.a)!=0u)&&abs(along-.5)<.19;
    float distance=(float(aperture ? sampleData.g : sampleData.r)-128.)/30.;
    if(distance<.03) return mix(.36,.79,smoothstep(.35,max(.36,reach),t));
    t+=min(exitCell,max(.13,distance*.75));
  }
  return 1.;
}
`;
