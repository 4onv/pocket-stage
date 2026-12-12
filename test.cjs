const assert = require("node:assert/strict"),
  { readBuild, inspect, profiles } = require("./stage.cjs");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { chromium } = require("playwright"),
  JSZip = require("jszip");
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stage-fixture-")),
    file = path.join(dir, "demo.zip");
  try {
    const z = new JSZip();
    z.file("wrapped/index.html", "Bad entry path");
    fs.writeFileSync(file, await z.generateAsync({ type: "nodebuffer" }));
    await assert.rejects(readBuild(file), /wrapped/);
    z.file(
      "index.html",
      '<meta name="viewport" content="width=device-width"><button onclick="this.textContent=42">Try</button><script src="missing.js"></script>',
    );
    fs.writeFileSync(file, await z.generateAsync({ type: "nodebuffer" }));
    const valid = await readBuild(file);
    assert(valid.has("index.html"));
    const b = await chromium.launch({
      executablePath: process.env.STAGE_BROWSER || undefined,
    });
    try {
      const result = await inspect(b, valid, profiles[0], [
        { click: "button", label: "After tap" },
      ]);
      assert.equal(result.shots[1].targets[0].name, "42");
      assert(result.errors.some((x) => x.includes("missing.js")));
      const demo = await inspect(
        b,
        await readBuild(path.join(__dirname, "demo")),
        profiles[0],
        [],
      );
      assert(demo.errors.some((x) => x.includes("overflow")));
      assert(demo.notes.some((x) => x.includes("Small")));
    } finally {
      await b.close();
    }
    console.log(
      "PASS · wrapped entry, ZIP read, touch replay, missing file, overflow, target size",
    );
  } finally {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dir);
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
