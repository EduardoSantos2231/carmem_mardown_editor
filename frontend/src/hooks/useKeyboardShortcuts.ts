import { useAppStore } from "@/store/useAppStore";
import { closeTabSafely, saveAll } from "@/hooks/useAutosave";
import { togglePreview } from "@/lib/cm-live-preview";
import { zoomIn, zoomOut, resetZoom } from "@/hooks/useZoom";
import { activateTab } from "@/lib/editor-tabs";

export function setupKeyboardShortcuts() {
  const handleKeyDown = (e: KeyboardEvent) => {
    const overlayOpen = document.querySelector(".modal-scrim, .pal-scrim");

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      // com modal aberto o foco não pode ir para uma paleta invisível
      if (document.querySelector(".modal-scrim")) return;
      e.preventDefault();
      const store = useAppStore.getState();
      store.setPaletteOpen(!store.paletteOpen);
    } else if (e.ctrlKey && e.key === "Tab") {
      if (overlayOpen) return;
      e.preventDefault();
      const { tabs, currentFilePath } = useAppStore.getState();
      if (tabs.length < 2) return;
      const index = tabs.findIndex((tab) => tab.path === currentFilePath);
      const delta = e.shiftKey ? -1 : 1;
      const next = tabs[(index + delta + tabs.length) % tabs.length];
      if (next) activateTab(next.path);
    } else if (e.ctrlKey && e.key.toLowerCase() === "w") {
      if (overlayOpen) return;
      const path = useAppStore.getState().currentFilePath;
      if (!path) return;
      e.preventDefault();
      void closeTabSafely(path);
    } else if (e.ctrlKey && /^[1-9]$/.test(e.key)) {
      if (overlayOpen) return;
      const tabs = useAppStore.getState().tabs;
      const target = tabs[Number(e.key) - 1];
      if (!target) return;
      e.preventDefault();
      activateTab(target.path);
    } else if (e.ctrlKey && e.key === "s") {
      e.preventDefault();
      void saveAll();
    } else if (e.ctrlKey && e.key === "p") {
      e.preventDefault();
      togglePreview();
    } else if (e.ctrlKey && (e.key === "+" || e.key === "=")) {
      e.preventDefault();
      zoomIn();
    } else if (e.ctrlKey && e.key === "-") {
      e.preventDefault();
      zoomOut();
    } else if (e.ctrlKey && e.key === "0") {
      e.preventDefault();
      resetZoom();
    }
  };

  document.addEventListener("keydown", handleKeyDown);

  window.addEventListener("beforeunload", (e) => {
    const store = useAppStore.getState();
    if (store.hasUnsavedChanges) {
      e.preventDefault();
    }
  });
}

