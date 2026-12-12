import { describe, expect, it } from "vitest";
import { getTabContent, openTab, reloadTab } from "@/lib/editor-tabs";

const PATH = "/vault/crlf.md";

describe("editor-tabs line separator", () => {
  it("preserva CRLF ao abrir a nota", () => {
    const content = "# Título\r\n\r\nCorpo\r\n";
    openTab(PATH, "crlf.md", content);
    expect(getTabContent(PATH)).toBe(content);
  });

  it("preserva CRLF ao recarregar do disco", () => {
    openTab(PATH, "crlf.md", "# A\n");
    const content = "# B\r\n\r\nnovo\r\n";
    reloadTab(PATH, content);
    expect(getTabContent(PATH)).toBe(content);
  });

  it("mantém LF quando a nota usa LF", () => {
    const content = "# Título\n\nCorpo\n";
    openTab(PATH, "lf.md", content);
    expect(getTabContent(PATH)).toBe(content);
  });
});
