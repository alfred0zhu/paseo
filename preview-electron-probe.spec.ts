import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright";
import { expect, test as browserTest } from "../support/fixtures";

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

import { openAgentRoute, seedMockAgentWorkspace } from "../support/helpers/mock-agent";
import { connectNewWorkspaceDaemonClient } from "../support/helpers/new-workspace";
import { approveClientPluginsInUi } from "../support/helpers/plugin-execution-approval";
import { fillComposerDraft, expectComposerDraft } from "../support/helpers/composer";

test("Markdown link, preview drag and close", async ({ page }, info) => {
  info.setTimeout(65000);
  page.setDefaultTimeout(8000);
  const installer = await connectNewWorkspaceDaemonClient({ ownProjects: false });
  await installer.patchDaemonConfig({ pluginsEnabled: true });
  await installer.installDirectoryPlugin(process.env.PASEO_PREVIEW_SOURCE!);
  const agent = await seedMockAgentWorkspace({
    repoPrefix: "preview-",
    title: "Document preview",
    featureValues: {
      mockStreamingAssistantResponse: "Read [the guide](./guide.md) for details.",
      mockStreamingAssistantIntervalMs: 5,
    },
  });
  try {
    await writeFile(
      join(agent.cwd, "guide.md"),
      "# Project guide\n\n## Preview layout\n\nThe chat stays visible while you read a document.\n\n| Section | Status |\n| --- | --- |\n| Overview | Ready |\n| Examples | Ready |\n",
    );
    await page.setViewportSize({ width: 1550, height: 880 });
    await openAgentRoute(page, agent);
    await approveClientPluginsInUi(page, ["better-paseo"]);
    await agent.client.sendAgentMessage(agent.agentId, "Show the project guide.");
    await agent.client.waitForFinish(agent.agentId, 30000);
    const input = page.getByTestId("message-input-root");
    const pill = page.getByTestId("composer-track-scroll");
    const panel = page.getByTestId("details-side");
    const link = page.getByText("the guide", { exact: true }).last();
    await expect(link).toBeVisible();
    await fillComposerDraft(page, "Keep this draft while reading the guide.");
    const measure = async (name: string) => {
      await page.waitForTimeout(650);
      const field = await input.boundingBox(),
        track = await pill.boundingBox(),
        side = (await panel.isVisible()) ? await panel.boundingBox() : null;
      const scroll = await page.getByTestId("agent-chat-scroll").evaluate((e) => {
        const c = e.firstElementChild as HTMLElement;
        const b = c.getBoundingClientRect();
        const s = getComputedStyle(c);
        return [
          b.left + parseFloat(s.paddingLeft),
          b.right - parseFloat(s.paddingRight),
          c.style.paddingRight,
        ];
      });
      const send = page.getByRole("button", { name: "Send message", exact: true }).first();
      const reachable = await send.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
      });
      const overlap = side ? Math.round(field!.x + field!.width - side.x) : 0;
      console.log(
        "PROBE",
        name,
        JSON.stringify({ field, track, side, scroll, overlap, reachable }),
      );
      const viewport = page.viewportSize()!;
      await page.screenshot({
        path: info.outputPath(name + ".png"),
        clip: { x: 320, y: 36, width: viewport.width - 320, height: viewport.height - 36 },
      });
      expect.soft(overlap).toBeLessThanOrEqual(0);
      expect.soft(reachable).toBe(true);
      expect.soft(track!.x).toBeCloseTo(field!.x);
      return field;
    };
    const before = await measure("closed");
    await link.click();
    await expect(panel).toBeVisible();
    await page.mouse.move(450, 450);
    await measure("open");
    const edge = await page.getByTestId("details-side-edge").boundingBox();
    await page.mouse.move(edge!.x + edge!.width / 2, edge!.y + 220);
    await page.mouse.down();
    await page.mouse.move(edge!.x - 95, edge!.y + 220, { steps: 12 });
    await page.mouse.up();
    await page.mouse.move(450, 450);
    await measure("dragged");
    await page.setViewportSize({ width: 1380, height: 880 });
    await measure("resized");
    await page.setViewportSize({ width: 1550, height: 880 });
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    expect(await measure("restored")).toEqual(before);
    await expectComposerDraft(page, "Keep this draft while reading the guide.");
  } finally {
    await agent.cleanup();
    await installer.removePlugin("better-paseo");
    await installer.close();
  }
});
