import {
  Compartment,
  EditorState,
  StateEffect,
  StateField,
} from "@codemirror/state";
import { EditorView, basicSetup } from "codemirror";
import { autocompletion } from "@codemirror/autocomplete";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { useAppStore } from "@/store/useAppStore";
import { getTheme } from "@/lib/cm-theme";
import { commitActiveTableCell } from "@/lib/cm-table";
import { livePreviewPlugin } from "@/lib/cm-live-preview";
import { wikiLinkPlugin } from "@/lib/cm-wikilinks";
import { mathExtension } from "@/lib/cm-markdown-math";
import { highlightExtension } from "@/lib/cm-markdown-highlight";
import { markdownPairs } from "@/lib/cm-markdown-pairs";
import { katexPlugin } from "@/lib/cm-katex";
import { tableKeymap, tablePreviewField } from "@/lib/cm-table";

const themeCompartment = new Compartment();
const tabPathEffect = StateEffect.define<string>();
const tabPathField = StateField.define<string>({
  create: () => "",
  update(value, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(tabPathEffect)) return effect.value;
    }
    return value;
  },
});
const tabStates = new Map<string, EditorState>();
let editorView: EditorView | null = null;
let docChangedHandler: (path: string) => void = () => {};

function withTabPath(state: EditorState, path: string) {
  return state.update({ effects: tabPathEffect.of(path) }).state;
}

export function setTabDocChangedHandler(handler: (path: string) => void) {
  docChangedHandler = handler;
}

export function setEditorView(view: EditorView | null) {
  editorView = view;
  useAppStore.getState().setEditor(view);
}

export function getEditorView() {
  return editorView;
}

function baseExtensions(theme: "dark" | "light") {
  return [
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
    tabPathField,
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      const path = update.state.field(tabPathField);
      if (path) docChangedHandler(path);
    }),
  ];
}

export function createBlankState(theme: "dark" | "light") {
  return EditorState.create({ doc: "", extensions: baseExtensions(theme) });
}

function lineSeparatorFor(content: string): "\r\n" | "\r" | undefined {
  if (content.includes("\r\n")) return "\r\n";
  if (content.includes("\r")) return "\r";
  return undefined;
}

function createTabState(
  path: string,
  content: string,
  theme: "dark" | "light"
) {
  const extensions = baseExtensions(theme);
  const separator = lineSeparatorFor(content);
  if (separator) extensions.push(EditorState.lineSeparator.of(separator));
  const state = EditorState.create({ doc: content, extensions });
  return withTabPath(state, path);
}

function withCurrentTheme(state: EditorState) {
  const theme = useAppStore.getState().theme;
  return state.update({
    effects: themeCompartment.reconfigure(getTheme(theme)),
  }).state;
}

export function tabExists(path: string) {
  return tabStates.has(path);
}

function syncActiveState() {
  const current = useAppStore.getState().currentFilePath;
  if (current && editorView) tabStates.set(current, editorView.state);
}

export function getTabContent(path: string): string | null {
  const state = getTabState(path);
  if (!state) return null;
  return state.doc.sliceString(0, state.doc.length, state.lineBreak);
}

export function getTabState(path: string): EditorState | null {
  if (
    editorView &&
    useAppStore.getState().currentFilePath === path
  ) {
    return editorView.state;
  }
  return tabStates.get(path) ?? null;
}

export function getTabPaths() {
  return [...tabStates.keys()];
}

export function openTab(path: string, name: string, content: string) {
  const store = useAppStore.getState();
  if (!tabStates.has(path)) {
    tabStates.set(path, createTabState(path, content, store.theme));
    store.upsertTab({ path, name, dirty: false });
  }
  activateTab(path);
}

export function activateTab(path: string) {
  const state = tabStates.get(path);
  if (!state) return;
  const store = useAppStore.getState();
  if (store.currentFilePath === path && editorView) {
    editorView.focus();
    return;
  }

  commitActiveTableCell();
  syncActiveState();
  const themed = withCurrentTheme(state);
  tabStates.set(path, themed);
  editorView?.setState(themed);

  const tab = store.tabs.find((item) => item.path === path);
  store.setCurrentFile(path, tab?.name ?? path.split("/").pop() ?? "");
  store.setSelectedPath(path);
  store.setEditorLocked(false);
  store.setSaveStatus(tab?.dirty ? "unsaved" : "saved");
  store.bumpDocVersion();
  editorView?.focus();
}

export function closeTabState(path: string, discard = false) {
  const store = useAppStore.getState();
  const wasActive = store.currentFilePath === path;
  if (wasActive && !discard) commitActiveTableCell();
  if (wasActive) syncActiveState();

  tabStates.delete(path);
  const before = store.tabs;
  const index = before.findIndex((tab) => tab.path === path);
  store.removeTab(path);

  if (!wasActive) return;

  const remaining = useAppStore.getState().tabs;
  const neighbor = remaining[Math.min(index, remaining.length - 1)];
  if (neighbor) {
    // removeTab não limpa o current; limpa para activateTab não dar early return.
    store.clearCurrentFile();
    activateTab(neighbor.path);
  } else {
    store.clearCurrentFile();
    store.setSelectedPath(null);
    store.setEditorLocked(true);
    store.setSaveStatus("hidden");
    editorView?.setState(createBlankState(store.theme));
  }
}

/** Fecha abas de uma nota/pasta deletada sem salvar (o arquivo já não existe). */
export function closeTabsUnder(prefix: string) {
  for (const tab of [...useAppStore.getState().tabs]) {
    if (tab.path === prefix || tab.path.startsWith(prefix + "/")) {
      closeTabState(tab.path, true);
    }
  }
}

export function closeAllTabs() {
  for (const tab of [...useAppStore.getState().tabs]) {
    closeTabState(tab.path);
  }
}

/** Renomeia/move todos os paths abaixo de um prefixo (nota ou pasta). */
export function renameTabsUnder(oldPrefix: string, newPrefix: string) {
  syncActiveState();
  const store = useAppStore.getState();
  const next = store.tabs.map((tab) => {
    if (tab.path !== oldPrefix && !tab.path.startsWith(oldPrefix + "/")) {
      return tab;
    }
    const path = newPrefix + tab.path.slice(oldPrefix.length);
    const state = tabStates.get(tab.path);
    if (state) {
      tabStates.delete(tab.path);
      tabStates.set(path, withTabPath(state, path));
    }
    return { ...tab, path, name: path.split("/").pop() || tab.name };
  });
  store.setTabs(next);
  const current = store.currentFilePath;
  if (current && (current === oldPrefix || current.startsWith(oldPrefix + "/"))) {
    const path = newPrefix + current.slice(oldPrefix.length);
    const state = tabStates.get(path);
    if (state && editorView) editorView.setState(state);
    store.setCurrentFile(path, path.split("/").pop() || "");
  }
  const selected = store.selectedPath;
  if (selected && (selected === oldPrefix || selected.startsWith(oldPrefix + "/"))) {
    store.setSelectedPath(newPrefix + selected.slice(oldPrefix.length));
  }
}

export function reloadTab(path: string, content: string) {
  const store = useAppStore.getState();
  const state = createTabState(path, content, store.theme);
  tabStates.set(path, state);
  if (store.currentFilePath === path) {
    editorView?.setState(state);
    store.bumpDocVersion();
  }
}

export function setThemeForAllTabs(theme: "dark" | "light") {
  syncActiveState();
  for (const [path, state] of tabStates) {
    tabStates.set(
      path,
      state.update({
        effects: themeCompartment.reconfigure(getTheme(theme)),
      }).state
    );
  }
  const current = useAppStore.getState().currentFilePath;
  if (current) {
    const state = tabStates.get(current);
    if (state) editorView?.setState(state);
  }
}

export function resetTabsForTests() {
  tabStates.clear();
  editorView = null;
}
