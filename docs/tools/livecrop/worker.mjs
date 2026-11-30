import {infer} from './engine.mjs';
self.onmessage=async({data:{pixels,w,h,ratio}})=>{
  try{self.postMessage({result:await infer(pixels,w,h,ratio)});}
  catch{self.postMessage({error:'model'});}
};
