import { gzipSync } from 'node:zlib';

// Try the predictors offline. The client pays for decoding only the chosen one.
export function writeColumns(magic,sections){
  const header=[magic,sections.length],parts=[];
  for(const [array,record] of sections){
    const src=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    let best=src,spec=1,size=gzipSync(src,{level:4}).length;
    function consider(data,layout){
      const n=gzipSync(data,{level:4}).length;
      if(n<size){best=data;spec=layout;size=n;}
    }
    function shuffle(bytes,stride,mode){
      const out=new Uint8Array(bytes.length),rows=out.length/stride;let at=0;
      for(let d=0;d<stride;d++){
        let prev=0;for(let r=0,j=d;r<rows;r++,j+=stride){const v=bytes[j];out[at++]=mode===2?v-prev:v;prev=v;}
      }
      consider(out,mode<<8|stride);
    }
    for(const stride of new Set([4,record]))for(const mode of [1,2])shuffle(src,stride,mode);
    const words=new Uint32Array(array.buffer,array.byteOffset,array.byteLength/4),delta=new Uint32Array(words.length);
    let prev=0;for(let i=0;i<words.length;i++){const d=words[i]-prev;delta[i]=(d<<1)^(d>>31);prev=words[i];}
    shuffle(new Uint8Array(delta.buffer),4,3);
    header.push(src.length,spec);parts.push(best);
  }
  return [Uint32Array.from(header),...parts];
}
