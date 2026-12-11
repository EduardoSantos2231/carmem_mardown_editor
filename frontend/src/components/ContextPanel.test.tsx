import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as api from "@/lib/api";
import ContextPanel from "@/components/ContextPanel";
import { useAppStore } from "@/store/useAppStore";
import { useErrorStore } from "@/store/useErrorStore";

describe("ContextPanel", () => {
  it("mostra outline, backlinks e conexões da nota aberta", async () => {
    act(() => {
      const store = useAppStore.getState();
      store.setCurrentFile("/vault/Bem-vindo.md", "Bem-vindo.md");
      store.setEditor({
        state: {
          doc: { toString: () => "# Título\n\n## Seção" },
        },
      } as never);
    });

    render(<ContextPanel />);

    expect(await screen.findByText("Título")).toBeInTheDocument();
    expect(screen.getByText("Seção")).toBeInTheDocument();
    expect(await screen.findByText("Projetos")).toBeInTheDocument();
    expect(screen.getByText("Entrada · 1")).toBeInTheDocument();
    expect(screen.getByText("Saída · 1")).toBeInTheDocument();
  });

  it("ativa o título pelo teclado", async () => {
    const dispatch = vi.fn();
    const focus = vi.fn();
    act(() => {
      const store = useAppStore.getState();
      store.setCurrentFile("/vault/Bem-vindo.md", "Bem-vindo.md");
      store.setEditor({
        state: {
          doc: {
            toString: () => "# Título",
            line: () => ({ from: 0 }),
          },
        },
        dispatch,
        focus,
      } as never);
    });

    render(<ContextPanel />);
    const item = await screen.findByRole("button", { name: "Título" });
    item.focus();
    await userEvent.keyboard("{Enter}");

    expect(dispatch).toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
  });

  it("cria banner quando as conexões falham", async () => {
    act(() => {
      useAppStore.getState().setCurrentFile("/vault/A.md", "A.md");
    });
    vi.mocked(api.GetNoteConnections).mockRejectedValueOnce(
      new Error("conexões indisponíveis")
    );
    render(<ContextPanel />);

    await waitFor(() => {
      expect(useErrorStore.getState().notices[0]?.title).toBe(
        "Não foi possível carregar as conexões"
      );
    });
  });
});
