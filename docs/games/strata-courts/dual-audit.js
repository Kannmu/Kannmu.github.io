import {SIZE,cellIndex,FACE,OPPOSITE,packTile} from './world-native-grid.js';
import {modules,primitives,recipeXZ,inverseWord} from './sdf-kit.js';
import {faceFits,roofSeat} from './world-native-rules.js';
import {exteriorFace,BRIDGE_END,BRIDGE_PORTAL,WATER_BANK,NAVE_COFFER,NAVE_PORTAL,CISTERN_VAULT,GALLERY_GUARD} from './kit-catalog.js';
export const neighborPages=(chunks,cx,cy,cz,key)=>{const a=[];for(let y=-1;y<2;y++)for(let z=-1;z<2;z++)for(let x=-1;x<2;x++)a.push(chunks.get(key(cx+x,cz+z,cy+y))?.tiles);return a;};
const tally=()=>({checked:0,mismatches:0,invalid:0,unverified:0});
const waterByState=new WeakMap();
// Actual oriented water primitive, not a coarse label, walk mask or socket.
export function waterFootprint(s){
  if(!s)return null;if(waterByState.has(s))return waterByState.get(s);
  const a=s.variants?.[0],entry=a&&modules[4*a.id+3];let p=null;
  if(entry){const n=8*(entry-1),x=primitives[n],y=primitives[n+1],z=primitives[n+2],dx=primitives[n+4],dz=primitives[n+6];
    const w=inverseWord(packTile(a.id,a.turn,0,a.mirror)),[x0,z0]=recipeXZ(x-dx,z-dz,w),[x1,z1]=recipeXZ(x+dx,z+dz,w);
    p={x0:Math.min(x0,x1),x1:Math.max(x0,x1),z0:Math.min(z0,z1),z1:Math.max(z0,z1),level:y+primitives[n+5]};}
  waterByState.set(s,p);return p;
}
const touches=(p,d)=>d===0?p.z0<.00001:d===1?p.x1>3.99999:d===2?p.z1>3.99999:p.x0<.00001;
export function waterJoin(a,b,d){const p=waterFootprint(a),q=waterFootprint(b);if(d>=4||!p||!q||!touches(p,d)||!touches(q,OPPOSITE[d])||Math.abs(p.level-q.level)>.00001)return false;
  return d&1?Math.min(p.z1,q.z1)-Math.max(p.z0,q.z0)>.00001:Math.min(p.x1,q.x1)-Math.max(p.x0,q.x0)>.00001;}
const group=()=>Object.fromEntries(['faces','stairPairs','tallPairs','navePairs','cisternPairs','courtStacks','gravity','bearing','bridgeAnchors','facadeJoints','banks','ledgeGuards','roofSeats','waterSeams','waterNeighbours'].map(k=>[k,tally()]));
const stair=f=>f>=10&&f<=15||f===18||f===19||f>=32&&f<48;
const nave=f=>f>=48&&f<56||f>=144&&f<152,cistern=f=>f>=56&&f<72||f>=112&&f<144,court=f=>f>=72&&f<104||f>=152&&f<160;
function record(t,status){if(status==='unverified'||status==='invalid')t[status]++;else{t.checked++;if(status==='mismatch')t.mismatches++;}}
export function auditCorners(states,halo,stateOf){
  const local=group(),boundary=group();
  // Use only supplied, resident words; a missing page is never procedural air.
  const get=(x,y,z)=>{const cx=x>>3,cy=y>>3,cz=z>>3,j=cellIndex(x&7,y&7,z&7);
    if(!(cx||cy||cz))return states[j];
    if(Math.max(Math.abs(cx),Math.abs(cy),Math.abs(cz))>1)return undefined;
    const page=halo[cx+1+3*(cz+1+3*(cy+1))];return page?stateOf(page[j])??null:undefined;
  };
  for(let y=0;y<SIZE;y++)for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++){
    const a=states[cellIndex(x,y,z)];
    const wp=waterFootprint(a);
    if(wp||a?.wetMask){let status='mismatch',outside=false;
      if(wp)for(let d=0;d<4;d++){const [dx,,dz]=FACE[d],X=x+dx,Z=z+dz,b=get(X,y,Z);
        if(waterJoin(a,b,d)){status='match';outside=!!((X|Z)>>>3);break;}
        if(b===undefined&&touches(wp,d)){status='unverified';outside=true;}}
      record((outside?boundary:local).waterNeighbours,status);}
    for(let d=0;d<6;d++){
      const [dx,dy,dz]=FACE[d],X=x+dx,Y=y+dy,Z=z+dz,cross=!!((X|Y|Z)>>>3);if(!cross&&[0,3,5].includes(d))continue;
      const b=get(X,Y,Z),f=a?.faces[d],back=b?.faces[OPPOSITE[d]],g=cross?boundary:local;
      const missing=cross&&b===undefined?'unverified':!a||!b?'invalid':null;
      const lo=d===4?a:b,hi=d===4?b:a;
      const support=!missing&&d>=4&&!!(hi.loadFoot&~lo.contactTop),shadow=!missing&&d>=4&&lo.requiresSky&&hi.section!=='air';
      const course=!missing&&d<4&&f===back&&(f===NAVE_COFFER||f===CISTERN_VAULT)&&(a.section!==b.section||!!a.uncapped!==!!b.uncapped);
      const mixed=!missing&&stair(f)&&(a.outdoor!==b.outdoor||([10,11,18,19].includes(f)||f>=32&&f<48)&&a.wideSide!==b.wideSide),naveLevel=!missing&&(f===NAVE_COFFER||f===NAVE_PORTAL)&&a.section!==b.section;
      const pa=!missing&&d<4&&!!(a.ports&1<<d),pb=!missing&&d<4&&!!(b.ports&1<<OPPOSITE[d]);
      const lip=pa!==pb&&(pa?back:f)!==GALLERY_GUARD;
      const seam=missing??(faceFits(f,back,d)&&!support&&!shadow&&!course&&!mixed&&!naveLevel&&!lip?'match':'mismatch');
      record(g.faces,seam);
      if(d<4&&wp&&(b?.wetMask||missing&&touches(wp,d)))record(g.waterSeams,missing??(waterJoin(a,b,d)?'match':'mismatch'));
      if(d>=4){record(g.gravity,missing??(!lo.volume&&hi.volume?'mismatch':'match'));record(g.bearing,missing??(support?'mismatch':'match'));}
      if(f===GALLERY_GUARD||back===GALLERY_GUARD||lip)record(g.ledgeGuards,seam);
      if(stair(f)||stair(back))record(g.stairPairs,seam);
      if([nave,cistern,court].some(p=>p(f)||p(back)))record(g.tallPairs,seam);
      if(nave(f)||nave(back)||f===NAVE_COFFER||back===NAVE_COFFER||f===NAVE_PORTAL||back===NAVE_PORTAL)record(g.navePairs,seam);
      if(cistern(f)||cistern(back)||f===CISTERN_VAULT||back===CISTERN_VAULT)record(g.cisternPairs,seam);
      if(court(f)||court(back))record(g.courtStacks,seam);
      if(f===WATER_BANK||back===WATER_BANK)record(g.banks,seam);
      if(exteriorFace(f)||exteriorFace(back)||f===BRIDGE_END||back===BRIDGE_END)record(g.facadeJoints,seam);
    }
    // A continuous ceiling plate is not four imaginary columns. Follow each
    // half of its declared span to a real abutment at this structural course.
    for(let d=0;d<4;d++)if(a?.roofSpan&1<<d){
      let X=x,Z=z,cross=false,status;const [dx,,dz]=FACE[d],back=OPPOSITE[d];
      do{X+=dx;Z+=dz;cross||=!!((X|y|Z)>>>3);const b=get(X,y,Z);
        if(b===undefined)status='unverified';else if(!b)status='invalid';
        else if(roofSeat(b,back))status='match';else if(!(b.roofSpan&1<<back))status='mismatch';
      }while(!status);const g=cross?boundary:local;record(g.roofSeats,status);record(g.bearing,status);
    }
    if(!a?.anchorMask)continue;
    // Two immediate compatible neighbours are not a pair of anchors. Follow
    // each monotone half-span until its actual grounded portal or missing page.
    for(let d=0;d<4;d++)if(a.anchorMask&1<<d){
      let X=x,Y=y,Z=z,cross=false,status;const [dx,,dz]=FACE[d],back=OPPOSITE[d];
      do{X+=dx;Z+=dz;cross||=!!((X|Y|Z)>>>3);const b=get(X,Y,Z);
        if(b===undefined)status='unverified';else if(!b)status='invalid';
        else if(b.section==='bridge_portal'&&b.faces[back]===(a.approach||a.bridgeLanding?163:BRIDGE_PORTAL)&&b.loadFoot)status='match';
        else if(b.section!=='bridge'||b.faces[back]!==(a.approach||a.bridgeLanding?161:BRIDGE_END)||b.faces[d]!==(a.approach||a.bridgeLanding?162:BRIDGE_END))status='mismatch';
      }while(!status);record((cross?boundary:local).bridgeAnchors,status);
    }
  }return {local,boundary};
}
