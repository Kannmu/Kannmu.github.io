// Source entry for unbundled diagnostics. The production compiler embeds the
// identical WGSL tokens so startup never waits for a second network round.
export async function shaderSource(base) {
  const parts=await Promise.all(['scene','light','frame'].map(async name=>{
    const url=new URL(`sdf-${name}.wgsl${base.search}`,base), response=await fetch(url);
    if(!response.ok) throw Error(`${url.pathname}: HTTP ${response.status}`);
    return response.text();
  }));
  return parts.join('\n');
}
