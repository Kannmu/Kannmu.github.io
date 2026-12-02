import * as T from '../../assets/vendor/three/three.module.js';

// Four contributing sources per cell. An explicit sentinel also keeps a
// genuinely empty cell from sampling whichever lamp was assigned slot zero.
const NX = 32, NY = 16, NZ = 32, CELL = 4, REACH = 16, LIMIT = 512;
const EMPTY = 0xffff;
export class CastleLights {
  constructor() {
    this.ids = new Uint16Array(NX * NY * NZ * 4).fill(EMPTY);
    this.rank = new Float32Array(this.ids.length);
    this.data = new Float32Array(LIMIT * 4);
    this.grid = new T.Data3DTexture(this.ids, NX, NY, NZ);
    this.grid.format = T.RGBAIntegerFormat;
    this.grid.internalFormat = 'RGBA16UI';
    this.grid.type = T.UnsignedShortType;
    this.grid.minFilter = this.grid.magFilter = T.NearestFilter;
    this.edgeBytes=new Uint8Array(this.ids.length);
    this.edges=new T.Data3DTexture(this.edgeBytes,NX,NY,NZ);
    this.edges.format=T.RGBAIntegerFormat; this.edges.internalFormat='RGBA8UI';
    this.edges.minFilter=this.edges.magFilter=T.NearestFilter;
    this.table = new T.DataTexture(this.data, LIMIT, 1, T.RGBAFormat, T.FloatType);
    this.origin = new T.Vector3();
    this.uniforms = { uCluster: { value: this.grid }, uClusterEdges:{value:this.edges},uClusterOrigin: { value: this.origin }, uLamps: { value: this.table } };
    this.table.needsUpdate = this.grid.needsUpdate = this.edges.needsUpdate = true;
  }
  update(p, chunks, fixtures, anchorY = 0) {
    const o = this.origin.set((Math.floor(p.x / CELL) - NX/2) * CELL,
      (Math.floor((p.y + anchorY) / CELL) - NY/2) * CELL - anchorY, (Math.floor(p.z / CELL) - NZ/2) * CELL);
    const candidates = [];
    const offer = (x,y,z,power) => {
      if (power <= 0 || x < o.x-REACH || x > o.x+NX*CELL+REACH || y < o.y-REACH || y > o.y+NY*CELL+REACH || z < o.z-REACH || z > o.z+NZ*CELL+REACH) return;
      candidates.push({x,y,z,power,score: ((x-p.x)**2+(y-p.y)**2+(z-p.z)**2)/(1+power*.3)});
    };
    for (const {view} of chunks) {
      if (view.minD > 115**2) continue;
      const a = view.lamps, v = view.pos;
      for (let i=0; i<a.length; i+=4) offer(a[i]+v.x,a[i+1]+v.y,a[i+2]+v.z,a[i+3]);
    }
    fixtures.lights(offer);
    candidates.sort((a,b) => a.score-b.score);
    this.ids.fill(EMPTY); this.rank.fill(Infinity); this.data.fill(0);
    this.count = Math.min(LIMIT,candidates.length);
    // Admission changes at the very edge of the light budget. Fade lights to
    // zero before they leave the table instead of lerping unrelated positions.
    const crowded=candidates.length>LIMIT;
    const cutoff=crowded ? candidates[LIMIT].score : Infinity;
    const width=crowded ? Math.max(.001,cutoff-candidates[LIMIT-24].score) : 1;
    for (let i=0; i<this.count; i++) {
      const {x,y,z,score} = candidates[i];
      const t=Math.max(0,Math.min(1,(cutoff-score)/width));
      const power=candidates[i].power*t*t*(3-2*t);
      if(power<=0) continue;
      this.data.set([x,y,z,power],4*i);
      const cx=(x-o.x)/CELL-.5, cy=(y-o.y)/CELL-.5, cz=(z-o.z)/CELL-.5;
      const radius = REACH/CELL + .87;
      for(let k=Math.max(0,Math.ceil(cz-radius)); k<=Math.min(NZ-1,cz+radius); k++)
        for(let j=Math.max(0,Math.ceil(cy-radius)); j<=Math.min(NY-1,cy+radius); j++)
          for(let h=Math.max(0,Math.ceil(cx-radius)); h<=Math.min(NX-1,cx+radius); h++) {
            const d=(h-cx)**2+(j-cy)**2+(k-cz)**2;
            if(d > radius*radius) continue;
            const base=4*((k*NY+j)*NX+h), score=(.25+d)/power;
            let slot=3;
            if(score >= this.rank[base+slot]) continue;
            while(slot>0 && score<this.rank[base+slot-1]) {
              this.rank[base+slot]=this.rank[base+slot-1]; this.ids[base+slot]=this.ids[base+slot-1]; slot--;
            }
            this.rank[base+slot]=score; this.ids[base+slot]=i;
          }
    }
    const ids=this.ids,rank=this.rank,edge=this.edgeBytes;
    const has=(i,id)=>ids[i]===id || ids[i+1]===id || ids[i+2]===id || ids[i+3]===id;
    for(let k=0;k<NZ;k++) for(let j=0;j<NY;j++) for(let h=0;h<NX;h++) {
      const base=4*((k*NY+j)*NX+h);
      for(let n=0;n<4;n++) {
        if(rank[base+n]===Infinity) { edge[base+n]=0; continue; }
        const id=ids[base+n];
        edge[base+n]=(h && has(base-4,id)?1:0) | (h+1<NX && has(base+4,id)?2:0)
          | (j && has(base-4*NX,id)?4:0) | (j+1<NY && has(base+4*NX,id)?8:0)
          | (k && has(base-4*NX*NY,id)?16:0) | (k+1<NZ && has(base+4*NX*NY,id)?32:0);
      }
    }
    this.table.needsUpdate = this.grid.needsUpdate = this.edges.needsUpdate = true;
  }
  dispose() { this.table.dispose(); this.grid.dispose(); this.edges.dispose(); }
}
