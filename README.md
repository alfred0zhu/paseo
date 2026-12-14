# Paseo plugin timeline text wrapping

The screenshots show a synthetic plugin rendered by Paseo's chat timeline with an isolated test daemon. The fixture uses a selectable React Native Web title beside an icon, a sample shell command with a long regex token, muted body text, and single-line and scrolling text controls.

## Browser evidence

macOS arm64, Node.js 24.22.1, Playwright 1.58.2, Chromium 145.0.7632.6.

| Source | Browser viewport | Title lines | Text beyond the row's right edge |
| --- | ---: | ---: | ---: |
| Base `57b308c` with the regression test | 390 × 900 | 2 | 1,514 px |
| Fix `eca7a7cd14524cf6d7314ffa8776bb4d3850b649` | 390 × 900 | 8 | 0 px |
| Fix `eca7a7cd14524cf6d7314ffa8776bb4d3850b649` | 1,100 × 900 | 5 | 0 px |

The base wraps at the space before the regex. The unbroken token still protrudes. With the fix the title fits, keyboard copy returns the exact command, and short text, single-line text, explicit no-wrap text, and the horizontally scrollable code sample pass their layout assertions.

[Compact before](web-before-390.png) · [Compact after](web-after-390.png) · [Wide after](web-after-1100.png)

## Electron evidence

Electron 44.12.2 on macOS arm64 loaded the desktop renderer bundle in an isolated BrowserWindow with its own profile. The base reproduced the same 1,514 px overflow and two title lines at 390 px. The fix produced eight lines at 390 px and five lines at 1,100 px, with zero text pixels past the row at either width.

[Compact before](electron-before-390.png) · [Compact after](electron-after-390.png) · [Wide after](electron-after-1100.png)

The baseline probe reported one expected failure. The fixed probe reported one pass, zero failures, and zero skips. The probe sets the test locale to English so the shared fixture can find the approval button. Its assertions cover layout and horizontal code scrolling. The Chromium test covers keyboard copy. Packaged desktop startup, other operating systems, native mobile, and other browser engines are outside these runtime checks.

## Reproduce

From the Paseo repository with the fix checked out:

```sh
npm ci
npm run build:server
npm run build --workspace=@getpaseo/expo-two-way-audio
npm exec -- playwright install chromium
npm run test:e2e --workspace=@getpaseo/app -- e2e/browser/plugin-timeline.spec.ts --workers=1 --retries=0 --max-failures=1
```

For the red run, check out `57b308c` in a separate checkout and apply only the two test-file changes from the fix commit. Run the same Playwright command with `--grep 'wraps and copies'`.

```text
Error: text pixels past the row's right edge at 390px
Expected: <= 1
Received:    1514
1 failed
```

The focused browser spec on the fix reported `7 passed`, with zero failures and zero skips.

```sh
npm exec -- vitest run packages/plugin/src/boundaries.test.ts packages/server/src/server/plugins/plugin-process.test.ts --bail=1 --maxWorkers=1
npm exec --workspace=@getpaseo/app -- vitest run --project unit src/plugins/timeline/view.test.tsx --bail=1
npm run typecheck
npm run lint
npm run format -- --check
```

```text
Test Files  2 passed (2)
     Tests  146 passed (146)

Test Files  1 passed (1)
     Tests  4 passed (4)

Found 0 warnings and 0 errors.
All matched files use the correct format.
```

For the macOS Electron probe, set `EVIDENCE_DIR` to the checkout of this evidence branch. Copy the probe into the Paseo E2E suite and run the following commands from the Paseo checkout.

```sh
npm exec -- install-electron
cp "$EVIDENCE_DIR/electron-renderer.spec.ts" packages/app/e2e/browser/plugin-timeline-electron-qa.spec.ts
E2E_DESKTOP_RUNTIME=1 PASEO_ELECTRON_QA_WINDOW="$EVIDENCE_DIR/electron-window.cjs" \
  npm run test:e2e --workspace=@getpaseo/app -- e2e/browser/plugin-timeline-electron-qa.spec.ts --workers=1 --retries=0
```

For the Electron red run, use the same base checkout with the two test-file changes applied.
