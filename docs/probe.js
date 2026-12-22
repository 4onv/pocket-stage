// Serialized into the opaque game frame. No access to the tester's DOM.
export function probe(send,live){
  const selector='button,a[href],input,select,[role="button"],canvas';
  const label=el=>(el.getAttribute('aria-label')||el.innerText||el.title||'').trim().slice(0,64);
  const privateField=el=>el?.closest?.('input,textarea,select,[contenteditable]');
  let recording=false;
  if(live){
    const log=(level,message)=>send({kind:'log',level,message:String(message).slice(0,180)});
    for(const level of ['warn','error']){
      const original=console[level].bind(console);
      console[level]=(...args)=>{
        original(...args);
        log(level,args.map(a=>typeof a==='object'?a?.message||'[object]':String(a)).join(' '));
      };
    }
    addEventListener('error',e=>log('error',e.message||'Resource load failed'),true);
    addEventListener('unhandledrejection',()=>log('error','Unhandled promise rejection'));
    addEventListener('securitypolicyviolation',e=>log('blocked',e.violatedDirective));
    addEventListener('click',e=>{
      if(!recording||!e.isTrusted||!e.detail||privateField(e.target))return;
      const el=e.target.closest?.(selector);
      const rect=el?.getBoundingClientRect()||{left:0,top:0,width:innerWidth,height:innerHeight};
      const point=(v,len)=>Math.max(0,Math.min(1,v/(len||1)));
      send({kind:'action',action:{type:'click',id:el?.id.slice(0,100)||'',name:el?label(el):'',
        tag:el?.tagName||'',x:point(e.clientX-rect.left,rect.width),y:point(e.clientY-rect.top,rect.height)}});
    },true);
    for(const type of ['keydown','keyup'])addEventListener(type,e=>{
      if(recording&&e.isTrusted&&!privateField(e.target)&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&
        /^(Arrow(Left|Right|Up|Down)|Space|Enter|Escape|Key[WASD])$/.test(e.code))
        send({kind:'action',action:{type,code:e.code}});
    },true);
    let tick,prev,count=0,slow=0,max=0;
    function sample(now){
      if(!prev||document.hidden||now-prev>1500){tick=now;count=slow=max=0}
      else{
        const gap=now-prev;
        count++;max=Math.max(max,gap);if(gap>25)slow++;
        if(now-tick>=990){
          send({kind:'stats',fps:Math.round(count*1000/(now-tick)),slow,max:Math.round(max),width:innerWidth,height:innerHeight});
          tick=now;count=slow=max=0;
        }
      }
      prev=now;requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }
  function dispatch(a){
    if(a.type!=='click'){
      const key=a.code==='Space'?' ':a.code.startsWith('Key')?a.code.slice(-1).toLowerCase():a.code;
      const el=document.activeElement||document.body;
      if(!el||privateField(el))return 'Input unavailable';
      const allowed=el.dispatchEvent(new KeyboardEvent(a.type,{code:a.code,key,bubbles:true,cancelable:true}));
      if(allowed&&el.matches('button,a[href]')&&((key==='Enter'&&a.type==='keydown')||(key===' '&&a.type==='keyup')))el.click();
      return '';
    }
    let el=a.id?document.getElementById(a.id):null;
    if(!el&&a.tag){
      const matches=Array.from(document.querySelectorAll(selector)).filter(t=>t.tagName===a.tag&&label(t)===a.name);
      if(matches.length!==1)return 'Missing or ambiguous target';
      el=matches[0];
    }
    if(el&&(el.disabled||!el.getClientRects().length))return 'Unavailable control';
    const rect=el?.getBoundingClientRect()||{left:0,top:0,width:innerWidth,height:innerHeight};
    const clientX=rect.left+a.x*rect.width,clientY=rect.top+a.y*rect.height;
    const hit=document.elementFromPoint(clientX,clientY);
    if(!hit||privateField(hit)||el&&!el.contains(hit))return 'Outside or covered';
    for(const type of ['pointerdown','mousedown','pointerup','mouseup','click']){
      const EventClass=type.startsWith('pointer')?PointerEvent:MouseEvent;
      hit.dispatchEvent(new EventClass(type,{clientX,clientY,bubbles:true,cancelable:true,buttons:type.endsWith('down')?1:0,detail:1,pointerType:'mouse'}));
      if(type==='mousedown')el?.focus?.({preventScroll:true});
    }
    return '';
  }
  addEventListener('message',e=>{
    if(e.source!==parent)return;
    if(e.data?.kind==='record')recording=e.data.on;
    if(e.data?.kind==='dispatch'&&!live){
      let reason;
      try{reason=dispatch(e.data.action)}catch{reason='Input failed'}
      send({kind:'delivered',id:e.data.id,reason});
    }
  });
}
