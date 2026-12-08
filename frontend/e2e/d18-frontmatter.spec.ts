import { expect, test, type Page } from "@playwright/test";

const DOC = "---\ntitle: Teste\ntags: [a, b]\n---\n\n# Depois\n\n---\n";

async function createNote(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Nova nota" }).click();
  await page.getByPlaceholder("nome-da-nota.md").fill(name);
  await page.getByRole("button", { name: "OK" }).click();
  await expect(page.locator(".tree-row", { hasText: name })).toBeVisible();

  const editor = page.locator(".cm-content");
  await editor.click();
  return editor;
}

test("frontmatter vira cartão e revela o YAML no cursor", async ({ page }) => {
  const editor = await createNote(page, "Frontmatter.md");
  await page.keyboard.type(DOC);
  await expect(editor).toContainText("Depois");

  // cartão: duas fences escondidas + duas linhas de propriedades
  await expect(page.locator(".cm-line.cm-live-frontmatter-line")).toHaveCount(4);
  await expect(page.locator(".cm-line.cm-live-frontmatter-fence")).toHaveCount(2);
  await expect(page.locator(".cm-line.cm-live-frontmatter-fence").first()).not.toContainText(
    "---"
  );
  await expect(page.locator(".cm-live-frontmatter-key")).toHaveText(["title", "tags"]);
  await expect(page.locator(".cm-live-frontmatter-value")).toHaveText(["Teste", "[a, b]"]);

  // a HR depois do bloco continua sendo HR
  await expect(page.locator(".cm-line.cm-live-hr-line")).toHaveCount(1);

  // clicar numa propriedade revela o YAML cru
  await page.locator(".cm-live-frontmatter-key").first().click();
  await expect(page.locator(".cm-line.cm-live-frontmatter-line")).toHaveCount(0);
  await expect(page.locator(".cm-line").first()).toHaveText("---");
  await expect(editor).toContainText("title: Teste");

  // sair do bloco volta ao cartão
  await page.locator(".cm-line", { hasText: "Depois" }).click();
  await expect(page.locator(".cm-line.cm-live-frontmatter-line")).toHaveCount(4);

  // modo marcação mostra tudo, sem decoração de cartão
  await page.getByRole("button", { name: "Ver marcação" }).click();
  await expect(page.locator(".cm-line.cm-live-frontmatter-line")).toHaveCount(0);
  await expect(editor).toContainText("---");
  await expect(editor).toContainText("title: Teste");

  // nada disso alterou o documento salvo
  await expect
    .poll(() =>
      page.evaluate(() => window.__carmemTest?.vault.files.get("/vault/Frontmatter.md"))
    )
    .toBe(DOC);
});

test("trocar de aba mantém o spacer coerente com o preview", async ({ page }) => {
  const editor = await createNote(page, "Alpha.md");
  await page.keyboard.type("---\ntitle: Alpha\n---\n\nCorpo A");
  await expect(editor).toContainText("Corpo A");
  await expect(page.locator(".cm-live-frontmatter-spacer")).toHaveCount(1);

  await page.getByRole("button", { name: "Nova nota" }).click();
  await page.getByPlaceholder("nome-da-nota.md").fill("Beta.md");
  await page.getByRole("button", { name: "OK" }).click();
  const beta = page.locator(".cm-content");
  await beta.click();
  await page.keyboard.type("---\ntitle: Beta\n---\n\nCorpo B");
  await expect(beta).toContainText("Corpo B");
  await expect(page.locator(".cm-live-frontmatter-spacer")).toHaveCount(1);

  // source mode global, na Beta
  await page.getByRole("button", { name: "Ver marcação" }).click();
  await expect(page.locator(".cm-live-frontmatter-spacer")).toHaveCount(0);

  // Alpha nasceu com preview ligado; em source mode não pode manter o spacer velho
  await page.locator('[data-tab-path="/vault/Alpha.md"]').click();
  await expect(page.locator(".cm-content")).toContainText("Corpo A");
  await expect(page.locator(".cm-live-frontmatter-spacer")).toHaveCount(0);

  // Gamma nasce em source mode; ao religar o preview, o spacer tem de aparecer
  await page.getByRole("button", { name: "Nova nota" }).click();
  await page.getByPlaceholder("nome-da-nota.md").fill("Gamma.md");
  await page.getByRole("button", { name: "OK" }).click();
  const gamma = page.locator(".cm-content");
  await gamma.click();
  await page.keyboard.type("---\ntitle: Gamma\n---\n\nCorpo C");
  await expect(gamma).toContainText("Corpo C");
  await expect(page.locator(".cm-live-frontmatter-spacer")).toHaveCount(0);

  await page.locator('[data-tab-path="/vault/Beta.md"]').click();
  await page.getByRole("button", { name: "Ver renderizado" }).click();
  await expect(page.locator(".cm-live-frontmatter-spacer")).toHaveCount(1);

  await page.locator('[data-tab-path="/vault/Gamma.md"]').click();
  await expect(page.locator(".cm-content")).toContainText("Corpo C");
  await expect(page.locator(".cm-live-frontmatter-spacer")).toHaveCount(1);
});

test("clicar numa propriedade edita a linha certa", async ({ page }) => {
  const editor = await createNote(page, "Caret.md");
  await page.keyboard.type("---\ntitle: Teste\ntags: [a, b]\n---\n\nCorpo");
  await expect(editor).toContainText("Corpo");
  await expect(page.locator(".cm-line.cm-live-frontmatter-line")).toHaveCount(4);

  await page.locator(".cm-live-frontmatter-key").first().click();
  await page.keyboard.type("Z");

  const lines = page.locator(".cm-line");
  await expect(lines.nth(1)).toContainText("Z");
  await expect(lines.nth(1)).toContainText("Teste");
  await expect(lines.nth(2)).not.toContainText("Z");
});

test("abrir nota com frontmatter não deixa o caret na fence escondida", async ({ page }) => {
  const note = "Reaberta.md";
  const editor = await createNote(page, note);
  await page.keyboard.type("---\ntitle: Teste\n---\n\nCorpo");
  await expect(editor).toContainText("Corpo");
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__carmemTest?.vault.writes.some((write) => write.content.includes("Corpo"))
      )
    )
    .toBe(true);

  await page.keyboard.press("Control+w");
  await expect(page.locator(".tab-item")).toHaveCount(0);

  // reabrir cria uma aba nova com o cursor na posição 0
  await page.locator(".tree-row", { hasText: note }).click();
  await expect(page.locator(".cm-content")).toBeVisible();
  await expect(page.locator(".cm-line.cm-live-frontmatter-line")).toHaveCount(3);
  await expect(page.locator(".cm-line.cm-live-frontmatter-fence").first()).not.toContainText(
    "---"
  );

  const cursor = await page.locator(".cm-cursor").first().boundingBox();
  expect(cursor).not.toBeNull();
  expect(cursor!.height).toBeGreaterThan(8);

  // digitar imediatamente não pode corromper a fence
  await page.keyboard.type("X");
  await expect(editor).toContainText("X");
  await expect
    .poll(() =>
      page.evaluate((path) => window.__carmemTest?.vault.files.get(path), `/vault/${note}`)
    )
    .toContain("---\ntitle: Teste\n---\nX");
});

test("frontmatter sem fechamento continua texto normal", async ({ page }) => {
  const editor = await createNote(page, "Solto.md");
  await page.keyboard.type("---\ntitle: sem fechamento");
  await expect(editor).toContainText("title: sem fechamento");

  await expect(page.locator(".cm-line.cm-live-frontmatter-line")).toHaveCount(0);
});
