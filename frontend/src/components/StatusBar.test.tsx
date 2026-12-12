import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import * as api from "@/lib/api";
import StatusBar from "@/components/StatusBar";
import { useAppStore } from "@/store/useAppStore";
import { useErrorStore } from "@/store/useErrorStore";

function focusEditor(doc: string) {
  const state = EditorState.create({ doc });
  useAppStore.setState({
    editor: { state } as unknown as EditorView,
    focusMode: true,
    focusGoalWords: 10,
    focusStartedAt: Date.now(),
  });
}

describe("StatusBar", () => {
  it("mostra o estado de save e as contagens do cofre", async () => {
    act(() => useAppStore.getState().setSaveStatus("saved"));
    render(<StatusBar />);

    expect(screen.getByText("Salvo")).toBeInTheDocument();
    expect(await screen.findByText("2 notas · 2 conexões")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.queryByText(/palavras/)).not.toBeInTheDocument();
  });

  it("mostra contagem, meta e tempo da sessão no modo foco", () => {
    act(() => {
      focusEditor("uma duas três");
      useAppStore.setState({ focusStartedAt: Date.now() - 65_000 });
    });
    render(<StatusBar />);

    expect(screen.getByText("3 palavras · 13 caracteres")).toBeInTheDocument();
    expect(screen.getByText("Meta 3/10")).toBeInTheDocument();
    expect(screen.getByText("01:05")).toBeInTheDocument();
    expect(screen.queryByText("2 notas · 2 conexões")).not.toBeInTheDocument();
  });

  it("atualiza o tempo da sessão a cada segundo", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-12T12:00:00Z"));
    act(() => focusEditor("uma"));
    render(<StatusBar />);

    expect(screen.getByText("00:00")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText("00:02")).toBeInTheDocument();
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
