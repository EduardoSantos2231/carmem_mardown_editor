import { useEffect, useMemo, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import * as go from "../../wailsjs/go/main/App";
import { openPath } from "@/components/Sidebar";

interface Heading {
  level: number;
  text: string;
  line: number;
}

interface GraphData {
  nodes: { id: string; name: string; path: string; linkCount: number }[];
  edges: { source: string; target: string }[];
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
  const [graph, setGraph] = useState<GraphData | null>(null);

  const headings = useMemo(() => {
    if (!editor) return [];
    return parseHeadings(editor.state.doc.toString());
    // docVersion entra de propósito: o doc muda sem trocar a instância
  }, [editor, docVersion]);

  useEffect(() => {
    let alive = true;
    go.GetGraphData()
      .then((d) => alive && setGraph(d as GraphData))
      .catch(() => alive && setGraph(null));
    return () => {
      alive = false;
    };
  }, [graphVersion, currentFilePath]);

  const { backlinks, inbound, outbound } = useMemo(() => {
    if (!graph || !currentFilePath) return { backlinks: [], inbound: 0, outbound: 0 };
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    const bl = graph.edges
      .filter((e) => e.target === currentFilePath)
      .map((e) => byId.get(e.source))
      .filter(Boolean) as GraphData["nodes"];
    return {
      backlinks: bl,
      inbound: bl.length,
      outbound: graph.edges.filter((e) => e.source === currentFilePath).length,
    };
  }, [graph, currentFilePath]);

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
            <div
              key={i}
              className="ctx-item"
              data-level={h.level > 1 ? "2" : undefined}
              title={h.text}
              onClick={() => jumpTo(h.line)}
            >
              {h.text}
            </div>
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
