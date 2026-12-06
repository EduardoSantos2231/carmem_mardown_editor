import { expect, test, type Page } from "@playwright/test";

async function openWelcome(page: Page) {
  await page.goto("/");
  const row = page.locator(".tree-row", { hasText: "Bem-vindo.md" });
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.locator(".cm-content")).toBeVisible();
}

test("abre uma nota, edita e o autosave grava no cofre", async ({ page }) => {
  await openWelcome(page);

  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\nParágrafo criado pelo teste.");

  await expect
    .poll(async () =>
      page.evaluate(() =>
        window.__carmemTest?.vault.writes.some((write) =>
          write.content.includes("Parágrafo criado pelo teste.")
        )
      )
    )
    .toBe(true);

  await expect(page.getByText("Salvo")).toBeVisible();
});

test("palette busca por nome e abre a nota", async ({ page }) => {
  await openWelcome(page);

  await page.keyboard.press("Control+k");
  const input = page.getByPlaceholder("Buscar notas por nome…");
  await expect(input).toBeVisible();
  await input.fill("proj");

  const result = page.locator(".pal-row", { hasText: "Projetos.md" });
  await expect(result).toBeVisible();
  await result.click();

  await expect(page.locator(".crumbs")).toContainText("Projetos.md");
});

test("cria uma nota pelo rodapé da sidebar", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Nova nota" }).click();
  const input = page.getByPlaceholder("nome-da-nota.md");
  await input.fill("Ideias.md");
  await page.getByRole("button", { name: "OK" }).click();

  await expect(page.locator(".tree-row", { hasText: "Ideias.md" })).toBeVisible();
});

test("mostra erro de save e mantém o buffer não salvo", async ({ page }) => {
  await openWelcome(page);
  await page.evaluate(() => {
    if (window.__carmemTest) {
      window.__carmemTest.vault.failWriteError = new Error("disco cheio");
    }
  });

  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\nEste texto precisa sobreviver.");

  await expect(page.getByText("Não salvo")).toBeVisible({ timeout: 8000 });
  await expect(editor).toContainText("Este texto precisa sobreviver.");
});

test("fecha com célula de tabela ativa sem perder o texto", async ({ page }) => {
  await openWelcome(page);
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await expect(page.locator(".cm-live-table")).toBeVisible();

  const cell = page.locator(".cm-live-table tbody td").first();
  await cell.click();
  const input = page.locator(".cm-live-table-cell-input");
  await input.fill("célula commitada antes de fechar");

  await page.evaluate(() => window.__carmemTest?.vault.emit("before-close"));

  await expect
    .poll(() => page.evaluate(() => window.__carmemTest?.vault.quitCalls))
    .toBe(1);

  const writes = await page.evaluate(
    () => window.__carmemTest?.vault.writes ?? []
  );
  expect(
    writes.some((write) => write.content.includes("célula commitada antes de fechar"))
  ).toBe(true);
});

test("menu abre cofre sem perder a árvore", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: "Abrir cofre…" }).click();
  await expect(page.locator(".tree-row", { hasText: "Bem-vindo.md" })).toBeVisible();
});

test("grafo mostra direção das arestas e legenda no hover", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ver grafo" }).click();

  const ab = page.locator('[data-edge="/vault/Bem-vindo.md->/vault/Projetos.md"]');
  const ba = page.locator('[data-edge="/vault/Projetos.md->/vault/Bem-vindo.md"]');
  await expect(ab).toBeVisible();
  await expect(ba).toBeVisible();
  await expect(page.locator("path[marker-end]").first()).toBeVisible();

  await page.locator('[data-node="/vault/Bem-vindo.md"]').hover();
  await expect(page.locator(".graph-hover")).toContainText("Bem-vindo");
  await expect(page.locator(".graph-hover")).toContainText("entrada");
});

test("sidebar minimizada mostra apenas o toggle", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Recolher barra lateral" }).click();

  await expect(
    page.getByRole("button", { name: "Expandir barra lateral" })
  ).toBeVisible();
  await expect(page.locator(".brand")).toBeHidden();
  await expect(page.locator(".side-search")).toBeHidden();
  await expect(page.locator(".tree")).toBeHidden();
  await expect(page.locator(".side-foot")).toBeHidden();

  await page.getByRole("button", { name: "Expandir barra lateral" }).click();
  await expect(page.locator(".tree")).toBeVisible();
});
