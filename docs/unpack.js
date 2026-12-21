// Read archive metadata and inflate off the UI thread. Never extract to disk.
importScripts('vendor/fflate.js');
const limit=60*1024*1024;
self.onmessage=async ({data:file})=>{
  try{
    const zip=/\.zip$/i.test(file.name);
    if(!zip&&!/\.html?$/i.test(file.name))throw Error('Choose an HTML file or a ZIP of a web game.');
    if(!file.size)throw Error('This file is empty. Choose a complete game build.');
    if(file.size>25*1024*1024)throw Error('This file is over 25 MB. Try a smaller web build.');
    const bytes=new Uint8Array(await file.arrayBuffer());
    let data, total=0, count=0;
    if(zip){
      try{
        data=fflate.unzipSync(bytes,{filter(entry){
          if(entry.name.endsWith('/')||entry.name.includes('__MACOSX/')||entry.name.split('/').some(p=>p.startsWith('._')))return false;
          if(/(^\/|\\|(^|\/)\.\.(\/|$)|^[a-z]+:)/i.test(entry.name))throw Error('Use relative file paths inside your ZIP.');
          total+=entry.originalSize;
          if(++count>1200||total>limit)throw Error('This game exceeds 60 MB unpacked or 1,200 files.');
          return true;
        }});
      }catch(error){
        if(/^(Use relative|This game exceeds)/.test(error.message))throw error;
        throw Error('Unable to read the ZIP. Use an unencrypted ZIP of the game folder.');
      }
    }else data={'index.html':bytes};
    const names=Object.keys(data);
    const entries=names.filter(n=>/(^|\/)index\.html?$/i.test(n)).sort((a,b)=>a.split('/').length-b.split('/').length);
    if(!entries.length)throw Error('No index.html found. Zip the game folder with its index.html and assets.');
    if(entries.length>1&&entries[0].split('/').length===entries[1].split('/').length)throw Error('Found multiple games. Zip one folder with a single index.html at its root.');
    const entry=entries[0];
    if(!new TextDecoder().decode(data[entry]).trim())throw Error('The HTML page is empty. Try a different build.');
    const files=Object.entries(data);
    postMessage({entry,files},Array.from(new Set(files.map(([,v])=>v.buffer))));
  }catch(err){postMessage({error:err.message})}
};
