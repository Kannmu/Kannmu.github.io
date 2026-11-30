// ZIP with stored entries: JPEGs and PNGs are already compressed. CRC and names use ZIP32.
const crcTable = Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const encoder = new TextEncoder();
function header(size, fields){
  const bytes=new Uint8Array(size),v=new DataView(bytes.buffer);
  for(const [offset,value,width] of fields)width===4?v.setUint32(offset,value,true):v.setUint16(offset,value,true);
  return bytes;
}
export async function zipStored(entries, maxBytes=256*1024*1024){
  const parts=[],central=[],seen=new Set();let position=0,centralBytes=0;
  for await(const {name,blob} of entries){
    if(!name||/[\\/\x00-\x1f]/.test(name)||name==='.'||name==='..'||seen.has(name))throw Error('Invalid ZIP filename');
    const label=encoder.encode(name);
    if(label.length>65535||seen.size>=65535||position+centralBytes+blob.size+2*label.length+98>Math.min(maxBytes,0xffffffff))throw Error('zip-limit');
    seen.add(name);
    const data=new Uint8Array(await blob.arrayBuffer());let crc=0xffffffff;
    for(const v of data)crc=(crc>>>8)^crcTable[(crc^v)&255];crc=(crc^0xffffffff)>>>0;
    const len=data.length, n=label.length;
    const local=header(30,[[0,0x04034b50,4],[4,20],[6,2048],[12,33],[14,crc,4],[18,len,4],[22,len,4],[26,n]]);
    const item=header(46,[[0,0x02014b50,4],[4,20],[6,20],[8,2048],[14,33],[16,crc,4],[20,len,4],[24,len,4],[28,n],[42,position,4]]);
    parts.push(local,label,blob);central.push(item,label);position+=30+n+len;centralBytes+=46+n;
  }
  const end=header(22,[[0,0x06054b50,4],[8,seen.size],[10,seen.size],[12,centralBytes,4],[16,position,4]]);
  return new Blob([...parts,...central,end],{type:'application/zip'});
}
