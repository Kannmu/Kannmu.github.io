// One signed-distance world per room. Distances are in metres, Y points up.
export const vertex = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
export const fragment = `#version 300 es
precision highp float;
uniform vec2 uSize,uOffset,uJitter;
uniform float uTime,uAngle,uWeather,uDay,uPhase,uHistory,uNight,uRain,uCaustics;
uniform vec3 uSun;
uniform int uScene;
uniform sampler2D uPrev;
out vec4 color;
const vec3 UP=vec3(0,1,0);
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
vec2 pick(vec2 a,vec2 b){return a.x<b.x?a:b;}
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float cloud(vec2 p){return .57*noise(p)+.29*noise(p*2.03+7.)+.14*noise(p*4.13+19.);}
float cylinder(vec3 p,vec2 rh){vec2 d=abs(vec2(length(p.xz),p.y))-rh;return min(max(d.x,d.y),0.)+length(max(d,0.));}
vec2 world(vec3 p){
 if(uScene==1){
   float r=length(p.xz-vec2(-.12,-.32));
   vec2 s=vec2(max(p.y-.20,1.35-r),1.); // A pool incised into the stone floor.
   s=pick(s,vec2(p.y-.075,4.));
   s=pick(s,vec2(max(abs(r-1.42)-.085,abs(p.y-.215)-.065),5.));
   float shell=abs(length(vec3(p.x,p.y-.35,p.z))-4.05)-.15;
   float eye=length(p.xz-vec2(-.95,-.70))-.98;
   return pick(s,vec2(max(shell,-eye),2.));
 }
 vec2 s=vec2(p.y,1.);
 if(uScene==2){
   s=pick(s,vec2(abs(p.x+2.55)-.12,2.));
   s=pick(s,vec2(abs(p.z+10.2)-.14,2.));
   float z=p.z-clamp(round(p.z/1.16),-8.,5.)*1.16;
   s=pick(s,vec2(box(vec3(p.x-1.78,p.y-1.48,z),vec3(.11,1.48,.10))-.012,5.));
   s=pick(s,vec2(box(vec3(p.x+.33,p.y-3.04,z),vec3(2.27,.12,.11))-.012,3.));
   s=pick(s,vec2(box(p-vec3(1.78,3.08,-1.65),vec3(.14,.16,7.85)),3.));
   s=pick(s,vec2(box(p-vec3(-2.20,.20,-2.),vec3(.30,.20,6.8)),5.));
   return s;
 }
 s=vec2(max(p.y,-p.z-2.85),1.);
 s=pick(s,vec2(max(abs(p.x+3.45)-.14,-p.z-2.84),2.));
 float cut=box(p-vec3(-.72,1.85,-2.65),vec3(1.32,1.04,1.));
 s=pick(s,vec2(max(abs(p.z+2.65)-.19,-cut),2.));
 s=pick(s,vec2(box(p-vec3(-.72,.79,-2.49),vec3(1.46,.062,.36))-.012,5.));
 if(uScene==0){
   vec3 q=p-vec3(-.72,1.02,-2.60); q.y-=clamp(round(q.y/.224),0.,8.)*.224;
   float c=cos(uAngle),b=sin(uAngle); q.yz=mat2(c,-b,b,c)*q.yz;
   s=pick(s,vec2(box(q,vec3(1.315,.026,.13))-.004,3.));
   s=pick(s,vec2(box(vec3(abs(p.x+.72)-1.04,p.y-1.91,p.z+2.62),vec3(.008,.98,.009)),3.));
 }
 // Continuous white plinth at the foot of the wall, part of the room itself.
 s=pick(s,vec2(box(p-vec3(1.65,.085,-2.39),vec3(1.06,.085,.19))-.009,5.));
 return s;
}
vec3 normal(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*world(p+k.xyy*e).x+k.yyx*world(p+k.yyx*e).x+k.yxy*world(p+k.yxy*e).x+k.xxx*world(p+k.xxx*e).x);}
float shadow(vec3 p,vec3 l){float d=.025,sh=1.;for(int i=0;i<38;i++){float h=world(p+l*d).x; if(h<.0012)return 0.;sh=min(sh,12.*h/d);d+=clamp(h,.018,1.4);if(d>11.)break;}return clamp(sh,0.,1.);}
float ao(vec3 p,vec3 n){float sum=0.,w=1.;for(int i=1;i<=5;i++){float h=float(i)*.089;sum+=max(0.,h-world(p+n*h).x)*w;w*=.64;}return clamp(1.-1.65*sum,.42,1.);}
// Analytic projection through the same SDF opening and slat cross-sections. Long
// shadow marches otherwise turn every narrow slit dark at grazing incidence.
float aperture(vec3 p,vec3 l){if(l.z>=-.015)return 0.;float d=(-2.60-p.z)/l.z;if(d<0.)return 0.;vec3 q=p+d*l;float blur=.008+.006*d;vec2 edge=vec2(1.29,.99)-abs(q.xy-vec2(-.72,1.85));float clear=smoothstep(-blur,blur,min(edge.x,edge.y));if(uScene!=0)return clear;
 float slope=l.y/l.z,c=cos(uAngle),s=sin(uAngle);float halfWidth=.026*abs(c-s*slope)+.13*abs(s+c*slope);float cy=1.02+.224*clamp(round((q.y-1.02)/.224),0.,8.);float strip=smoothstep(halfWidth-blur,halfWidth+blur,abs(q.y-cy));return clear*strip*smoothstep(.002,.012+blur,abs(abs(q.x+.72)-1.04));}
float foliage(vec2 uv){vec2 q=uv*.92; q.x+=sin(uTime*.18+q.y*2.)*(.018+.065*uWeather);float trunk=abs(q.x-.72-.35*q.y-.06*sin(4.5*q.y));float fork=abs(q.y-.46*q.x+.4+.09*sin(q.x*3.));float branch=min(smoothstep(.018,.054,trunk),smoothstep(.012,.035,fork));float leaves=smoothstep(.36,.65,cloud(q*3.2));return mix(.36,1.,branch*(.47+.53*leaves));}
vec3 sky(vec3 d){float h=clamp(d.y+.18,0.,1.);float c=cloud(d.xz/(abs(d.y)+.65)*2.+uTime*(.007+.018*uWeather));vec3 day=mix(vec3(.94,.79,.60),vec3(.30,.60,.81),h);day=mix(day,vec3(.80,.83,.80),smoothstep(.42,.85,c)*(.3+.68*uWeather));return mix(day,vec3(.075,.12,.22)+max(0.,d.y)*.035,uNight);}
void main(){vec2 pix=gl_FragCoord.xy+uOffset;vec2 uv=(2.*(pix+uJitter)-uSize)/uSize.y;
 vec3 ro=vec3(2.12,1.71,2.88),target=vec3(-.34,1.06,-1.62);float fov=.53;
 if(uScene==1){ro=vec3(1.66,1.41,2.04);target=vec3(-.85,1.55,-1.40);fov=.86;}
 if(uScene==2){ro=vec3(.80,1.52,4.30);target=vec3(-.48,1.37,-4.40);fov=.63;}
 if(uScene==3){ro=vec3(2.26,1.58,3.35);target=vec3(-.30,1.31,-2.17);}
 vec3 fw=normalize(target-ro),right=normalize(cross(fw,UP));
 // A thin film on the viewing pane: each drop refracts nearby rays and leaves a fading trail.
 float wetEdge=0.;if(uRain>.5){vec2 q=uv*vec2(16.,11.);float lane=floor(q.x);q.y+=uTime*(.23+.46*hash(vec2(lane,3.)))+hash(vec2(lane,1.))*5.;vec2 id=floor(q),f=fract(q)-vec2(.24+.54*hash(id),.29);float alive=smoothstep(.35,.76,hash(id+17.));f.x+=.035*sin(q.y*9.+lane);vec2 lens=f/vec2(.072,.095);float drop=length(lens),body=(1.-smoothstep(.72,1.12,drop))*alive;float trail=(1.-smoothstep(.009,.028,abs(f.x)))*smoothstep(.04,.11,f.y)*(1.-smoothstep(.1,.45,f.y))*alive;uv+=lens*body*.007+vec2(trail*.0017,0.);wetEdge=body*(.03+.20*max(0.,dot(normalize(lens+.001),vec2(-.65,.76)))*smoothstep(.22,.88,drop))+.014*trail;}
 vec3 rd=normalize(fw+fov*(uv.x*right+uv.y*cross(right,fw)));
 float t=.015;vec2 hit;bool found=false;for(int i=0;i<88;i++){hit=world(ro+rd*t);if(hit.x<max(.001,t*.00042)){found=true;break;}t+=hit.x*.93;if(t>23.)break;}
 vec3 col;if(!found){col=sky(rd)*1.32;if(uScene!=1&&uScene!=2){vec2 tree=(ro+rd*((-4.8-ro.z)/min(-.03,rd.z))).xy;col*=mix(vec3(.48,.60,.40),vec3(1.),smoothstep(.29,.64,cloud(tree*.94)+.16*tree.y-.28));}}
 else{vec3 p=ro+t*rd; vec3 n=normal(p,max(.0012,t*.00036));vec3 l=normalize(uSun);
 if(uScene==2)l=normalize(vec3(max(.20,-l.z),max(.15,l.y),l.x));
 if(uScene==1)l=normalize(vec3(l.x*.66,max(.82,l.y),l.z*.56));
 float surf=hit.y;vec3 base=vec3(.69,.694,.69);if(surf==2.)base=vec3(.81,.81,.795);if(surf==3.)base=vec3(.60,.614,.61);if(surf==5.)base=vec3(.68,.684,.67);
 if(uScene==1)base*=vec3(.883,.952,1.04);if(uScene==2)base*=vec3(.91,.97,.935);
 vec2 tx=p.xz*abs(n.y)+p.xy*abs(n.z)+p.zy*abs(n.x);float aggregate=noise(tx*62.);float wash=cloud(tx*2.45);base*=.89+.14*wash+.068*aggregate;
 if(surf==3.) base*=.87+.18*noise(vec2(tx.x*3.,tx.y*90.));
 if(surf==1.&&uScene!=1){vec2 seam=abs(fract(p.xz/vec2(1.48,1.08)+.5)-.5);base*=.86+.14*smoothstep(.001,.006,min(seam.x,seam.y));}
 float a=ao(p,n),nl=max(0.,dot(n,l));float sh=0.;if(nl>.001){if((uScene==0||uScene==3)&&(surf==1.||(surf==2.&&n.x>.85&&p.z>-2.41)))sh=aperture(p,l);else sh=shadow(p+n*.009,l);}vec2 projection=p.xz+l.xz*((4.-p.y)/max(.12,l.y));
 float cloudCover=smoothstep(.04,.96,uWeather)*smoothstep(.19,.68,cloud(projection*.26+uTime*.019));float skyMask=.98*(1.-.96*cloudCover);
 if(uScene!=1)sh*=mix(1.,foliage(projection),uScene==2?.40:.72);sh*=skyMask;
 vec3 sun=mix(vec3(1.,.55,.29),vec3(1.,.91,.73),smoothstep(.06,.84,uDay));sun=mix(sun,vec3(.52,.67,1.),uNight);
 vec3 fill=(vec3(.34,.38,.43)*(.80+.20*n.y)+vec3(.22,.123,.064)*max(0.,.70-n.y))*(1.-uNight*.45);
 fill=mix(fill,vec3(.29,.375,.49)*(.86+.14*n.y)*(1.-uNight*.45),cloudCover);
 col=base*(a*fill+sun*nl*sh*mix(2.85,1.05,uNight));
 if(surf==4.){vec2 q=p.xz;float waves=sin(q.x*9.+uTime*.47+sin(q.y*13.-uTime*.29))+sin(q.y*12.+uTime*.36+sin(q.x*8.));float caust=pow(max(0.,1.-abs(waves)*.74),5.);vec2 tile=floor(q*2.);float ring=length(fract(q*2.)-.5)-fract(uTime*.33+hash(tile))*.62;float rip=exp(-abs(ring)*64.)*uWeather;col=vec3(.046,.145,.125)*(.8+a*.4)+vec3(.31,.43,.27)*(uCaustics*caust*.48+rip*.30)*(sh*.68+.24)+sun*.32*sh+vec3(.13,.21,.23)*pow(1.-abs(rd.y),3.);}
 if(uScene==1&&surf==2.&&uCaustics>.5){float wave=sin(p.x*11.+sin(p.z*8.+uTime*.36)+p.y*4.)+sin(p.z*12.-uTime*.29);col+=vec3(.085,.14,.097)*exp(-2.9*abs(wave))*exp(-1.32*max(0.,p.y));}
 // Sparse drifting motes appear only in grazing light, not as fixed sensor noise.
 vec2 mq=uv*vec2(27.,24.)+vec2(uTime*.041,uTime*.076);vec2 mi=floor(mq);float mote=1.-smoothstep(.01,.055,length(fract(mq)-vec2(hash(mi),hash(mi+5.))));col+=sun*mote*smoothstep(.84,1.,hash(mi+9.))*.28*(1.-uNight)*smoothstep(.04,.48,nl*sh)*(1.-smoothstep(.84,.99,l.y));
 }
 col=mix(col,col*vec3(.79,.85,.95)+vec3(.023,.026,.037),uRain*.64)+wetEdge;col*=mix(.98,1.045,uPhase);col=clamp((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14),0.,1.); col=pow(col,vec3(1./2.2)); col*=1.-.065*min(1.5,dot(uv,uv)*.45);col+=(hash(pix+uJitter)-.5)/255.;float depth=found?min(.98,t/24.):1.;
 if(uHistory>.0){vec4 prev=texelFetch(uPrev,ivec2(gl_FragCoord.xy),0);col=mix(col,prev.rgb,uHistory*(1.-smoothstep(.004,.027,abs(prev.a-depth))));}
 color=vec4(col,depth);
}`;
export const present = `#version 300 es
precision highp float;
uniform sampler2D uImage;uniform vec2 uDest;
out vec4 color;
void main(){ivec2 sz=textureSize(uImage,0);vec2 p=(gl_FragCoord.xy/uDest)*vec2(sz)-.5;ivec2 b=ivec2(floor(p));vec2 f=fract(p);float d=texelFetch(uImage,clamp(ivec2(floor(p+.5)),ivec2(0),sz-1),0).a;vec3 sum=vec3(0);float w=0.;for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec4 s=texelFetch(uImage,clamp(b+ivec2(x,y),ivec2(0),sz-1),0);float k=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)*exp(-abs(s.a-d)*150.);sum+=s.rgb*k;w+=k;}color=vec4(sum/max(w,.00001),1);}`;
