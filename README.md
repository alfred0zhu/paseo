# Composer alignment with a Markdown preview

Tested Paseo 0.21.3 on macOS arm64 with Chromium and an isolated Electron BrowserWindow. The probes use a temporary daemon, synthetic chat, a real local Markdown file and a temporary copy of Better Paseo 1.8.3. The Electron run exercises the shared renderer with a fresh profile. Packaged app startup, Windows, Linux and native mobile were outside this run.

- Baseline `a0e1cfce1da2dbf1a98b1a2290e12288db641528` with the regression cases added. Both cases failed as expected. Each real preview probe also failed.
- [Fix aab76fb](https://github.com/alfred0zhu/paseo/commit/aab76fbad8c0ddece7cb8e8991a837cd5a7d4547) and [app change log](packages/app/CHANGELOG.md). Both regression cases and both probes passed.

## Observations

Open the guide from a chat link with a draft present, drag the preview wider, reduce the viewport width from 1550 to 1380, restore the viewport and press Escape. The right panel and the controls above the composer are included in the measurement. Coordinates are CSS pixels. A positive overlap means the panel covers that many pixels of the composer. A negative value indicates free space. Reachability checks the element at the center of Send without submitting the draft.

| State | Original overlap | Fixed overlap | Fixed input width | Send reachable before / after |
| --- | ---: | ---: | ---: | --- |
| Closed | 0 | 0 | 820 | yes / yes |
| Open at 443 px | 238 | -60 | 667 | no / yes |
| Widen to 544 px | 339 | -60 | 566 | no / yes |
| Resize viewport to 1380 px | 424 | -60 | 396 | no / yes |
| Restore viewport and close | 0 | 0 | 820 | yes / yes |

Both renderers produced the same numbers and retained the draft. Raw geometry is in [Chromium before](before.txt), [Chromium after](web.txt), [Electron before](base-electron.txt) and [Electron after](electron.txt).

| Renderer | Before | After |
| --- | --- | --- |
| Chromium after resize | ![Chromium before](web-before.png) | ![Chromium after](web-after.png) |
| Electron after opening | ![Electron before](electron-before.png) | ![Electron after](electron-after.png) |

## Focused checks

Run from the Paseo repository root using Node 24.22.1. The regression tests simulate a preview changing the inline end padding of the timeline content and restoring its original value. To check the baseline, copy the updated composer spec onto the baseline tree before running the regression command.

```sh
npm run test:e2e --workspace=@getpaseo/app -- e2e/browser/composer-diff-stat.spec.ts --grep 'timeline preview' --workers=1 --retries=0
# 2 failed on baseline, 2 passed on fix (also included in the 8 below)
npm run test:e2e --workspace=@getpaseo/app -- e2e/browser/composer-diff-stat.spec.ts e2e/browser/chat-outline.spec.ts --grep 'timeline preview|composer diff stat|compact composer scrolls|hides the rail when a split|can be disabled from Chat settings' --workers=1 --retries=0
# 8 passed
npm exec --workspace=@getpaseo/app -- vitest run --project unit src/chat-rail/gutters.test.ts src/agent-stream/strategy-web.test.tsx --bail=1 --maxWorkers=1
# 24 passed
npm run test:browser --workspace=@getpaseo/app -- src/agent-stream/strategy-web.browser.test.tsx --bail=1
# 32 passed
npm run typecheck
npm run lint
npm run format -- --check
# All passed. Lint reported 0 warnings and 0 errors.
```

## Run the real preview probes

Use a disposable Paseo checkout on macOS. Set EVIDENCE_DIR to the absolute path of this evidence checkout and PLUGIN_COPY to a temporary copy of the trusted built plugin directory containing index.client.ts (tested at 6ce8e6bdffe4b8ae7e1c90691a4137f98e834c87). The probes approve this plugin in the test UI and remove it from the test daemon at the end.

```sh
npm ci
npm run build:server
npm run build --workspace=@getpaseo/expo-two-way-audio
npm exec -- playwright install chromium
npm exec -- install-electron
cp "$EVIDENCE_DIR"/preview*spec.ts packages/app/e2e/browser/
PASEO_PREVIEW_SOURCE="$PLUGIN_COPY" npm run test:e2e --workspace=@getpaseo/app -- e2e/browser/preview-probe.spec.ts --workers=1 --retries=0
# 1 failed on baseline, 1 passed on fix
E2E_DESKTOP_RUNTIME=1 PASEO_ELECTRON_QA_WINDOW="$EVIDENCE_DIR/window.cjs" PASEO_PREVIEW_SOURCE="$PLUGIN_COPY" npm run test:e2e --workspace=@getpaseo/app -- e2e/browser/preview-electron-probe.spec.ts --workers=1 --retries=0
# 1 failed on baseline, 1 passed on fix
```

There were no skipped tests in the focused runs. The full suite was not run.
