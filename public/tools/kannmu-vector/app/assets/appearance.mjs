// Ordered paint stacks are stored bottom-to-top. A missing stack reads the legacy v1 fields;
// an explicitly empty stack paints nothing. Both the workbench and interchange use this adapter.
export const BLEND_MODES = Object.freeze(['normal','multiply','screen','overlay','darken','lighten','color-dodge','color-burn','hard-light','soft-light','difference','exclusion','hue','saturation','color','luminosity']);
export const STROKE_ALIGNS = Object.freeze(['inside','center','outside']);
export const MAX_PAINT_LAYERS = 32;
const pick = (v, values, fallback) => values.includes(v) ? v : fallback;
const finite = (v, fallback) => v == null || v === '' || !Number.isFinite(+v) ? fallback : +v;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const alpha = (v, fallback = 1) => clamp(finite(v, fallback), 0, 1);
const cache = new WeakMap();
const EMPTY = {};
const fillLayer = (p) => ({paint:p?.paint ?? 'none',opacity:alpha(p?.opacity),enabled:p?.enabled !== false});
const strokeLayer = (p) => ({...fillLayer(p),width:Math.max(0,finite(p?.width,1)),align:pick(p?.align,STROKE_ALIGNS,'center'),lineCap:pick(p?.lineCap,['butt','round','square','arrow'],'round'),lineJoin:pick(p?.lineJoin,['miter','round','bevel'],'round'),dash:Array.isArray(p?.dash) ? p.dash : [],dashOffset:finite(p?.dashOffset,0),miterLimit:clamp(finite(p?.miterLimit,4),1,100)});
export function appearance(s = EMPTY) {
  s ??= EMPTY;
  if(cache.has(s)) return cache.get(s);
  const out = {opacity:alpha(s.opacity),blendMode:pick(s.blendMode,BLEND_MODES,'normal'),fillRule:s.fillRule === 'nonzero' ? 'nonzero' : 'evenodd',
    fills:Array.isArray(s.fills) ? s.fills.map(fillLayer) : hasPaint(s.fill) ? [fillLayer({paint:s.fill,opacity:s.fillOpacity})] : [],
    strokes:Array.isArray(s.strokes) ? s.strokes.map(strokeLayer) : hasPaint(s.stroke) && s.strokeWidth > 0 ? [strokeLayer({paint:s.stroke,opacity:s.strokeOpacity,width:s.strokeWidth,align:s.strokeAlign,lineCap:s.lineCap,lineJoin:s.lineJoin,dash:s.dash,dashOffset:s.dashOffset,miterLimit:s.miterLimit})] : []};
  cache.set(s,out);
  return out;
}
export function hasPaint(p) {return typeof p === 'string' ? p !== '' && p !== 'none' && p !== 'transparent' : (p?.type === 'linear' || p?.type === 'radial') && !!p.stops?.length;}
export const paintedFill = p => p.enabled && p.opacity > 0 && hasPaint(p.paint);
export const paintedStroke = p => p.width > 0 && paintedFill(p);
export function strokeAlign(o, contours) {return o.type !== 'network' && o.type !== 'text' && !!contours?.length && contours.every(c=>c.closed);}
export const alignStroke = (p,canAlign) => canAlign ? p.align : 'center';
export function networkFillFaces(o, faces) {
  if(!Array.isArray(o.style?.fills) || !faces.length) return [];
  const marked = new Map((o.faces || []).filter(f=>typeof f.appearance === 'boolean').map(f=>[f.key,f.appearance]));
  const hasTrue=[...marked.values()].some(Boolean);
  return faces.filter(f=>marked.has(f.key) ? marked.get(f.key) : !hasTrue);
}

// A v1 network edge is a trail. Closed trails have no end; an open trail's tangent comes
// from the first noncoincident control/anchor, even when its first cubic derivative is zero.
export function arrowheadData(contours,width) {
  if(!(width > 0) || !contours) return '';
  let d = '';
  for(const {closed,nodes} of contours) {
    if(closed || nodes.length < 2) continue;
    for(const start of [true,false]) {
      const p = start ? nodes[0] : nodes.at(-1), q = start ? nodes[1] : nodes.at(-2);
      let x = 0, y = 0, l = 0;
      for(const r of start ? [p.out,q.in,q] : [p.in,q.out,q]) {
        if(!r) continue;
        x = p.x-r.x; y = p.y-r.y; l = Math.hypot(x,y);
        if(l > 1e-9) break;
      }
      if(l <= 1e-9) continue;
      const tip = [p.x+2.6*width*x/l,p.y+2.6*width*y/l], a = [p.x-1.25*width*y/l,p.y+1.25*width*x/l], b = [p.x+1.25*width*y/l,p.y-1.25*width*x/l];
      d += `M${a.join(' ')}L${tip.join(' ')}L${b.join(' ')}Z`;
    }
  }
  return d;
}

// Legacy values are passive once a stack exists. Strip them when intentionally reusing the
// selected object's style as a different kind of drawing tool (pen, line, or text defaults).
export function toolAppearance(s) {
  const a = appearance(s), fill = a.fills.findLast(paintedFill), stroke = a.strokes.findLast(paintedStroke);
  return {fill:fill?.paint ?? 'none',fillOpacity:fill?.opacity ?? 1,stroke:stroke?.paint ?? 'none',strokeOpacity:stroke?.opacity ?? 1,strokeWidth:stroke?.width ?? 0,opacity:a.opacity,blendMode:a.blendMode,fillRule:a.fillRule,lineCap:stroke?.lineCap ?? s?.lineCap ?? 'round',lineJoin:stroke?.lineJoin ?? s?.lineJoin ?? 'round',dash:stroke?.dash ?? [],dashOffset:stroke?.dashOffset ?? 0,miterLimit:stroke?.miterLimit ?? 4};
}
const assignStack = (o,k,ps) => ({...o,style:{...o.style,[k]:ps}});
export function paintTopFill(o,paint) {
  const {fills} = appearance(o.style);
  const i = fills.findLastIndex(paintedFill);
  return assignStack(o,'fills',i < 0 ? [...fills,fillLayer({paint})] : fills.map((p,j)=>j === i ? {...p,paint} : p));
}
export function swapAppearance(o) {
  if(o.type === 'group') return o;
  const a = appearance(o.style);
  return {...o,style:{...o.style,fills:a.strokes.map(fillLayer),strokes:a.fills.map(p=>strokeLayer({...p,width:1}))}};
}

const DEFAULT_FILL = '#f68d69', DEFAULT_STROKE = '#342d48', END_COLOR = '#665ac7';
const solid = (p,def) => typeof p === 'string' && hasPaint(p) ? p : p?.stops?.[0]?.color ?? def;
function gradient(p,type,bounds,def) {
  if(p?.type === type) return p;
  const {x=0,y=0,X=x+100,Y=y+100} = bounds ?? {};
  const stops = p?.stops ?? [{offset:0,color:solid(p,def)},{offset:1,color:END_COLOR}];
  if(type === 'radial')return {type,cx:(x+X)/2,cy:(y+Y)/2,r:Math.max(1,Math.max(X-x,Y-y)/2),stops};
  return {type,x1:x,y1:y,x2:X===x && Y===y ? x+1 : X,y2:Y,stops};
}
function changeLayer(p,k,v,bounds,kind) {
  const n = finite(v,NaN),def = kind === 'strokes' ? DEFAULT_STROKE : DEFAULT_FILL;
  if(k === 'paint') return ['linear','radial'].includes(v) ? {...p,paint:gradient(p.paint,v,bounds,def)} : v === 'solid' ? {...p,paint:solid(p.paint,def)} : p;
  if(k === 'color' || k === 'endColor') {
    if(!/^#[\da-f]{6}$/i.test(v)) return p;
    const g=p.paint;
    if(g?.stops?.length){const i=k==='color'?0:g.stops.length-1;return {...p,paint:{...g,stops:g.stops.map((s,j)=>j===i?{...s,color:v}:s)}};}
    return k === 'color' ? {...p,paint:v} : p;
  }
  if(k === 'opacity') return Number.isFinite(n) ? {...p,opacity:alpha(n/100)} : p;
  if(kind !== 'strokes') return p;
  if(k === 'width') return Number.isFinite(n) ? {...p,width:clamp(n,0,2048)} : p;
  if(k === 'align' && STROKE_ALIGNS.includes(v)) return {...p,align:v};
  if(k === 'lineCap' && ['butt','round','square','arrow'].includes(v)) return {...p,lineCap:v};
  if(k === 'lineJoin' && ['round','bevel','miter'].includes(v)) return {...p,lineJoin:v};
  if(k === 'dash'){const dash=String(v).trim().split(/[ ,]+/).filter(Boolean).map(Number);return dash.length<=128 && dash.every(d=>Number.isFinite(d)&&d>=0&&d<=1e9) ? {...p,dash:dash.some(d=>d>0)?dash:[]} : p;}
  return p;
}
export function applyAppearance(o,k,v,bounds) {
  const a=appearance(o.style);
  if(k === 'appearance:opacity') return Number.isFinite(finite(v,NaN)) ? {...o,style:{...o.style,opacity:alpha(+v/100)}} : o;
  if(k === 'appearance:blend') return BLEND_MODES.includes(v) ? {...o,style:{...o.style,blendMode:v}} : o;
  const property=/^appearance:(fill|stroke):(\d+):([a-zA-Z]+)$/.exec(k),action=/^appearance-(fill|stroke)-(add|up|down|remove|toggle)(?::(\d+))?$/.exec(k);
  if(!property && !action) return undefined;
  if(o.type === 'group') return o;
  const kind=(property??action)[1]+'s',ps=a[kind];
  if(property){const [, ,index,key]=property,i=+index;if(!ps[i])return o;const p=changeLayer(ps[i],key,v,bounds,kind);return p===ps[i]?o:assignStack(o,kind,ps.map((x,j)=>i===j?p:x));}
  const [, ,cmd,index]=action,i=+index;
  if(cmd==='add'){
    if(ps.length>=MAX_PAINT_LAYERS)return o;
    const p=kind==='fills'?fillLayer({paint:DEFAULT_FILL}):strokeLayer({paint:DEFAULT_STROKE,width:1});
    // Adding above an existing layer immediately reveals both layers.
    if(ps.some(paintedFill)) p.opacity=.5;
    return assignStack(o,kind,[...ps,p]);
  }
  if(!ps[i]) return o;
  if(cmd==='remove')return assignStack(o,kind,ps.filter((_,j)=>i!==j));
  if(cmd==='toggle')return assignStack(o,kind,ps.map((p,j)=>i===j?{...p,enabled:!p.enabled}:p));
  const j=i+(cmd==='up'?1:-1);
  if(!ps[j])return o;
  return assignStack(o,kind,ps.map((p,k)=>i===k?ps[j]:j===k?ps[i]:p));
}

const identity = [1,0,0,1,0,0];
const project = ([a,b,c,d,e,f],p) => ({x:a*p.x+c*p.y+e,y:b*p.x+d*p.y+f});
function unproject([a,b,c,d,e,f],{x,y}){const det=a*d-b*c;return det?{x:(d*(x-e)-c*(y-f))/det,y:(-b*(x-e)+a*(y-f))/det}:null;}
export function radialFocus(g) {
  const dx=(g.fx??g.cx)-g.cx,dy=(g.fy??g.cy)-g.cy,dist=Math.hypot(dx,dy),k=dist>0?Math.min(1,Math.max(0,g.r)*(1-1e-6)/dist):1;
  return {x:g.cx+dx*k,y:g.cy+dy*k};
}
function currentGradient(o,target) {
  const a=appearance(o.style), m=/^(fill|stroke):(\d+)$/.exec(target);
  if(m){const k=m[1]+'s',i=+m[2],p=a[k][i];return p?.enabled && p.paint?.stops?.length ? {k,i,p,g:p.paint} : null;}
  return null;
}
export function gradientHandles(o,target) {
  const item=currentGradient(o,target);if(!item)return [];
  const g=item.g,last=g.stops.at(-1).color,first=g.stops[0].color;
  const h=(key,p,color)=>({key:`${target}:${key}`,p,color});
  if(g.type==='linear')return [h('start',{x:g.x1,y:g.y1},first),h('end',{x:g.x2,y:g.y2},last)];
  if(g.type!=='radial')return [];
  const m=g.matrix??identity,focus=radialFocus(g),out=[h('center',project(m,{x:g.cx,y:g.cy}),first),h('radius',project(m,{x:g.cx+g.r,y:g.cy}),last)];
  if(Math.hypot(focus.x-g.cx,focus.y-g.cy)>1e-6)out.push(h('focus',project(m,focus),first));
  return out;
}
export function moveGradientHandle(o,key,localPt) {
  if(!key)return o;
  const j=key.lastIndexOf(':'),what=key.slice(j+1),item=currentGradient(o,key.slice(0,j));if(!item)return o;
  const {k,i,p,g}=item,pt=unproject(g.matrix??identity,localPt);if(!pt)return o;
  let paint;
  if(g.type==='linear')paint={...g,...(what==='start'?{x1:pt.x,y1:pt.y}:{x2:pt.x,y2:pt.y})};
  else if(what==='radius')paint={...g,r:Math.max(.001,Math.hypot(pt.x-g.cx,pt.y-g.cy))};
  else if(what==='focus'){const f=radialFocus({...g,fx:pt.x,fy:pt.y});paint={...g,fx:f.x,fy:f.y};}
  else{paint={...g,cx:pt.x,cy:pt.y,...(g.fx!=null?{fx:g.fx+pt.x-g.cx}:{}),...(g.fy!=null?{fy:g.fy+pt.y-g.cy}:{})};}
  return assignStack(o,k,appearance(o.style)[k].map((x,j)=>i===j?{...p,paint}:x));
}
