import { describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import StatusBar from "@/components/StatusBar";
import { useAppStore } from "@/store/useAppStore";

describe("StatusBar", () => {
  it("mostra o estado de save e as contagens do cofre", async () => {
    act(() => useAppStore.getState().setSaveStatus("saved"));
    render(<StatusBar />);

    expect(screen.getByText("Salvo")).toBeInTheDocument();
    expect(await screen.findByText("2 notas · 2 conexões")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("mostra Não salvo quando o autosave falha", () => {
    act(() => useAppStore.getState().setSaveStatus("unsaved"));
    render(<StatusBar />);

    expect(screen.getByText("Não salvo")).toBeInTheDocument();
  });
});
