import { useState } from "react";
import Icon from "@/components/ui/Icon";
import Menu, { MenuItem, MenuSeparator } from "@/components/ui/Menu";
import { showConfirm, showAlert } from "@/components/ui/Modal";
import { useAppStore } from "@/store/useAppStore";
import { loadFileTree, chooseVault } from "@/components/Sidebar";
import { togglePreview } from "@/lib/cm-live-preview";
import { cancelTabSavesUnder } from "@/hooks/useAutosave";
import { closeTabsUnder } from "@/lib/editor-tabs";
import { THEMES, type ThemeId } from "@/lib/themes";
import { logError } from "@/lib/report-error";
import * as go from "@/lib/api";

const PANEL_STORAGE_KEY = "carmem-context-panel-visible";

export function initContextPanel() {
  const visible = localStorage.getItem(PANEL_STORAGE_KEY) !== "false";
  useAppStore.getState().setContextPanelVisible(visible);
}

export default function Toolbar() {
  const currentFilePath = useAppStore((s) => s.currentFilePath);
  const currentFileName = useAppStore((s) => s.currentFileName);
  const showGraph = useAppStore((s) => s.showGraph);
  const isPreviewVisible = useAppStore((s) => s.isPreviewVisible);
  const theme = useAppStore((s) => s.theme);
  const panelVisible = useAppStore((s) => s.contextPanelVisible);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const root = useAppStore((s) => s.config?.documents) || "";
  const relative = currentFilePath && root && currentFilePath.startsWith(root)
    ? currentFilePath.slice(root.length + 1)
    : currentFilePath || "";
  const parts = relative.split("/").filter(Boolean);

  const setTheme = async (next: ThemeId) => {
    const previous = useAppStore.getState().theme;
    document.documentElement.dataset.theme = next;
    localStorage.setItem("carmem-theme", next);
    useAppStore.getState().setTheme(next);
    try {
      await go.SetTheme(next);
    } catch (err) {
      document.documentElement.dataset.theme = previous;
      localStorage.setItem("carmem-theme", previous);
      useAppStore.getState().setTheme(previous);
      logError("theme", err);
      showAlert("Não foi possível salvar o tema", String(err));
    }
  };

  const togglePanel = () => {
    const next = !panelVisible;
    localStorage.setItem(PANEL_STORAGE_KEY, String(next));
    useAppStore.getState().setContextPanelVisible(next);
  };

  const deleteCurrent = () => {
    if (!currentFilePath) return;
    showConfirm(
      "Excluir nota",
      `Tem certeza que deseja excluir "${currentFileName || currentFilePath}"?`,
      async () => {
        try {
          // um save em voo recriaria o arquivo depois do delete
          await cancelTabSavesUnder(currentFilePath);
          await go.Delete(currentFilePath);
          closeTabsUnder(currentFilePath);
          await loadFileTree();
        } catch (err) {
          logError("delete", err);
          showAlert("Não foi possível excluir", String(err));
        }
      },
      null,
      true
    );
  };

  return (
    <header className="tb" id="toolbar">
      <div className="crumbs">
        {parts.length ? (
          parts.map((p, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <span className="cs">/</span>}
              {i === parts.length - 1 ? <b>{p}</b> : <span>{p}</span>}
            </span>
          ))
        ) : (
          <span>Nenhuma nota aberta</span>
        )}
      </div>

      <div className="tb-actions">
        <button className="ib" title="Buscar (Ctrl K)" aria-label="Buscar" onClick={() => useAppStore.getState().setPaletteOpen(true)}>
          <Icon name="search" />
        </button>
        <button
          className="ib"
          data-on={showGraph ? "true" : undefined}
          title={showGraph ? "Voltar ao editor" : "Ver grafo de conexões"}
          aria-label={showGraph ? "Voltar ao editor" : "Ver grafo"}
          onClick={() => useAppStore.getState().setShowGraph(!showGraph)}
        >
          <Icon name="graph" />
        </button>
        <button
          className="ib"
          title={isPreviewVisible ? "Ver marcação" : "Ver renderizado"}
          aria-label={isPreviewVisible ? "Ver marcação" : "Ver renderizado"}
          onClick={() => togglePreview()}
        >
          <Icon name={isPreviewVisible ? "eye-off" : "eye"} />
        </button>
        <button
          className="ib"
          title={theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"}
          aria-label="Alternar tema"
          onClick={() => void setTheme(theme === "dark" ? "light" : "dark")}
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} />
        </button>
        <button
          className="ib"
          data-on={panelVisible ? undefined : "true"}
          title={panelVisible ? "Ocultar painel" : "Mostrar painel"}
          aria-label="Alternar painel de contexto"
          onClick={togglePanel}
        >
          <Icon name="panel-right" />
        </button>
        <span className="vr" />
        <button
          className="ib"
          title="Mais ações"
          aria-label="Mais ações"
          onClick={(e) => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            setMenu({ x: r.right, y: r.bottom + 6 });
          }}
        >
          <Icon name="more-horizontal" />
        </button>
      </div>

      {menu && (
        <Menu x={menu.x} y={menu.y} align="end" onClose={() => setMenu(null)}>
          <MenuItem
            label="Abrir cofre…"
            icon={<Icon name="folder" />}
            onClick={() => {
              setMenu(null);
              void chooseVault();
            }}
          />
          <MenuSeparator />
          {THEMES.map((t) => (
            <MenuItem
              key={t.id}
              label={t.label}
              icon={<Icon name={t.icon} />}
              onClick={() => {
                setMenu(null);
                void setTheme(t.id);
              }}
            />
          ))}
          <MenuSeparator />
          <MenuItem label="Exportar nota" soon />
          <MenuItem label="Mover para…" soon />
          <MenuItem label="Histórico de versões" soon />
          {currentFilePath && (
            <>
              <MenuSeparator />
              <button
                className="del-btn"
                type="button"
                onClick={() => {
                  setMenu(null);
                  deleteCurrent();
                }}
              >
                <Icon name="trash-2" />
                Excluir nota
              </button>
            </>
          )}
        </Menu>
      )}
    </header>
  );
}
