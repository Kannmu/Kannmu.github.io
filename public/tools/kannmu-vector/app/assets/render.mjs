import * as G from './geometry.mjs';
import {I,inv,point,mul,box,union,corners,transformBox,SpatialIndex} from './model.mjs';
import {gradientHandles,strokeAlign} from './appearance.mjs';
import {shapeHandles} from './shape-handles.mjs';
import {canvasDrawObject,canvasHitObject,font,growBox,strokePad,textAlign} from './appearance-canvas.mjs';
export {paint} from './appearance-canvas.mjs';
const cache=new WeakMap();let meter;
const toPath=cs=>G.traceContours(new Path2D(),cs);
export function geom(o){
  if(cache.has(o))return cache.get(o);
  let b=null,visual=null,path,faces,contours=[],lines;
  const extend=p=>{if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)){if(!b)b=box(p.x,p.y,p.x,p.y);else{b.x=Math.min(b.x,p.x);b.y=Math.min(b.y,p.y);b.X=Math.max(b.X,p.x);b.Y=Math.max(b.Y,p.y);}}};
  if(o.type==='group'){
    for(const c of o.children||[])if(c.visible!==false){const v=geom(c),m=c.matrix||I;b=union(b,transformBox(v.b,m));visual=union(visual,transformBox(v.visual,m));}
  }else if(o.type==='text'){
    meter??=document.createElement('canvas').getContext('2d');meter.font=font(o);meter.textAlign=textAlign(o);meter.textBaseline='alphabetic';
    lines=String(o.text??'').split(/\r?\n/);const s=o.fontSize||32;
    for(let i=0;i<lines.length;i++){const m=meter.measureText(lines[i]),y=o.y+i*s*1.2;extend({x:o.x-m.actualBoundingBoxLeft,y:y-Math.max(s,m.actualBoundingBoxAscent||0)});extend({x:o.x+m.actualBoundingBoxRight,y:y+Math.max(s*.22,m.actualBoundingBoxDescent||0)});}
  }else{
    contours=G.shapeContours(o);path=toPath(contours);
    if(o.type==='network'){for(const n of o.nodes)extend(n);for(const e of o.edges){extend(e.c1);extend(e.c2);}}
    else for(const c of contours)for(const n of c.nodes){extend(n);extend(n.in);extend(n.out);}
  }
  b??=box(0,0,0,0);
  const v={b,path,contours,lines,canAlign:strokeAlign(o,contours),hasOpen:contours.some(c=>!c.closed),get faces(){return faces??=(o.type==='network'?G.networkFaces(o).map(f=>({key:f.key,interior:f.interior,contours:f.contours,path:toPath(f.contours)})):[]);}};
  v.visual=visual??growBox(b,strokePad(o,v));cache.set(o,v);return v;
}
export function drawObject(ctx,o){canvasDrawObject(ctx,o,geom);}
export class Scene {
 constructor(doc,scope=null){this.all=new Map();this.items=[];this.roots=[];let order=0;const walk=(o,m,parent,l,visible,locked)=>{const world=mul(m,o.matrix||I),g=geom(o),bb=transformBox(g.b,world),b=g.visual===g.b?bb:transformBox(g.visual,world);const i={o,m:world,pm:m,bb,b,order:order++,parent,layer:l,visible:visible&&o.visible!==false,locked:locked||!!o.locked};this.all.set(o.id,i);if(i.visible){if(parent===l.id)this.roots.push(i);if((scope?parent===scope:parent===l.id)&&!i.locked)this.items.push(i);}if(o.children)for(const c of o.children)walk(c,world,o.id,l,i.visible,i.locked);};for(const l of doc.layers)for(const o of l.objects)walk(o,I,l.id,l,l.visible!==false,!!l.locked);this.index=new SpatialIndex(this.items);this.renderIndex=new SpatialIndex(this.roots);}
 selection(ids){return Array.from(ids,id=>this.all.get(id)).filter(i=>i&&i.visible&&!i.locked);}
 bounds(ids){return this.selection(ids).reduce((a,i)=>union(a,i.bb),null);}
 hit(p,tol,ctx,bareFaces=false){const hits=this.index.query(box(p.x-tol,p.y-tol,p.x+tol,p.y+tol)).reverse();for(const i of hits){if(canvasHitObject(i.o,point(inv(i.m),p),tol/Math.max(.0001,Math.hypot(i.m[0],i.m[1])),ctx,geom,bareFaces))return i;}return null;}
}
export const screen=(v,p)=>({x:p.x*v.s+v.x,y:p.y*v.s+v.y});export const world=(v,p)=>({x:(p.x-v.x)/v.s,y:(p.y-v.y)/v.s});
export const viewBox=(v)=>box(-v.x/v.s,-v.y/v.s,(v.w-v.x)/v.s,(v.h-v.y)/v.s);
function line(c,a,b,color,width=1,dash=[]){c.beginPath();c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();c.setLineDash([]);}
function dot(c,p,r,fill,round=true){c.fillStyle=fill;c.strokeStyle='#5145bc';c.lineWidth=1.5;c.beginPath();if(round)c.arc(p.x,p.y,r,0,Math.PI*2);else c.rect(p.x-r,p.y-r,2*r,2*r);c.fill();c.stroke();}
export function editPoints(i){const o=i.o,out=[];if(o.type==='network'){for(const n of o.nodes)out.push({kind:'node',id:n.id,p:n});for(const e of o.edges){for(const [k,id] of [['c1',e.a],['c2',e.b]])if(e[k])out.push({kind:k,id:e.id,node:id,p:e[k]});}}else {const cs=o.contours||[{nodes:o.nodes||[],closed:o.closed}];cs.forEach((c,ci)=>c.nodes.forEach((n,j)=>{out.push({kind:'node',id:j,ci,p:n});for(const k of ['in','out'])if(n[k])out.push({kind:k,id:j,ci,node:j,p:n[k]});}));}return out.map(h=>({...h,p:point(i.m,h.p)}));}
export function edges(o){if(o.type==='network'){const ns=new Map(o.nodes.map(n=>[n.id,n]));return o.edges.map(e=>({a:ns.get(e.a),b:ns.get(e.b),c1:e.c1,c2:e.c2,id:e.id}));}const cs=o.contours||[{nodes:o.nodes||[],closed:o.closed}];return cs.flatMap((c,ci)=>c.nodes.slice(0,c.closed?undefined:-1).map((a,j)=>{const b=c.nodes[(j+1)%c.nodes.length];return {a,b,c1:a.out,c2:b.in,ci,id:j};}));}
export function bez(e,t){const u=1-t,a=e.a,b=e.b,c=e.c1||a,d=e.c2||b;if(!e.c1&&!e.c2)return {x:a.x*u+b.x*t,y:a.y*u+b.y*t};return {x:u**3*a.x+3*u*u*t*c.x+3*u*t*t*d.x+t**3*b.x,y:u**3*a.y+3*u*u*t*c.y+3*u*t*t*d.y+t**3*b.y};}
export function handles(b){return [...corners(b),{x:(b.x+b.X)/2,y:b.y},{x:b.X,y:(b.y+b.Y)/2},{x:(b.x+b.X)/2,y:b.Y},{x:b.x,y:(b.y+b.Y)/2}];}
export class Renderer {
 constructor(canvas,overlay,s){this.c=canvas;this.o=overlay;this.ctx=canvas.getContext('2d');this.ov=overlay.getContext('2d');this.s=s;this.dirty=0;this.raf=0;this.paper=document.createElement('div');this.paper.className='kv-artboard-paper';this.paper.setAttribute('aria-hidden','true');canvas.before(this.paper);}
 request(main=true){this.dirty|=main?3:2;if(!this.raf)this.raf=requestAnimationFrame(()=>{this.raf=0;const n=this.dirty;this.dirty=0;if(n&1)this.base();if(n&2)this.overlay();});}
 resize(){const v=this.s.v,r=this.c.getBoundingClientRect();const d=Math.min(devicePixelRatio||1,2.5);v.w=r.width;v.h=r.height;v.d=d;for(const c of [this.c,this.o]){c.width=Math.max(1,Math.round(r.width*d));c.height=Math.max(1,Math.round(r.height*d));}this.request();}
 start(c){const v=this.s.v;c.setTransform(v.d,0,0,v.d,0,0);c.clearRect(0,0,v.w,v.h);return v;}
 base(){const c=this.ctx,s=this.s,v=this.start(c),visible=viewBox(v),p=screen(v,{x:0,y:0});const board=`${p.x},${p.y},${s.doc.width*v.s},${s.doc.height*v.s}`;if(this.board!==board){this.board=board;Object.assign(this.paper.style,{transform:`translate(${p.x}px,${p.y}px)`,width:`${s.doc.width*v.s}px`,height:`${s.doc.height*v.s}px`});}c.save();c.translate(v.x,v.y);c.scale(v.s,v.s);for(const i of s.scene.renderIndex.query(visible))drawObject(c,i.o);c.restore();}
 overlay(){const c=this.ov,s=this.s,v=this.start(c),sp=p=>screen(v,p),accent='#5544bd';const b=s.scene.bounds(s.sel);if(b&&!s.edit&&!s.drawing){const a=sp({x:b.x,y:b.y}),z=sp({x:b.X,y:b.Y});c.strokeStyle=accent;c.lineWidth=1.25;c.strokeRect(a.x,a.y,z.x-a.x,z.y-a.y);for(const p of handles(b))dot(c,sp(p),3.7,'#fff',false);const mid=sp({x:(b.x+b.X)/2,y:b.y});line(c,mid,{x:mid.x,y:mid.y-20},accent);dot(c,{x:mid.x,y:mid.y-22},3.7,'white');}
const edit=s.scene.all.get(s.edit||s.drawing?.id);if(edit){const pts=editPoints(edit),key=h=>`${h.ci??''}/${h.id}`,nodes=new Map(pts.filter(h=>h.kind==='node').map(h=>[key(h),h]));const shown=p=>p.x>=-10&&p.x<=v.w+10&&p.y>=-10&&p.y<=v.h+10;
 for(const h of pts)if(h.kind!=='node'){const n=nodes.get(`${h.ci??''}/${h.node}`);if(n){const p=sp(h.p);line(c,sp(n.p),p,accent);if(shown(p))dot(c,p,3,'#f3d7ff');}}
 c.beginPath();c.fillStyle='white';c.strokeStyle='#5145bc';c.lineWidth=1.5;let selected,anchorCount=0;for(const h of nodes.values()){const p=sp(h.p);if(!shown(p))continue;if(h.id===s.node?.id&&h.ci===s.node?.ci)selected=p;else {c.rect(p.x-4.3,p.y-4.3,8.6,8.6);if(++anchorCount%64===0){c.fill();c.stroke();c.beginPath();}}}c.fill();c.stroke();if(selected)dot(c,selected,4.3,'#6556cd',false);
 if(s.drawing&&s.hover){const n=nodes.get(`/${s.drawing.last}`);if(n){const a=sp(n.p),z=sp(s.hover);if(s.drawing.out){const h=sp(point(edit.m,s.drawing.out));c.beginPath();c.strokeStyle=accent;c.lineWidth=1;c.setLineDash([4,4]);c.moveTo(a.x,a.y);c.bezierCurveTo(h.x,h.y,z.x,z.y,z.x,z.y);c.stroke();c.setLineDash([]);}else line(c,a,z,accent,1,[4,4]);}}if(s.mid&&!s.drawing)dot(c,sp(s.mid),3,'#ffb96a');}
if(s.gradient&&s.sel.size===1){const i=s.scene.selection(s.sel)[0],h=i?gradientHandles(i.o,s.gradient).map(h=>({...h,p:sp(point(i.m,h.p))})):[];if(h.length){line(c,h[0].p,h[1].p,accent,2);if(h[2])line(c,h[0].p,h[2].p,accent,1,[3,3]);for(const x of h)dot(c,x.p,6,x.color);}}
if(!s.edit&&!s.drawing&&!s.gradient&&s.sel.size===1){const i=s.scene.selection(s.sel)[0];if(i)for(const h of shapeHandles(i.o,1/(v.s*Math.max(.0001,Math.hypot(i.m[0],i.m[1]))))){const p=sp(point(i.m,h.p));dot(c,p,4,'#ffd66e');}}
if(s.marquee){const q=s.marquee,a=sp({x:q.x,y:q.y}),z=sp({x:q.X,y:q.Y});c.fillStyle='#6952ca19';c.strokeStyle=accent;c.lineWidth=1;c.fillRect(a.x,a.y,z.x-a.x,z.y-a.y);c.strokeRect(a.x,a.y,z.x-a.x,z.y-a.y);}
for(const g of s.guides||[]){const a=sp(g.a),b=sp(g.b);line(c,a,b,'#d72c61',1,g.label?[]:[4,3]);if(g.label){c.font='bold 11px system-ui';c.fillStyle='#aa1246';c.fillText(g.label,(a.x+b.x)/2+4,(a.y+b.y)/2-4);}}}
}
