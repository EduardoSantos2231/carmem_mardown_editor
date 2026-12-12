import { useAppStore } from "@/store/useAppStore";
import * as go from "@/lib/api";
import { EventsOn } from "@/lib/api";
import { showAlert } from "@/components/ui/Modal";
import { clearError, logError, reportError } from "@/lib/report-error";
import { commitActiveTableCell } from "@/lib/cm-table";
import { closeTabState, getTabContent, reloadTab } from "@/lib/editor-tabs";
import type { TabMeta } from "@/types";

const AUTOSAVE_DELAY = 2000;
const OUTLINE_DELAY = 150;
type SaveOptions = { banner?: boolean };
const timers = new Map<string, ReturnType<typeof setTimeout>>();
let docVersionTimer: ReturnType<typeof setTimeout> | null = null;
/** Serializa as escritas: nunca dois WriteFile em paralelo. */
let chain: Promise<void> = Promise.resolve();
let closeInFlight = false;
/** Só links mudam o grafo; texto sem [[...]] não precisa recarregar. */
const savedLinkSignatures = new Map<string, string>();
/** Último conteúdo visto no disco por path; base do conflito. */
const diskContent = new Map<string, string>();
let fileChangedUnsub: (() => void) | null = null;
let tabsUnsub: (() => void) | null = null;
let treeRefreshTimer: ReturnType<typeof setTimeout> | null = null;

function linkSignature(content: string): string {
  return (content.match(/\[\[[^\]]+\]\]/g) ?? []).join("\n");
}

export function rememberLinkSignature(path: string, content: string) {
  savedLinkSignatures.set(path, linkSignature(content));
}

/** Registra a versão do disco vista; usado ao abrir a aba e nos testes. */
export function rememberDiskContent(path: string, content: string) {
  diskContent.set(path, content);
}

function tabFor(path: string): TabMeta | undefined {
  return useAppStore.getState().tabs.find((tab) => tab.path === path);
}

function contentFor(path: string): string | null {
  const tabContent = getTabContent(path);
  if (tabContent !== null) return tabContent;
  const store = useAppStore.getState();
  // compatibilidade com o caminho antigo de uma nota só (testes e migração)
  const state = store.editor?.state;
  if (store.currentFilePath !== path || !state) return null;
  if (typeof state.doc.sliceString === "function") {
    return state.doc.sliceString(0, state.doc.length, state.lineBreak);
  }
  return state.doc.toString();
}

function scheduleDocVersion() {
  if (docVersionTimer) clearTimeout(docVersionTimer);
  docVersionTimer = setTimeout(() => {
    docVersionTimer = null;
    useAppStore.getState().bumpDocVersion();
  }, OUTLINE_DELAY);
}

function clearDocVersionTimer() {
  if (docVersionTimer) clearTimeout(docVersionTimer);
  docVersionTimer = null;
}

function clearTimer(path: string) {
  const timer = timers.get(path);
  if (timer) clearTimeout(timer);
  timers.delete(path);
}

function scheduleTreeRefresh() {
  if (treeRefreshTimer) clearTimeout(treeRefreshTimer);
  treeRefreshTimer = setTimeout(() => {
    treeRefreshTimer = null;
    void go
      .GetFileTree()
      .then((tree) => {
        const store = useAppStore.getState();
        store.setFileTree(tree || []);
        store.bumpGraphVersion();
      })
      .catch((err) => logError("watcher", err));
  }, 150);
}

/** Trata um evento file-changed do backend/fake. */
export async function handleFileChanged(path: string) {
  if (path === useAppStore.getState().currentFilePath) commitActiveTableCell();
  scheduleTreeRefresh();
  if (!tabFor(path)) return;

  let exists = true;
  try {
    exists = await go.FileExists(path);
  } catch (err) {
    logError("watcher", err);
    return;
  }

  const store = useAppStore.getState();
  if (!exists) {
    const tab = tabFor(path);
    if (!tab) return;
    if (tab.dirty) {
      store.setConflict(path, { kind: "deleted", diskContent: null });
      if (store.currentFilePath === path) store.setSaveStatus("unsaved");
      return;
    }
    closeTabState(path, true);
    diskContent.delete(path);
    store.clearConflict(path);
    return;
  }

  let disk: string;
  try {
    disk = await go.ReadFile(path);
  } catch (err) {
    if (tabFor(path)?.dirty) {
      store.setConflict(path, { kind: "modified", diskContent: null });
      if (store.currentFilePath === path) store.setSaveStatus("unsaved");
    }
    logError("watcher", err);
    return;
  }

  const tab = tabFor(path);
  if (!tab) return;
  const seen = diskContent.get(path);
  diskContent.set(path, disk);
  if (seen === undefined) {
    const current = getTabContent(path) ?? "";
    if (current === disk) {
      store.clearConflict(path);
      store.updateTab(path, { dirty: false, saveError: undefined });
      if (store.currentFilePath === path) store.setSaveStatus("saved");
    } else if (tab.dirty) {
      store.setConflict(path, { kind: "modified", diskContent: disk });
      if (store.currentFilePath === path) store.setSaveStatus("unsaved");
    } else {
      reloadTab(path, disk);
      store.updateTab(path, { dirty: false, saveError: undefined });
      if (store.currentFilePath === path) store.setSaveStatus("saved");
    }
    return;
  }
  if (seen === disk) {
    if (store.conflicts[path]?.kind === "deleted") store.clearConflict(path);
    return;
  }

  const buffer = getTabContent(path) ?? "";
  if (buffer === disk) {
    store.clearConflict(path);
    store.updateTab(path, { dirty: false, saveError: undefined });
    if (store.currentFilePath === path) store.setSaveStatus("saved");
    return;
  }

  if (tab.dirty) {
    store.setConflict(path, { kind: "modified", diskContent: disk });
    if (store.currentFilePath === path) store.setSaveStatus("unsaved");
    return;
  }

  reloadTab(path, disk);
  store.updateTab(path, { dirty: false, saveError: undefined });
  store.clearConflict(path);
  if (store.currentFilePath === path) store.setSaveStatus("saved");
}

export function initExternalChanges() {
  if (fileChangedUnsub) return;
  fileChangedUnsub = EventsOn("file-changed", (path) => {
    if (typeof path === "string" && path) void handleFileChanged(path);
  });
  const knownTabs = new Set<string>();
  const seed = (path: string) => {
    knownTabs.add(path);
    if (diskContent.has(path)) return;
    const content = getTabContent(path);
    if (content !== null) rememberDiskContent(path, content);
  };
  for (const tab of useAppStore.getState().tabs) seed(tab.path);
  tabsUnsub = useAppStore.subscribe((state) => {
    for (const tab of state.tabs) {
      if (!knownTabs.has(tab.path)) seed(tab.path);
    }
    for (const path of [...knownTabs]) {
      if (!state.tabs.some((tab) => tab.path === path)) {
        knownTabs.delete(path);
        diskContent.delete(path);
        state.clearConflict(path);
      }
    }
  });
}

function scheduleSave(path: string) {
  clearTimer(path);
  timers.set(
    path,
    setTimeout(() => {
      timers.delete(path);
      void enqueueSave(path);
    }, AUTOSAVE_DELAY)
  );
}

async function performSave(path: string, options: SaveOptions = {}) {
  if (path === useAppStore.getState().currentFilePath) commitActiveTableCell();
  const content = contentFor(path);
  if (content === null) return;

  const store = useAppStore.getState();
  const tab = tabFor(path);
  const isActive = store.currentFilePath === path;
  const signature = linkSignature(content);
  const linksChanged = savedLinkSignatures.get(path) !== signature;

  if (store.conflicts[path]) {
    if (isActive) store.setSaveStatus("unsaved");
    return;
  }

  const expected = diskContent.get(path) ?? "";

  if (tab) store.updateTab(path, { dirty: true, saveError: undefined });
  if (isActive) {
    store.setIsSaving(true);
    store.setSaveStatus("saving");
  }
  // legado: o caminho único ainda usa o flag global
  if (!tab) store.setHasUnsavedChanges(false);

  try {
    const result = await go.WriteFileIfUnchanged(path, content, expected);
    if (result.deleted) {
      store.setConflict(path, { kind: "deleted", diskContent: null });
      if (isActive) store.setSaveStatus("unsaved");
      return;
    }
    if (result.conflict) {
      store.setConflict(path, {
        kind: "modified",
        diskContent: result.unreadable ? null : result.disk,
      });
      if (isActive) store.setSaveStatus("unsaved");
      return;
    }
    if (!result.written) {
      throw new Error("gravação não confirmada");
    }
    diskContent.set(path, content);
    clearError(`save:${path}`);
    savedLinkSignatures.set(path, signature);
    if (linksChanged) useAppStore.getState().bumpGraphVersion();

    if (tab) {
      const latest = contentFor(path);
      if (latest === content) {
        useAppStore.getState().updateTab(path, { dirty: false, saveError: undefined });
      } else {
        useAppStore.getState().updateTab(path, { dirty: true });
        scheduleSave(path);
      }
    }
    if (!useAppStore.getState().tabs.some((item) => item.dirty)) {
      useAppStore.getState().setHasUnsavedChanges(false);
    }
    if (isActive) {
      const active = useAppStore.getState().tabs.find((item) => item.path === path);
      useAppStore.getState().setSaveStatus(active?.dirty ? "unsaved" : "saved");
    }
  } catch (err) {
    if (options.banner === false) {
      clearError(`save:${path}`);
      logError(`save:${path}`, err);
    } else {
      reportError(`save:${path}`, err, {
        title: "Falha ao salvar",
        key: `save:${path}`,
      });
    }
    if (tab) {
      useAppStore.getState().updateTab(path, {
        dirty: true,
        saveError: String(err),
      });
    } else {
      useAppStore.getState().setHasUnsavedChanges(true);
    }
    if (isActive) useAppStore.getState().setSaveStatus("unsaved");
  } finally {
    if (isActive) useAppStore.getState().setIsSaving(false);
  }
}

function enqueueSave(path: string, options: SaveOptions = {}): Promise<void> {
  chain = chain.then(
    () => performSave(path, options),
    () => performSave(path, options)
  );
  return chain;
}

export async function saveTab(path: string, options: SaveOptions = {}): Promise<void> {
  clearTimer(path);
  await enqueueSave(path, options);
}

export function markTabDirty(path: string) {
  scheduleDocVersion();
  const store = useAppStore.getState();
  if (!tabFor(path)) return;
  store.updateTab(path, { dirty: true, saveError: undefined });
  if (store.currentFilePath === path) {
    store.setSaveStatus("unsaved");
  }
  scheduleSave(path);
}

/** Grava agora e resolve quando o disco estiver em dia. */
export function saveNow(options: SaveOptions = {}): Promise<void> {
  for (const path of [...timers.keys()]) clearTimer(path);

  const store = useAppStore.getState();
  const paths = store.tabs.filter((tab) => tab.dirty).map((tab) => tab.path);
  if (!paths.length) {
    if (store.hasUnsavedChanges && store.currentFilePath) {
      chain = chain.then(
        () => performSave(store.currentFilePath as string, options),
        () => performSave(store.currentFilePath as string, options)
      );
    }
    return chain;
  }

  for (const path of paths) {
    chain = chain.then(
      () => performSave(path, options),
      () => performSave(path, options)
    );
  }
  return chain;
}

/** Salva tudo, incluindo a célula de tabela ativa, e confirma. */
export async function saveAll(options: SaveOptions = {}): Promise<boolean> {
  commitActiveTableCell();
  await saveNow(options);
  return !useAppStore.getState().hasUnsavedChanges;
}

/** Salva e confirma: false quando alguma aba ainda está suja. */
export async function ensureSaved(): Promise<boolean> {
  return saveAll({ banner: false });
}

/** Cancela os saves pendentes e espera o que já está em voo. */
export function cancelPendingSave(): Promise<void> {
  for (const path of [...timers.keys()]) clearTimer(path);
  return chain;
}

/** Cancela apenas saves de uma nota/pasta que vai ser deletada. */
export function cancelTabSavesUnder(prefix: string): Promise<void> {
  for (const tab of useAppStore.getState().tabs) {
    if (tab.path === prefix || tab.path.startsWith(prefix + "/")) {
      clearTimer(tab.path);
    }
  }
  return chain;
}

export function clearAutosaveStatus() {
  clearDocVersionTimer();
  for (const path of [...timers.keys()]) clearTimer(path);
  useAppStore.getState().setIsSaving(false);
  useAppStore.getState().setSaveStatus("hidden");
}

/** Só para testes: zera timers e cadeia entre casos. */
export function resetAutosaveForTests() {
  clearDocVersionTimer();
  for (const path of [...timers.keys()]) clearTimer(path);
  chain = Promise.resolve();
  closeInFlight = false;
  savedLinkSignatures.clear();
  diskContent.clear();
  if (fileChangedUnsub) {
    fileChangedUnsub();
    fileChangedUnsub = null;
  }
  if (tabsUnsub) {
    tabsUnsub();
    tabsUnsub = null;
  }
  if (treeRefreshTimer) {
    clearTimeout(treeRefreshTimer);
    treeRefreshTimer = null;
  }
}

/** Salva o que estiver pendente e confirma se o disco aceitou. */
export async function saveBeforeClose(): Promise<boolean> {
  return saveAll({ banner: false });
}

/** Fecha uma aba salvando antes; falha mantém a aba aberta. */
export async function closeTabSafely(path: string): Promise<boolean> {
  let tab = tabFor(path);
  if (!tab) {
    closeTabState(path);
    return true;
  }
  if (useAppStore.getState().currentFilePath === path) {
    commitActiveTableCell();
    tab = tabFor(path);
  }
  if (tab?.dirty) {
    await saveTab(path, { banner: false });
    const after = tabFor(path);
    if (after?.dirty) {
      showAlert(
        "Não foi possível salvar",
        "A aba continua aberta para você não perder o texto. Verifique o disco e tente novamente."
      );
      return false;
    }
  }
  closeTabState(path);
  return true;
}

/** Recarrega o disco; descarta o buffer após a escolha explícita. */
export function resolveConflictReload(path: string) {
  if (path === useAppStore.getState().currentFilePath) commitActiveTableCell();
  const store = useAppStore.getState();
  const conflict = store.conflicts[path];
  if (!conflict) return;
  if (conflict.kind === "deleted" || conflict.diskContent === null) {
    closeTabState(path, true);
    diskContent.delete(path);
    store.clearConflict(path);
    return;
  }
  reloadTab(path, conflict.diskContent);
  diskContent.set(path, conflict.diskContent);
  store.updateTab(path, { dirty: false, saveError: undefined });
  store.clearConflict(path);
  if (store.currentFilePath === path) store.setSaveStatus("saved");
  store.bumpGraphVersion();
}

/** Sobrescreve o disco com o buffer; só depois de confirmação explícita. */
export async function resolveConflictKeep(path: string): Promise<boolean> {
  commitActiveTableCell();
  const store = useAppStore.getState();
  const conflict = store.conflicts[path];
  const content = getTabContent(path);
  if (content === null || !conflict) return false;
  if (conflict.kind === "modified" && conflict.diskContent === null) {
    try {
      await go.WriteFile(path, content);
      diskContent.set(path, content);
      clearError(`save:${path}`);
      savedLinkSignatures.set(path, linkSignature(content));
      store.updateTab(path, { dirty: false, saveError: undefined });
      store.clearConflict(path);
      if (store.currentFilePath === path) store.setSaveStatus("saved");
      store.bumpGraphVersion();
      return true;
    } catch (err) {
      reportError("conflict", err, {
        title: "Não foi possível salvar",
        key: `save:${path}`,
      });
      return false;
    }
  }
  const expected = conflict.diskContent ?? "";
  try {
    const result = await go.WriteFileIfUnchanged(path, content, expected);
    if (result.deleted) {
      store.setConflict(path, { kind: "deleted", diskContent: null });
      return false;
    }
    if (result.conflict) {
      store.setConflict(path, {
        kind: "modified",
        diskContent: result.unreadable ? null : result.disk,
      });
      return false;
    }
    if (!result.written) return false;
    diskContent.set(path, content);
    clearError(`save:${path}`);
    savedLinkSignatures.set(path, linkSignature(content));
    store.updateTab(path, { dirty: false, saveError: undefined });
    store.clearConflict(path);
    if (store.currentFilePath === path) store.setSaveStatus("saved");
    store.bumpGraphVersion();
    return true;
  } catch (err) {
    reportError("conflict", err, {
      title: "Não foi possível salvar",
      key: `save:${path}`,
    });
    return false;
  }
}

/** Fechar a janela salva todas as abas; se alguma falhar, não sai. */
export function initCloseGuard() {
  EventsOn("before-close", saveAndClose);
}

async function saveAndClose() {
  if (closeInFlight) return;
  closeInFlight = true;
  try {
    if (await saveBeforeClose()) {
      await go.ConfirmClose();
      return;
    }
    await go.AbortClose();
    const failed = useAppStore
      .getState()
      .tabs.filter((tab) => tab.dirty)
      .map((tab) => tab.name)
      .join(", ");
    showAlert(
      "Não foi possível salvar",
      failed
        ? `As abas continuam abertas para você não perder o texto: ${failed}.`
        : "A janela continua aberta para você não perder o texto."
    );
  } catch (err) {
    try {
      await go.AbortClose();
    } catch {
      // sem muito a fazer aqui além de manter a janela aberta
    }
    logError("close", err);
    showAlert("Não foi possível fechar", String(err));
  } finally {
    closeInFlight = false;
  }
}

export function initAutosaveStatus() {
  useAppStore.getState().setSaveStatus("hidden");
}
