import { useEffect, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useAppStore } from "@/store/useAppStore";
import { zoomIn, zoomOut, resetZoom } from "@/hooks/useZoom";
import * as go from "@/lib/api";
import { clearError, reportError } from "@/lib/report-error";

export default function StatusBar() {
  const saveStatus = useAppStore((s) => s.saveStatus);
  const isPreviewVisible = useAppStore((s) => s.isPreviewVisible);
  const currentFilePath = useAppStore((s) => s.currentFilePath);
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const graphVersion = useAppStore((s) => s.graphVersion);
  const [stats, setStats] = useState({ notes: 0, edges: 0, unresolved: 0 });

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
        <span>
          {stats.notes} notas · {stats.edges} conexões
        </span>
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
