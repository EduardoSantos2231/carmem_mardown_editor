import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCollide,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
} from "d3-force";
import * as go from "@/lib/api";
import Icon from "@/components/ui/Icon";
import { useAppStore } from "@/store/useAppStore";
import { loadFileTree, openPath } from "@/components/Sidebar";
import { showModal, showAlert } from "@/components/ui/Modal";
import { noteFileName } from "@/lib/note-name";
import { clearError, logError, reportError } from "@/lib/report-error";
import { edgeGeometry, reciprocalOffset } from "@/lib/graph-edges";
import {
  computeHulls,
  folderForce,
  indexFolders,
  separateFolders,
  type FolderIndex,
  type FolderNode,
} from "@/lib/graph-folders";

interface SimNode extends FolderNode {
  id: string;
  name: string;
  inbound: number;
  outbound: number;
}

interface SimLink extends SimulationLinkDatum<SimNode> {
  source: SimNode | string;
  target: SimNode | string;
  count: number;
  reciprocal?: boolean;
}

type HoverInfo =
  | { kind: "node"; node: SimNode; x: number; y: number }
  | { kind: "edge"; source: SimNode; target: SimNode; count: number; x: number; y: number };

const LINK_DISTANCE = 90;
const LINK_STRENGTH = 0.35;
const CHARGE = -320;
const CHARGE_MAX = 800;
const GRAVITY = 0.03;
const SETTLE_TICKS = 300;
const CANVAS_SETTLE_TICKS = 40;
const LABEL_THRESHOLD = 300;
const CANVAS_THRESHOLD = 800;
const ARROW_THRESHOLD = 5000;
const DRAG_THRESHOLD = 3;

const HIT_R = 16;
const nodeRadius = (linkCount: number) => 5 + Math.min(7, linkCount);
const radiusOf = (node: FolderNode) => nodeRadius(node.linkCount);
const linkNode = (end: SimNode | string) => end as SimNode;
const linkId = (end: SimNode | string) => (typeof end === "string" ? end : end.id);

function trimEndpoints(s: SimNode, t: SimNode) {
  const dx = t.x - s.x;
  const dy = t.y - s.y;
  const len = Math.hypot(dx, dy) || 1;
  const sourcePad = nodeRadius(s.linkCount) + 2;
  const targetPad = nodeRadius(t.linkCount) + 6;
  return {
    x1: s.x + (dx / len) * sourcePad,
    y1: s.y + (dy / len) * sourcePad,
    x2: t.x - (dx / len) * targetPad,
    y2: t.y - (dy / len) * targetPad,
  };
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number
) {
  ctx.moveTo(x, y);
  ctx.lineTo(x - Math.cos(angle - 0.4) * size, y - Math.sin(angle - 0.4) * size);
  ctx.lineTo(x - Math.cos(angle + 0.4) * size, y - Math.sin(angle + 0.4) * size);
  ctx.closePath();
}

/** Simulação do d3-force, montada uma vez por carga de dados. */
function buildSimulation(
  nodes: SimNode[],
  links: SimLink[],
  folders: FolderIndex | null
) {
  const sim = forceSimulation<SimNode>(nodes)
    .force(
      "link",
      forceLink<SimNode, SimLink>(links)
        .id((d) => d.id)
        .distance(LINK_DISTANCE)
        .strength(LINK_STRENGTH)
    )
    .force("charge", forceManyBody<SimNode>().strength(CHARGE).distanceMax(CHARGE_MAX))
    .force(
      "collide",
      forceCollide<SimNode>().radius((d) => nodeRadius(d.linkCount) + 14)
    )
    .force("x", forceX<SimNode>(0).strength(GRAVITY))
    .force("y", forceY<SimNode>(0).strength(GRAVITY))
    .stop();

  if (folders) sim.force("folders", folderForce(folders, radiusOf));
  return sim;
}

function runTicks(sim: Simulation<SimNode, SimLink>, count: number) {
  for (let i = 0; i < count; i++) sim.tick();
}

export default function GraphView() {
  const [graphData, setGraphData] = useState<{
    nodes: {
      id: string;
      name: string;
      path: string;
      linkCount: number;
      inbound?: number;
      outbound?: number;
    }[];
    edges: { source: string; target: string; count?: number }[];
    totalNodes?: number;
    totalEdges?: number;
    truncated?: boolean;
  } | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const simNodes = useRef<SimNode[]>([]);
  const simLinks = useRef<SimLink[]>([]);
  const simRef = useRef<Simulation<SimNode, SimLink> | null>(null);
  const folderIndexRef = useRef<FolderIndex | null>(null);
  const viewRef = useRef({ x: 0, y: 0, w: 800, h: 600 });
  const panning = useRef(false);
  const panMoved = useRef(false);
  const panStart = useRef({ x: 0, y: 0, vx: 0, vy: 0 });
  const positions = useRef(new Map<string, { x: number; y: number }>());
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isCanvas = useRef(false);
  const drag = useRef<{
    node: SimNode;
    pointerId: number;
    moved: boolean;
    startX: number;
    startY: number;
    last: { x: number; y: number; t: number };
    vx: number;
    vy: number;
  } | null>(null);
  const dragRaf = useRef(0);
  const settleRaf = useRef(0);
  const graphRequest = useRef(0);
  const hadGraphData = useRef(false);

  const graphVersion = useAppStore((s) => s.graphVersion);
  const showGraph = useAppStore((s) => s.showGraph);
  const builtVersion = useRef(-1);
  const builtRoot = useRef("");
  const theme = useAppStore((s) => s.theme);
  const docsRoot = useAppStore((s) => s.config?.documents) || "";
  const [folder, setFolder] = useState<string | null>(null);

  const folderOf = useCallback(
    (path: string) => {
      const rel =
        docsRoot && (path === docsRoot || path.startsWith(docsRoot + "/"))
          ? path.slice(docsRoot.length + 1)
          : path;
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
    if (folder && (folders.length <= 1 || !folders.some((f) => f.name === folder))) {
      setFolder(null);
    }
  }, [folders, folder]);

  const inFolder = useCallback(
    (path: string) => !folder || folderOf(path) === folder,
    [folder, folderOf]
  );

  const repaint = useCallback(() => {
    setGraphData((prev) => (prev ? { ...prev } : prev));
  }, []);

  /** "Ajustar à tela" enquadra os nós, não só volta à origem. */
  const resetView = useCallback(() => {
    const el = wrapRef.current;
    const cw = el?.clientWidth || 800;
    const ch = el?.clientHeight || 600;
    const nodes = simNodes.current;

    if (!nodes.length) {
      viewRef.current = { x: 0, y: 0, w: cw, h: ch };
      repaint();
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      const r = nodeRadius(n.linkCount) + 44; // respiro para o rótulo
      minX = Math.min(minX, n.x - r);
      maxX = Math.max(maxX, n.x + r);
      minY = Math.min(minY, n.y - r);
      maxY = Math.max(maxY, n.y + r);
    }

    let w = Math.max(360, maxX - minX);
    let h = Math.max(260, maxY - minY);
    const aspect = cw / ch;
    if (w / h < aspect) w = h * aspect;
    else h = w / aspect;

    viewRef.current = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, w, h };
    repaint();
  }, [repaint]);

  const zoomBy = useCallback(
    (factor: number) => {
      viewRef.current.w = Math.max(100, Math.min(20000, viewRef.current.w * factor));
      viewRef.current.h = Math.max(75, Math.min(15000, viewRef.current.h * factor));
      repaint();
    },
    [repaint]
  );

  useEffect(() => {
    // Só constrói com o grafo visível, e só quando os dados mudaram desde a
    // última construção: abrir/fechar não re-simula à toa.
    if (
      !showGraph ||
      (builtVersion.current === graphVersion && builtRoot.current === docsRoot)
    ) {
      return;
    }

    // um reload no meio de um arraste não pode deixar o laço rodando
    drag.current = null;
    cancelAnimationFrame(dragRaf.current);
    cancelAnimationFrame(settleRaf.current);

    const version = graphVersion;
    const root = docsRoot;
    const rootChanged = builtRoot.current !== "" && builtRoot.current !== root;
    if (rootChanged) {
      simRef.current?.stop();
      simRef.current = null;
      simNodes.current = [];
      simLinks.current = [];
      folderIndexRef.current = null;
      positions.current.clear();
      isCanvas.current = false;
      hadGraphData.current = false;
      setGraphData(null);
    }
    const hadGraph = !rootChanged && hadGraphData.current;
    const request = ++graphRequest.current;
    const isCurrent = () => {
      const current = useAppStore.getState();
      return (
        request === graphRequest.current &&
        version === current.graphVersion &&
        root === (current.config?.documents ?? "")
      );
    };
    setLoadFailed(false);
    go.GetGraphData()
      .then((data) => {
        if (!data || !isCurrent()) return;
        clearError("graph");
        setLoadFailed(false);
        builtVersion.current = version;
        builtRoot.current = root;
        const nodesData = data.nodes ?? [];
        const edgesData = data.edges ?? [];
        hadGraphData.current = true;
        if (nodesData.length === 0) {
          folderIndexRef.current = null;
          setGraphData({ nodes: [], edges: [] });
          return;
        }

      isCanvas.current = nodesData.length > CANVAS_THRESHOLD;

      // Quem já estava no grafo mantém a posição: atualizar deixa de ser um teleporte.
      const nodes: SimNode[] = nodesData.map((n) => {
        const prev = positions.current.get(n.path);
        return {
          id: n.id,
          name: n.name,
          path: n.path,
          linkCount: n.linkCount,
          inbound: n.inbound ?? 0,
          outbound: n.outbound ?? 0,
          x: prev ? prev.x : (Math.random() - 0.5) * 120,
          y: prev ? prev.y : (Math.random() - 0.5) * 120,
        };
      });

      const ids = new Set(nodes.map((n) => n.id));
      const links: SimLink[] = edgesData
        .filter((e) => e.source !== e.target && ids.has(e.source) && ids.has(e.target))
        .map((e) => ({
          source: e.source,
          target: e.target,
          count: e.count ?? 1,
        }));
      const keys = new Set(
        links.map((link) => `${linkId(link.source)}->${linkId(link.target)}`)
      );
      for (const link of links) {
        link.reciprocal = keys.has(
          `${linkId(link.target)}->${linkId(link.source)}`
        );
      }

      const folderIndex = isCanvas.current ? null : indexFolders(nodes, docsRoot);
      folderIndexRef.current = folderIndex;

      const sim = buildSimulation(nodes, links, folderIndex);
      simRef.current = sim;

      simNodes.current = nodes;
      simLinks.current = links;

      // Assenta antes de pintar: sem frames em branco, sem jiggle.
      // No canvas o cofre pode ser grande; um orçamento curto evita travar.
      runTicks(sim, isCanvas.current ? CANVAS_SETTLE_TICKS : SETTLE_TICKS);
      if (folderIndex) separateFolders(folderIndex, radiusOf);

      positions.current = new Map(nodes.map((n) => [n.path, { x: n.x, y: n.y }]));
      setGraphData({ ...data });
      })
      .catch((err) => {
        if (!isCurrent()) return;
        reportError("graph", err, {
          title: "Não foi possível carregar o grafo",
          key: "graph",
          banner: hadGraph,
        });
        setLoadFailed(true);
      });
  }, [graphVersion, showGraph, docsRoot]);

  /* ── arrastar nós ─────────────────────────────────────────── */

  /** Assenta animando, quadro a quadro, em vez de rodar tudo de uma vez. */
  const startSettle = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    cancelAnimationFrame(settleRaf.current);

    let frames = 0;
    const step = () => {
      sim.tick();
      sim.tick();
      frames++;
      repaint();

      if (sim.alpha() > 0.01 && frames < 240) {
        settleRaf.current = requestAnimationFrame(step);
      } else {
        if (folderIndexRef.current) separateFolders(folderIndexRef.current, radiusOf);
        positions.current = new Map(
          simNodes.current.map((n) => [n.path, { x: n.x ?? 0, y: n.y ?? 0 }])
        );
        repaint();
      }
    };

    settleRaf.current = requestAnimationFrame(step);
  }, [repaint]);

  // O viewBox nasce 800x600; sem casar com o container o aspect fica errado
  // e o pan anda em escala diferente do cursor. Callback ref porque no mount
  // o grafo ainda está em "Carregando" e o wrapper não existe.
  const wrapObserver = useRef<ResizeObserver | null>(null);
  const lastSize = useRef({ w: 0, h: 0 });
  const attachWrap = useCallback(
    (el: HTMLDivElement | null) => {
      wrapObserver.current?.disconnect();
      wrapObserver.current = null;
      wrapRef.current = el;
      if (!el) return;

      const sync = () => {
        const cw = el.clientWidth || 800;
        const ch = el.clientHeight || 600;
        const prev = lastSize.current;
        if (!prev.w) {
          viewRef.current = { ...viewRef.current, w: cw, h: ch };
        } else if (prev.w !== cw || prev.h !== ch) {
          const v = viewRef.current;
          // mantém o zoom: a janela cresce junto com o container
          viewRef.current = { ...v, w: v.w * (cw / prev.w), h: v.h * (ch / prev.h) };
        }
        lastSize.current = { w: cw, h: ch };
        repaint();
      };

      sync();
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      wrapObserver.current = ro;
    },
    [repaint]
  );

  const persistPositions = useCallback(() => {
    positions.current = new Map(
      simNodes.current.map((n) => [n.path, { x: n.x ?? 0, y: n.y ?? 0 }])
    );
  }, []);

  /** Encerra o arraste em qualquer circunstância (soltar, cancelar, blur). */
  const finishDrag = useCallback(
    (shouldOpen: boolean) => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      cancelAnimationFrame(dragRaf.current);

      const sim = simRef.current;
      const node = d.node;
      node.fx = null;
      node.fy = null;

      if (sim) {
        const fresh = performance.now() - d.last.t < 120;
        const clamp = (v: number) => Math.max(-12, Math.min(12, v));
        node.vx = fresh ? clamp(d.vx) : 0;
        node.vy = fresh ? clamp(d.vy) : 0;

        sim.alphaTarget(0);
        sim.alpha(0.25);
        // grava já, sem sobreposição: fechar no meio do settle não reverte o layout
        if (folderIndexRef.current) separateFolders(folderIndexRef.current, radiusOf);
        persistPositions();
        startSettle();
      } else {
        repaint();
      }

      if (shouldOpen && !d.moved) void openPath(node.path);
    },
    [persistPositions, repaint, startSettle]
  );

  useEffect(() => {
    const onBlur = () => finishDrag(false);
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [finishDrag]);

  useEffect(
    () => () => {
      drag.current = null;
      cancelAnimationFrame(dragRaf.current);
      cancelAnimationFrame(settleRaf.current);
      simRef.current?.stop();
    },
    []
  );

  const toGraphPoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = new DOMPoint(clientX, clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: pt.x, y: pt.y };
  }, []);

  const onNodePointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>, node: SimNode) => {
      if (isCanvas.current) return;
      if (e.button !== 0 || drag.current) return;
      e.stopPropagation();
      e.preventDefault();
      try {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      } catch {
        // alguns webviews recusam captura sintética; o arraste segue sem ela
      }

      const sim = simRef.current;
      if (!sim) return;

      // Mantém a simulação quente enquanto o nó está na mão.
      sim.alphaTarget(0.3);
      cancelAnimationFrame(settleRaf.current);
      drag.current = {
        node,
        pointerId: e.pointerId,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        last: { x: node.x, y: node.y, t: performance.now() },
        vx: 0,
        vy: 0,
      };
      node.fx = node.x;
      node.fy = node.y;

      const step = () => {
        if (!drag.current) return;
        sim.tick();
        repaint();
        dragRaf.current = requestAnimationFrame(step);
      };
      cancelAnimationFrame(dragRaf.current);
      dragRaf.current = requestAnimationFrame(step);
    },
    [repaint]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      const threshold = e.pointerType === "mouse" ? DRAG_THRESHOLD : 10;
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > threshold) {
        d.moved = true;
      }
      const p = toGraphPoint(e.clientX, e.clientY);

      const now = performance.now();
      const dt = Math.max(8, now - d.last.t);
      d.vx = ((p.x - d.last.x) / dt) * 16;
      d.vy = ((p.y - d.last.y) / dt) * 16;
      d.last = { x: p.x, y: p.y, t: now };

      d.node.fx = p.x;
      d.node.fy = p.y;
    },
    [toGraphPoint]
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!drag.current || e.pointerId !== drag.current.pointerId) return;
      finishDrag(true);
    },
    [finishDrag]
  );

  /* ── canvas ───────────────────────────────────────────────── */

  const nodeAtCanvas = useCallback(
    (clientX: number, clientY: number): SimNode | null => {
      const cnv = canvasRef.current;
      if (!cnv) return null;
      const rect = cnv.getBoundingClientRect();
      const view = viewRef.current;
      const gx =
        view.x + ((clientX - rect.left) / (rect.width || 800) - 0.5) * view.w;
      const gy =
        view.y + ((clientY - rect.top) / (rect.height || 600) - 0.5) * view.h;
      const unit = view.w / (rect.width || 800);
      let best: SimNode | null = null;
      let bestD = Infinity;
      for (const n of simNodes.current) {
        if (!inFolder(n.path)) continue;
        const d = Math.hypot(n.x - gx, n.y - gy);
        if (d < bestD) {
          bestD = d;
          best = n;
        }
      }
      return best && bestD <= nodeRadius(best.linkCount) + 14 * unit ? best : null;
    },
    [inFolder]
  );

  const renderFrame = useCallback(() => {
    const v = viewRef.current;
    if (!isCanvas.current) return;
    const cnv = canvasRef.current;
    if (!cnv) return;

    const cs = getComputedStyle(document.documentElement);
    const tok = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
    const edge = tok("--color-ink-faint", "#74887d");
    const accent = tok("--color-accent", "#34d399");
    const ground = tok("--color-ground", "#0d1210");
    const muted = tok("--color-ink-muted", "#8a9c94");
    const faint = tok("--color-ink-faint", "#74887d");
    const ink = tok("--color-ink", "#e9f0ec");

    const uiScale = (parseFloat(cs.fontSize) || 16) / 16;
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
    ctx.lineWidth = 1.2;
    const showArrows = simNodes.current.length <= ARROW_THRESHOLD;
    for (const e of simLinks.current) {
      const s = linkNode(e.source);
      const t = linkNode(e.target);
      const dim = !inFolder(s.path) && !inFolder(t.path);
      ctx.globalAlpha = dim ? 0.08 : 0.75;
      const p = trimEndpoints(s, t);
      const len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
      const geo = edgeGeometry(
        p.x1,
        p.y1,
        p.x2,
        p.y2,
        e.reciprocal ? reciprocalOffset(len) : 0
      );
      ctx.beginPath();
      ctx.moveTo(p.x1, p.y1);
      if (geo.curved) ctx.quadraticCurveTo(geo.controlX, geo.controlY, p.x2, p.y2);
      else ctx.lineTo(p.x2, p.y2);
      ctx.stroke();
      if (showArrows) {
        ctx.fillStyle = edge;
        ctx.beginPath();
        drawArrowHead(ctx, p.x2, p.y2, geo.angle, 5);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    ctx.font = `${11 * uiScale}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const labels = simNodes.current.length <= LABEL_THRESHOLD;
    for (const n of simNodes.current) {
      const r = nodeRadius(n.linkCount);
      ctx.globalAlpha = inFolder(n.path) ? 1 : 0.12;
      ctx.fillStyle = n.linkCount > 0 ? accent : faint;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (labels) {
        const display = n.name.length > 14 ? n.name.slice(0, 13) + "…" : n.name;
        ctx.lineWidth = 3 * uiScale;
        ctx.strokeStyle = ground;
        ctx.strokeText(display, n.x, n.y + r + 12 * uiScale);
        ctx.fillStyle = n.linkCount > 2 ? ink : muted;
        ctx.fillText(display, n.x, n.y + r + 12 * uiScale);
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }, [inFolder]);

  useEffect(() => {
    renderFrame();
  }, [graphData, theme, renderFrame]);

  /* ── resto ────────────────────────────────────────────────── */

  const startPan = useCallback((e: React.PointerEvent) => {
    if (drag.current) return;
    panning.current = true;
    panMoved.current = false;
    panStart.current = { x: e.clientX, y: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y };
  }, []);

  const doPan = useCallback(
    (e: React.PointerEvent) => {
      if (!panning.current) return;
      const dx = e.clientX - panStart.current.x;
      const dy = e.clientY - panStart.current.y;
      if (Math.hypot(dx, dy) > 3) panMoved.current = true;
      const scaleX = viewRef.current.w / (svgRef.current?.clientWidth || 800);
      const scaleY = viewRef.current.h / (svgRef.current?.clientHeight || 600);
      viewRef.current.x = panStart.current.vx - dx * scaleX;
      viewRef.current.y = panStart.current.vy - dy * scaleY;
      repaint();
    },
    [repaint]
  );

  const endPan = useCallback(() => {
    panning.current = false;
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.15 : 0.87;
      viewRef.current.w = Math.max(100, Math.min(20000, viewRef.current.w * factor));
      viewRef.current.h = Math.max(75, Math.min(15000, viewRef.current.h * factor));
      repaint();
    },
    [repaint]
  );

  const retryGraph = () => {
    setLoadFailed(false);
    useAppStore.getState().bumpGraphVersion();
  };

  if (loadFailed && (!graphData || graphData.nodes.length === 0)) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4" style={{ backgroundColor: "var(--color-ground)" }}>
        <p className="text-lg font-bold" style={{ color: "var(--color-ink-muted)" }}>
          Não foi possível carregar o grafo
        </p>
        <button
          className="btn-primary"
          onClick={retryGraph}
        >
          Tentar de novo
        </button>
      </div>
    );
  }

  if (!graphData) {
    return <div className="flex-1 flex items-center justify-center" style={{ backgroundColor: "var(--color-ground)" }}>
      <p style={{ color: "var(--color-ink-muted)" }}>Carregando grafo...</p>
    </div>;
  }

  if (graphData.nodes.length === 0) {
    return <div className="flex-1 flex flex-col items-center justify-center gap-4" style={{ backgroundColor: "var(--color-ground)" }}>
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
            try {
              await go.CreateFile(noteFileName(name), parentPath);
              await loadFileTree();
            } catch (err) {
              logError("create-note", err);
              showAlert("Não foi possível criar a nota", String(err));
            }
          });
        }}
      >
        Crie sua primeira nota
      </button>
    </div>;
  }

  const v = viewRef.current;
  const showLabels = simNodes.current.length <= LABEL_THRESHOLD;
  // 16px de tela convertidos para unidades do grafo (o zoom muda a escala)
  const hitUnits = Math.max(1, v.w / (svgRef.current?.clientWidth || 800));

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

  // Um círculo por pasta que contenha notas — inclusive pastas que só têm
  // subpastas. O mesmo cálculo alimenta o desenho e a força de separação.
  const hulls = !isCanvas.current && folderIndexRef.current
    ? computeHulls(folderIndexRef.current, radiusOf)
    : [];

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
    <div className="graph-wrap" ref={attachWrap}>
      {chips}
      {isCanvas.current ? (
        <canvas
          ref={canvasRef}
          className="graph-surface"
          style={{ cursor: panning.current ? "grabbing" : "grab" }}
          onWheel={handleWheel}
          onPointerDown={startPan}
          onPointerMove={(e) => {
            doPan(e);
            if (panning.current) {
              setHover(null);
              return;
            }
            const node = nodeAtCanvas(e.clientX, e.clientY);
            setHover(
              node
                ? { kind: "node", node, x: e.clientX, y: e.clientY }
                : null
            );
          }}
          onPointerUp={endPan}
          onPointerLeave={() => {
            endPan();
            setHover(null);
          }}
          onClick={(e) => {
            if (panMoved.current) return;
            const best = nodeAtCanvas(e.clientX, e.clientY);
            if (best) void openPath(best.path);
          }}
        />
      ) : (
        <svg
          ref={svgRef}
          viewBox={`${v.x - v.w / 2} ${v.y - v.h / 2} ${v.w} ${v.h}`}
          className="graph-surface"
          style={{ cursor: panning.current ? "grabbing" : "grab" }}
          onWheel={handleWheel}
          onPointerDown={startPan}
          onPointerMove={(e) => {
            doPan(e);
            onPointerMove(e);
          }}
          onPointerUp={(e) => {
            endPan();
            onPointerUp(e);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            finishDrag(false);
          }}
          onPointerCancel={() => finishDrag(false)}
          onPointerLeave={() => {
            endPan();
            finishDrag(false);
            setHover(null);
          }}
        >
          <defs>
            <marker
              id="graph-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto"
            >
              <path
                d="M 0 0 L 10 5 L 0 10 z"
                fill="var(--color-ink-faint)"
              />
            </marker>
          </defs>
          {hulls.map((h) => {
            const top = h.key.split("/")[0];
            if (folder && folder !== top) return null;
            return (
              <g key={`hull-${h.key}`}>
                <circle
                  cx={h.cx}
                  cy={h.cy}
                  r={h.r}
                  fill="none"
                  stroke="var(--color-hairline-strong)"
                  strokeWidth={1}
                  strokeDasharray="4 6"
                />
                <text
                  x={h.cx}
                  y={h.cy - h.r - 10}
                  textAnchor="middle"
                  fill="var(--color-ink-faint)"
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="0.625rem"
                  letterSpacing={1}
                  style={{ textTransform: "uppercase" }}
                >
                  {h.label}
                </text>
              </g>
            );
          })}
          {simLinks.current.map((e, i) => {
            const s = linkNode(e.source);
            const t = linkNode(e.target);
            const dim = !inFolder(s.path) && !inFolder(t.path);
            const p = trimEndpoints(s, t);
            const len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
            const geo = edgeGeometry(
              p.x1,
              p.y1,
              p.x2,
              p.y2,
              e.reciprocal ? reciprocalOffset(len) : 0
            );
            const edgeKey = `${s.id}->${t.id}`;
            return (
              <g key={`${edgeKey}-${i}`}>
                <path
                  d={geo.d}
                  fill="none"
                  stroke="var(--color-ink-faint)"
                  strokeWidth={1.2}
                  markerEnd="url(#graph-arrow)"
                  opacity={dim ? 0.08 : 0.6}
                  data-edge={`${s.path}->${t.path}`}
                  data-count={e.count}
                />
                <path
                  d={geo.d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={9}
                  style={{ pointerEvents: "stroke" }}
                  onPointerEnter={(event) =>
                    setHover({
                      kind: "edge",
                      source: s,
                      target: t,
                      count: e.count,
                      x: event.clientX,
                      y: event.clientY,
                    })
                  }
                  onPointerMove={(event) =>
                    setHover((current) =>
                      current?.kind === "edge" &&
                      current.source.id === s.id &&
                      current.target.id === t.id
                        ? { ...current, x: event.clientX, y: event.clientY }
                        : current
                    )
                  }
                  onPointerLeave={() =>
                    setHover((current) =>
                      current?.kind === "edge" &&
                      current.source.id === s.id &&
                      current.target.id === t.id
                        ? null
                        : current
                    )
                  }
                />
              </g>
            );
          })}
          {simNodes.current.map((n) => {
            const r = nodeRadius(n.linkCount);
            const dim = !inFolder(n.path);
            return (
              <g
                key={n.id}
                data-node={n.path}
                onPointerDown={(e) => onNodePointerDown(e, n)}
                onPointerEnter={(event) =>
                  setHover({
                    kind: "node",
                    node: n,
                    x: event.clientX,
                    y: event.clientY,
                  })
                }
                onPointerMove={(event) =>
                  setHover((current) =>
                    current?.kind === "node" && current.node.id === n.id
                      ? { ...current, x: event.clientX, y: event.clientY }
                      : current
                  )
                }
                onPointerLeave={() =>
                  setHover((current) =>
                    current?.kind === "node" && current.node.id === n.id
                      ? null
                      : current
                  )
                }
                style={{
                  cursor: drag.current?.node === n ? "grabbing" : "grab",
                  opacity: dim ? 0.12 : 1,
                  pointerEvents: dim ? "none" : undefined,
                }}
              >
                <circle cx={n.x} cy={n.y} r={Math.max(r + 2, HIT_R * hitUnits)} fill="transparent" />
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={r}
                  fill={n.linkCount > 0 ? "var(--color-accent)" : "var(--color-ink-faint)"}
                  stroke="none"
                />
                {showLabels && (
                  <text
                    x={n.x}
                    y={n.y + r + 14}
                    textAnchor="middle"
                    fill={n.linkCount > 2 ? "var(--color-ink)" : "var(--color-ink-muted)"}
                    fontFamily="Bricolage Grotesque, sans-serif"
                    fontWeight={n.linkCount > 2 ? 500 : 400}
                    fontSize="0.71875rem"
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
      {loadFailed && graphData && (
        <button className="btn-primary graph-retry" onClick={retryGraph}>
          Tentar de novo
        </button>
      )}
      {graphData.truncated && (
        <div className="graph-warning">
          Mostrando {graphData.nodes.length} de {graphData.totalNodes ?? "?"} notas
          {" · "}
          {graphData.edges.length} de {graphData.totalEdges ?? "?"} conexões. Refine
          os filtros.
        </div>
      )}
      {hover && (
        <div
          className="graph-hover"
          role="tooltip"
          style={{ left: hover.x + 12, top: hover.y + 12 }}
        >
          {hover.kind === "node" ? (
            <>
              <b>{hover.node.name}</b>
              <span>
                {hover.node.inbound}{" "}
                {hover.node.inbound === 1 ? "entrada" : "entradas"} ·{" "}
                {hover.node.outbound}{" "}
                {hover.node.outbound === 1 ? "saída" : "saídas"}
              </span>
            </>
          ) : (
            <>
              <b>
                {hover.source.name} → {hover.target.name}
              </b>
              <span>
                {hover.count} {hover.count === 1 ? "menção" : "menções"}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
