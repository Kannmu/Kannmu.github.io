import {createSolveObservation,solveChunk} from './sdf-world.js';
import {waves} from './sdf-lattice.js';
let seed,w;
self.onmessage=({data})=>{try{
  if(seed!==data.seed){seed=data.seed;w=waves(seed);}
  const {p,id}=data, observation=createSolveObservation();
  const start=performance.now();
  const chunk=solveChunk(seed,w,...p,data.borders,observation);
  const solveMs=performance.now()-start;
  self.postMessage({id,p,chunk,solveMs,observation},[chunk.buffer]);
}catch(e){self.postMessage({id:data.id,error:String(e.stack||e)});}};
