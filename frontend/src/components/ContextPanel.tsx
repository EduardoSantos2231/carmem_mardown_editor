import { useEffect, useMemo, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import * as go from "@/lib/api";
import type { NoteConnections } from "@/lib/api";
import { openPath } from "@/components/Sidebar";
import { clearError, reportError } from "@/lib/report-error";

interface Heading {
  level: number;
  text: string;
  line: number;
}

function parseHeadings(doc: string): Heading[] {
  const out: Heading[] = [];
  let fence = false;
  doc.split("\n").forEach((raw, line) => {
    if (/^\s*(```|~~~)/.test(raw)) fence = !fence;
    if (fence) return;
    const m = /^(#{1,6})\s+(.*\S)\s*$/.exec(raw);
    if (m) out.push({ level: m[1].length, text: m[2].replace(/[*_`]/g, ""), line });
  });
  return out;
}

function jumpTo(line: number) {
  const store = useAppStore.getState();
  const view = store.editor;
  if (!view) return;

  // com o grafo aberto o editor está display:none: volta para ele primeiro
  if (store.showGraph) {
    store.setShowGraph(false);
    requestAnimationFrame(() => jumpTo(line));
    return;
  }

  const info = view.state.doc.line(line + 1);
  view.dispatch({ selection: { anchor: info.from }, scrollIntoView: true });
  view.focus();
}

export default function ContextPanel() {
  const hidden = useAppStore((s) => !s.contextPanelVisible);
  const docVersion = useAppStore((s) => s.docVersion);
  const editor = useAppStore((s) => s.editor);
  const currentFilePath = useAppStore((s) => s.currentFilePath);
  const graphVersion = useAppStore((s) => s.graphVersion);
  const [connections, setConnections] = useState<NoteConnections | null>(null);

  const headings = useMemo(() => {
    if (!editor) return [];
    return parseHeadings(editor.state.doc.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- editor.state.doc muda no lugar; docVersion é o sinal de invalidação
  }, [editor, docVersion]);

  useEffect(() => {
    let alive = true;
    if (!currentFilePath) {
      clearError("connections");
      setConnections(null);
      return;
    }
    go.GetNoteConnections(currentFilePath)
      .then((d) => {
        if (!alive) return;
        clearError("connections");
        setConnections(d);
      })
      .catch((err) => {
        if (!alive) return;
        reportError("connections", err, {
          title: "Não foi possível carregar as conexões",
          key: "connections",
        });
        setConnections(null);
      });
    return () => {
      alive = false;
    };
  }, [graphVersion, currentFilePath]);

  const backlinks = connections?.backlinks ?? [];
  const inbound = connections?.inbound ?? 0;
  const outbound = connections?.outboundCount ?? 0;

  return (
    <aside
      className="ctx"
      data-hidden={hidden ? "true" : undefined}
      aria-label="Painel de contexto"
      aria-hidden={hidden || undefined}
    >
      <span className="ctx-label">Nesta nota</span>
      <div className="ctx-block">
        {headings.length ? (
          headings.map((h, i) => (
            <button
              key={i}
              type="button"
              className="ctx-item"
              data-level={h.level > 1 ? "2" : undefined}
              title={h.text}
              onClick={() => jumpTo(h.line)}
            >
              {h.text}
            </button>
          ))
        ) : (
          <span className="ctx-empty">Sem títulos nesta nota.</span>
        )}
      </div>

      <div className="ctx-rule" />

      <span className="ctx-label">Backlinks</span>
      <div className="ctx-block">
        {backlinks.length ? (
          backlinks.map((n) => (
            <button
              key={n.id}
              type="button"
              className="ctx-note"
              title={`Abrir ${n.name}`}
              onClick={() => void openPath(n.path)}
            >
              <b>{n.name}</b>
            </button>
          ))
        ) : (
          <span className="ctx-empty">Nenhuma nota aponta para esta.</span>
        )}
      </div>

      <div className="ctx-rule" />

      <span className="ctx-label">Conexões</span>
      <div className="ctx-note" data-static="true">
        <b>Entrada · {inbound}</b>
        <b>Saída · {outbound}</b>
      </div>
    </aside>
  );
}
