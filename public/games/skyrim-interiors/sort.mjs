// Decode into a tightly packed RGBA32UI texture and a CPU-only culling buffer.
let wasm,points,boxes,indices,keys,output,hist,camera,pages,src,dst;
// Report rejected WebAssembly and decode jobs to the same UI as network failures.
self.onmessage=({data})=>processJob(data).catch(e=>postMessage({error:String(e)}));
async function processJob(d){
    if(d.wasm){
        wasm=(await WebAssembly.instantiate(d.wasm)).instance.exports;
        const {allocate}=wasm,n=d.n;
        pages=new Uint8Array(Math.ceil(n/2048));
        points=allocate(n*4);
        boxes=allocate(4*Math.ceil(n/128));
        indices=allocate(n);
        keys=allocate(n);
        output=allocate(n);
        hist=allocate(65536);
        camera=allocate(22);
        src=allocate(2*1024*1024);
        dst=allocate(17*524288/4);

        postMessage({ready:true});
    }else if(d.bytes){
        const {bytes,side}=d;
        const n=side?4194304:d.spec.count;
        const size=side?n:n*17;
        if(bytes.byteLength>8388608||size>8912896)throw Error('Invalid scene data');
        new Uint8Array(wasm.memory.buffer,src,bytes.byteLength).set(new Uint8Array(bytes));
        if(!wasm.unpack(src,bytes.byteLength,dst,size,side))throw Error('Incomplete scene data');
        const a=new Uint8Array(wasm.memory.buffer,dst,size);
        if(side){
            const row=new Uint8Array(n);
            for(let j=0;j<n;j+=side){
                const b=Math.floor(j/(4096*side))*4096*side,off=j-b;
                const at=b+(off%(side*side))/side*4096+Math.floor(off/(side*side))*side;
                for(let k=0;k<side;k++)row[at+k]=a[j+k];
            }
            postMessage({row},[row.buffer]);
            return;
        }
        for(let j=0;j<n;j++){
            a[j+10*n]+=a[j+9*n];a[j+11*n]+=a[j+9*n];
            a[j+13*n]+=a[j+14*n];a[j+15*n]+=a[j+14*n];
        }
        const {lo,step}=d.spec;
        const pos=new Float32Array(wasm.memory.buffer,points+16*d.offset,4*n);
        const packed=new Uint8Array(Math.ceil(n/2048)*2048*16);
        const scale=Array.from({length:64},(_,i)=>3.4*Math.exp(i/7.5-8.8));
        let [x,y,z]=d.origin;
        const m=n;
        for(let j=0;j<n;j++){
            x=(x+a[j]+256*a[j+m])&65535;
            y=(y+a[j+2*m]+256*a[j+3*m])&65535;
            z=(z+a[j+4*m]+256*a[j+5*m])&65535;
            const l=j*16,t=j*4;
            pos[t]=lo[0]+step[0]*x;pos[t+1]=lo[1]+step[1]*y;pos[t+2]=lo[2]+step[2]*z;
            pos[t+3]=scale[Math.max(a[j+9*m],a[j+10*m],a[j+11*m])];
            packed[l]=x;packed[l+1]=x>>8;packed[l+2]=y;packed[l+3]=y>>8;
            packed[l+4]=z;packed[l+5]=z>>8;
            for(let k=6;k<16;k++) packed[l+k]=a[j+k*m];
            const sh=a[j+16*m];
            for(let k=0;k<4;k++) packed[l+9+k]|=((sh>>(2*k))&3)<<6;
        }
        wasm.bounds(points+16*d.offset,n,boxes+16*(d.offset/128));
        postMessage({packed,origin:[x,y,z]},[packed.buffer]);
    }else{
        new Float32Array(wasm.memory.buffer,camera,22).set(d.view);
        const n=wasm.sort(points,boxes,d.start,d.end,camera,indices,keys,output,hist);
        const order=d.spare?.byteLength>=n*4?new Uint32Array(d.spare,0,n):new Uint32Array(Math.ceil(n/65536)*65536).subarray(0,n);
        order.set(new Uint32Array(wasm.memory.buffer,output,n));
        pages.fill(0);
        for(let i=0;i<n;i++)pages[order[i]>>>11]=1;
        postMessage({order,pages,id:d.id},[order.buffer]);
    }
}
