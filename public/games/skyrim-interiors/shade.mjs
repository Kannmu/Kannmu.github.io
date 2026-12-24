export const vertex=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in uint id;
uniform highp usampler2D cloud,pages;
uniform highp sampler2D light;
uniform vec3 eye,lo[2],stepSize[2];
uniform mat3 view;
uniform float focal,fade;
uniform uint base;
uniform vec2 halfSize;
uniform vec3 hub,radius;
uniform float opening,softness,travel,orbit,brightness;
float visibility(vec3 world,float depth){
    vec3 local=(world-hub)/radius;
    vec3 toward=normalize(-vec3(view[0].z,view[1].z,view[2].z)/radius);
    float rim=max(abs(local.y),length(local.xz));
    float cut=dot(local,toward)+.38*max(0.,rim-.48);
    float aperture=1.-smoothstep(opening-.27*softness,opening+.21*softness,cut);
    float edge=1.-smoothstep(1.27-.24*softness,1.27+.22*softness,rim);
    float feather=max(.12,travel*.14)*softness;
    float tunnel=smoothstep(travel-feather,travel+feather,depth);
    float nearFade=mix(aperture,min(aperture,tunnel),smoothstep(0.,.35,1.-orbit));
    float mask=mix(tunnel,nearFade*edge,smoothstep(.54,.94,orbit));
    return mix(1.,mask,smoothstep(0.,.24,travel));
}
flat out vec4 colour;
flat out vec3 patchInfo;
out vec2 gaussian;
out vec2 local;
vec2 projectAxis(vec3 axis,vec2 slope,float magnification){
    vec3 a=view*axis;
    return magnification*(a.xy-slope*a.z);
}
void main(){
    uint row=texelFetch(pages,ivec2(id/2048u,0),0).r;
    uvec4 p=texelFetch(cloud,ivec2(id%2048u,row),0);
    int level=id<base?0:1;
    vec3 world=lo[level]+stepSize[level]*vec3(p.x&65535u,p.x>>16,p.y&65535u);
    vec3 delta=world-eye;
    vec3 cam=view*delta;
    gl_Position=vec4(2.,2.,2.,1.);
    if(cam.z<=.025)return;
    uvec4 h=uvec4(p.z>>8,p.z>>16,p.z>>24,p.w)&255u;
    float opacity=float(h.w&63u)/63.;
    if(orbit>0.)opacity*=visibility(world,cam.z);
    opacity*=level==0?1.-fade:fade;
    if(opacity<.00392)return;
    vec3 t=(vec3((p.y>>16)&255u,p.y>>24,p.z&255u)-128.)/127.;
    float q=dot(t,t),w=(1.-q)/(1.+q);
    vec3 v=2.*t/(1.+q);
    float x=v.x,y=v.y,z=v.z;
    vec3 s=exp(vec3(h.xyz&63u)/7.5-8.8);
    vec2 slope=cam.xy/cam.z;
    float f=focal/cam.z;
    vec2 a=projectAxis(vec3(1.-2.*(y*y+z*z),2.*(x*y+w*z),2.*(x*z-w*y)),slope,f*s.x);
    vec2 b=projectAxis(vec3(2.*(x*y-w*z),1.-2.*(x*x+z*z),2.*(y*z+w*x)),slope,f*s.y);
    vec2 c=projectAxis(vec3(2.*(x*z+w*y),2.*(y*z-w*x),1.-2.*(x*x+y*y)),slope,f*s.z);
    vec3 u=vec3(a.x,b.x,c.x),r=vec3(a.y,b.y,c.y);
    float xx=dot(u,u)+.3,xy=dot(u,r),yy=dot(r,r)+.3;
    // Cholesky map of a unit Gaussian, with a matching inverse transpose for UV.
    float L=sqrt(xx),M=xy/L,N=sqrt(max(.3,yy-M*M));
    float bound=sqrt(2.*log(255.*opacity));
    gaussian=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*bound;
    vec2 offset=vec2(L*gaussian.x,M*gaussian.x+N*gaussian.y);
    gl_Position=vec4((cam.xy*f+offset)/halfSize,0.,1.);
    uint sh=(h.x>>6)|((h.y>>6)<<2)|((h.z>>6)<<4)|((h.w>>6)<<6);
    vec3 col=vec3((p.w>>8)&255u,(p.w>>16)&255u,p.w>>24)/153.-.16;
    vec3 dir=normalize(delta);
    vec3 basis=.488602512*vec3(-dir.y,dir.z,-dir.x);
    for(int j=0;j<3;j++)col[j]+=dot(texelFetch(light,ivec2(j,int(sh)),0).xyz,basis);
    colour=vec4(max(col,vec3(0.))*brightness,opacity);
    patchInfo=vec3(0.);
    local=vec2(0.);
    uint k=id-base;
    if(k<851968u){
        int side=k<327680u?8:4;
        int first=side==8?0:327680;
        int row=side==8?0:5120;
        int tile=int(k)-first;
        patchInfo=vec3((tile%(4096/side))*side,row+(tile/(4096/side))*side,side);
        float dy=gaussian.y/N;
        vec2 conic=vec2((gaussian.x-M*dy)/L,dy);
        local=(vec2(dot(a,conic),dot(b,conic))*.25+.5)*float(side);
    }
}`;
export const fragment=`#version 300 es
precision highp float;
uniform highp sampler2D atlas;
flat in vec4 colour;
flat in vec3 patchInfo;
in vec2 gaussian;
in vec2 local;
out vec4 result;
void main(){
    float a=colour.a*exp(-.5*dot(gaussian,gaussian));
    if(a<.0039215686)discard;
    float change=0.;
    if(patchInfo.z>0.){
        vec2 uv=patchInfo.xy+clamp(local,vec2(.5),vec2(patchInfo.z-.5));
        change=(texture(atlas,uv/vec2(4096.,7168.)).r*255.-128.)*(.35/127.);
    }
    result=vec4(max(colour.rgb+change,vec3(0.))*a,a);
}`;
