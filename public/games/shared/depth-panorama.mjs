// Rasterize a measured spherical surface. Coordinates are Z-up with yaw clockwise from +Y.
// Pixel centres in the depth image are vertices. Its byte values linearly encode log2 metres.
export function depthPanorama(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true });
  if (!gl) throw new Error('WebGL 2');
  const program = gl.createProgram();
  function shader(type, body) {
    const s = gl.createShader(type);
    gl.shaderSource(s, body);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
    gl.deleteShader(s);
  }
  shader(gl.VERTEX_SHADER, `#version 300 es
    precision highp float;
    uniform highp sampler2D heightMap;
    uniform vec2 logRange, scale;
    uniform vec3 eye;
    uniform mat3 basis;
    out vec2 uv;
    void main() {
      ivec2 size = textureSize(heightMap, 0);
      int stride = size.x + 1;
      ivec2 ij = ivec2(gl_VertexID % stride, gl_VertexID / stride - 1);
      uv = (vec2(ij) + .5) / vec2(size);
      int y = clamp(ij.y, 0, size.y-1);
      float code = texelFetch(heightMap, ivec2(ij.x % size.x, y), 0).r;
      float d = exp2(mix(logRange.x, logRange.y, code));
      vec2 phi = (vec2(uv.x, clamp(uv.y, 0., 1.)) - .5) * vec2(6.28318531, -3.14159265);
      vec3 world = d * vec3(sin(phi.x)*cos(phi.y), cos(phi.x)*cos(phi.y), sin(phi.y));
      vec3 p = (world - eye) * basis;
      // Normalize by radius to preserve the spherical UV interpolation across silhouettes.
      gl_Position = vec4(p.xy * scale, p.z*.99998 - .045, p.z) / d;
    }`);
  shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    in vec2 uv;
    uniform sampler2D photo;
    uniform float gain;
    out vec4 color;
    void main() {
      color = vec4(texture(photo, uv).rgb * gain, 1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const location = name => gl.getUniformLocation(program, name);
  const eye = location('eye'), basis = location('basis'), scale = location('scale');
  const gain = location('gain'), logRange = location('logRange');
  gl.uniform1i(location('heightMap'), 1);
  gl.uniform1i(location('photo'), 0);
  gl.enable(gl.DEPTH_TEST);
  const elements = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const textures = [gl.createTexture(),gl.createTexture()];
  let grid, count;
  function upload(photo, depth, minLog = -2, maxLog = 9) {
    const w = depth.width, h = depth.height;
    if (!w || !h || Math.max(photo.width, photo.height, w, h)>limit) throw Error('Texture size');
    if (grid !== w + '/' + h) {
      grid = w + '/' + h;
      // One triangle strip per row, including the two polar caps and a repeated seam.
      const indices = new Uint32Array((2*(w+1)+1)*(h+1));
      count = 0;
      for (let y=0; y<=h; y++) {
        for (let x=0; x<=w; x++) {
          const i = (w+1)*y+x;
          indices[count++] = i;
          indices[count++] = i+w+1;
        }
        indices[count++] = 0xffffffff;
      }
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    }
    gl.uniform2f(logRange,minLog,maxLog);
    for (const [unit,source] of [photo,depth].entries()) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,textures[unit]);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,unit ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      if (!unit) gl.generateMipmap(gl.TEXTURE_2D);
    }
    if (gl.getError()!==gl.NO_ERROR) throw Error('Texture upload');
  }
  function draw(yaw, pitch, fovY, offset = [0,0,0], brightness = 1) {
    const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch);
    const f = 1 / Math.tan(fovY / 2);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(basis,false,[a,-b,0, -b*d,-a*d,c, b*c,a*c,d]);
    gl.uniform2f(scale,f*canvas.height/canvas.width,f);
    gl.uniform3fv(eye,offset);
    gl.uniform1f(gain,brightness);
    gl.drawElements(gl.TRIANGLE_STRIP,count,gl.UNSIGNED_INT,0);
  }
  return { limit, upload, draw };
}
