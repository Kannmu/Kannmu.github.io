import * as T from '../../assets/vendor/three/three.module.js';
import {BAND_BOTTOM,BAND_HEIGHT,WIDTH} from './legacy/grid.js';
import {vistaTemplateParts} from './vista-proxy.js';

const NX=96,NY=64;
const CUBE=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]];
const partsCache=new Map();
function boxes(type,lod) {
  const key=type*4+lod;if(partsCache.has(key)) return partsCache.get(key);
  const parts=type<3 ? [0,0,0,1,1,1,0,0,type,1] : vistaTemplateParts(type,lod), out=[];
  for(let i=0;i<parts.length;i+=10) {
    // Pitched roofs are not boxes. Omit them from the depth proof entirely.
    if(parts[i+8]===1 || parts[i+6]!==0 || parts[i+7]!==0) continue;
    const [x,y,z,w,h,d]=parts.slice(i,i+6);
    out.push({x,y,z,w:w*.5,h:h*.5,d:d*.5,area:Math.max(w*h,w*d,h*d)});
  }
  out.sort((a,b)=>b.area-a.area);partsCache.set(key,out.slice(0,8));return partsCache.get(key);
}

// Every cell depth is an upper bound on the furthest point of a single opaque
// quad covering all four cell corners. Partial occlusion never removes geometry.
export class VistaOcclusion {
  constructor(vista, software = false) {
    this.software = software;
    this.v=vista;this.depth=new Float32Array(NX*NY);this.points=new Float64Array(8*3);
    this.pools=new Map();this.vp=new T.Matrix4();this.last=new T.Matrix4();this.jobs=[];
    this.bounds=new Float64Array(6);this.stats={submitted:0,tested:0,occluded:0,calls:0};
    this.occluders=new Map();this.sampling=new Set();this.districtRev=0;
  }
  install(chunk,packet) {
    const source={chunk,position:packet.position,index:packet.index,triangles:[],cursor:0};
    this.occluders.set(chunk,source);this.sampling.add(source);
  }
  drop(chunk) {this.sampling.delete(this.occluders.get(chunk));this.occluders.delete(chunk);this.districtRev++;}
  collect() {
    if(!this.sampling.size) return;
    const until=performance.now()+.8;
    for(const src of this.sampling) {
      const {index,position,triangles}=src;
      // Disjoint deterministic samples: missing a valid occluder costs work,
      // never pixels. Keep the highest area face from each consecutive batch.
      while(src.cursor<index.length) {
        const end=Math.min(index.length,src.cursor+3*192);let best=8*250**4,base=-1;
        for(let i=src.cursor;i<end;i+=3) {
          const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3,dx=position[b]-position[a],dy=position[b+1]-position[a+1],dz=position[b+2]-position[a+2];
          const ex=position[c]-position[a],ey=position[c+1]-position[a+1],ez=position[c+2]-position[a+2];
          const u=dy*ez-dz*ey,v=dz*ex-dx*ez,w=dx*ey-dy*ex,area=u*u+v*v+w*w;
          if(area>best){best=area;base=i;}
        }
        if(base>=0) for(let k=0;k<3;k++) {const p=index[base+k]*3;triangles.push(position[p]/250,position[p+1]/250,position[p+2]/250);}
        src.cursor=end;
        if(performance.now()>=until){this.districtRev++;return;}
      }
      this.sampling.delete(src);this.districtRev++;
    }
  }
  nearDepth(eye) {
    const p=this.points,v=this.v;
    for(const s of this.occluders.values()) {
      const {chunk,triangles}=s;if(chunk.view?.transitioning || !chunk.view) continue;
      const pos=chunk.view.pos,box=chunk.view.box;
      const x=pos.x,y=pos.y,z=pos.z;
      if(Math.abs(x+(box.min.x+box.max.x)*.5-eye.x)>180 || Math.abs(z+(box.min.z+box.max.z)*.5-eye.z)>180 || Math.abs(y-eye.y)>150) continue;
      for(let j=0;j<triangles.length;j+=9){
        let valid=true;for(let k=0;k<9;k+=3){this.project(x+triangles[j+k],y+triangles[j+k+1],z+triangles[j+k+2]);if(this.w<=.12){valid=false;break;}
          p[k]=(1+this.x/this.w)*NX/2;p[k+1]=(1+this.y/this.w)*NY/2;p[k+2]=this.w;}
        if(!valid) continue;
        const dx0=p[3]-p[0],dy0=p[4]-p[1],dx1=p[6]-p[3],dy1=p[7]-p[4],dx2=p[0]-p[6],dy2=p[1]-p[7];
        if(dx0*dy1-dy0*dx1<=1) continue; // Same CCW front-face policy as the opaque district material.
        const xmin=Math.max(0,Math.ceil(Math.min(p[0],p[3],p[6])+.001)),xmax=Math.min(NX,Math.floor(Math.max(p[0],p[3],p[6])-.001));
        const ymin=Math.max(0,Math.ceil(Math.min(p[1],p[4],p[7])+.001)),ymax=Math.min(NY,Math.floor(Math.max(p[1],p[4],p[7])-.001));
        const tol0=.505*(Math.abs(dx0)+Math.abs(dy0)),tol1=.505*(Math.abs(dx1)+Math.abs(dy1)),tol2=.505*(Math.abs(dx2)+Math.abs(dy2));
        const far=Math.max(p[2],p[5],p[8])+.035;
        for(let row=ymin;row<ymax;row++) for(let col=xmin;col<xmax;col++) {
          const i=row*NX+col;if(this.depth[i]<=far) continue;
          if(dx0*(row+.5-p[1])-dy0*(col+.5-p[0])>tol0 && dx1*(row+.5-p[4])-dy1*(col+.5-p[3])>tol1 && dx2*(row+.5-p[7])-dy2*(col+.5-p[6])>tol2) this.depth[i]=far;
        }
      }
    }
  }
  project(x,y,z) {
    const m=this.vp.elements;
    this.w=m[3]*x+m[7]*y+m[11]*z+m[15];
    this.x=m[0]*x+m[4]*y+m[8]*z+m[12];this.y=m[1]*x+m[5]*y+m[9]*z+m[13];
  }
  // Enclose a world-space box by interval arithmetic in homogeneous space.
  // A box straddling the eye plane is visible, never an occlusion candidate.
  hidden(x,y,z,hx,hy,hz) {
    this.project(x,y,z);const m=this.vp.elements,w=this.w;
    const dw=Math.abs(m[3])*hx+Math.abs(m[7])*hy+Math.abs(m[11])*hz;
    if(w+dw<.01) return true;
    const dx=Math.abs(m[0])*hx+Math.abs(m[4])*hy+Math.abs(m[8])*hz;
    const dy=Math.abs(m[1])*hx+Math.abs(m[5])*hy+Math.abs(m[9])*hz;
    if(this.x-dx>w+dw || this.x+dx<-(w+dw) || this.y-dy>w+dw || this.y+dy<-(w+dw)) return true;
    if(!this.software || w-dw<.12) return false;
    const near=w-dw,far=w+dw;
    const loX=this.x-dx,hiX=this.x+dx,loY=this.y-dy,hiY=this.y+dy;
    const l=Math.max(0,Math.floor((1+loX/(loX<0?near:far))*NX/2-.001));
    const r=Math.min(NX-1,Math.floor((1+hiX/(hiX<0?far:near))*NX/2+.001));
    const b=Math.max(0,Math.floor((1+loY/(loY<0?near:far))*NY/2-.001));
    const t=Math.min(NY-1,Math.floor((1+hiY/(hiY<0?far:near))*NY/2+.001));
    for(let row=b;row<=t;row++) for(let col=l;col<=r;col++) if(this.depth[row*NX+col]>=near-.05) return false;
    return true;
  }
  stamp(x,y,z,hx,hy,hz) {
    const p=this.points;
    for(let k=0;k<8;k++) {
      this.project(x+(k&1?hx:-hx),y+(k&2?hy:-hy),z+(k&4?hz:-hz));
      if(this.w<=.12) return;
      p[3*k]=(1+this.x/this.w)*NX/2;p[3*k+1]=(1+this.y/this.w)*NY/2;p[3*k+2]=this.w;
    }
    for(const face of CUBE) {
      let left=Infinity,low=Infinity,right=-Infinity,high=-Infinity,far=0;
      for(const k of face) {const i=3*k;left=Math.min(left,p[i]);right=Math.max(right,p[i]);low=Math.min(low,p[i+1]);high=Math.max(high,p[i+1]);far=Math.max(far,p[i+2]);}
      const xmin=Math.max(0,Math.ceil(left+.001)),xmax=Math.min(NX,Math.floor(right-.001));
      const ymin=Math.max(0,Math.ceil(low+.001)),ymax=Math.min(NY,Math.floor(high-.001));
      if(xmax<=xmin || ymax<=ymin) continue;
      for(let row=ymin;row<ymax;row++) for(let col=xmin;col<xmax;col++) {
        const index=row*NX+col;if(this.depth[index]<far) continue;
        let pos=true,neg=true;
        for(let k=0;k<4;k++) {
          const a=face[k]*3,b=face[(k+1)%4]*3,dx=p[b]-p[a],dy=p[b+1]-p[a+1];
          const mid=dx*(row+.5-p[a+1])-dy*(col+.5-p[a]);
          const tol=(Math.abs(dx)+Math.abs(dy))*.505+.00001;
          pos&&=mid>tol;neg&&=mid< -tol;if(!pos&&!neg) break;
        }
        if(pos||neg) this.depth[index]=far+.035;
      }
    }
  }
  reserve(pool, type, capacity) {
    const base = this.v.geometry(type, true);
    const style = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage);
    const geometry = new T.BufferGeometry();
    for (const [name, attr] of Object.entries(base.attributes)) geometry.setAttribute(name, attr);
    geometry.setIndex(base.index);
    geometry.setAttribute('vistaStyle', style);
    const kind = type < 3 ? 3 + type : 9;
    const mesh = new T.InstancedMesh(geometry, this.v.materials.get(kind), capacity);
    mesh.count = 0;
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if (pool.mesh) {
      mesh.instanceMatrix.array.set(pool.mesh.instanceMatrix.array);
      style.array.set(pool.style.array);
      this.release(pool);
    }
    const batch = { mesh, style, kind, capacity };
    Object.assign(pool, batch);
    this.v.scene.add(mesh);
    this.v.onDrawBatchAdded?.(batch);
  }
  release(pool) {
    const { mesh } = pool;
    this.v.onDrawBatchRemoved?.(pool);
    mesh.removeFromParent();
    mesh.dispose();
    for (const name of Object.keys(mesh.geometry.attributes)) if (name !== 'vistaStyle') mesh.geometry.deleteAttribute(name);
    mesh.geometry.setIndex(null);
    mesh.geometry.dispose();
  }
  emit(b,n,ox,oy,oz,far) {
    const type = b.bank.type;
    let pool = this.pools.get(type);
    if (!pool) this.pools.set(type, pool = { count: 0, capacity: 0 });
    if (pool.count === pool.capacity) this.reserve(pool, type, Math.max(256, pool.capacity * 2));
    const slot = pool.count++, out = pool.mesh.instanceMatrix.array, src = b.mesh.instanceMatrix.array;
    const i = n * 16, j = slot * 16;
    for (let k=0;k<16;k++) out[j+k]=src[i+k];
    out[j+12]+=ox; out[j+13]+=oy; out[j+14]+=oz;
    const a=b.style.array;
    pool.style.setXYZ(slot,far?-a[n*3]:a[n*3],a[n*3+1],a[n*3+2]);
  }
  update(camera) {
    if (this.software) this.collect();
    const v=this.v;this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const dirty=this.rev!==v.revision || this.cover!==v.coverageVersion || this.nearVersion!==this.districtRev || !this.last.equals(this.vp) || v.expiring.size>0;
    if(!dirty) return;
    this.rev=v.revision;this.cover=v.coverageVersion;this.nearVersion=this.districtRev;this.last.copy(this.vp);
    if (this.software) { this.depth.fill(Infinity); this.nearDepth(camera.position); }
    for(const pool of this.pools.values()) pool.count=0;
    const eye=camera.position,jobs=this.jobs; jobs.length=0;
    for(const e of v.jobs.values()) {
      if(!e.region?.visible) continue;
      const j=e.job,x=j.worldX-v.origin.x,y=j.worldY-v.origin.y,z=j.worldZ-v.origin.z,h=j.step/2;
      if(this.hidden(x,y,z,h,h,h)) continue;
      e.sortKey=(x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2;jobs.push(e);
    }
    if (this.software) jobs.sort((a,b)=>a.sortKey-b.sortKey);
    let submitted=0,tested=0,occluded=0;
    for(const e of jobs) {
      const j=e.job,h=j.step/2,px=j.worldX-v.origin.x,py=j.worldY-v.origin.y,pz=j.worldZ-v.origin.z;
      if(this.hidden(px,py,pz,h,h,h)) continue;
      const seg=e.region.offset,ox=seg.x-v.origin.x,oy=seg.y-v.origin.y,oz=seg.z-v.origin.z;
      for(const [b,slots] of e.slots) {
        if(!b.mesh.visible) continue;
        const type=b.bank.type,a=b.mesh.instanceMatrix.array,c=b.center,half=b.half,far=j.lod===3;
        const occluders=this.software ? boxes(type,j.lod) : null;
        for(const n of slots) {
          const i=n*16,mx=a[i+12]+ox,my=a[i+13]+oy,mz=a[i+14]+oz;
          const x=mx+a[i]*c.x+a[i+4]*c.y+a[i+8]*c.z,y=my+a[i+1]*c.x+a[i+5]*c.y+a[i+9]*c.z,z=mz+a[i+2]*c.x+a[i+6]*c.y+a[i+10]*c.z;
          const hx=Math.abs(a[i])*half.x+Math.abs(a[i+4])*half.y+Math.abs(a[i+8])*half.z;
          const hy=Math.abs(a[i+1])*half.x+Math.abs(a[i+5])*half.y+Math.abs(a[i+9])*half.z;
          const hz=Math.abs(a[i+2])*half.x+Math.abs(a[i+6])*half.y+Math.abs(a[i+10])*half.z;
          tested++;if(this.hidden(x,y,z,hx,hy,hz)) {occluded++;continue;}
          const dx=Math.abs(x-eye.x),dy=Math.abs(y-eye.y),dz=Math.abs(z-eye.z);
          const dmin=Math.max(0,dx-hx)**2+Math.max(0,dy-hy)**2+Math.max(0,dz-hz)**2;
          const dmax=(dx+hx)**2+(dy+hy)**2+(dz+hz)**2;
          if(dmin>b.outer2 || dmax<b.inner2) continue;
          const minX=Math.floor((x-hx)/WIDTH),maxX=Math.floor((x+hx)/WIDTH),minY=Math.floor((y-hy-BAND_BOTTOM)/BAND_HEIGHT),maxY=Math.floor((y+hy-BAND_BOTTOM)/BAND_HEIGHT),minZ=Math.floor((z-hz)/WIDTH),maxZ=Math.floor((z+hz)/WIDTH);
          let partial=false,full=!far;
          if(!far) for(let k=minZ;k<=maxZ;k++)for(let row=minY;row<=maxY;row++)for(let col=minX;col<=maxX;col++) {
            const ready=col>=-8&&col<8&&row>=-8&&row<8&&k>=-8&&k<8&&v.coverage[col+8+16*(row+8)+256*(k+8)]!==0;
            partial||=ready;full&&=ready;
          }
          if(full) continue;
          this.emit(b,n,ox,oy,oz,far);submitted++;
          if(!occluders || partial || Number.isFinite(e.end) || v.time<e.start+.32 || (!far?dmax>573**2:dmin<640**2||dmax>1440**2)) continue;
          for(const p of occluders) {
            // Screen-area bound avoids rasterizing stock smaller than a depth cell.
            if(p.area*NX*NY < dmin*.3) break;
            // Source compounds use signed axis permutations. round() removes
            // the sine/cosine residue; rotated general primitives never occlude.
            if(type<3) continue;
            const X=mx+a[i]*p.x+a[i+4]*p.y+a[i+8]*p.z,Y=my+a[i+1]*p.x+a[i+5]*p.y+a[i+9]*p.z,Z=mz+a[i+2]*p.x+a[i+6]*p.y+a[i+10]*p.z;
            const ex=Math.abs(a[i])*p.w+Math.abs(a[i+4])*p.h+Math.abs(a[i+8])*p.d;
            const ey=Math.abs(a[i+1])*p.w+Math.abs(a[i+5])*p.h+Math.abs(a[i+9])*p.d;
            const ez=Math.abs(a[i+2])*p.w+Math.abs(a[i+6])*p.h+Math.abs(a[i+10])*p.d;
            if(Math.abs(X-eye.x)<ex && Math.abs(Y-eye.y)<ey && Math.abs(Z-eye.z)<ez) continue;
            this.stamp(X,Y,Z,ex,ey,ez);
          }
        }
      }
    }
    let calls=0;
    for (const { mesh, style, count } of this.pools.values()) {
      mesh.count = count;
      mesh.visible = count > 0;
      if (!count) continue;
      calls++;
      for (const attribute of [mesh.instanceMatrix, style]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    }
    this.stats={submitted,tested,occluded,calls};
  }
  dispose() {
    for (const pool of this.pools.values()) this.release(pool);
    this.pools.clear();this.occluders.clear();this.sampling.clear();
  }
}
