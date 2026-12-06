import { describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import ContextPanel from "@/components/ContextPanel";
import { useAppStore } from "@/store/useAppStore";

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
});
