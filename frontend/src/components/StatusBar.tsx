import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useAppStore } from "@/store/useAppStore";
import { zoomIn, zoomOut, resetZoom } from "@/hooks/useZoom";
import * as go from "@/lib/api";
import { clearError, reportError } from "@/lib/report-error";

function formatSession(total: number) {
  const hours = Math.floor(total / 3600);
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
}

export default function StatusBar() {
  const saveStatus = useAppStore((s) => s.saveStatus);
  const isPreviewVisible = useAppStore((s) => s.isPreviewVisible);
  const currentFilePath = useAppStore((s) => s.currentFilePath);
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const graphVersion = useAppStore((s) => s.graphVersion);
  const focusMode = useAppStore((s) => s.focusMode);
  const focusGoalWords = useAppStore((s) => s.focusGoalWords);
  const focusStartedAt = useAppStore((s) => s.focusStartedAt);
  const editor = useAppStore((s) => s.editor);
  const docVersion = useAppStore((s) => s.docVersion);
  const [stats, setStats] = useState({ notes: 0, edges: 0, unresolved: 0 });
  const [now, setNow] = useState(() => Date.now());

  const [words, chars] = useMemo(() => {
    if (!focusMode || !editor) return [0, 0];
    const text = editor.state.doc.toString();
    const matches = text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu);
    return [matches?.length ?? 0, text.length];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- editor.state.doc muda no lugar; docVersion é o sinal de invalidação
  }, [focusMode, editor, docVersion, currentFilePath]);

  useEffect(() => {
    if (!focusMode || !focusStartedAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [focusMode, focusStartedAt]);

  const elapsed = focusStartedAt ? Math.max(0, Math.floor((now - focusStartedAt) / 1000)) : 0;

  useEffect(() => {
    let alive = true;
    go.GetGraphStats()
      .then((d) => {
        if (!alive) return;
        clearError("stats");
        setStats(d);
      })
      .catch((err) => {
        if (!alive) return;
        reportError("stats", err, {
          title: "Não foi possível carregar as estatísticas",
          key: "stats",
        });
      });
    return () => {
      alive = false;
    };
  }, [graphVersion]);

  return (
    <footer className="status" id="status-bar">
      <span className="flex items-center gap-1.5">
        {saveStatus === "saved" && (
          <>
            <span className="ok" />
            Salvo
          </>
        )}
        {saveStatus === "saving" && (
          <>
            <Icon name="loader-circle" size={11} style={{ color: "var(--color-warning)" }} />
            Salvando…
          </>
        )}
        {saveStatus === "unsaved" && (
          <>
            <span className="ok" style={{ background: "var(--color-danger)" }} />
            Não salvo
          </>
        )}
      </span>

      <span className="r">
        {focusMode ? (
          <>
            <span>
              {words} palavras · {chars} caracteres
            </span>
            <span>
              Meta {words}/{focusGoalWords}
            </span>
            <span>{formatSession(elapsed)}</span>
          </>
        ) : (
          <span>
            {stats.notes} notas · {stats.edges} conexões
          </span>
        )}
        <span className="flex items-center gap-1">
          <button className="zoom" onClick={zoomOut} title="Diminuir zoom (Ctrl -)" aria-label="Diminuir zoom">
            −
          </button>
          <button className="zoom" onClick={resetZoom} title="Restaurar zoom (Ctrl 0)" aria-label="Restaurar zoom">
            {Math.round(zoomLevel * 100)}%
          </button>
          <button className="zoom" onClick={zoomIn} title="Aumentar zoom (Ctrl +)" aria-label="Aumentar zoom">
            +
          </button>
        </span>
        <span>{!currentFilePath ? "Markdown" : isPreviewVisible ? "Markdown · UTF-8" : "Fonte · Markdown"}</span>
      </span>
    </footer>
  );
}
