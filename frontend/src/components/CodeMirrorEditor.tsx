import { useEffect } from "react";
import { EditorView, basicSetup } from "codemirror";
import { Compartment, EditorState } from "@codemirror/state";
import { autocompletion } from "@codemirror/autocomplete";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { useAppStore } from "@/store/useAppStore";
import { getTheme } from "@/lib/cm-theme";
import { markUnsaved } from "@/hooks/useAutosave";
import { livePreviewPlugin } from "@/lib/cm-live-preview";
import { wikiLinkPlugin } from "@/lib/cm-wikilinks";
import { mathExtension } from "@/lib/cm-markdown-math";
import { highlightExtension } from "@/lib/cm-markdown-highlight";
import { markdownPairs } from "@/lib/cm-markdown-pairs";
import { katexPlugin } from "@/lib/cm-katex";
import { tableKeymap, tablePreviewField } from "@/lib/cm-table";

const themeCompartment = new Compartment();
let cmView: EditorView | null = null;

function createEditor(parent: HTMLElement, initialDoc: string, theme: "dark" | "light") {
  const extensions = [
    basicSetup,
    autocompletion({ override: [() => null] }),
    EditorView.lineWrapping,
    themeCompartment.of(getTheme(theme)),
    markdown({
      base: markdownLanguage,
      extensions: [mathExtension, highlightExtension],
      codeLanguages: languages,
    }),
    markdownPairs,
    livePreviewPlugin,
    katexPlugin,
    tablePreviewField,
    tableKeymap,
    wikiLinkPlugin,
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        markUnsaved();
        // outline do painel direito acompanha os títulos enquanto se digita
        useAppStore.getState().bumpDocVersion();
      }
    }),
  ];

  const view = new EditorView({
    state: EditorState.create({ doc: initialDoc, extensions }),
    parent,
  });

  useAppStore.getState().setEditor(view);
  cmView = view;
  return view;
}

export function initCodeMirror(initialContent: string) {
  const el = document.getElementById("editor");
  if (!el) return;
  el.innerHTML = "";

  if (cmView) {
    cmView.destroy();
    cmView = null;
  }

  const theme = useAppStore.getState().theme;
  createEditor(el, initialContent, theme);
}

/** Só para testes: descarta a view e o ponteiro global. */
export function resetCodeMirrorForTests() {
  cmView?.destroy();
  cmView = null;
  useAppStore.getState().setEditor(null);
}

export default function CodeMirrorEditor() {
  const theme = useAppStore((s) => s.theme);

  useEffect(() => {
    if (cmView) {
      cmView.dispatch({
        effects: themeCompartment.reconfigure(getTheme(theme)),
      });
    }
  }, [theme]);

  return <div id="editor" className="flex-1 min-w-0" />;
}
