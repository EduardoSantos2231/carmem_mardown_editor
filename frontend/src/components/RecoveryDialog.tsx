import { useCallback, useEffect, useId, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { showAlert, showConfirm, showModal } from "@/components/ui/Modal";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { logError } from "@/lib/report-error";
import * as go from "@/lib/api";
import type { HistoryVersion, TrashItem } from "@/lib/api";
import "./RecoveryDialog.css";

export type RecoveryTarget =
  | { kind: "trash" }
  | { kind: "history"; path: string; name: string };

interface Props {
  target: RecoveryTarget;
  onClose: () => void;
  onRestored: (path: string | null) => void | Promise<void>;
  onRestoreVersion: (
    path: string,
    name: string,
    content: string
  ) => void | Promise<void>;
}

/** Lixeira e histórico usam o mesmo diálogo: a lista muda, o contrato não. */
export default function RecoveryDialog({
  target,
  onClose,
  onRestored,
  onRestoreVersion,
}: Props) {
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [versions, setVersions] = useState<HistoryVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [preview, setPreview] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useFocusTrap(true, cardRef, onClose);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (target.kind === "trash") {
        setTrash(await go.GetTrash());
        setVersions([]);
      } else {
        setVersions(await go.GetHistory(target.path));
        setTrash([]);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [target]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPreviewId(null);
    setPreview("");
  }, [target]);

  const afterRestore = async (item: TrashItem, resultPath: string) => {
    await onRestored(item.isDir ? null : resultPath);
    onClose();
  };

  const restore = async (item: TrashItem, name = "") => {
    setBusy(true);
    try {
      const result = await go.RestoreFromTrash(item.id, name);
      if (result.conflict) {
        const suggestion = restoredName(item);
        showModal(
          "Nome em uso",
          suggestion,
          async (value) => {
            try {
              const retry = await go.RestoreFromTrash(item.id, value);
              if (retry.conflict) {
                showAlert(
                  "Nome ainda em uso",
                  "Escolha outro nome para restaurar o item."
                );
                return;
              }
              if (!retry.restored) throw new Error("restauração não confirmada");
              await afterRestore(item, retry.path);
            } catch (err) {
              logError("trash-restore", err);
              showAlert("Não foi possível restaurar", String(err));
            }
          },
          suggestion
        );
        return;
      }
      if (!result.restored) throw new Error("restauração não confirmada");
      await afterRestore(item, result.path);
    } catch (err) {
      logError("trash-restore", err);
      showAlert("Não foi possível restaurar", String(err));
    } finally {
      setBusy(false);
    }
  };

  const readVersion = async (version: HistoryVersion) => {
    setPreviewId(version.id);
    setPreview("");
    setPreviewLoading(true);
    try {
      if (target.kind !== "history") return;
      setPreview(await go.ReadHistoryVersion(target.path, version.id));
    } catch (err) {
      logError("history-preview", err);
      showAlert("Não foi possível abrir a versão", String(err));
    } finally {
      setPreviewLoading(false);
    }
  };

  const restoreVersion = (version: HistoryVersion) => {
    if (target.kind !== "history") return;
    showConfirm(
      "Restaurar versão",
      `Substituir o conteúdo atual de "${target.name}" pela versão de ${formatDate(version.savedAt)}? A versão restaurada será gravada como uma nova alteração.`,
      async () => {
        setBusy(true);
        try {
          const content = await go.ReadHistoryVersion(target.path, version.id);
          await onRestoreVersion(target.path, target.name, content);
          onClose();
        } catch (err) {
          logError("history-restore", err);
          showAlert("Não foi possível restaurar a versão", String(err));
        } finally {
          setBusy(false);
        }
      },
      null,
      true
    );
  };

  const isTrash = target.kind === "trash";
  const title = isTrash
    ? "Lixeira"
    : `Histórico — ${target.name}`;

  return (
    /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Esc fecha; o scrim é atalho de mouse */
    <div
      className="modal-scrim"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={cardRef}
        className="modal-card recovery-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="recovery-head">
          <div className="recovery-title">
            <Icon name={isTrash ? "trash-2" : "file-text"} size={16} />
            <h3 className="modal-title" id={titleId}>
              {title}
            </h3>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="ib"
            aria-label="Fechar"
            onClick={onClose}
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        {isTrash ? (
          <p className="modal-text recovery-hint">
            Itens excluídos ficam aqui por 30 dias. Restaurar devolve o item ao
            caminho original; nada é sobrescrito.
          </p>
        ) : (
          <p className="modal-text recovery-hint">
            Uma versão é guardada a cada save. Restaurar substitui o texto atual
            e mantém o histórico antigo.
          </p>
        )}

        {error ? (
          <div className="recovery-error" role="alert">
            <span>Não foi possível carregar: {error}</span>
            <button type="button" className="btn-ghost" onClick={() => void load()}>
              Tentar de novo
            </button>
          </div>
        ) : loading ? (
          <p className="recovery-empty">Carregando…</p>
        ) : isTrash ? (
          trash.length ? (
            <ul className="recovery-list" aria-label="Itens na lixeira">
              {trash.map((item, index) => (
                <li className="recovery-row" key={item.id}>
                  <div className="recovery-info">
                    <b className="recovery-name">{item.name}</b>
                    <span className="recovery-meta">
                      {item.isDir ? "pasta" : "nota"} · {item.path} ·{" "}
                      {formatDate(item.deletedAt)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    aria-label={`Restaurar ${item.name}, item ${index + 1} da lixeira`}
                    disabled={busy}
                    onClick={() => void restore(item)}
                  >
                    Restaurar
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="recovery-empty">A lixeira está vazia.</p>
          )
        ) : versions.length ? (
          <>
            <ul className="recovery-list" aria-label="Versões da nota">
              {versions.map((version, index) => (
                <li className="recovery-row" key={version.id}>
                  <div className="recovery-info">
                    <b className="recovery-name">
                      {formatDate(version.savedAt)}
                    </b>
                    <span className="recovery-meta">
                      {formatSize(version.size)}
                    </span>
                  </div>
                  <div className="recovery-actions">
                    <button
                      type="button"
                      className="btn-ghost"
                      aria-label={`Ver versão ${index + 1} de ${formatDate(version.savedAt)}`}
                      aria-pressed={previewId === version.id}
                      onClick={() => void readVersion(version)}
                    >
                      Ver
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      aria-label={`Restaurar versão ${index + 1} de ${formatDate(version.savedAt)}`}
                      disabled={busy}
                      onClick={() => restoreVersion(version)}
                    >
                      Restaurar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {previewId && (
              <div className="recovery-preview-wrap">
                <span className="recovery-preview-label">
                  Prévia da versão
                </span>
                {previewLoading ? (
                  <p className="recovery-empty">Carregando…</p>
                ) : (
                  <pre className="recovery-preview" aria-label="Conteúdo da versão">
                    {preview}
                  </pre>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="recovery-empty">
            Nenhuma versão salva ainda. O histórico começa no próximo save.
          </p>
        )}

        <div className="modal-actions recovery-footer">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

function restoredName(item: TrashItem) {
  const dot = item.isDir ? -1 : item.name.lastIndexOf(".");
  if (dot <= 0) return `${item.name} (restaurado)`;
  return `${item.name.slice(0, dot)} (restaurado)${item.name.slice(dot)}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
  });
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
