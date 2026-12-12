import { expect, test, type Page } from "@playwright/test";

const WELCOME = "/vault/Bem-vindo.md";

async function openWelcome(page: Page) {
  await page.goto("/");
  const row = page.locator(".tree-row", { hasText: "Bem-vindo.md" });
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.locator(".cm-content")).toBeVisible();
}

async function deleteNote(page: Page, name: string) {
  await page.locator(".tree-row", { hasText: name }).click({ button: "right" });
  await page.getByText("Excluir nota").click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.locator(".tree-row", { hasText: name })).toHaveCount(0);
}

async function openTrash(page: Page) {
  await page.getByRole("button", { name: "Lixeira" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

async function restoreFirstTrashItem(page: Page) {
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Restaurar / })
    .first()
    .click();
}

async function openHistory(page: Page, name = "Bem-vindo.md") {
  await page.locator(".tree-row", { hasText: name }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Histórico" }).click();
  await expect(page.getByRole("dialog")).toContainText("Histórico");
}

async function seedHistory(page: Page, contents: string[]) {
  await page.goto("/");
  await page.evaluate(
    ({ path, contents }) => {
      const vault = window.__carmemTest?.vault;
      for (const content of contents) vault?.writeFile(path, content);
    },
    { path: WELCOME, contents }
  );
}

test("excluir vai para a lixeira e restaurar devolve a nota", async ({ page }) => {
  await openWelcome(page);
  await deleteNote(page, "Bem-vindo.md");

  await openTrash(page);
  await expect(page.getByRole("dialog")).toContainText("Bem-vindo.md");
  await restoreFirstTrashItem(page);

  await expect(page.locator(".tree-row", { hasText: "Bem-vindo.md" })).toBeVisible();
  await expect(page.locator(".cm-content")).toContainText("Bem-vindo");
});

test("A07: nota excluída não é recriada após o debounce do autosave", async ({ page }) => {
  await openWelcome(page);
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\nTEXTO NAO SALVO");

  await deleteNote(page, "Bem-vindo.md");
  const writesAtDelete = await page.evaluate(
    (path) =>
      (window.__carmemTest?.vault.writes ?? []).filter(
        (write) => write.path === path
      ).length,
    WELCOME
  );
  await page.waitForTimeout(2600);

  const state = await page.evaluate((path) => {
    const vault = window.__carmemTest?.vault;
    return {
      exists: vault?.files.has(path) ?? true,
      writes: (vault?.writes ?? []).filter((write) => write.path === path).length,
    };
  }, WELCOME);
  expect(state.exists).toBe(false);
  expect(state.writes).toBe(writesAtDelete);

  await openTrash(page);
  await restoreFirstTrashItem(page);
  await expect(page.locator(".cm-content")).toContainText("Bem-vindo");
});

test("restaura uma versão anterior pelo histórico", async ({ page }) => {
  await openWelcome(page);
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\nV1");
  await expect
    .poll(() =>
      page.evaluate(
        (path) =>
          (window.__carmemTest?.vault.writes ?? []).some(
            (write) => write.path === path && write.content.includes("V1")
          ),
        WELCOME
      )
    )
    .toBe(true);

  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\nV2");
  await expect
    .poll(() =>
      page.evaluate(
        (path) =>
          (window.__carmemTest?.vault.writes ?? []).some(
            (write) => write.path === path && write.content.includes("V2")
          ),
        WELCOME
      )
    )
    .toBe(true);

  // Caso aberto: a aba já existe e a restauração entra no buffer.
  await openHistory(page);
  await expect(page.getByRole("dialog")).toContainText("Histórico");

  const rows = page.locator(".recovery-row");
  await expect(rows).toHaveCount(2);
  await rows.last().getByRole("button", { name: /^Ver versão \d+ de/ }).click();
  await expect(page.locator(".recovery-preview")).toContainText("V1");

  await rows.last().getByRole("button", { name: /^Restaurar versão \d+ de/ }).click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();

  await expect
    .poll(() =>
      page.evaluate(
        (path) => window.__carmemTest?.vault.files.get(path),
        WELCOME
      )
    )
    .toContain("V1");
  await expect(page.locator(".cm-content")).not.toContainText("V2");
});

test("restaura versão com a nota fechada", async ({ page }) => {
  await seedHistory(page, ["v1", "v2"]);
  await expect(page.locator(".crumbs")).toContainText("Nenhuma nota aberta");

  await openHistory(page);
  const rows = page.locator(".recovery-row");
  await expect(rows).toHaveCount(2);
  await rows.last().getByRole("button", { name: /^Restaurar versão \d+ de/ }).click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();

  await expect(page.locator(".cm-content")).toContainText("v1");
  await expect
    .poll(() =>
      page.evaluate(
        (path) => window.__carmemTest?.vault.files.get(path),
        WELCOME
      )
    )
    .toBe("v1");
});

test("restauração de versão respeita a guarda de save", async ({ page }) => {
  await seedHistory(page, ["v1", "v2"]);
  await page.locator(".tree-row", { hasText: "Bem-vindo.md" }).click();
  await expect(page.locator(".cm-content")).toBeVisible();

  await openHistory(page);
  await page.evaluate(
    (path) => window.__carmemTest?.vault.files.set(path, "EXTERNO"),
    WELCOME
  );

  const rows = page.locator(".recovery-row");
  await expect(rows).toHaveCount(2);
  await rows.last().getByRole("button", { name: /^Restaurar versão \d+ de/ }).click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();

  await expect(page.locator(".conflict-banner")).toContainText("mudou fora do app");
  const disk = await page.evaluate(
    (path) => window.__carmemTest?.vault.files.get(path),
    WELCOME
  );
  expect(disk).toBe("EXTERNO");
});

test("conflito de nome pede decisão e não sobrescreve", async ({ page }) => {
  await openWelcome(page);
  await deleteNote(page, "Bem-vindo.md");

  await page.getByRole("button", { name: "Nova nota" }).click();
  await page.getByPlaceholder("nome-da-nota.md").fill("Bem-vindo.md");
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.locator(".tree-row", { hasText: "Bem-vindo.md" })).toBeVisible();

  await openTrash(page);
  await restoreFirstTrashItem(page);

  const input = page.locator(".modal-input");
  await expect(input).toHaveValue("Bem-vindo (restaurado).md");
  await page.getByRole("button", { name: "OK", exact: true }).click();

  await expect(
    page.locator(".tree-row", { hasText: "Bem-vindo (restaurado).md" })
  ).toBeVisible();
  await expect(page.locator(".tree-row", { hasText: "Bem-vindo.md" })).toBeVisible();
  const original = await page.evaluate(
    (path) => window.__carmemTest?.vault.files.get(path),
    WELCOME
  );
  expect(original).not.toContain("primeira nota");
});

test("restaurar pasta devolve os filhos", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nova pasta" }).click();
  await page.getByPlaceholder("nome da pasta").fill("Pasta");
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.locator(".tree-row", { hasText: "Pasta" })).toBeVisible();

  await page.locator(".tree-row", { hasText: "Pasta" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Nova nota" }).click();
  await page.getByPlaceholder("nome-da-nota.md").fill("Dentro.md");
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.locator(".tree-row", { hasText: "Dentro.md" })).toBeVisible();

  await page.locator(".tree-row", { hasText: "Pasta" }).click({ button: "right" });
  await page.getByText("Excluir pasta").click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.locator(".tree-row", { hasText: "Pasta" })).toHaveCount(0);

  await openTrash(page);
  await restoreFirstTrashItem(page);
  await expect(page.locator(".tree-row", { hasText: "Pasta" })).toBeVisible();
  await expect(page.locator(".tree-row", { hasText: "Dentro.md" })).toBeVisible();
});

test("falha na lixeira mostra erro e retry", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const vault = window.__carmemTest?.vault;
    if (vault) vault.failTrashError = new Error("lixeira quebrada");
  });
  await openTrash(page);
  await expect(page.getByRole("alert")).toContainText("lixeira quebrada");

  await page.evaluate(() => {
    const vault = window.__carmemTest?.vault;
    if (vault) vault.failTrashError = null;
  });
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByText("A lixeira está vazia.")).toBeVisible();
});
