import {sandboxSource} from './runtime.js?v=5';
import {workbench} from './bench.js?v=6';
import {findings,saveReport} from './report.js?v=5';
const $=id=>document.getElementById(id);
const sizes=Array.from($('sizes').children,b=>({b,name:b.querySelector('span').firstChild.data,width:+b.dataset.w,height:+b.dataset.h}));
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
let selected=2, frame, build=null, worker, timer, watchdog, auto=!reduced.matches, outlines=false;
const readings=new Map();
let scanner,scanTimer,scanTimeout,reportRows=[],resumeAuto=false;
let gameColors=true,palette=null;
let awaitingStart=false;
let link=null, fixed=false;
const demoRoute=()=>new URLSearchParams(location.search).has('demo');
const lesson=()=>!!build?.lesson;
const testRoute=()=>new URLSearchParams(location.search).has('test');
const cleanRoute=()=>{if(demoRoute()||testRoute())history.replaceState(null,'',location.pathname)};
const dialog=document.querySelector('dialog');
const icon=(btn,name)=>btn.querySelector('i').style.setProperty('--icon','url(icons/'+name+'.svg)');
let custom=null;
const viewport=()=>custom||sizes[selected];
const lab=workbench({sizes,viewport,build:()=>build,rows:()=>reportRows,post:data=>frame.contentWindow.postMessage(data,'*'),
  replace:next=>{build=next;custom=null;selected=0;cleanRoute();launch()},
  resize:(width,height)=>select(-1,false,{width,height,name:'Custom'})});
function fit(){
  const {width,height}=viewport();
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
  if(build||!auto||dialog.open||document.hidden||worker||document.activeElement===$('url'))return;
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
function select(i,fade=false,dimensions=null){
  const same=i===selected&&!dimensions;
  custom=dimensions;
  selected=i;
  const size=viewport();
  lab.size(size);
  $('device').className=custom?(size.width<size.height?'phone':'desktop'):i<2?'phone':i===3?'desktop':'tablet';
  sizes.forEach(({b},k)=>b.setAttribute('aria-pressed',k===i));
  Array.from($('results').children).forEach((row,k)=>row.setAttribute('aria-pressed',k===i));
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
function paint(){
  const style=document.body.style;
  document.body.classList.toggle('matched',!!palette&&gameColors);
  $('colors').hidden=!palette;
  $('colors').setAttribute('aria-pressed',gameColors);
  for(const [i,key] of ['--game-hue','--accent-hue'].entries()){
    if(palette)style.setProperty(key,palette[i]);else style.removeProperty(key);
  }
}
$('colors').onclick=()=>{gameColors=!gameColors;paint()};
function stopScan(){
  clearTimeout(scanTimer);clearTimeout(scanTimeout);
  scanner?.remove();scanner=null;
}
function incomplete(){
  stopScan();drawResults();
  $('reportTitle').textContent='Scan incomplete';
  $('summary').textContent='Received '+reportRows.length+' of 4 readings. Restart to try again.';
  $('save').disabled=!readings.size;
}
function drawResults(){
  $('results').replaceChildren(...sizes.map((s,i)=>{
    const row=document.createElement('button'),stat=document.createElement('span'),entry=reportRows[i];
    row.append(s.name,stat);
    row.disabled=!entry;
    row.setAttribute('aria-pressed',i===selected);
    row.onclick=()=>{rotation(false);select(i);if(matchMedia('(max-width:800px)').matches)$('deck').scrollIntoView({block:'start'})};
    if(!entry)stat.textContent=scanner?(i===reportRows.length?'Checking…':'Waiting'):'Incomplete';
    else{
      const n=entry.notes.length;
      stat.textContent=n?n+' warning'+(n===1?'':'s'):'No warnings';
      stat.className=n?'bad':'';
    }
    return row;
  }));
}
function scanStep(){
  const i=reportRows.length;
  $('summary').textContent=build.name+' · Screen '+(i+1)+' of 4';
  scanner.width=sizes[i].width;scanner.height=sizes[i].height;
  drawResults();
  clearTimeout(scanTimeout);
  scanTimeout=setTimeout(incomplete,9000);
  scanTimer=setTimeout(()=>{
    // Request a fresh reading after the resized game has had time to lay out.
    scanTimer=null;
    scanner.contentWindow.postMessage({kind:'measure'},'*');
  },850);
}
function startScan(){
  // Keep the interactive viewport and its game state independent of the report.
  scanner=document.createElement('iframe');
  scanner.id='scanFrame';scanner.title='Layout analysis';
  scanner.setAttribute('sandbox','allow-scripts');
  scanner.setAttribute('aria-hidden','true');scanner.inert=true;
  scanner.referrerPolicy='no-referrer';
  scanner.srcdoc=sandboxSource();
  scanner.dataset.starting='yes';
  document.body.append(scanner);
  scanStep();
}
function recordScreen(data){
  const i=reportRows.length,s=sizes[i];
  if(scanTimer!==null||data?.width!==s.width||data.height!==s.height||!Array.isArray(data.targets))return;
  const entry={...data,screen:s.name,notes:findings(data)};
  reportRows.push(entry);
  if(!readings.has(i))readings.set(i,entry);
  if(reportRows.length<4){scanStep();return}
  stopScan();
  const affected=reportRows.filter(r=>r.notes.length).length;
  if(!$('compare').hidden)lab.baseline();
  $('reportTitle').textContent='Opening layout report';
  $('summary').textContent=build.name+' · '+affected+' of 4 screens with warnings';
  $('report').hidden=false;$('save').disabled=false;
  drawResults();
}
$('report').onclick=()=>saveReport(build.name,reportRows);
function launch(){
  clearTimeout(watchdog);
  stopScan();
  const analyze=!!build&&!lesson();
  lab.reset(analyze);
  $('rotate').hidden=!!build;
  palette=build?.palette||null;
  paint();
  $('analysis').hidden=!analyze;
  $('nextStep').hidden=true;
  $('report').hidden=true;
  reportRows=[];
  if(analyze){
    rotation(false);outlines=true;
    $('reportTitle').textContent='Analyzing game';
  }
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
  readings.clear();message();
  select(selected,false,custom);
  if(analyze)startScan();
}
function failed(){
  clearTimeout(watchdog);
  if(scanner)incomplete();
  awaitingStart=false;
  $('measure').textContent='Could not measure this build.';
  $('issues').replaceChildren();
  message('Try a static HTML game with local assets. Use Back to demo to try the example.');
}
function showReading(data){
  const s=viewport();
  if(data.width!==s.width||data.height!==s.height||!Array.isArray(data.targets))return;
  clearTimeout(watchdog);
  readings.set(selected,{screen:s.name,...data});
  $('save').disabled=!!scanner;
  const flags=findings(data);
  $('measure').textContent=(lesson()?'':'Live · ')+s.width+' × '+s.height+' · '+data.targets.length+' HTML control'+(data.targets.length===1?'':'s');
  const items=[];
  function note(text,ok=false){
    const li=document.createElement('li'),sym=document.createElement('i');
    li.append(sym,text);icon(li,ok?'check-circle':'warning-circle');
    if(ok)li.className='ok';
    items.push(li);
  }
  if(flags.length)flags.forEach(f=>note(f));else if(!data.canvas||data.targets.length)note('No layout warnings at this size.',true);
  if(data.canvas)note('Check canvas controls by playing the game.');
  $('issues').replaceChildren(...items);
  if(!lesson())lab.read(data);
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
  if(scanner&&e.source===scanner.contentWindow&&e.origin==='null'){
    if(e.data?.kind==='ready'&&scanner.dataset.starting){
      delete scanner.dataset.starting;
      scanner.contentWindow.postMessage({kind:'start',entry:build.entry,files:build.files},'*');
    }else if(e.data?.kind==='measurement')recordScreen(e.data.data);
    else if(e.data?.kind==='failed')incomplete();
    return;
  }
  if(e.source!==frame?.contentWindow||!e.data)return;
  if(e.data.kind==='played'){schedule();return}
  if(!build||e.origin!=='null')return;
  if(e.data.kind==='ready'&&awaitingStart){
    awaitingStart=false;
    frame.contentWindow.postMessage({kind:'start',entry:build.entry,files:build.files,lesson:lesson(),fixed,colors:!lesson()},'*');
    setOutlines(outlines);
  }else if(e.data.kind==='colors'&&!lesson()){
    const hues=e.data.hues;
    if(Array.isArray(hues)&&hues.length===2&&hues.every(n=>Number.isInteger(n)&&n>=0&&n<360)){
      palette=build.palette=hues;paint();
    }
  }else if(e.data.kind==='measurement'&&e.data.data)showReading(e.data.data);
  else if(e.data.kind==='failed')failed();
  else if(!lesson())lab.event(e.data);
});
function importGame(file,guided=false,sample=false){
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
    if(!build)resumeAuto=auto;
    link=null;fixed=false;$('url').value='';
    build={...data,name:guided?'Mosslight · Menu test':file.name,lesson:guided,sample};outlines=guided;
    selected=0;custom=null;
    if(guided)rotation(false);else if(!sample)cleanRoute();
    launch();
    if(matchMedia('(max-width:800px)').matches)$(guided?'deck':'side').scrollIntoView({block:'start'});
  }
  worker.onmessage=e=>finish(e.data);
  worker.onerror=()=>finish({error:'Could not open the file. Reload and try again.'});
  worker.postMessage(file);
}
$('getDemo').onclick=()=>{$('nextStep').hidden=false;message()};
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
  if(build){selected=2;custom=null;rotation(resumeAuto&&!reduced.matches)}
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
if(demoRoute()||testRoute()){
  const token=frame,sample=testRoute(),file=sample?'Mosslight-broken.zip':'Mosslight.zip';
  fetch('./'+file).then(r=>{if(!r.ok)throw Error();return r.blob()}).then(blob=>{
    if(token===frame&&!worker)importGame(new File([blob],file),!sample,sample);
  }).catch(()=>{if(token===frame)message('The demo did not load. Reload to try again.')});
}
