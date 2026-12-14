import { expect, type Page } from "@playwright/test";

/** Either recording or paused chip (`aria-label` starts with Pause/Resume). */
export const screenContextChip = (page: Page) =>
  page.getByLabel(/^(Pause|Resume) screen context/);

export const screenContextRecordingChip = (page: Page) =>
  page.getByLabel(/^Pause screen context/);

export const screenContextPausedChip = (page: Page) =>
  page.getByLabel(/^Resume screen context/);

export async function expectScreenContextChipHidden(page: Page): Promise<void> {
  await expect(screenContextChip(page)).toHaveCount(0);
}

export async function expectScreenContextRecordingVisible(
  page: Page,
): Promise<void> {
  await expect(screenContextRecordingChip(page)).toBeVisible();
}

export async function expectScreenContextPausedVisible(
  page: Page,
): Promise<void> {
  await expect(screenContextPausedChip(page)).toBeVisible();
}

export async function pauseScreenContextChip(page: Page): Promise<void> {
  await screenContextRecordingChip(page).click();
}

export async function resumeScreenContextChip(page: Page): Promise<void> {
  await screenContextPausedChip(page).click();
}
