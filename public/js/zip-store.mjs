// ZIP with stored entries: JPEGs and PNGs are already compressed. CRC and names use ZIP32.
const crcTable = Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const encoder = new TextEncoder();
export function zipCrc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}
function header(size, fields){
  const bytes=new Uint8Array(size),v=new DataView(bytes.buffer);
  for(const [offset,value,width] of fields)width===4?v.setUint32(offset,value,true):v.setUint16(offset,value,true);
  return bytes;
}
export async function zipStored(entries, maxBytes=256*1024*1024){
  if(!Number.isSafeInteger(maxBytes)||maxBytes<22)throw Error('zip-limit');
  const parts=[],central=[],seen=new Set();let position=0,centralBytes=0;
  for await(const {name,blob} of entries){
    if(typeof name!=='string'||!name||/[\\/:\x00-\x1f\x7f]/.test(name)||/[\ud800-\udfff]/u.test(name)||name==='.'||name==='..'||seen.has(name))throw Error('Invalid ZIP filename');
    const label=encoder.encode(name);
    if(label.length>65535||seen.size>=65534||position+centralBytes+blob.size+2*label.length+98>Math.min(maxBytes,0xfffffffe))throw Error('zip-limit');
    seen.add(name);
    const data=new Uint8Array(await blob.arrayBuffer()),crc=zipCrc32(data);
    const len=data.length, n=label.length;
    const local=header(30,[[0,0x04034b50,4],[4,20],[6,2048],[12,33],[14,crc,4],[18,len,4],[22,len,4],[26,n]]);
    const item=header(46,[[0,0x02014b50,4],[4,20],[6,20],[8,2048],[14,33],[16,crc,4],[20,len,4],[24,len,4],[28,n],[42,position,4]]);
    parts.push(local,label,blob);central.push(item,label);position+=30+n+len;centralBytes+=46+n;
  }
  const end=header(22,[[0,0x06054b50,4],[8,seen.size],[10,seen.size],[12,centralBytes,4],[16,position,4]]);
  return new Blob([...parts,...central,end],{type:'application/zip'});
}
