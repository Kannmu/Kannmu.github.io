// Four-way set associative SHARC. The index includes the 4 m cell, its
// 0.5 m subcell, and one of six surface-normal bins. Radiance is shared in
// absolute world coordinates, including between disoccluded and offscreen hits.
struct CacheEntry { key:atomic<u32>, radiance:atomic<u32>, stamp:atomic<u32> }
@group(0) @binding(14) var<storage,read_write> cache:array<CacheEntry>;
fn packRadiance(value:f32)->u32 {return pack2x16float(vec2f(clamp(value,0.,64.),0));}
fn unpackRadiance(word:u32)->f32 {return unpack2x16float(word).x;}
fn cacheKey(p:vec3f,n:vec3f)->u32 {
  let fine=vec3i(floor(p*2.)); let cell=bitcast<vec3u>((fine>>vec3u(3))+u.origin.xyz*8);
  let a=abs(n); let axis=select(select(2u,1u,a.y>=a.z),0u,a.x>=max(a.y,a.z));
  let sub=vec3u(fine&vec3i(7)); let detail=sub.x|(sub.y<<3)|(sub.z<<6)|((axis*2u+u32(n[axis]<0.))<<9);
  return hash32(hash32(cell.x)^hash32(cell.y+113u)^hash32(cell.z+299u)^hash32(detail))|1u;
}
fn cacheBase(key:u32)->u32 {return (hash32(key)&(arrayLength(&cache)/4u-1u))*4u;}
fn cacheRead(p:vec3f,n:vec3f)->f32 {
  let key=cacheKey(p,n);let start=cacheBase(key);
  for(var i=0u;i<4u;i++){ let j=start+i;
    if atomicLoad(&cache[j].key)==key {return unpackRadiance(atomicLoad(&cache[j].radiance));}
  }
  return -1.;
}
fn cacheStore(p:vec3f,n:vec3f,radiance:f32){
  let key=cacheKey(p,n); let start=cacheBase(key); let now=u.tick.x+1u;
  for(var i=0u;i<4u;i++){let j=start+i; var owner=atomicLoad(&cache[j].key);
    if owner==0u {let claim=atomicCompareExchangeWeak(&cache[j].key,0u,key);owner=select(claim.old_value,key,claim.exchanged);}
    if owner==key {
      let then=atomicMax(&cache[j].stamp,now);
      if then!=now {
        var value=radiance;
        if then>0u {value=mix(value,unpackRadiance(atomicLoad(&cache[j].radiance)),.78);}
        atomicStore(&cache[j].radiance,packRadiance(value));
      }
      return;
    }
  }
}
@compute @workgroup_size(64) fn retireCache(@builtin(global_invocation_id) id:vec3u) {
  let j=id.x*64u+(u.tick.x&63u); if j>=arrayLength(&cache){return;}
  if u.tick.x+1u-atomicLoad(&cache[j].stamp)>96u {
    atomicStore(&cache[j].key,0u);atomicStore(&cache[j].stamp,0u);
  }
}
// Each reservoir represents M cosine-domain directional proposals. Weight sum
// and multiplicity travel with the selected radiance/direction and ray distance.
struct Reservoir { direction:u32, radiance:u32, sumM:u32, distance:f32 }
@group(0) @binding(15) var<storage,read> previousR:array<Reservoir>;
@group(0) @binding(16) var<storage,read_write> currentR:array<Reservoir>;
fn rIndex(q:vec2i)->u32 {return u32(q.x)+u32(q.y)*textureDimensions(guide).x;}
fn reuseR(r:ptr<function,Reservoir>,old:Reservoir,other:vec3f,p:vec3f,n:vec3f,otherN:vec3f,xi:f32){
  let stats=unpack2x16float(old.sumM); if stats.y<1. || stats.x<=0.{return;}
  let fromDir=octDecode(unpack2x16snorm(old.direction));var dir=fromDir;var distance=old.distance;
  var jacobian=1.;
  if distance>0. {
    let d=other+fromDir*distance-p; let dsq=dot(d,d); if dsq<.015{return;}
    dir=d*inverseSqrt(dsq); jacobian=clamp(distance*distance/dsq,.25,4.);distance=sqrt(dsq);
  }
  let cosHere=dot(n,dir); if cosHere<=.01{return;}
  let m=min(stats.y,6.); let w=stats.x*m/stats.y*jacobian*min(3.,cosHere/max(.08,dot(otherN,fromDir)));
  let cur=unpack2x16float((*r).sumM); let total=min(60000.,cur.x+w);
  if xi*total<w {(*r).direction=pack2x16snorm(octEncode(dir));(*r).distance=distance;(*r).radiance=old.radiance;}
  (*r).sumM=pack2x16float(vec2f(total,cur.y+m));
}
