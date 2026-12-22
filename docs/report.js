export function findings(data){
  const notes=[];
  if(data.error)notes.push(String(data.error).slice(0,180));
  if(data.empty)notes.push('No visible game surface detected.');
  if(data.overflow>1)notes.push(data.overflow+' px of horizontal overflow');
  if(data.scroll>1)notes.push(data.scroll+' px of vertical scrolling');
  for(const t of data.targets.slice(0,500)){
    if(!Array.isArray(t?.flags)||!t.flags.length)continue;
    notes.push((t.name||'Control')+' ('+t.w+' × '+t.h+' px) — '+t.flags.join(', '));
  }
  return notes;
}
export function saveReport(name,rows,states=false){
  // Text from games is untrusted. Build an inert document with text nodes.
  const doc=document.implementation.createHTMLDocument('PocketStage · '+name);
  const charset=doc.createElement('meta');charset.setAttribute('charset','utf-8');doc.head.prepend(charset);
  const meta=doc.createElement('meta');
  meta.name='viewport';meta.content='width=device-width, initial-scale=1';doc.head.append(meta);
  const add=(parent,tag,text)=>{
    const item=doc.createElement(tag);item.textContent=text;parent.append(item);return item;
  };
  add(doc.head,'style',`
    body{font:16px/1.5 system-ui;margin:auto;max-width:790px;padding:5vw;background:#06140e;color:#f4faf6;overflow-wrap:anywhere}
    h1,h2{letter-spacing:-.04em;margin:0;line-height:1.2}h1{font-size:clamp(28px,5vw,52px)}
    h2{font-size:22px}p{color:#bed1c6;margin:10px 0}strong{color:#8ef6c4}section{padding:22px 0;border-top:1px solid #496358;break-inside:avoid}
    header{padding:18px 0 24px}ul{padding-left:21px;color:#ffd29f;margin-bottom:0}li{padding:3px 0}small{color:#adc6ba}
    @media print{body{background:white}body *{color:black!important}}
  `);
  const top=add(doc.body,'header','');
  add(top,'strong','PocketStage / Layout report');
  add(top,'h1',name);
  const count=rows.filter(r=>r.notes.length).length;
  add(top,'p',count+' of '+rows.length+(states?' saved states':' screen sizes')+' have warnings. '+new Date().toLocaleString());
  for(const r of rows){
    const section=add(doc.body,'section','');
    add(section,'h2',r.screen+' · '+r.width+' × '+r.height);
    add(section,'p',r.targets.length+' HTML controls detected');
    if(!r.notes.length)add(section,'strong','No layout warnings at this size.');
    else{
      const list=add(section,'ul','');
      r.notes.forEach(note=>add(list,'li',note));
    }
  }
  add(doc.body,'h2','What to check next');
  const flags=new Set(rows.flatMap(r=>r.targets.flatMap(t=>t.flags||[])));
  if(flags.has('Clipped'))add(doc.body,'p','Clipped controls extend outside the viewport. Check fixed positions and widths, then test the menu at its narrowest size.');
  if(flags.has('Small'))add(doc.body,'p','Small controls measure under 40 CSS pixels on one or both sides. Increase the hit area and test on a phone.');
  if(flags.has('Unnamed'))add(doc.body,'p','Give unnamed controls visible text or a descriptive accessible label.');
  if(rows.some(r=>r.canvas))add(doc.body,'p','Canvas detected. Play the game to verify hit areas drawn inside the canvas.');
  if(flags.has('Covered'))add(doc.body,'p','Check the stacking order of layers intercepting the center of a control.');
  if(flags.has('Skipped by Tab'))add(doc.body,'p','Check negative tab indexes and inert containers. Verify keyboard access manually.');
  add(doc.body,'small',(states?'Saved game states':'Opening layouts')+' · up to 500 HTML controls per view. Verify input behavior and gameplay manually.');
  const url=URL.createObjectURL(new Blob(['<!doctype html>',doc.documentElement.outerHTML],{type:'text/html;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='PocketStage-report.html';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
