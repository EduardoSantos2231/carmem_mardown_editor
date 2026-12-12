import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import ConflictBanner from "@/components/ConflictBanner";
import { getTabContent, openTab, tabExists } from "@/lib/editor-tabs";
import { useAppStore } from "@/store/useAppStore";

const PATH = "/vault/A.md";

function openWithConflict(diskContent: string | null, kind: "modified" | "deleted") {
  act(() => {
    openTab(PATH, "A.md", "meu texto");
    useAppStore.getState().setConflict(PATH, { kind, diskContent });
  });
  render(<ConflictBanner />);
}

describe("ConflictBanner", () => {
  it("mostra as duas versões nas diferenças", async () => {
    openWithConflict("texto externo", "modified");

    expect(screen.getByText("A.md mudou fora do app")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ver diferenças" }));

    expect(screen.getByText("texto externo")).toBeInTheDocument();
    expect(screen.getByText("meu texto")).toBeInTheDocument();
  });

  it("recarrega o disco e limpa o conflito", async () => {
    openWithConflict("texto externo", "modified");

    await userEvent.click(screen.getByRole("button", { name: "Recarregar do disco" }));

    expect(useAppStore.getState().conflicts[PATH]).toBeUndefined();
    expect(getTabContent(PATH)).toBe("texto externo");
  });

  it("fecha a aba quando o arquivo foi removido", async () => {
    openWithConflict(null, "deleted");

    expect(screen.getByText("A.md foi removido fora do app")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Fechar aba" }));

    expect(tabExists(PATH)).toBe(false);
    expect(useAppStore.getState().conflicts[PATH]).toBeUndefined();
  });
});
