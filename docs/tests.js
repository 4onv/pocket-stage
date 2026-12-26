import {sandboxSource} from './runtime.js?v=5';
import {findings} from './report.js';

// One disposable frame per test. Match both the source and request so that
// unsolicited live readings and late replies cannot advance a scan.
function until(signal,install,ms=9000){
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const timer=setTimeout(()=>finish(null,Error('Test timed out. Try a smaller static build.')),ms);
    const abort=()=>finish(null,signal.reason);
    const finish=(data,error)=>{
      clearTimeout(timer);signal.removeEventListener('abort',abort);cleanup?.();
      if(error)reject(error);else resolve(data);
    };
    signal.addEventListener('abort',abort,{once:true});
    const cleanup=install(finish);
  });
}
export function unpack(file,signal){
  return until(signal,done=>{
    const worker=new Worker('./unpack.js');
    worker.onmessage=e=>done(e.data,e.data.error?Error(e.data.error):null);
    worker.onerror=()=>done(null,Error('Could not read the revision.'));
    worker.postMessage(file);
    return ()=>worker.terminate();
  },16000);
}
export async function session(build,size,signal,body){
  const frame=document.createElement('iframe');
  frame.title='Background test';frame.className='probe';frame.inert=true;
  frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';
  frame.srcdoc=sandboxSource();
  let serial=0;
  const resize=({width,height})=>{frame.width=width;frame.height=height};
  const send=data=>frame.contentWindow.postMessage(data,'*');
  function receive(kind,match=()=>true){
    return until(signal,done=>{
      function handler(e){
        if(e.source!==frame.contentWindow||e.origin!=='null')return;
        if(e.data?.kind==='failed')done(null,Error('This game did not start.'));
        else if(e.data?.kind===kind&&match(e.data))done(e.data);
      }
      window.addEventListener('message',handler);
      return ()=>window.removeEventListener('message',handler);
    });
  }
  function wait(ms){
    return until(signal,done=>{
      const timer=setTimeout(()=>done(),ms);
      return ()=>clearTimeout(timer);
    },ms+8000);
  }
  async function measure(size,delay=50){
    resize(size);await wait(delay);
    const request=++serial;
    const reading=receive('measurement',m=>m.request===request&&m.data?.width===size.width&&m.data?.height===size.height);
    send({kind:'measure',request});
    const {data}=await reading;
    return {...data,notes:findings(data),screen:size.name};
  }
  async function play(actions){
    await wait(450);
    const start=performance.now(),misses=[];
    for(const [i,action] of actions.entries()){
      await wait(Math.max(0,start+action.at-performance.now()));
      const id=++serial,response=receive('delivered',m=>m.id===id);
      send({kind:'dispatch',id,action});
      const {reason}=await response;
      if(reason)misses.push('#'+(i+1)+' '+(action.name||action.code||action.tag||'point')+' · '+reason);
    }
    return {misses,end:await measure(size,180)};
  }
  try{
    resize(size);
    const ready=receive('ready');
    document.body.append(frame);
    await ready;
    const started=receive('measurement');
    send({kind:'start',files:build.files,entry:build.entry});
    await started;
    return await body({measure,play});
  }finally{frame.remove()}
}

function identify(row){
  const ids=new Map(),counts=new Map();
  for(const t of row.targets){
    const key=t.id?'#'+t.id:t.name||'unnamed';
    const n=(counts.get(key)||0)+1;
    counts.set(key,n);ids.set(JSON.stringify([key,n]),t);
  }
  return ids;
}
function traits(row){
  const checks=new Map();
  if(row.overflow>1)checks.set('overflow','Horizontal overflow');
  if(row.scroll>1)checks.set('scroll','Vertical scroll');
  if(row.empty)checks.set('empty','Empty surface');
  if(row.error)checks.set('error',row.error);
  for(const [key,t] of identify(row))for(const flag of t.flags){
    checks.set(key+flag,(t.name||t.id||'Control')+' · '+flag);
  }
  return checks;
}
export function compareRows(a,b){
  const prev=identify(a),next=identify(b);
  const before=traits(a),after=traits(b);
  const missing=[],added=[],cleared=[],introduced=[],remain=[];
  for(const [key,t] of prev)if(!next.has(key)){
    missing.push(t.name||t.id||'Unnamed');
    for(const flag of t.flags)before.delete(key+flag);
  }
  for(const [key,t] of next)if(!prev.has(key))added.push(t.name||t.id||'Unnamed');
  for(const [key,msg] of before)(after.has(key)?remain:cleared).push(msg);
  for(const [key,msg] of after)if(!before.has(key))introduced.push(msg);
  const limited=!!(a.error||b.error||a.empty||b.empty||!a.targets.length||!b.targets.length);
  return {screen:a.screen,width:a.width,height:a.height,limited,before:a.notes,after:b.notes,missing,added,cleared,introduced,remain};
}
export async function sweep(measure,height,progress){
  const samples=new Map(),edges=[];
  async function get(width){
    if(!samples.has(width)){
      progress('Testing '+width+' × '+height);
      const row=await measure({width,height});
      if(row.error||row.empty)throw Error(row.error||'Empty game surface.');
      const checks=traits(row);
      for(const [key,t] of identify(row))checks.set(key,(t.name||t.id||'Control')+' visible');
      samples.set(width,checks);
    }
    return samples.get(width);
  }
  const same=(a,b)=>a.size===b.size&&[...a.keys()].every(key=>b.has(key));
  async function refine(lo,hi){
    const a=await get(lo),b=await get(hi);
    if(same(a,b))return;
    if(hi-lo>1){
      const mid=Math.floor((lo+hi)/2);
      await refine(lo,mid);await refine(mid,hi);
    }else{
      const changes=[];
      for(const [k,name] of a)if(!b.has(k))changes.push(name+' ends');
      for(const [k,name] of b)if(!a.has(k))changes.push(name+' starts');
      edges.push({lo,hi,changes});
    }
  }
  for(let w=320;w<520;w+=10)await refine(w,w+10);
  return edges;
}
export function validRun(run){
  if(!Array.isArray(run)||!run.length||run.length>80)return false;
  return run.every((a,i)=>a&&Number.isInteger(a.at)&&a.at>=0&&a.at<=30000&&(!i||a.at>=run[i-1].at)&&
    (a.type==='click'?[a.x,a.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&
      [a.id,a.name,a.tag].every(s=>typeof s==='string'&&s.length<=100):
      ['keyup','keydown'].includes(a.type)&&/^(Arrow(Left|Right|Up|Down)|Space|Enter|Escape|Key[WASD])$/.test(a.code)));
}
