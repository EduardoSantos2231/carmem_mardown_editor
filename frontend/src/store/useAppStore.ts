import { create } from "zustand";
import type { AppConfig, FileNode, SaveStatus, TabMeta, UpdateInfo } from "@/types";
import { EditorView } from "@codemirror/view";

export type ConflictKind = "modified" | "deleted";

export interface ConflictState {
  kind: ConflictKind;
  diskContent: string | null;
}

interface AppState {
  editor: EditorView | null;
  tabs: TabMeta[];
  currentFilePath: string | null;
  currentFileName: string | null;
  isEditorLocked: boolean;
  isPreviewVisible: boolean;
  theme: "dark" | "light";
  saveStatus: SaveStatus;
  hasUnsavedChanges: boolean;
  isSaving: boolean;
  selectedPath: string | null;
  fileTree: FileNode[];
  config: AppConfig | null;
  zoomLevel: number;
  sidebarVisible: boolean;
  contextPanelVisible: boolean;
  focusMode: boolean;
  focusGoalWords: number;
  focusStartedAt: number | null;
  paletteOpen: boolean;
  docVersion: number;
  updateInfo: UpdateInfo | null;
  showGraph: boolean;
  graphVersion: number;
  conflicts: Record<string, ConflictState>;

  setEditor: (editor: EditorView | null) => void;
  setTabs: (tabs: TabMeta[]) => void;
  upsertTab: (tab: TabMeta) => void;
  updateTab: (path: string, patch: Partial<TabMeta>) => void;
  removeTab: (path: string) => void;
  setCurrentFile: (path: string | null, name: string | null) => void;
  clearCurrentFile: () => void;
  setTheme: (theme: "dark" | "light") => void;
  setPreviewVisible: (visible: boolean) => void;
  setSaveStatus: (status: SaveStatus) => void;
  setHasUnsavedChanges: (value: boolean) => void;
  setIsSaving: (value: boolean) => void;
  setSelectedPath: (path: string | null) => void;
  setFileTree: (tree: FileNode[]) => void;
  setConfig: (config: AppConfig) => void;
  setZoomLevel: (zoom: number) => void;
  setSidebarVisible: (visible: boolean) => void;
  setContextPanelVisible: (visible: boolean) => void;
  setFocusMode: (active: boolean) => void;
  setFocusGoalWords: (words: number) => void;
  setPaletteOpen: (open: boolean) => void;
  bumpDocVersion: () => void;
  setEditorLocked: (locked: boolean) => void;
  setUpdateInfo: (info: UpdateInfo | null) => void;
  setShowGraph: (show: boolean) => void;
  bumpGraphVersion: () => void;
  setConflict: (path: string, conflict: ConflictState) => void;
  clearConflict: (path: string) => void;

}

const dirtyState = (tabs: TabMeta[]) => ({
  tabs,
  hasUnsavedChanges: tabs.some((tab) => tab.dirty),
});

export const initialAppState = {
  editor: null,
  tabs: [],
  currentFilePath: null,
  currentFileName: null,
  isEditorLocked: true,
  isPreviewVisible: true,
  theme: "dark",
  saveStatus: "hidden",
  hasUnsavedChanges: false,
  isSaving: false,
  selectedPath: null,
  fileTree: [],
  config: null,
  zoomLevel: 1,
  sidebarVisible: true,
  contextPanelVisible: true,
  focusMode: false,
  focusGoalWords: 500,
  focusStartedAt: null,
  paletteOpen: false,
  docVersion: 0,
  updateInfo: null,
  showGraph: false,
  graphVersion: 0,
  conflicts: {},
} satisfies Partial<AppState>;

export const useAppStore = create<AppState>((set) => ({
  ...initialAppState,

  setEditor: (editor) => set({ editor }),
  setTabs: (tabs) => set(dirtyState(tabs)),
  upsertTab: (tab) =>
    set((state) => {
      const exists = state.tabs.some((current) => current.path === tab.path);
      const tabs = exists
        ? state.tabs.map((current) => (current.path === tab.path ? { ...current, ...tab } : current))
        : [...state.tabs, tab];
      return dirtyState(tabs);
    }),
  updateTab: (path, patch) =>
    set((state) => {
      const tabs = state.tabs.map((tab) =>
        tab.path === path ? { ...tab, ...patch } : tab
      );
      return dirtyState(tabs);
    }),
  removeTab: (path) =>
    set((state) => {
      const tabs = state.tabs.filter((tab) => tab.path !== path);
      return dirtyState(tabs);
    }),
  setCurrentFile: (path, name) =>
    set({ currentFilePath: path, currentFileName: name }),
  clearCurrentFile: () =>
    set({ currentFilePath: null, currentFileName: null }),
  setTheme: (theme) => set({ theme }),
  setPreviewVisible: (visible) => set({ isPreviewVisible: visible }),
  setSaveStatus: (status) => set({ saveStatus: status }),
  setHasUnsavedChanges: (value) => set({ hasUnsavedChanges: value }),
  setIsSaving: (value) => set({ isSaving: value }),
  setSelectedPath: (path) => set({ selectedPath: path }),
  setFileTree: (tree) => set({ fileTree: tree }),
  setConfig: (config) => set({ config, theme: config.theme as "dark" | "light" }),
  setZoomLevel: (zoom) => set({ zoomLevel: zoom }),
  setSidebarVisible: (visible) => set({ sidebarVisible: visible }),
  setContextPanelVisible: (visible) => set({ contextPanelVisible: visible }),
  setFocusMode: (active) =>
    set((s) => ({
      focusMode: active,
      focusStartedAt: active ? (s.focusMode ? s.focusStartedAt : Date.now()) : null,
    })),
  setFocusGoalWords: (words) => set({ focusGoalWords: words }),
  setPaletteOpen: (open) => set({ paletteOpen: open }),
  bumpDocVersion: () => set((s) => ({ docVersion: s.docVersion + 1 })),
  setEditorLocked: (locked) => set({ isEditorLocked: locked }),
  setUpdateInfo: (info) => set({ updateInfo: info }),
  setShowGraph: (show) => set({ showGraph: show }),
  bumpGraphVersion: () => set((s) => ({ graphVersion: s.graphVersion + 1 })),
  setConflict: (path, conflict) =>
    set((s) => ({ conflicts: { ...s.conflicts, [path]: conflict } })),
  clearConflict: (path) =>
    set((s) => {
      const conflicts = { ...s.conflicts };
      delete conflicts[path];
      return { conflicts };
    }),

}));

export function resetAppStore() {
  useAppStore.setState(initialAppState);
}
