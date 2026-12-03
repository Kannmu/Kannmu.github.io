// Every section is an exact word stream. The bake picks its byte-lane predictor;
// gzip remains the external transport, including on browsers with no extra codecs.
export const invalid=()=>{throw Error('Invalid Strata Courts packed geometry');};
export function readColumns(buffer,magic,count){
  if(buffer.byteLength<4*(2+count*2)||buffer.byteLength%4)invalid();
  const header=new Uint32Array(buffer,0,2+count*2),src=new Uint8Array(buffer);
  if(header[0]!==magic||header[1]!==count||src.length>128*1024*1024)invalid();
  const out=[];let off=header.byteLength;
  for(let i=0;i<count;i++){
    const bytes=header[2+2*i],spec=header[3+2*i],stride=spec&255,mode=spec>>>8;
    if(!stride||stride>64||bytes%4||bytes%stride||bytes>src.length-off||mode>3||(mode===3&&stride!==4))invalid();
    if(!mode){out.push(new Uint32Array(buffer,off,bytes/4));off+=bytes;continue;}
    const words=new Uint32Array(bytes/4),dst=new Uint8Array(words.buffer),rows=bytes/stride;
    for(let d=0;d<stride;d++){
      let prev=0;
      if(mode===2){for(let r=0,j=d;r<rows;r++,j+=stride){prev=(prev+src[off++])&255;dst[j]=prev;}}
      else {for(let r=0,j=d;r<rows;r++,j+=stride)dst[j]=src[off++];}
    }
    if(mode===3){let prev=0;for(let j=0;j<words.length;j++){const v=words[j];words[j]=prev=(prev+(v>>>1^-(v&1)))>>>0;}}
    out.push(words);
  }
  if(off!==src.length)invalid();return out;
}
