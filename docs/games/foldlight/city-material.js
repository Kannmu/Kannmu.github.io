import {
  BackSide, Color, DoubleSide, MeshLambertMaterial, ShaderMaterial,
} from '../../assets/vendor/three/three.module.js';

// One diffuse white model for every module. The scalar is geometry lighting,
// not a material ID; it only attenuates the hemisphere/bounce contribution.
export function cityMaterial(interior = { value: 0 }, inspection = false) {
  const material = new MeshLambertMaterial({ color: 0xf6f5f2 });
  if (inspection) {
    material.side = DoubleSide;
    material.shadowSide = BackSide;
    material.polygonOffset = true;
    material.polygonOffsetFactor = material.polygonOffsetUnits = 1;
  }
  material.onBeforeCompile = shader => {
    shader.uniforms.interior = interior;
    shader.vertexShader = 'attribute float ambient; varying float vCityAmbient;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCityAmbient = ambient;');
    shader.fragmentShader = 'varying float vCityAmbient; uniform float interior;\n' + shader.fragmentShader
      .replace('#include <aomap_fragment>', `
        float cityDistance = length(vViewPosition);
        // Keep contact visibility out of the direct beam. Open corners catch
        // bounce; recesses retain a readable white-on-white profile in shade.
        float bounce = mix(1.0, mix(1.08, .39, smoothstep(1.2, 17.0, cityDistance)), interior);
        float contact = mix(.34, 1.0, vCityAmbient * vCityAmbient);
        reflectedLight.indirectDiffuse *= bounce * contact;
      `)
      .replace('#include <fog_fragment>', `
        #ifdef USE_FOG
          float haze = smoothstep(fogNear, fogFar, cityDistance);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze);
        #endif
      `);
    if (inspection) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (!gl_FrontFacing) outgoingLight = vec3(.79, .038, .017);
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => inspection ? 'foldlight-backface-inspection' : 'foldlight-white-diffuse';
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
    fragmentShader: `varying vec3 direction;
      uniform vec3 sun, horizon, zenith;
      void main() {
        vec3 ray = normalize(direction);
        float elevation = smoothstep(0.0, .65, ray.y);
        float sunward = max(dot(ray, sun), 0.0);
        vec3 color = mix(horizon, zenith, elevation);
        color += vec3(.12, .105, .086) * pow(sunward, 26.0);
        color = mix(color, vec3(1.0), smoothstep(.99965, .99985, sunward));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
