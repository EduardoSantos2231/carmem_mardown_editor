import { describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ErrorBanner from "@/components/ErrorBanner";
import { useErrorStore } from "@/store/useErrorStore";

describe("ErrorBanner", () => {
  it("mostra o primeiro erro e fecha", async () => {
    render(<ErrorBanner />);
    act(() => {
      useErrorStore.getState().push({
        source: "save",
        title: "Falha ao salvar",
        message: "disco cheio",
        key: "save:A",
      });
    });

    expect(screen.getByText("Falha ao salvar")).toBeInTheDocument();
    expect(screen.getByText("disco cheio")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
    expect(screen.queryByText("Falha ao salvar")).not.toBeInTheDocument();
  });

  it("mostra quantos avisos estão na fila", () => {
    render(<ErrorBanner />);
    act(() => {
      const store = useErrorStore.getState();
      store.push({ source: "save", title: "Falha", message: "um", key: "save:A" });
      store.push({ source: "tree", title: "Falha", message: "dois", key: "tree" });
    });

    expect(screen.getByText("+1")).toBeInTheDocument();
  });
});
