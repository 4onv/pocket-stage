import {session,unpack,compareRows,sweep,validRun} from './tests.js?v=6';
import {evidence} from './evidence.js?v=6';
import {findings,saveReport} from './report.js';
const $=id=>document.getElementById(id);
function node(tag,text,cls){
  const el=document.createElement(tag);el.textContent=text;
  if(cls)el.className=cls;
  return el;
}
function button(label,click){
  const btn=node('button',label);
  btn.onclick=click;
  return btn;
}
function download(name,obj){
  const csv=name.endsWith('.csv'),a=node('a','');
  a.href=URL.createObjectURL(new Blob([csv?obj:JSON.stringify(obj,null,2)],{type:csv?'text/csv':'application/json'}));
  a.download='PocketStage-'+name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
export function workbench({sizes,viewport,rows,build,resize,post,replace}){
  let active=false,panel,reading,focus=-1,started,loadTime;
  let samples=[],checkpoints=[],actions=[],logs=[],recording,limit,job,comparison,revision;
  const say=text=>{$('progress').textContent=text;$('progress').hidden=!text};
  const mark=node('div','','targetMark'),inset=node('div','','safeMark');
  function highlight(t){
    mark.remove();inset.remove();
    if(!reading||panel!=='inspect')return;
    const {width:w,height:h}=reading;
    const pct=(v,total)=>100*v/total+'%';
    if($('safe').checked){
      inset.style.inset=[pct(44,h),pct(16,w),pct(34,h),pct(16,w)].join(' ');
      $('display').append(inset);
    }
    if(!t)return;
    const x=Math.min(w-5,Math.max(0,t.x)),y=Math.min(h-5,Math.max(0,t.y));
    Object.assign(mark.style,{left:pct(x,w),top:pct(y,h),width:pct(Math.max(5,Math.min(w,t.x+t.w)-x),w),height:pct(Math.max(5,Math.min(h,t.y+t.h)-y),h)});
    $('display').append(mark);
  }
  function open(id){
    if(recording&&id!=='replay')stop();
    panel=id;
    for(const b of $('tools').children)b.setAttribute('aria-pressed',b.dataset.panel===id);
    for(const s of document.querySelectorAll('#workspace section'))s.hidden=s.id!==id;
    $('checks').classList.toggle('testing',id!=='overview');
    if(!job)say('');
    highlight(null);
    if(id==='inspect')inspect();
    if(id==='timing')timing();
    if(id==='compare')baseline();
  }
  for(const b of $('tools').children)b.onclick=()=>open(b.dataset.panel);
  function size(s){
    $('wide').value=s.width;$('high').value=s.height;
    if(!active)return;
    reading=null;focus=-1;highlight(null);
    $('controls').replaceChildren();$('advice').replaceChildren();
    $('ticket').disabled=$('capture').disabled=true;
  }
  function read(data){
    if(!active)return;
    if(loadTime===null)loadTime=Math.round(performance.now()-started);
    reading=data;
    if(panel==='inspect')inspect();
    const targets=data.targets.map((t,i)=>t.flags.length?i:-1).filter(i=>i>=0);
    const offset=$('issues').children.length-targets.length-(data.canvas?1:0);
    [...$('issues').children].forEach((li,i)=>{
      if(li.classList.contains('ok')||data.canvas&&i===$('issues').children.length-1)return;
      const index=targets[i-offset]??data.targets.findIndex(t=>t.flags.includes('Clipped'));
      const go=button(li.textContent+'  ↗',()=>{
        focus=index;open('inspect');
        if(matchMedia('(max-width:800px)').matches)$('deck').scrollIntoView({block:'start'});
      });
      li.replaceChildren(li.firstChild,go);
    });
  }
  function inspect(){
    if(!reading)return;
    const {width,height}=reading,min=+$('minHit').value,safe=$('safe').checked;
    $('inset').hidden=!safe;
    const list=reading.targets.map(t=>{
      const flags=t.flags.filter(f=>f!=='Small');
      if(t.w<min||t.h<min)flags.push('Small');
      if(safe&&(t.y<44||t.y+t.h>height-34||t.x<16||t.x+t.w>width-16))flags.push('Inset');
      return {...t,flags};
    });
    if(!list[focus])focus=list.findIndex(t=>t.flags.length);
    if(focus<0&&list.length)focus=0;
    const t=list[focus];highlight(t);
    $('controls').replaceChildren(...list.map((entry,i)=>{
      const b=button((entry.name||'Unnamed')+' · '+entry.w+' × '+entry.h,()=>{focus=i;inspect()});
      b.append(node('span',entry.flags.join(' · ')||'OK',entry.flags.length?'warn':'good'));
      b.setAttribute('aria-pressed',i===focus);
      return b;
    }));
    const advice=[];
    if(t){
      const dx=t.x+t.w-width,dy=t.y+t.h-height;
      if(t.flags.includes('Clipped')){
        const edges=[[-t.x,'left'],[dx,'right'],[-t.y,'top'],[dy,'bottom']].filter(([n])=>n>0);
        advice.push(edges.map(([n,k])=>n+' px past the '+k+' edge').join(', ')+'. Remove fixed offsets. Try position: static; transform: none; margin-inline: auto; max-width: 100%.');
      }
      if(t.flags.includes('Small'))advice.push('Increase the hit area. Try min-width: '+min+'px; min-height: '+min+'px.');
      if(t.flags.includes('Covered'))advice.push('Another layer intercepts the center. Check stacking order and pointer-events on decorative layers.');
      if(t.flags.includes('Skipped by Tab'))advice.push('Check inert ancestors and negative tabindex. Prefer a native button and test Tab manually.');
      if(t.flags.includes('Inset'))advice.push('Inside a simulated margin. Try padding with env(safe-area-inset-top) on the container.');
      if(t.flags.includes('Unnamed'))advice.push('Add a visible label or aria-label.');
    }
    if(!advice.length)advice.push(...findings({...reading,targets:[]}));
    const title=t?(t.name||'Control')+(t.id?' · #'+t.id:''):'Viewport';
    $('advice').replaceChildren(node('strong',title),node('p',advice.join(' ')||(t?'No warnings for this target.':'No HTML controls. Play to check canvas content.')));
    $('ticket').disabled=!advice.length;$('capture').disabled=false;
    $('ticket').onclick=async()=>{
      const text=['### '+title,'Game: '+build().name,'Viewport: '+width+' × '+height,'Minimum target: '+min+' px',...advice].join('\n');
      try{await navigator.clipboard.writeText(text);say('Issue copied as Markdown.')}
      catch{$('manualCopy').hidden=false;$('manualCopy').value=text;$('manualCopy').select();say('Select and copy the issue below.')}
    };
  }
  $('minHit').onchange=$('safe').onchange=inspect;
  $('capture').onclick=()=>{
    if(!reading)return;
    if(checkpoints.length===20)return say('20 checkpoints saved. Download the report or clear this set.');
    const name=prompt('Name this game state','State '+(checkpoints.length+1))?.trim();
    if(!name)return;
    checkpoints.push({...reading,screen:name.slice(0,70),notes:findings(reading)});
    drawPoints();
  };
  function drawPoints(){
    $('checkpoints').replaceChildren();
    if(!checkpoints.length)return;
    $('checkpoints').append(node('p','Saved states · 40 px report rule'),...checkpoints.map(c=>node('div',c.screen+' · '+c.width+' × '+c.height+' · '+c.notes.length+' warnings')),
      button('Download states',()=>saveReport(build().name,checkpoints,true)),
      button('Clear states',()=>{checkpoints=[];drawPoints()}));
  }
  function busy(){
    $('cancelJob').hidden=!job;
    for(const id of ['compareDemo','verifyRun','loadRevision','saveDiff','evidence'])$(id).disabled=!!job;
    for(const id of ['hunt','chooseFix','run','record','importRun'])$(id).disabled=!!job||!!recording&&id!=='record';
    $('run').disabled||=!actions.length;
    $('exportRun').disabled=!actions.length||!!recording;
  }
  function cancel(){
    job?.abort();job=null;busy();say('');
  }
  $('cancelJob').onclick=()=>{cancel();say('Test stopped.')};
  async function test(fn){
    if(job||recording)return;
    const controller=job=new AbortController();
    busy();
    try{await fn(controller.signal)}
    catch(err){if(!controller.signal.aborted)say(err.message)}
    finally{if(controller===job){job=null;busy()}}
  }
  $('dimensions').onsubmit=e=>{e.preventDefault();resize(+$('wide').value,+$('high').value)};
  $('turn').onclick=()=>resize(viewport().height,viewport().width);
  $('hunt').onclick=()=>test(async signal=>{
    const height=viewport().height;
    $('edges').replaceChildren();say('Opening a separate copy…');
    const edges=await session(build(),{width:320,height},signal,async({measure})=>{
      await measure({width:320,height},500);
      return sweep(measure,height,say);
    });
    say(edges.length?edges.length+' changes at '+height+' px high. Select a width to inspect.':'No changes found in this sample.');
    for(const {lo,hi,changes} of edges){
      const group=node('div','','edge'),line=node('div','','line');
      for(const w of [lo,hi])line.append(button(w+' px',()=>resize(w,height)));
      group.append(node('strong',changes.join(' · ')),line);
      $('edges').append(group);
    }
  });
  function baseline(){
    $('baseline').textContent='Original · '+build().name+(rows().length===4?'':' · Waiting for the opening scan');
    const sample=build().sample||(/^Mosslight-broken(?: \(\d+\))?\.zip$/i.test(build().name)&&rows()[0]?.targets.some(t=>t.id==='play'));
    $('reference').hidden=!sample;
    $('compareDemo').hidden=$('reference').hidden;
    $('verifyRun').hidden=!actions.length&&!sample;
    $('runHint').textContent=actions.length?'Use the same '+actions.length+' recorded inputs on each build.':sample?'Sample run · Click Play, then catch one light.':'Record or import a run in Replay to test both builds.';
  }
  $('chooseFix').onclick=()=>{
    if(rows().length!==4)return say('Wait for the original report to finish. Restart if incomplete.');
    $('revision').click();
  };
  $('compareDemo').onclick=()=>compare(null);
  $('revision').onchange=e=>{
    const file=e.target.files[0];e.target.value='';
    if(file)compare(file);
  };
  function compare(file){
    if(rows().length!==4)return say('Wait for the opening scan to finish.');
    test(async signal=>{
      $('proof').hidden=true;$('proofRows').replaceChildren();comparison=revision=null;
      $('loadRevision').onclick=null;
      say('Opening revision…');$('diff').replaceChildren();$('loadRevision').hidden=$('saveDiff').hidden=true;
      if(!file){
        const request=await fetch('./Mosslight-fixed.zip',{signal});
        if(!request.ok)throw Error('Demo unavailable. Upload a revision instead.');
        file=new File([await request.blob()],'Mosslight-fixed.zip');
      }
      const next=await unpack(file,signal),results=[];
      await session(next,sizes[0],signal,async({measure})=>{
        for(const [i,s] of sizes.entries()){
          say('Checking '+s.name+' · '+(i+1)+' / 4');
          results.push(compareRows(rows()[i],await measure(s,850)));
        }
      });
      revision={...next,name:file.name};
      comparison={original:build().name,revision:file.name,checked:new Date().toISOString(),results};
      const limited=results.some(row=>row.limited);
      const count=key=>results.reduce((sum,r)=>sum+r[key].length,0);
      const changed=count('missing')+count('added');
      $('diff').append(node('h3',file.name),node('strong',limited?'Limited evidence · check game loading and controls':count('cleared')+' flags cleared · '+count('introduced')+' new · '+count('remain')+' remain',limited||count('introduced')||count('remain')||changed?'warn':'good'));
      for(const r of results){
        const group=node('details',''),title=node('summary',r.screen);
        title.append(node('span',r.before.length+' → '+r.after.length+' warnings'));
        group.append(title);
        for(const key of ['missing','added','cleared','introduced','remain']){
          if(r[key].length)group.append(node('p',key+' · '+r[key].join(', ')));
        }
        if(!group.querySelector('p'))group.append(node('p','No measured change.'));
        if(r.missing.length||r.added.length)group.open=true;
        $('diff').append(group);
      }
      baseline();$('proof').hidden=false;
      $('loadRevision').onclick=()=>replace(revision);
      $('loadRevision').hidden=$('saveDiff').hidden=false;
      say(changed?'Control list changed. Review missing or added controls before accepting.':'Showing original. Open revision to start a new test.');
    });
  }
  $('saveDiff').onclick=()=>download('comparison.json',comparison);
  $('evidence').onclick=()=>evidence(comparison);
  $('verifyRun').onclick=()=>test(async signal=>{
    const sequence=actions.length?actions.slice():[
      {type:'click',id:'play',tag:'BUTTON',name:'Play',at:150,x:.65,y:.5},
      {type:'click',id:'light',tag:'BUTTON',name:'Catch light',at:650,x:.5,y:.5}
    ];
    const run={name:actions.length?'Recorded inputs':'Sample inputs',steps:sequence.map(a=>a.name||a.code||a.tag||'Point'),rows:[]};
    $('proofRows').replaceChildren();delete comparison.run;
    for(const size of sizes){
      const row={screen:size.name};
      for(const key of ['original','revision']){
        say(size.name+' · Running '+key+'…');
        const {misses,end}=await session(key==='original'?build():revision,size,signal,({play})=>play(sequence));
        row[key]={hits:sequence.length-misses.length,misses,notes:end.notes,controls:end.targets.map(t=>t.name||t.id||'Unnamed')};
      }
      run.rows.push(row);
    }
    comparison.run=run;
    $('proofRows').append(node('h3','Before → after'));
    for(const [index,{screen,original,revision:after}] of run.rows.entries()){
      const details=node('details',''),title=node('summary',screen);
      const layout=comparison.results[index];
      const stats=node('span','','paired');
      stats.append(node('span',layout.before.length+' → '+layout.after.length+' warnings',layout.limited||layout.missing.length||layout.after.length?'warn':'good'),
        node('span',original.hits+' → '+after.hits+' of '+sequence.length+' inputs',after.hits<sequence.length||after.notes.length?'warn':'good'));
      title.append(stats);
      details.append(title);
      for(const key of ['missing','added','cleared','introduced','remain']){
        if(layout[key].length)details.append(node('p',key+' · '+layout[key].join(', ')));
      }
      for(const [label,side] of [['Before',original],['After',after]]){
        details.append(node('p',label+' · '+(side.misses.join(' / ')||'All inputs delivered')));
        if(side.notes.length)details.append(node('p',side.notes.join(' · ')));
      }
      $('proofRows').append(details);
    }
    say('Both builds tested. Input delivery does not confirm game logic.');
    $('proofRows').scrollIntoView({block:'nearest'});
  });
  function steps(){
    $('steps').textContent=(recording?'Recording · ':'')+(actions.length?actions.length+' actions · '+(actions.at(-1).at/1000).toFixed(1)+' s · '+actions.slice(-4).map(a=>a.name||a.code||a.tag||'point').join(' → '):'No actions recorded.');
    busy();
  }
  function stop(){
    clearTimeout(limit);post({kind:'record',on:false});
    recording=null;$('record').textContent='Record';steps();
  }
  $('record').onclick=()=>{
    if(recording)return stop();
    if(!reading)return say('Wait for the game to open.');
    say('');actions=[];$('runs').replaceChildren();
    recording=performance.now();$('record').textContent='Stop';steps();
    post({kind:'record',on:true});limit=setTimeout(stop,30000);
    if(matchMedia('(max-width:800px)').matches)$('deck').scrollIntoView();
  };
  $('run').onclick=()=>test(async signal=>{
    $('runs').replaceChildren();
    for(const s of sizes){
      say('Replaying on '+s.name+'…');
      const {misses,end}=await session(build(),s,signal,({play})=>play(actions));
      const row=node('details',''),title=node('summary',s.name);
      title.append(node('span',(actions.length-misses.length)+' / '+actions.length+' delivered',misses.length||end.notes.length?'warn':'good'));
      row.append(title,node('p',misses.join(' · ')),node('p','Final controls · '+(end.targets.map(t=>t.name||t.id||'Unnamed').join(', ')||'None detected')),node('p',end.notes.join(' · ')));
      $('runs').append(row);
    }
    say('Four runs complete. Expand a screen to review its final state.');
  });
  $('exportRun').onclick=()=>download('run.json',actions);
  $('importRun').onclick=()=>$('runFile').click();
  $('runFile').onchange=async e=>{
    const file=e.target.files[0],token=build();e.target.value='';
    if(!file||job||recording)return;
    try{
      if(file.size>65536)throw Error();
      const data=JSON.parse(await file.text());
      if(build()!==token||job||recording)return;
      if(!validRun(data))throw Error();
      actions=data;$('runs').replaceChildren();steps();say('Run loaded. Press Replay on four to start.');
    }catch{say('Invalid run. Open a PocketStage run JSON under 64 KB.')}
  };
  function timing(){
    const last=samples.at(-1);
    $('metrics').replaceChildren(node('strong',last?last.fps+' fps':'Sampling…'),node('span',(loadTime??'…')+' ms to first layout'),node('span',last?last.slow+' slow frames · '+last.max+' ms peak gap':'Waiting for a full second'));
    const ctx=$('chart').getContext('2d'),recent=samples.slice(-60);
    ctx.clearRect(0,0,720,134);
    const scale=128/Math.max(60,...recent.map(r=>r.fps));
    recent.forEach((r,i)=>{
      ctx.fillStyle=r.slow?'#ffc57f':'#88f5bd';
      ctx.fillRect(i*12,134-r.fps*scale,9,r.fps*scale);
    });
    $('logs').replaceChildren(...(logs.length?logs.slice().reverse().map(l=>node('div',l)):[node('p','No warnings or errors captured.')]));
    $('csv').disabled=!samples.length;
  }
  $('csv').onclick=()=>download('timing.csv',['elapsed_ms,width,height,fps,over_25ms,peak_gap_ms,first_layout_ms',...samples.map(s=>[s.time,s.width,s.height,s.fps,s.slow,s.max,loadTime].join(','))].join('\r\n'));
  $('resetStats').onclick=()=>{samples=[];timing()};
  $('clearLogs').onclick=()=>{logs=[];timing()};
  function event(m){
    if(!active)return;
    if(m.kind==='stats'&&[m.width,m.height,m.fps,m.slow,m.max].every(Number.isFinite)){
      samples.push({...m,time:Math.round(performance.now()-started)});
      if(samples.length>900)samples.shift();
    }else if(m.kind==='log'&&typeof m.message==='string'){
      logs.push(((performance.now()-started)/1000).toFixed(1)+'s · '+String(m.level).slice(0,14)+' · '+m.message.slice(0,180));
      if(logs.length>50)logs.shift();
    }else if(recording&&m.kind==='action'){
      const action={...m.action,at:Math.round(performance.now()-recording)};
      if(validRun([action]))actions.push(action);
      if(actions.length>=80)stop();else steps();
    }else return;
    if(panel==='timing')timing();
  }
  function reset(enabled){
    active=enabled;clearTimeout(limit);recording=null;
    cancel();started=performance.now();loadTime=null;
    reading=null;focus=-1;logs=[];samples=[];actions=[];checkpoints=[];comparison=null;
    $('bench').hidden=!active;
    $('record').textContent='Record';$('safe').checked=false;$('minHit').value='40';
    revision=null;$('proof').hidden=true;$('proofRows').replaceChildren();
    $('loadRevision').onclick=null;
    $('loadRevision').hidden=$('manualCopy').hidden=$('saveDiff').hidden=true;
    for(const id of ['runs','edges','diff','checkpoints'])$(id).replaceChildren();
    steps();open('overview');
  }
  return {size,reset,read,event,baseline};
}
