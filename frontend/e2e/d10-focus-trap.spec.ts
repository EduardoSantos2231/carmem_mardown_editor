import { expect, test } from "@playwright/test";

test("prompt prende o foco, Esc fecha e devolve o foco", async ({ page }) => {
  await page.goto("/");
  const opener = page.getByRole("button", { name: "Nova nota" });
  await opener.focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog", { name: "Nova nota" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  const input = page.getByPlaceholder("nome-da-nota.md");
  await expect(input).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "OK" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(input).toBeFocused();

  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "OK" })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("Enter cria uma única nota e o editor recebe o foco", async ({ page }) => {
  await page.goto("/");
  const opener = page.getByRole("button", { name: "Nova nota" });
  await opener.focus();
  await page.keyboard.press("Enter");

  const input = page.getByPlaceholder("nome-da-nota.md");
  await expect(input).toBeFocused();
  await input.fill("Teclado.md");
  await page.keyboard.press("Enter");

  await expect(page.locator(".tree-row", { hasText: "Teclado.md" })).toHaveCount(1);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // a nota criada abre com o foco no editor, não no fundo da sidebar
  await expect(page.locator(".cm-content")).toBeFocused();
});

test("Esc no prompt não limpa a seleção da sidebar", async ({ page }) => {
  await page.goto("/");
  const row = page.locator('.tree-row[data-path="/vault/Bem-vindo.md"]');
  await row.click();
  await expect(row).toHaveAttribute("data-active", "true");

  await page.locator("#sidebar").getByRole("button", { name: "Nova nota" }).click();
  await expect(page.getByRole("dialog", { name: "Nova nota" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row).toHaveAttribute("data-active", "true");
});

test("Esc no confirmar perigoso mantém a nota e não estoura", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");

  const row = page.locator(".tree-row", { hasText: "Projetos.md" });
  await row.click({ button: "right" });
  await page.getByRole("button", { name: "Excluir nota" }).click();

  const dialog = page.getByRole("dialog", { name: "Confirmar exclusão" });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancelar" })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(row).toBeVisible();
  // o item do menu era o gatilho e sumiu: o fallback é o body
  await expect
    .poll(() => page.evaluate(() => document.activeElement === document.body))
    .toBe(true);
  expect(errors).toEqual([]);
});
