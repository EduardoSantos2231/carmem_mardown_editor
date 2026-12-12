import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Modal, { showModal, showConfirm, showAlert } from "@/components/ui/Modal";
import UpdateAlert from "@/components/UpdateAlert";
import { useAppStore } from "@/store/useAppStore";
import type { UpdateInfo } from "@/types";

const update: UpdateInfo = {
  hasUpdate: true,
  latest: "2.0.0",
  current: "1.0.0",
  downloadUrl: "https://example.com/carmem",
  changelog: "Novidades",
};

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

  it("expõe diálogo modal rotulado pelo título", () => {
    render(<Modal />);

    act(() => showModal("Nova nota", "nome", vi.fn()));
    const dialog = screen.getByRole("dialog");

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleName("Nova nota");
  });

  it("cicla Tab e Shift+Tab dentro do cartão", async () => {
    render(<Modal />);
    act(() => showModal("Nova nota", "nome", vi.fn()));

    const input = screen.getByRole("textbox");
    const cancel = screen.getByRole("button", { name: "Cancelar" });
    const ok = screen.getByRole("button", { name: "OK" });
    expect(input).toHaveFocus();

    await userEvent.tab();
    expect(cancel).toHaveFocus();
    await userEvent.tab();
    expect(ok).toHaveFocus();
    await userEvent.tab();
    expect(input).toHaveFocus();

    await userEvent.tab({ shift: true });
    expect(ok).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(cancel).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(input).toHaveFocus();
  });

  it("mantém Tab no único controle do alerta", async () => {
    render(<Modal />);
    act(() => showAlert("Aviso", "Algo aconteceu"));

    const ok = screen.getByRole("button", { name: "OK" });
    expect(ok).toHaveFocus();
    await userEvent.tab();
    expect(ok).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(ok).toHaveFocus();
  });

  it("devolve o foco ao gatilho ao fechar com Esc", async () => {
    render(
      <>
        <button onClick={() => showModal("Nova nota", "nome", vi.fn())}>Abrir</button>
        <Modal />
      </>
    );
    const opener = screen.getByRole("button", { name: "Abrir" });

    await userEvent.click(opener);
    expect(screen.getByRole("textbox")).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("cai no body quando o gatilho foi removido", async () => {
    const { rerender } = render(
      <>
        <button onClick={() => showModal("Nova nota", "nome", vi.fn())}>Abrir</button>
        <button>Fundo</button>
        <Modal />
      </>
    );

    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(screen.getByRole("textbox")).toHaveFocus();

    // mesmo slot do Modal: o estado aberto sobrevive à remoção do gatilho
    rerender(
      <>
        <span />
        <button>Fundo</button>
        <Modal />
      </>
    );
    screen.getByRole("button", { name: "Fundo" }).focus();
    expect(screen.getByRole("button", { name: "Fundo" })).toHaveFocus();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(document.body);
  });

  it("só o trap do topo responde ao teclado", async () => {
    useAppStore.setState({ updateInfo: update });
    render(
      <>
        <UpdateAlert />
        <Modal />
      </>
    );
    await screen.findByRole("dialog", { name: "Nova versão disponível" });
    act(() => showModal("Nova nota", "nome", vi.fn()));
    expect(screen.getByRole("textbox")).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Nova versão disponível" })
    ).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(useAppStore.getState().updateInfo).toBeNull();
  });

  it("fechar o modal de baixo não rouba o foco do topo", async () => {
    useAppStore.setState({ updateInfo: update });
    render(
      <>
        <UpdateAlert />
        <Modal />
      </>
    );
    await screen.findByRole("dialog", { name: "Nova versão disponível" });
    act(() => showModal("Nova nota", "nome", vi.fn()));
    const input = screen.getByRole("textbox");
    expect(input).toHaveFocus();

    act(() => useAppStore.getState().setUpdateInfo(null));

    expect(
      screen.queryByRole("dialog", { name: "Nova versão disponível" })
    ).not.toBeInTheDocument();
    expect(input).toHaveFocus();
  });

  it("mantém o foco no modal e Enter não ativa o fundo", async () => {
    const background = vi.fn();
    render(
      <>
        <button onClick={background}>Fundo</button>
        <Modal />
      </>
    );
    screen.getByRole("button", { name: "Fundo" }).focus();
    act(() => showModal("Nova nota", "nome", vi.fn()));

    const dialog = screen.getByRole("dialog");
    for (let i = 0; i < 5; i++) {
      await userEvent.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    await userEvent.keyboard("{Enter}");

    expect(background).not.toHaveBeenCalled();
  });

  it("foca Confirmar em confirmação normal e Enter confirma", async () => {
    const onConfirm = vi.fn();
    render(<Modal />);
    act(() => showConfirm("Excluir", "Tem certeza?", onConfirm));

    const confirm = screen.getByRole("button", { name: "Confirmar" });
    expect(confirm).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("foca Cancelar em confirmação perigosa e Enter cancela", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<Modal />);
    act(() => showConfirm("Excluir", "Tem certeza?", onConfirm, onCancel, true));

    const cancel = screen.getByRole("button", { name: "Cancelar" });
    expect(cancel).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("Esc e clique no scrim cancelam a confirmação", async () => {
    const onCancel = vi.fn();
    render(<Modal />);
    act(() => showConfirm("Excluir", "Tem certeza?", vi.fn(), onCancel, true));

    await userEvent.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    act(() => showConfirm("Excluir", "Tem certeza?", vi.fn(), onCancel, true));
    await userEvent.click(document.querySelector(".modal-scrim")!);
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("UpdateAlert", () => {
  it("abre como diálogo acessível com foco em Depois", async () => {
    useAppStore.setState({ updateInfo: update });
    render(<UpdateAlert />);

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleName("Nova versão disponível");
    expect(screen.getByRole("button", { name: "Depois" })).toHaveFocus();
  });

  it("cicla Tab entre Depois e Baixar", async () => {
    useAppStore.setState({ updateInfo: update });
    render(<UpdateAlert />);

    const later = screen.getByRole("button", { name: "Depois" });
    const download = screen.getByRole("button", { name: "Baixar" });

    await userEvent.tab();
    expect(download).toHaveFocus();
    await userEvent.tab();
    expect(later).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(download).toHaveFocus();
  });

  it("Esc fecha e devolve o foco ao gatilho", async () => {
    function Harness() {
      return (
        <>
          <button onClick={() => useAppStore.getState().setUpdateInfo(update)}>
            Ver atualização
          </button>
          <UpdateAlert />
        </>
      );
    }
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Ver atualização" });

    await userEvent.click(opener);
    expect(screen.getByRole("button", { name: "Depois" })).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("Enter em Depois fecha sem abrir o download", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    useAppStore.setState({ updateInfo: update });
    render(<UpdateAlert />);

    await userEvent.keyboard("{Enter}");

    expect(openSpy).not.toHaveBeenCalled();
    expect(useAppStore.getState().updateInfo).toBeNull();
    openSpy.mockRestore();
  });
});
