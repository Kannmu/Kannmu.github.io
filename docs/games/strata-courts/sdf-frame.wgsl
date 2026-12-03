@group(0) @binding(12) var sceneOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(13) var scene:texture_2d<f32>;
@group(0) @binding(18) var screen:texture_storage_2d<rgba8unorm,write>;
fn oct(n:vec3f)->vec2f{let p=n.xy/(abs(n.x)+abs(n.y)+abs(n.z));return select((1.-abs(p.yx))*sign(p+vec2f(1e-8)),p,n.z>=0.);}
fn unOct(p:vec2f)->vec3f{let n=vec3f(p,1.-abs(p.x)-abs(p.y));return normalize(vec3f(n.xy-sign(n.xy)*max(0.,-n.z),n.z));}
fn waterNormal(pos:vec3f)->vec3f{var slope=vec2f(0);for(var i=0u;i<4u;i++){let r=cam.ripple[i];let age=cam.front.w-r.w;if(age<0.||age>=3.5||abs(pos.y-r.y)>.10){continue;}let d=pos.xz-r.xz;let len=length(d);let wave=len-age*1.1;slope+=d/max(.01,len)*(.10*cos(18.*wave)*exp(-9.*wave*wave-1.6*age));}return normalize(vec3f(slope.x,1,slope.y));}
fn reflected(ro:vec3f,rd:vec3f)->f32{let h=trace(ro,rd,28.,true);if(h.word==0u){return sky(rd);}if(shapes[h.op].c.w==8.){return 1.8;}let n=normal(h,rd);return .04+indirect(ro+rd*h.t,n)+.18*max(dot(n,SUN),0.);}
@compute @workgroup_size(8,8) fn primary(@builtin(global_invocation_id) id:vec3u){if(any(id.xy>=cam.size.xy)){return;}
 let uv=(vec2f(id.xy)+.5)/vec2f(cam.size.xy);let rd=ray(uv);let h=trace(cam.eye.xyz,rd,cam.eye.w,false);var n=-rd;var lum=sky(rd);
 if(h.word!=0u){let p=cam.eye.xyz+rd*h.t;n=normal(h,rd);let k=shapes[h.op].c.w;if(k==8.){lum=2.2;}else if(cam.options.x>0.){lum=.12+.76*abs(dot(n,normalize(vec3f(.4,.8,-.25))));}else{lum=diffuse(p,n);
 if(k==7.){let wn=waterNormal(p);let fres=.035+.965*pow(1.-clamp(dot(-rd,wn),0.,1.),5.);lum=mix(lum*.65,reflected(p+wn*.004,reflect(rd,wn)),fres);}}}
 // Store perceptual grey for coverage reconstruction, forward depth for contacts.
 let gray=pow(lum/(lum+.54),1./2.2)*.94;textureStore(sceneOut,id.xy,vec4f(gray,h.t*dot(rd,cam.front.xyz),oct(n)));}
fn pixel(p:vec2i)->vec4f{return textureLoad(scene,clamp(p,vec2i(0),vec2i(cam.size.xy)-1),0);}
@compute @workgroup_size(8,8) fn present(@builtin(global_invocation_id) id:vec3u){if(any(id.xy>=cam.size.xy)){return;}let p=vec2i(id.xy);let c=pixel(p);let n=unOct(c.zw);
 let up=pixel(p+vec2i(0,-1)).x;let down=pixel(p+vec2i(0,1)).x;let left=pixel(p+vec2i(-1,0)).x;let right=pixel(p+vec2i(1,0)).x;
 let hi=max(max(up,down),max(left,right));let lo=min(min(up,down),min(left,right));let span=max(hi,c.x)-min(lo,c.x);var gray=c.x;
 if(span>.038){let edge=vec2f(right-left,down-up);let diag=1.-abs(abs(edge.x)-abs(edge.y))/max(.001,abs(edge.x)+abs(edge.y));let coverage=clamp(abs((up+down+left+right)*.25-c.x)/span,0.,1.);
 gray=mix(c.x,(left+right+up+down)*.25,clamp(.16+.48*diag+coverage*.4,0.,.85));}
 // Short-radius view-space contact integral. Reject distant silhouettes, and
 // subtract the tangent plane so uninterrupted decks contribute exactly zero.
 let size=vec2f(cam.size.xy);let uv=(vec2f(p)+.5)/size;let dir=cam.front.xyz+cam.right.xyz*((uv.x*2.-1.)*cam.right.w)+cam.up.xyz*((1.-2.*uv.y)*cam.up.w);
 let footprint=2.*cam.up.w*c.y/size.y;let radius=clamp(.40/max(.0001,footprint),1.,48.);var occ=0.;
 for(var j=0u;j<8u;j++){let v=array<vec2f,8>(vec2f(.32,0),vec2f(-.32,0),vec2f(0,.32),vec2f(0,-.32),vec2f(.70,.70),vec2f(-.70,.70),vec2f(-.70,-.70),vec2f(.70,-.70))[j];let off=vec2i(round(v*radius));let z=pixel(p+off).y;
 let delta=dir*(z-c.y)+(cam.right.xyz*f32(off.x)-cam.up.xyz*f32(off.y))*(2.*cam.up.w*z/size.y);let d=length(delta);occ+=max(0.,dot(n,delta)-.012-.002*c.y)/max(.02,d)*(1.-smoothstep(.15,.80,d));}
 gray*=1.-occ*.063;textureStore(screen,p,vec4f(vec3f(gray),1));}
