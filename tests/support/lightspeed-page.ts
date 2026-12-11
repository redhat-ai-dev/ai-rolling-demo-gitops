import { expect, type Page } from "@playwright/test";

export type DisplayMode = "Overlay" | "Dock to window" | "Fullscreen";

/** Default chat model for e2e tests (CI uses OpenAI gpt-5.4-mini). */
export const DEFAULT_CHAT_MODEL = "gpt-5.4-mini";

const SETTINGS_MENU_ITEM_NAME = /^Settings(?: New)?$/;

export function chatModelSelector(page: Page) {
  return page.getByRole("button", { name: "Chatbot selector" });
}

/** Opens the model dropdown and selects a model; no-op if already selected. */
export async function selectChatModel(
  page: Page,
  modelName: string = DEFAULT_CHAT_MODEL,
): Promise<void> {
  const dropdown = chatModelSelector(page);
  await expect(dropdown).toBeVisible({ timeout: 60_000 });

  if ((await dropdown.textContent())?.includes(modelName)) {
    return;
  }

  const menuitem = page.getByRole("menuitem", { name: modelName });
  if (!(await menuitem.isVisible())) {
    await dropdown.click();
  }
  await menuitem.click();
  await expect(dropdown).toContainText(modelName);
}

export async function openChatbot(page: Page): Promise<void> {
  const chatbot = page.getByLabel("Chatbot", { exact: true });
  if (await chatbot.isVisible().catch(() => false)) {
    return;
  }

  const closeFab = page.getByRole("button", {
    name: "Close intelligent assistant",
  });
  if (!(await closeFab.isVisible().catch(() => false))) {
    await page
      .getByRole("button", { name: "Open intelligent assistant" })
      .click();
  }
  await expect(chatbot).toBeVisible({ timeout: 30_000 });
}

function chatbotHeaderOptions(page: Page) {
  return page
    .locator(".pf-chatbot__header")
    .getByRole("button", { name: "Options" });
}

export async function openSettingsPanel(page: Page): Promise<void> {
  await chatbotHeaderOptions(page).click();
  await page.getByRole("menuitem", { name: SETTINGS_MENU_ITEM_NAME }).click();
}

export async function closeSettingsPanel(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Close MCP settings" }).click();
}

export async function setChatbotPreference(
  page: Page,
  name: "Pinned chats" | "Saved prompts" | "Screen context",
  enabled: boolean,
): Promise<void> {
  await openSettingsPanel(page);
  const preferenceSwitch = page.getByRole("switch", { name, exact: true });

  if ((await preferenceSwitch.isChecked()) !== enabled) {
    // PatternFly overlays the switch input; click the control inside its label.
    await page
      .locator("label")
      .filter({ has: preferenceSwitch })
      .locator("span")
      .first()
      .click();
  }

  await expect(preferenceSwitch).toBeChecked({ checked: enabled });
  await closeSettingsPanel(page);
}

export async function selectDisplayMode(
  page: Page,
  mode: DisplayMode,
): Promise<void> {
  await chatbotHeaderOptions(page).click();
  await page.getByRole("menuitem", { name: mode }).click();
}

export async function openChatHistoryDrawer(page: Page): Promise<void> {
  const chatHistoryMenu = page.getByRole("button", {
    name: "Chat history menu",
  });
  const expandHistory = page.getByRole("button", {
    name: "Expand chat history",
  });

  if (await chatHistoryMenu.isVisible()) {
    await chatHistoryMenu.click();
  } else if (await expandHistory.isVisible()) {
    await expandHistory.click();
  }
}

export async function closeChatHistoryDrawer(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Close drawer panel" }).click();
}

export async function expectRhdhContentVisible(
  page: Page,
  visible = true,
): Promise<void> {
  const shell = page
    .getByText(/welcome back!/i)
    .or(page.locator("h1").filter({ hasText: "Catalog" }));

  if (visible) {
    await expect(shell).toBeVisible({ timeout: 30_000 });
  } else {
    await expect(shell).toBeHidden({ timeout: 30_000 });
  }
}

/** Opens Lightspeed chatbot in fullscreen from the RHDH shell (avoids /lightspeed route). */
export async function openChatbotFullscreen(page: Page): Promise<void> {
  await expectRhdhContentVisible(page);
  await openChatbot(page);
  await selectDisplayMode(page, "Fullscreen");
}

/** Opens fullscreen chatbot from the RHDH shell and selects the default model. */
export async function openChatbotFullscreenWithModel(
  page: Page,
  modelName: string = DEFAULT_CHAT_MODEL,
): Promise<void> {
  await openChatbotFullscreen(page);
  await selectChatModel(page, modelName);
}

export async function expectChatbotControlsVisible(page: Page): Promise<void> {
  await expect(page.locator(".pf-chatbot__header")).toBeVisible();
  await expect(chatbotHeaderOptions(page)).toBeVisible();
}

export async function verifyDisplayModeMenuOptions(page: Page): Promise<void> {
  await chatbotHeaderOptions(page).click();
  const displayModeMenu = page
    .getByRole("menu")
    .filter({
      has: page.getByRole("menuitem", { name: "Display mode" }),
    })
    .first();

  await expect(displayModeMenu).toBeVisible();
  await expect(
    displayModeMenu.getByRole("menuitem", { name: "Display mode" }),
  ).toBeDisabled();

  for (const name of ["Overlay", "Dock to window", "Fullscreen"]) {
    await expect(displayModeMenu.getByRole("menuitem", { name })).toBeVisible();
  }

  await expect(
    page.getByRole("menuitem", { name: SETTINGS_MENU_ITEM_NAME }),
  ).toBeVisible();

  await page.keyboard.press("Escape");
}

export async function expectChatInputAreaVisible(page: Page): Promise<void> {
  await expect(
    page.getByRole("textbox", { name: "Enter a prompt." }),
  ).toBeVisible();
}

/**
 * Asserts chat-history drawer chrome is present.
 * Does not require empty history — the shared nightly Keycloak user often has
 * leftover conversations from prior runs.
 */
export async function expectChatHistoryDrawer(page: Page): Promise<void> {
  const savedPromptsHeading = page.getByRole("heading", {
    name: /Saved prompts/,
  });
  if (!(await savedPromptsHeading.isVisible())) {
    await setChatbotPreference(page, "Saved prompts", true);
  }

  await expect(savedPromptsHeading).toBeVisible();

  for (const { name, exact } of [
    { name: "Pinned chats" },
    { name: "Chats", exact: true },
  ]) {
    await expect(
      page.getByRole("heading", exact ? { name, exact: true } : { name }),
    ).toBeVisible();
  }

  await expect(page.getByRole("button", { name: "New chat" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Close drawer panel" }),
  ).toBeVisible();
}

export async function expectConversationArea(
  page: Page,
  mode: DisplayMode,
): Promise<void> {
  const messageLog = page.getByLabel("Scrollable message log");
  const expectedDisplayName = process.env.RHDH_DISPLAY_NAME?.trim();

  await expect(
    messageLog.getByRole("heading", { name: /Info alert: Important/i }),
  ).toBeVisible();
  await expect(messageLog.getByText(/AI technology/)).toBeVisible();
  const greetingHeading = messageLog.getByRole("heading", { level: 1 });
  if (expectedDisplayName) {
    await expect(greetingHeading).toContainText(`Hello, ${expectedDisplayName}`);
  } else {
    // In real clusters the greeting uses the authenticated profile display name.
    await expect(greetingHeading).toContainText(/Hello,\s+/i);
  }
  await expect(greetingHeading).toContainText(/How can I help you today\?/i);

  const promptButtons = messageLog.getByRole("button");
  const promptCount = await promptButtons.count();
  // Prompt cards can be absent when a prior conversation is restored.
  if (promptCount > 0) {
    expect(promptCount).toBeGreaterThanOrEqual(1);
    if (mode === "Dock to window") {
      expect(promptCount).toBeGreaterThanOrEqual(2);
    } else if (mode === "Fullscreen") {
      expect(promptCount).toBeGreaterThanOrEqual(3);
    }
  }
}
