import { useAppStore } from "@/store/useAppStore";

const BASE_FONT = 16;
const MIN = 0.5;
const MAX = 2;

/**
 * Zoom pela fonte raiz, não por `body { zoom }`.
 * `zoom` multiplica as unidades de viewport e estoura o layout de 100vh;
 * a fonte raiz escala tudo que é rem (quase tudo) sem tocar no palco.
 */
function apply() {
  const zoom = useAppStore.getState().zoomLevel;
  document.documentElement.style.fontSize = `${BASE_FONT * zoom}px`;
}

function persist(zoom: number) {
  localStorage.setItem("carmem-zoom-level", String(zoom));
}

export function loadZoomLevel() {
  const saved = localStorage.getItem("carmem-zoom-level");
  const parsed = parseFloat(saved || "");
  if (Number.isFinite(parsed) && parsed > 0) {
    useAppStore.getState().setZoomLevel(Math.min(MAX, Math.max(MIN, parsed)));
  }
}

export function applyZoom() {
  apply();
}

export function zoomIn() {
  const next = Math.min(MAX, Math.round((useAppStore.getState().zoomLevel + 0.05) * 100) / 100);
  useAppStore.getState().setZoomLevel(next);
  persist(next);
  apply();
}

export function zoomOut() {
  const next = Math.max(MIN, Math.round((useAppStore.getState().zoomLevel - 0.05) * 100) / 100);
  useAppStore.getState().setZoomLevel(next);
  persist(next);
  apply();
}

export function resetZoom() {
  useAppStore.getState().setZoomLevel(1);
  persist(1);
  apply();
}
