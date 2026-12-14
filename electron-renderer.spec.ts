import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright";
import { expect, test as browserTest } from "../support/fixtures";
import { SAMPLE_COMMAND, withCommandTimelinePlugin } from "../support/helpers/plugin-timeline";

const test = browserTest.extend({
  page: async ({ baseURL }, use) => {
    const profile = await mkdtemp(path.join(tmpdir(), "paseo-electron-qa-"));
    try {
      const app = await electron.launch({
        args: [process.env.PASEO_ELECTRON_QA_WINDOW!],
        env: { ...process.env, PASEO_ELECTRON_QA_PROFILE: profile },
      });
      try {
        const page = await app.firstWindow();
        await page.addInitScript(() => {
          Object.defineProperty(navigator, "languages", { value: ["en-US", "en"] });
        });
        const goto = page.goto.bind(page);
        page.goto = (url, options) => goto(new URL(url, baseURL).href, options);
        await use(page);
      } finally {
        await app.close();
      }
    } finally {
      await rm(profile, { recursive: true, force: true });
    }
  },
});

test("a plugin timeline card wraps a long command title in Electron", async ({ page }, info) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await withCommandTimelinePlugin(page, async () => {
    const card = page.getByTestId("sample-command-evidence");
    const title = card.getByTestId("sample-command-title");
    for (const width of [390, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(title).toHaveText(SAMPLE_COMMAND);
      const screenshot = info.outputPath(`command-card-${width}.png`);
      await card.screenshot({ path: screenshot });
      await info.attach(`command-card-${width}`, { path: screenshot, contentType: "image/png" });
      const layout = await title.evaluate((element) => {
        const row = element.parentElement!;
        const range = document.createRange();
        range.selectNodeContents(element);
        const lines = new Set<number>();
        for (const rect of range.getClientRects()) lines.add(rect.top);
        const rowRight = row.getBoundingClientRect().right;
        const textRight = range.getBoundingClientRect().right;
        return { overflow: Math.round(textRight - rowRight), lines: lines.size };
      });
      await info.attach(`command-layout-${width}`, {
        body: JSON.stringify(layout),
        contentType: "application/json",
      });
      expect(
        layout.overflow,
        `text pixels past the row's right edge at ${width}px`,
      ).toBeLessThanOrEqual(1);
      expect(layout.lines).toBeGreaterThan(1);
    }
    for (const id of ["short-title", "single-line", "code", "no-wrap"]) {
      const heightInLines = await card.getByTestId(`sample-${id}`).evaluate((element) => {
        return (
          element.getBoundingClientRect().height /
          Number.parseFloat(getComputedStyle(element).lineHeight)
        );
      });
      expect(heightInLines, id).toBe(1);
    }
    const codeScroll = card.getByTestId("sample-code-scroll");
    expect(
      await codeScroll.evaluate((element) => element.scrollWidth - element.clientWidth),
    ).toBeGreaterThan(0);
    const noWrap = card.getByTestId("sample-no-wrap");
    expect(
      await noWrap.evaluate((element) => element.scrollWidth - element.clientWidth),
    ).toBeGreaterThan(0);
  });
});
