// Architectural prints remain available while the GPU starts or when WebGL is unavailable.
export function printSVG(s){
  const dark=s.night>.52;const wall=dark?'#83919b':'#d7d5cb', shade=dark?'#535e71':'#999c99', light=dark?'#b3c4cf':'#f9ead2', floor=dark?'#67727b':'#c3c4bd', ink=dark?'#464d59':'#777e7a';
  const poly=(p,f)=>`<polygon points="${p}" fill="${f}"/>`;const path=(d,f)=>`<path d="${d}" fill="${f}"/>`;
  let art='';const line=(x,y,b,c,col,w)=>`<path d="M${x} ${y}L${b} ${c}" stroke="${col}" stroke-width="${w}"/>`;
  if(s.scene===1){art=`<rect width="1600" height="900" fill="url(#dome)"/><ellipse cx="584" cy="96" rx="199" ry="58" fill="${shade}"/><ellipse cx="584" cy="86" rx="187" ry="49" fill="url(#sky)"/>`;
    art+=path('M0 620 Q760 415 1600 556 V900 H0Z','url(#floor)')+poly('430,138 745,122 1209,765 894,789',light)+`<ellipse cx="790" cy="653" rx="491" ry="150" fill="${ink}"/><ellipse cx="790" cy="641" rx="490" ry="149" fill="${light}"/><ellipse cx="790" cy="637" rx="461" ry="130" fill="url(#water)"/>`;
    if(s.caustics)for(let i=0;i<15;i++)art+=`<path d="M${510+i*22} ${600+i*5}q60 -16 123 0t130 -3" fill="none" stroke="#e9e9c2" opacity=".35" stroke-width="2"/>`;
  }else if(s.scene===2){art=`<rect width="1600" height="900" fill="url(#sky)"/>`+poly('0,0 665,324 665,535 0,881',wall)+poly('0,881 665,535 1600,452 1600,900 0,900','url(#floor)')+poly('665,324 853,323 853,525 665,535',shade);
    for(let i=8;i>=0;i--){const a=Math.pow(.76,i),x=770+745*a,y=420-480*a,h=510*a,w=38*a;art+=poly(`${x},${y} ${x+w},${y} ${x+w},${y+h*1.52} ${x},${y+h*1.58}`,ink)+poly(`${x},${y} ${x+w},${y-15*a} ${770-1100*a},${y-110*a} ${770-1100*a},${y-78*a}`,shade)+poly(`${x},${y+h*1.58} ${x+w},${y+h*1.52} ${x-760*a},${y+h*1.96} ${x-832*a},${y+h*1.97}`,shade);}
  }else{
    art=poly('0,0 279,0 315,667 0,836',shade)+poly('279,0 1600,0 1600,591 315,667','url(#wall)')+poly('0,836 315,667 1600,591 1600,900 0,900','url(#floor)');
    art+=poly('417,128 1007,164 1007,490 417,535',ink)+poly('440,154 982,181 982,471 440,512','url(#sky)');
    art+=path('M440 475q50 -110 107 -79q44 -107 114 -60q52 -57 112 -22q50 -43 73 -15q70 -127 136 -87v260l-542 40Z','#96a396');
    const offset=80*s.sun[0];art+=poly(`458,666 987,621 ${1311+offset},801 ${718+offset},873`,light);
    if(s.scene===0){for(let i=0;i<9;i++){let y=167+i*40,depth=7+13*Math.abs(Math.sin(s.angle));art+=poly(`438,${y} 983,${183+i*36} 983,${183+i*36+depth} 438,${y+depth}`,ink);let k=i/9;art+=poly(`${458+260*k+offset*k},${666+207*k} ${987+324*k+offset*k},${621+180*k} ${995+324*k+offset*k},${628+180*k} ${465+260*k+offset*k},${673+207*k}`,shade);}}
    art+=poly('402,537 1005,487 1049,503 428,565',light)+poly('428,565 1049,503 1049,518 428,582',shade);
    art+=poly('1016,635 1600,599 1600,610 1025,650',light)+poly('1025,650 1600,610 1600,619 1025,661',shade);
    art+=line(825,643,1318,900,shade,1)+line(520,657,844,900,shade,1);
  }
  if(s.rain){art+='<rect width="1600" height="900" fill="#8fa4ad" opacity=".15"/>';for(let i=0;i<88;i++){const x=(i*437+67)%1600,y=(i*i*31+71)%900,r=1.5+(i%5)*.8;art+=`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r*1.6}" fill="#91a1a7" opacity=".46"/><path d="M${x-r*.6} ${y-r*.4}q0 ${-r*.9} ${r*.7} ${-r*.8}" fill="none" stroke="#fff" opacity=".7"/>`;}}
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sky" x2=".3" y2="1"><stop stop-color="${dark?'#8c9da9':'#a9c1c6'}"/><stop offset="1" stop-color="${light}"/></linearGradient><linearGradient id="wall"><stop stop-color="${shade}"/><stop offset=".7" stop-color="${wall}"/><stop offset="1" stop-color="${light}"/></linearGradient><linearGradient id="floor" x2=".3" y2="1"><stop stop-color="${floor}"/><stop offset="1" stop-color="${shade}"/></linearGradient><radialGradient id="dome" cx=".38" cy=".1" r=".92"><stop stop-color="${light}"/><stop offset="1" stop-color="${shade}"/></radialGradient><linearGradient id="water" x2="1" y2="1"><stop stop-color="#406361"/><stop offset="1" stop-color="#9ba999"/></linearGradient></defs>${art}</svg>`;
}
export async function printPNG(s){const image=new Image(),url=URL.createObjectURL(new Blob([printSVG(s)],{type:'image/svg+xml'}));try{image.src=url;await image.decode();const c=document.createElement('canvas');c.width=3840;c.height=2160;c.getContext('2d').drawImage(image,0,0,c.width,c.height);return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('PNG')),'image/png'));}finally{URL.revokeObjectURL(url);}}
