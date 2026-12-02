import {
  BackSide, Color, DoubleSide, MeshStandardMaterial, ShaderChunk, ShaderMaterial, Vector4,
} from '../../assets/vendor/three/three.module.js';

// Compare at texel centers with each sample's own receiver-plane depth; one
// reference produces stripes on tilted surfaces. A continuous quadratic kernel
// softens real shadow edges without another depth pass or screen-space jitter.
const receiverShadow = `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 0
  float cityShadow(sampler2DShadow map, vec4 coord, vec2 size, float bias, float range, float distanceToEye, float openness) {
    vec3 q = coord.xyz / coord.w;
    vec3 dx = dFdx(q), dy = dFdy(q);
    // Solve the screen-to-shadow UV Jacobian for dz/du and dz/dv. Avoid
    // unstable gradients on planes almost parallel to the light direction.
    float det = dx.x * dy.y - dx.y * dy.x;
    vec2 slope = vec2(0.0);
    if (abs(det) > 1e-4 * length(dx.xy) * length(dy.xy)) {
      slope = vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det;
    }
    float weight = 1.0 - smoothstep(range - 10.0, range, distanceToEye);
    if (weight <= 0.0 || openness <= 0.0 || q.z < 0.0 || q.z > 1.0 ||
        any(lessThanEqual(q.xy, vec2(0.0))) || any(greaterThanEqual(q.xy, vec2(1.0)))) return 1.0;
    #ifdef USE_REVERSED_DEPTH_BUFFER
      float reference = q.z - bias;
    #else
      float reference = q.z + bias;
    #endif
    vec2 pixel = q.xy * size;
    vec2 f = fract(pixel), invSize = 1.0 / size;
    vec2 base = floor(pixel) + 0.5;
    vec2 dz = slope * invSize, mid = f - 0.5;
    vec2 left = 0.5 * (1.0 - f) * (1.0 - f), center = 0.75 - mid * mid, right = 0.5 * f * f;
    vec3 wx = vec3(left.x, center.x, right.x), wy = vec3(left.y, center.y, right.y);
    float visibility = 0.0;
    for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) {
      vec2 offset = vec2(float(i - 1), float(j - 1));
      float delta = clamp(dot(offset - mid, dz), -0.0015, 0.0015);
      visibility += wx[i] * wy[j] * texture(map, vec3((base + offset) * invSize, clamp(reference + delta, 0.0, 1.0)));
    }
    return mix(1.0, visibility, weight);
  }
#endif`;

// Keep Three's point lights and BRDF. Only the directional beam uses our PCF
// comparison, and depth attenuates that beam locally instead of by camera pose.
const cityLighting = ShaderChunk.lights_fragment_begin
  .replace('getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
    directLight.color *= cityOpen;`)
  .replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^\n]+/, `
    #if defined( SHADOWMAP_TYPE_PCF )
      citySunVisibility = receiveShadow ? cityShadow(directionalShadowMap[ i ],
        vDirectionalShadowCoord[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias,
        cityShadowRange, cityDistance, cityOpen * step(0.0, dot(geometryNormal, directLight.direction))) : 1.0;
      directLight.color *= citySunVisibility;
    #else
      directLight.color *= receiveShadow ? getShadow(directionalShadowMap[ i ], directionalLightShadow.shadowMapSize,
        directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias,
        directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ]) : 1.0;
    #endif`);

const skyColor = `
vec3 citySkyColor(vec3 ray, vec3 sun, vec3 horizon, vec3 zenith) {
  float elevation = smoothstep(0.0, .65, ray.y);
  float sunward = max(dot(ray, sun), 0.0);
  vec3 color = mix(horizon, zenith, elevation);
  color += vec3(.12, .105, .086) * pow(sunward, 26.0);
  return mix(color, vec3(1.0), smoothstep(.99965, .99985, sunward));
}`;

const stoneNoise = `
  varying vec4 vCitySurface;
  uniform vec4 cityOrigin;
  uniform float cityShadowRange;
  uniform bool citySkyEnabled;
  uniform vec3 citySun, cityHorizon, cityZenith;
  float stoneHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float stoneNoise(vec2 p, float period) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(stoneHash(mod(i, period)), stoneHash(mod(i + vec2(1.0, 0.0), period)), f.x),
      mix(stoneHash(mod(i + vec2(0.0, 1.0), period)), stoneHash(mod(i + 1.0, period)), f.x), f.y);
  }
`;

export function cityMaterial(lighting = {}, inspection = false) {
  const material = new MeshStandardMaterial({ color: 0xe9e5db, roughness: .83, metalness: 0 });
  if (inspection) {
    material.side = DoubleSide;
    material.shadowSide = BackSide;
    material.polygonOffset = true;
    material.polygonOffsetFactor = material.polygonOffsetUnits = 1;
  }
  const origin = lighting.origin ?? { value: new Vector4() };
  const shadowRange = lighting.shadowRange ?? { value: 32 };
  const fallbackColor = { value: new Color(0) };
  material.onBeforeCompile = shader => {
    shader.uniforms.cityOrigin = origin;
    shader.uniforms.cityShadowRange = shadowRange;
    shader.uniforms.citySkyEnabled = lighting.skyEnabled ?? { value: false };
    shader.uniforms.citySun = lighting.sky?.sun ?? fallbackColor;
    shader.uniforms.cityHorizon = lighting.sky?.horizon ?? fallbackColor;
    shader.uniforms.cityZenith = lighting.sky?.zenith ?? fallbackColor;
    shader.vertexShader = 'attribute float ambient; varying vec4 vCitySurface;\n' + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        vCitySurface = vec4((modelMatrix * vec4(transformed, 1.0)).xyz, ambient);`);
    shader.fragmentShader = stoneNoise + skyColor + '\n' + shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + receiverShadow)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float cityDistance = length(vViewPosition);
        float cityOpen = smoothstep(-8.1, -.25, vCitySurface.y + cityOrigin.w);
        float citySunVisibility = 1.0;
        vec3 stone = vCitySurface.xyz + cityOrigin.xyz;
        // Phase remains continuous when the floating origin moves. A 256 m
        // phase repeats all lattice periods even on this skewed projection.
        vec2 grainPlane = stone.xz + stone.y * vec2(.5, -.25);
        float cloud = stoneNoise(grainPlane * .5, 32.0) - .5;
        vec2 fine = grainPlane * 7.0;
        float grainWeight = 1.0 - smoothstep(.20, .80, max(fwidth(fine.x), fwidth(fine.y)));
        float grain = 0.0;
        if (grainWeight > 0.0) grain = (stoneNoise(fine, 448.0) - .5) * grainWeight;
        diffuseColor.rgb *= 1.0 + vec3(.18, .16, .13) * cloud + .075 * grain;
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + .17 * cloud + .11 * grain, .65, .98);
      `)
      .replace('#include <lights_fragment_begin>', cityLighting)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        // Hemisphere light stands for open sky and ground. Surface depth and
        // the mesh-authored openness instead favor a dim, warm fill in vaults.
        // This is a local approximation, not propagated indirect light.
        float baked = vCitySurface.w;
        float contact = mix(.29, 1.0, baked * baked);
        float sky = cityOpen * mix(.65, 1.0, citySunVisibility);
        vec3 vaultFill = vec3(.49, .43, .36);
        reflectedLight.indirectDiffuse *= contact * mix(vaultFill, vec3(1.0), sky);
        #ifdef STANDARD
          reflectedLight.indirectSpecular *= contact * sky;
        #endif
      `)
      .replace('#include <fog_fragment>', `
        #ifdef USE_FOG
          float haze = smoothstep(fogNear, fogFar, cityDistance);
          if (haze > 0.0) {
            vec3 target = fogColor;
            if (citySkyEnabled) {
              vec3 ray = normalize(vCitySurface.xyz - cameraPosition);
              target = linearToOutputTexel(vec4(citySkyColor(ray, citySun, cityHorizon, cityZenith), 1.0)).rgb;
            }
            gl_FragColor.rgb = mix(gl_FragColor.rgb, target, haze);
          }
        #endif
      `);
    if (inspection) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (!gl_FrontFacing) outgoingLight = vec3(.79, .038, .017);
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => inspection ? 'foldlight-stone-inspection' : 'foldlight-stone';
  return material;
}

// One screen triangle, shaded only where opaque geometry left the depth
// buffer clear. The view ray follows the camera without moving a sky mesh.
export function skyMaterial(sun, horizon) {
  return new ShaderMaterial({
    depthWrite: false, toneMapped: false,
    uniforms: { sun: { value: sun }, horizon: { value: horizon }, zenith: { value: new Color(0x9caec0) } },
    vertexShader: `varying vec3 direction;
      void main() {
        direction = transpose(mat3(viewMatrix)) * vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0);
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position = vec4(position.xy, 0.0, 1.0);
        #else
          gl_Position = vec4(position.xy, 1.0, 1.0);
        #endif
      }`,
    fragmentShader: `${skyColor}
      varying vec3 direction;
      uniform vec3 sun, horizon, zenith;
      void main() {
        gl_FragColor = vec4(citySkyColor(normalize(direction), sun, horizon, zenith), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
