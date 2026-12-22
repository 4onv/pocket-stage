// Serialized into the sandbox. Only a pair of hue angles leaves the game.
export async function gamePalette(){
  const bins=Array.from({length:24},()=>({weight:0,x:0,y:0}));
  function sample(r,g,b,weight){
    const max=Math.max(r,g,b),delta=max-Math.min(r,g,b);
    if(delta<13||max<25)return;
    const h=(60*(max===r?(g-b)/delta:max===g?2+(b-r)/delta:4+(r-g)/delta)+360)%360;
    const bin=bins[Math.round(h/15)%24];
    const w=weight*Math.sqrt(delta/255);
    bin.weight+=w;bin.x+=w*Math.cos(h*Math.PI/180);bin.y+=w*Math.sin(h*Math.PI/180);
  }
  function color(str,w){
    const rgb=str.match(/[\d.]+/g)?.map(Number);
    if(rgb?.length>=3)sample(...rgb.slice(0,3),w*(rgb[3]??1));
  }
  function pixels(surface,weight){
    try{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=24;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(surface,0,0,24,24);
      const data=ctx.getImageData(0,0,24,24).data;
      for(let n=0;n<data.length;n+=4)sample(data[n],data[n+1],data[n+2],weight*data[n+3]/(255*576));
    }catch{/* A canvas without readable pixels can still have a CSS background. */}
  }
  // Approximate visible area with a fixed grid, independent of document size.
  const visible=new Map();
  for(let i=0;i<9;i++)for(let j=0;j<7;j++){
    for(const el of document.elementsFromPoint((i+.5)*innerWidth/9,(j+.5)*innerHeight/7).slice(0,8)){
      visible.set(el,(visible.get(el)||0)+1);
      if(getComputedStyle(el).backgroundColor.startsWith('rgb('))break;
    }
  }
  const tasks=[];
  for(const [el,area] of [...visible].sort((a,b)=>b[1]-a[1]).slice(0,24)){
    const style=getComputedStyle(el),bg=style.backgroundImage;
    if(style.opacity==='0'||style.visibility==='hidden')continue;
    const gradient=bg.match(/rgba?\([^)]+\)/g)||[];
    gradient.forEach(c=>color(c,area/gradient.length));
    color(style.backgroundColor,bg==='none'?area:area*.1);
    if(el.matches('canvas,img'))pixels(el,area*2);
    const url=bg.match(/url\("((?:blob:|data:image\/)[^"]+)"\)/i)?.[1];
    if(url&&tasks.length<3){
      const image=new Image();image.src=url;
      tasks.push(image.decode().then(()=>pixels(image,area*2)).catch(()=>{}));
    }
  }
  for(const el of [...document.querySelectorAll('h1,button,a,[role=button]')].slice(0,12)){
    if(el.getClientRects().length){
      const style=getComputedStyle(el);
      color(style.backgroundColor,1.1);color(style.color,.65);
    }
  }
  await Promise.all(tasks);
  const ranked=bins.filter(b=>b.weight>0).sort((a,b)=>b.weight-a.weight);
  if(!ranked.length)return null;
  const hue=b=>(Math.round(Math.atan2(b.y,b.x)*180/Math.PI)+360)%360;
  const primary=hue(ranked[0]);
  const accent=ranked.find(b=>{
    const d=Math.abs(hue(b)-primary);
    return b.weight>=ranked[0].weight*.06&&Math.min(d,360-d)>38;
  });
  return [primary,accent?hue(accent):primary];
}
