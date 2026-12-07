import { useEffect } from "react";
import { EditorView } from "@codemirror/view";
import { useAppStore } from "@/store/useAppStore";
import { markTabDirty } from "@/hooks/useAutosave";
import {
  activateTab,
  createBlankState,
  resetTabsForTests,
  setEditorView,
  setTabDocChangedHandler,
  setThemeForAllTabs,
} from "@/lib/editor-tabs";

/** Só para testes: descarta a view e as abas. */
export function resetCodeMirrorForTests() {
  setEditorView(null);
  resetTabsForTests();
}

export default function CodeMirrorEditor() {
  const theme = useAppStore((s) => s.theme);

  useEffect(() => {
    setTabDocChangedHandler(markTabDirty);
    const el = document.getElementById("editor");
    if (!el) return;
    el.innerHTML = "";

    const view = new EditorView({
      state: createBlankState(useAppStore.getState().theme),
      parent: el,
    });
    setEditorView(view);
    const current = useAppStore.getState().currentFilePath;
    if (current) activateTab(current);

    return () => {
      setEditorView(null);
      view.destroy();
    };
  }, []);

  useEffect(() => {
    setThemeForAllTabs(theme);
  }, [theme]);

  return <div id="editor" className="flex-1 min-w-0" />;
}
