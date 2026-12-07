import { describe, expect, it } from "vitest";
import { noteFileName } from "@/lib/note-name";

describe("noteFileName", () => {
  it("adiciona .md quando falta", () => {
    expect(noteFileName("Nota")).toBe("Nota.md");
  });

  it("normaliza a extensão para .md", () => {
    expect(noteFileName("Nota.md")).toBe("Nota.md");
    expect(noteFileName("Nota.MD")).toBe("Nota.md");
  });

  it("não transforma nome vazio em .md", () => {
    expect(noteFileName("  ")).toBe("");
  });
});
