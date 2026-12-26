# Pocket Stage

## Try PocketStage in your browser

[Run the full sample without downloading a ZIP](https://4onv.github.io/pocket-stage/?test). Choose Compare, Test the fixed demo, then Replay both builds. The small phone should change from 0 to 2 delivered inputs. Save HTML report exports both the layout and replay results for offline review. For your own game, record a sequence in Replay before comparing a revision. Run `node revision-test.cjs https://4onv.github.io/pocket-stage/` to check this workflow.

[Open the tester](https://4onv.github.io/pocket-stage/) and choose Demo to download Mosslight-broken.zip. Upload the ZIP, then click the clipped Play warning. Under Widths, run the finder at 640 px high and try 380 and 381 px. Under Compare, download the fixed demo and upload it as a revision. The four opening warnings should clear and both controls should remain. Open revision to play the corrected menu.

Record clicks and game keys from the opening screen in Replay. Each size runs in a fresh frame. A delivered event does not establish game logic. Save your run and any reports before switching builds or restarting. Timing measures local browser callbacks, not physical device performance. Links are for visual testing. Use trusted HTML or ZIP files for analysis.

The Pages source lives under `docs/` on `codex/pages`. Run `node bench-test.cjs https://4onv.github.io/pocket-stage/` after installing Playwright and Chromium to exercise the browser workflow.

## Command line

Inspect a trusted HTML5 game ZIP, play the same actions across four viewport sizes and open a shareable offline report. No account, web server or game SDK is required.

## Run it

Use Node 22 or newer. Install the dependencies and Chromium once.

    npm install
    npx playwright install chromium
    npm test
    node stage.cjs demo --out example

Open example/index.html. The demo has a fixed-width scene and an undersized button on purpose, so the command exits with 1. Look at Small phone, then Desktop. The content fits only the second screen. Switch Targets off to see the player's view.

For your own game use a folder containing index.html or a ZIP of its contents.

    node stage.cjs path/to/build.zip --out release-review
    node stage.cjs path/to/build.zip --steps route.json --strict --out release-review

Use a new output directory outside the game. Each run replaces index.html and report.json in the output directory. STAGE_BROWSER can point to a local Chromium executable. The four profiles are 360 × 640, 390 × 844, 720 × 1280 and 1024 × 720 CSS pixels.

## Replay format

A route is a JSON array. Each step executes its fields in the order click, key, tap, wait, expect, label. A label captures a screenshot. A click uses touch on the three phone profiles. Tap uses a pair of viewport fractions from 0 to 1. Wait is milliseconds. Expect waits for a selector to be visible.

    [
      {"click":"#go","expect":"#pause","label":"Playing"},
      {"tap":[0.45,0.56],"wait":200,"label":"Steering"},
      {"click":"#pause","expect":"#go","label":"Paused"}
    ]

Four sample routes in routes/ correspond to the jam games. On failure the report preserves previous captures. Each profile starts with a clean browser context. Each report contains embedded screenshots and can be viewed offline. The JSON excludes image data.

## Interpretation

Exit 0 means no errors observed. Exit 1 means a missing resource, page exception, horizontal overflow or failed action, or a review item in strict mode. Exit 2 means the build or run could not be processed. Small targets, vertical scrolling, blocked requests and clipped controls warrant human review. The 40 px guide is a design choice. A browser test cannot verify that a game is fun, that canvas controls fit fingers or that sound works on a real phone.

Only use trusted local builds. Game scripts run in Chromium. ZIP data is expanded in memory. Requests routed through Playwright use an in-memory origin and external HTTP requests are blocked. This is a testing tool, not a security sandbox. Games needing online APIs, service workers or a specialized server may fail. Reports can include UI text, images, file names and error messages. Review them before sharing.

## Credits

Created with OpenAI Codex for GenHacks. Built with Node.js, JSZip, Playwright, Chromium and standard browser APIs. The example fixture was written for this project.
