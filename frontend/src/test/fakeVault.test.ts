import { describe, expect, it } from "vitest";
import { fakeVault } from "@/test/fakeVault";

describe("FakeVault", () => {
  it("cria arquivo, escreve e reflete na árvore", () => {
    fakeVault.createFolder("notas", "/vault");
    fakeVault.createFile("Ideias.md", "/vault/notas");
    fakeVault.writeFile("/vault/notas/Ideias.md", "# Ideias");

    expect(fakeVault.readFile("/vault/notas/Ideias.md")).toBe("# Ideias");
    const notas = fakeVault.getFileTree().find((node) => node.name === "notas");
    expect(notas?.children?.[0].name).toBe("Ideias.md");
  });

  it("renomeia pasta preservando os filhos", () => {
    fakeVault.createFolder("velha", "/vault");
    fakeVault.createFile("Nota.md", "/vault/velha");

    fakeVault.rename("/vault/velha", "nova");

    expect(fakeVault.fileExists("/vault/nova/Nota.md")).toBe(true);
    expect(fakeVault.fileExists("/vault/velha/Nota.md")).toBe(false);
  });

  it("move arquivo para outra pasta", () => {
    fakeVault.createFolder("destino", "/vault");

    fakeVault.moveFile("/vault/Bem-vindo.md", "/vault/destino");

    expect(fakeVault.fileExists("/vault/destino/Bem-vindo.md")).toBe(true);
    expect(fakeVault.fileExists("/vault/Bem-vindo.md")).toBe(false);
  });

  it("resolve alias e âncora sem perder o destino", () => {
    expect(fakeVault.resolveLink("Projetos|proj", "/vault/Bem-vindo.md")).toBe(
      "/vault/Projetos.md"
    );
    expect(
      fakeVault.resolveLink("Bem-vindo#Começo", "/vault/Projetos.md")
    ).toBe("/vault/Bem-vindo.md");
  });

  it("mantém as duas direções no grafo", () => {
    const graph = fakeVault.getGraphData();

    expect(graph.nodes).toHaveLength(2);
    expect(graph.edges).toHaveLength(2);
    expect(
      graph.edges.some(
        (edge) => edge.source === "/vault/Bem-vindo.md" && edge.target === "/vault/Projetos.md"
      )
    ).toBe(true);
    expect(
      graph.edges.some(
        (edge) => edge.source === "/vault/Projetos.md" && edge.target === "/vault/Bem-vindo.md"
      )
    ).toBe(true);
  });

  it("injeta falha de escrita para cenários de save", () => {
    fakeVault.failWriteError = new Error("disco cheio");

    expect(() => fakeVault.writeFile("/vault/Projetos.md", "x")).toThrow(
      "disco cheio"
    );
  });
});
