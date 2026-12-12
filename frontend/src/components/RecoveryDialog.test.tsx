import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import RecoveryDialog, {
  type RecoveryTarget,
} from "@/components/RecoveryDialog";
import Modal from "@/components/ui/Modal";
import { fakeVault } from "@/test/fakeVault";

const PATH = "/vault/Nota.md";

function renderTrash(
  callbacks: {
    onClose?: () => void;
    onRestored?: (path: string | null) => void | Promise<void>;
  } = {}
) {
  const onClose = vi.fn(callbacks.onClose);
  const onRestored = vi.fn(callbacks.onRestored);
  render(
    <>
      <RecoveryDialog
        target={{ kind: "trash" }}
        onClose={onClose}
        onRestored={onRestored}
        onRestoreVersion={vi.fn()}
      />
      <Modal />
    </>
  );
  return { onClose, onRestored };
}

function renderHistory(target: RecoveryTarget, onRestoreVersion = vi.fn()) {
  const onClose = vi.fn();
  render(
    <>
      <RecoveryDialog
        target={target}
        onClose={onClose}
        onRestored={vi.fn()}
        onRestoreVersion={onRestoreVersion}
      />
      <Modal />
    </>
  );
  return { onClose, onRestoreVersion };
}

describe("RecoveryDialog", () => {
  it("lista a lixeira e restaura o item", async () => {
    fakeVault.reset({ [PATH]: "conteúdo" });
    fakeVault.deletePath(PATH);
    const { onClose, onRestored } = renderTrash();

    const row = await screen.findByText("Nota.md");
    expect(row).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Restaurar Nota\.md, item 1/ }));

    await waitFor(() => expect(onRestored).toHaveBeenCalledWith(PATH));
    expect(onClose).toHaveBeenCalled();
    expect(fakeVault.files.get(PATH)).toBe("conteúdo");
  });

  it("resolve conflito de nome sem sobrescrever", async () => {
    fakeVault.reset({ [PATH]: "antigo" });
    fakeVault.deletePath(PATH);
    fakeVault.writeFile(PATH, "novo");
    const { onRestored } = renderTrash();

    await screen.findByText("Nota.md");
    await userEvent.click(screen.getByRole("button", { name: /^Restaurar Nota\.md, item 1/ }));

    const input = await screen.findByRole("textbox");
    expect(input).toHaveValue("Nota (restaurado).md");
    await userEvent.keyboard("{Enter}");

    await waitFor(() =>
      expect(onRestored).toHaveBeenCalledWith("/vault/Nota (restaurado).md")
    );
    expect(fakeVault.files.get(PATH)).toBe("novo");
    expect(fakeVault.files.get("/vault/Nota (restaurado).md")).toBe("antigo");
  });

  it("mostra erro de restauração e permite tentar de novo", async () => {
    fakeVault.reset({ [PATH]: "conteúdo" });
    fakeVault.deletePath(PATH);
    renderTrash();

    await screen.findByText("Nota.md");
    fakeVault.failTrashError = new Error("disco cheio");
    await userEvent.click(screen.getByRole("button", { name: /^Restaurar Nota\.md, item 1/ }));
    expect(await screen.findByText("Não foi possível restaurar")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "OK" }));
    fakeVault.failTrashError = null;
    await userEvent.click(screen.getByRole("button", { name: /^Restaurar Nota\.md, item 1/ }));
    await waitFor(() => expect(fakeVault.files.get(PATH)).toBe("conteúdo"));
  });

  it("mostra lixeira vazia", async () => {
    renderTrash();
    expect(await screen.findByText("A lixeira está vazia.")).toBeInTheDocument();
  });

  it("mostra erro e tenta de novo", async () => {
    fakeVault.failTrashError = new Error("disco indisponível");
    renderTrash();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "disco indisponível"
    );
    fakeVault.failTrashError = null;
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("A lixeira está vazia.")).toBeInTheDocument();
  });

  it("lista versões, pré-visualiza e restaura a escolhida", async () => {
    fakeVault.reset({ [PATH]: "v1" });
    fakeVault.writeFile(PATH, "v1");
    fakeVault.writeFile(PATH, "v2");
    const onRestoreVersion = vi.fn().mockResolvedValue(undefined);
    const { onClose } = renderHistory(
      { kind: "history", path: PATH, name: "Nota.md" },
      onRestoreVersion
    );

    const versions = await screen.findAllByRole("listitem");
    expect(versions).toHaveLength(2);

    await userEvent.click(screen.getAllByRole("button", { name: /^Ver versão \d+ de/ })[1]);
    expect(await screen.findByLabelText("Conteúdo da versão")).toHaveTextContent(
      "v1"
    );

    await userEvent.click(
      screen.getAllByRole("button", { name: /^Restaurar versão \d+ de/ })[1]
    );
    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }));

    await waitFor(() =>
      expect(onRestoreVersion).toHaveBeenCalledWith(PATH, "Nota.md", "v1")
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("mostra histórico vazio", async () => {
    renderHistory({ kind: "history", path: PATH, name: "Nota.md" });
    expect(
      await screen.findByText(
        "Nenhuma versão salva ainda. O histórico começa no próximo save."
      )
    ).toBeInTheDocument();
  });

  it("mostra erro do histórico e tenta de novo", async () => {
    fakeVault.failHistoryError = new Error("histórico quebrado");
    renderHistory({ kind: "history", path: PATH, name: "Nota.md" });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "histórico quebrado"
    );
    fakeVault.failHistoryError = null;
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(
      await screen.findByText(
        "Nenhuma versão salva ainda. O histórico começa no próximo save."
      )
    ).toBeInTheDocument();
  });

  it("fecha com Esc e mantém o diálogo acessível", async () => {
    const { onClose } = renderTrash();
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getAllByRole("button", { name: "Fechar" })[0]).toHaveFocus();

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      );
    });
    expect(onClose).toHaveBeenCalled();
  });
});
