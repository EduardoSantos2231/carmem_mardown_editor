import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import * as go from "../../wailsjs/go/main/App";
import Icon from "@/components/ui/Icon";
import { useAppStore } from "@/store/useAppStore";
import { initCodeMirror } from "@/components/CodeMirrorEditor";
import { clearAutosaveStatus } from "@/hooks/useAutosave";
import { loadFileTree } from "@/components/Sidebar";
import { showModal } from "@/components/ui/Modal";

interface SimNode {
  id: string;
  name: string;
  path: string;
  linkCount: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface SimEdge {
  source: number;
  target: number;
}

const CELL = 120;
const REPULSION = 4000;
const ATTRACTION = 0.003;
const DAMPING = 0.82;
const GRAVITY = 0.008;
const MAX_VEL = 5;
const LABEL_THRESHOLD = 300;
const CANVAS_THRESHOLD = 800;

function buildGrid(nodes: SimNode[]): Map<string, SimNode[]> {
  const grid = new Map<string, SimNode[]>();
  for (const n of nodes) {
    const cx = Math.floor(n.x / CELL);
    const cy = Math.floor(n.y / CELL);
    const key = `${cx},${cy}`;
    const cell = grid.get(key) || [];
    cell.push(n);
    grid.set(key, cell);
  }
  return grid;
}

function getNearby(grid: Map<string, SimNode[]>, node: SimNode): SimNode[] {
  const cx = Math.floor(node.x / CELL);
  const cy = Math.floor(node.y / CELL);
  const nearby: SimNode[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const cell = grid.get(`${cx + dx},${cy + dy}`);
      if (cell) nearby.push(...cell);
    }
  }
  return nearby;
}

function tick(nodes: SimNode[], edges: SimEdge[]) {
  const grid = buildGrid(nodes);
  for (const n of nodes) {
    const nearby = getNearby(grid, n);
    for (const o of nearby) {
      if (n === o) continue;
      const dx = n.x - o.x;
      const dy = n.y - o.y;
      const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const f = REPULSION / (d * d);
      n.vx += (dx / d) * f;
      n.vy += (dy / d) * f;
    }
    n.vx -= n.x * GRAVITY;
    n.vy -= n.y * GRAVITY;
  }
  for (const e of edges) {
    const s = nodes[e.source];
    const t = nodes[e.target];
    const dx = t.x - s.x;
    const dy = t.y - s.y;
    const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    const f = d * ATTRACTION;
    s.vx += (dx / d) * f * 0.5;
    s.vy += (dy / d) * f * 0.5;
    t.vx -= (dx / d) * f * 0.5;
    t.vy -= (dy / d) * f * 0.5;
  }
  for (const n of nodes) {
    n.vx = Math.max(-MAX_VEL, Math.min(MAX_VEL, n.vx * DAMPING));
    n.vy = Math.max(-MAX_VEL, Math.min(MAX_VEL, n.vy * DAMPING));
    n.x += n.vx;
    n.y += n.vy;
  }
}

const MAX_TICKS = 300;
const MIN_MOVEMENT = 0.05;

/** Roda a simulação até estabilizar, antes do primeiro paint. */
function settle(nodes: SimNode[], edges: SimEdge[]) {
  for (let i = 0; i < MAX_TICKS; i++) {
    tick(nodes, edges);
    let fastest = 0;
    for (const n of nodes) {
      const v = Math.abs(n.vx) + Math.abs(n.vy);
      if (v > fastest) fastest = v;
    }
    if (fastest < MIN_MOVEMENT) break;
  }
}

const HIT_R = 16;
const nodeRadius = (linkCount: number) => 5 + Math.min(7, linkCount);

export default function GraphView() {
  const [graphData, setGraphData] = useState<{
    nodes: { id: string; name: string; path: string; linkCount: number }[];
    edges: { source: string; target: string }[];
  } | null>(null);

  const simNodes = useRef<SimNode[]>([]);
  const simEdges = useRef<SimEdge[]>([]);
  const viewRef = useRef({ x: 0, y: 0, w: 800, h: 600 });
  const panning = useRef(false);
  const panStart = useRef({ x: 0, y: 0, vx: 0, vy: 0 });
  const positions = useRef(new Map<string, { x: number; y: number }>());
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isCanvas = useRef(false);

  const graphVersion = useAppStore((s) => s.graphVersion);
  const showGraph = useAppStore((s) => s.showGraph);
  const theme = useAppStore((s) => s.theme);
  const docsRoot = useAppStore((s) => s.config?.documents) || "";
  const [folder, setFolder] = useState<string | null>(null);

  const folderOf = useCallback(
    (path: string) => {
      const rel = docsRoot && path.startsWith(docsRoot) ? path.slice(docsRoot.length + 1) : path;
      const seg = rel.split("/");
      return seg.length > 1 ? seg[0] : "";
    },
    [docsRoot]
  );

  const folders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of graphData?.nodes || []) {
      const f = folderOf(n.path);
      if (f) counts.set(f, (counts.get(f) || 0) + 1);
    }
    return Array.from(counts, ([name, count]) => ({ name, count })).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [graphData, folderOf]);

  // pasta renomeada/excluída não pode deixar o filtro preso
  useEffect(() => {
    if (folder && !folders.some((f) => f.name === folder)) setFolder(null);
  }, [folders, folder]);

  const inFolder = useCallback(
    (path: string) => !folder || folderOf(path) === folder,
    [folder, folderOf]
  );

  const resetView = useCallback(() => {
    const w = svgRef.current?.clientWidth || canvasRef.current?.clientWidth || 800;
    const h = svgRef.current?.clientHeight || canvasRef.current?.clientHeight || 600;
    viewRef.current = { x: 0, y: 0, w, h };
    setGraphData((prev) => ({ ...prev! }));
  }, []);

  const zoomBy = useCallback((factor: number) => {
    viewRef.current.w = Math.max(100, Math.min(20000, viewRef.current.w * factor));
    viewRef.current.h = Math.max(75, Math.min(15000, viewRef.current.h * factor));
    setGraphData((prev) => ({ ...prev! }));
  }, []);

  useEffect(() => {
    go.GetGraphData().then((data) => {
      if (data.nodes.length === 0) {
        setGraphData(data);
        return;
      }

      isCanvas.current = data.nodes.length > CANVAS_THRESHOLD;

      // Quem já estava no grafo mantém a posição: atualizar deixa de ser um teleporte.
      const nodes: SimNode[] = data.nodes.map((n) => {
        const prev = positions.current.get(n.path);
        return {
          id: n.id,
          name: n.name,
          path: n.path,
          linkCount: n.linkCount,
          x: prev ? prev.x : (Math.random() - 0.5) * 120,
          y: prev ? prev.y : (Math.random() - 0.5) * 120,
          vx: 0,
          vy: 0,
        };
      });

      const nodeIndex = new Map<string, number>();
      nodes.forEach((n, i) => nodeIndex.set(n.id, i));

      const edges: SimEdge[] = [];
      for (const e of data.edges) {
        const si = nodeIndex.get(e.source);
        const ti = nodeIndex.get(e.target);
        if (si !== undefined && ti !== undefined && si !== ti) {
          edges.push({ source: si, target: ti });
        }
      }

      simNodes.current = nodes;
      simEdges.current = edges;

      let cx = 0, cy = 0;
      for (const n of nodes) { cx += n.x; cy += n.y; }
      cx /= nodes.length;
      cy /= nodes.length;
      for (const n of nodes) { n.x -= cx; n.y -= cy; }

      // Assenta antes de pintar: sem 350 frames em branco, sem jiggle.
      settle(nodes, edges);

      positions.current = new Map(nodes.map((n) => [n.path, { x: n.x, y: n.y }]));
      setGraphData({ ...data });
    });
  }, [graphVersion, showGraph]);

  const renderFrame = useCallback(() => {
    const v = viewRef.current;
    if (!isCanvas.current) return;
    const cnv = canvasRef.current;
    if (!cnv) return;

    const cs = getComputedStyle(document.documentElement);
    const tok = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
    const edge = tok("--color-hairline-strong", "#2f3d37");
    const accent = tok("--color-accent", "#34d399");
    const ground = tok("--color-ground", "#0d1210");
    const muted = tok("--color-ink-muted", "#8a9c94");
    const ink = tok("--color-ink", "#e9f0ec");

    const dpr = window.devicePixelRatio || 1;
    cnv.width = cnv.clientWidth * dpr;
    cnv.height = cnv.clientHeight * dpr;
    const ctx = cnv.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cnv.width, cnv.height);
    const sx = cnv.clientWidth / v.w;
    const sy = cnv.clientHeight / v.h;
    ctx.save();
    ctx.translate(-v.x * sx + cnv.clientWidth / 2, -v.y * sy + cnv.clientHeight / 2);
    ctx.scale(sx, sy);

    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    for (const e of simEdges.current) {
      const s = simNodes.current[e.source];
      const t = simNodes.current[e.target];
      ctx.globalAlpha = !inFolder(s.path) && !inFolder(t.path) ? 0.08 : 0.75;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(t.x, t.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.font = `11px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const n of simNodes.current) {
      const r = nodeRadius(n.linkCount);
      ctx.globalAlpha = inFolder(n.path) ? 1 : 0.12;
      ctx.fillStyle = n.linkCount > 0 ? accent : ground;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (n.linkCount === 0) {
        ctx.strokeStyle = edge;
        ctx.stroke();
      }
      const display = n.name.length > 14 ? n.name.slice(0, 13) + "…" : n.name;
      ctx.lineWidth = 3;
      ctx.strokeStyle = ground;
      ctx.strokeText(display, n.x, n.y + r + 12);
      ctx.fillStyle = n.linkCount > 2 ? ink : muted;
      ctx.fillText(display, n.x, n.y + r + 12);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }, [inFolder]);

  useEffect(() => {
    renderFrame();
  }, [graphData, theme, renderFrame]);

  const openNode = useCallback(async (path: string) => {
    const store = useAppStore.getState();
    try {
      const content = await go.ReadFile(path);
      const name = path.split("/").pop() || "";
      store.setCurrentFile(path, name);
      store.setShowGraph(false);
      clearAutosaveStatus();
      store.setSaveStatus("saved");
      store.setEditorLocked(false);
        await loadFileTree();
      setTimeout(() => initCodeMirror(content), 50);
    } catch (err) {
      console.error("Error opening node:", err);
    }
  }, []);

  const startPan = useCallback((e: React.MouseEvent) => {
    panning.current = true;
    panStart.current = { x: e.clientX, y: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y };
  }, []);

  const doPan = useCallback((e: React.MouseEvent) => {
    if (!panning.current) return;
    const dx = e.clientX - panStart.current.x;
    const dy = e.clientY - panStart.current.y;
    const scaleX = viewRef.current.w / (svgRef.current?.clientWidth || 800);
    const scaleY = viewRef.current.h / (svgRef.current?.clientHeight || 600);
    viewRef.current.x = panStart.current.vx - dx * scaleX;
    viewRef.current.y = panStart.current.vy - dy * scaleY;
    setGraphData((prev) => ({ ...prev! }));
  }, []);

  const endPan = useCallback(() => {
    panning.current = false;
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.15 : 0.87;
    viewRef.current.w *= factor;
    viewRef.current.h *= factor;
    viewRef.current.w = Math.max(100, Math.min(20000, viewRef.current.w));
    viewRef.current.h = Math.max(75, Math.min(15000, viewRef.current.h));
    setGraphData((prev) => ({ ...prev! }));
  }, []);

  if (!graphData) {
    return <div className="flex-1 flex items-center justify-center" style={{ backgroundColor: "var(--color-bg)" }}>
      <p style={{ color: "var(--color-ink-muted)" }}>Carregando grafo...</p>
    </div>;
  }

  if (graphData.nodes.length === 0) {
    return <div className="flex-1 flex flex-col items-center justify-center gap-4" style={{ backgroundColor: "var(--color-bg)" }}>
      <p className="text-lg font-bold" style={{ color: "var(--color-ink-muted)" }}>
        Crie sua primeira nota para come&ccedil;ar
      </p>
      <button
        className="btn-primary"
        onClick={() => {
          const store = useAppStore.getState();
          store.setShowGraph(false);
          const parentPath = store.config?.documents || "";
          showModal("Nova Nota", "nome-da-nota.md", async (name: string) => {
            await go.CreateFile(name, parentPath);
            await loadFileTree();
          });
        }}
      >
        Criar primeira nota
      </button>
    </div>;
  }

  const v = viewRef.current;
  const showLabels = simNodes.current.length <= LABEL_THRESHOLD;

  // uma pasta só não é filtro: o chip não informaria nada
  const chips = folders.length > 1 && (
    <div className="graph-chips">
      <button className="chip" data-on={!folder ? "true" : undefined} onClick={() => setFolder(null)}>
        Todas <b>{simNodes.current.length}</b>
      </button>
      {folders.map((f) => (
        <button
          key={f.name}
          className="chip"
          data-on={folder === f.name ? "true" : undefined}
          onClick={() => setFolder(f.name)}
        >
          {f.name} <b>{f.count}</b>
        </button>
      ))}
    </div>
  );

  const zoombar = (
    <div className="graph-zoom">
      <button className="ib" title="Diminuir zoom" onClick={() => zoomBy(1.15)}>
        <Icon name="minus" />
      </button>
      <button className="ib" title="Ajustar à tela" onClick={resetView}>
        <Icon name="fit" />
      </button>
      <button className="ib" title="Aumentar zoom" onClick={() => zoomBy(0.87)}>
        <Icon name="plus" />
      </button>
    </div>
  );

  return (
    <div className="graph-wrap">
      {chips}
      {isCanvas.current ? (
        <canvas
          ref={canvasRef}
          className="graph-surface"
          style={{ cursor: panning.current ? "grabbing" : "grab" }}
          onWheel={handleWheel}
          onMouseDown={startPan}
          onMouseMove={doPan}
          onMouseUp={endPan}
          onMouseLeave={endPan}
        />
      ) : (
        <svg
          ref={svgRef}
          viewBox={`${v.x - v.w / 2} ${v.y - v.h / 2} ${v.w} ${v.h}`}
          className="graph-surface"
          style={{ cursor: panning.current ? "grabbing" : "grab" }}
          onWheel={handleWheel}
          onMouseDown={startPan}
          onMouseMove={doPan}
          onMouseUp={endPan}
          onMouseLeave={endPan}
        >
          {simEdges.current.map((e, i) => {
            const s = simNodes.current[e.source];
            const t = simNodes.current[e.target];
            const dim = !inFolder(s.path) && !inFolder(t.path);
            return (
              <line
                key={i}
                x1={s.x}
                y1={s.y}
                x2={t.x}
                y2={t.y}
                stroke="var(--color-hairline-strong)"
                strokeWidth={1}
                opacity={dim ? 0.08 : 0.75}
              />
            );
          })}
          {simNodes.current.map((n) => {
            const r = nodeRadius(n.linkCount);
            const dim = !inFolder(n.path);
            return (
              <g key={n.id} onClick={() => openNode(n.path)} style={{ cursor: "pointer", opacity: dim ? 0.12 : 1 }}>
                <circle cx={n.x} cy={n.y} r={HIT_R} fill="transparent" />
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={r}
                  fill={n.linkCount > 0 ? "var(--color-accent)" : "var(--color-ground)"}
                  stroke="var(--color-hairline-strong)"
                  strokeWidth={n.linkCount > 0 ? 0 : 1}
                />
                {showLabels && (
                  <text
                    x={n.x}
                    y={n.y + r + 14}
                    textAnchor="middle"
                    fill={n.linkCount > 2 ? "var(--color-ink)" : "var(--color-ink-muted)"}
                    fontFamily="Bricolage Grotesque, sans-serif"
                    fontWeight={n.linkCount > 2 ? 500 : 400}
                    fontSize={11.5}
                    style={{ paintOrder: "stroke", stroke: "var(--color-ground)", strokeWidth: 3, strokeLinejoin: "round" }}
                  >
                    {n.name.length > 18 ? n.name.slice(0, 17) + "…" : n.name}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {zoombar}
    </div>
  );
}
