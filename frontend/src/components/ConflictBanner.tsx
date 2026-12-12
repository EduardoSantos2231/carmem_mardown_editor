import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { getTabContent } from "@/lib/editor-tabs";
import { resolveConflictKeep, resolveConflictReload } from "@/hooks/useAutosave";
import { showConfirm } from "@/components/ui/Modal";
import "./ConflictBanner.css";

export default function ConflictBanner() {
  const conflicts = useAppStore((s) => s.conflicts);
  const currentPath = useAppStore((s) => s.currentFilePath);
  const [showDiff, setShowDiff] = useState(false);
  const [busy, setBusy] = useState(false);

  const path =
    currentPath && conflicts[currentPath] ? currentPath : Object.keys(conflicts)[0];
  if (!path) return null;

  const conflict = conflicts[path];
  const buffer = getTabContent(path) ?? "";
  const name = path.split("/").pop() ?? path;
  const deleted = conflict.kind === "deleted";
  const unreadable = conflict.kind === "modified" && conflict.diskContent === null;

  const keep = () => {
    showConfirm(
      "Sobrescrever o disco?",
      `O texto de ${name} será substituído pela sua versão. A alteração externa será perdida.`,
      async () => {
        setBusy(true);
        await resolveConflictKeep(path);
        setBusy(false);
      },
      null,
      true
    );
  };

  return (
    <div className="conflict-banner" role="alert" aria-busy={busy}>
      <div className="conflict-banner-text">
        <b>
          {deleted
            ? `${name} foi removido fora do app`
            : `${name} mudou fora do app`}
        </b>
        <span>
          {deleted
            ? "Sua versão não foi salva."
            : unreadable
              ? "O arquivo externo não pôde ser lido; manter meu texto sobrescreve."
              : "O save está bloqueado até você escolher."}
        </span>
      </div>
      <div className="conflict-actions">
        <button
          type="button"
          className="btn-ghost"
          disabled={unreadable || busy}
          onClick={() => resolveConflictReload(path)}
        >
          {deleted ? "Fechar aba" : "Recarregar do disco"}
        </button>
        <button type="button" className="btn-danger" disabled={busy} onClick={keep}>
          {deleted ? "Recriar com meu texto" : "Manter meu texto"}
        </button>
        <button
          type="button"
          className="btn-ghost"
          aria-expanded={showDiff}
          aria-controls="conflict-diff"
          disabled={busy}
          onClick={() => setShowDiff((visible) => !visible)}
        >
          {showDiff ? "Ocultar diferenças" : "Ver diferenças"}
        </button>
      </div>
      {showDiff && (
        <div className="conflict-diff" id="conflict-diff" role="region" aria-label="Diferenças">
          <div>
            <span>Disco</span>
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- bloco rolável precisa de foco para teclado */}
            <pre tabIndex={0}>{conflict.diskContent ?? "arquivo removido ou ilegível"}</pre>
          </div>
          <div>
            <span>Seu texto</span>
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- bloco rolável precisa de foco para teclado */}
            <pre tabIndex={0}>{buffer}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
