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

test("não busca fonte fora do app", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/");
  await expect(page.locator(".tree-row", { hasText: "Bem-vindo.md" })).toBeVisible();

  expect(requests.some((url) => url.includes("fonts.googleapis.com"))).toBe(false);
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
  await expect(page.locator(".error-banner")).toContainText("Falha ao salvar");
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

test("outline acompanha a digitação", async ({ page }) => {
  await openWelcome(page);
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\n## Nova Seção");

  await expect(page.locator(".ctx")).toContainText("Nova Seção");
});

test("abre duas notas, preserva conteúdo e undo ao alternar", async ({ page }) => {
  await openWelcome(page);
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\nABA A");

  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await expect(page.locator(".tabbar")).toBeVisible();
  await expect(page.locator(".tab-item")).toHaveCount(2);
  await expect(editor).toContainText("Projetos");

  await page.locator('[data-tab-path="/vault/Bem-vindo.md"]').click();
  await expect(editor).toContainText("ABA A");

  await editor.click();
  await page.keyboard.press("Control+z");
  await expect(editor).not.toContainText("ABA A");
});

test("abrir nota não relê a árvore inteira", async ({ page }) => {
  await openWelcome(page);
  const before = await page.evaluate(
    () => window.__carmemTest?.vault.treeReads ?? 0
  );
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();

  await expect
    .poll(() => page.evaluate(() => window.__carmemTest?.vault.treeReads))
    .toBe(before);
});

test("wikilink atualiza a seleção da sidebar", async ({ page }) => {
  await openWelcome(page);
  await page.locator(".cm-wikilink", { hasText: "Projetos" }).click();

  await expect(page.locator(".crumbs")).toContainText("Projetos.md");
  await expect(page.locator('.tree-row[data-active="true"]')).toContainText(
    "Projetos.md"
  );
});

test("renomear sem extensão mantém o .md", async ({ page }) => {
  await openWelcome(page);
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await page.locator(".tree-row", { hasText: "Bem-vindo.md" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Renomear" }).click();
  const input = page.locator(".modal-input");
  await input.fill("Bem-vindo 2");
  await page.getByRole("button", { name: "OK" }).click();

  await expect(
    page.locator('[data-tab-path="/vault/Bem-vindo 2.md"]')
  ).toBeVisible();
  await expect(
    page.locator(".tree-row", { hasText: "Bem-vindo 2.md" })
  ).toBeVisible();
});

test("trocar de aba não multiplica handlers de wikilink", async ({ page }) => {
  await openWelcome(page);
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();

  for (let i = 0; i < 3; i++) {
    await page.locator('[data-tab-path="/vault/Bem-vindo.md"]').click();
    await page.locator('[data-tab-path="/vault/Projetos.md"]').click();
  }
  await page.locator('[data-tab-path="/vault/Bem-vindo.md"]').click();
  await page.evaluate(() => {
    const vault = window.__carmemTest?.vault;
    if (vault) vault.reads.length = 0;
  });

  await page.locator(".cm-wikilink", { hasText: "Projetos" }).click();

  await expect
    .poll(() => page.evaluate(() => window.__carmemTest?.vault.reads.length))
    .toBe(1);
});

test("renomear nota aberta atualiza a aba", async ({ page }) => {
  await openWelcome(page);
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await page.locator(".tree-row", { hasText: "Bem-vindo.md" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Renomear" }).click();
  const input = page.locator(".modal-input");
  await input.fill("Bem-vindo 2.md");
  await page.getByRole("button", { name: "OK" }).click();

  await expect(
    page.locator('[data-tab-path="/vault/Bem-vindo 2.md"]')
  ).toBeVisible();
});

test("edição depois de renomear grava no path novo", async ({ page }) => {
  await openWelcome(page);
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await page.locator(".tree-row", { hasText: "Bem-vindo.md" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Renomear" }).click();
  const input = page.locator(".modal-input");
  await input.fill("Bem-vindo 2.md");
  await page.getByRole("button", { name: "OK" }).click();

  await expect(
    page.locator('[data-tab-path="/vault/Bem-vindo 2.md"]')
  ).toBeVisible();
  await page.locator('[data-tab-path="/vault/Bem-vindo 2.md"]').click();
  await expect(page.locator(".crumbs")).toContainText("Bem-vindo 2.md");
  await expect(page.locator(".cm-content")).toContainText("Bem-vindo");

  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\nDEPOIS DO RENAME");

  await expect
    .poll(
      async () =>
        page.evaluate(
          () => window.__carmemTest?.vault.writes ?? []
        ),
      { timeout: 5000 }
    )
    .toContainEqual(
      expect.objectContaining({
        path: "/vault/Bem-vindo 2.md",
        content: expect.stringContaining("DEPOIS DO RENAME"),
      })
    );
});

test("excluir nota aberta fecha a aba e ativa a vizinha", async ({ page }) => {
  await openWelcome(page);
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click({ button: "right" });
  await page.getByText("Excluir nota").click();
  await page.getByRole("button", { name: "Confirmar" }).click();

  await expect(
    page.locator('[data-tab-path="/vault/Projetos.md"]')
  ).toHaveCount(0);
  await expect(page.locator(".crumbs")).toContainText("Bem-vindo.md");
  await expect(page.locator('.tree-row[data-active="true"]')).toContainText(
    "Bem-vindo.md"
  );
});

test("excluir pela toolbar fecha a aba e ativa a vizinha", async ({ page }) => {
  await openWelcome(page);
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await page.locator('[data-tab-path="/vault/Bem-vindo.md"]').click();

  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("button", { name: "Excluir nota" }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();

  await expect(
    page.locator('[data-tab-path="/vault/Bem-vindo.md"]')
  ).toHaveCount(0);
  await expect(page.locator(".crumbs")).toContainText("Projetos.md");
  await expect(
    page.locator(".tree-row", { hasText: "Bem-vindo.md" })
  ).toHaveCount(0);
});

test("Ctrl+W fecha a aba ativa", async ({ page }) => {
  await openWelcome(page);
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await expect(page.locator(".tab-item")).toHaveCount(2);

  await page.keyboard.press("Control+w");

  await expect(page.locator(".tabbar")).toHaveCount(0);
  await expect(page.locator(".crumbs")).toContainText("Bem-vindo.md");
});

test("fechar aba suja com falha de save mantém a aba", async ({ page }) => {  await openWelcome(page);
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\nNÃO PODE PERDER");

  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await page.locator('[data-tab-path="/vault/Bem-vindo.md"]').click();
  await page.evaluate(() => {
    if (window.__carmemTest) {
      window.__carmemTest.vault.failWriteError = new Error("disco cheio");
    }
  });
  await page.locator('[data-tab-path="/vault/Bem-vindo.md"] .tab-close').click();

  await expect(page.getByText("Não foi possível salvar")).toBeVisible();
  await expect(page.locator('[data-tab-path="/vault/Bem-vindo.md"]')).toBeVisible();
  await expect(page.locator(".cm-content")).toContainText("NÃO PODE PERDER");
});

test("autosave grava cada aba no seu arquivo", async ({ page }) => {
  await openWelcome(page);
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\nTEXTO A");

  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n\nTEXTO B");

  await expect
    .poll(async () => {
      const writes = await page.evaluate(
        () => window.__carmemTest?.vault.writes ?? []
      );
      return (
        writes.some((write) => write.content.includes("TEXTO A")) &&
        writes.some((write) => write.content.includes("TEXTO B"))
      );
    })
    .toBe(true);
});

test("Ctrl+Tab alterna entre abas", async ({ page }) => {
  await openWelcome(page);
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();
  await expect(page.locator(".crumbs")).toContainText("Projetos.md");

  await page.keyboard.press("Control+Tab");
  await expect(page.locator(".crumbs")).toContainText("Bem-vindo.md");

  await page.keyboard.press("Control+Shift+Tab");
  await expect(page.locator(".crumbs")).toContainText("Projetos.md");
});

test("fechar a última aba bloqueia o editor", async ({ page }) => {
  await openWelcome(page);
  await page.keyboard.press("Control+w");

  await expect(page.locator(".tab-item")).toHaveCount(0);
  await expect(
    page.getByText("Selecione ou crie uma nota na barra lateral")
  ).toBeVisible();
});

test("rótulos do grafo acompanham o zoom", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("carmem-zoom-level", "1.3"));
  await page.reload();
  await page.getByRole("button", { name: "Ver grafo" }).click();
  await expect(page.locator(".graph-surface text").first()).toBeVisible();

  const fontSize = await page
    .locator(".graph-surface text")
    .first()
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(fontSize).toBeGreaterThan(12);
});

test("falha ao carregar o grafo permite tentar de novo", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const vault = window.__carmemTest?.vault;
    if (vault) vault.failGraphError = new Error("falha no índice");
  });
  await page.getByRole("button", { name: "Ver grafo" }).click();

  await expect(page.getByText("Não foi possível carregar o grafo")).toBeVisible();
  await page.evaluate(() => {
    const vault = window.__carmemTest?.vault;
    if (vault) vault.failGraphError = null;
  });
  await page.getByRole("button", { name: "Tentar de novo" }).click();

  await expect(page.locator(".graph-surface")).toBeVisible();
});

test("falha ao excluir mostra alerta", async ({ page }) => {
  await openWelcome(page);
  await page.evaluate(() => {
    const vault = window.__carmemTest?.vault;
    if (vault) vault.failDeleteError = new Error("permissão negada");
  });
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click({ button: "right" });
  await page.getByText("Excluir nota").click();
  await page.getByRole("button", { name: "Confirmar" }).click();

  await expect(page.getByText("Não foi possível excluir")).toBeVisible();
});

test("falha ao duplicar mostra alerta", async ({ page }) => {
  await openWelcome(page);
  await page.evaluate(() => {
    const vault = window.__carmemTest?.vault;
    if (vault) vault.failWriteError = new Error("disco cheio");
  });
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click({ button: "right" });
  await page.getByText("Duplicar").click();

  await expect(page.getByText("Não foi possível duplicar a nota")).toBeVisible();
});

test("falha ao abrir mostra alerta", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".tree-row", { hasText: "Bem-vindo.md" })).toBeVisible();
  await page.evaluate(() => {
    const vault = window.__carmemTest?.vault;
    if (vault) vault.failReadError = new Error("sem permissão");
  });
  await page.locator(".tree-row", { hasText: "Bem-vindo.md" }).click();

  await expect(page.getByText("Não foi possível abrir a nota")).toBeVisible();
});

test("falha ao carregar a árvore mostra banner", async ({ page }) => {
  await openWelcome(page);
  await page.evaluate(() => {
    const vault = window.__carmemTest?.vault;
    if (vault) vault.failTreeError = new Error("cofre indisponível");
  });
  await page.getByRole("button", { name: "Nova nota" }).click();
  await page.locator(".modal-input").fill("Nova");
  await page.getByRole("button", { name: "OK" }).click();

  await expect(
    page.locator(".error-banner").getByText("Não foi possível carregar o cofre")
  ).toBeVisible();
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

test("sem painel direito o papel preenche a largura e o texto usa o espaço", async ({
  page,
}) => {
  await openWelcome(page);
  await page.getByRole("button", { name: "Alternar tema" }).click();
  await page.getByRole("button", { name: "Alternar painel de contexto" }).click();
  await page.waitForTimeout(350);

  const metrics = await page.evaluate(() => {
    const paper = document.querySelector(".paper")!.getBoundingClientRect();
    const content = document.querySelector(".cm-content")!.getBoundingClientRect();
    const line = document.querySelector(".cm-line")!.getBoundingClientRect();
    const main = document.querySelector("#main")!.getBoundingClientRect();
    return {
      paperWidth: paper.width,
      mainWidth: main.width,
      contentWidth: content.width,
      contentLeft: content.left - paper.left,
      lineLeft: line.left - paper.left,
      lineRight: paper.right - line.right,
      paperBg: getComputedStyle(document.querySelector(".paper")!).backgroundColor,
    };
  });

  expect(metrics.paperWidth).toBeCloseTo(metrics.mainWidth, 0);
  expect(metrics.contentWidth).toBeCloseTo(metrics.paperWidth, 0);
  expect(metrics.contentWidth).toBeGreaterThan(768);
  expect(metrics.contentLeft).toBeCloseTo(0, 0);
  expect(metrics.lineLeft).toBeCloseTo(24, 0);
  expect(metrics.lineRight).toBeCloseTo(24, 0);
  expect(metrics.paperBg).toBe("rgb(255, 255, 255)");
});

test("tab bar acompanha o zoom", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("carmem-zoom-level", "1.3"));
  await page.reload();
  await page.locator(".tree-row", { hasText: "Bem-vindo.md" }).click();
  await page.locator(".tree-row", { hasText: "Projetos.md" }).click();

  const height = await page
    .locator(".tabbar")
    .evaluate((el) => getComputedStyle(el).height);
  expect(parseFloat(height)).toBeGreaterThan(48);
  expect(parseFloat(height)).toBeLessThan(58);
});
