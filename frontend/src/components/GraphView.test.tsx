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
  it("ignora resposta antiga depois de uma falha atual", async () => {
    let resolveFirst: ((value: typeof graphData) => void) | undefined;
    let rejectSecond: ((reason: Error) => void) | undefined;

    vi.mocked(api.GetGraphData)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve as typeof resolveFirst;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            rejectSecond = reject;
          })
      );

    act(() => {
      const store = useAppStore.getState();
      store.setConfig({ theme: "dark", documents: "/vault" });
      store.setShowGraph(true);
    });
    render(<GraphView />);

    await waitFor(() => expect(api.GetGraphData).toHaveBeenCalledTimes(1));
    act(() => useAppStore.getState().bumpGraphVersion());
    await waitFor(() => expect(api.GetGraphData).toHaveBeenCalledTimes(2));

    await act(async () => {
      rejectSecond?.(new Error("falha atual"));
      await Promise.resolve();
    });
    expect(await screen.findByText("Não foi possível carregar o grafo")).toBeInTheDocument();

    await act(async () => {
      resolveFirst?.(graphData);
      await Promise.resolve();
    });
    expect(screen.getByText("Não foi possível carregar o grafo")).toBeInTheDocument();
  });
});
