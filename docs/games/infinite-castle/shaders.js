import { LEVEL } from '../foldlight/grid.js';
import { POSITION_SCALE } from '../foldlight/kit-mesh.js';
import { radianceGLSL } from './radiance.js';
import { ddgiGLSL } from './ddgi.js';

export const castleAtmosphere = /* glsl */`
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

// Integrate layered density along the ray. Match the absolute phase across bands.
float castleOpticalDepth(vec3 gaze, float distance, float eyeY, float pointY, float phase, float range) {
  float mist=max(distance-7.,0.)/range;
  float depth=mist*(1.55+max(-gaze.y,0.)*.6)+mist*mist*1.35;
  float halfSpan=(pointY-eyeY)*.5*6.2831853/44.;
  float midHeight=(pointY+eyeY)*.5+phase;
  float layer=.5+.5*cos(midHeight*6.2831853/44.)*(abs(halfSpan)<.001?1.:sin(halfSpan)/halfSpan);
  return depth*(.8+.38*layer);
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
varying float vPalette;
void main() {
  vec4 point = vec4(position / ${POSITION_SCALE.toFixed(1)}, 1.);
  vLocal = point.xyz;
  vNormal = normal;
  #ifdef USE_INSTANCING
    point = instanceMatrix * point;
    vNormal = mat3(instanceMatrix) * vNormal;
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
uniform float uRange, uHazePhase;
#ifdef NEAR_DETAIL
  uniform sampler2D uSurface;
  uniform highp usampler3D uCluster,uClusterEdges;
  uniform vec3 uClusterOrigin;
  uniform sampler2D uLamps;
#endif
#ifdef FIXTURE
  varying float vResponse;
#endif
varying vec3 vLocal;
varying vec3 vPoint;
varying vec3 vNormal;
varying float vPalette;
${castleAtmosphere}
uniform vec2 uCoverage;
#ifdef NEAR_DETAIL
${ddgiGLSL}
${radianceGLSL}
vec3 surfaceNormal(vec3 n, float height) {
  vec3 dx=dFdx(vPoint), dy=dFdy(vPoint);
  vec3 r1=cross(dy,n), r2=cross(n,dx);
  float det=dot(dx,r1);
  vec3 grad=(dFdx(height)*r1+dFdy(height)*r2)*sign(det)/max(abs(det),1e-8);
  return normalize(n-grad/max(1.,length(grad)*2.5));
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

float groove(float x, float width) {
  float footprint = max(fwidth(x), .008);
  float band = abs(fract(x + .5) - .5);
  float line = 1. - smoothstep(width - footprint * .45, width + footprint * .45, band);
  return mix(line, width * 2., smoothstep(.30, .87, footprint));
}
void main() {
  float coverage=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
  if(coverage < uCoverage.x || coverage >= uCoverage.y) discard;
  vec3 geometricNormal = normalize(vNormal);
  vec3 n = geometricNormal;
  vec3 ray = vPoint - cameraPosition;
  float eyeDistance = length(ray);
  vec3 gaze = ray / max(eyeDistance, .0001);
  float mat = floor(vPalette * .125 + .01);
  float shade = .73 + mod(vPalette, 8.) * .056;
  vec2 wall = vec2(abs(n.x) > .5 ? vLocal.z : vLocal.x, vLocal.y);
  bool upright = abs(n.y) < .55;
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
    float varied = .60 + .40 * fract(bay * .618034 + vPalette * .371);
    float diffusion = .72 + .28 * (1. - abs(fract(wall.y * .47619) * 2. - 1.));
    #ifdef NEAR_DETAIL
      diffusion *= .78 + surface.g * .44;
      diffusion *= 1. - groove(wall.x * 2.5, .12) * .19;
      polish = .07;
    #endif
    emit = vec3(1.02,.58,.256) * pane * varied * diffusion * (mat == 4. ? .84 : .036);
    base = mix(vec3(.044,.018,.012), vec3(.116,.073,.043), pane);
  } else if (mat == 6.) {
    base = vec3(.18,.077,.029);
    float paperShade = .83 + .17 * (1. - abs(fract(vLocal.y * 1.19) * 2. - 1.));
    emit = vec3(2.22,1.30,.53) * paperShade;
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
    n=surfaceNormal(geometricNormal,relief);
  #endif
  float upper = max(n.y, 0.);
  float lower = max(-n.y, 0.);
  float edgeLight = max(0., dot(n, vec3(-.337,.83,.443)));
  vec3 light = vec3(.44,.355,.34) + vec3(.73,.53,.36) * edgeLight + vec3(.21,.22,.33) * lower;
  vec3 reflection = vec3(0.);
  #ifdef NEAR_DETAIL
    float floorHeight = fract(vLocal.y / ${LEVEL.toFixed(1)} + .003);
    float join = smoothstep(0., .15, floorHeight) * smoothstep(0., .12, 1. - floorHeight);
    cavity *= upright ? .77 + .23 * join : .94 + .06 * upper;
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
      float visibility = lampVisibility(vPoint,geometricNormal,source.xyz);
      light += vec3(3.20,1.56,.60) * lamp * diffuse * visibility;
      vec3 f0=mat==7. ? vec3(.63,.35,.15) : vec3(.045);
      reflection += vec3(1.6,.81,.36)*lamp*visibility*ggxSpecular(n,-gaze,l,.23+(1.-polish)*.58,f0);
    }
    base *= cavity;
    reflection *= polish;
  #endif
  #ifdef NEAR_DETAIL
    vec3 indirect = indirectDiffuse(vPoint, n);
    light += sampleCastleDDGI(vPoint, n, indirect);
    if(polish>.4) reflection += traceReflection(vPoint,n,reflect(gaze,n))*polish*(.07+.22*schlickWeight(max(0.,dot(n,-gaze))));
  #endif
  float optical=castleOpticalDepth(gaze, eyeDistance, cameraPosition.y, vPoint.y, uHazePhase, uRange);
  vec3 solid=(base*light)*shade+reflection;
  gl_FragColor=vec4(mix(atmosphere(gaze),solid,exp(-optical))+emit*shade*exp(-optical*.5),1.);
}`;

export const skyVertex = /* glsl */`
varying vec2 vRay;
void main() {
  vRay = position.xy;
  gl_Position = vec4(position.xy, 1., 1.);
}`;
export const skyFragment = /* glsl */`
uniform mat4 uCamera;
uniform vec2 uLens;
varying vec2 vRay;
${castleAtmosphere}
void main() {
  vec3 ray = normalize(vec3(vRay * uLens, -1.));
  gl_FragColor = vec4(atmosphere(normalize(mat3(uCamera) * ray)), 1.);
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
  gl_FragColor = vec4(mix(vec3(.99,.50,.23), vec3(1.,.79,.44), paper),
    (skirt * skirt * skirt * .23 + paper * .46) * vFade);
}`;
