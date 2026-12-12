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
  const editor = useAppStore((s) => s.editor);
  const focusMode = useAppStore((s) => s.focusMode);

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
    if (!editor) return;
    let frame = 0;
    const center = () => {
      // IME e seleção não podem ser interrompidos por um dispatch no meio da composição
      if (!useAppStore.getState().focusMode || editor.composing) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        editor.dispatch({
          effects: EditorView.scrollIntoView(editor.state.selection.main, {
            y: "center",
          }),
        });
      });
    };
    const onSelectionChange = () => {
      if (editor.hasFocus) center();
    };
    editor.dom.addEventListener("keyup", center);
    editor.dom.addEventListener("mouseup", center);
    editor.dom.addEventListener("input", center);
    editor.dom.addEventListener("compositionend", center);
    document.addEventListener("selectionchange", onSelectionChange);
    if (focusMode) center();

    return () => {
      cancelAnimationFrame(frame);
      editor.dom.removeEventListener("keyup", center);
      editor.dom.removeEventListener("mouseup", center);
      editor.dom.removeEventListener("input", center);
      editor.dom.removeEventListener("compositionend", center);
      document.removeEventListener("selectionchange", onSelectionChange);
    };
  }, [editor, focusMode]);

  useEffect(() => {
    setThemeForAllTabs(theme);
  }, [theme]);

  return <div id="editor" className="flex-1 min-w-0" />;
}
