import { describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TabBar from "@/components/TabBar";
import { useAppStore } from "@/store/useAppStore";
import { openTab } from "@/lib/editor-tabs";

describe("TabBar", () => {
  it("mostra as abas abertas e alterna ao clicar", async () => {
    act(() => {
      openTab("/vault/A.md", "A.md", "A");
      openTab("/vault/B.md", "B.md", "B");
    });
    render(<TabBar />);

    expect(screen.getByRole("tab", { name: /A\.md/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /B\.md/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: /A\.md/ }));
    expect(useAppStore.getState().currentFilePath).toBe("/vault/A.md");
  });

  it("fecha uma aba limpa e some quando sobra uma", async () => {
    act(() => {
      openTab("/vault/A.md", "A.md", "A");
      openTab("/vault/B.md", "B.md", "B");
    });
    render(<TabBar />);

    await userEvent.click(screen.getByRole("button", { name: "Fechar B.md" }));

    await waitFor(() => {
      expect(useAppStore.getState().tabs).toHaveLength(1);
    });
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });
});
