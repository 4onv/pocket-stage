const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const url=process.argv[2]||'http://127.0.0.1:41874/',root=process.argv[3]||fs.mkdtempSync(path.join(require('os').tmpdir(),'colors-'));
(async()=>{
const browser=await chromium.launch();
try{
const p=await browser.newPage({viewport:{width:1366,height:820}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.setDefaultTimeout(15000);
const q=s=>p.locator(s),frame=s=>p.frameLocator('#display iframe').locator(s);
const hue=()=>p.evaluate(()=>document.body.style.getPropertyValue('--game-hue'));
const shot=name=>p.screenshot({path:path.join(root,name+'.png'),fullPage:true,animations:'disabled'});
const upload=async(file)=>{await q('#file').setInputFiles(file);await q('#report').waitFor({state:'hidden'});await q('#scanFrame').waitFor({state:'attached'})};
const file=(name,html)=>({name:name+'.html',mimeType:'text/html',buffer:Buffer.from(html)});
await p.goto(url);await frame('#play').waitFor();
const [zip]=await Promise.all([p.waitForEvent('download'),q('#getDemo').click()]);
const demo=path.join(root,zip.suggestedFilename());await zip.saveAs(demo);
await upload(demo);assert(await q('#rotate').isHidden());
await q('[data-w="1024"]').click();
await frame('#play').click();await frame('#light').click();
await q('#report').waitFor();
assert.deepEqual(await q('#results span').allTextContents(),['3 warnings','1 warning','No warnings','No warnings']);
assert.equal(await q('#scanFrame').count(),0);
assert.equal(await q('#display iframe').getAttribute('width'),'1024');
assert.match(await frame('#points').innerText(),/1 \/ 8/);
assert.match(await q('#measure').innerText(),/Live/);
assert(await q('#colors').isVisible());
assert(await hue());console.log('Mosslight',await hue());await shot('moss');
await q('#restart').click();await q('#report').waitFor({state:'hidden'});await q('#report').waitFor();
assert.equal(await q('#display iframe').getAttribute('width'),'1024');
await q('[data-w="360"]').click();await p.waitForTimeout(400);await shot('menu');
await q('#colors').click();assert(!await q('body.matched').count());await q('#colors').click();assert(await q('body.matched').count());
const game=bg=>'<style>body{margin:0;display:grid;place-items:center;height:100vh;background:'+bg+'}button{background:#210729;color:white;font:30px sans-serif;padding:16px 40px;border-radius:12px;border:0}</style><button>Play</button>';
await upload(file('Sunset',game('linear-gradient(#ff5400,#b81c56)')));await q('#report').waitFor();
const sunset=Number(await hue());console.log('Sunset',sunset);assert(sunset<40||sunset>322);await shot('sunset');
await q('#expand').click();assert(await q('body.matched.big').count());await q('#expand').click();
await upload(file('Blue','<style>body{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas><script>const c=document.querySelector("canvas").getContext("2d");c.fillStyle="#1842ec";c.fillRect(0,0,300,150)</script>'));
await q('#report').waitFor();const blue=Number(await hue());console.log('Canvas',blue);assert(blue>210&&blue<250);
await p.setViewportSize({width:360,height:740});await shot('blue');
await upload(file('No palette','<button>Next</button>'));await q('#report').waitFor();assert.equal(await hue(),'');assert(await q('#colors').isHidden());
await upload(file('Cancel',game('red')));await q('#back').click();assert.equal(await q('#scanFrame').count(),0);
assert(await q('#rotate').isVisible());assert.equal(await hue(),'');assert.deepEqual(errors,[]);
console.log('Passed interaction during scan, manual size, restart, toggle, colors, fallback and cancellation.');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
