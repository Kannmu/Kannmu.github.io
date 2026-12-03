import {solveChunk} from './sdf-world.js';
import {waves} from './sdf-lattice.js';
let seed,w;
self.onmessage=({data})=>{try{
  if(seed!==data.seed){seed=data.seed;w=waves(seed);}
  const {p,id}=data, chunk=solveChunk(seed,w,...p,data.borders);
  self.postMessage({id,p,chunk},[chunk.buffer]);
}catch(e){self.postMessage({id:data.id,error:String(e.stack||e)});}};
