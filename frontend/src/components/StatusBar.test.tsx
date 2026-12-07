import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import * as api from "@/lib/api";
import StatusBar from "@/components/StatusBar";
import { useAppStore } from "@/store/useAppStore";
import { useErrorStore } from "@/store/useErrorStore";

describe("StatusBar", () => {
  it("mostra o estado de save e as contagens do cofre", async () => {
    act(() => useAppStore.getState().setSaveStatus("saved"));
    render(<StatusBar />);

    expect(screen.getByText("Salvo")).toBeInTheDocument();
    expect(await screen.findByText("2 notas · 2 conexões")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("cria banner quando as estatísticas falham", async () => {
    vi.mocked(api.GetGraphStats).mockRejectedValueOnce(new Error("índice indisponível"));
    render(<StatusBar />);

    await waitFor(() => {
      expect(useErrorStore.getState().notices[0]?.title).toBe(
        "Não foi possível carregar as estatísticas"
      );
    });
  });

  it("mostra Não salvo quando o autosave falha", () => {
    act(() => useAppStore.getState().setSaveStatus("unsaved"));
    render(<StatusBar />);

    expect(screen.getByText("Não salvo")).toBeInTheDocument();
  });
});
