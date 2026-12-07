import { useAppStore } from "@/store/useAppStore";
import * as go from "@/lib/api";
import { EventsOn } from "@/lib/api";
import { showAlert } from "@/components/ui/Modal";
import { clearError, logError, reportError } from "@/lib/report-error";
import { commitActiveTableCell } from "@/lib/cm-table";
import { closeTabState, getTabContent } from "@/lib/editor-tabs";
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

function linkSignature(content: string): string {
  return (content.match(/\[\[[^\]]+\]\]/g) ?? []).join("\n");
}

export function rememberLinkSignature(path: string, content: string) {
  savedLinkSignatures.set(path, linkSignature(content));
}

function tabFor(path: string): TabMeta | undefined {
  return useAppStore.getState().tabs.find((tab) => tab.path === path);
}

function contentFor(path: string): string | null {
  const tabContent = getTabContent(path);
  if (tabContent !== null) return tabContent;
  const store = useAppStore.getState();
  // compatibilidade com o caminho antigo de uma nota só (testes e migração)
  return store.currentFilePath === path
    ? store.editor?.state.doc.toString() ?? ""
    : null;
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
  const content = contentFor(path);
  if (content === null) return;

  const store = useAppStore.getState();
  const tab = tabFor(path);
  const isActive = store.currentFilePath === path;
  const signature = linkSignature(content);
  const linksChanged = savedLinkSignatures.get(path) !== signature;

  if (tab) store.updateTab(path, { dirty: true, saveError: undefined });
  if (isActive) {
    store.setIsSaving(true);
    store.setSaveStatus("saving");
  }
  // legado: o caminho único ainda usa o flag global
  if (!tab) store.setHasUnsavedChanges(false);

  try {
    await go.WriteFile(path, content);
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

/** Fechar a janela salva todas as abas; se alguma falhar, não sai. */
export function initCloseGuard() {
  EventsOn("before-close", async () => {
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
  });
}

export function initAutosaveStatus() {
  useAppStore.getState().setSaveStatus("hidden");
}
