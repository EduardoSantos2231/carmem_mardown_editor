import { useEffect } from "react";
import { useAppStore } from "@/store/useAppStore";
import { loadZoomLevel, applyZoom } from "@/hooks/useZoom";
import { initAutosaveStatus, initCloseGuard, initExternalChanges } from "@/hooks/useAutosave";
import { setupKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import Sidebar, { loadFileTree, initSidebar } from "@/components/Sidebar";
import Toolbar, { initContextPanel } from "@/components/Toolbar";
import TabBar from "@/components/TabBar";
import EditorContainer from "@/components/EditorContainer";
import GraphView from "@/components/GraphView";
import ContextPanel from "@/components/ContextPanel";
import SearchPalette from "@/components/SearchPalette";
import UpdateAlert from "@/components/UpdateAlert";
import StatusBar from "@/components/StatusBar";
import ErrorBanner from "@/components/ErrorBanner";
import ConflictBanner from "@/components/ConflictBanner";
import Modal from "@/components/ui/Modal";
import * as go from "@/lib/api";
import { reportError } from "@/lib/report-error";

let initialized = false;

/** Só para testes: permite montar o App mais de uma vez no mesmo módulo. */
export function resetAppForTests() {
  initialized = false;
}

export default function App() {
  const showGraph = useAppStore((s) => s.showGraph);

  useEffect(() => {
    if (initialized) return;
    initialized = true;
    void init();
  }, []);

  return (
    <div className="app-shell">
      <ErrorBanner />
      <ConflictBanner />
      <div className="app-body">
        <Sidebar />
        <div id="main" className="main-col">
          <Toolbar />
          <div style={{ display: showGraph ? "none" : "flex" }} className="flex-1 min-h-0 flex-col">
            <TabBar />
            <EditorContainer />
          </div>
          <div style={{ display: showGraph ? "flex" : "none" }} className="flex-1 min-h-0">
            <GraphView />
          </div>
        </div>
        <ContextPanel />
      </div>
      <StatusBar />
      <Modal />
      <SearchPalette />
      <UpdateAlert />
    </div>
  );
}

async function init() {
  try {
    const store = useAppStore.getState();
    initSidebar();
    initContextPanel();
    initAutosaveStatus();
    initCloseGuard();
    initExternalChanges();
    loadZoomLevel();

    const config = await go.GetConfig();
    store.setConfig({
      theme: config.theme as "dark" | "light",
      documents: config.documents,
    });

    document.documentElement.dataset.theme = config.theme;
    localStorage.setItem("carmem-theme", config.theme);
    await loadFileTree();
    setupKeyboardShortcuts();

    applyZoom();

    const updateInfo = await go.CheckUpdate();
    if (updateInfo.hasUpdate) {
      store.setUpdateInfo(updateInfo);
    }
  } catch (err) {
    reportError("init", err, {
      title: "Não foi possível iniciar o Carmem",
      key: "init",
    });
  }
}
