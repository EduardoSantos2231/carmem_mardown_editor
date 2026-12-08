import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import * as api from "@/lib/api";
import GraphView from "@/components/GraphView";
import { useAppStore } from "@/store/useAppStore";

const graphData = {
  nodes: [
    {
      id: "/vault/A.md",
      name: "A",
      path: "/vault/A.md",
      linkCount: 0,
    },
  ],
  edges: [],
};

describe("GraphView", () => {
  it("mostra retry quando o grafo anterior estava vazio", async () => {
    vi.mocked(api.GetGraphData)
      .mockResolvedValueOnce({ nodes: [], edges: [] })
      .mockRejectedValueOnce(new Error("cofre indisponível"));

    act(() => {
      const store = useAppStore.getState();
      store.setConfig({ theme: "dark", documents: "/vault" });
      store.setShowGraph(true);
    });
    render(<GraphView />);

    expect(
      await screen.findByText(/Crie sua primeira nota para começar/)
    ).toBeInTheDocument();
    act(() => useAppStore.getState().bumpGraphVersion());

    expect(
      await screen.findByRole("button", { name: "Tentar de novo" })
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Crie sua primeira nota para começar/)
    ).not.toBeInTheDocument();
  });

  it("ignora resposta antiga depois de uma falha atual", async () => {
    let resolveFirst: ((value: typeof graphData) => void) | undefined;

    vi.mocked(api.GetGraphData)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve as typeof resolveFirst;
          })
      )
      .mockRejectedValueOnce(new Error("falha atual"));

    act(() => {
      const store = useAppStore.getState();
      store.setConfig({ theme: "dark", documents: "/vault" });
      store.setShowGraph(true);
    });
    render(<GraphView />);

    await waitFor(() => expect(api.GetGraphData).toHaveBeenCalledTimes(1));
    act(() => useAppStore.getState().bumpGraphVersion());
    await waitFor(() => expect(api.GetGraphData).toHaveBeenCalledTimes(2));

    expect(await screen.findByText("Não foi possível carregar o grafo")).toBeInTheDocument();

    await act(async () => {
      resolveFirst?.(graphData);
      await Promise.resolve();
    });
    expect(screen.getByText("Não foi possível carregar o grafo")).toBeInTheDocument();
  });
});
