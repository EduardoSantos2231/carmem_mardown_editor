import { describe, expect, it } from "vitest";
import { useAppStore } from "@/store/useAppStore";
import {
  activateTab,
  closeTabState,
  getTabContent,
  openTab,
  renameTabPath,
  renameTabsUnder,
} from "@/lib/editor-tabs";

describe("editor-tabs", () => {
  it("abre, ativa e preserva conteúdo por aba", () => {
    openTab("/vault/A.md", "A.md", "conteúdo A");
    openTab("/vault/B.md", "B.md", "conteúdo B");

    expect(useAppStore.getState().tabs).toHaveLength(2);
    expect(useAppStore.getState().currentFilePath).toBe("/vault/B.md");
    expect(getTabContent("/vault/A.md")).toBe("conteúdo A");

    activateTab("/vault/A.md");
    expect(useAppStore.getState().currentFilePath).toBe("/vault/A.md");
    expect(useAppStore.getState().selectedPath).toBe("/vault/A.md");
    expect(getTabContent("/vault/B.md")).toBe("conteúdo B");
  });

  it("fecha a aba ativa e ativa a vizinha", () => {
    openTab("/vault/A.md", "A.md", "A");
    openTab("/vault/B.md", "B.md", "B");
    activateTab("/vault/A.md");

    closeTabState("/vault/A.md");

    expect(useAppStore.getState().tabs.map((tab) => tab.path)).toEqual([
      "/vault/B.md",
    ]);
    expect(useAppStore.getState().currentFilePath).toBe("/vault/B.md");
    expect(useAppStore.getState().selectedPath).toBe("/vault/B.md");
  });

  it("remap de nota e de pasta acompanha as abas", () => {
    openTab("/vault/A.md", "A.md", "A");
    renameTabPath("/vault/A.md", "/vault/A2.md", "A2.md");
    expect(useAppStore.getState().currentFilePath).toBe("/vault/A2.md");
    expect(getTabContent("/vault/A2.md")).toBe("A");

    openTab("/vault/pasta/B.md", "B.md", "B");
    renameTabsUnder("/vault/pasta", "/vault/nova");
    expect(useAppStore.getState().tabs.map((tab) => tab.path)).toContain(
      "/vault/nova/B.md"
    );
    expect(getTabContent("/vault/nova/B.md")).toBe("B");
  });
});
