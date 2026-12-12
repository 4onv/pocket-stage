#!/usr/bin/env node
"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const { chromium } = require("playwright"),
  JSZip = require("jszip");
const profiles = [
  ["Small phone", 360, 640],
  ["Tall phone", 390, 844],
  ["Jam portrait", 720, 1280],
  ["Desktop", 1024, 720],
];
const types = {
  html: "text/html; charset=utf-8",
  js: "application/javascript",
  mjs: "application/javascript",
  css: "text/css",
  json: "application/json",
  wasm: "application/wasm",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
  wav: "audio/wav",
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
  woff2: "font/woff2",
  ico: "image/x-icon",
};
const origin = "https://stage.invalid";
async function readBuild(input) {
  const files = new Map();
  if (fs.statSync(input).isDirectory()) {
    function walk(rel) {
      for (const ent of fs.readdirSync(path.join(input, rel), {
        withFileTypes: true,
      })) {
        if (
          ent.isSymbolicLink() ||
          ent.name.startsWith(".") ||
          ent.name === "node_modules"
        )
          continue;
        const key = path.posix.join(rel, ent.name);
        if (ent.isDirectory()) walk(key);
        else if (ent.isFile())
          files.set(key, fs.readFileSync(path.join(input, key)));
      }
    }
    walk("");
  } else {
    const zip = await JSZip.loadAsync(fs.readFileSync(input), {
      checkCRC32: true,
    });
    for (const entry of Object.values(zip.files)) {
      if (entry.dir) continue;
      if (
        entry.name !== entry.unsafeOriginalName ||
        entry.name.startsWith("/") ||
        entry.name.includes("\\")
      )
        throw Error("Use relative paths inside the ZIP");
      files.set(entry.name, await entry.async("nodebuffer"));
    }
  }
  if (!files.has("index.html")) {
    const nested = [...files.keys()].find((x) => /(^|\/)index\.html$/i.test(x));
    throw Error(
      "Expected index.html at the root. " +
        (nested
          ? "Found " +
            nested +
            ". Zip the contents of its folder with a lowercase entry point."
          : "Add a web entry point."),
    );
  }
  return files;
}
async function inspect(browser, files, [name, width, height], steps) {
  const touch = name !== "Desktop";
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    serviceWorkers: "block",
    acceptDownloads: false,
  });
  const errors = new Set(),
    notes = new Set();
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(2800);
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) {
        notes.add("External request blocked at " + url.hostname);
        return route.abort();
      }
      let file;
      try {
        file = decodeURIComponent(url.pathname.slice(1)) || "index.html";
      } catch {
        return route.abort();
      }
      const body = files.get(file);
      if (!body) {
        if (file !== "favicon.ico") errors.add("Missing file · " + file);
        return route.fulfill({ status: 404, body: "" });
      }
      await route.fulfill({
        body,
        contentType:
          types[file.split(".").pop().toLowerCase()] ||
          "application/octet-stream",
      });
    });
    page.on("pageerror", (e) => errors.add(e.message.slice(0, 180)));
    page.on("dialog", (d) => {
      notes.add("Browser dialog interrupted the game");
      d.dismiss().catch(() => {});
    });
    await page.goto(origin + "/index.html", {
      waitUntil: "load",
      timeout: 12000,
    });
    await page.waitForTimeout(220);
    const shots = [];
    async function capture(label) {
      const data = await page.evaluate(() => {
        const doc = document.documentElement;
        const targets = [
          ...document.querySelectorAll(
            "button,a[href],input,select,[role=button]",
          ),
        ]
          .filter(
            (el) =>
              !el.disabled &&
              el.checkVisibility({
                visibilityProperty: true,
                opacityProperty: true,
              }),
          )
          .map((el) => {
            const r = el.getBoundingClientRect(),
              name = (
                el.getAttribute("aria-label") ||
                el.innerText ||
                el.title ||
                el.value ||
                ""
              )
                .trim()
                .slice(0, 64);
            return {
              x: Math.round(r.x),
              y: Math.round(r.y),
              w: Math.round(r.width),
              h: Math.round(r.height),
              name,
            };
          })
          .filter((t) => t.w && t.h);
        return {
          x: doc.scrollWidth - doc.clientWidth,
          y: doc.scrollHeight - doc.clientHeight,
          viewport: innerWidth,
          targets,
          scaleX: visualViewport.width,
          scaleY: visualViewport.height,
          empty:
            !document.body.innerText.trim() &&
            !document.querySelector("canvas,svg,img,video"),
          canvas: document.querySelectorAll("canvas").length,
        };
      });
      if (data.x > 1)
        errors.add(label + " · Horizontal overflow " + data.x + "px");
      if (data.y > 1)
        notes.add(label + " · Page scrolls " + data.y + "px vertically");
      if (data.empty)
        notes.add(label + " · No visible text or game surface detected");
      if (data.viewport !== width)
        notes.add(
          label +
            " · Layout width " +
            data.viewport +
            "px. Check the viewport meta tag.",
        );
      for (const t of data.targets) {
        // Convert CSS layout coordinates to screenshot coordinates on zoomed mobile pages.
        t.x = Math.round((t.x * width) / data.scaleX);
        t.y = Math.round((t.y * height) / data.scaleY);
        t.w = Math.round((t.w * width) / data.scaleX);
        t.h = Math.round((t.h * height) / data.scaleY);
        t.flags = [];
        if (t.w < 40 || t.h < 40) t.flags.push("Small");
        if (!t.name) t.flags.push("Unnamed");
        if (
          t.x < 0 ||
          t.y < 0 ||
          t.x + t.w > width + 1 ||
          t.y + t.h > height + 1
        )
          t.flags.push("Clipped");
        if (t.flags.length)
          notes.add(
            label +
              " · " +
              t.flags.join(" / ") +
              " · " +
              (t.name || "control") +
              " (" +
              t.w +
              " × " +
              t.h +
              ")",
          );
      }
      const image = await page.screenshot({ type: "png" });
      shots.push({
        label,
        targets: data.targets,
        canvas: data.canvas,
        image: image.toString("base64"),
      });
    }
    await capture("Launch");
    for (const step of steps) {
      try {
        if (step.click) {
          const el = page.locator(step.click);
          touch ? await el.tap() : await el.click();
        }
        if (step.key) await page.keyboard.press(step.key);
        if (step.tap) {
          const [x, y] = step.tap;
          touch
            ? await page.touchscreen.tap(x * width, y * height)
            : await page.mouse.click(x * width, y * height);
        }
        if (step.wait) await page.waitForTimeout(step.wait);
        if (step.expect)
          await page.locator(step.expect).waitFor({ state: "visible" });
        if (step.label) await capture(step.label);
      } catch (e) {
        errors.add((step.label || "Input") + " · " + e.message.split("\n")[0]);
        break;
      }
    }
    return {
      name,
      width,
      height,
      shots,
      errors: [...errors],
      notes: [...notes],
    };
  } finally {
    await context.close();
  }
}
async function main([input, ...args]) {
  if (!input || input === "--help") {
    console.log(
      "node stage.cjs BUILD.zip [--out report] [--steps route.json] [--strict]",
    );
    return;
  }
  const option = (key, fallback) =>
    args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
  const out = option("--out", "report"),
    steps = JSON.parse(
      fs.readFileSync(
        option("--steps", path.join(__dirname, "empty.json")),
        "utf8",
      ),
    );
  if (fs.statSync(input).isDirectory()) {
    const rel = path.relative(path.resolve(input), path.resolve(out));
    if (
      !rel ||
      (!rel.startsWith(".." + path.sep) &&
        rel !== ".." &&
        !path.isAbsolute(rel))
    )
      throw Error("Choose an output folder outside the game.");
  }
  const prior = path.join(out, "index.html");
  if (
    fs.existsSync(prior) &&
    !fs
      .readFileSync(prior, "utf8")
      .includes("<title>Pocket Stage • Build review</title>")
  )
    throw Error("Output contains another index.html. Choose a fresh folder.");
  const files = await readBuild(input);
  const browser = await chromium.launch({
    executablePath: process.env.STAGE_BROWSER || undefined,
  });
  const results = [];
  try {
    for (const p of profiles) {
      const r = await inspect(browser, files, p, steps);
      results.push(r);
      console.log(
        p[0] +
          "  " +
          r.errors.length +
          " errors, " +
          r.notes.length +
          " checks",
      );
    }
  } finally {
    await browser.close();
  }
  const report = {
    game: path.basename(input),
    count: files.size,
    bytes: [...files.values()].reduce((s, f) => s + f.length, 0),
    results,
  };
  const html = fs
    .readFileSync(path.join(__dirname, "viewer.html"), "utf8")
    .replace("/*REPORT*/null", () =>
      JSON.stringify(report).replace(/</g, "\\u003c"),
    );
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "index.html"), html);
  fs.writeFileSync(
    path.join(out, "report.json"),
    JSON.stringify(report, (k, v) => (k === "image" ? undefined : v), 2),
  );
  console.log("Saved " + path.join(out, "index.html"));
  if (
    results.some(
      (r) => r.errors.length || (args.includes("--strict") && r.notes.length),
    )
  )
    process.exitCode = 1;
}
module.exports = { readBuild, inspect, profiles };
if (require.main === module)
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 2;
  });
