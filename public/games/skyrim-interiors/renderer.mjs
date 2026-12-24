import {vertex,fragment} from './shade.mjs';
const version=new URL(import.meta.url).search;
export const asset=path=>new URL(path+version,import.meta.url);
async function resource(path,signal){
    const r=await fetch(asset(path),{signal,cache:version?'force-cache':'default'});
    if(!r.ok)throw Error(path+' '+r.status);
    return r;
}
export async function renderer(canvas,name,signal,onError){
    const file=path=>resource(name+'/'+path,signal);
    const binary=path=>file(path+'.bin').then(r=>r.arrayBuffer());
    const gl=canvas.getContext('webgl2',{alpha:true,powerPreference:'high-performance',antialias:false,depth:false,premultipliedAlpha:true});
    if(!gl)throw Error('WebGL2');
    const program=gl.createProgram();
    const textures=new Set();
    const order=gl.createBuffer();
    const worker=new Worker(asset('sort.mjs'),{type:'module'});
    worker.onerror=e=>{if(!signal.aborted)onError(Error(e.message))};
    let resolve,reject;
    signal.addEventListener('abort',()=>{
        worker.terminate();
        reject?.(signal.reason);
        gl.deleteBuffer(order);
        for(const texture of textures)gl.deleteTexture(texture);
        gl.useProgram(null);
        gl.deleteProgram(program);
    },{once:true});
    const downloads=Promise.all([
        binary('preview0'),file('metadata.json').then(r=>r.json()),file('collision.glb').then(r=>r.arrayBuffer()),
        resource('order.wasm',signal).then(r=>r.arrayBuffer()),binary('light')
    ]);
    downloads.catch(()=>{}); // A compile failure can precede the download rejection.
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
        const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(program,s);gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniforms=new Map();
    function loc(name){
        if(!uniforms.has(name))uniforms.set(name,gl.getUniformLocation(program,name));
        return uniforms.get(name);
    }
    const [preview,layout,buffer,wasm,light]=await downloads;
    signal.throwIfAborted();
    const specs=[layout.preview,layout.detail];
    const base=Math.ceil(layout.preview.count/2048)*2048,n=base+layout.detail.count;
    function texture(name,unit,format,w,h,filter=gl.NEAREST){
        gl.activeTexture(gl.TEXTURE0+unit);
        const tex=gl.createTexture();textures.add(tex);gl.bindTexture(gl.TEXTURE_2D,tex);
        gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
        for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,filter);
        gl.uniform1i(loc(name),unit);
        return tex;
    }
    if(gl.getParameter(gl.MAX_TEXTURE_SIZE)<7168)throw Error('WebGL2');
    texture('light',1,gl.RGB16F,3,256);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,3,256,gl.RGB,gl.HALF_FLOAT,new Uint16Array(light));
    let atlas=texture('atlas',2,gl.R8,1,1,gl.LINEAR);
    const total=Math.ceil(n/2048);
    const map=new Uint16Array(total);
    let data=new Uint32Array(base*4);
    map.fill(65535);
    texture('pages',3,gl.R16UI,total,1);
    let capacity=base/2048,cloud=texture('cloud',0,gl.RGBA32UI,2048,capacity);
    let owners=new Int32Array(capacity).fill(-1),cursor=0;
    // Each slot covers one 2048-splat Morton page. Never evict an active page.
    function resident(active){
        const needed=active.reduce((a,b)=>a+b,0);
        if(needed>capacity){
            gl.deleteTexture(cloud);textures.delete(cloud);
            capacity=Math.min(total,Math.ceil(needed/256)*256);
            cloud=texture('cloud',0,gl.RGBA32UI,2048,capacity);
            map.fill(65535); owners=new Int32Array(capacity).fill(-1);cursor=0;
        }
        gl.activeTexture(gl.TEXTURE0);
        let changed=false;
        for(let i=0;i<total;i++){
            if(!active[i]||map[i]!==65535)continue;
            while(owners[cursor]>=0&&active[owners[cursor]])cursor=(cursor+1)%capacity;
            if(owners[cursor]>=0)map[owners[cursor]]=65535;
            owners[cursor]=i;map[i]=cursor;
            gl.texSubImage2D(gl.TEXTURE_2D,0,0,cursor,2048,1,gl.RGBA_INTEGER,gl.UNSIGNED_INT,data,i*8192);
            cursor=(cursor+1)%capacity;changed=true;
        }
        if(changed){
            gl.activeTexture(gl.TEXTURE3);
            gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,total,1,gl.RED_INTEGER,gl.UNSIGNED_SHORT,map);
        }
    }
    gl.uniform3fv(loc('lo[0]'),specs.flatMap(s=>s.lo));
    gl.uniform3fv(loc('stepSize[0]'),specs.flatMap(s=>s.step));
    gl.uniform1ui(loc('base'),base);
    gl.bindBuffer(gl.ARRAY_BUFFER,order);
    let allocated=base;
    gl.bufferData(gl.ARRAY_BUFFER,allocated*4,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribIPointer(0,1,gl.UNSIGNED_INT,0,0);gl.vertexAttribDivisor(0,1);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DITHER);
    let spare;
    let changedOrder=false,busy=false,loaded=false,mix=0,target=0,sorted='',pending='',count=0;
    const call=(data,transfer=[])=>new Promise((ok,no)=>{
        signal.throwIfAborted();
        resolve=ok;reject=no;worker.postMessage(data,transfer);
    });
    worker.onmessage=({data:d})=>{
        if(signal.aborted)return;
        if(d.error){reject(Error(d.error));return;}
        if(!d.order){resolve(d);return;}
        count=d.order.length;
        resident(d.pages);
        if(count>allocated){
            allocated=Math.ceil(count/262144)*262144;
            gl.bufferData(gl.ARRAY_BUFFER,allocated*4,gl.DYNAMIC_DRAW);
        }
        gl.bufferSubData(gl.ARRAY_BUFFER,0,d.order);
        spare=d.order.buffer;
        sorted=d.id;busy=false;changedOrder=true;
    };
    await call({wasm,n,base},[wasm]);
    async function upload(bytes,level,i=0,origin=[0,0,0]){
        const offset=(level?base:0)+i*524288;
        const spec={...specs[level],count:Math.min(524288,specs[level].count-i*524288)};
        const result=await call({bytes,offset,spec,origin},[bytes]);
        data.set(new Uint32Array(result.packed.buffer),offset*4);
        return result.origin;
    }
    await upload(preview,0);
    let streaming=false;
    async function stream(){
        if(streaming)return;
        streaming=true;
        const full=new Uint32Array(total*8192);
        full.set(data);data=full;
        // Limit the number of requests and decode one plane group at a time.
        const files=[...Array.from({length:layout.detail.pieces},(_,i)=>'detail'+i),
                     ...Array.from({length:layout.tiles},(_,i)=>'tile'+i)];
        const fetchPart=path=>binary(path).catch(error=>({error}));
        const queue=files.slice(0,3).map(fetchPart);
        let origin;
        for(let i=0;i<files.length;i++){
            const bytes=await queue.shift();
            signal.throwIfAborted();
            if(bytes.error)throw bytes.error;
            if(i+3<files.length)queue.push(fetchPart(files[i+3]));
            const tile=i-layout.detail.pieces;
            if(tile<0){
                origin=await upload(bytes,1,i,origin);
                continue;
            }
            const {row}=await call({bytes,side:tile<5?8:4},[bytes]);
            gl.activeTexture(gl.TEXTURE2);
            if(tile===0){
                gl.deleteTexture(atlas);textures.delete(atlas);
                atlas=texture('atlas',2,gl.R8,4096,7168,gl.LINEAR);
            }
            gl.texSubImage2D(gl.TEXTURE_2D,0,0,tile*1024,4096,1024,gl.RED,gl.UNSIGNED_BYTE,row);
        }
        loaded=true;target=1;
    }
    function draw(cam){
        const {eye,matrix,hfov,orbit,travel,hub,radius,opening,softness,brightness}=cam;
        const {width,height}=canvas;
        gl.viewport(0,0,width,height);
        const tan=Math.tan(hfov*.5);
        // Reject only fully transparent pages, leaving a margin for a moving camera.
        const normal=radius.map((r,i)=>-matrix[6+i]/r);
        const plane=normal.map((v,i)=>v/radius[i]/Math.hypot(...normal));
        const norm=Math.hypot(...plane);
        const limit=(opening+.21*softness+.075+plane.reduce((sum,v,i)=>sum+v*(hub[i]-eye[i]),0))/norm;
        const near=orbit<=.65&&travel>.24?travel-Math.max(.12,travel*.14)*softness-.35:0;
        const view=[...eye,...matrix,tan*1.065,tan*1.102*height/width,
            ...plane.map(v=>orbit>=.94?v/norm:0),orbit>=.94?limit:0,0,Math.min(2048,65535/(travel+radius[2]*2)),near,Number(orbit>=.94)];
        const start=mix===1?base:0,end=target?n:layout.preview.count;
        pending=[...view,start,end].join(',');
        if(!busy&&pending!==sorted){
            busy=true;
            worker.postMessage({id:pending,view,start,end,spare},spare?[spare]:[]);
            spare=null;
        }
        if(target&&mix<1&&sorted.endsWith(',0,'+n))mix=Math.min(1,mix+1/40);
        gl.uniform3fv(loc('eye'),eye);
        gl.uniformMatrix3fv(loc('view'),false,[matrix[0],matrix[3],matrix[6],matrix[1],matrix[4],matrix[7],matrix[2],matrix[5],matrix[8]]);
        gl.uniform2f(loc('halfSize'),width/2,height/2);
        gl.uniform1f(loc('focal'),width*.5/tan);
        gl.uniform3fv(loc('hub'),hub);gl.uniform3fv(loc('radius'),radius);
        gl.uniform1f(loc('opening'),opening);gl.uniform1f(loc('softness'),softness);
        gl.uniform1f(loc('travel'),travel);gl.uniform1f(loc('orbit'),orbit);
        gl.uniform1f(loc('brightness'),brightness);gl.uniform1f(loc('fade'),mix*mix*(3-2*mix));
        changedOrder=false;gl.clear(gl.COLOR_BUFFER_BIT);
        if(count)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
    }
    return {layout,buffer,stream,draw,
        get detailed(){return loaded&&mix===1},get ready(){return count>0},
        get stable(){return !changedOrder&&sorted===pending&&!busy&&mix===target&&(!mix||sorted.endsWith(','+base+','+n))}};
}
