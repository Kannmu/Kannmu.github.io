import assert from 'node:assert/strict';
import {test} from 'node:test';
import {macroPlan, macroAt, macroVolumeParts} from '../../docs/games/infinite-castle/macro-wfc.js';
import {buildVistaPacket, vistaTemplateParts} from '../../docs/games/infinite-castle/vista-proxy.js';
import {vistaJobs} from '../../docs/games/infinite-castle/vista-plan.js';
import {CastleLand} from '../../docs/games/infinite-castle/collision.js';
import {buildCameraPacket} from '../../docs/games/infinite-castle/collision-packet.js';
import {buildCastleSteps} from '../../docs/games/infinite-castle/world.js';
import {buildPalaceMesh} from '../../docs/games/infinite-castle/palace-mesh.js';
import {POSITION_SCALE} from '../../docs/games/infinite-castle/legacy/kit-mesh.js';
import {BAND_HEIGHT,LEVEL,TILE,WIDTH} from '../../docs/games/infinite-castle/legacy/grid.js';
import {index,seedHash,MIN_Y,MAX_Y} from '../../docs/games/infinite-castle/legacy/world-grid.js';
import {constructParts} from '../../docs/games/infinite-castle/macro-buildings.js';
import {collapseMicro} from '../../docs/games/infinite-castle/micro-collapse.js';

const dirs=[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0],[0,1,0],[0,-1,0]], opposite=[2,3,0,1,5,4];
const seeds=['lantern-court','night-bridge','ember-well'];
function finish(iterator){let r;do r=iterator.next();while(!r.done);return r.value;}

test('a contradictory observation backtracks to a real solution; impossible micro sockets are rejected',()=>{
  // Three equal joints and one reversed joint on a square. Both ends of every
  // arc initially admit 0 and 1, but either observation contradicts the loop.
  // 2 is the only self-matching reversed socket, so no greedy first row works.
  const neighbors=[[-1,1,3,-1,-1,-1],[-1,-1,2,0,-1,-1],[1,-1,-1,3,-1,-1],[0,2,-1,-1,-1,-1]];
  const compatible=(a,b,f,i,j)=>((i===0&&j===3)||(i===3&&j===0)) && a.id!==2 ? b.id===1-a.id : a.id===b.id;
  const solve=values=>finish(collapseMicro(neighbors.map(()=>values.map(id=>({id,weight:1}))),neighbors,compatible,()=>0));
  const {modules,stats}=solve([0,1,2]);
  assert.deepEqual(modules.map(m=>m.id),[2,2,2,2]);
  assert.ok(stats.backtracks>=2 && stats.reductions>0);
  assert.throws(()=>solve([0,1]),/consistent|contradiction|incompatible/i);
});

test('32m macro sectors collapse coherent compounds with reciprocal vertical and horizontal sockets',()=>{
  const gravity=new Set(), types=new Set();
  let gravityTurns=0;
  for(const seed of seeds) for(const [ox,oy,oz] of [[-4,-4,-4],[0,0,0],[8,0,-8],[16,-8,8]]) {
    for(let y=oy;y<oy+4;y++) for(let z=oz;z<oz+4;z++) for(let x=ox;x<ox+4;x++) {
      const m=macroPlan(seed,x,y,z), c=m.composites[0];
      assert.equal(macroAt(seed,x*32+31.999,y*32+.001,z*32+16).composites[0].id,c.id);
      types.add(m.type);gravity.add(m.gravityFace);
      assert.deepEqual(m.gravity,dirs[opposite[m.gravityFace]]);
      assert.ok(m.solve.observations>0 && m.solve.reductions>0);
      assert.ok([x,y,z].every((v,k)=>v>=c.origin[k]&&v<c.origin[k]+c.size[k]));
      for(const [f,[dx,dy,dz]] of dirs.entries()) {
        const n=macroPlan(seed,x+dx,y+dy,z+dz), a=m.faces[f], b=n.faces[opposite[f]];
        assert.deepEqual(a.neighbor,[x+dx,y+dy,z+dz]);
        for(const k of ['kind','lanes','socketId','gravity','compositeId']) assert.deepEqual(a[k],b[k],`${seed} ${x},${y},${z}/${f} ${k}`);
        if(a.kind==='turn') {
          assert.notEqual(m.gravityFace,n.gravityFace);
          assert.equal(a.gravity,-1);
          assert.ok(constructParts(c).some(p=>p.role==='roof'));
          gravityTurns++;
        } else if(a.kind!=='void') assert.equal(m.gravityFace,n.gravityFace);
      }
    }
  }
  for(const type of ['abyss','atrium','great-hall','tower-core','long-bridge','cascade-stair','cluster']) assert.ok(types.has(type),type);
  // The start is deliberately upright. Sample independently solved plates,
  // not just additional cells in that same plate, to exercise all six frames.
  for(let x=-32;x<=32 && gravity.size<6;x+=8) for(let y=-32;y<=32 && gravity.size<6;y+=8) {
    for(let z=-32;z<=32 && gravity.size<6;z+=8) gravity.add(macroPlan(seeds[0],x,y,z).gravityFace);
  }
  assert.equal(gravity.size,6);
  assert.ok(gravityTurns>0);
});

test('solved five-tier pagodas descend in width; bridge stock bears on two physical portal frames',()=>{
  const examples=new Map();
  for(const seed of seeds) for(let x=-4;x<4;x++) for(let y=-4;y<4;y++) for(let z=-4;z<4;z++) {
    const c=macroPlan(seed,x,y,z).composites[0];
    if(c.role==='tower'||c.role==='span') examples.set(c.role,c);
  }
  assert.equal(examples.size,2);
  const tower=examples.get('tower'), parts=constructParts(tower);
  const along=p=>tower.basis[1].reduce((n,v,i)=>n+v*[p.x,p.y,p.z][i],0);
  const roofs=parts.filter(p=>p.role==='roof').sort((a,b)=>along(a)-along(b));
  assert.equal(roofs.length,5);
  for(let i=1;i<5;i++) assert.ok(roofs[i].sx<roofs[i-1].sx && along(roofs[i])-along(roofs[i-1])>LEVEL);
  const bridge=constructParts(examples.get('span')), deck=bridge.find(p=>p.role==='deck');
  assert.equal(deck.sy,.24); assert.ok(deck.sx>=64);
  // Follow actual touching boxes, not merely labels within the same composite.
  const touches=(a,b)=>a.min.every((v,k)=>v<=b.max[k]+.002 && a.max[k]>=b.min[k]-.002);
  const path=new Set([deck]);
  for(const p of path) for(const q of bridge) if(['bearing','column','footing'].includes(q.role)&&touches(p,q))path.add(q);
  assert.equal([...path].filter(p=>p.role==='footing').length,4,'missing load path to an end footing');
});

test('every generated micro load path is reciprocal, acyclic and terminates at actual structure',()=>{
  let tested=0;
  for(const seed of seeds) for(const [cx,cz,cy] of [[0,0,0],[-1,0,0],[0,0,-1]]) {
    const plan=finish(buildCastleSteps(seed,cx,cz,cy));
    const byId=new Map(plan.cells.map(c=>[index(c.x,c.y,c.z),c]));
    const min=[cx*WIDTH,cy*BAND_HEIGHT+MIN_Y*LEVEL-.5,cz*WIDTH];
    const max=min.map((v,k)=>v+(k===1?BAND_HEIGHT:WIDTH));
    const structural=new Map(macroVolumeParts(seed,min,max).map(p=>[p.id,p]));
    const absolute=(c,v)=>v.map((n,k)=>n+[(cx*9+c.x+.5)*TILE,cy*BAND_HEIGHT+c.y*LEVEL,(cz*9+c.z+.5)*TILE][k]);
    const resolved=new Set();
    function check(id,chain=new Set()) {
      if(resolved.has(id))return;
      const c=byId.get(id),msg=`${seed} ${cx},${cy},${cz} cell ${id}`;
      assert.ok(!chain.has(id),`${msg}: cyclic load path ${[...chain,id]}`);
      assert.ok(c?.loadIn?.length,`${msg}: unsupported solid`);
      chain.add(id);
      for(const parent of c.loadIn) {
        if(Number.isInteger(parent)) {
          const anchor=byId.get(parent);
          assert.ok(anchor?.loadOut?.includes(id),`${msg}: missing reciprocal load output on ${parent}`);
          const upper=anchor.supports[anchor.loadOut.indexOf(id)],lower=c.supports[c.loadIn.indexOf(parent)];
          assert.ok(upper && lower,`${msg}: load edge has no structural timber`);
          const joint=absolute(anchor,upper.to), start=absolute(anchor,upper.from);
          const gap=Math.hypot(...absolute(c,lower.from).map((v,k)=>v-joint[k]));
          assert.ok(gap<=.004,`${msg}: ${gap}m gap between the two load members`);
          assert.ok(anchor.loadIn.map(i=>structural.get(i)).some(p=>p && start.every((v,k)=>v>=p.min[k]-.005 && v<=p.max[k]+.005)),
            `${msg}: support starts in midair`);
          check(parent,chain);
        } else {
          const part=structural.get(parent);
          assert.ok(part,`${msg}: load terminates in an unresolvable label ${parent}`);
          const lo=[(cx*9+c.x)*TILE,cy*BAND_HEIGHT+c.y*LEVEL-.5,(cz*9+c.z)*TILE];
          const hi=lo.map((v,k)=>v+(k===1?LEVEL:TILE));
          assert.ok(part.min.every((v,k)=>v<=hi[k]+.001 && part.max[k]>=lo[k]-.001),`${msg}: distant terminal support`);
        }
      }
      chain.delete(id);resolved.add(id);
    }
    for(const id of byId.keys()){check(id);tested++;}
  }
  assert.ok(tested>=20);
});

test('independent adjacent districts inherit local gravity and agree on every actual horizontal opening',()=>{
  let openings=0, closed=0;
  for(const name of seeds) {
    const seed=seedHash(name), world=new Map();
    for(const cx of [-1,0,1]) for(const cz of [-1,0,1]) for(const cy of [-1,0,1]) {
      const {cells}=finish(buildCastleSteps(name,cx,cz,cy));
      for(const c of cells) {
        const x=9*cx+c.x, y=8*cy+c.y, z=9*cz+c.z;
        const macro=macroAt(seed,(x+.5)*TILE,(y+.5)*LEVEL,(z+.5)*TILE);
        assert.equal(c.gravityFace,macro.gravityFace,`${name} ${x},${y},${z} uses another macro's gravity`);
        assert.deepEqual(c.gravity,macro.gravity);
        world.set(`${x},${y},${z}`,c);
      }
    }
    // Both halves are generated independently. Check every possible lane,
    // including closed/empty pairs; comparing two socket getters is not enough.
    for(let y=MIN_Y-8;y<=MAX_Y+8;y++) for(let along=-9;along<18;along++) for(const boundary of [0,9]) {
      for(const [a,b,f] of [[[boundary-1,y,along],[boundary,y,along],1],[[along,y,boundary-1],[along,y,boundary],2]]) {
        const left=world.get(a.join()),right=world.get(b.join());
        const open=Boolean(left?.ports & (1<<f));
        assert.equal(open,Boolean(right?.ports & (1<<opposite[f])),`${name} ${a} -> ${b} unpaired path`);
        if(open) openings++; else closed++;
      }
    }
    for(const y of [MIN_Y,MIN_Y+8]) for(let x=-9;x<18;x++)for(let z=-9;z<18;z++) {
      const lower=world.get([x,y-1,z].join()),upper=world.get([x,y,z].join());
      assert.equal(lower?.faces[4]??'clear',upper?.faces[5]??'clear',`${name}: vertical face ${x},${y},${z}`);
    }
  }
  assert.ok(openings>0 && closed>0,`district joins exercised ${openings} open and ${closed} closed lanes`);
});

test('expanded distant templates preserve actual macro bodies, roofs, courtyards and stair envelopes',()=>{
  const key=a=>a.map(v=>Math.round(v*1000)).join(',');
  const cases=new Set();
  for(const name of seeds) for(const [bx,by,bz] of [[-128,0,0],[0,0,0]]) {
    const seed=seedHash(name),expected=new Map();
    for(let x=bx/32;x<bx/32+4;x++) for(let y=by/32;y<by/32+4;y++) for(let z=bz/32;z<bz/32+4;z++) {
      const c=macroPlan(seed,x,y,z).composites[0];if(c.type!=='abyss')expected.set(c.id,c);
    }
    function records(lod,n) {
      const out=[],step=128/n;
      for(let x=0;x<n;x++)for(let y=0;y<n;y++)for(let z=0;z<n;z++) {
        const center=[bx+(x+.5)*step,by+(y+.5)*step,bz+(z+.5)*step];
        const packet=buildVistaPacket({seed,lod,step,height:step,worldX:center[0],worldY:center[1],worldZ:center[2]});
        for(let i=0;i<packet.length;i+=10)out.push([...packet.subarray(i,i+10)].map((v,k)=>k<3?v+center[k]:v));
      }
      return out;
    }
    for(const lod of [2,3]) {
      const coarse=records(lod,1),tiled=records(lod,4);
      assert.deepEqual(tiled.map(key).sort(),coarse.map(key).sort(),'compound missing or duplicated at a packet boundary');
      const visited=new Set();
      for(const row of coarse) {
        const c=macroAt(seed,...row.slice(0,3)).composites[0], parts=constructParts(c);
        assert.ok(expected.has(c.id) && !visited.has(c.id));visited.add(c.id);
        assert.deepEqual(row.slice(3,6),[1,1,1]);
        assert.ok(Math.abs(c.yaw-row[6])+Math.abs(c.roll-row[7])<.00001);
        cases.add(c.role);
        const template=vistaTemplateParts(row[8],lod), painted=new Set(), inclined=[];
        for(let i=0;i<template.length;i+=10) {
          const q=template.subarray(i,i+10);
          const world=row.slice(0,3).map((v,k)=>v+c.basis.reduce((s,b,j)=>s+q[j]*b[k],0));
          painted.add(key([...world,...q.subarray(3,6),q[8],row[9]]));
          if(Math.abs(q[7])>.001) {
            const half=[(q[3]*Math.abs(Math.cos(q[7]))+q[4]*Math.abs(Math.sin(q[7])))/2,
              (q[3]*Math.abs(Math.sin(q[7]))+q[4]*Math.abs(Math.cos(q[7])))/2,q[5]/2];
            const radius=world.map((_,k)=>c.basis.reduce((s,b,j)=>s+Math.abs(b[k])*half[j],0));
            inclined.push(key([...world.map((v,k)=>v-radius[k]),...world.map((v,k)=>v+radius[k])]));
          }
        }
        // These are the *near* dimensions and radiance, not a second invocation
        // of the proxy function. All primary masses must survive at both LODs.
        for(const p of parts.filter(p=>['body','roof','gallery','deck','landing','column','spire'].includes(p.role))) {
          assert.ok(painted.has(key([p.x,p.y,p.z,p.sx,p.sy,p.sz,p.kind,p.mood])),`${c.id}: LOD${lod} lost ${p.role}`);
        }
        if(c.role==='stair') {
          const expectedFlights=[],treads=[];
          for(const p of parts) {
            if(p.role==='tread')treads.push(p);
            else if(treads.length) {
              expectedFlights.push(key([...dirs[4].map((_,k)=>Math.min(...treads.map(p=>p.min[k]))),
                ...dirs[4].map((_,k)=>Math.max(...treads.map(p=>p.max[k])))]));treads.length=0;
            }
          }
          assert.deepEqual(inclined.sort(),expectedFlights.sort());
        }
      }
      assert.equal(visited.size,expected.size);
    }
  }
  for(const role of ['atrium','hall','tower','span','stair','cluster'])assert.ok(cases.has(role),role);
});

test('far warmup covers eight directions above and below, with the same keys after a turn',()=>{
  for(const coarse of [false,true]) {
    const pose={x:36,y:0,z:36,warmup:true,omnidirectional:true};
    const first=vistaJobs({...pose,yaw:0,pitch:0},coarse,new Map());
    const next=vistaJobs({...pose,yaw:Math.PI,pitch:1.3},coarse,new Map(first.map(j=>[j.key,j])));
    const retained=new Set(next.map(j=>j.key));
    assert.equal(first.length,next.length);
    assert.equal(first.filter(j=>!retained.has(j.key)).length,0,'turning discarded warmup jobs');
    for(const lod of [2,3]) {
      const shell=first.filter(j=>j.lod===lod);
      const octants=new Set(shell.map(j=>[j.worldX>pose.x,j.worldY>pose.y,j.worldZ>pose.z].join()));
      assert.equal(octants.size,8,`LOD${lod} missing above/below octants`);
      const horizon=shell.filter(j=>Math.abs(j.worldY-pose.y)<.65*j.distance && j.distance>(lod===3?1400:450));
      const bearings=new Set(horizon.map(j=>Math.floor((Math.atan2(j.worldX-pose.x,j.worldZ-pose.z)+Math.PI)*4/Math.PI)%8));
      assert.equal(bearings.size,8,`LOD${lod} missing horizon bearings`);
      // Check the whole lattice, not just eight token cells that happen to point
      // in different directions. Include boxes intersected only by one corner.
      const {step,height}=shell[0],inner=lod===2?0:600,outer=lod===2?600:1600;
      const present=new Set(shell.map(j=>[j.ix,j.iy,j.iz].join()));
      const center=[pose.x,pose.y,pose.z],dims=[step,height,step];
      const lo=center.map((v,k)=>Math.floor((v-outer)/dims[k]));
      const hi=center.map((v,k)=>Math.floor((v+outer)/dims[k]));
      for(let x=lo[0];x<=hi[0];x++) for(let y=lo[1];y<=hi[1];y++) for(let z=lo[2];z<=hi[2];z++) {
        const d=[x,y,z].map((v,k)=>Math.abs((v+.5)*dims[k]-center[k]));
        const min=Math.hypot(...d.map((v,k)=>Math.max(0,v-dims[k]/2)));
        const max=Math.hypot(...d.map((v,k)=>v+dims[k]/2));
        if(min<outer && max>inner) assert.ok(present.has([x,y,z].join()),`LOD${lod} uncovered ${x},${y},${z}`);
      }
    }
  }
});

test('eye sphere resolves initial penetration and cannot cross a visible wall absent from walking boxes',()=>{
  const g={position:Int16Array.from([32,0,20,32,8,20,32,0,30,32,8,30],v=>v*POSITION_SCALE),index:Uint16Array.of(0,1,2,2,1,3)};
  const land=new CastleLand();land.install({cx:0,cy:0,cz:0,detail:true,...finish(buildCameraPacket(g))});
  const close=land.cameraPosition([32.1,3,24]);
  const radius = .25;
  assert.ok(Math.abs(close[0] - (32 + radius)) < .002);
  const swept=land.cameraPosition([42,4,25],[28,3,24]);
  assert.ok(Math.abs(swept[0] - (32 - radius)) < .002);
  assert.ok(Math.abs(swept[1]-4)<.002 && Math.abs(swept[2]-25)<.002);
});

test('generated non-composite cladding, lamps and flight colliders stay inside their reserved cell',()=>{
  assert.deepEqual([TILE,LEVEL],[8,4.2]);
  const forms=new Set();
  for(const seed of seeds) for(const [cx,cz,cy] of [[0,0,0],[1,-1,0],[-1,0,-1]]) {
    const p=finish(buildCastleSteps(seed,cx,cz,cy));
    for(const c of p.cells) {
      if(c.macroMember||c.kind==='core'||c.kind==='stair'||c.bridgeSpan||c.hallCanopy||c.clearance?.above||c.clearance?.below) continue;
      const key=[c.form,c.mountFace??c.orientation,c.fixture?.type].join('/');
      if(forms.has(key))continue; forms.add(key);
      const g=finish(buildPalaceMesh([{...c,supports:[],struts:[]}],true));
      const lo=[c.x*8,c.y*4.2-.5,c.z*8], hi=[lo[0]+8,c.y*4.2+3.70,lo[2]+8];
      for(const [field,stride,scale] of [['position',3,POSITION_SCALE],['flightFaces',3,1],['boxes',3,1],['lamps',4,1]]) {
        const a=g[field];for(let i=0;i<a.length;i+=stride) for(let d=0;d<3;d++) {
          const v=a[i+d]/scale;
          assert.ok(v>=lo[d]-.0041&&v<=hi[d]+.0041,`${seed} ${key} ${field} axis ${d}: ${v} outside ${lo[d]}..${hi[d]}`);
        }
      }
    }
  }
  assert.ok(forms.size>=3,'no diverse actually generated single-cell forms were tested');
});
