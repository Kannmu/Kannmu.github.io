const photoTypesByExtension = new Map([
  ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['png', 'image/png'], ['webp', 'image/webp'],
  ['heic', 'image/heic'], ['heif', 'image/heif'], ['avif', 'image/avif'], ['gif', 'image/gif'],
  ['tif', 'image/tiff'], ['tiff', 'image/tiff'], ['bmp', 'image/bmp'], ['svg', 'image/svg+xml'],
]);

/** Recover photo types omitted by a file provider. The image decoder still validates the content.
 * @param {File} file
 * @returns {File | null}
 */
export function normalizePhotoFile(file) {
  if (file.type.startsWith('image/')) return file;
  if (file.type && file.type !== 'application/octet-stream') return null;
  const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase();
  const type = extension && photoTypesByExtension.get(extension);
  return type ? new File([file], file.name, { type, lastModified: file.lastModified }) : null;
}

// Read size before a full decode. Raw dimensions are used only for the memory guard;
// the browser applies EXIF orientation before we measure or crop the actual image.
const MAX_PIXELS=50_000_000, MAX_SIDE=16384;
function bounded(w,h){if(!w||!h||w*h>MAX_PIXELS||Math.max(w,h)>MAX_SIDE)throw Error('size');}
export async function checkPhoto(blob){
  if(blob.size>32*1024*1024)throw Error('size');
  const v=new DataView(await blob.slice(0,1024*1024).arrayBuffer()),n=v.byteLength;
  if(n>=24&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&v.getUint32(12)===0x49484452){bounded(v.getUint32(16),v.getUint32(20));return;}
  if(n>=30&&v.getUint32(0)===0x52494646&&v.getUint32(8)===0x57454250){
    const tag=v.getUint32(12),u24=i=>v.getUint16(i,true)+65536*v.getUint8(i+2);
    if(tag===0x56503858){if(v.getUint8(20)&2)throw Error('animated');bounded(u24(24)+1,u24(27)+1);return;}
    if(tag===0x56503820){bounded(v.getUint16(26,true)&16383,v.getUint16(28,true)&16383);return;}
    if(tag===0x5650384c&&v.getUint8(20)===0x2f){const bits=v.getUint32(21,true);bounded((bits&16383)+1,((bits>>>14)&16383)+1);return;}
  }
  if(n>=4&&v.getUint16(0)===0xffd8){
    for(let p=2;p+4<=n;){
      if(v.getUint8(p++)!==255)break;
      while(p<n&&v.getUint8(p)===255)p++;
      if(p+3>n)break;
      const m=v.getUint8(p++),len=v.getUint16(p);
      if(m===0xda||m===0xd9||len<2||p+len>n)break;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)&&len>=7){bounded(v.getUint16(p+5),v.getUint16(p+3));return;}
      p+=len;
    }
  }
  throw Error('type');
}
export async function withPhoto(blob, callback){
  await checkPhoto(blob);
  const img=new Image(),url=URL.createObjectURL(blob);img.decoding='async';
  try{img.src=url;await img.decode();bounded(img.naturalWidth,img.naturalHeight);return await callback(img);}
  finally{img.removeAttribute('src');URL.revokeObjectURL(url);}
}
export function canvasOf(w,h){const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas;}
export function encodeCanvas(canvas,type,quality=.94){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('encode')),type,quality));}
export async function cropPhoto(blob,rect,type='image/jpeg'){
  return withPhoto(blob,async img=>{
    const {x,y,width:w,height:h}=rect;
    if(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<1||h<1||x+w>img.naturalWidth||y+h>img.naturalHeight)throw Error('crop');
    const canvas=canvasOf(w,h);
    try{const ctx=canvas.getContext('2d');if(type==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);}ctx.drawImage(img,x,y,w,h,0,0,w,h);return await encodeCanvas(canvas,type);}
    finally{canvas.width=canvas.height=1;}
  });
}
