// Preserve the protobuf graph verbatim except for large FP16 TensorProto raw_data fields.
// Store the graph with holes, followed by groups of 128 signed weights and FP32 scales.
// Node 22 does not have DataView.getFloat16 yet.
function fp16(view,offset) {
  const n=view.getUint16(offset,true), exp=(n>>>10)&31, frac=n&1023;
  return (n&32768?-1:1)*(exp?(1024+frac)*2**(exp-25):frac*2**-24);
}
function* fields(bytes, [start, end]) {
  let p = start;
  function int() {
    let n=0, factor=1;
    while (p<end) {
      const b=bytes[p++]; n+=(b&127)*factor;
      if (!(b&128)) return n;
      factor*=128;
    }
    throw Error('Invalid protobuf');
  }
  while (p<end) {
    const tag=int(), key=tag>>>3;
    switch(tag&7) {
      case 0: yield [key,int()]; break;
      case 1: p+=8; break;
      case 5: p+=4; break;
      case 2: { const len=int(); yield [key,[p,p+len]]; p+=len; break; }
      default: throw Error('Invalid wire type');
    }
  }
}

export function quantize(data) {
  const bytes=Buffer.from(data), graph=[...fields(bytes,[0,bytes.length])].find(([k])=>k===7)[1];
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length), runs=[], parts=[];
  for (const [k,range] of fields(bytes,graph)) {
    if (k!==5) continue;
    const tensor=new Map(fields(bytes,range));
    if (tensor.get(2)!==10 || !tensor.has(9)) continue;
    const [start,end]=tensor.get(9);
    if(end-start<512) continue;
    runs.push([start,end]);
    for(let p=start;p<end;p+=256) {
      const n=Math.min(128,(end-p)/2), group=Buffer.alloc(n+4);
      let peak=0;
      for(let j=0;j<n;j++) peak=Math.max(peak,Math.abs(fp16(view,p+j*2)));
      const scale=peak/127 || 1;
      group.writeFloatLE(scale);
      for(let j=0;j<n;j++) group.writeInt8(Math.round(fp16(view,p+j*2)/scale),4+j);
      parts.push(group);
    }
    bytes.fill(0,start,end);
  }
  if (!runs.length) throw Error('Missing motion tensors');
  return {bytes:Buffer.concat([bytes,...parts]),size:bytes.length,runs};
}
