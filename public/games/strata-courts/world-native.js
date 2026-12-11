import { courtPage } from './court-world.js';
export { courtPage as generateDistrictSteps };
export function generateDistrict(...args){
  const pages=courtPage(...args);
  for(let r=pages.next();;r=pages.next())if(r.done)return r.value;
}
