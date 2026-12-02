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

// Keep Three's BRDF; only the directional beam uses our PCF comparison.
// Its strength is composed from the worker sky channel, not world elevation.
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
  varying vec3 vCityLight;
  flat in vec2 vCityMaterial;
  uniform vec4 cityOrigin;
  uniform float cityTime, cityShadowRange;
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
  vec3 ashlar(vec3 p, vec3 n, float rock, float visible) {
    vec3 base = rock < .5 ? vec3(.81, .80, .76) : rock < 1.5 ? vec3(.79, .74, .66) :
      rock < 2.5 ? vec3(.66, .69, .72) : vec3(.48, .51, .54);
    vec2 st = abs(n.y) > .71 ? p.xz * vec2(.5, 1.0) :
      (abs(n.x) > abs(n.z) ? p.zy : p.xy) * vec2(.5, 2.0);
    float row = floor(st.y);
    st.x += mod(row, 2.0) * .5;
    vec2 aa = max(fwidth(st), vec2(.001));
    vec2 dist = .5 - abs(fract(st) - .5);
    float mortar = 1.0 - min(smoothstep(.011, .011 + aa.x, dist.x), smoothstep(.016, .016 + aa.y, dist.y));
    float edges = smoothstep(.01, .022, dist.y) * (1.0 - smoothstep(.022, .055 + aa.y, dist.y));
    float joint = (1.0 - smoothstep(.13, .57, max(aa.x, aa.y))) * visible;
    float block = stoneHash(mod(floor(st), vec2(128.0, 512.0))) - .5;
    vec2 grainPlane = p.xz + p.y * vec2(.5, -.25);
    float wear = stoneNoise(grainPlane * .5, 32.0) - .5;
    vec2 fine = grainPlane * 7.0;
    float detail = 1.0 - smoothstep(.19, .72, max(fwidth(fine.x), fwidth(fine.y)));
    float grain = detail > 0.0 ? (stoneNoise(fine, 448.0) - .5) * detail : 0.0;
    return base * (1.0 + wear * .12 + grain * .065 + joint * (.095 * block - .14 * mortar + .044 * edges));
  }
  vec3 waterNormal(vec2 p) {
    // Integer cycles per 256 m preserve wave phase across floating origins.
    vec2 a = vec2(31.0, 19.0) * (.0245436926), b = vec2(-19.0, 57.0) * (.0245436926);
    vec2 slope = .14 * a * cos(dot(a, p) + cityTime * 1.71) + .05 * b * cos(dot(b, p) - cityTime * 2.27);
    return normalize(vec3(-slope.x, 1.0, -slope.y));
  }
`;

export function cityMaterial(lighting = {}, inspection = false, fade = false) {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: .83, metalness: 0 });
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
    shader.uniforms.cityTime = lighting.time ?? { value: 0 };
    shader.uniforms.cityShadowRange = shadowRange;
    shader.uniforms.citySkyEnabled = lighting.skyEnabled ?? { value: false };
    shader.uniforms.citySun = lighting.sky?.sun ?? fallbackColor;
    shader.uniforms.cityHorizon = lighting.sky?.horizon ?? fallbackColor;
    shader.uniforms.cityZenith = lighting.sky?.zenith ?? fallbackColor;
    shader.vertexShader = `attribute float ambient, packedLight, packedMaterial;
      varying vec4 vCitySurface;
      varying vec3 vCityLight;
      flat out vec2 vCityMaterial;
    ` + shader.vertexShader
      .replace('#include <project_vertex>', `
        vec4 cityWorld = vec4(transformed, 1.0);
        float lightByte = packedLight;
        float materialByte = packedMaterial;
        float contact = ambient, tint = 1.0;
        #ifdef USE_INSTANCING
          ${fade ? `float range = length((modelMatrix * instanceMatrix[3]).xyz - cameraPosition);
            transformed *= 1.0 - smoothstep(25.0, 66.0, range);
            cityWorld = vec4(transformed, 1.0);` : ''}
          cityWorld = instanceMatrix * cityWorld;
          #ifdef USE_INSTANCING_COLOR
            lightByte = instanceColor.x;
            materialByte = mod(packedMaterial, 16.0) + 16.0 * instanceColor.y;
            if (instanceColor.y >= 128.0) {
              float override = instanceColor.y - 128.0;
              materialByte = mod(override, 16.0) + 16.0 * floor(override / 16.0);
            }
            contact *= mod(instanceColor.z, 256.0) / 255.0;
            tint = floor(instanceColor.z / 256.0) / 128.0;
          #endif
        #endif
        #include <project_vertex>
        vCitySurface = vec4((modelMatrix * cityWorld).xyz, contact);
        vCityLight = vec3(mod(lightByte, 16.0) / 15.0, floor(lightByte / 16.0) / 15.0, tint);
        vCityMaterial = vec2(mod(materialByte, 16.0), floor(materialByte / 16.0));`);
    shader.fragmentShader = stoneNoise + skyColor + '\n' + shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + receiverShadow)
      .replace('#include <color_fragment>', '') // Instance color carries data, not RGB.
      .replace('#include <map_fragment>', `#include <map_fragment>
        float cityDistance = length(vViewPosition);
        float citySky = vCityLight.x;
        float cityLamp = vCityLight.y;
        float cityOpen = smoothstep(.45, .96, citySky);
        float citySunVisibility = 1.0;
        float surfaceId = vCityMaterial.x;
        vec3 stone = vCitySurface.xyz + cityOrigin.xyz;
        vec3 worldNormal = transpose(mat3(viewMatrix)) * normalize(vNormal);
        vec3 worldEye = normalize(cameraPosition - vCitySurface.xyz);
        float surfaceDetail = 1.0 - smoothstep(33.0, 95.0, cityDistance);
        vec3 color;
        if (surfaceId < .5) {
          color = ashlar(stone, worldNormal, vCityMaterial.y, surfaceDetail);
        } else if (surfaceId < 1.5) {
          color = vec3(.026, .18, .19);
        } else if (surfaceId < 2.5) {
          float patina = smoothstep(.23, .79, stoneNoise(stone.xz + stone.y * vec2(.5, -.25), 64.0));
          color = mix(vec3(.48, .24, .12), vec3(.062, .27, .23), patina);
        } else if (surfaceId < 3.5) {
          color = vec3(.13, .28, .075) * (.80 + .37 * stoneNoise(stone.xz * 2.0, 64.0));
        } else if (surfaceId < 4.5) {
          color = vec3(1.0, .60, .22);
        } else if (surfaceId < 5.5) {
          color = vec3(.12, .15, .16);
        } else if (surfaceId < 6.5) {
          color = vec3(.28, .15, .075) * (.80 + .32 * stoneNoise(stone.xz, 64.0));
        } else {
          color = vec3(.15, .122, .078);
        }
        // Architecture retains its hard edges from per-face normals. A small
        // view-angle accent makes chamfers and curved silhouettes readable.
        float edgeLight = pow(1.0 - abs(dot(worldNormal, worldEye)), 3.0);
        diffuseColor.rgb *= color * vCityLight.z * (1.0 + .07 * edgeLight * surfaceDetail);
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if (surfaceId > .5 && surfaceId < 1.5) roughnessFactor = .19;
        if (surfaceId > 1.5 && surfaceId < 2.5) roughnessFactor = .43;
        if (surfaceId > 4.5 && surfaceId < 5.5) roughnessFactor = .55;
      `)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        if (surfaceId > 1.5 && surfaceId < 2.5) metalnessFactor = .52;
        if (surfaceId > 4.5 && surfaceId < 5.5) metalnessFactor = .36;
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (surfaceId > .5 && surfaceId < 1.5) {
          worldNormal = waterNormal(stone.xz);
          normal = normalize(mat3(viewMatrix) * worldNormal);
        }
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (surfaceId > 3.5 && surfaceId < 4.5) totalEmissiveRadiance += vec3(1.65, .71, .19);
        if (surfaceId > .5 && surfaceId < 1.5) {
          vec3 ray = reflect(-worldEye, worldNormal);
          float fresnel = .04 + .71 * pow(1.0 - max(0.0, dot(worldNormal, worldEye)), 5.0);
          vec3 reflectedSky = citySkyColor(ray, citySun, cityHorizon, cityZenith);
          totalEmissiveRadiance += fresnel * citySky * reflectedSky * (.72 + .28 * max(ray.y, 0.0));
        }
      `)
      .replace('#include <lights_fragment_begin>', cityLighting)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float contact = mix(.29, 1.0, vCitySurface.w * vCitySurface.w);
        float sky = citySky * (.65 + .35 * citySunVisibility);
        reflectedLight.indirectDiffuse *= contact * (vec3(.012, .013, .018) + sky);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * contact * vec3(.59, .39, .24) * cityLamp * cityLamp;
        reflectedLight.indirectSpecular *= contact * sky;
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
  material.customProgramCacheKey = () => `foldlight-city${inspection ? '-inspection' : ''}${fade ? '-ornament' : ''}`;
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
