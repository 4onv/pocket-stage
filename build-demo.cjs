// Rebuild the playable demo with real CSS regressions baked into the ZIP.
const JSZip=require('jszip'),p=require('node:path'),fs=require('node:fs');
(async()=>{
  const docs=p.join(__dirname,'docs');
  const zip=await JSZip.loadAsync(fs.readFileSync(p.join(docs,'Mosslight.zip')));
  let html=await zip.file('index.html').async('string');
  html=html.replace('</style>',`
#help{position:absolute;top:18px;right:18px;width:64px;height:56px;border:2px solid #ffeea1;border-radius:9px;background:#02291f;color:#fff8be;font-size:25px;padding:0}
@media(max-width:480px){#help{width:32px;height:26px;font-size:17px}}
@media(max-width:380px){#play{position:relative;left:50vw;width:148px;transform:none}}
</style>`).replace('<h1>Mosslight</h1>',`<h1>Mosslight</h1>
  <button id="help" onclick="const note=document.getElementById('result');note.textContent=note.textContent?'':'Catch 8 lights in 20 seconds'">Help</button>`);
  zip.file('index.html',html);
  fs.writeFileSync(p.join(docs,'Mosslight-broken.zip'),await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
  zip.file('index.html',html.replace(/@media\(max-width:(480|380)px\)\{#(help|play)\{[^}]*\}\}/g,''));
  fs.writeFileSync(p.join(docs,'Mosslight-fixed.zip'),await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
})();
