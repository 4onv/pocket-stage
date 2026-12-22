import {sandboxSource} from './runtime.js';
const $=id=>document.getElementById(id);
const sizes=Array.from($('sizes').children,b=>({b,name:b.querySelector('span').firstChild.data,width:+b.dataset.w,height:+b.dataset.h}));
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
let selected=2, frame, build=null, worker, timer, watchdog, auto=!reduced.matches, outlines=false;
const readings=new Map();
let awaitingStart=false;
let link=null, fixed=false;
const demoRoute=()=>new URLSearchParams(location.search).has('demo');
const lesson=()=>!!build?.lesson;
const cleanRoute=()=>{if(demoRoute())history.replaceState(null,'',location.pathname)};
const dialog=document.querySelector('dialog');
const icon=(btn,name)=>btn.querySelector('i').style.setProperty('--icon','url(icons/'+name+'.svg)');
function fit(){
  const {width,height}=sizes[selected];
  const style=getComputedStyle($('device'));
  const edge=2*(parseFloat(style.paddingLeft)+parseFloat(style.borderLeftWidth));
  const scale=Math.min(($('stage').clientWidth-edge)/width,($('stage').clientHeight-edge)/height);
  if(!frame||scale<=0)return;
  Object.assign($('display').style,{width:width*scale+'px',height:height*scale+'px'});
  frame.width=width;frame.height=height;
  frame.style.transform='scale('+scale+')';
}
new ResizeObserver(fit).observe($('stage'));
function schedule(){
  clearTimeout(timer);
  if(!auto||dialog.open||document.hidden||worker||document.activeElement===$('url'))return;
  timer=setTimeout(()=>{
    select((selected+1)%4,true);
  },2000);
}
function rotation(on){
  auto=on;
  $('rotate').setAttribute('aria-pressed',on);
  $('rotate').title=(on?'Pause':'Start')+' auto-switch';
  $('rotate').setAttribute('aria-label',$('rotate').title);
  icon($('rotate'),on?'pause-fill':'play-fill');
  schedule();
}
function select(i,fade=false){
  const same=i===selected;
  selected=i;
  const size=sizes[i];
  $('device').className=i<2?'phone':i===3?'desktop':'tablet';
  sizes.forEach(({b},k)=>b.setAttribute('aria-pressed',k===i));
  $('profile').textContent=size.name;
  if(link)$('measure').textContent=size.width+' × '+size.height+' · Visual preview only';
  if(build && (!same||!readings.has(i))){
    $('measure').textContent='Checking '+size.width+' × '+size.height+'…';
    $('issues').replaceChildren();
  }
  fit();
  if(build)frame.contentWindow?.postMessage({kind:'measure'},'*');
  if(!reduced.matches)$('device').animate([{opacity:fade?.18:.6},{opacity:1}],{duration:fade?260:110,easing:'ease-out'});
  schedule();
}
function message(text=''){
  $('error').textContent=text;
  $('error').hidden=!text;
}
function setOutlines(on){
  outlines=on;
  $('outlines').setAttribute('aria-pressed',on);
  if(build)frame.contentWindow.postMessage({kind:'outlines',on},'*');
}
function launch(){
  clearTimeout(watchdog);
  awaitingStart=!!build;
  frame=document.createElement('iframe');
  frame.title=link?'Linked game':build?'Uploaded game':'Play Mosslight';
  frame.setAttribute('referrerpolicy','no-referrer');
  if(link){
    frame.setAttribute('sandbox','allow-scripts');
    frame.src=link.href;
    $('original').href=link.href;
    $('issues').replaceChildren();
  }else if(build){
    frame.setAttribute('sandbox','allow-scripts');
    frame.srcdoc=sandboxSource();
    watchdog=setTimeout(()=>failed(),9000);
  }else frame.src='./example.html';
  $('display').replaceChildren(frame);
  $('intro').hidden=!!(build||link);
  $('checks').hidden=!(build||link);
  $('demo').hidden=!!(build||link);
  $('options').hidden=!!link;
  $('remote').hidden=!link;
  $('lesson').hidden=!lesson();
  $('name').textContent=link?link.hostname:build?build.name:'Mosslight';
  if(lesson())describeLesson();
  $('name').title=$('name').textContent;
  $('upload').querySelector('span').textContent='Upload game';
  $('save').disabled=true;
  readings.clear();message();select(selected);
}
function failed(){
  clearTimeout(watchdog);
  awaitingStart=false;
  $('measure').textContent='This build could not start.';
  $('issues').replaceChildren();
  message('Try a static HTML game with local assets. Use Back to demo to try the example.');
}
function showReading(data){
  const s=sizes[selected];
  if(data.width!==s.width||data.height!==s.height||!Array.isArray(data.targets))return;
  clearTimeout(watchdog);
  readings.set(selected,{screen:s.name,...data});
  $('save').disabled=false;
  const flags=[];
  if(data.error)flags.push(String(data.error).slice(0,180));
  if(data.empty)flags.push('No visible game surface detected.');
  if(data.overflow>1)flags.push(data.overflow+' px of horizontal overflow');
  if(data.scroll>1)flags.push(data.scroll+' px of vertical scrolling');
  for(const t of data.targets.slice(0,500)){
    if(!Array.isArray(t?.flags)||!t.flags.length)continue;
    flags.push((t.name||'Control')+' ('+t.w+' × '+t.h+' px) — '+t.flags.join(', '));
  }
  $('measure').textContent=s.width+' × '+s.height+' · '+data.targets.length+' HTML control'+(data.targets.length===1?'':'s');
  const items=[];
  function note(text,ok=false){
    const li=document.createElement('li'),sym=document.createElement('i');
    li.append(sym,text);icon(li,ok?'check-circle':'warning-circle');
    if(ok)li.className='ok';
    items.push(li);
  }
  if(flags.length)flags.forEach(f=>note(f));else note('No layout warnings at this size.',true);
  if(data.canvas)note('Check canvas controls by playing the game.');
  $('issues').replaceChildren(...items);
  if(lesson())describeLesson(data);
}
function describeLesson(data){
  $('repair').textContent=fixed?'Restore the bug':'Center the Play button';
  const play=data?.targets.find(t=>t.name==='Play');
  $('repair').disabled=!play;
  const clipped=play&&Math.round(play.x+play.w-data.width);
  $('explain').textContent=!data?'Loading the menu…':!play?'Restart the game to see the menu again.':
    clipped>0?clipped+' px of Play extend past the right edge. Try iPad, then come back to this phone.':
    fixed?'Play is centered. Switch sizes to check the fix.':'Play fits here. Select Small phone to reproduce the bug.';
}
$('repair').onclick=()=>{
  fixed=!fixed;
  readings.clear();
  frame.contentWindow.postMessage({kind:'center',fixed},'*');
  $('save').disabled=true;
  describeLesson();
};
window.addEventListener('message',e=>{
  if(e.source!==frame?.contentWindow||!e.data)return;
  if(e.data.kind==='played'){schedule();return}
  if(!build||e.origin!=='null')return;
  if(e.data.kind==='ready'&&awaitingStart){
    awaitingStart=false;
    frame.contentWindow.postMessage({kind:'start',entry:build.entry,files:build.files,lesson:lesson(),fixed},'*');
    setOutlines(outlines);
  }else if(e.data.kind==='measurement'&&e.data.data)showReading(e.data.data);
  else if(e.data.kind==='failed')failed();
});
function importGame(file,guided=false){
  if(!file||worker)return;
  clearTimeout(timer);message();
  $('upload').disabled=true;
  $('preview').disabled=true;
  $('upload').querySelector('span').textContent='Opening game…';
  worker=new Worker('./unpack.js');
  const timeout=setTimeout(()=>finish({error:'Opening took too long. Try a smaller build.'}),15000);
  function finish(data){
    clearTimeout(timeout);
    worker.terminate();worker=null;
    $('upload').disabled=false;
    $('preview').disabled=false;
    $('upload').querySelector('span').textContent='Upload game';
    if(data.error){message(data.error);schedule();return}
    link=null;fixed=false;$('url').value='';
    build={...data,name:guided?'Mosslight · Menu test':file.name,lesson:guided};outlines=guided;
    if(guided){selected=0;rotation(false)}else cleanRoute();
    launch();
    if(matchMedia('(max-width:800px)').matches)$('deck').scrollIntoView({block:'start'});
  }
  worker.onmessage=e=>finish(e.data);
  worker.onerror=()=>finish({error:'Could not open the file. Reload and try again.'});
  worker.postMessage(file);
}
$('upload').onclick=()=>$('file').click();
$('file').onchange=e=>{importGame(e.target.files[0]);e.target.value=''};
window.addEventListener('dragover',e=>{
  if(!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();$('drop').hidden=false;
});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true});
window.addEventListener('drop',e=>{
  e.preventDefault();$('drop').hidden=true;
  if(e.dataTransfer.files.length!==1){message('Choose one game at a time. Zip multiple files together.');return}
  if(document.body.classList.contains('big'))expand(false);
  importGame(e.dataTransfer.files[0]);
});
$('outlines').onclick=()=>setOutlines(!outlines);
$('save').onclick=()=>{
  const json=JSON.stringify({game:build.name,measurements:[...readings.values()]},null,2);
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  link.download='pocketstage-findings.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1500);
};
$('guide').onclick=()=>{dialog.showModal();schedule()};
$('close').onclick=()=>dialog.close();
dialog.onclose=schedule;
$('back').onclick=()=>{
  if(lesson()){selected=2;rotation(!reduced.matches)}
  cleanRoute();link=null;build=null;$('url').value='';launch();
  $('deck').scrollIntoView({block:'nearest'});
};
$('restart').onclick=launch;
$('rotate').onclick=()=>rotation(!auto);
sizes.forEach(({b},i)=>b.onclick=()=>select(i));
function expand(on){
  document.body.classList.toggle('big',on);
  $('side').inert=on;
  document.querySelector('header').inert=on;
  icon($('expand'),on?'arrows-in':'arrows-out');
  $('expand').title=on?'Exit expanded view':'Expand preview';
  $('expand').setAttribute('aria-label',$('expand').title);
  fit();
}
$('expand').onclick=()=>expand(!document.body.classList.contains('big'));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('big'))expand(false);schedule()});
document.addEventListener('click',schedule);
document.addEventListener('visibilitychange',schedule);
reduced.addEventListener('change',()=>{if(reduced.matches)rotation(false)});
$('url').addEventListener('focus',()=>clearTimeout(timer));
$('url').addEventListener('input',()=>message());
$('url').addEventListener('blur',()=>setTimeout(schedule,0));
$('linkForm').onsubmit=e=>{
  e.preventDefault();
  if(worker)return;
  let url;
  try{
    const typed=$('url').value.trim();
    if(!typed||/\s/.test(typed))throw Error();
    url=new URL(/^[a-z][a-z\d+.-]*:/i.test(typed)&&!/^[-\w.]+:\d+(?:\/|$)/.test(typed)?typed:'https://'+typed);
    if(url.protocol!=='https:'||url.username||url.password||!url.hostname.includes('.')||
       /\.(zip|exe|apk|dmg)$/i.test(url.pathname))throw Error();
    if(url.origin===location.origin&&[location.pathname,new URL('index.html',location.href).pathname,new URL('.',location.href).pathname].includes(url.pathname)){
      message('That link opens PocketStage itself. Paste the game page instead.');return;
    }
  }catch{
    message('Paste a direct HTTPS game link, such as https://example.com/game/');$('url').focus();return;
  }
  cleanRoute();build=null;outlines=false;link=url;
  $('url').value=link.href;$('url').blur();
  launch();$('deck').scrollIntoView({block:'nearest'});
};
$('sampleLink').onclick=e=>{
  e.preventDefault();dialog.close();
  if(lesson())$('back').click();
  $('url').value=$('sampleLink').href;
  $('url').focus();
};
rotation(auto);launch();
if(demoRoute()){
  const token=frame;
  fetch('./Mosslight.zip').then(r=>{if(!r.ok)throw Error();return r.blob()}).then(blob=>{
    if(token===frame&&!worker)importGame(new File([blob],'Mosslight.zip'),true);
  }).catch(()=>{if(token===frame)message('The demo did not load. Reload to try again.')});
}
