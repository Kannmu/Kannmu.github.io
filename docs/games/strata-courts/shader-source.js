// Development loads the same ordered library that the release compiler embeds.
// A detached capture can request another GPUDevice without re-fetching WGSL.
const libraries=new Map();
export function shaderSource(base){
  const key=new URL('.',base).href+base.search;
  if(!libraries.has(key)){
    const source=Promise.all(['scene','light','frame'].map(async name=>{
      const url=new URL(`sdf-${name}.wgsl${base.search}`,base),response=await fetch(url);
      if(!response.ok)throw Error(`${url.pathname}: HTTP ${response.status}`);
      return response.text();
    })).then(parts=>parts.join('\n')).catch(e=>{libraries.delete(key);throw e;});
    libraries.set(key,source);
  }
  return libraries.get(key);
}
