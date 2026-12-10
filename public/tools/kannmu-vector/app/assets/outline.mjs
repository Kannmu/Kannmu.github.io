// Offline TrueType outlines. Read only the chosen file; never install a system font.
// Supports Unicode cmap 4/12, glyf/loca, compound components, hmtx and classic kerning.
const bad = () => { throw new RangeError('This outline requires a supported static TrueType font.'); };
const mid = (a,b) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
function reader(buffer, base=0, len=buffer.byteLength) {
  const d = new DataView(buffer, base, len); let p=0;
  return { seek(n){if(n<0||n>len)bad();p=n;}, tell:()=>p,
    i8:()=>d.getInt8(p++), u8:()=>d.getUint8(p++),
    u16(){const n=d.getUint16(p);p+=2;return n;}, i16(){const n=d.getInt16(p);p+=2;return n;},
    u32(){const n=d.getUint32(p);p+=4;return n;}, sub(o,n=len-o){if(o<0||n<0||o+n>len)bad();return reader(buffer,base+o,n);},len };
}
function font(buffer) {
  const r=reader(buffer); if(r.u32()!==0x00010000)bad();
  const tables=new Map(),cnt=r.u16();r.seek(12);if(cnt>512)bad();
  for(let i=0;i<cnt;i++){const tag=String.fromCharCode(r.u8(),r.u8(),r.u8(),r.u8());r.u32();tables.set(tag,r.sub(r.u32(),r.u32()));}
  const get=k=>tables.get(k)||bad();if(tables.has('fvar'))bad();
  const head=get('head');head.seek(18);const units=head.u16();if(!units)bad();head.seek(50);const longLoc=head.i16()===1;
  const maxp=get('maxp');maxp.seek(4);const count=maxp.u16();const hhea=get('hhea');hhea.seek(34);const numH=hhea.u16();if(!numH||numH>count)bad();
  const hmtx=get('hmtx'),glyf=get('glyf'),loca=get('loca'),cm=get('cmap');
  cm.seek(2);const nc=cm.u16();let cm4,cm12;
  for(let i=0;i<nc;i++){const plat=cm.u16(),enc=cm.u16(),off=cm.u32();if(plat!==0&&!(plat===3&&(enc===1||enc===10)))continue;
    const t=cm.sub(off);const f=t.u16();if(f===4)cm4=t.sub(0,t.u16());if(f===12){t.u16();cm12=t.sub(0,t.u32());}}
  if(!cm4&&!cm12)bad();
  function glyphID(cp){
    if(cm12){const t=cm12;t.seek(12);let l=0,h=t.u32()-1;while(l<=h){const m=Math.floor((l+h)/2);t.seek(16+12*m);const a=t.u32(),b=t.u32(),id=t.u32();if(cp<a)h=m-1;else if(cp>b)l=m+1;else return id+cp-a;}}
    if(!cm4||cp>65535)return 0;const t=cm4;t.seek(6);const n=t.u16()/2;let l=0,h=n-1;while(l<h){const m=(l+h)>>1;t.seek(14+2*m);if(t.u16()<cp)l=m+1;else h=m;}t.seek(14+2*l);if(cp>t.u16())return 0;
    t.seek(16+2*n+2*l);const a=t.u16();if(cp<a)return 0;t.seek(16+4*n+2*l);const delta=t.i16(),p=16+6*n+2*l;t.seek(p);const offset=t.u16();if(!offset)return (cp+delta)&65535;t.seek(p+offset+2*(cp-a));const id=t.u16();return id?(id+delta)&65535:0;
  }
  const advance=id=>{hmtx.seek(4*Math.min(id,numH-1));return hmtx.u16();};
  const kern=new Map(),kt=tables.get('kern');if(kt&&kt.u16()===0){const n=kt.u16();for(let i=0;i<n;i++){const pos=kt.tell();kt.u16();const len=kt.u16(),flags=kt.u16();if(len<6)bad();if((flags&0xff07)===1){const sub=kt.sub(pos,len);sub.seek(6);const pairs=sub.u16();sub.seek(14);for(let j=0;j<pairs;j++)kern.set(sub.u32(),sub.i16());}kt.seek(pos+len);}}
  const cache=new Map();let total=0;
  function glyph(id,depth=0){if(id<0||id>=count||depth>20)bad();if(cache.has(id))return cache.get(id);loca.seek(id*(longLoc?4:2));const offset=()=>longLoc?loca.u32():2*loca.u16();const a=offset(),b=offset();if(a===b)return [];const g=glyf.sub(a,b-a),n=g.i16();g.seek(10);const rings=[];
    if(n>=0){const ends=Array.from({length:n},()=>g.u16());const ins=g.u16();g.seek(g.tell()+ins);const size=n?ends.at(-1)+1:0;const flags=[];
      while(flags.length<size){const f=g.u8();let repeats=(f&8)?g.u8()+1:1;if(repeats+flags.length>size)bad();while(repeats--)flags.push(f);}
      function axis(short,same){let v=0;return flags.map(f=>v+=(f&short)?((f&same)?1:-1)*g.u8():((f&same)?0:g.i16()));}
      const x=axis(2,16),y=axis(4,32);let j=0;for(const end of ends){if(end<j)bad();const ring=[];for(;j<=end;j++)ring.push({x:x[j],y:y[j],on:!!(flags[j]&1)});rings.push(ring);}total+=size;
    }else if(n===-1){let f;const flat=[];do {f=g.u16();const component=g.u16(),xy=f&2,long=f&1;const argument=()=>long?(xy?g.i16():g.u16()):(xy?g.i8():g.u8());const a=argument(),b=argument();let xx=1,xyM=0,yx=0,yy=1;const frac=()=>g.i16()/16384;
        if(f&8)xx=yy=frac();else if(f&64){xx=frac();yy=frac();}else if(f&128){xx=frac();yx=frac();xyM=frac();yy=frac();}
        const parts=glyph(component,depth+1).map(r=>r.map(p=>({x:xx*p.x+xyM*p.y,y:yx*p.x+yy*p.y,on:p.on})));const pts=parts.flat();total+=pts.length;if(total>1000000)bad();let dx,dy;
        if(xy){dx=(f&2048)?xx*a+xyM*b:a;dy=(f&2048)?yx*a+yy*b:b;}else{if(!flat[a]||!pts[b])bad();dx=flat[a].x-pts[b].x;dy=flat[a].y-pts[b].y;}
        for(const p of pts){p.x+=dx;p.y+=dy;flat.push(p);}for(const ring of parts)rings.push(ring);
      }while(f&32);
    }else bad();if(total>1000000)bad();cache.set(id,rings);return rings;}
  return {units,glyphID,glyph,advance,kern};
}
function outlineRing(r,transform){if(!r.length)return null;const p=r.map(c=>({...transform(c),on:c.on})),last=p.at(-1);let first,rest;
  if(p[0].on){[first,...rest]=p;}else if(last.on){first=last;rest=p.slice(0,-1);}else{first=mid(last,p[0]);rest=p;}
  const nodes=[{x:first.x,y:first.y}];let ctrl=null;
  function line(q){const node={x:q.x,y:q.y};if(ctrl){const cur=nodes.at(-1);cur.out={x:(cur.x+2*ctrl.x)/3,y:(cur.y+2*ctrl.y)/3};node.in={x:(q.x+2*ctrl.x)/3,y:(q.y+2*ctrl.y)/3};ctrl=null;}nodes.push(node);}
  for(const q of rest){if(q.on)line(q);else{if(ctrl)line(mid(ctrl,q));ctrl=q;}}if(ctrl){line(first);nodes[0].in=nodes.pop().in;}return {nodes,closed:true};}
export async function outlineText(object,file){
  if(object.type!=='text'||!file||file.size>48*1024*1024)bad();const face=font(await file.arrayBuffer());const text=String(object.text??'');if(text.length>8192)bad();
  const scale=(object.fontSize||16)/face.units;const contours=[];let y=object.y||0,points=0;
  for(const line of text.split(/\r?\n/)){const runs=[];let x=0,prev=0;for(const ch of line){const id=face.glyphID(ch.codePointAt(0));if(!id)throw Error('Missing glyph in the chosen font');x+=face.kern.get(prev*65536+id)||0;runs.push({x,id});x+=face.advance(id);prev=id;}
    const left=(object.x||0)-x*scale*(object.textAnchor==='end'?1:object.textAnchor==='middle'?.5:0);
    for(const run of runs)for(const ring of face.glyph(run.id)){points+=ring.length;if(points>200000)bad();const c=outlineRing(ring,p=>({x:left+(p.x+run.x)*scale,y:y-p.y*scale}));if(c)contours.push(c);}y+=(object.fontSize||16)*1.2;
  }
  if(!contours.length)bad();const {id,name,matrix,style,visible,locked}=object;return {type:'path',id,name,matrix,style,visible,locked,contours};
}
