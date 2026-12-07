import { createPracticalPreprocessor } from './practical-preprocess.mjs';

let processors;
self.onmessage = async ({ data: { id, type, config, mode, blob } }) => {
  try {
    if (type === 'setup') {
      processors = new Map(config.modes.map(key => [key,createPracticalPreprocessor({...config,mode:key})]));
      self.postMessage({id,ok:true});
    } else {
      const details=await processors.get(mode)(blob,{details:true});
      self.postMessage({id,details},[details.rgb.buffer]);
    }
  } catch (error) { self.postMessage({id,error:String(error?.message??error)}); }
};
