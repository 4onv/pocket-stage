// Run with node pages-test.cjs [url] after installing the repository's Playwright dependency.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.argv[2] || 'https://4onv.github.io/pocket-stage/';
(async()=>{
  const browser=await chromium.launch();
  try {
    const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'no-preference'});
    const q=s=>page.locator(s), frame=s=>page.frameLocator('iframe').locator(s);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://demo.example.org/**',route=>route.fulfill({contentType:'text/html',body:'<button onclick="this.innerText=42">Start</button>'}));
    await page.goto(url,{waitUntil:'load'});
    await frame('#play').waitFor();
    await q('#url').fill('invalid url');
    await q('#url').press('Enter');
    await q('#error').waitFor();
    await q('#url').fill('demo.example.org/game');
    assert(await q('#error').isHidden());
    await q('#preview').click();
    await frame('button').click();
    assert(await q('#save').isHidden());
    assert.equal(await q('iframe').getAttribute('sandbox'),'allow-scripts');
    for(const [w,h] of [[360,640],[390,844],[1024,768],[1440,900]]){
      await q('[data-w="'+w+'"]').click();
      assert.equal(await frame('button').innerText(),'42');
      assert.deepEqual(await frame('body').evaluate(()=>[innerWidth,innerHeight]),[w,h]);
      assert.match(await q('#measure').innerText(),/Visual preview only/);
    }
    await q('#tryDemo').click();
    await q('#issues').getByText(/Clipped/).waitFor();
    assert.match(await q('#explain').innerText(),/74 px/);
    await q('#repair').click();
    await q('#issues').getByText(/No layout warnings/).waitFor();
    await frame('#play').click();
    await frame('#light').click();
    await q('[data-w="1024"]').click();
    assert.match(await frame('#points').innerText(),/1 \/ 8/);
    await page.clock.install();
    await q('#back').click();
    await page.clock.fastForward(1500);
    assert.equal(await q('[data-w][aria-pressed=true]').getAttribute('data-w'),'1024');
    await page.clock.fastForward(550);
    assert.equal(await q('[data-w][aria-pressed=true]').getAttribute('data-w'),'1440');
    await q('#rotate').click();
    await page.clock.fastForward(2500);
    assert.equal(await q('[data-w][aria-pressed=true]').getAttribute('data-w'),'1440');
    assert.deepEqual(errors,[]);
    console.log('Passed link input, all four viewport dimensions, persistent state, menu regression, recovery and auto-switch.');
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
