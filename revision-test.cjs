const {chromium}=require('playwright'),fs=require('node:fs'),p=require('node:path'),assert=require('node:assert/strict');
const site=process.argv[2]||'http://127.0.0.1:41874/',out=fs.mkdtempSync(p.join(require('node:os').tmpdir(),'revision-'));
(async()=>{
  const b=await chromium.launch();
  console.log(out);
  try{
    const page=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:true});
    page.setDefaultTimeout(30000);
    const q=s=>page.locator(s),click=s=>q(s).click(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const shot=async name=>{
      if(!process.env.SAVE_SHOTS)return;
      await page.waitForTimeout(450);
      await page.screenshot({path:p.join(out,name+'.jpg'),quality:90,fullPage:true,timeout:90000});
    };
    const download=async s=>{const [d]=await Promise.all([page.waitForEvent('download'),click(s)]);const path=p.join(out,d.suggestedFilename());await d.saveAs(path);return path};
    await page.goto(site+'?demo');await click('#fullTest');await q('#report').waitFor();await shot('scan');
    assert.deepEqual(await q('#results span').allTextContents(),['3 warnings','1 warning','No warnings','No warnings']);
    await click('[data-panel=compare]');await click('#compareDemo');await q('#saveDiff').waitFor();
    assert.match(await q('#diff').innerText(),/4 flags cleared/);
    await click('#verifyRun');await click('#cancelJob');assert.equal(await q('.probe').count(),0);assert.equal(await q('#proofRows details').count(),0);
    await click('#verifyRun');await q('#proofRows details:nth-of-type(4)').waitFor({timeout:75000});await shot('proof');
    const json=JSON.parse(fs.readFileSync(await download('#saveDiff'),'utf8'));
    const data=json.run.rows.map(row=>[row.original.hits,row.revision.hits]);console.log(data);
    assert.deepEqual(data,[[0,2],[2,2],[2,2],[2,2]]);
    const html=await download('#evidence');
    const preview=await b.newPage();await preview.goto(require('node:url').pathToFileURL(html).href);
    assert.equal(await preview.locator('section').count(),4);assert.equal(await preview.locator('script').count(),0);
    assert.match(await preview.locator('body').innerText(),/0 → 2 of 2/);await preview.close();
    await page.setViewportSize({width:360,height:740});await shot('narrow');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await click('#loadRevision');await q('#report').waitFor();
    assert.match(await q('#summary').innerText(),/0 of 4/);await page.frameLocator('#display iframe').locator('#play').click();
    await page.frameLocator('#display iframe').locator('#light').click();
    await click('[data-panel=compare]');
    await q('#revision').setInputFiles({name:'empty.html',mimeType:'text/html',buffer:Buffer.from('<div></div>')});
    await q('#saveDiff').waitFor();
    assert.match(await q('#diff').innerText(),/Limited evidence/);assert(await q('#verifyRun').isHidden());
    await click('#back');await page.reload();await q('#getDemo').waitFor();assert.deepEqual(errors,[]);
    console.log('Compared sample and empty revision, verified cancellation, downloads, mobile and replay.');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
