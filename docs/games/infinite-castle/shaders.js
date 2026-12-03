import { LEVEL } from './legacy/grid.js';
import { POSITION_SCALE } from './legacy/kit-mesh.js';
import { radianceGLSL } from './radiance.js';
import { sdfGLSL } from './webgl-sdf.js';

export const castleAtmosphere = /* glsl */`
vec3 castleAmbient(vec3 n) {
  return mix(vec3(.083,.108,.14),vec3(.16,.132,.107),n.y*.5+.5)+vec3(.14,.069,.025)*(.45+.55*abs(n.y));
}
vec3 atmosphere(vec3 d) {
  float depth = smoothstep(.07, .93, -d.y);
  float axis = max(0., dot(d, vec3(.89, -.34, -.306)));
  float shaft = axis * axis * axis;
  float ribbon = 1. - smoothstep(.02, .76, abs(d.y + .32));
  float coolCeiling = smoothstep(.04, .82, d.y);
  vec3 soot = mix(vec3(.010,.007,.008), vec3(.018,.026,.045), coolCeiling);
  float embers = shaft * shaft * depth;
  vec3 horizon = vec3(.047,.017,.008) * depth;
  vec3 fire = vec3(.145,.044,.014) * embers + vec3(.053,.017,.007) * shaft * ribbon * .35;
  return soot + horizon + fire;
}

// Antiderivative of exp(-clamp(height/H,-1.5,1.5)); the tails remain
// finite across an unlimited vertical world, including horizontal sight lines.
float fogPrimitive(float h) {
  float c=clamp(h,-1.5,1.5);
  return -exp(-c)+(h-c)*exp(-c);
}
float fogIntegral(float a,float b,float y,float slope,float height) {
  if(b<=a) return 0.;
  float lo=(y+slope*a)/height, hi=(y+slope*b)/height;
  float span=hi-lo;
  float average=abs(span)<.002 ? exp(-clamp(.5*(lo+hi),-1.5,1.5))
    : (fogPrimitive(hi)-fogPrimitive(lo))*sign(span)/max(abs(span),.002);
  return (b-a)*average;
}
vec3 castleFogColor(vec3 ray,float distance,float eyeY,float phase) {
  float alt=eyeY+phase+ray.y*min(distance,1600.)*.65;
  vec3 deep=mix(vec3(.077,.018,.012),vec3(.024,.043,.073),smoothstep(-70.,90.,alt));
  return mix(vec3(.058,.046,.054),deep,smoothstep(300.,820.,distance));
}
float castleOpticalDepth(vec3 gaze, float distance, float eyeY, float pointY, float phase, float range) {
  float d=min(distance,range), y=eyeY+phase;
  return .00057*fogIntegral(40.,min(d,300.),y,gaze.y,110.)
    +.00165*fogIntegral(300.,min(d,1600.),y,gaze.y,360.);
}`;

export const palaceVertex = /* glsl */`
attribute float palette;
#ifdef FIXTURE
  attribute float response;
  varying float vResponse;
#endif
varying vec3 vLocal;
varying vec3 vPoint;
varying vec3 vNormal;
varying vec3 vPatternNormal;
varying float vPalette;
void main() {
  vec4 point = vec4(position / ${POSITION_SCALE.toFixed(1)}, 1.);
  vLocal = point.xyz;
  vNormal = normal;
  vPatternNormal = normal;
  #ifdef USE_INSTANCING
    point = instanceMatrix * point;
    mat3 basis=mat3(instanceMatrix);
    vNormal = cross(basis[1],basis[2])*vNormal.x + cross(basis[2],basis[0])*vNormal.y + cross(basis[0],basis[1])*vNormal.z;
  #endif
  #ifdef FIXTURE
    vResponse = response;
  #endif
  vec4 world = modelMatrix * point;
  vPoint = world.xyz;
  vPalette = palette;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const palaceFragment = /* glsl */`
uniform float uRange, uHazePhase, uCastleTime;
#ifdef NEAR_DETAIL
  uniform sampler2D uSurface;
#endif
uniform highp usampler3D uCluster,uClusterEdges;
uniform vec3 uClusterOrigin;
uniform sampler2D uLamps;
#ifdef FIXTURE
  varying float vResponse;
#endif
varying vec3 vLocal;
varying vec3 vPoint;
varying vec3 vNormal;
varying vec3 vPatternNormal;
varying float vPalette;
${castleAtmosphere}
#ifdef CASTLE_TRANSITION
  uniform vec2 uCoverage;
#endif
${radianceGLSL}
${sdfGLSL}
#ifdef NEAR_DETAIL
vec3 surfaceNormal(vec3 n, float height) {
  vec3 dx=dFdx(vPoint), dy=dFdy(vPoint);
  vec3 r1=cross(dy,n), r2=cross(n,dx);
  float det=dot(dx,r1);
  vec3 grad=(dFdx(height)*r1+dFdy(height)*r2)*sign(det)/max(abs(det),1e-8);
  return normalize(n-grad/max(1.,length(grad)*3.2));
}
float schlickWeight(float cosTheta) {
  float m = clamp(1. - cosTheta, 0., 1.);
  return m * m * m * m * m;
}
vec3 ggxSpecular(vec3 n, vec3 v, vec3 l, float roughness, vec3 f0) {
  vec3 h = normalize(v + l);
  float NoV = max(dot(n, v), .001), NoL = max(dot(n, l), 0.);
  float NoH = max(dot(n, h), .001), VoH = max(dot(v, h), .001);
  float a = roughness * roughness, a2 = a * a;
  float d = NoH * NoH * (a2 - 1.) + 1.;
  float D = a2 / max(3.14159265 * d * d, .001);
  float k = (roughness + 1.) * (roughness + 1.) * .125;
  float Gv = NoV / (NoV * (1. - k) + k), Gl = NoL / (NoL * (1. - k) + k);
  return D * Gv * Gl * mix(f0, vec3(1.), schlickWeight(VoH)) / (4. * NoV);
}
#endif

float lineIntegral(float x,float duty) {
  return floor(x)*duty+min(fract(x),duty);
}
float groove(float x,float width) {
  float f=max(fwidth(x),.001),u=x+width;
  return clamp((lineIntegral(u+.5*f,2.*width)-lineIntegral(u-.5*f,2.*width))/f,0.,1.);
}
void main() {
  #ifdef CASTLE_TRANSITION
  float coverage=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
  if(coverage < uCoverage.x || coverage >= uCoverage.y) discard;
  #endif
  vec3 geometricNormal = normalize(vNormal);
  vec3 n = geometricNormal;
  vec3 ray = vPoint - cameraPosition;
  float eyeDistance = length(ray);
  vec3 gaze = ray / max(eyeDistance, .0001);
  float mat = floor((vPalette+.001)*.125);
  float shadeCode=clamp(vPalette-mat*8.,0.,7.);
  float shade = .73 + shadeCode * .056;
  // Texture axes live in object space, including rotated sliding leaves.
  vec3 axes=abs(normalize(vPatternNormal));
  vec2 wall=axes.y>max(axes.x,axes.z) ? vLocal.xz : axes.x>axes.z ? vLocal.zy : vLocal.xy;
  bool upright = axes.y < .55;
  vec2 uv = upright ? wall : vLocal.xz;
  vec3 base = vec3(.069,.034,.022);
  vec3 emit = vec3(0.);
  #ifdef NEAR_DETAIL
    float polish = .17;
    float cavity = 1.;
    // One mipmapped fetch: cedar grain, paper fibers and fired-clay relief in RGB.
    vec2 sampleAt = uv * vec2(.375,.625);
    if (upright && mat == 0.) sampleAt = wall.yx * vec2(.625,.875);
    if (mat == 4. || mat == 5. || mat == 11.) sampleAt = wall * .833333;
    vec3 surface = texture2D(uSurface, sampleAt).rgb;
    float grain = (surface.r - .5) * 2.;
    float relief = (mat==3. || mat==8.) ? surface.b*.018 : (mat==4. || mat==5. || mat==6. || mat==9.) ? surface.g*.003 : surface.r*.010;
  #endif
  if (mat == 1.) {
    base = vec3(.130,.066,.037);
    #ifdef NEAR_DETAIL
      float row = floor(uv.y * 4.);
      float joint = groove(uv.y * 4., .026);
      float end = groove(uv.x * .50 + fract(row * .333333), .010);
      relief -= joint * .009 + end * .004;
      base *= (.91 + .095 * cos(row * 2.0944)) * (1. + grain * .35);
      cavity = 1. - joint * .53 - end * .30;
      polish = .51 * (1. - joint * .8) * (1. + grain * .31);
    #else
      // Wide joints read from below even after the geometry and texture LODs change.
      if (n.y < -.55) base *= 1. - .31 * groove(uv.y * 1.25, .038) - .18 * groove(uv.x * .25, .025);
    #endif
  } else if (mat == 2.) {
    base = vec3(.153,.035,.025);
    #ifdef NEAR_DETAIL
      base *= 1. + grain * .17;
      polish = .77 + grain * .16;
    #endif
  } else if (mat == 3.) {
    base = vec3(.039,.035,.043);
    #ifdef NEAR_DETAIL
      vec2 roof = abs(n.x) > abs(n.z) ? vLocal.zx : vLocal.xz;
      float rib = groove(roof.x * 4.5, .15);
      float lap = groove(roof.y * 2.25, .040);
      float crest = groove(roof.x * 4.5 - .13, .07);
      relief += rib * .018 + crest * .008 - lap * .008;
      base *= (.80 + rib * .48 + crest * .15) * (.79 + surface.b * .46);
      cavity = 1. - lap * .36;
      polish = .19 + crest * .38;
    #endif
  } else if (mat == 4. || mat == 5.) {
    float bar = groove(wall.x * 2.5, .047);
    float rail = groove(wall.y * 2.380952, .037);
    float casing = groove(wall.x * .833333, .039);
    float pane = 1. - max(max(bar, rail), casing);
    float bay = floor(wall.x * .833333);
    float seed=fract(sin(bay*83.21+floor(vPalette+.01)*1.71)*4375.13);
    vec2 candle=vec2(fract(wall.x*.833333)-(.28+.40*seed),fract(wall.y*.47619)-.35);
    float flicker=.90+.064*sin(uCastleTime*2.7+seed*32.)+.036*sin(uCastleTime*4.3+seed*51.);
    float diffusion=(.24+.92*exp(-dot(candle*vec2(2.6,2.1),candle*vec2(2.6,2.1))))*flicker;
    float varied=.57+.43*seed;
    #ifdef NEAR_DETAIL
      float fibers=groove(wall.x*167.+.25*sin(wall.y*13.),.13)+groove(wall.y*119.+.18*sin(wall.x*21.),.10);
      diffusion *= (.76+surface.g*.46)*(1.-.18*fibers);
      float seam=max(groove(wall.x*2.5,.090),groove(wall.y*2.380952,.074));
      diffusion*=1.-.52*seam;
      relief+=(1.-pane)*.015-.011*seam;
      polish = .07;
    #endif
    emit = vec3(1.02,.58,.256) * pane * varied * diffusion * (mat == 4. ? .84 : .036);
    base = mix(vec3(.023,.009,.005), vec3(.116,.073,.043), pane);
  } else if (mat == 6.) {
    base = vec3(.18,.077,.029);
    float paperShade = .83 + .17 * (1. - abs(fract(vLocal.y * 1.19) * 2. - 1.));
    emit = mix(vec3(.48,.225,.040),vec3(3.35,1.05,.20),smoothstep(0.,1.,shadeCode/7.))*paperShade;
    #ifdef NEAR_DETAIL
      emit *= .85 + surface.g * .27;
    #endif
  } else if (mat == 7.) {
    base = vec3(.228,.107,.041);
    #ifdef NEAR_DETAIL
      base *= .75 + surface.b * .51;
      polish = .93;
    #endif
  } else if (mat == 8.) {
    base = vec3(.105,.080,.066);
    #ifdef NEAR_DETAIL
      base *= .52 + surface.b * .98;
      polish = .07;
    #endif
  } else if (mat == 9.) {
    base = vec3(.188,.126,.069);
    #ifdef NEAR_DETAIL
      float edge = max(groove(uv.x * .666667, .024), groove(uv.y * 1.25, .034));
      float weave = groove(uv.y * 38., .16);
      relief += weave * .001 - edge * .004;
      base *= (.82 + surface.g * .36) * (1. - .12 * weave);
      cavity = 1. - edge * .66;
      polish = .04;
    #endif
  } else if (mat == 10.) {
    base = vec3(.090,.047,.029);
    #ifdef NEAR_DETAIL
      base *= 1. + grain * .21;
    #endif
  } else if (mat == 11.) {
    base = vec3(.55,.38,.20);
    emit = vec3(.11,.072,.036);
    #ifdef NEAR_DETAIL
      base *= .70 + surface.g * .62;
      polish = 0.;
    #endif
  } else if (mat == 12.) {
    base = vec3(.077,.035,.022);
    #ifdef FIXTURE
      emit = vec3(2.4,.74,.12) * (.024 + vResponse * .94);
    #endif
  } else {
    #ifdef NEAR_DETAIL
      base *= 1. + grain * .34;
    #endif
  }
  #ifdef NEAR_DETAIL
    float detail=1.-smoothstep(43.,105.,eyeDistance);
    float footprint=max(fwidth(uv.x),fwidth(uv.y));
    float variance=dot(dFdx(geometricNormal),dFdx(geometricNormal))+dot(dFdy(geometricNormal),dFdy(geometricNormal));
    float specAA=max(smoothstep(.02,.24,footprint),smoothstep(.005,.15,variance));
    n=surfaceNormal(geometricNormal,relief*detail*(1.-.55*specAA));
    polish*=detail*(1.-.72*specAA);
  #endif
  float upper = max(n.y, 0.);
  vec3 light=castleAmbient(n);
  vec3 dominantDirect=vec3(0.);
  vec3 reflection = vec3(0.);
  #ifdef NEAR_DETAIL
    float floorHeight = fract(vLocal.y / ${LEVEL.toFixed(1)} + .003);
    float join = smoothstep(0., .15, floorHeight) * smoothstep(0., .12, 1. - floorHeight);
    cavity *= upright ? .77 + .23 * join : .94 + .06 * upper;
  #endif
    vec3 clusterPoint=(vPoint-uClusterOrigin)/4.;
    ivec3 cell=ivec3(floor(clusterPoint));
    bool inside=all(greaterThanEqual(cell,ivec3(0))) && all(lessThan(cell,ivec3(32,16,32)));
    uvec4 ids=texelFetch(uCluster,clamp(cell,ivec3(0),ivec3(31,15,31)),0);
    // At cluster boundaries only unshared IDs fade. A shared lamp therefore
    // retains its power even when two adjacent cells rank it differently.
    vec3 side=fract(clusterPoint)-.5;
    vec3 blend=smoothstep(vec3(0.),vec3(.20),.5-abs(side));
    uvec4 edgeMask=texelFetch(uClusterEdges,clamp(cell,ivec3(0),ivec3(31,15,31)),0);
    for (int i = 0; i < 4; i++) {
      if(!inside || ids[i]==65535u) break;
      vec4 source=texelFetch(uLamps,ivec2(int(ids[i]),0),0);
      vec3 toward = source.xyz - vPoint;
      float d = dot(toward, toward);
      if(d>=256. || source.w<=0. || dot(geometricNormal,toward)<=0.) continue;
      uint mask=edgeMask[i];
      float influence=((mask & (side.x<0.?1u:2u))!=0u?1.:blend.x)
        *((mask & (side.y<0.?4u:8u))!=0u?1.:blend.y)*((mask & (side.z<0.?16u:32u))!=0u?1.:blend.z);
      float lamp = influence * source.w * (1. - smoothstep(120., 256., d)) / (1. + d * .32);
      if(lamp<=0.) continue;
      vec3 l = toward * inversesqrt(max(d, .001));
      float diffuse = max(dot(n,l), 0.);
      float visibility=1.;
      if(i==0) visibility=sdfVisibility(vPoint+geometricNormal*.32,l,max(.4,sqrt(d)-.35));
      float opacity=max(castleVoxelAt(vPoint+geometricNormal*.28+toward*.35).a,
                        castleVoxelAt(vPoint+geometricNormal*.28+toward*.67).a);
      visibility*=1.-.72*opacity*uCastleVoxelEnabled;
      vec3 direct=vec3(3.20,1.56,.60)*lamp*diffuse*visibility;
      light+=direct;
      if(i==0) dominantDirect=direct;
      #ifdef NEAR_DETAIL
      vec3 f0=mat==7. ? vec3(.63,.35,.15) : vec3(.045);
      reflection += vec3(1.6,.81,.36)*lamp*visibility*ggxSpecular(n,-gaze,l,.36+(1.-polish)*.46,f0);
      #endif
    }
  #ifdef NEAR_DETAIL
    base *= cavity;
    reflection *= polish;
  #endif
  float ambientOcclusion=sdfVisibility(vPoint+geometricNormal*.32,geometricNormal,2.1);
  light+=indirectDiffuse(vPoint,n)*mix(.66,1.,ambientOcclusion);
  #ifdef NEAR_DETAIL
    if(polish>.4) reflection += traceReflection(vPoint,n,reflect(gaze,n))*polish*(.07+.22*schlickWeight(max(0.,dot(n,-gaze))));
  #endif
  float optical=castleOpticalDepth(gaze, eyeDistance, cameraPosition.y, vPoint.y, uHazePhase, uRange);
  vec3 solid=(base*light)*shade+reflection;
  float trans=exp(-optical);
  vec3 hdr=mix(castleFogColor(gaze,eyeDistance,cameraPosition.y,uHazePhase),solid,trans)+emit*shade*sqrt(trans);
  vec3 lum=vec3(.2126,.7152,.0722);
  float directShare=clamp(dot(base*shade*dominantDirect*trans,lum)/max(.0001,dot(hdr,lum)),0.,1.);
  gl_FragColor=vec4(hdr,directShare);
}`;

export const skyVertex = /* glsl */`
varying vec2 vRay;
void main() {
  vRay = position.xy;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_Position = vec4(position.xy, 0., 1.);
  #else
    gl_Position = vec4(position.xy, 1., 1.);
  #endif
}`;
export const skyFragment = /* glsl */`
uniform mat4 uCamera;
uniform vec2 uLens;
uniform float uHazePhase;
varying vec2 vRay;
${castleAtmosphere}
void main() {
  vec3 ray = normalize(vec3(vRay * uLens, -1.));
  vec3 d=normalize(mat3(uCamera)*ray);
  float tau=castleOpticalDepth(d,1600.,cameraPosition.y,cameraPosition.y+d.y*1600.,uHazePhase,1600.);
  gl_FragColor=vec4(mix(castleFogColor(d,1600.,cameraPosition.y,uHazePhase),atmosphere(d),exp(-tau)),0.);
}`;

export const glowVertex = /* glsl */`
attribute float radius;
uniform float uPixels;
uniform float uGlowRange;
varying float vFade;
varying float vCore;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  float d = max(-mv.z, .5);
  // Pull the halo to the face of the lamp, not past the surrounding floor.
  mv.xyz *= 1. - .18 * radius / d;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPixels * radius * 1.58 / d, 1., 64.);
  vFade = smoothstep(.65, 2.2, d) * (1. - smoothstep(uGlowRange * .58, uGlowRange, d));
  vCore = smoothstep(14., 32., d);
}`;
export const glowFragment = /* glsl */`
varying float vFade;
varying float vCore;
void main() {
  vec2 offset = gl_PointCoord - .5;
  float skirt = max(0., 1. - dot(offset, offset) * 4.);
  float paper = (1. - smoothstep(.09, .18, max(abs(offset.x) * 1.33, abs(offset.y)))) * vCore;
  gl_FragColor = vec4(mix(vec3(.56,.24,.055), vec3(1.48,.53,.105), paper),
    (skirt * skirt * skirt * .23 + paper * .46) * vFade);
}`;
