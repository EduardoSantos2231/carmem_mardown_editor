import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Modal, { showModal } from "@/components/ui/Modal";

describe("Modal", () => {
  it("confirma com Enter e devolve o valor sem espaços", async () => {
    const cb = vi.fn();
    render(<Modal />);

    act(() => showModal("Nova nota", "nome-da-nota.md", cb));
    const input = await screen.findByRole("textbox");
    expect(input).toHaveFocus();
    await userEvent.type(input, "  Ideias  ");
    await userEvent.keyboard("{Enter}");

    expect(cb).toHaveBeenCalledWith("Ideias");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("fecha com Esc sem chamar o callback", async () => {
    const cb = vi.fn();
    render(<Modal />);

    act(() => showModal("Nova pasta", "nome da pasta", cb));
    await screen.findByRole("textbox");
    await userEvent.keyboard("{Escape}");

    expect(cb).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("mostra o valor inicial e o hint de destino", async () => {
    render(<Modal />);

    act(() => showModal("Renomear", "nome", vi.fn(), "antiga.md", "pasta atual"));
    const input = await screen.findByRole("textbox");

    expect(input).toHaveValue("antiga.md");
    expect(screen.getByText("pasta atual")).toBeInTheDocument();
  });
});
