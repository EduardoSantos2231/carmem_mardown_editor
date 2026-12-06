import { describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { useAppStore } from "@/store/useAppStore";
import {
  markUnsaved,
  resetAutosaveForTests,
  saveNow,
} from "@/hooks/useAutosave";

function openWith(content: string) {
  const store = useAppStore.getState();
  store.setCurrentFile("/vault/Bem-vindo.md", "Bem-vindo.md");
  store.setEditor({
    state: { doc: { toString: () => content } },
  } as never);
}

describe("useAutosave", () => {
  it("grava uma vez depois do debounce e limpa o estado sujo", async () => {
    vi.useFakeTimers();
    resetAutosaveForTests();
    openWith("conteúdo novo");

    markUnsaved();
    expect(api.WriteFile).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2000);

    expect(api.WriteFile).toHaveBeenCalledWith(
      "/vault/Bem-vindo.md",
      "conteúdo novo"
    );
    expect(useAppStore.getState().saveStatus).toBe("saved");
    expect(useAppStore.getState().hasUnsavedChanges).toBe(false);
  });

  it("mantém o buffer sujo quando o disco recusa a gravação", async () => {
    vi.useFakeTimers();
    resetAutosaveForTests();
    openWith("conteúdo que não pode ser perdido");
    vi.mocked(api.WriteFile).mockRejectedValueOnce(new Error("disco cheio"));

    markUnsaved();
    await vi.advanceTimersByTimeAsync(2000);

    expect(useAppStore.getState().hasUnsavedChanges).toBe(true);
    expect(useAppStore.getState().saveStatus).toBe("unsaved");
  });

  it("saveNow espera a cadeia e falha quando o disco recusou", async () => {
    resetAutosaveForTests();
    openWith("x");
    vi.mocked(api.WriteFile).mockRejectedValueOnce(new Error("permissão negada"));

    markUnsaved();
    await saveNow();

    expect(useAppStore.getState().hasUnsavedChanges).toBe(true);
  });
});
