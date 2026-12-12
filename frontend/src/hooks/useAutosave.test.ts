import { describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { useAppStore } from "@/store/useAppStore";
import { useErrorStore } from "@/store/useErrorStore";
import { openTab } from "@/lib/editor-tabs";
import {
  handleFileChanged,
  initCloseGuard,
  initExternalChanges,
  markTabDirty,
  rememberDiskContent,
  rememberLinkSignature,
  resetAutosaveForTests,
  resolveConflictKeep,
  resolveConflictReload,
  saveBeforeClose,
  saveNow,
} from "@/hooks/useAutosave";
import { closeTabState, getTabContent } from "@/lib/editor-tabs";
import { fakeVault } from "@/test/fakeVault";

async function openWith(content: string) {
  const path = "/vault/Bem-vindo.md";
  const disk = await api.ReadFile(path);
  openTab(path, "Bem-vindo.md", content);
  rememberDiskContent(path, disk);
}

describe("useAutosave", () => {
  it("grava uma vez depois do debounce e limpa o estado sujo", async () => {
    vi.useFakeTimers();
    resetAutosaveForTests();
    await openWith("conteúdo novo");

    markTabDirty("/vault/Bem-vindo.md");
    expect(api.WriteFileIfUnchanged).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2000);

    expect(api.WriteFileIfUnchanged).toHaveBeenCalledWith(
      "/vault/Bem-vindo.md",
      "conteúdo novo",
      expect.any(String)
    );
    expect(useAppStore.getState().saveStatus).toBe("saved");
    expect(useAppStore.getState().hasUnsavedChanges).toBe(false);
    expect(useErrorStore.getState().notices).toHaveLength(0);
  });

  it("mantém o buffer sujo quando o disco recusa a gravação", async () => {
    vi.useFakeTimers();
    resetAutosaveForTests();
    await openWith("conteúdo que não pode ser perdido");
    vi.mocked(api.WriteFileIfUnchanged).mockRejectedValueOnce(new Error("disco cheio"));

    markTabDirty("/vault/Bem-vindo.md");
    await vi.advanceTimersByTimeAsync(2000);

    expect(useAppStore.getState().hasUnsavedChanges).toBe(true);
    expect(useAppStore.getState().saveStatus).toBe("unsaved");
    expect(useErrorStore.getState().notices[0]?.title).toBe("Falha ao salvar");
    expect(api.LogError).toHaveBeenCalledWith(
      "save:/vault/Bem-vindo.md",
      "disco cheio"
    );
  });

  it("limpa o banner quando o save seguinte funciona", async () => {
    resetAutosaveForTests();
    await openWith("texto");
    vi.mocked(api.WriteFileIfUnchanged).mockRejectedValueOnce(new Error("disco cheio"));
    markTabDirty("/vault/Bem-vindo.md");
    await saveNow();
    expect(useErrorStore.getState().notices).toHaveLength(1);

    markTabDirty("/vault/Bem-vindo.md");
    await saveNow();
    expect(useErrorStore.getState().notices).toHaveLength(0);
  });

  it("saveNow espera a cadeia e falha quando o disco recusou", async () => {
    resetAutosaveForTests();
    await openWith("x");
    vi.mocked(api.WriteFileIfUnchanged).mockRejectedValueOnce(new Error("permissão negada"));

    markTabDirty("/vault/Bem-vindo.md");
    await saveNow();

    expect(useAppStore.getState().hasUnsavedChanges).toBe(true);
  });

  it("usa o conteúdo da abertura como baseline e não adota disco externo", async () => {
    resetAutosaveForTests();
    initExternalChanges();
    const path = "/vault/Bem-vindo.md";
    const disk = await api.ReadFile(path);
    openTab(path, "Bem-vindo.md", disk);
    fakeVault.files.set(path, "texto externo");
    markTabDirty(path);

    await saveNow();

    expect(api.WriteFileIfUnchanged).toHaveBeenCalledWith(path, disk, disk);
    expect(useAppStore.getState().conflicts[path]?.kind).toBe("modified");
    expect(fakeVault.writes).toHaveLength(0);
  });

  it("bloqueia o save quando o disco mudou fora do app", async () => {
    resetAutosaveForTests();
    await openWith("meu texto");
    const disk = "texto externo";
    fakeVault.files.set("/vault/Bem-vindo.md", disk);
    rememberDiskContent("/vault/Bem-vindo.md", "texto anterior");
    markTabDirty("/vault/Bem-vindo.md");

    await handleFileChanged("/vault/Bem-vindo.md");
    expect(useAppStore.getState().conflicts["/vault/Bem-vindo.md"]?.kind).toBe(
      "modified"
    );

    await saveNow();
    expect(api.WriteFileIfUnchanged).not.toHaveBeenCalled();
    expect(useAppStore.getState().tabs[0]?.dirty).toBe(true);
  });

  it("fecha uma aba limpa quando o arquivo some", async () => {
    resetAutosaveForTests();
    await openWith("texto");
    rememberDiskContent("/vault/Bem-vindo.md", "texto");
    fakeVault.files.delete("/vault/Bem-vindo.md");

    await handleFileChanged("/vault/Bem-vindo.md");

    expect(useAppStore.getState().tabs).toHaveLength(0);
    expect(useAppStore.getState().conflicts["/vault/Bem-vindo.md"]).toBeUndefined();
  });

  it("recarrega uma aba limpa quando o disco muda", async () => {
    resetAutosaveForTests();
    await openWith("texto");
    const disk = await api.ReadFile("/vault/Bem-vindo.md");
    rememberDiskContent("/vault/Bem-vindo.md", disk);
    fakeVault.files.set("/vault/Bem-vindo.md", "externo");

    await handleFileChanged("/vault/Bem-vindo.md");

    expect(getTabContent("/vault/Bem-vindo.md")).toBe("externo");
    expect(useAppStore.getState().conflicts["/vault/Bem-vindo.md"]).toBeUndefined();
  });

  it("bloqueia o save quando o arquivo sumiu sem evento", async () => {
    resetAutosaveForTests();
    await openWith("meu texto");
    fakeVault.files.delete("/vault/Bem-vindo.md");
    markTabDirty("/vault/Bem-vindo.md");

    await saveNow();

    expect(useAppStore.getState().conflicts["/vault/Bem-vindo.md"]?.kind).toBe(
      "deleted"
    );
    expect(fakeVault.writes).toHaveLength(0);
  });

  it("limpa conflito e baseline ao fechar a aba", async () => {
    resetAutosaveForTests();
    initExternalChanges();
    const path = "/vault/Bem-vindo.md";
    const disk = await api.ReadFile(path);
    openTab(path, "Bem-vindo.md", disk);
    useAppStore.getState().setConflict(path, { kind: "modified", diskContent: disk });

    closeTabState(path, true);

    expect(useAppStore.getState().conflicts[path]).toBeUndefined();
    expect(useAppStore.getState().tabs).toHaveLength(0);
  });

  it("marca conflito quando o arquivo sujo é removido", async () => {
    resetAutosaveForTests();
    await openWith("meu texto");
    rememberDiskContent("/vault/Bem-vindo.md", "meu texto");
    markTabDirty("/vault/Bem-vindo.md");
    fakeVault.files.delete("/vault/Bem-vindo.md");

    await handleFileChanged("/vault/Bem-vindo.md");

    expect(useAppStore.getState().conflicts["/vault/Bem-vindo.md"]?.kind).toBe(
      "deleted"
    );
    expect(useAppStore.getState().tabs).toHaveLength(1);
  });

  it("recarregar resolve o conflito com o texto do disco", async () => {
    resetAutosaveForTests();
    await openWith("meu texto");
    const disk = "texto externo";
    fakeVault.files.set("/vault/Bem-vindo.md", disk);
    rememberDiskContent("/vault/Bem-vindo.md", "texto anterior");
    markTabDirty("/vault/Bem-vindo.md");
    await handleFileChanged("/vault/Bem-vindo.md");

    resolveConflictReload("/vault/Bem-vindo.md");

    expect(useAppStore.getState().conflicts["/vault/Bem-vindo.md"]).toBeUndefined();
    expect(getTabContent("/vault/Bem-vindo.md")).toBe(disk);
  });

  it("manter meu texto sobrescreve o disco", async () => {
    resetAutosaveForTests();
    await openWith("meu texto");
    const disk = "texto externo";
    fakeVault.files.set("/vault/Bem-vindo.md", disk);
    rememberDiskContent("/vault/Bem-vindo.md", "texto anterior");
    markTabDirty("/vault/Bem-vindo.md");
    await handleFileChanged("/vault/Bem-vindo.md");

    expect(await resolveConflictKeep("/vault/Bem-vindo.md")).toBe(true);
    expect(api.WriteFileIfUnchanged).toHaveBeenCalledWith(
      "/vault/Bem-vindo.md",
      "meu texto",
      "texto externo"
    );
    expect(useAppStore.getState().conflicts["/vault/Bem-vindo.md"]).toBeUndefined();
  });

  it("trata disco vazio como conflito legível", async () => {
    resetAutosaveForTests();
    await openWith("meu texto");
    vi.mocked(api.WriteFileIfUnchanged).mockResolvedValueOnce({
      written: false,
      conflict: true,
      deleted: false,
      unreadable: false,
      disk: "",
    });
    markTabDirty("/vault/Bem-vindo.md");

    await saveNow();

    expect(useAppStore.getState().conflicts["/vault/Bem-vindo.md"]).toEqual({
      kind: "modified",
      diskContent: "",
    });
  });

  it("manter meu texto resolve conflito de arquivo ilegível", async () => {
    resetAutosaveForTests();
    await openWith("meu texto");
    useAppStore
      .getState()
      .setConflict("/vault/Bem-vindo.md", { kind: "modified", diskContent: null });

    expect(await resolveConflictKeep("/vault/Bem-vindo.md")).toBe(true);
    expect(api.WriteFile).toHaveBeenCalledWith(
      "/vault/Bem-vindo.md",
      "meu texto"
    );
    expect(useAppStore.getState().conflicts["/vault/Bem-vindo.md"]).toBeUndefined();
  });

  it("não recarrega o grafo quando o texto não mudou links", async () => {
    resetAutosaveForTests();
    await openWith("texto sem links");
    rememberLinkSignature("/vault/Bem-vindo.md", "texto sem links");
    const before = useAppStore.getState().graphVersion;

    markTabDirty("/vault/Bem-vindo.md");
    await saveNow();

    expect(useAppStore.getState().graphVersion).toBe(before);
  });

  it("recarrega o grafo quando um link muda", async () => {
    resetAutosaveForTests();
    await openWith("[[Projetos]]");
    rememberLinkSignature("/vault/Bem-vindo.md", "texto sem links");
    const before = useAppStore.getState().graphVersion;

    markTabDirty("/vault/Bem-vindo.md");
    await saveNow();

    expect(useAppStore.getState().graphVersion).toBe(before + 1);
  });

  it("salva cada aba no seu próprio path", async () => {
    vi.useFakeTimers();
    resetAutosaveForTests();
    openTab("/vault/A.md", "A.md", "conteúdo A");
    openTab("/vault/B.md", "B.md", "conteúdo B");

    markTabDirty("/vault/A.md");
    markTabDirty("/vault/B.md");
    await vi.advanceTimersByTimeAsync(2000);

    expect(api.WriteFileIfUnchanged).toHaveBeenCalledWith("/vault/A.md", "conteúdo A", "");
    expect(api.WriteFileIfUnchanged).toHaveBeenCalledWith("/vault/B.md", "conteúdo B", "");
    expect(useAppStore.getState().tabs.every((tab) => !tab.dirty)).toBe(true);
  });

  it("saveBeforeClose devolve true só quando o disco aceitou", async () => {
    resetAutosaveForTests();
    await openWith("texto");
    markTabDirty("/vault/Bem-vindo.md");

    await expect(saveBeforeClose()).resolves.toBe(true);
    expect(api.WriteFileIfUnchanged).toHaveBeenCalledWith(
      "/vault/Bem-vindo.md",
      "texto",
      expect.any(String)
    );
  });

  it("saveBeforeClose devolve false e mantém o buffer quando falha", async () => {
    resetAutosaveForTests();
    await openWith("texto");
    vi.mocked(api.WriteFileIfUnchanged).mockRejectedValueOnce(new Error("disco cheio"));
    markTabDirty("/vault/Bem-vindo.md");

    await expect(saveBeforeClose()).resolves.toBe(false);
    expect(useAppStore.getState().hasUnsavedChanges).toBe(true);
    expect(useErrorStore.getState().notices).toHaveLength(0);
  });

  it("close guard só dá Quit depois de salvar", async () => {
    let handler: (() => Promise<void>) | undefined;
    vi.mocked(api.EventsOn).mockImplementation((event, callback) => {
      if (event === "before-close") handler = callback as () => Promise<void>;
      return () => {};
    });
    initCloseGuard();
    resetAutosaveForTests();
    await openWith("texto");
    markTabDirty("/vault/Bem-vindo.md");

    await handler?.();

    expect(handler).toBeDefined();
    expect(api.ConfirmClose).toHaveBeenCalledTimes(1);
    expect(api.AbortClose).not.toHaveBeenCalled();
  });

  it("close guard não duplica save em eventos repetidos", async () => {
    let handler: (() => Promise<void>) | undefined;
    vi.mocked(api.EventsOn).mockImplementation((event, callback) => {
      if (event === "before-close") handler = callback as () => Promise<void>;
      return () => {};
    });
    initCloseGuard();
    resetAutosaveForTests();
    await openWith("texto");
    markTabDirty("/vault/Bem-vindo.md");

    await Promise.all([handler?.(), handler?.()]);

    expect(api.WriteFileIfUnchanged).toHaveBeenCalledTimes(1);
    expect(api.ConfirmClose).toHaveBeenCalledTimes(1);
  });

  it("close guard aborta a saída e avisa quando o save falha", async () => {
    let handler: (() => Promise<void>) | undefined;
    vi.mocked(api.EventsOn).mockImplementation((event, callback) => {
      if (event === "before-close") handler = callback as () => Promise<void>;
      return () => {};
    });
    initCloseGuard();
    resetAutosaveForTests();
    await openWith("texto que não pode ser perdido");
    vi.mocked(api.WriteFileIfUnchanged).mockRejectedValueOnce(new Error("disco cheio"));
    markTabDirty("/vault/Bem-vindo.md");

    await handler?.();

    expect(api.Quit).not.toHaveBeenCalled();
    expect(api.ConfirmClose).not.toHaveBeenCalled();
    expect(api.AbortClose).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().hasUnsavedChanges).toBe(true);
    expect(useErrorStore.getState().notices).toHaveLength(0);
  });

  it("close guard libera o handshake se o próprio ConfirmClose falhar", async () => {
    let handler: (() => Promise<void>) | undefined;
    vi.mocked(api.EventsOn).mockImplementation((event, callback) => {
      if (event === "before-close") handler = callback as () => Promise<void>;
      return () => {};
    });
    initCloseGuard();
    resetAutosaveForTests();
    await openWith("texto salvo");
    markTabDirty("/vault/Bem-vindo.md");
    vi.mocked(api.ConfirmClose).mockRejectedValueOnce(new Error("falha ao sair"));

    await handler?.();

    expect(api.AbortClose).toHaveBeenCalledTimes(1);
  });
});
