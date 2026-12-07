import CodeMirrorEditor from "@/components/CodeMirrorEditor";
import { useAppStore } from "@/store/useAppStore";

export default function EditorContainer() {
  const isLocked = useAppStore((s) => s.isEditorLocked);
  const panelHidden = useAppStore((s) => !s.contextPanelVisible);

  return (
    <div
      id="editor-container"
      className="editor-wrap"
      data-panel-hidden={panelHidden ? "true" : undefined}
    >
      <div className="paper">
        <div className="flex flex-1 min-w-0">
          <CodeMirrorEditor />
        </div>
        {isLocked && (
          <div
            id="editor-placeholder"
            className="absolute inset-0 z-10 flex items-center justify-center"
            style={{ backgroundColor: "var(--color-surface)" }}
          >
            <p className="text-sm" style={{ color: "var(--color-ink-faint)" }}>
              Selecione ou crie uma nota na barra lateral para começar.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
