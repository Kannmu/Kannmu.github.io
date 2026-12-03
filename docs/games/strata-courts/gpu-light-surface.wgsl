@group(0) @binding(10) var zBuffer:texture_depth_2d;
@group(0) @binding(11) var guide:texture_2d<f32>;
@group(0) @binding(12) var oldGuide:texture_2d<f32>;
@group(0) @binding(13) var guideOut:texture_storage_2d<rgba16float,write>;
fn bayer(frame:u32)->vec2i {
  // 0 2 / 3 1, visiting all four full-resolution receivers in four frames.
  let a=i32(frame&1u); let b=i32((frame>>1)&1u); return vec2i(a^b,a);
}
fn fullPixel(q:vec2i,tick:u32)->vec2i {return min(q*2+bayer(tick),vec2i(textureDimensions(zBuffer))-1);}
fn viewRay(px:vec2i,cam:Camera)->vec3f {
  let ndc=(vec2f(px)+.5)/vec2f(textureDimensions(zBuffer))*vec2f(2,-2)+vec2f(-1,1);
  return cam.forwardFar.xyz+cam.rightTanX.xyz*ndc.x*cam.rightTanX.w+cam.upTanY.xyz*ndc.y*cam.upTanY.w;
}
fn positionAt(q:vec2i,depth:f32)->vec3f {return u.camera.eyeNear.xyz+viewRay(fullPixel(q,u.tick.x),u.camera)*depth;}
fn projected(p:vec3f,cam:Camera)->vec3f {
  let d=p-cam.eyeNear.xyz; let z=dot(d,cam.forwardFar.xyz);
  let ndc=vec2f(dot(d,cam.rightTanX.xyz)/cam.rightTanX.w,dot(d,cam.upTanY.xyz)/cam.upTanY.w)/max(z,.00001);
  return vec3f((ndc*vec2f(.5,-.5)+.5)*vec2f(textureDimensions(zBuffer)),z);
}
fn priorPixel(p:vec3f)->vec2i {
  let proj=projected(p,u.previous);
  return vec2i(round((proj.xy-.5-vec2f(bayer(u.tick.x-1u)))*.5));
}
fn matches(q:vec2i,p:vec3f,g:vec4f)->bool {
  if u.tick.y==0u || any(q<vec2i(0)) || any(q>=vec2i(textureDimensions(oldGuide))) {return false;}
  let old=textureLoad(oldGuide,q,0); let z=dot(p-u.previous.eyeNear.xyz,u.previous.forwardFar.xyz);
  return old.w==g.w && old.z>0. && abs(old.z-z)<.085+.017*z && dot(octDecode(old.xy),octDecode(g.xy))>.88;
}
fn previousPoint(q:vec2i,depth:f32)->vec3f {return u.previous.eyeNear.xyz+viewRay(fullPixel(q,u.tick.x-1u),u.previous)*depth;}
fn checkerSkip(q:vec2i,p:vec3f,g:vec4f)->bool {
  return u.origin.w!=0 && ((q.x+q.y+i32(u.tick.x))&1)!=0 && matches(priorPixel(p),p,g);
}
@compute @workgroup_size(8,8) fn decodeGuide(@builtin(global_invocation_id) id:vec3u) {
  if any(id.xy>=textureDimensions(guideOut)){return;}
  let q=vec2i(id.xy); let px=fullPixel(q,u.tick.x); let d=textureLoad(zBuffer,px,0);
  if d<=0.{textureStore(guideOut,q,vec4f(0,0,0,-1));return;}
  let s=readSurface(px);
  textureStore(guideOut,q,vec4f(octEncode(s.normal),u.camera.eyeNear.w/d,f32(s.material)));
}
