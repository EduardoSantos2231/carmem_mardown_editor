import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { frontmatterKeyValue, frontmatterRange } from "./cm-live-preview";

function state(doc: string) {
  return EditorState.create({ doc });
}

describe("frontmatterRange", () => {
  it("reconhece bloco na primeira linha com fechamento ---", () => {
    const doc = "---\ntitle: Teste\ntags: [a, b]\n---\n\n# Depois";
    const range = frontmatterRange(state(doc));
    expect(range).not.toBeNull();
    expect(doc.slice(range!.from, range!.to)).toBe("---\ntitle: Teste\ntags: [a, b]\n---");
  });

  it("aceita fechamento com ...", () => {
    const doc = "---\ntitle: Teste\n...\ncorpo";
    const range = frontmatterRange(state(doc));
    expect(range).not.toBeNull();
    expect(doc.slice(range!.from, range!.to)).toBe("---\ntitle: Teste\n...");
  });

  it("exige ao menos uma chave", () => {
    expect(frontmatterRange(state("---\n---\ncorpo"))).toBeNull();
    expect(frontmatterRange(state("---\n\n# Título"))).toBeNull();
  });

  it("exige fechamento", () => {
    expect(frontmatterRange(state("---\ntitle: Teste\ncorpo"))).toBeNull();
  });

  it("exige --- na primeira linha", () => {
    expect(frontmatterRange(state("\n---\ntitle: X\n---"))).toBeNull();
  });

  it("não confunde HR depois do conteúdo", () => {
    expect(frontmatterRange(state("# Nota\n\n---\n\ncorpo"))).toBeNull();
  });
});

describe("frontmatterKeyValue", () => {
  it("separa chave e valor", () => {
    expect(frontmatterKeyValue("title: Meu título")).toEqual({
      key: "title",
      value: "Meu título",
    });
  });

  it("aceita valor vazio", () => {
    expect(frontmatterKeyValue("draft:")).toEqual({ key: "draft", value: "" });
  });

  it("preserva dois-pontos no valor", () => {
    expect(frontmatterKeyValue("url: https://exemplo.test")).toEqual({
      key: "url",
      value: "https://exemplo.test",
    });
  });

  it("ignora linhas que não são par chave/valor", () => {
    expect(frontmatterKeyValue("# comentário")).toBeNull();
    expect(frontmatterKeyValue("- item")).toBeNull();
    expect(frontmatterKeyValue("sem dois pontos")).toBeNull();
    expect(frontmatterKeyValue(": valor")).toBeNull();
    expect(frontmatterKeyValue("title:Teste")).toBeNull();
  });
});
