// The worker already scans each solved tile. Share this compact packet with the
// renderer instead of rebuilding mesh visibility/connectivity on the main thread.
const occupied=new Uint16Array(512);
export function summarizeDistrict(tiles){
  let count=0,octants=0;
  for(let i=0;i<512;i++)if((tiles[i]&255)>1){occupied[count++]=i;octants|=1<<((i>>2&1)+(i>>4&2)+(i>>6&4));}
  return {indices:occupied.slice(0,count),octants};
}
