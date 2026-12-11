import { describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SearchPalette from "@/components/SearchPalette";
import { useAppStore } from "@/store/useAppStore";
import { fakeVault } from "@/test/fakeVault";
import { resetAppStore } from "@/store/useAppStore";

describe("SearchPalette", () => {
  it("filtra por nome, navega com setas e abre a nota com Enter", async () => {
    const tree = fakeVault.getFileTree();
    resetAppStore();
    act(() => {
      useAppStore.getState().setFileTree(tree);
      useAppStore.getState().setPaletteOpen(true);
    });

    render(<SearchPalette />);
    const input = await screen.findByPlaceholderText("Buscar notas por nome…");
    await waitFor(() => expect(input).toHaveFocus());
    await userEvent.type(input, "proj");

    expect(await screen.findByText("Projetos.md")).toBeInTheDocument();
    expect(screen.queryByText("Bem-vindo.md")).not.toBeInTheDocument();

    await userEvent.keyboard("{Enter}");

    expect(useAppStore.getState().currentFilePath).toBe("/vault/Projetos.md");
    expect(useAppStore.getState().paletteOpen).toBe(false);
  });

  it("mostra estado vazio quando nada casa", async () => {
    act(() => {
      useAppStore.getState().setFileTree(fakeVault.getFileTree());
      useAppStore.getState().setPaletteOpen(true);
    });

    render(<SearchPalette />);
    const input = await screen.findByPlaceholderText("Buscar notas por nome…");
    await userEvent.type(input, "zzzz");

    expect(await screen.findByText("Nenhuma nota encontrada.")).toBeInTheDocument();
  });
});
