const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const url=process.argv[2]||'https://4onv.github.io/pocket-stage/';
const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'pocketstage-'));
(async()=>{
 const b=await chromium.launch();
 try{
 const page=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const q=s=>page.locator(s),f=s=>page.frameLocator('iframe').locator(s);
 const shot=async n=>{await page.waitForTimeout(300);await page.screenshot({path:path.join(root,n+'.png'),fullPage:true})};
 const download=async id=>{const [d]=await Promise.all([page.waitForEvent('download'),q(id).click()]);const name=path.join(root,d.suggestedFilename());await d.saveAs(name);return name};
 const upload=async file=>{const [choice]=await Promise.all([page.waitForEvent('filechooser'),q('#upload').click()]);await choice.setFiles(file);};
 await page.goto(url);await f('#play').waitFor();await page.evaluate(()=>document.fonts.ready);
 await shot('home');const zip=await download('#getDemo');await shot('download');
 assert(zip.endsWith('Mosslight-broken.zip'));
 await upload(zip);await q('#analysis').waitFor();await shot('scan');await q('#report').waitFor();await shot('results');
 console.log(await q('#checks').innerText());assert.deepEqual(await q('#results span').allTextContents(),['3 warnings','1 warning','No warnings','No warnings']);
 assert.match(await q('#issues').innerText(),/74 px/);
 const html=await download('#report');const review=await b.newPage({viewport:{width:1280,height:900}});
 await review.goto(pathToFileURL(html).href);assert.equal(await review.locator('section').count(),4);
 assert.match(await review.locator('body').innerText(),/Help \(32 × 26 px\) — Small/);
 await review.screenshot({path:path.join(root,'downloaded-report.png'),fullPage:true});await review.close();
 await q('#results button').nth(2).click();await q('#issues .ok').waitFor();await f('#play').click();await f('#light').click();
 await q('[data-w="360"]').click();assert.match(await f('#points').innerText(),/1 \/ 8/);
 await upload({name:'bad.zip',mimeType:'application/zip',buffer:Buffer.from('bad archive')});await q('#error').waitFor();
 await page.setViewportSize({width:360,height:740});await q('#back').click();await shot('mobile-home');await upload(zip);await q('#report').waitFor();await shot('mobile-result');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await upload({name:'other.html',mimeType:'text/html',buffer:Buffer.from('<button style="width:56px;height:50px">New</button>')});await q('#report').waitFor({state:'hidden'});await q('#report').waitFor();assert.match(await q('#summary').innerText(),/0 of 4/);
 await q('#restart').click();await q('#back').click();await f('#play').waitFor();assert(await q('#analysis').isHidden());
 console.log('Passed download, upload, report, state, recovery, mobile, alternative input and cancellation',errors);
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
