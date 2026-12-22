import {gamePalette} from './palette.js';
// Only the sandboxed frame unpacks the virtual URLs and executes game code.
import {probe} from './probe.js?v=5';
function launch(gamePalette,probe){
  const send=data=>parent.postMessage(data,'*');
  const policy=document.querySelector('meta[http-equiv]').outerHTML;
  const mime={js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',svg:'image/svg+xml',mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav',mp4:'video/mp4',webm:'video/webm',woff2:'font/woff2',ttf:'font/ttf',woff:'font/woff',wasm:'application/wasm'};
  window.onmessage=e=>{
    if(e.source!==parent||e.data?.kind!=='start')return;
    window.onmessage=null;
    try{
      const {files,entry}=e.data;
      const root='https://game.invalid/',base=new URL(entry,root);
      const urls=new Map(),imports=Object.create(null);
      const type=name=>mime[name.split('.').pop().toLowerCase()]||'application/octet-stream';
      const decode=bytes=>new TextDecoder().decode(bytes);
      let missing='',failure='';
      function blob(name,bytes){
        const url=URL.createObjectURL(new Blob([bytes],{type:type(name)}));
        urls.set(new URL(name,root).pathname,url);
        return url;
      }
      function resolve(ref,from=base){
        if(!ref||typeof ref!=='string'||/^(data:|blob:|#)/i.test(ref))return ref;
        try{
          const u=new URL(ref,from);
          if(u.origin===base.origin)return urls.get(u.pathname)||urls.get(new URL('.'+u.pathname,base).pathname)||ref;
        }catch{}
        return ref;
      }
      function css(s,from=base){
        return s.replace(/url\(\s*(['"]?)([^"')]+)\1\s*\)/gi,(_,q,path)=>'url("'+resolve(path.trim(),from)+'")');
      }
      function modules(s,from){
        return s.replace(/(\b(?:import|export)\s*(?:[\w{}$*,\s]+\s+from\s*)?(?:\(\s*)?['"])(\.{0,2}\/[^'"]+)(['"])/g,
          (_,pre,spec,post)=>pre+new URL(spec,from).href+post);
      }
      let source='';
      for(const [name,bytes] of files){
        if(name===entry)source=decode(bytes);
        else if(type(name)==='text/javascript'){
          const from=new URL(name,root);
          imports[from.href]=blob(name,modules(decode(bytes),from));
        }else if(type(name)!=='text/css')blob(name,bytes);
      }
      for(const [name,bytes] of files)if(type(name)==='text/css')blob(name,css(decode(bytes),new URL(name,root)));
      const doc=new DOMParser().parseFromString(source,'text/html');
      doc.querySelectorAll('base,meta[http-equiv],link[rel=preconnect],link[rel=dns-prefetch]').forEach(el=>el.remove());
      for(const el of doc.querySelectorAll('[src],link[href],video[poster],image[href]')){
        for(const attr of ['src','href','poster']){
          if(!el.hasAttribute(attr))continue;
          const ref=el.getAttribute(attr),url=resolve(ref);
          if(!missing&&ref===url&&ref&&!/^(blob:|data:|#)/i.test(ref))missing=ref.slice(0,100);
          el.setAttribute(attr,url);
        }
      }
      for(const el of doc.querySelectorAll('style'))el.textContent=css(el.textContent);
      for(const el of doc.querySelectorAll('[style]'))el.setAttribute('style',css(el.getAttribute('style')));
      for(const el of doc.querySelectorAll('script[type="module"]:not([src])'))el.textContent=modules(el.textContent,base);
      const im=doc.createElement('script');
      im.type='importmap';im.textContent=JSON.stringify({imports}).replaceAll('<','\\u003c');
      doc.head.prepend(im);
      const markup='<!doctype html>'+doc.documentElement.outerHTML.replace(/<head([^>]*)>/i,(_,attrs)=>'<head'+attrs+'>'+policy);
      document.open();
      probe(send,!!e.data.colors);
      const nativeFetch=window.fetch.bind(window);
      window.fetch=(r,...rest)=>nativeFetch(resolve(r),...rest);
      const request=XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open=function(method,url,...rest){return request.call(this,method,resolve(url),...rest)};
      for(const cls of [HTMLImageElement,HTMLMediaElement,HTMLScriptElement,HTMLSourceElement]){
        const prop=Object.getOwnPropertyDescriptor(cls.prototype,'src');
        if(prop?.set)Object.defineProperty(cls.prototype,'src',{...prop,set(v){prop.set.call(this,resolve(v))}});
      }
      window.Audio=new Proxy(window.Audio,{construct(target,args){return new target(resolve(args[0]))}});
      addEventListener('error',event=>{
        if(event.message)failure=event.message.slice(0,160);
        else if(event.target?.tagName)failure='A game resource could not load.';
      },true);
      addEventListener('unhandledrejection',()=>failure='An asynchronous game action failed.');
      addEventListener('securitypolicyviolation',()=>failure='An external resource was blocked. Bundle the files locally.');
      for(const event of ['pointerdown','keydown','pointerup','keyup'])addEventListener(event,()=>send({kind:'played'}),true);
      let marked=new Set(),guides=false,last='';
      let bug;
      function measure(request){
        if(!document.body)return;
        const targets=[],seen=new Set();
        for(const el of document.querySelectorAll('button,a[href],input,select,[role="button"]')){
          if(el.disabled||el.hidden||el.type==='hidden')continue;
          const r=el.getBoundingClientRect();
          if(!r.width||!r.height||getComputedStyle(el).visibility==='hidden'||getComputedStyle(el).opacity==='0')continue;
          const name=(el.getAttribute('aria-label')||el.innerText||el.title||el.labels?.[0]?.innerText||(el.type==='submit'?el.value:'')||'').trim().slice(0,64);
          const w=Math.round(r.width),h=Math.round(r.height),flags=[];
          if(w<40||h<40)flags.push('Small');
          if(!name)flags.push('Unnamed');
          if(r.x<-.5||r.y<-.5||r.right>innerWidth+1||r.bottom>innerHeight+1)flags.push('Clipped');
          const cx=r.left+r.width/2,cy=r.top+r.height/2;
          const covered=cx>=0&&cy>=0&&cx<innerWidth&&cy<innerHeight&&!el.contains(document.elementFromPoint(cx,cy));
          const skip=el.tabIndex<0||!!el.closest('[inert]');
          if(covered)flags.push('Covered');
          if(skip)flags.push('Skipped by Tab');
          targets.push({id:el.id.slice(0,100),name,w,h,x:Math.round(r.x),y:Math.round(r.y),flags});
          if(guides){
            seen.add(el);
            const value=flags.length?'bad':'ok';
            if(el.getAttribute('data-pocket-guide')!==value)el.setAttribute('data-pocket-guide',value);
          }
          if(targets.length>=500)break;
        }
        for(const el of marked)if(!seen.has(el))el.removeAttribute('data-pocket-guide');
        marked=seen;
        const page=document.documentElement;
        const data={width:innerWidth,height:innerHeight,overflow:Math.max(0,page.scrollWidth-innerWidth),scroll:Math.max(0,page.scrollHeight-innerHeight),
          targets,canvas:document.querySelectorAll('canvas').length,error:missing?'Missing or external file: '+missing:failure,
          empty:!document.body.innerText.trim()&&!document.querySelector('canvas,svg,img,video,input')};
        const json=JSON.stringify(data);
        if(last!==json){send({kind:'measurement',data,request:typeof request==='number'?request:null});last=json}
      }
      addEventListener('message',event=>{
        if(bug&&event.source===parent&&event.data?.kind==='center'){
          bug.disabled=!!event.data.fixed;last='';measure();
        }
        if(event.source===parent&&event.data?.kind==='measure'){last='';measure(event.data.request)}
        if(event.source===parent&&event.data?.kind==='outlines'){guides=event.data.on;measure()}
      });
      document.write(markup);
      document.close();
      if(e.data.lesson){
        bug=document.createElement('style');
        bug.textContent='@media(max-width:400px){#play{position:relative;left:50vw;width:148px;transform:none}}';
        document.head.append(bug);
        bug.disabled=!!e.data.fixed;
      }
      const guide=document.createElement('style');
      guide.textContent='[data-pocket-guide]{outline:3px solid #77ffc4!important;outline-offset:-2px!important}[data-pocket-guide=bad]{outline-color:#ff5e58!important}';
      document.head.append(guide);
      if(e.data.colors){
        const sample=async()=>{
          const hues=await gamePalette().catch(()=>null);
          if(hues)send({kind:'colors',hues});
        };
        // Include delayed styles, fonts and canvas artwork without tracking gameplay.
        setTimeout(sample,250);
        setTimeout(sample,1400);
      }
      measure();addEventListener('resize',measure);setInterval(measure,400);
    }catch{send({kind:'failed'})}
  };
  send({kind:'ready'});
}
export function sandboxSource(){
  const policy="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: data:; style-src 'unsafe-inline' blob: data:; img-src blob: data:; media-src blob: data:; font-src blob: data:; connect-src blob: data:; worker-src blob:; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'";
  return '<!doctype html><meta http-equiv="Content-Security-Policy" content="'+policy+'"><script>('+launch.toString()+')('+gamePalette.toString()+','+probe.toString()+')<\/script>';
}
