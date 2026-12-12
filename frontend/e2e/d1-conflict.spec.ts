import { expect, test, type Page } from "@playwright/test";

const PATH = "/vault/Bem-vindo.md";

async function openWelcome(page: Page) {
  await page.goto("/");
  await page.locator(".tree-row", { hasText: "Bem-vindo.md" }).click();
  await expect(page.locator(".cm-content")).toBeVisible();
}

async function typeInNote(page: Page) {
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\nMEU TEXTO");
  await expect(editor).toContainText("MEU TEXTO");
  return editor;
}

async function externalEdit(page: Page, content = "# Externo\n\nconteúdo externo\n") {
  await page.evaluate(
    ({ path, text }) => window.__carmemTest?.vault.externalEdit(path, text),
    { path: PATH, text: content }
  );
  await expect(page.locator(".conflict-banner")).toBeVisible();
}

test("edição externa bloqueia o save e recarregar resolve", async ({ page }) => {
  await openWelcome(page);
  const editor = await typeInNote(page);
  await externalEdit(page);

  await expect(page.locator(".conflict-banner")).toContainText("mudou fora do app");
  await expect(page.locator(".conflict-banner")).toContainText("save está bloqueado");

  // o autosave vence o debounce, mas não pode sobrescrever
  await page.waitForTimeout(2500);
  const wrote = await page.evaluate(
    (path) =>
      (window.__carmemTest?.vault.writes ?? []).some(
        (write) => write.path === path && write.content.includes("MEU TEXTO")
      ),
    PATH
  );
  expect(wrote).toBe(false);

  await page.getByRole("button", { name: "Recarregar do disco" }).click();
  await expect(page.locator(".conflict-banner")).toHaveCount(0);
  await expect(editor).toContainText("conteúdo externo");
});

test("edição externa em aba limpa recarrega sem banner", async ({ page }) => {
  await openWelcome(page);
  await page.evaluate(
    (path) => window.__carmemTest?.vault.externalEdit(path, "# Externo\n\nconteúdo externo\n"),
    PATH
  );

  await expect(page.locator(".cm-content")).toContainText("conteúdo externo");
  await expect(page.locator(".conflict-banner")).toHaveCount(0);
});

test("edição externa não descarta célula de tabela ativa", async ({ page }) => {
  await page.goto("/");
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await expect(page.locator(".cm-live-table")).toBeVisible();

  await page.locator(".cm-live-table tbody td").first().click();
  await page.locator(".cm-live-table-cell-input").fill("CELULA NAO COMMITADA");
  await page.evaluate(
    (path) => window.__carmemTest?.vault.externalEdit(path, "# Externo\n\nnovo\n"),
    "/vault/Projetos.md"
  );

  await expect(page.locator(".conflict-banner")).toBeVisible();
  await page.getByRole("button", { name: "Ver diferenças" }).click();
  await expect(page.locator(".conflict-diff")).toContainText("CELULA NAO COMMITADA");
});

test("manter meu texto sobrescreve o disco após confirmação", async ({ page }) => {
  await openWelcome(page);
  await typeInNote(page);
  await externalEdit(page);

  await page.getByRole("button", { name: "Manter meu texto" }).click();
  await expect(page.getByRole("dialog")).toContainText("Sobrescrever o disco?");
  await page.getByRole("button", { name: "Confirmar" }).click();

  await expect(page.locator(".conflict-banner")).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        (path) => window.__carmemTest?.vault.files.get(path),
        PATH
      )
    )
    .toContain("MEU TEXTO");
});

test("ver diferenças mostra as duas versões", async ({ page }) => {
  await openWelcome(page);
  await typeInNote(page);
  await externalEdit(page);

  await page.getByRole("button", { name: "Ver diferenças" }).click();
  await expect(page.locator(".conflict-diff")).toContainText("conteúdo externo");
  await expect(page.locator(".conflict-diff")).toContainText("MEU TEXTO");
});
