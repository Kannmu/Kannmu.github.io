import {appearance,alignStroke,arrowheadData,hasPaint,networkFillFaces,paintedFill,paintedStroke,radialFocus} from './appearance.mjs';
import {box,I,inv,point,transformBox} from './model.mjs';

export const font = o => `${o.fontStyle||'normal'} ${o.fontWeight||400} ${o.fontSize||32}px ${o.fontFamily||'sans-serif'}`;
export const textAlign = o => o.textAnchor==='middle'?'center':o.textAnchor==='end'?'right':'left';
const cssColors=new Map();let colorCtx;
function rgba(color){
  if(cssColors.has(color))return cssColors.get(color);
  colorCtx??=Object.assign(document.createElement('canvas'),{width:1,height:1}).getContext('2d',{willReadFrequently:true});
  // Read RGB unpremultiplied by making recognized sRGB colors opaque first where possible.
  colorCtx.fillStyle='#000';colorCtx.fillStyle=color;const value=colorCtx.fillStyle;
  let out;
  if(/^#[\da-f]{6}$/i.test(value))out=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)).concat(1);
  else if(value.startsWith('rgba('))out=value.slice(5,-1).split(',').map(Number);
  else{colorCtx.clearRect(0,0,1,1);colorCtx.fillRect(0,0,1,1);out=Array.from(colorCtx.getImageData(0,0,1,1).data);out[3]/=255;}
  if(cssColors.size>=1024)cssColors.clear();cssColors.set(color,out);return out;
}
export function pickerColor(color,fallback) {return typeof color==='string' && hasPaint(color)?'#'+rgba(color).slice(0,3).map(n=>Math.round(n).toString(16).padStart(2,'0')).join(''):fallback;}
export function paint(ctx,p) {
  if(!hasPaint(p))return null;
  if(typeof p==='string')return p;
  const stops=p.stops;
  if(p.type==='linear' && p.x1===p.x2 && p.y1===p.y2 || p.type==='radial' && !(p.r>0))return stopColor(stops.at(-1));
  let g;
  if(p.type==='linear')g=ctx.createLinearGradient(p.x1,p.y1,p.x2,p.y2);
  else {
    const f=radialFocus(p);
    if(p.matrix)ctx.save();
    try{if(p.matrix)ctx.transform(...p.matrix);g=ctx.createRadialGradient(f.x,f.y,0,p.cx,p.cy,p.r);}
    finally{if(p.matrix)ctx.restore();}
  }
  let offset=0;
  for(const s of stops){offset=Math.max(offset,Math.min(1,s.offset));g.addColorStop(offset,stopColor(s));}
  return g;
}
function stopColor(s) {if(s.opacity==null||s.opacity===1)return s.color==='none'?'transparent':s.color;const [r,g,b,a]=rgba(s.color);return `rgba(${r},${g},${b},${a*s.opacity})`;}

const surfaces=[];
// Crop offscreen compositing to the transformed paint bounds and viewport. Reuse one buffer
// per recursion depth; ordinary opaque objects need neither an offscreen surface nor a copy.
function composite(ctx,b,depth,opacity,mode,draw){
  const t=ctx.getTransform(),bb=transformBox(b,[t.a,t.b,t.c,t.d,t.e,t.f]);
  const x=Math.max(0,Math.floor(bb.x)-2),y=Math.max(0,Math.floor(bb.y)-2),w=Math.min(ctx.canvas.width,Math.ceil(bb.X)+2)-x,h=Math.min(ctx.canvas.height,Math.ceil(bb.Y)+2)-y;
  if(w<=0||h<=0)return;
  const dest=surfaces[depth]??=(typeof OffscreenCanvas==='function'?new OffscreenCanvas(w,h):document.createElement('canvas')).getContext('2d');
  if(dest.canvas.width!==w||dest.canvas.height!==h){dest.canvas.width=w;dest.canvas.height=h;}
  else{dest.resetTransform();dest.clearRect(0,0,w,h);}
  dest.save();
  try{dest.setTransform(t.a,t.b,t.c,t.d,t.e-x,t.f-y);draw(dest,depth+1);}finally{dest.restore();}
  ctx.save();
  try{ctx.resetTransform();ctx.globalAlpha*=opacity;ctx.globalCompositeOperation=mode==='normal'?'source-over':mode;ctx.drawImage(dest.canvas,x,y);}finally{ctx.restore();}
}

export function strokePad(o,g){
  let n=0;
  for(const s of appearance(o.style).strokes){
    if(!paintedStroke(s))continue;
    const align=alignStroke(s,g.canAlign), half=align==='inside'?0:align==='outside'?s.width:s.width/2;
    const extension=half*Math.max(s.lineJoin==='miter'?s.miterLimit:1,s.lineCap==='square'?Math.SQRT2:1);
    n=Math.max(n,extension,s.lineCap==='arrow'&&g.hasOpen?3*s.width:0);
  }
  return n;
}
export const growBox=(b,p)=>p?box(b.x-p,b.y-p,b.X+p,b.Y+p):b;
function lineStyle(ctx,s,width){ctx.lineWidth=width;ctx.lineCap=s.lineCap==='arrow'?'butt':s.lineCap;ctx.lineJoin=s.lineJoin;ctx.miterLimit=s.miterLimit;ctx.setLineDash(s.dash);ctx.lineDashOffset=s.dashOffset;}
const arrowPaths=new WeakMap();
function arrow(g,w){let widths=arrowPaths.get(g);if(!widths){widths=new Map();arrowPaths.set(g,widths);}if(!widths.has(w)){const d=arrowheadData(g.contours,w);widths.set(w,d?new Path2D(d):null);}return widths.get(w);}
const networkPaths=new WeakMap();
function networkFills(o,g,fills){
  if(!Array.isArray(o.style?.fills)||!fills.some(paintedFill))return null;
  if(networkPaths.has(o))return networkPaths.get(o);
  const faces=networkFillFaces(o,g.faces),p=faces.length?new Path2D():null;
  if(p)for(const f of faces)p.addPath(f.path);
  networkPaths.set(o,p);return p;
}
function stylesText(ctx,o){ctx.font=font(o);ctx.textAlign=textAlign(o);ctx.textBaseline='alphabetic';}
function drawPaints(ctx,o,g,a,depth){
  const {path}=g,isText=o.type==='text',network=o.type==='network',fills=a.fills,strokes=a.strokes;
  const fillPath=network?networkFills(o,g,fills):path,rule=network?'evenodd':a.fillRule,baseAlpha=ctx.globalAlpha;
  const lines=isText?g.lines:null;
  if(isText)stylesText(ctx,o);
  function eachText(c,stroke){const op=stroke?'strokeText':'fillText';for(let i=0;i<lines.length;i++)c[op](lines[i],o.x,o.y+i*(o.fontSize||32)*1.2);}
  for(const f of fills){if(!paintedFill(f)||!isText&&!fillPath)continue;const color=paint(ctx,f.paint);if(!color)continue;ctx.fillStyle=color;ctx.globalAlpha=baseAlpha*f.opacity;if(isText)eachText(ctx,false);else ctx.fill(fillPath,rule);}
  if(network){
    const facePaints=(o.faces||[]).filter(f=>hasPaint(f.fill));
    if(facePaints.length){const byKey=new Map(facePaints.map(f=>[f.key,f.fill]));ctx.globalAlpha=baseAlpha;for(const f of g.faces){const color=paint(ctx,byKey.get(f.key));if(color){ctx.fillStyle=color;ctx.fill(f.path,'evenodd');}}}
  }
  for(const s of strokes){
    if(!paintedStroke(s))continue;
    const align=alignStroke(s,g.canAlign),width=s.width*(align==='center'?1:2);
    ctx.globalAlpha=baseAlpha*s.opacity;
    if(align==='outside'){
      if(rule==='evenodd'){
        const inverse=new Path2D(path),b=g.visual;inverse.rect(b.x-2,b.y-2,b.X-b.x+4,b.Y-b.y+4);
        ctx.save();ctx.clip(inverse,'evenodd');lineStyle(ctx,s,width);ctx.strokeStyle=paint(ctx,s.paint);ctx.stroke(path);ctx.restore();
      }else{
        // A rectangle+path inverse clip would switch a nonzero overlap to even-odd.
        ctx.globalAlpha=baseAlpha;
        composite(ctx,g.visual,depth,s.opacity,'normal',c=>{
          lineStyle(c,s,width);c.strokeStyle=paint(c,s.paint);c.stroke(path);
          c.globalCompositeOperation='destination-out';c.fillStyle='#000';c.fill(path,rule);
        });
      }
      continue;
    }
    if(align==='inside'){ctx.save();ctx.clip(path,rule);}
    const color=paint(ctx,s.paint);
    if(color){lineStyle(ctx,s,width);ctx.strokeStyle=color;if(isText)eachText(ctx,true);else ctx.stroke(path);
      if(s.lineCap==='arrow'&&g.hasOpen){const head=arrow(g,s.width);if(head){ctx.fillStyle=color;ctx.fill(head);}}
    }
    if(align==='inside')ctx.restore();
  }
}
export function canvasDrawObject(ctx,o,geom,depth=0){
  if(o.visible===false)return;
  const a=appearance(o.style);
  if(!a.opacity)return;
  const g=geom(o),draw=(c,d)=>{if(o.type==='group'){for(const child of o.children||[])canvasDrawObject(c,child,geom,d);}else drawPaints(c,o,g,a,d);};
  ctx.save();
  try{
    ctx.transform(...(o.matrix||I));
    if(a.opacity!==1||a.blendMode!=='normal')composite(ctx,g.visual,depth,a.opacity,a.blendMode,draw);
    else draw(ctx,depth);
  }finally{ctx.restore();}
}
export function canvasHitObject(o,p,tol,ctx,geom,bareFaces=false){
  const a=appearance(o.style),g=geom(o);
  if(o.type==='group'){for(let i=o.children.length-1;i>=0;i--){const c=o.children[i];if(c.visible!==false&&canvasHitObject(c,point(inv(c.matrix||I),p),tol,ctx,geom))return true;}return false;}
  if(o.type==='text')return p.x>=g.visual.x-tol&&p.x<=g.visual.X+tol&&p.y>=g.visual.y-tol&&p.y<=g.visual.Y+tol;
  const {path}=g;
  ctx.save();ctx.resetTransform();
  try{
    let inside=null;
    for(const s of a.strokes){if(!paintedStroke(s))continue;const align=alignStroke(s,g.canAlign),width=s.width*(align==='center'?1:2)+2*tol;
      if(s.lineCap==='arrow'&&g.hasOpen){const head=arrow(g,s.width);if(head&&ctx.isPointInPath(head,p.x,p.y))return true;}
      lineStyle(ctx,s,width);ctx.setLineDash([]); // select the dashed stroke between dashes, too
      if(ctx.isPointInStroke(path,p.x,p.y)){
        if(align==='center')return true;
        inside??=ctx.isPointInPath(path,p.x,p.y,a.fillRule);
        if(inside===(align==='inside'))return true;
        ctx.lineWidth=Math.max(.0001,2*tol);if(ctx.isPointInStroke(path,p.x,p.y))return true;
      }
    }
    if(o.type==='network'){
      const fill=networkFills(o,g,a.fills);
      if(fill&&ctx.isPointInPath(fill,p.x,p.y,'evenodd'))return true;
      // A face without paint stays clickable for the bucket. Other canvas tools avoid walking
      // the face graph until the caller explicitly requests a bare face test.
      const byKey=new Set((o.faces||[]).filter(f=>hasPaint(f.fill)).map(f=>f.key));
      if((bareFaces||byKey.size)&&g.faces.some(f=>(bareFaces||byKey.has(f.key))&&ctx.isPointInPath(f.path,p.x,p.y,'evenodd')))return true;
    }else if(a.fills.some(paintedFill)&&(inside??ctx.isPointInPath(path,p.x,p.y,a.fillRule)))return true;
    if(!a.fills.some(paintedFill)&&!a.strokes.some(paintedStroke)){ctx.lineWidth=Math.max(.0001,2*tol);ctx.setLineDash([]);return ctx.isPointInStroke(path,p.x,p.y);}
    return false;
  }finally{ctx.restore();}
}
