import test from 'node:test';
import assert from 'node:assert/strict';
import {EYE_HEIGHT,MAX_SUBSTEP,PLAYER_HEIGHT,PLAYER_RADIUS,canStand,lineOfSight,move,raycast,supportAt,walkDistance} from '../../../public/gyms/wfc-spatial/core/physics.js';
import {generateWorld} from '../../../public/gyms/wfc-spatial/core/wfc3d.js';
import {buildScene} from '../../../public/gyms/wfc-spatial/core/mesh-builder.js';
import {createNavGraph,inGoalRegion} from '../../../public/gyms/wfc-spatial/core/navgraph.js';

const pt=(x,y,z)=>({x,y,z});
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`expected ${a} ≈ ${b}`);
const box=(minX,maxX,minZ,maxZ,minY,maxY,semantic='wall')=>({minX,maxX,minZ,maxZ,minY,maxY,semantic,instanceId:1});
const floor=(x,X,z,Z,y=0)=>({...box(x,X,z,Z,y-.32,y,'slab'),floor:Math.round(y/3.8)});
const ramp=(x,X,z,Z,sign=1)=>({minX:x,maxX:X,minZ:z,maxZ:Z,lowY:0,highY:3.8,axis:'x',sign,minY:-.28,thickness:.28,semantic:'ramp',instanceId:32});
const scene=(floors,ramps=[],blockers=[])=>({walkables:[...floors,...ramps],collision:{boxes:[...floors,...blockers],ramps}});
const walk=(world,a,b,opts={})=>move(world,{...a,yaw:Math.atan2(b.x-a.x,a.z-b.z)*180/Math.PI},{distance:Math.hypot(a.x-b.x,a.z-b.z),...opts});
const deck=()=>scene([floor(0,3,0,10),floor(13,17,0,10,3.8)],[ramp(3,13,0,3),ramp(3,13,7,10)]);
function follow(s,nav,p,goal) {
  const r=nav.route(p,goal);
  assert.ok(Number.isFinite(r.distance));near(nav.distance(p,goal),r.distance);
  let length=0, floorChanged=false, remaining=r.distance;
  for(const q of r.waypoints.slice(1)) {
    const m=walk(s,p,q);
    assert.equal(m.kinematics.collided,false,`blocked ${JSON.stringify(p)} -> ${JSON.stringify(q)}`);
    near(m.pose.y,q.y);near(m.pose.x,q.x);near(m.pose.z,q.z);
    length+=m.travel3d;floorChanged ||=m.kinematics.floor_changed;p=m.pose;
    const d=nav.distance(p,goal);assert.ok(d<=remaining+1e-5,`distance increased ${remaining} -> ${d}`);remaining=d;
  }
  near(length,r.distance);assert.ok(inGoalRegion(p,goal));near(remaining,0);
  return {r,floorChanged,p};
}

test('yaw, metre units, physical dimensions and pose samples agree',()=>{
  assert.deepEqual([PLAYER_RADIUS,PLAYER_HEIGHT,EYE_HEIGHT,MAX_SUBSTEP],[.28,1.70,1.56,.05]);
  const s=scene([floor(-5,5,-5,5)]), p={...pt(0,0,0),yaw:0},samples=[];
  const m=move(s,p,{distance:1,strafe:1,onSample:q=>samples.push(q)});
  near(m.pose.x,1);near(m.pose.z,-1);near(m.travel3d,Math.SQRT2);
  let prev=p;for(const q of samples) {assert.ok(Math.hypot(q.x-prev.x,q.z-prev.z)<=MAX_SUBSTEP+1e-8);prev=q;}
  near(move(s,{...p,yaw:90},{distance:1}).pose.x,1);assert.deepEqual(p,{x:0,y:0,z:0,yaw:0});
});
test('terminal prefix stops at the checked sample before any later wall or floor change',()=>{
  const s=scene([floor(0,5,0,5)],[],[box(2,2.1,0,5,0,3)]),p={...pt(.1,0,2.5),yaw:90},samples=[];
  const m=move(s,p,{distance:4,onSample:(p,t)=>samples.push({p,t}),stopWhen:p=>p.x>=1});
  near(m.kinematics.requested_dist,4);near(m.pose.x- .1,m.travel3d);near(samples.at(-1).t,m.travel3d);
  assert.ok(m.pose.x>=1 && m.pose.x<1.051);assert.equal(m.kinematics.collided,false);assert.equal(m.kinematics.collision_normal,null);
  assert.equal(move(s,p,{distance:4}).kinematics.collided,true);
});
test('swept capsule stops at thin wall or rail, slides tangentially and rounds corners',()=>{
  const rail=box(0,.0001,-5,5,0,1.05,'rail'),s=scene([floor(-5,5,-5,5)],[],[rail]);
  const a=pt(-2,0,-1), b=pt(2,0,2);
  const stop=walk(s,a,b,{slide:false}),slide=walk(s,a,b,{slide:true});
  near(stop.pose.x,-.28,2e-5);near(slide.pose.x,-.28,2e-5);near(slide.pose.z,2);
  assert.equal(slide.kinematics.collided,true);near(slide.kinematics.collision_normal.x,-1);
  assert.ok(slide.travel3d>stop.travel3d);assert.equal(walkDistance(s,a,b),Infinity);
  const pillar=scene([floor(-5,5,-5,5)],[],[box(0,1,0,1,0,3,'column')]);
  assert.equal(canStand(pillar,pt(-.22,0,-.22)),true);assert.equal(canStand(pillar,pt(-.19,0,-.19)),false);
  const hit=walk(pillar,pt(-1,0,-1),pt(.5,0,.5),{slide:false});near(hit.pose.x,-.28/Math.SQRT2,2e-5);
});
test('line of sight clips real slab and inclined underside, not the ramp bounding box',()=>{
  const r=ramp(0,10,-2,2), s=scene([], [r]);
  const h=raycast(s,pt(8,0,0),pt(8,5,0));near(h.point.y,3.04-.28);assert.equal(h.instanceId,32);assert.ok(h.normal.y<0);
  const h2=raycast(s,pt(8,5,0),pt(8,0,0));near(h2.point.y,3.04);assert.ok(h2.normal.y>0);
  assert.equal(lineOfSight(s,pt(7,.5,0),pt(9,.5,0)),true);
  const wall=scene([floor(0,10,0,10,3.8)],[],[box(2,2.1,0,10,0,3)]);
  near(raycast(wall,pt(1,1,1),pt(4,1,1)).distance,1);assert.equal(lineOfSight(wall,pt(5,.1,5),pt(5,5,5)),false);
});
test('under-ramp head clearance uses the rounded capsule against the actual inclined underside',()=>{
  const s=scene([floor(0,12,-2,2)],[ramp(0,10,-1,1)]),a=pt(9,0,0),b=pt(4,0,0),m=walk(s,a,b);
  const tangentX=(.28+PLAYER_HEIGHT-PLAYER_RADIUS+PLAYER_RADIUS*Math.hypot(1,.38))/.38;
  near(m.pose.x,tangentX,2e-5);assert.ok(m.kinematics.collision_normal.y<-.9);
  assert.equal(canStand(s,pt(tangentX+.02,0,0)),true);assert.equal(canStand(s,pt(tangentX-.02,0,0)),false);
  assert.equal(walkDistance(s,a,b),Infinity);near(m.pose.y,0);
});
test('thin unsupported seam and occupied headroom cannot be crossed',()=>{
  const s=scene([floor(-1,1,-1,1),floor(1.005,3,-1,1)]),a=pt(0,0,0),b=pt(2,0,0);
  assert.equal(walkDistance(s,a,b),Infinity);const m=walk(s,a,b);assert.equal(m.kinematics.collided,true);near(m.pose.x,1);
  const overhead=scene([floor(0,4,0,4)],[],[box(2,4,0,4,1.60,1.75,'lintel')]);
  assert.ok(walk(overhead,pt(1,0,2),pt(3,0,2)).pose.x<2);assert.equal(canStand(overhead,pt(3,0,2)),false);
  assert.equal(supportAt(overhead,2,2,3.8),null);
});
test('overlapping storeys never shortcut; weighted route walks ramp in both directions',()=>{
  const s=deck(),nav=createNavGraph(s),start=pt(.5,0,.5),finish=pt(16,3.8,8.5);
  assert.ok(follow(s,nav,start,finish).floorChanged);assert.ok(follow(s,nav,finish,start).floorChanged);
  const v=nav.validate();assert.equal(v.connected,true);assert.equal(v.hasVerticalLoop,true);assert.equal(v.verticalTransitions,2);assert.equal(v.hasLoop,true);
  const single=scene([floor(0,3,0,10),floor(13,17,0,10,3.8)],[ramp(3,13,0,3)]);
  assert.equal(createNavGraph(single).validate().hasVerticalLoop,false);
  const layers=scene([floor(0,6,0,6),floor(0,6,0,6,3.8)]),flatNav=createNavGraph(layers);
  assert.equal(flatNav.distance(pt(2,0,2),{...pt(2,3.8,2),radius:1.4}),Infinity);
  assert.equal(flatNav.validate().components,2);assert.equal(flatNav.validate().crossLayer,false);
});
test('ring distance ends inside walkable annulus and does not subtract through a wall',()=>{
  const t={...pt(7,0,3),radius:1.4},mono=box(6.6,7.4,2.6,3.4,0,2,'monolith'),
    s=scene([floor(0,10,0,8)],[],[box(4.5,4.7,0,5.5,0,3),mono]),nav=createNavGraph(s);
  const {r,p}=follow(s,nav,pt(2,0,3),t);assert.ok(r.distance>6);assert.ok(Math.hypot(p.x-t.x,p.z-t.z)<1.4);
  assert.equal(canStand(s,p),true);assert.equal(canStand(s,t),false);assert.equal(nav.distance(p,t),0);
  assert.equal(inGoalRegion({...p,y:3.8},t),false);
  const open=scene([floor(0,10,0,8)],[],[mono]),free=createNavGraph(open);
  near(free.distance(pt(5,0,3),t),.6,.00011); // analytic final approach, even if the centre is solid
  const graphDistance=follow(open,free,pt(2,0,3),t).r.distance;
  assert.ok(graphDistance>=3.6 && graphDistance<3.8); // off-grid pose pays real connector lengths
});
test('global-grid seams handle negative chunks, close unloaded frontier and rebuild order independently',()=>{
  const west=scene([floor(-5,0,-5,0)]),east=scene([floor(0,5,-5,0)]),a=pt(-2,0,-2.5),b=pt(2,0,-2.5);
  assert.equal(move(west,{...a,yaw:90},{distance:4}).kinematics.collided,true);
  assert.equal(createNavGraph(west).distance(a,b),Infinity);
  const combined=[west,east],nav=createNavGraph(combined);near(nav.distance(a,b),4);near(createNavGraph(combined.toReversed()).distance(a,b),4);
  const m=walk(combined,a,b);assert.equal(m.kinematics.collided,false);assert.deepEqual(m.kinematics.entered_cells,['0,0,-1']);near(m.pose.x,2);
  assert.ok(nav.adjacency.get('-1,0,-1').has('0,0,-1'));
});

test('real generated architecture: full connectivity, independent ramp loops and monotone walkable goal routes',()=>{
  const cases=process.env.WFC_NAV_MATRIX==='1' ? ['42','garden','花園','0000'].flatMap(seed=>[1,2,3,4,5].map(level=>[seed,level])) : [['42',1],['42',2],['garden',3],['花園',4],['garden',5]];
  for(const [seed,complexity] of cases) {
    const s=buildScene(generateWorld({seed,complexity})),nav=createNavGraph(s),stats=nav.validate();
    const label=`seed ${seed} complexity ${complexity}`;
    assert.equal(stats.connected,true,label);assert.equal(stats.reached,stats.nodes,label);assert.ok(stats.hasVerticalLoop,label);
    let p=s.spawn??s.home, climbs=false;
    for(const g of [...s.monoliths,s.home]) {
      const route=nav.route(p,g);assert.ok(Number.isFinite(route.distance),`${label} ${g.id} unreachable`);
      let measured=0,remaining=route.distance;
      for(const q of route.waypoints.slice(1)) {
        const m=walk(s,p,q,{onSample:sample=>{
          const d=nav.distance(sample,g);assert.ok(d<=remaining+1e-5,`${label} ${g.id} distance ${remaining} -> ${d}`);remaining=d;
        }});
        assert.equal(m.kinematics.collided,false,`${label} ${g.id} blocked`);climbs ||=m.kinematics.floor_changed;
        p=m.pose;measured+=m.travel3d;
      }
      assert.ok(inGoalRegion(p,g),label);near(measured,route.distance);near(remaining,0);
    }
    assert.ok(climbs,label);
  }
});
test('two independently generated chunks meet only through their real ground-floor portal',()=>{
  const config={seed:'actual seam',complexity:1,unbounded:true},w=generateWorld(config),c=buildScene(w),west=buildScene(generateWorld(config,-1,0));
  const s=[west,c],nav=createNavGraph(s),z=(Math.floor(w.depth/2)+.5)*5,a=pt(-2,0,z),b=pt(2,0,z);
  near(nav.distance(a,b),4);assert.equal(walk(s,a,b).kinematics.collided,false);
  assert.equal(walkDistance(s,pt(-2,0,2.5),pt(2,0,2.5)),Infinity);
  assert.equal(nav.validate().connected,true);
});
