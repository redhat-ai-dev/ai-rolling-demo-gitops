import { expect, type Page } from "@playwright/test";

export async function openAiCatalog(page: Page): Promise<void> {
  await page.goto("/ai-catalog", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/ai-catalog/, { timeout: 60_000 });
}

export function catalogQueryParam(page: Page, key: string): string | null {
  return new URL(page.url()).searchParams.get(key);
}
