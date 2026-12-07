import {SIZE,cellIndex,FACE,OPPOSITE} from './world-native-grid.js';
import {faceFits,roofSeat} from './world-native-rules.js';
import {exteriorFace,BRIDGE_END,BRIDGE_PORTAL,WATER_BANK,NAVE_COFFER,NAVE_PORTAL,CISTERN_VAULT,GALLERY_GUARD} from './kit-catalog.js';
export const neighborPages=(chunks,cx,cy,cz,key)=>{const a=[];for(let y=-1;y<2;y++)for(let z=-1;z<2;z++)for(let x=-1;x<2;x++)a.push(chunks.get(key(cx+x,cz+z,cy+y))?.tiles);return a;};
const tally=()=>({checked:0,mismatches:0,invalid:0,unverified:0});
const group=()=>Object.fromEntries(['faces','stairPairs','tallPairs','navePairs','cisternPairs','courtStacks','gravity','bearing','bridgeAnchors','facadeJoints','banks','ledgeGuards','roofSeats'].map(k=>[k,tally()]));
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
    for(let d=0;d<6;d++){
      const [dx,dy,dz]=FACE[d],X=x+dx,Y=y+dy,Z=z+dz,cross=!!((X|Y|Z)>>>3);if(!cross&&[0,3,5].includes(d))continue;
      const b=get(X,Y,Z),f=a?.faces[d],back=b?.faces[OPPOSITE[d]],g=cross?boundary:local;
      const missing=cross&&b===undefined?'unverified':!a||!b?'invalid':null;
      const lo=d===4?a:b,hi=d===4?b:a;
      const support=!missing&&d>=4&&!!(hi.loadFoot&~lo.contactTop),shadow=!missing&&d>=4&&lo.requiresSky&&hi.section!=='air';
      const course=!missing&&d<4&&f===back&&(f===NAVE_COFFER||f===CISTERN_VAULT)&&(a.section!==b.section||!!a.uncapped!==!!b.uncapped);
      const mixed=!missing&&stair(f)&&a.outdoor!==b.outdoor,naveLevel=!missing&&(f===NAVE_COFFER||f===NAVE_PORTAL)&&a.section!==b.section;
      const pa=!missing&&d<4&&!!(a.ports&1<<d),pb=!missing&&d<4&&!!(b.ports&1<<OPPOSITE[d]);
      const lip=pa!==pb&&(pa?back:f)!==GALLERY_GUARD;
      const seam=missing??(faceFits(f,back,d)&&!support&&!shadow&&!course&&!mixed&&!naveLevel&&!lip?'match':'mismatch');
      record(g.faces,seam);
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
