import { describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { useAppStore } from "@/store/useAppStore";
import { useErrorStore } from "@/store/useErrorStore";
import { openTab } from "@/lib/editor-tabs";
import {
  initCloseGuard,
  markTabDirty,
  rememberLinkSignature,
  resetAutosaveForTests,
  saveBeforeClose,
  saveNow,
} from "@/hooks/useAutosave";

function openWith(content: string) {
  openTab("/vault/Bem-vindo.md", "Bem-vindo.md", content);
}

describe("useAutosave", () => {
  it("grava uma vez depois do debounce e limpa o estado sujo", async () => {
    vi.useFakeTimers();
    resetAutosaveForTests();
    openWith("conteúdo novo");

    markTabDirty("/vault/Bem-vindo.md");
    expect(api.WriteFile).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2000);

    expect(api.WriteFile).toHaveBeenCalledWith(
      "/vault/Bem-vindo.md",
      "conteúdo novo"
    );
    expect(useAppStore.getState().saveStatus).toBe("saved");
    expect(useAppStore.getState().hasUnsavedChanges).toBe(false);
    expect(useErrorStore.getState().notices).toHaveLength(0);
  });

  it("mantém o buffer sujo quando o disco recusa a gravação", async () => {
    vi.useFakeTimers();
    resetAutosaveForTests();
    openWith("conteúdo que não pode ser perdido");
    vi.mocked(api.WriteFile).mockRejectedValueOnce(new Error("disco cheio"));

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
    openWith("texto");
    vi.mocked(api.WriteFile).mockRejectedValueOnce(new Error("disco cheio"));
    markTabDirty("/vault/Bem-vindo.md");
    await saveNow();
    expect(useErrorStore.getState().notices).toHaveLength(1);

    markTabDirty("/vault/Bem-vindo.md");
    await saveNow();
    expect(useErrorStore.getState().notices).toHaveLength(0);
  });

  it("saveNow espera a cadeia e falha quando o disco recusou", async () => {
    resetAutosaveForTests();
    openWith("x");
    vi.mocked(api.WriteFile).mockRejectedValueOnce(new Error("permissão negada"));

    markTabDirty("/vault/Bem-vindo.md");
    await saveNow();

    expect(useAppStore.getState().hasUnsavedChanges).toBe(true);
  });

  it("não recarrega o grafo quando o texto não mudou links", async () => {
    resetAutosaveForTests();
    openWith("texto sem links");
    rememberLinkSignature("/vault/Bem-vindo.md", "texto sem links");
    const before = useAppStore.getState().graphVersion;

    markTabDirty("/vault/Bem-vindo.md");
    await saveNow();

    expect(useAppStore.getState().graphVersion).toBe(before);
  });

  it("recarrega o grafo quando um link muda", async () => {
    resetAutosaveForTests();
    openWith("[[Projetos]]");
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

    expect(api.WriteFile).toHaveBeenCalledWith("/vault/A.md", "conteúdo A");
    expect(api.WriteFile).toHaveBeenCalledWith("/vault/B.md", "conteúdo B");
    expect(useAppStore.getState().tabs.every((tab) => !tab.dirty)).toBe(true);
  });

  it("saveBeforeClose devolve true só quando o disco aceitou", async () => {
    resetAutosaveForTests();
    openWith("texto");
    markTabDirty("/vault/Bem-vindo.md");

    await expect(saveBeforeClose()).resolves.toBe(true);
    expect(api.WriteFile).toHaveBeenCalledWith("/vault/Bem-vindo.md", "texto");
  });

  it("saveBeforeClose devolve false e mantém o buffer quando falha", async () => {
    resetAutosaveForTests();
    openWith("texto");
    vi.mocked(api.WriteFile).mockRejectedValueOnce(new Error("disco cheio"));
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
    openWith("texto");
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
    openWith("texto");
    markTabDirty("/vault/Bem-vindo.md");

    await Promise.all([handler?.(), handler?.()]);

    expect(api.WriteFile).toHaveBeenCalledTimes(1);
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
    openWith("texto que não pode ser perdido");
    vi.mocked(api.WriteFile).mockRejectedValueOnce(new Error("disco cheio"));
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
    openWith("texto salvo");
    markTabDirty("/vault/Bem-vindo.md");
    vi.mocked(api.ConfirmClose).mockRejectedValueOnce(new Error("falha ao sair"));

    await handler?.();

    expect(api.AbortClose).toHaveBeenCalledTimes(1);
  });
});
