export const SHOJI = 2;
export const LEAF = { half: .47, height: 2.21, thick: .055, travel: 1.05 };

// A fixture's fifth scalar identifies its full signed-axis basis. The original
// 0..3 horizontal orientations remain byte-for-byte compatible. Each entry is
// [right, up, forward] in district coordinates (columns, not rows).
const neg = a => a.map(n=>-n);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const frames=[];
for (const mirror of [false,true]) for (const up of [[0,1,0],[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]) {
  const r=up[0] ? [0,0,1] : [1,0,0], f=cross(r,up);
  for (const right of [r,f,neg(r),neg(f)]) {
    const front=cross(right,up);
    frames.push([right,up,mirror ? neg(front) : front]);
  }
}
const byAxes = new Map(frames.map((axes,id)=>[axes.flat().join(','),id]));
export const fixtureBasis = frame => frames[frame];
export function transformFixtureFrame(frame,rotate) {
  const transformed=byAxes.get(frames[frame].map(rotate).flat().join(','));
  if (transformed===undefined) throw new RangeError('Fixture transform is not a signed-axis frame');
  return transformed;
}

export function leafOffset(frame,open) {
  return frames[frame][0].map(n=>n*LEAF.travel*open);
}

export function leafCenter(x,y,z,frame,open=0) {
  const offset=leafOffset(frame,open), up=frames[frame][1];
  return [x,y,z].map((n,k)=>n+offset[k]+up[k]*LEAF.height*.5);
}

export function leafBox(x,y,z,frame,open=0) {
  const c=leafCenter(x,y,z,frame,open), [r,u,f]=frames[frame];
  const half=c.map((_,k)=>Math.abs(r[k])*LEAF.half+Math.abs(u[k])*LEAF.height*.5+Math.abs(f[k])*LEAF.thick);
  return [...c.map((n,k)=>n-half[k]),...c.map((n,k)=>n+half[k])];
}

export function createDoor(x,y,z,dir) {
  return {x,y,z,dir,center:leafCenter(x,y,z,dir),signal:0,target:0,box:leafBox(x,y,z,dir),version:0};
}
