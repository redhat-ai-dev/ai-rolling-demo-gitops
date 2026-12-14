import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { hidePostLoginBannerIfVisible } from "../support/auth";
import { createAuthenticatedSession } from "../support/browser-context";
import {
  expectRhdhContentVisible,
  openChatbot,
  selectDisplayMode,
  setChatbotPreference,
  type DisplayMode,
} from "../support/lightspeed-page";
import {
  expectScreenContextChipHidden,
  expectScreenContextPausedVisible,
  expectScreenContextRecordingVisible,
  pauseScreenContextChip,
  resumeScreenContextChip,
  screenContextChip,
} from "../support/screen-context";

/**
 * Screen context is only offered in overlay and dock-to-window.
 * Ported from overlay intelligent-assistant e2e without the fullscreen case.
 */
const SCREEN_CONTEXT_MODES = [
  "Overlay",
  "Dock to window",
] as const satisfies readonly DisplayMode[];

test.describe("Intelligent assistant screen context", () => {
  test.describe.configure({ mode: "serial", timeout: 5 * 60 * 1000 });

  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(10 * 60 * 1000);
    ({ context, page } = await createAuthenticatedSession(browser));
    await hidePostLoginBannerIfVisible(page);
  });

  test.afterAll(async () => {
    await context?.close();
  });

  for (const mode of SCREEN_CONTEXT_MODES) {
    test.describe(mode, () => {
      test.beforeEach(async () => {
        await page.goto("/catalog");
        await expectRhdhContentVisible(page);
        await openChatbot(page);
        await selectDisplayMode(page, mode);
        await expect(page.getByLabel("Chatbot", { exact: true })).toBeVisible({
          timeout: 30_000,
        });
        // The preference can persist across display modes.
        if ((await screenContextChip(page).count()) > 0) {
          await setChatbotPreference(page, "Screen context", false);
          await expectScreenContextChipHidden(page);
        }
      });

      // Assertions live in screen-context helpers.
      /* eslint-disable playwright/expect-expect */
      test("enabling screen context in Settings shows the recording chip", async () => {
        await expectScreenContextChipHidden(page);

        await setChatbotPreference(page, "Screen context", true);
        await expectScreenContextRecordingVisible(page);

        await setChatbotPreference(page, "Screen context", false);
        await expectScreenContextChipHidden(page);
      });

      test("chip pause/resume toggles Context: paused label", async () => {
        await setChatbotPreference(page, "Screen context", true);
        await expectScreenContextRecordingVisible(page);
        await pauseScreenContextChip(page);
        await expectScreenContextPausedVisible(page);

        await resumeScreenContextChip(page);
        await expectScreenContextRecordingVisible(page);

        await setChatbotPreference(page, "Screen context", false);
        await expectScreenContextChipHidden(page);
      });
      /* eslint-enable playwright/expect-expect */
    });
  }
});
