// WFC-Spatial 1.0. Coordinates are right handed: +X east, +Y up, -Z north.
export const DIR = [[0,-1],[1,0],[0,1],[-1,0]];
export const PITCH = 6, LEVEL = 3.6, ROOM = 1.8, LANE = 0.94;
export const key = (x,y,z) => `${x},${y},${z}`;
export const rounded = v => Math.round(v * 1e6) / 1e6;
export function hash(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b);
  return (Math.imul(h ^ h >>> 13, 0xc2b2ae35) ^ h >>> 16) >>> 0;
}
export function random(salt) {
  let s = hash(salt);
  return () => {
    let n = s = (s + 0x6d2b79f5) >>> 0;
    n = Math.imul(n ^ n >>> 15, n | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}
const pick = (a,r) => a[Math.floor(r()*a.length)];
function shuffle(a,r) {
  for (let i=a.length-1;i>0;i--) { const j=Math.floor(r()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
export const metric = (a,b) => a.y === b.y ? PITCH : rounded(2*ROOM + Math.hypot(PITCH-2*ROOM, LEVEL));

// A seeded column interface is either level or sloping. A ramp replaces a flat
// passage on every deck at that interface, so opposing ramps can never intersect.
function lattice(w,d,h,r) {
  const n=w*d*h, adj=Array.from({length:n},()=>[-1,-1,-1,-1]);
  const seams=[];
  for(let z=0;z<d;z++) for(let x=0;x<w;x++) for(const dir of [1,2]) {
    const nx=x+DIR[dir][0], nz=z+DIR[dir][1];
    if(nx<w && nz<d) seams.push([x,z,nx,nz,dir]);
  }
  shuffle(seams,r);
  // Keep a connected level skeleton on every deck. The remaining interfaces
  // can join levels freely, with at least one ramp whenever there are decks.
  const parent=Array.from({length:w*d},(_,i)=>i);
  const root=i=>{while(parent[i]!==i)i=parent[i]; return i;};
  let rampCount=0;
  for(const [x,z,nx,nz,dir] of seams) {
    const a=z*w+x,b=nz*w+nx, ra=root(a),rb=root(b);
    let dy=0;
    if(ra!==rb) parent[ra]=rb;
    else if(h>1 && (!rampCount || r()<0.52)) {dy=r()<0.5?-1:1; rampCount++;}
    for(let y=0;y<h;y++) if(y+dy>=0 && y+dy<h) {
      const i=y*w*d+a,j=(y+dy)*w*d+b; adj[i][dir]=j; adj[j][dir^2]=i;
    }
  }
  return adj;
}

// Simple tiled WFC. A tile is a four-socket mask. Its one open downhill
// socket names its parent. Rank is a connected order, not a fixed parent map.
// Arc consistency propagates both open AND closed sockets before observation.
function collapse(adj,r) {
  const n=adj.length, rank=new Int32Array(n).fill(-1), pool=[Math.floor(r()*n)];
  let count=0; rank[pool[0]]=-2;
  while(pool.length) {
    const j=Math.floor(r()*pool.length), i=pool[j]; pool[j]=pool.at(-1); pool.pop(); rank[i]=count++;
    for(const k of adj[i]) if(k>=0 && rank[k]===-1) {rank[k]=-2; pool.push(k);}
  }
  const wave=adj.map((neighbors,i)=>{
    const domain=[];
    for(let mask=1;mask<16;mask++) {
      let down=0,valid=true;
      for(let dir=0;dir<4;dir++) if(mask>>dir&1) {
        const k=neighbors[dir]; if(k<0) valid=false; else if(rank[k]<rank[i]) down++;
      }
      if(valid && down===(rank[i]===0?0:1)) domain.push(mask);
    }
    return domain;
  });
  const queue=wave.map((_,i)=>i);
  for(;;) {
    while(queue.length) {
      const i=queue.pop();
      adj[i].forEach((k,dir)=>{
        if(k<0) return;
        let supports=0;
        for(const mask of wave[i]) supports |= 1 << ((mask>>dir)&1);
        if(supports===3) return;
        const left=wave[k].filter(m=>supports & (1 << ((m>>(dir^2))&1)));
        if(!left.length) throw Error('WFC socket contradiction');
        if(left.length!==wave[k].length) {wave[k]=left; queue.push(k);}
      });
    }
    let entropy=Infinity, cells=[];
    wave.forEach((v,i)=>{if(v.length>1 && v.length<=entropy){if(v.length<entropy) cells=[]; entropy=v.length; cells.push(i);}});
    if(!cells.length) break;
    const i=pick(cells,r); wave[i]=[pick(wave[i],r)]; queue.push(i);
  }
  return wave.map(v=>v[0]);
}
function hopDistance(adj,masks,a,b) {
  const q=[a], distance=new Int32Array(adj.length).fill(-1); distance[a]=0;
  for(let i=0;i<q.length;i++) {
    const cur=q[i]; if(cur===b) return distance[cur];
    adj[cur].forEach((v,d)=>{if(masks[cur]>>d&1 && distance[v]===-1){distance[v]=distance[cur]+1; q.push(v);}});
  }
  return Infinity;
}
function chunk(config,cx,cz) {
  const [w,d,h]=config.grid, salt=[config.v,config.seed,config.grid,config.topo,config.difficulty,cx,cz].join('|');
  for(let attempt=0;attempt<32;attempt++) {
    const r=random(salt+'|'+attempt), adj=lattice(w,d,h,r), masks=collapse(adj,r);
    if(config.topo==='loop-closure') {
      const spare=[];
      adj.forEach((row,i)=>row.forEach((j,dir)=>{if(j>i && !(masks[i]>>dir&1))spare.push([i,j,dir]);}));
      let added=0;
      for(const [i,j,dir] of shuffle(spare,r)) {
        if(added===config.loops) break;
        if(hopDistance(adj,masks,i,j)+1<config.min_cycle) continue;
        masks[i]|=1<<dir; masks[j]|=1<<(dir^2); added++;
      }
      if(added!==config.loops) continue;
    }
    const nodes=adj.map((_,i)=>{
      const x=cx*w+i%w,z=cz*d+Math.floor(i/w)%d,y=Math.floor(i/(w*d));
      const id=key(x,y,z), variant=hash(salt+'|tile|'+i);
      return {id,x,y,z,variant,links:[null,null,null,null],label:`${cx||cz?`${cx}:${cz}/`:''}${i+1}`,mark:false};
    });
    nodes.forEach((a,i)=>adj[i].forEach((j,dir)=>{if(masks[i]>>dir&1)a.links[dir]=nodes[j].id;}));
    // Unique landmark numbers with deterministic non-spatial permutation.
    const labels=shuffle(nodes.map(n=>n.label),r);
    nodes.forEach((n,i)=>{n.label=labels[i]; n.mark=n.variant%4===0 || n.links.filter(Boolean).length===1;});
    return nodes;
  }
  throw RangeError('This grid cannot realize the requested cycle constraints. Increase grid size or reduce loops/min_cycle.');
}
const chunkParent=(x,z)=>Math.abs(x)>Math.abs(z)?[x-Math.sign(x),z]:[x,z-Math.sign(z)];
export function world(config) {
  const [w,d,h]=config.grid,nodes=new Map(), chunks=new Set();
  function load(cx,cz) {
    const id=`${cx},${cz}`; if(chunks.has(id)) return;
    const part=chunk(config,cx,cz); part.forEach(n=>nodes.set(n.id,n)); chunks.add(id);
    if(config.extent!=='unbounded') return;
    DIR.forEach(([dx,dz],dir)=>{
      const nx=cx+dx,nz=cz+dz, p=chunkParent(cx,cz), q=chunkParent(nx,nz);
      if(!(p[0]===nx && p[1]===nz || q[0]===cx && q[1]===cz)) return;
      const s=hash(`${config.seed}|seam|${Math.min(cx,nx)}|${Math.min(cz,nz)}|${dir%2}`);
      const x=cx*w+(dx===0?s%w:dx>0?w-1:0),z=cz*d+(dz===0?s%d:dz>0?d-1:0),y=(s>>>12)%h;
      nodes.get(key(x,y,z)).links[dir]=key(x+dx,y,z+dz);
    });
  }
  load(0,0);
  function ensure(id) {
    if(!nodes.has(id)) {const [x,,z]=id.split(',').map(Number); load(Math.floor(x/w),Math.floor(z/d));}
    return nodes.get(id);
  }
  return {nodes,ensure,chunks};
}
// Positive edge lengths. The queue is a binary min-heap; ties follow socket order.
export function shortest(nodes,source) {
  const dist=new Map([[source,0]]),prev=new Map(),heap=[[0,source]];
  function push(v) {let i=heap.length; heap.push(v); while(i){const p=(i-1)>>1;if(heap[p][0]<=v[0])break; heap[i]=heap[p];i=p;} heap[i]=v;}
  while(heap.length) {
    const [weight,id]=heap[0],end=heap.pop();
    if(heap.length){let i=0;while(2*i+1<heap.length){let j=2*i+1;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[j][0]>=end[0])break;heap[i]=heap[j];i=j;}heap[i]=end;}
    if(weight!==dist.get(id))continue;
    const n=nodes.get(id);
    for(const k of n.links) if(k && nodes.has(k)) {
      const next=rounded(weight+metric(n,nodes.get(k)));
      if(next<(dist.get(k)??Infinity)){dist.set(k,next); prev.set(k,id);push([next,k]);}
    }
  }
  return {dist,prev};
}
export function pathTo(prev,id){const path=[id];while(prev.has(id)){id=prev.get(id);path.push(id);}return path.reverse();}
export function nodeType(n){const dirs=n.links.map(Boolean),degree=dirs.filter(Boolean).length;
  return degree===1?'dead-end':degree===2?(dirs[0]===dirs[2]?'straight':'corner'):degree===3?'junction':'cross';}
