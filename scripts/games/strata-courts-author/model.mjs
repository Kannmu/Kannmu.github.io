import Module from 'manifold-3d';
import { Vector3 } from 'three';
import { KIT_DECK, KIT_WATER, waterHalfFor, KIT_WATER_BED, KIT_WATER_BANK } from '../../../docs/games/strata-courts/kit-catalog.js';
import { LANDING_END, stairInset, stairTreads, halfFlightTreads, bracketProfile, vaultCrownHeight, VAULT_SHELL, profileFor } from '../../../docs/games/strata-courts/kit-navigation.js';

const kernel = await Module(); kernel.setup();
const M = kernel.Manifold;
const upright = s => s.rotate([-90,0,0]);
const box = (x,y,z,X,Y,Z) => M.cube([X-x,Y-y,Z-z]).translate([x,y,z]);
function extrude(contour,depth) {
  const area=contour.reduce((a,[x,y],i)=>{const [u,v]=contour[(i+1)%contour.length];return a+x*v-y*u;},0);
  return M.extrude([area>0 ? contour : contour.toReversed()],depth);
}
const rotate = (solid,d) => d ? solid.translate([-2,0,-2]).rotate([0,-90*d,0]).translate([2,0,2]) : solid;
function arcLine(cx,y,rx,ry,n) {
  return Array.from({length:n+1},(_,i)=>[cx+rx*Math.cos(Math.PI*i/n),y+ry*Math.sin(Math.PI*i/n)]);
}
function aperture(cx,y,rx,ry,n,from,to,bottom) {
  return extrude([[cx-rx,bottom],[cx+rx,bottom],...arcLine(cx,y,rx,ry,n)],to-from).translate([0,0,from]);
}
// Sweep an axial section in the local Z/Y plane. The soffit remains a single slope.
const stringer = (x,X,zy) => extrude(zy.map(([z,y])=>[-z,y]),X-x).rotate([0,90,0]).translate([x,0,0]);

export function model(a,lod,union=false) {
  if(a.role==='air') return {position:new Float32Array(),normal:new Int8Array(),material:new Uint8Array(),index:new Uint32Array()};
  if(a.hand==='right') {
    const mirrored=model({...a,style:3,hand:'left'},lod,union);
    for(let i=0;i<mirrored.position.length;i+=3){mirrored.position[i]=4-mirrored.position[i];mirrored.normal[i]*=-1;}
    for(let i=0;i<mirrored.index.length;i+=3){const v=mirrored.index[i+1];mirrored.index[i+1]=mirrored.index[i+2];mirrored.index[i+2]=v;}
    return mirrored;
  }
  const all=[], labels=new Map(), p=profileFor(a), f=KIT_DECK, s=a.hand?0:a.style;
  const n=[24,16,8][lod], windowSegments=[16,12,8][lod], segments=[24,16,8][lod];
  const renderGroups=new Map();let component=0,fresh=2;
  const add=(solid,material=0)=>{
    const original=solid.asOriginal();labels.set(original.originalID(),material);renderGroups.set(original.originalID(),component);all.push(original);
  };
  const b=(...args)=>add(box(...args));
  const plate=(...args)=>{const prev=component;component=fresh++;b(...args);component=prev;};
  const edge=(d,x,y,z,X,Y,Z)=>add(rotate(box(x,y,z,X,Y,Z),d));
  function column(x,z) {
    const r=p.column;
    if(lod===2){
      // Only the shaft needs eight-sided silhouette resolution. The plinth
      // and capital stay exact 56 cm boxes, independent of the deck mesh.
      b(x-.28,f-.002,z-.28,x+.28,.42,z+.28);
      add(upright(M.revolve([[[0,.418],[r,.418],[r*.68,3.377],[0,3.377]]],segments)).translate([x,0,z]));
      b(x-.28,3.375,z-.28,x+.28,4,z+.28);
      return;
    }
    const section = lod===0 ? [[0,f-.002],[.28,f-.002],[.28,.36],[r,.41],[r,.49],[r*.75,.55],
      [r*.68,.66],[r*.64,2.52],[r*.57,3.04],[r*.75,3.13],[r*.76,3.23],[r,3.31],[.28,3.37],[.28,3.54],[0,3.54]] :
      [[0,f-.002],[.28,f-.002],[.28,.42],[r*.71,.53],[r*.59,3.04],[.28,3.36],[.28,3.54],[0,3.54]];
    add(upright(M.revolve([section],segments)).translate([x,0,z]));
    if(lod===0){const t=.016;add(extrude([[x-.28+t,3.49],[x+.28-t,3.49],[x+.28,3.49+t],[x+.28,4],[x-.28,4],[x-.28,3.49+t]],.56).translate([0,0,z-.28]));}else b(x-.28,3.49,z-.28,x+.28,4,z+.28);
  }
  function arch(d,x,X,z,Z,spring,rx,ry,base=0,top=4,trim=true) {
    const c=(x+X)/2;
    let wall=box(x,base,z,X,top,Z).subtract(aperture(c,spring,rx,ry,n,z-.01,Z+.01,base-.01));
    if(trim && lod<2) {
      const rim=(lod===0?.14:.12)+.016*(s%3);
      const outer=aperture(c,spring,rx+rim,ry+rim,n,z+.02,Z+.087,base);
      wall=wall.add(outer.subtract(aperture(c,spring,rx,ry,n,z-.01,Z+.10,base-.01)));
      // Sink the face around the dressed stone. The relief projects *within* the
      // module envelope, so adjoining arches always retain the same clear opening.
      const outerMask=aperture(c,spring,rx+rim,ry+rim,n,Z-.07,Z+.07,base-.01);
      const reveal=box(x+.028,base+.14,Z-.055,X-.028,top-.14,Z+.01);
      wall=wall.subtract(reveal.subtract(outerMask));
      if(lod===0) {
        const cuts=[];
        for(let joint=1;joint<12;joint++) {
          const angle=Math.PI*joint/12;
          const uv=(delta,depth)=>[c+(rx+depth)*Math.cos(angle+delta),spring+(ry+depth)*Math.sin(angle+delta)];
          const slot=[uv(-.006,-.025),uv(-.006,rim+.008),uv(.006,rim+.008),uv(.006,-.025)];
          cuts.push(extrude(slot,.049).translate([0,0,Z+.05]));
        }
        wall=wall.subtract(M.union(cuts));
        const y=spring+ry+.027,bv=.012;wall=wall.add(extrude([[c-.10+bv,y],[c+.10-bv,y],[c+.10,y+bv],[c+.10,y+.218-bv],[c+.10-bv,y+.218],[c-.10+bv,y+.218],[c-.10,y+.218-bv],[c-.10,y+bv]],.138).translate([0,0,Z-.03]));
      }
    }
    add(rotate(wall,d));
  }
  function windowWall(d,base=f,top=4) {
    let w=box(0,base,0,4,top,p.wall);
    // Splayed reveals: the interior side expands toward the chamber, admitting sky light.
    if(a.lookout && d===2){
      const clear=aperture(2,2.52,1.14,.65,n,-.01,p.wall+.02,1.38);
      w=w.subtract(clear);
      w=w.add(box(.77,1.24,p.wall-.03,3.23,1.38,p.wall+(lod===2?.045:.14)));
      add(rotate(w,d));return;
    }
    const windows=a.role==='gallery'||a.role==='arcade'?3:2;
    for(let i=0;i<windows;i++) {
      const x=(i+.5)*3.1/windows+.45, sill=1.38, rad=windows===2?.35:.26;
      const crown=2.61;
      const outline=[[x-rad,sill],[x+rad,sill],...arcLine(x,crown,rad,.46,windowSegments)];
      const local=outline.map(([u,v])=>[u-x,v-2.43]);
      const reveal=M.extrude([local],p.wall+.02,0,0,[1.32,1.12]).translate([x,2.43,-.01]);
      w=w.subtract(reveal);
      if(lod===0) w=w.add(box(x-rad*1.55,sill-.115,p.wall-.01,x+rad*1.55,sill-.055,p.wall+.08));
    }
    add(rotate(w,d));
  }
  function guard(d,x,X,z,y,height) {
    if(lod===2){
      // A single closed pierced parapet retains the rail silhouette and daylight openings.
      let parapet=box(x,y,z,X,y+height,z+.18);
      for(let i=0;i<2;i++){
        const u=x+i*(X-x)/2,v=u+(X-x)/2;
        parapet=parapet.subtract(box(u+.12,y+.23,z-.02,v-.12,y+height-.16,z+.2));
      }
      add(rotate(parapet,d));return;
    }
    edge(d,x,y,z,X,y+.25,z+.18);
    edge(d,x,y+height-.145,z-.021,X,y+height,z+.201);
    const count=Math.ceil((X-x)/(lod===2?1.8:lod===1?.93:.58)), wide=lod===2?.095:.073;
    for(let k=0;k<=count;k++){
      const u=x+wide+(X-x-2*wide)*k/count;
      edge(d,u-wide,y+.19,z+.025,u+wide,y+height-.12,z+.155);
      if(lod===0) edge(d,Math.max(x,u-wide-.025),y+.30,z+.012,Math.min(X,u+wide+.025),y+.38,z+.168);
    }
  }
  if(['room','hall','arcade','gallery','terrace','court'].includes(a.role)) {
    plate(0,0,0,4,f,4);
    const openAir=a.role==='terrace'||a.role==='court';
    const colonnade=['arcade','gallery','terrace','court'].includes(a.role);
    if(colonnade) for(const x of [.4,3.6]) for(const z of [.4,3.6]) column(x,z);
    for(let d=0;d<4;d++) {
      const open=Boolean(a.ports & 1<<d);
      if(openAir) {
        if(!open) guard(d,.13,3.87,.08,f,p.rail);
        if(lod===2) edge(d,.4-.28,3.75,.4-.28,3.6+.28,4,.4+.28);
        else edge(d,.19,3.75,.22,3.81,3.92,.62);
        if(lod<2) edge(d,.19,3.83,.18,3.81,4,.65);
      } else {
        component=1;
        if(open) arch(d,0,4,0,p.wall,p.spring,2-p.jamb,p.rise,f-.002,3.752);
        else windowWall(d,f-.002,3.752);
        component=0;
        if(a.role!=='room')edge(d,0,3.75,0,4,4,.62);

        if(a.role==='arcade' && lod<2) {
          arch(d,.24,3.76,.36,.54,2.54,1.40,.85,3.49,3.74,false);
        }
      }
    }
    if(a.hand) {
      // Offset, raked light well: upper and lower reveals have different X centres.
      // Its longitudinal location also breaks 180-degree rotational symmetry.
      const shaft=extrude([[.79,3.54],[1.68,3.54],[1.99,4.03],[1.10,4.03]],1.21).translate([0,0,.81]);
      add(box(.20,3.56,.20,3.80,4,3.80).subtract(shaft));
    }
    if(a.role==='room') {
      plate(0,p.ceiling,0,4,4,4);
      if(s===2){b(1.48,3.695,1.86,2.52,3.76,2.14);add(box(1.55,3.68,1.91,2.45,3.705,2.09),4);}
    } else if(a.role==='gallery' && lod<2) {
      // Paired transverse ribs, open clerestory between them.
      for(const z of [.91,2.91]) arch(0,.14,3.86,z,z+.18,2.56,1.60,1.05,3.24,3.84,false);
    } else if(a.role==='hall' && s===2){
      for(const z of [.40,3.42]) arch(0,.11,3.89,z,z+.18,2.54,1.6,.91,3.18,3.81,false);
    }
  } else if(a.role==='flight-low'||a.role==='flight-high') {
    const high=a.role==='flight-high';
    // A separate corner landing occupies each rear cell of the switchback.
    for(const t of halfFlightTreads(high)){
      b(.52,Math.max(0,t.y-.24),t.z0,3.48,t.y,t.z1);
      for(const x of [.40,3.48])b(x,Math.max(0,t.y-.24),t.z0,x+.12,Math.min(4,t.y+.75),t.z1);
    }
    for(const x of [.5,3.5])for(const z of [.5,3.5]){
      const tread=halfFlightTreads(high).find(t=>z>=t.z0&&z<=t.z1);b(x-.14,0,z-.14,x+.14,Math.max(.22,(tread?.y??2.25)-.03),z+.14);
    }
  } else if(a.role==='flight-mid') {
    b(0,2.01,0,4,2.25,4);
    for(const x of [.5,3.5])for(const z of [.5,3.5])b(x-.14,0,z-.14,x+.14,2.05,z+.14);
    for(const d of [0,3])guard(d,.08,3.92,.08,2.25,p.rail);
  } else if(a.role==='flight-cap') {
    b(.52,0,0,3.48,.25,.20);
  } else if(a.role==='vault-bay') {
    plate(0,0,0,4,f,4);column(.4,.4);
    for(const d of [0,3])arch(d,0,4,0,p.wall,p.spring,2-p.jamb,p.rise,f);
  } else if(a.role==='vault-crown') {
    // One closed quadrant of an 8 m sail vault: its rotation joins at a horizontal tangent.
    const side=n+1,layer=side*side,points=[],tris=[];
    for(const h of [0,1])for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const a=i*Math.PI/(2*n),b=j*Math.PI/(2*n);
      const x=4*(1-Math.cos(a)),z=4*(1-Math.cos(b));points.push(x,vaultCrownHeight(x,z)-VAULT_SHELL*h,z);
    }
    function quad(a,b,c,d){tris.push(a,b,c,a,c,d);}
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const a=j*side+i,b=a+1,c=b+side,d=a+side;
      quad(a,d,c,b);quad(a+layer,b+layer,c+layer,d+layer);
      for(const [u,v,edge] of [[a,b,j===0],[b,c,i===n-1],[c,d,j===n-1],[d,a,i===0]])if(edge)quad(u,v,v+layer,u+layer);
    }
    add(new M(new kernel.Mesh({numProp:3,vertProperties:Float32Array.from(points),triVerts:Uint32Array.from(tris)})));
    b(.12,0,.12,.68,1.05,.68);
  } else if(a.role==='mass') b(0,0,0,4,4,4);
  else if(a.role==='roof') {
    b(0,0,0,4,.25,4);
    if(s===0||s===4){
      for(let d=0;d<4;d++){edge(d,.08,.23,.08,3.92,.55,.26);if(s===4) for(const u of [.25,1.21,2.17,3.13]) edge(d,u,.51,.10,u+.5,.89,.24);}
    } else if(s===1||s===2){
      const h=s===1?1.39:2.63;
      add(extrude([[.11,.25],[2,h],[3.89,.25]],3.82).translate([0,0,.09]));
      if(s===2) b(1.75,h-.28,1.32,2.25,h+.34,2.61);
    } else {
      b(.47,.21,.47,3.53,.61,3.53);
      const contour=[[0,.56],[1.37,.56],[1.37,.81],...Array.from({length:n},(_,i)=>{
        const t=(i+1)*Math.PI/(2*n);return [i===n-1?0:1.32*Math.cos(t),.80+1.40*Math.sin(t)];})];
      add(upright(M.revolve([contour],segments)).translate([2,0,2]));
    }
  } else if(a.role==='bridge') {
    plate(.48,0,0,3.52,f,4);
    for(const d of [1,3]) guard(d,0,4,.50,f,p.rail);
    if(lod<2) for(const d of [1,3]) edge(d,0,.04,.48,4,.19,.72);
  } else if(a.role==='support') {
    if(s===0) {
      b(0,0,0,4,4,4);
      // Recesses leave a continuous full-depth footing at top and bottom.
      all.pop().delete();
      let pier=box(0,0,0,4,4,4);
      for(let d=0;d<4;d++) pier=pier.subtract(rotate(aperture(2,2.43,1.26,.75,n,-.05,.17,.48),d));
      add(pier);
    } else if(s===1) {
      for(const x of [.4,3.6]) for(const z of [.4,3.6]) {b(x-.28,0,z-.28,x+.28,.30,z+.28);column(x,z);}
      b(0,3.59,0,4,4,4);
    } else if(s===2) {
      for(const z of [.04,3.18]) arch(0,0,4,z,z+.67,1.87,1.22,1.29);
      b(0,3.59,0,4,4,4);
    } else {
      for(const x of [.31,2.96]) add(stringer(x,x+.73,[...bracketProfile([16,12,8][lod]),[3.88,3.82],[0,3.82]]));
      b(0,3.65,0,4,4,4);b(0,.19,0,4,3.76,.19);
    }
  } else if(a.role==='water') {
    b(0,0,0,4,KIT_WATER_BED,4);
    const w=waterHalfFor(a);
    let pool=box(2-w,0,2-w,2+w,1,2+w);
    for(let d=0;d<4;d++) if(a.water & 1<<d) pool=pool.add(rotate(box(2-w,0,0,2+w,1,2),d));
    add(box(0,KIT_WATER_BED-.001,0,4,KIT_WATER_BANK,4).subtract(pool));
    // Keep an optical bed beneath a separate closed liquid volume.
    add(pool.intersect(box(0,KIT_WATER_BED+.002,0,4,KIT_WATER,4)),1);
  } else if(a.role==='stair'||a.role==='landing') {
    const high=a.role==='landing', steps=stairTreads(), end=LANDING_END;
    const profile=[];
    for(const t of steps) profile.push([t.z1,t.y],[t.z0,t.y]);
    const x=stairInset(s);
    let flight=stringer(x,4-x,[...profile,[end,3.44],[4,-.31]]);
    const terminal=box(x,3.44,0,4-x,4,end+.005);
    flight=flight.add(terminal);
    for(const left of [true,false]) {
      const l=left?x-.15:4-x;
      flight=flight.add(stringer(l,l+.15,[[4,-.32],[4,1.18],[end,4.99],[0,4.99],[0,3.44],[end,3.44]]));
      if(lod!==2) flight=flight.add(stringer(l-.032,l+.182,[[4,1.11],[4,1.24],[end,5.05],[0,5.05],[0,4.92],[end,4.92]]));
    }
    if(high) {
      add(flight.intersect(box(0,4,0,4,8,4)).translate([0,-4,0]));
      b(x,0,0,4-x,f,end);
      for (const l of [x-.15,4-x]) b(l,0,0,l+.15,1.24,end);
      if(s%2===0) {
        for(const d of [1,2,3]) windowWall(d,0);
        arch(0,0,4,0,p.wall,p.spring,2-p.jamb,p.rise,0);
        b(0,3.75,0,4,4,4);
      }
    } else {
      add(flight.intersect(box(0,0,0,4,4,4)));
      // Paired landing piers and foot blocks transfer load into the four declared patches.
      for(const col of [.5,3.5]) {
        b(col-.23,0,.24,col+.23,3.59,.66);
        b(col-.23,0,3.27,col+.23,.30,3.73);
      }
      b(0,0,0,4,4,.18);
      if(s%2===0) {for(const d of [1,3]) windowWall(d);arch(2,0,4,0,p.wall,p.spring,2-p.jamb,p.rise,0);}
    }
  } else throw Error(`Missing solid recipe: ${a.name}`);
  // Coalesce coplanar faces within each material before exporting float32 positions.
  // Without that operation, boolean cuts can leave double-precision slivers that
  // collapse to the same edge after conversion to the published vertex format.
  const groups=new Map();
  for(const solid of all){
    const key=renderGroups.get(solid.originalID())*8+labels.get(solid.originalID());
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(solid);
  }
  const parts=[];
  const components=new Map();
  for(const [tag,solids] of groups){
    const key=tag%8;
    let body=M.union(solids);
    if(a.role==='roof' && s===3){
      // Cut through the soffit and drum as well as the cap: the intrados is
      // visible when a roof sits above an open court, not a filled hemisphere.
      const inside=[[0,-.04],[1.13,-.04],[1.13,.77],...Array.from({length:n},(_,i)=>{
        const t=(i+1)*Math.PI/(2*n);return [i===n-1?0:1.13*Math.cos(t),.77+1.23*Math.sin(t)];})];
      body=body.subtract(upright(M.revolve([inside],segments)).translate([2,0,2]));
    }
    const part=body.asOriginal().setTolerance(.00015).asOriginal();
    labels.set(part.originalID(),key);parts.push(part);
    const c=tag>>3;if(!components.has(c))components.set(c,[]);components.get(c).push(part);
  }
  const pos=[], normals=[], mat=[], ix=[], verts=new Map();
  const A=new Vector3(),B=new Vector3(),C=new Vector3();
  for(const solids of union?[parts]:components.values()){
  const result=M.union(solids).setTolerance(.00015);
  if(result.status()!=='NoError'||result.isEmpty())throw Error(`Invalid CSG ${a.name}/${lod}: ${result.status()}`);
  const mesh=result.getMesh();let group=0;
  for(let i=0;i<mesh.triVerts.length;i+=3) {
    while(mesh.runIndex[group+1]<=i) group++;
    const material=labels.get(mesh.runOriginalID[group])??0;
    const points=[A,B,C];
    for(let v=0;v<3;v++) points[v].fromArray(mesh.vertProperties,mesh.triVerts[i+v]*mesh.numProp);
    const nrm=new Vector3().crossVectors(new Vector3().subVectors(B,A),new Vector3().subVectors(C,A));
    if(nrm.lengthSq()===0) continue; // Identical float32 positions at a Boolean intersection.
    nrm.normalize();const packed=nrm.toArray().map(v=>Math.round(127*v));
    for(const v of points){
      const key=`${v.x}/${v.y}/${v.z}/${packed}/${material}`;
      let idx=verts.get(key);
      if(idx===undefined){idx=mat.length;verts.set(key,idx);pos.push(v.x,v.y,v.z);normals.push(...packed);mat.push(material);}
      ix.push(idx);
    }
  }
  result.delete();
  }
  for(const obj of all)obj.delete();
  return {position:new Float32Array(pos),normal:new Int8Array(normals),material:new Uint8Array(mat),index:new Uint32Array(ix)};
}
