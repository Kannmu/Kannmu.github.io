import {navmesh} from '../shared/navmesh.mjs';

// The Recast exporter emits a single indexed primitive in world coordinates.
export function walkSurface(buffer,meta) {
  const header=new DataView(buffer);
  const size=header.getUint32(12,true);
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)));
  const [mesh]=json.meshes[0].primitives;
  function read(index,dim) {
    const a=json.accessors[index], view=json.bufferViews[a.bufferView];
    const Type={5126:Float32Array,5125:Uint32Array,5123:Uint16Array}[a.componentType];
    return new Type(buffer,28+size+(view.byteOffset||0)+(a.byteOffset||0),a.count*dim);
  }
  const surface=navmesh(read(mesh.attributes.POSITION,3),read(mesh.indices,1),meta.maxClimb);
  if(surface.triangles.length!==meta.triangles)throw Error('Navigation mesh mismatch');
  const [x,y,z]=meta.spawn;
  const foot=surface.locate(x[3],y[3]-meta.eyeHeight,z[3]);
  return {surface,foot,jump:jumpMotion(foot),yaw:Math.atan2(x[2],z[2]),pitch:-Math.asin(y[2])};
}

// Horizontal movement always uses the connected navigation floor, even in flight.
export function jumpMotion(foot) {
  let y=foot.y, speed=0, airborne=false;
  return {
    get y(){return y;},
    launch(){
      if(airborne)return;
      airborne=true;
      speed=3.75;
      y=Math.max(y,foot.y);
    },
    advance(dt){
      const before=y;
      if(airborne){
        y+=(speed-6*dt)*dt;
        speed-=12*dt;
        if(y<=foot.y){y=foot.y;airborne=false;}
      }else{
        y+=(foot.y-y)*(1-Math.exp(-25*dt));
        if(Math.abs(y-foot.y)<.0001)y=foot.y;
      }
      return before!==y;
    }
  };
}
