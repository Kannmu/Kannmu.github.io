import * as T from '../../assets/vendor/three/three.module.js';

const grain = `
  float h2(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float n2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.0),f.x),f.y);
  }
  // Half-width is in meters; footprint fades joints before a single pixel spans a course.
  vec2 masonry(vec2 p, vec2 size, float halfWidth) {
    vec2 foot = fwidth(p);
    vec2 tile = p / size;
    tile.x += .5 * mod(floor(tile.y), 2.0);
    vec2 edge = (.5 - abs(fract(tile) - .5)) * size;
    vec2 aa = clamp(foot, vec2(.001), size * .5);
    vec2 line = (1.0 - smoothstep(vec2(halfWidth), vec2(halfWidth) + aa, edge)) *
      (1.0 - smoothstep(size * .07, size * .41, foot));
    float block = mix(h2(floor(tile)), .5, smoothstep(.055,.48,max(foot.x / size.x, foot.y / size.y)));
    return vec2(max(line.x,line.y), block);
  }
`;

// All surface recipes share one program and one indexed draw per district.
// The kit supplies sRGB tints and one material ID per face, with no UV assets.
export function cityMaterial(origin, coarse = false) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .87, metalness: 0 });
  material.onBeforeCompile = shader => {
    shader.uniforms.cityOrigin = { value: origin };
    shader.vertexShader = `attribute float surface;
      uniform vec2 cityOrigin;
      varying vec3 vCityPoint, vCityNormal;
      flat varying float vCitySurface;
    ` + shader.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vCityPoint = (modelMatrix * vec4(transformed, 1.)).xyz + vec3(cityOrigin.x,0.,cityOrigin.y);
      vCityNormal = normal;
      vCitySurface = surface;
    `);
    shader.fragmentShader = `varying vec3 vCityPoint, vCityNormal;
      flat varying float vCitySurface;
      ${coarse ? '#define STRATA_COARSE' : ''}
      ${grain}
    ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = sRGBTransferEOTF(vec4(diffuseColor.rgb,1.0)).rgb;
      vec3 p = vCityPoint, n = abs(normalize(vCityNormal));
      float s = vCitySurface;
      vec2 uv = n.y > .70 ? p.xz : n.x > n.z ? p.zy : p.xy;
      float footprint = max(fwidth(uv.x),fwidth(uv.y));
      float broad = n2(uv * .44);
      float relief = .95 + broad * .10;
      #ifndef STRATA_COARSE
        float grainFade = 1.0 - smoothstep(.024,.091,footprint);
        if (grainFade > .001 && s < 2.5) {
          relief += (n2(uv * 16.0) - .5) * .085 * grainFade;
          relief -= smoothstep(.64,.92,n2(uv * 5.3)) * .056 * grainFade;
        }
      #endif
      if (s < .5) {
        vec2 mortar = masonry(uv,vec2(1.33,.43),.010);
        float vertical = 1.0 - smoothstep(.47,.73,n.y);
        relief *= 1.0 + ((mortar.y-.5)*.11-mortar.x*.24) * vertical;
        diffuseColor.rgb *= mix(vec3(1.024,1.001,.971),vec3(.969,.993,1.029),broad);
      } else if (s < 1.5) {
        vec2 flags = masonry(p.xz,vec2(1.60,.80),.015);
        // Slow, warped bands of sediment and moss cross tiles and districts.
        float deposit = n2(p.xz*.145 + vec2(broad*.74,broad*-.54));
        float moss = smoothstep(.49,.81, deposit*(.70+broad*.34));
        diffuseColor.rgb *= mix(vec3(1.035,1.,.945),vec3(.69,.78,.57),moss*.52);
        relief *= .93 + deposit*.15 + (flags.y-.5)*.084 - flags.x*(.195-moss*.09);
      } else if (s < 2.5) {
        float seam = masonry(uv,vec2(.55,2.4),.012).x;
        diffuseColor.rgb *= mix(vec3(.82,.93,.91),vec3(.76,1.14,1.12),smoothstep(.23,.82,broad));
        relief *= 1.0 - .145*seam;
      } else if (s > 4.5 && s < 5.5) {
        float t = sin(p.x*2.2+p.z*3.1+broad*4.)*.5+.5;
        relief = .94+.11*t+.13*broad;
      } else if (s > 5.5 && s < 6.5) {
        relief *= .89 + .18*n2(uv*vec2(16.,.9));
      } else if (s > 7.5) {
        float layer = n2(uv*vec2(.65,3.) + broad*1.4);
        relief *= .80 + .32*layer;
      }
      diffuseColor.rgb *= relief;
    `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      if (s > 4.5 && s < 5.5) roughnessFactor = .19;
      else if (s > 2.5 && s < 3.5) roughnessFactor = .34;
      else if (s > 1.5 && s < 2.5) roughnessFactor = .61;
    `).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (s > 6.5 && s < 7.5) totalEmissiveRadiance += diffuseColor.rgb*.65;
    `).replace('#include <opaque_fragment>', `
      if (s > 2.5 && s < 3.5) {
        vec3 eye = normalize(vViewPosition);
        float glancing = pow(1.0 - clamp(dot(normal,eye),0.0,1.0),3.0);
        float reflectedSky = smoothstep(-.36,.42,inverseTransformDirection(reflect(-eye,normal),viewMatrix).y);
        outgoingLight = mix(outgoingLight,mix(vec3(.091,.126,.159),vec3(.31,.43,.54),reflectedSky),.15+.56*glancing);
      }
      if (s > 4.5 && s < 5.5) {
        float grazing = pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),4.0);
        outgoingLight = mix(outgoingLight,vec3(.33,.57,.64),.14+.50*grazing);
      }
      #include <opaque_fragment>
    `).replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        // Radial haze reaches full opacity at the same distance at the
        // center and corners, before the retained landscape can end.
        float haze = smoothstep(fogNear, fogFar, length(vViewPosition));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze);
      #endif
    `);
  };
  material.customProgramCacheKey = () => coarse ? 'strata-surface-v2-mobile' : 'strata-surface-v2';
  return material;
}

export function skyMaterial(sun) {
  return new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { sun: { value: sun }, high: { value: new T.Color(0x71add4) }, low: { value: new T.Color(0xc9dbe5) } },
    vertexShader: `varying vec3 direction;
      void main(){ direction = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying vec3 direction;
      uniform vec3 sun, high, low;
      ${grain}
      void main() {
        vec3 d = normalize(direction);
        float y = max(0.,d.y), angle = max(0.,dot(d,sun));
        vec3 color = mix(low, high, 1.0-exp(-y*3.0));
        vec2 p = d.xz/(.20+y) * vec2(1.8,2.6);
        float cloud = n2(p)*.61+n2(p*2.14+8.0)*.30+n2(p*4.32-9.0)*.09;
        color = mix(color,vec3(.91,.93,.96),smoothstep(.54,.79,cloud)*smoothstep(.04,.24,y)*.57);
        color += vec3(.32,.19,.08)*pow(angle,29.0);
        color = mix(color,vec3(4.,3.,1.7),smoothstep(.99971,.9998,angle));
        gl_FragColor = vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
