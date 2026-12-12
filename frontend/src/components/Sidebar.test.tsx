import { describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import * as api from "@/lib/api";
import { chooseVault } from "@/components/Sidebar";
import { useAppStore } from "@/store/useAppStore";

describe("chooseVault", () => {
  it("troca o cofre, limpa a nota aberta e recarrega a árvore", async () => {
    act(() => {
      const store = useAppStore.getState();
      store.setCurrentFile("/old/Nota.md", "Nota.md");
      store.setSelectedPath("/old/Nota.md");
    });
    vi.mocked(api.ChooseDocumentsFolder).mockResolvedValueOnce("/new-vault");
    vi.mocked(api.GetConfig).mockResolvedValueOnce({
      theme: "dark",
      documents: "/new-vault",
    });
    vi.mocked(api.GetFileTree).mockResolvedValueOnce([]);

    await chooseVault();

    expect(api.SetDocumentsFolder).toHaveBeenCalledWith("/new-vault");
    const state = useAppStore.getState();
    expect(state.config?.documents).toBe("/new-vault");
    expect(state.currentFilePath).toBeNull();
    expect(state.selectedPath).toBeNull();
    expect(state.isEditorLocked).toBe(true);
  });

  it("não troca quando o save pendente falha", async () => {
    act(() => {
      const store = useAppStore.getState();
      store.setCurrentFile("/old/Nota.md", "Nota.md");
      store.setHasUnsavedChanges(true);
      store.setEditor({
        state: { doc: { toString: () => "texto" } },
      } as never);
    });
    vi.mocked(api.WriteFileIfUnchanged).mockRejectedValueOnce(new Error("disco cheio"));

    await chooseVault();

    expect(api.ChooseDocumentsFolder).not.toHaveBeenCalled();
    expect(api.SetDocumentsFolder).not.toHaveBeenCalled();
    expect(useAppStore.getState().hasUnsavedChanges).toBe(true);
  });
});
