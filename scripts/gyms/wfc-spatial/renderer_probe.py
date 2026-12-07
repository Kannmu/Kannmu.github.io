"""GPU regression probe; call check_renderer(page) on the static runner's origin."""


def check_renderer(page):
    report = page.evaluate("""async () => {
      const {Renderer}=await import(new URL('./core/renderer.js',location.href));
      const canvas=document.createElement('canvas');
      canvas.style.cssText='position:fixed;left:0;top:0;width:180px;height:120px;visibility:hidden;pointer-events:none;border:0;padding:0';
      document.body.append(canvas);
      const hidden=new OffscreenCanvas(17,11);
      // Record the *actual* WebGL allocations and shadow draws, not renderer flags.
      function meter(canvas){
        const get=canvas.getContext.bind(canvas), record={atlas:[],shadowDraws:0};
        canvas.getContext=(...args)=>{
          const gl=get(...args);
          if(gl && !record.gl){
            record.gl=gl;
            const storage=gl.texStorage2D.bind(gl),draw=gl.drawElements.bind(gl);
            let viewport=[];
            const vp=gl.viewport.bind(gl);
            gl.viewport=(...a)=>{viewport=a;return vp(...a);};
            gl.texStorage2D=(t,l,f,w,h)=>{
              if(f===gl.DEPTH_COMPONENT24)record.atlas=[w,h];
              return storage(t,l,f,w,h);
            };
            gl.drawElements=(...a)=>{
              if(viewport[2]===record.atlas[0]&&viewport[3]===record.atlas[1])record.shadowDraws++;
              return draw(...a);
            };
          }
          return gl;
        };
        return record;
      }
      const headless=meter(hidden),display=meter(canvas);
      const quad=(p,n,m,s)=>({mesh:{
        positions:new Float32Array(p.flat()), normals:new Float32Array([n,n,n,n].flat()),
        ao:new Float32Array(4).fill(1), materials:new Uint8Array(4).fill(m),
        semantics:new Uint8Array(4).fill(s), indices:new Uint32Array([0,1,2,0,2,3])}});
      const wall=quad([[-3,0,-5],[3,0,-5],[3,4,-5],[-3,4,-5]],[0,0,1],0,2);
      const pose={x:0,y:0,z:0,pitch:0,yaw:0};
      const bytes=c=>Array.from(atob(c.data),x=>x.charCodeAt(0));
      let r,human;
      try {
        r=new Renderer(hidden,{headless:true});human=new Renderer(canvas);
        r.setScene(wall);
        const sample=Object.fromEntries(['depth','normal','semantic'].map(k=>[k,bytes(r.capture(pose,k,[1,1]))]));
        const depth=r.capture(pose,'depth',[1,1]),code=sample.depth[0]+256*sample.depth[1];
        const distance=depth.near_m+code*(depth.far_m-depth.near_m)/depth.quantization_max;
        const capture=()=>r.capture(pose,'rgb',[257,131]).data;
        const rgb=capture();
        // A uniformly lit, oblique-to-the-light wall is flat (no PCF stipple).
        const image=atob(rgb), values=[];
        for(let y=53;y<77;y++)for(let x=112;x<143;x++)values.push(image.charCodeAt(3*(y*257+x)));
        const variation=Math.max(...values)-Math.min(...values);
        const miss=bytes(r.capture({...pose,yaw:180},'depth',[1,1]));
        r.capture({...pose,yaw:47},'normal',[4,3]);
        const replay=capture()===rgb;
        const high=canvas.getBoundingClientRect();
        human.setScene(wall);human.draw(pose);
        const expected=[high.width,high.height].map(v=>Math.round(v*devicePixelRatio));
        human.capture(pose,'semantic',[7,9]);
        const viewport=Array.from(display.gl.getParameter(display.gl.VIEWPORT));
        const restored=display.gl.getParameter(display.gl.FRAMEBUFFER_BINDING)===null;
        const rect=(y,x0,x1,z0,z1)=>quad([[x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0]],[0,1,0],1,1);
        const floor=rect(0,-8,8,-8,8),awning=rect(3,-3,1,-4,1),down={x:2,y:0,z:-3,pitch:-89,yaw:0};
        r.setScene(floor);const lit=bytes(r.capture(down,'rgb',[1,1]));
        const before=headless.shadowDraws;
        r.setScene([floor,awning]);const shade=bytes(r.capture(down,'rgb',[1,1]));
        const after=headless.shadowDraws;
        r.capture({...down,yaw:150},'rgb',[64,48]);r.setScene([floor,awning]);r.capture(down,'rgb',[1,1]);
        const cached=headless.shadowDraws;
        // A 10 m view of the same slab with/without light spilling from a ring.
        const slab=rect(0,-14,14,-14,14), distant={x:0,y:0,z:10,yaw:0,pitch:-9};
        const ring={id:'M1',x:0,y:0,z:0,radius:1.4};
        const shot=c=>r.capture(distant,c,[320,180]).data;
        r.setScene(slab);const plain=atob(shot('rgb'));
        const aux=['normal','depth','semantic'],baseline=aux.map(shot);
        r.setScene({...slab,landmarks:[ring]});const luminous=atob(shot('rgb'));
        let glowPixels=0;
        for(let i=0;i<plain.length;i+=3)if(luminous.charCodeAt(i)-plain.charCodeAt(i)>8)glowPixels++;
        const unchanged=aux.every((ch,i)=>shot(ch)===baseline[i]);
        r.setScene({...slab,landmarks:[{...ring,y:3.8}]});const floorIsolation=atob(shot('rgb'))===plain;
        return {distance,normal:sample.normal,semantic:sample.semantic,miss,replay,variation,nbytes:atob(rgb).length,
          expected,viewport,size:[canvas.width,canvas.height],restored,lit,shade,before,after,finalDraws:cached,
          glowPixels,unchanged,floorIsolation,
          shadowSizes:[headless.atlas,display.atlas],msaa:display.gl.getContextAttributes().antialias,
          errors:[display.gl.getError(),headless.gl.getError()]};
      } finally {
        human?.dispose();r?.dispose();canvas.remove();
        for(const m of [headless,display])m.gl?.getExtension('WEBGL_lose_context')?.loseContext();
      }
    }""")
    assert abs(report['distance'] - 5) <= .002, report
    assert report['normal'] == [128, 128, 255], report
    assert report['semantic'] == [2, 0, 0] and report['miss'] == [255, 255], report
    assert report['replay'] and report['nbytes'] == 257 * 131 * 3 and report['variation'] <= 1, report
    assert report['size'] == report['expected'] == report['viewport'][2:] and report['restored'], report
    assert report['msaa'] and report['shadowSizes'] == [[1024, 1024], [2048, 2048]], report
    assert report['lit'][0] - report['shade'][0] > 20, report
    assert report['after'] == report['before'] + 2 and report['finalDraws'] == report['after'], report
    assert report['glowPixels'] > 16 and report['unchanged'] and report['floorIsolation'], report
    assert report['errors'] == [0, 0], report
    return report
