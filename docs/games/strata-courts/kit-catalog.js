// Direction order N,E,S,W,up,down. Everything is authored in one 4 m bay.
export const KIT_DECK=.42,KIT_WATER=.36,KIT_WATER_BED=.12,ARCH_RADIUS=1.12,BROAD_RADIUS=1.15,ARCH_SHOULDER=.27,ARCH_RING=.26,PARAPET=.96,WALL_THICK=.36,FLIGHT_WIDTH=2.8,FLIGHT_CHEEK=.26;
export const V_AIR=0,V_SOLID=1,V_INDOOR=2,V_COURT_FLOOR=3,V_COURT_WATER=4,V_WATER_IN=5;
export const EXT_AIR=0,IN_WALL=1,IN_OPEN=2,AIR_FACE=3,SOLID_FACE=4,COURT_FACE=5,WATER_IN_FACE=6,BASE_V=7,BRIDGE=8,B_PORTAL=9,ST_IN_LO_OUT=10,ST_IN_LO_RECV=11,ST_CT_OUT=12,ST_CT_RECV=13,ST_IN_HI_OUT=14,ST_IN_HI_RECV=15;
// 16..39 = three families of direction/polarity keyed shafts; 40/41 = water vault.
export const isCoupled=f=>f>=8,flipV=f=>f>=16?f^1:f,flipH=f=>f>=10&&f<16?f^1:f;
export const FACE_CORNERS=[[0,1],[1,3],[2,3],[0,2]],transformDir=(d,r,m=0)=>d<4?((m?-d:d)+r)&3:d;
export function transformPorts(bits,r,m=0){let out=bits&48;for(let i=0;i<4;i++)if(bits&1<<i)out|=1<<transformDir(i,r,m);return out;}
function tr(h,r,m){const a=[];for(let d=0;d<4;d++)a[transformDir(d,r,m)]=h[d];return a;}
const four=f=>[f,f,f,f],mask=(h,f)=>h.reduce((n,k,d)=>n|(Number(k===f)<<d),0),list=[];
function add(v,role,h,up=7,down=7,extra={}){list.push({id:list.length,volume:v,name:role+'/'+list.length,role,faces:[...h,up,down],requiresSky:false,airMask:mask(h,0),...extra});}
add(0,'air',four(3));add(1,'solid',four(4));
// One representative per D4 orbit of the ternary word (outer, wall, open).
for(let n=0;n<81;n++){const h=four(0).map((_,d)=>Math.floor(n/3**d)%3),code=h.join('');if(Array.from({length:8},(_,i)=>tr(h,i&3,i>>2).join('')).some(k=>k<code))continue;
  add(2,h.includes(0)?'court_arch':'corridor',h,7,7,{basis:true});}
for(const bits of [0,1,3,5,7,15]){
  const face=f=>four(f).map((v,d)=>bits&1<<d?0:v);
  for(const [v,r,f] of [[3,'court_floor',5],[4,'court_water',5],[5,'water_vault',6]])add(v,r,face(f));
  if(bits){for(const r of ['court_wall','court_lintel'])add(2,r,face(2));}
}
for(const r of ['arch_hall','rect_hall'])for(const h of [[2,1,2,1],[2,2,1,1],[2,2,2,1],[2,2,2,2]])add(2,r,h);
for(const h of [four(2),[1,2,2,2],[0,2,2,2],[0,0,2,2]])add(2,'skylight_hall',h,7,7,{requiresSky:true});
// A bridge's axis never turns. With no exposed B on a solved boundary,
// the two monotone chains must end at opposite masonry portals.
add(V_AIR,'bridge_straight',[BRIDGE,AIR_FACE,BRIDGE,AIR_FACE]);
for(const h of [[9,2,2,2],[9,1,2,2],[9,1,2,1],[9,0,2,2]])add(2,'bridge_portal',h,7,7,{airMask:1|mask(h,0)});
for(const [v,f,r,sh,out] of [[2,1,'in',16,10],[0,3,'ct',24,12]]){
  add(v,'stair_'+r+'_lo',[f,f,out,f],sh);add(v,'stair_'+r+'_hi',[v===V_INDOOR?ST_IN_HI_OUT:out,f,f,f],7,sh+1);
}
for(const mouth of [ST_IN_LO_RECV,ST_IN_HI_RECV])for(const h of [[mouth,2,2,2],[mouth,1,2,1],[mouth,2,2,1],[mouth,0,2,2]])add(V_INDOOR,'platform_in',h);
// Two coupled mouths share one ordinary dry deck. Straight and quarter-turn
// returns each keep an independent exit into the horizontal gallery.
for(const h of [[ST_IN_LO_RECV,IN_OPEN,ST_IN_HI_RECV,IN_OPEN],[ST_IN_LO_RECV,ST_IN_HI_RECV,IN_OPEN,IN_OPEN]])
  add(V_INDOOR,'platform_chain_landing',h,BASE_V,BASE_V,{sharedLanding:true});
add(2,'platform_court',[13,2,2,2],7,7,{airMask:1});add(3,'platform_paved',[13,5,5,5],7,7,{airMask:1});
for(const side of [[1,1],[0,1],[0,0]]){add(2,'stair_in_lo',[2,side[0],10,side[1]],16);add(2,'stair_in_hi',[ST_IN_HI_OUT,side[0],2,side[1]],7,17);}
add(2,'tall_arcade_lo',[0,2,2,2],32);add(2,'tall_arcade_hi',[0,2,2,2],7,33);
add(5,'cistern_tall_lo',four(6),40);add(5,'cistern_tall_hi',four(6),7,41);for(const h of [four(6),[0,6,6,6],[0,0,6,6]])add(5,'cistern_lantern',h,7,41,{requiresSky:true});
export const KIT_RECIPES=list;
export function orient(a,r=0,m=0){const v=a.volume,role=a.role,dir=transformDir(0,r,m),faces=tr(a.faces,r,m),airMask=transformPorts(a.airMask,r,m);for(const d of [4,5]){const k=a.faces[d];faces[d]=k>=16&&k<40?(k&~7)+dir*2+(k&1):k;}
  const hi=role==='tall_arcade_hi'||role==='cistern_tall_hi'||role==='cistern_lantern',stair=role.startsWith('stair_'),floorMask=role==='air'||v===1||hi?0:15,wetMask=v>=4?floorMask:0;
  let ports=0;for(let d=0;d<4;d++)if(floorMask&&[2,5,6,8,9,10,11,12,13,14,15].includes(faces[d]))ports|=1<<d;
  if(stair)ports=1<<(role.endsWith('lo')?dir^2:dir);
  const up=faces[4],down=faces[5],walkPorts=ports|(stair?(role.endsWith('lo')?16:32):0),lanes=faces.slice(0,4).map((_,d)=>ports&1<<d?3:0);
  return {...a,faces,dir,airMask,floorMask,floorComponents:floorMask?[floorMask]:[],wetMask,ports,walkPorts,lanes,up,down,loadFoot:v!==0&&down===7?15:0,contactTop:[1,2,5].includes(v)&&up===7?15:0,anchorMask:role==='bridge_straight'?ports:0,support:v===0?'span':'bearing',style:role,form:role};}
function buildCatalog(){return Object.freeze(list.map(a=>Object.freeze(orient(a))));}
export const KIT_MODULES=/* @__PURE__ */buildCatalog(),KIT_CATALOG=KIT_MODULES;
