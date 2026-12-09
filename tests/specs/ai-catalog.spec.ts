import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { openAiCatalog } from "../support/ai-catalog-page";
import { createAuthenticatedSession } from "../support/browser-context";
import {
  airesourcePagePath,
  attachIdentityTokenCapture,
  fetchAiResourceEntities,
  getBackstageIdentityToken,
  ogxManagedAgents,
  type AiResourceEntity,
} from "../support/ogx-entity-provider";

test.describe("AI Catalog", () => {
  test.describe.configure({ timeout: 7 * 60 * 1000 });

  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(10 * 60 * 1000);
    ({ context, page } = await createAuthenticatedSession(browser, {
      onPage: attachIdentityTokenCapture,
    }));
    await expect(page.getByRole("combobox", { name: "Search..." })).toBeVisible({
      timeout: 60_000,
    });
    await expect
      .poll(async () => (await getBackstageIdentityToken(page)) ?? "", {
        timeout: 30_000,
        message: "Backstage identity token was not available after login",
      })
      .not.toEqual("");
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("AI Catalog page is installed", async () => {
    await openAiCatalog(page);

    const sidebar = page.getByRole("navigation", { name: "sidebar nav" });
    await expect(
      sidebar.getByRole("link", { name: "AI Catalog", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "AI Catalog", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "Search" })).toBeVisible();
    await expect(page.getByText(/^All \(\d+\)$/)).toBeVisible();
  });

  // Same list-or-open path as the OGX catalog UI check. Agents come from
  // app-config, so this does not need a live OGX.
  test("AI Catalog lists and opens a config agent entity", async () => {
    let agents: AiResourceEntity[] = [];
    await expect
      .poll(
        async () => {
          agents = ogxManagedAgents(await fetchAiResourceEntities(page));
          return agents.length;
        },
        {
          timeout: 3 * 60 * 1000,
          message:
            "Expected ogx-agent-* AiResource entities from ai-catalog.entityProviders.ogx. " +
            "If empty, values.yaml may still be under legacy boost.entityProviders.ogx.",
        },
      )
      .toBeGreaterThan(0);

    const router =
      agents.find((entity) => entity.metadata.name === "ogx-agent-router") ??
      agents[0];
    expect(router, "at least one OGX agent entity").toBeTruthy();

    await openAiCatalog(page);
    const listed = page.getByText(router.metadata.title ?? router.metadata.name, {
      exact: false,
    });
    if (
      await listed
        .first()
        .isVisible({ timeout: 15_000 })
        .catch(() => false)
    ) {
      await listed.first().click();
    } else {
      await page.goto(airesourcePagePath(router), {
        waitUntil: "domcontentloaded",
      });
    }
    await expect(page).toHaveURL(new RegExp(router.metadata.name, "i"));
    await expect(
      page.getByText(/FantaCo Router|agent/i).first(),
    ).toBeVisible({ timeout: 30_000 });
  });
});
