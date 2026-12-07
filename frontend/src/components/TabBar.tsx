import { useAppStore } from "@/store/useAppStore";
import { closeTabSafely } from "@/hooks/useAutosave";
import { activateTab } from "@/lib/editor-tabs";

export default function TabBar() {
  const tabs = useAppStore((s) => s.tabs);
  const activePath = useAppStore((s) => s.currentFilePath);
  const showGraph = useAppStore((s) => s.showGraph);

  if (showGraph || tabs.length < 2) return null;

  const activate = (path: string) => {
    useAppStore.getState().setShowGraph(false);
    activateTab(path);
  };

  return (
    <div className="tabbar" role="tablist" aria-label="Notas abertas">
      {tabs.map((tab) => {
        const active = tab.path === activePath;
        return (
          <div
            key={tab.path}
            className="tab-item"
            data-active={active ? "true" : undefined}
            data-tab-path={tab.path}
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            title={tab.path}
            onClick={() => activate(tab.path)}
            onAuxClick={(event) => {
              if (event.button === 1) {
                event.preventDefault();
                void closeTabSafely(tab.path);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                activate(tab.path);
              }
            }}
          >
            {tab.dirty && (
              <span
                className="tab-dot"
                data-error={tab.saveError ? "true" : undefined}
                aria-label={tab.saveError ? "Erro ao salvar" : "Alterações não salvas"}
              />
            )}
            <span className="tab-label">{tab.name}</span>
            <button
              type="button"
              className="tab-close"
              aria-label={`Fechar ${tab.name}`}
              title={`Fechar ${tab.name}`}
              onClick={(event) => {
                event.stopPropagation();
                void closeTabSafely(tab.path);
              }}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
