import {sandboxSource} from './runtime.js';
const $=id=>document.getElementById(id);
const sizes=Array.from($('sizes').children,b=>({b,name:b.querySelector('span').firstChild.data,width:+b.dataset.w,height:+b.dataset.h}));
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
let selected=2, frame, build=null, worker, timer, watchdog, auto=!reduced.matches, outlines=false;
const readings=new Map();
let awaitingStart=false;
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
  if(!auto||dialog.open||document.hidden||worker)return;
  timer=setTimeout(()=>{
    select((selected+1)%4,true);
  },10000);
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
  if(build && (!same||!readings.has(i))){
    $('measure').textContent='Checking '+size.width+' × '+size.height+'…';
    $('issues').replaceChildren();
  }
  fit();
  if(build)frame.contentWindow?.postMessage({kind:'measure'},'*');
  if(!reduced.matches)$('device').animate([{opacity:fade?.18:.6},{opacity:1}],{duration:fade?720:200,easing:'ease-out'});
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
  frame.title=build?'Uploaded game':'Play Mosslight';
  frame.setAttribute('referrerpolicy','no-referrer');
  if(build){
    frame.setAttribute('sandbox','allow-scripts');
    frame.srcdoc=sandboxSource();
    watchdog=setTimeout(()=>failed(),9000);
  }else frame.src='./example.html';
  $('display').replaceChildren(frame);
  $('intro').hidden=!!build;
  $('checks').hidden=!build;
  $('demo').hidden=!!build;
  $('name').textContent=build?build.name:'Mosslight';
  $('name').title=$('name').textContent;
  $('upload').querySelector('span').textContent=build?'Choose another game':'Upload game';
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
}
window.addEventListener('message',e=>{
  if(e.source!==frame?.contentWindow||!e.data)return;
  if(e.data.kind==='played'){schedule();return}
  if(!build||e.origin!=='null')return;
  if(e.data.kind==='ready'&&awaitingStart){
    awaitingStart=false;
    frame.contentWindow.postMessage({kind:'start',entry:build.entry,files:build.files},'*');
    setOutlines(outlines);
  }else if(e.data.kind==='measurement'&&e.data.data)showReading(e.data.data);
  else if(e.data.kind==='failed')failed();
});
function importGame(file){
  if(!file||worker)return;
  clearTimeout(timer);message();
  $('upload').disabled=true;
  $('upload').querySelector('span').textContent='Opening game…';
  worker=new Worker('./unpack.js');
  const timeout=setTimeout(()=>finish({error:'Opening took too long. Try a smaller build.'}),15000);
  function finish(data){
    clearTimeout(timeout);
    worker.terminate();worker=null;
    $('upload').disabled=false;
    $('upload').querySelector('span').textContent=build?'Choose another game':'Upload game';
    if(data.error){message(data.error);schedule();return}
    build={...data,name:file.name};outlines=false;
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
$('back').onclick=()=>{build=null;launch()};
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
rotation(auto);launch();
