// Deterministic, supported 4 m/s walk across both the shifted district face and camera rebase.
// Route selection is geometry-only: no access to renderer output, spectra, edges, or time.
export const key=c=>c.join(',');
export const neighborhood=c=>Array.from({length:27},(_,i)=>[c[0]+i%3-1,c[1]+Math.floor(i/9)-1,c[2]+Math.floor(i/3)%3-1]);
export function walkRoute(land,home){
  const spawn=[32*home.cx+home.spawn.x,32*home.cy+home.spawn.y,32*home.cz+home.spawn.z];
  for(const axis of [0,2]){
    const cross=32*Math.round(spawn[axis]/32),along=axis===0?2:0;
    for(const delta of [0,4,-4,8,-8,12,-12,16,-16])for(const dy of [0,4,-4,8,-8,12,-12,16,-16]){
      const lane=4*Math.round(spawn[along]/4)+delta;
      let floor=spawn[1]+dy;const points=[];
      for(let i=0;i<61;i++){
        const p=[lane,0,lane];p[axis]=cross-3+4*i/60;
        const hit=land.raycast(p[0],floor+.33,p[2],0,-1,0,.66);
        if(!hit)break;const foot=floor+.33-hit.distance;
        if(!land.clear(p[0],foot+.001,p[2])||land.waterSurface(p[0],foot,p[2])!==undefined)break;
        floor=foot;p[1]=foot+1.65;points.push(p);
      }
      if(points.length!==61)continue;
      const p=points[30];let best=-1,yaw;
      for(let j=0;j<16;j++){
        const a=j*Math.PI/8,cast=b=>land.raycast(...p,-Math.sin(b),-.08,-Math.cos(b),36,true)?.distance??36;
        const sight=cast(a),left=cast(a-.42),right=cast(a+.42),score=Math.min(20,sight)+.25*Math.min(left,right)+.2*Math.abs(left-right);
        if(score>best){best=score;yaw=a;}
      }
      return {points,yaw,axis,cross,lane};
    }
  }throw Error('No supported collision-clear route across a generated district seam');
}
export function pose(route,t,w,h,serial){
  const index=Math.round(Math.max(0,Math.min(1,t))*60),position=route.points[index],chunk=position.map(v=>Math.floor(v/32)),residency=position.map(v=>Math.floor((v+2)/32));
  const yaw=route.yaw+.4*Math.sin((t-.5)*Math.PI),pitch=-.11+.045*Math.sin(t*2*Math.PI),a=w/h;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),ty=Math.max(Math.tan(53*Math.PI/360),Math.min(Math.tan(82*Math.PI/360),.76/a));
  return {position,yaw,pitch,residency,chunk,eye:position.map((v,k)=>v-32*chunk[k]),right:[cy,0,-sy],up:[sy*sp,cp,cy*sp],front:[-sy*cp,sp,-cy*cp],tx:a*ty,ty,
    far:48,time:serial/60,ripples:[],inspect:0,mobile:false,moving:true};
}
export const counterNames=['cacheClears','historyInvalidations','pageInstalls','pageDrops'];
export function counterDelta(prev,current){return Object.fromEntries(counterNames.map(k=>[k,Number.isSafeInteger(prev?.[k])&&Number.isSafeInteger(current[k])&&prev[k]>=0&&current[k]>=prev[k]?current[k]-prev[k]:null]));}
export function countCheck(delta,events,diag){return delta.pageInstalls===events.installs.length&&delta.pageDrops===events.drops.length&&delta.cacheClears===0&&delta.historyInvalidations===0&&diag.historyReprojected===true;}
