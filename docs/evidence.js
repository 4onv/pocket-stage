// A single standalone, inert evidence file for a code review or jam handoff.
export function evidence(report){
  const doc=document.implementation.createHTMLDocument('PocketStage · Revision check');
  const add=(root,tag,text)=>{
    const el=doc.createElement(tag);el.textContent=text;root.append(el);return el;
  };
  const meta=add(doc.head,'meta','');meta.setAttribute('charset','utf-8');doc.head.prepend(meta);
  const vp=add(doc.head,'meta','');vp.name='viewport';vp.content='width=device-width,initial-scale=1';
  add(doc.head,'style',`
    body{background:#071610;color:#f4f8f4;font:16px/1.55 system-ui;max-width:850px;padding:5vw;margin:auto;overflow-wrap:anywhere}
    h1,h2{letter-spacing:-.04em;line-height:1.15}h1{font-size:clamp(32px,6vw,60px);margin:12px 0}
    section{border-top:1px solid #3c5648;padding-block:10px 24px;break-inside:avoid}
    b{color:#9ff2cc}p{margin:6px 0}small{color:#bccec5}ul{padding-left:20px}em{color:#ffd095}
    @media print{body{background:white}body,body *{color:black}}
  `);
  const root=doc.body;
  add(root,'b','PocketStage / Revision check');
  add(root,'h1',report.original+' → '+report.revision);
  add(root,'p','Opening layout · 40 px minimum · '+report.checked);
  if(report.run)add(root,'p',report.run.name+' · '+report.run.steps.join(' → '));
  for(const [index,row] of report.results.entries()){
    const part=add(root,'section','');
    add(part,'h2',row.screen+' · '+row.width+' × '+row.height);
    add(part,'b',row.before.length+' → '+row.after.length+' opening warnings');
    for(const [key,label] of [['before','Original'],['after','Revision'],['missing','Missing controls'],['added','Added controls'],['cleared','Cleared'],['introduced','New'],['remain','Still flagged']]){
      if(row[key].length)add(part,['missing','added','introduced'].includes(key)?'em':'p',label+' — '+row[key].join(' / '));
      if(['missing','added','introduced'].includes(key)&&row[key].length)part.append(doc.createElement('br'));
    }
    if(row.limited)add(part,'p','Limited comparison. Inspect the game manually before accepting this revision.');
    if(report.run){
      const r=report.run.rows[index];
      add(part,'h3','Inputs delivered · '+r.original.hits+' → '+r.revision.hits+' of '+report.run.steps.length);
      for(const [key,label] of [['original','Original'],['revision','Revision']]){
        const side=r[key];
        add(part,'p',label+' · '+(side.misses.join(' / ')||'No missed inputs'));
        if(side.notes.length)add(part,'p','After replay · '+side.notes.join(' / '));
        add(part,'small','Final HTML controls · '+(side.controls.join(', ')||'None detected'));
      }
    }
  }
  add(root,'small','Synthetic input delivery cannot confirm game logic. Test canvas controls manually. All dimensions are browser CSS pixels. This report contains measurements only.');
  const a=document.createElement('a');a.download='PocketStage-revision.html';
  a.href=URL.createObjectURL(new Blob(['<!doctype html>',doc.documentElement.outerHTML],{type:'text/html;charset=utf-8'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
