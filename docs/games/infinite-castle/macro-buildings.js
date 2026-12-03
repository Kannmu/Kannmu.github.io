// Local coordinates are metres. The three basis columns are signed coordinate
// axes: transforms and inverse bounds remain exact, including on ceiling plates.
export const DIRECTIONS = [[0,0,-1],[1,0,0],[0,0,1],[-1,0,0],[0,1,0],[0,-1,0]];
export const OPPOSITE = [2,3,0,1,5,4];
const halfPi = Math.PI / 2;
export function macroFrame(up, turn = 0) {
  const yaw = up === 0 ? -halfPi : up === 1 ? Math.PI : up === 2 ? halfPi : up === 3 ? 0 : turn * halfPi;
  const roll = up === 4 ? 0 : up === 5 ? Math.PI : halfPi;
  const c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw));
  const k = Math.round(Math.cos(roll)), m = Math.round(Math.sin(roll));
  const basis = [[c*k,m,-s*k],[-c*m,k,s*m],[s,0,c]];
  return { yaw, roll, basis };
}
export function worldSize(local, basis) {
  return [0,1,2].map(d => local.reduce((size, v, j) => size + Math.abs(basis[j][d]) * v, 0));
}
export const SHAPES = [
  { type:'abyss', role:'void', size:[1,1,1], weight:2.6 },
  { type:'solid', role:'gallery', size:[1,1,1], weight:1.55 },
  { type:'abyss', role:'canyon', size:[3,4,2], weight:1.85 },
  { type:'atrium', role:'atrium', size:[2,4,2], weight:.74 },
  { type:'great-hall', role:'hall', size:[2,1,2], weight:1.25 },
  { type:'tower-core', role:'tower', size:[1,3,1], weight:1.3 },
  { type:'long-bridge', role:'span', size:[3,1,1], weight:1.15 },
  { type:'cascade-stair', role:'stair', size:[2,1,1], weight:.75 },
  { type:'cluster', role:'cluster', size:[2,1,1], weight:1.03 },
  { type:'long-bridge', role:'crossing', size:[1,1,1], weight:1 }
];

// A composite's minimum occupied lattice corner is not necessarily its local
// origin: for a negative basis column the local origin is on the far face.
export function makeComposite(seed, origin, shape, up, turn, word, crossing = -1, transition = false) {
  const { basis, yaw, roll } = macroFrame(up, turn), size = worldSize(shape.size,basis);
  const localSize = shape.size.map(n => n*32);
  const anchor = origin.map((n,d) => 32*n - basis.reduce((v,col,j) => v + Math.min(0,col[d]*localSize[j]),0));
  return { id:`${seed}:${origin}:${shape.role}:${up}:${turn}`, type:shape.type,role:shape.role,origin,size,
    up,turn,basis,yaw,roll,anchor,localSize,word,crossing,transition };
}

// This is the single structural bill of materials, not a second skyline
// generator. Near meshing and both vista tiers consume its exact transforms.
// Near and far use one displacement. All members of a compound must move
// rigidly; in particular a pagoda spire cannot drift off its five eaves.
export function buildingOffset({role,word}) {
  const dx=(word>>>8&7)-3.5, dz=(word>>>16&7)-3.5;
  if(role==='tower') return [dx*.6,0,dz*.6];
  if(role==='gallery') return [dx*.8,0,dz*.8];
  if(role==='hall') return [dx*.8*.6,0,dz*.8];
  if(role==='cluster') return [dx*.8*.65,0,dz*.8*.65];
  if(role==='stair') return [0,0,dz*.8];
  return [0,0,0];
}
export function constructParts(c,centered=false) {
  const { role,word,yaw,roll,basis,anchor,localSize:[w,h,d] } = c;
  if (c.type === 'abyss') return [];
  const parts = [], mood = .28 + (word & 255) / 512;
  const offset=centered?[0,0,0]:buildingOffset(c);
  function put(role,x,y,z,sx,sy,sz,kind = 0) {
    const pos = anchor.map((v,k) => v + (x+offset[0])*basis[0][k] + y*basis[1][k] + (z+offset[2])*basis[2][k]);
    const half = worldSize([sx*.5,sy*.5,sz*.5],basis);
    parts.push({ id:`${c.id}/${parts.length}`,compositeId:c.id,type:c.type,role,x:pos[0],y:pos[1],z:pos[2],
      sx,sy,sz,yaw,roll,kind,mood,gravityFace:c.up, min:pos.map((v,k) => v-half[k]),max:pos.map((v,k) => v+half[k]) });
  }
  function storey(x,bottom,z,sx,sy,sz) {
    for (const side of [-1,1]) put('bearing',x,bottom+.26,z+side*sz*.35,sx+2,.52,.52);
    put('floor',x,bottom+.64,z,sx+2,.24,sz+2);
    put('body',x,bottom+.76+sy/2,z,sx,sy,sz,2);
    put('roof',x,bottom+.76+sy+1.6,z,sx+4.4,3.2,sz+4.4,1);
  }
  if (role === 'tower') {
    for (let i=0;i<5;i++) {
      const width=23-i*2.7;
      const bottom=4+i*16;
      storey(w/2,bottom,d/2,width,12.1,width*.94);
      if (i<4) for (const x of [-1,1]) for (const z of [-1,1])
        put('column',w/2+x*2.25,bottom+8.64,d/2+z*2.25,.33,16.24,.33);
    }
    put('spire',w/2,88.25,d/2,.85,8.5,.85);
    put('bearing',w/2,84.03,d/2,1.5,1.05,1.5);
  } else if (role === 'hall') {
    for (let i=0;i<3;i++) storey(w/2,2.4+i*9.25,d/2,47-i*3.4,5.25,34-i*3.3);
  } else if (role === 'atrium') {
    // Galleries enclose a genuinely open, 44m-wide vertical court.
    for (const y of [5,32,60,88,116]) for (const sign of [-1,1]) {
      put('gallery',w/2,y,d/2+sign*25.5,57,.24,6);
      put('gallery',w/2+sign*25.5,y,d/2,6,.24,45);
    }
    for (const x of [6.5,w-6.5]) for (const z of [6.5,d-6.5]) put('column',x,60.5,z,1.6,111.24,1.6);
  } else if (role === 'span' || role === 'crossing') {
    const alongZ = role === 'crossing' && Math.abs(basis[2].reduce((v,a,i) => v+a*DIRECTIONS[c.crossing][i],0)) === 1;
    const length = alongZ ? d : w, width = role === 'span' ? 5.6 : 6;
    const cross = (name,u,y,v,length,height,width) => alongZ ? put(name,w/2+v,y,d/2+u,width,height,length) : put(name,w/2+u,y,d/2+v,length,height,width);
    const stock=.24, top=16, railHeight=1.064, railDepth=.104, postWidth=.16;
    cross('deck',0,top-stock/2,0,length,stock,width);
    for (const side of [-1,1]) cross('bearing',0,15.53,side*(width/2-.45),length,.46,.54);
    // The span bears on two independent portal frames; their cap beams touch
    // its longitudinal girders. Side platforms abut (never overlap) the deck.
    for (const end of [-1,1]) {
      const u=end*(length/2-3.5);
      cross('bearing',u,14.7,0,3.8,1.2,width+3.4);
      for (const side of [-1,1]) {
        const v=side*(width/2+.5);
        cross('landing',u,top-stock/2,side*(width/2+1.1),7,stock,2.2);
        cross('column',u,8.05,v,2,12.1,1.6);
        cross('footing',u,1.5,v,3,1,2.7);
      }
    }
    if (c.transition) {
      // The shared bridge slot forces a pavilion on both sides of a gravity
      // joint. Its hinge is centred in the open lane and both roof halves
      // are carried by the same portal stock as the deck.
      for (const sign of [-1,1]) {
        const u=sign*(length*.5-3.5);
        cross('roof',u,21.68,0,6.9,1.8,width+2.8);
        for (const side of [-1,1]) cross('column',u,18.42,side*(width/2+.5),.56,4.84,.56);
        cross('bearing',u,20.78,0,2.3,.42,width+2.6);
      }
    }
    // Open the rails onto both end platforms. Rail stock terminates flush
    // against each post, not through its centre.
    const begin=-length/2+6.9,end=length/2-6.9,bays=Math.ceil((end-begin)/6);
    for (const s of [-1,1]) for(let i=0;i<=bays;i++) {
      const gap=(end-begin)/bays,u=begin+i*gap,v=s*(width/2-.15);
      cross('post',u,top+railHeight/2,v,postWidth,railHeight,postWidth);
      if(i<bays) cross('rail',u+gap/2,top+railHeight-railDepth/2,v,gap-postWidth,railDepth,.112);
    }
  } else if (role === 'stair') {
    // Parallel flights and intermediate landings, not an inclined solid box.
    const x0=4, run=16, rise=4.8, treads=24;
    for (let f=0;f<3;f++) {
      const x=x0+f*(run+3), low=4+f*rise;
      for (let i=0;i<treads;i++) put('tread',x+(i+.5)*run/treads,low+(i+1)*rise/treads-.12,d/2,run/treads,.24,13);
      put('landing',x+run+1.5,low+rise-.12,d/2,3,.24,15);
    }
  } else if (role === 'cluster') {
    for (const [x,z,bottom,sx,sz] of [[11,10,3,12,10],[30,20,7,17,13],[51,11,13,13,12]])
      storey(x,bottom,z,sx,5.5,sz);
  } else {
    storey(16,6.6,16,15.8,6.3,12.2);
  }
  return parts;
}
