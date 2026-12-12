import { expect, test, type Page } from "@playwright/test";

async function openWelcome(page: Page) {
  await page.goto("/");
  await page.locator(".tree-row", { hasText: "Bem-vindo.md" }).click();
  await expect(page.locator(".cm-content")).toBeVisible();
}

test("entra e sai do foco restaurando o layout anterior", async ({ page }) => {
  await openWelcome(page);
  // duas abas para a tab bar existir no layout normal
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await expect(page.locator(".tabbar")).toBeVisible();

  await page.getByRole("button", { name: "Alternar painel de contexto" }).click();
  await expect(page.locator(".ctx")).toHaveAttribute("data-hidden", "true");
  await page.getByRole("button", { name: "Recolher barra lateral" }).click();
  await expect(page.locator("#sidebar")).toHaveAttribute("data-collapsed", "true");

  await page.getByRole("button", { name: "Modo foco" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "true");
  await expect(page.locator("#sidebar")).toBeHidden();
  await expect(page.locator(".ctx")).toBeHidden();
  await expect(page.locator(".tabbar")).toBeHidden();
  await expect(page.locator("#status-bar")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "false");
  await expect(page.locator(".tabbar")).toBeVisible();
  await expect(page.locator("#sidebar")).toBeVisible();
  await expect(page.locator("#sidebar")).toHaveAttribute("data-collapsed", "true");
  await expect(page.locator(".ctx")).toHaveAttribute("data-hidden", "true");
  await expect(page.locator(".ctx")).toBeHidden();

  await page.keyboard.press("Control+Shift+f");
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "true");
  await page.getByRole("button", { name: "Sair do modo foco" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "false");
});

test("Esc na paleta fecha só a paleta, não o foco", async ({ page }) => {
  await openWelcome(page);
  await page.getByRole("button", { name: "Modo foco" }).click();

  await page.keyboard.press("Control+k");
  const input = page.getByPlaceholder("Buscar notas por nome…");
  await expect(input).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(input).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "true");

  await page.keyboard.press("Escape");
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "false");
});

test("Esc na célula de tabela não sai do foco", async ({ page }) => {
  await page.goto("/");
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await page.getByRole("button", { name: "Modo foco" }).click();

  await page.locator(".cm-live-table tbody td").first().click();
  const input = page.locator(".cm-live-table-cell-input");
  await expect(input).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(input).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "true");

  await page.keyboard.press("Escape");
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "false");
});

test("typewriter centraliza a linha do cursor e o autosave continua", async ({ page }) => {
  await openWelcome(page);
  await page.getByRole("button", { name: "Modo foco" }).click();

  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  const lines = Array.from({ length: 80 }, (_, i) => `linha ${i + 1}`).join("\n");
  await page.keyboard.insertText(`\n${lines}`);
  await expect(editor).toContainText("linha 80");

  await expect
    .poll(async () =>
      page.evaluate(() => {
        const scroller = document.querySelector(".cm-scroller");
        const line = document.querySelector(".cm-activeLine");
        if (!scroller || !line || scroller.scrollTop === 0) return false;
        const viewport = scroller.getBoundingClientRect();
        const active = line.getBoundingClientRect();
        const top = active.top - viewport.top;
        return top > viewport.height * 0.25 && top < viewport.height * 0.75;
      })
    )
    .toBe(true);

  await expect
    .poll(() =>
      page.evaluate(() =>
        (window.__carmemTest?.vault.writes ?? []).some((write) =>
          write.content.includes("linha 80")
        )
      )
    )
    .toBe(true);
});

test("conta palavras/caracteres, edita a meta e persiste as preferências", async ({ page }) => {
  await openWelcome(page);
  await page.getByRole("button", { name: "Modo foco" }).click();

  const counts = await page.evaluate(() => {
    const content = window.__carmemTest?.vault.files.get("/vault/Bem-vindo.md") ?? "";
    const words = content.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
    return { words, chars: content.length };
  });

  await expect(
    page.getByText(`${counts.words} palavras · ${counts.chars} caracteres`)
  ).toBeVisible();
  await expect(page.getByText(`Meta ${counts.words}/500`)).toBeVisible();

  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "true");

  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: /Meta de palavras/ }).click();
  await expect(page.getByPlaceholder("500")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "true");

  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: /Meta de palavras/ }).click();
  await page.getByPlaceholder("500").fill("42");
  await page.getByRole("button", { name: "OK" }).click();
  await expect(page.getByText(`Meta ${counts.words}/42`)).toBeVisible();

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-focus-mode", "true");
  await expect(page.locator("#sidebar")).toBeHidden();
  await expect(page.getByText("Meta 0/42")).toBeVisible();
});
