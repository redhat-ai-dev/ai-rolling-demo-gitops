import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createAuthenticatedSession } from "../support/browser-context";

/**
 * Live AI Catalog page on the rolling demo / Kind CI stack (RHIDP-19700).
 * Config agents come from ai-catalog.entityProviders.ogx, so this does not
 * need a live OGX. Deny/allow RBAC stays in plugin-source tests: rolling demo
 * ships with permission.enabled=false.
 */
const ROUTER_TITLE = "FantaCo Router";
const ROUTER_DESCRIPTION =
  "Customer service router that classifies and transfers to specialists";
const ROUTER_HREF = "/catalog/default/airesource/ogx-agent-router";

function routerCard(page: Page) {
  return page.getByRole("link", {
    name: `View ${ROUTER_TITLE} details`,
    exact: true,
  });
}

async function openAiCatalog(page: Page): Promise<void> {
  await page.goto("/ai-catalog", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/ai-catalog(?:$|[?#])/);
  await expect(
    page.getByRole("heading", { name: "AI Catalog", exact: true }),
  ).toBeVisible({ timeout: 60_000 });
}

test.describe("AI Catalog", () => {
  test.describe.configure({ timeout: 7 * 60 * 1000 });

  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(10 * 60 * 1000);
    ({ context, page } = await createAuthenticatedSession(browser));
    await expect(
      page.getByRole("combobox", { name: "Search..." }),
    ).toBeVisible({ timeout: 60_000 });
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("shows the AI Catalog page", async () => {
    await openAiCatalog(page);

    const sidebar = page.getByRole("navigation", { name: "sidebar nav" });
    await expect(
      sidebar.getByRole("link", { name: "AI Catalog", exact: true }),
    ).toHaveAttribute("href", "/ai-catalog");
    await expect(page.getByRole("searchbox", { name: "Search" })).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Filters" }),
    ).toBeVisible();
    await expect(page.getByText(/^All \(\d+\)$/)).toBeVisible();
  });

  test("lists a configured agent and opens its entity", async () => {
    const filteredCatalog = `/ai-catalog?q=${encodeURIComponent(ROUTER_TITLE)}`;
    await page.goto(filteredCatalog, { waitUntil: "domcontentloaded" });

    await expect
      .poll(
        async () => {
          if (await routerCard(page).isVisible().catch(() => false)) {
            return true;
          }
          // Kind CI may open this spec before the OGX agent provider's first sync.
          await page.goto(filteredCatalog, { waitUntil: "domcontentloaded" });
          return routerCard(page).isVisible().catch(() => false);
        },
        {
          timeout: 3 * 60 * 1000,
          intervals: [2_000, 10_000],
          message:
            "FantaCo Router was not listed on /ai-catalog. " +
            "Config agents are ingested from ai-catalog.entityProviders.ogx.",
        },
      )
      .toBe(true);

    const card = routerCard(page);
    await expect(card).toHaveAttribute("href", ROUTER_HREF);
    // The card header sits above the link and intercepts a center click.
    await card.click({ force: true });

    await expect(page).toHaveURL(new RegExp(`${ROUTER_HREF}$`));
    await expect(
      page.getByRole("heading", { name: ROUTER_TITLE, exact: true }),
    ).toBeVisible({ timeout: 60_000 });
    const main = page.locator("main");
    await expect(main).toContainText(ROUTER_DESCRIPTION);
    await expect(main).toContainText("AiResource");
  });
});
