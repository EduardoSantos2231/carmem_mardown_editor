import { create } from "zustand";
import type { AppConfig, FileNode, SaveStatus, UpdateInfo } from "@/types";
import { EditorView } from "@codemirror/view";

interface AppState {
  editor: EditorView | null;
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
  paletteOpen: boolean;
  docVersion: number;
  floatingToolbar: { visible: boolean; top: number; left: number };
  updateInfo: UpdateInfo | null;
  showGraph: boolean;
  graphVersion: number;

  setEditor: (editor: EditorView | null) => void;
  setFloatingToolbar: (state: { visible: boolean; top: number; left: number }) => void;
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
  setPaletteOpen: (open: boolean) => void;
  bumpDocVersion: () => void;
  setEditorLocked: (locked: boolean) => void;
  setUpdateInfo: (info: UpdateInfo | null) => void;
  setShowGraph: (show: boolean) => void;
  bumpGraphVersion: () => void;

}

export const useAppStore = create<AppState>((set) => ({
  editor: null,
  currentFilePath: null,
  currentFileName: null,
  isEditorLocked: true,
  isPreviewVisible: false,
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
  paletteOpen: false,
  docVersion: 0,
  floatingToolbar: { visible: false, top: 0, left: 0 },
  updateInfo: null,
  showGraph: false,
  graphVersion: 0,

  setEditor: (editor) => set({ editor }),
  setFloatingToolbar: (state) => set({ floatingToolbar: state }),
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
  setPaletteOpen: (open) => set({ paletteOpen: open }),
  bumpDocVersion: () => set((s) => ({ docVersion: s.docVersion + 1 })),
  setEditorLocked: (locked) => set({ isEditorLocked: locked }),
  setUpdateInfo: (info) => set({ updateInfo: info }),
  setShowGraph: (show) => set({ showGraph: show }),
  bumpGraphVersion: () => set((s) => ({ graphVersion: s.graphVersion + 1 })),

}));
