import { useAppStore } from "@/store/useAppStore";
import * as go from "@/lib/api";
import { EventsOn, Quit } from "@/lib/api";

const AUTOSAVE_DELAY = 2000;
let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
/** Serializa as escritas: nunca dois WriteFile do mesmo arquivo em paralelo. */
let chain: Promise<void> = Promise.resolve();

async function performSave() {
  const store = useAppStore.getState();
  const path = store.currentFilePath;
  if (!path) return;

  const content = store.editor?.state.doc.toString() || "";

  store.setIsSaving(true);
  store.setSaveStatus("saving");
  // Limpo já: o que for digitado durante a escrita re-suja e agenda outro save.
  store.setHasUnsavedChanges(false);

  try {
    await go.WriteFile(path, content);
    // conteúdo salvo pode ter mudado links: o grafo precisa saber
    useAppStore.getState().bumpGraphVersion();
    if (!useAppStore.getState().hasUnsavedChanges) {
      useAppStore.getState().setSaveStatus("saved");
    }
  } catch (err) {
    console.error("Error saving file:", err);
    const s = useAppStore.getState();
    s.setHasUnsavedChanges(true);
    s.setSaveStatus("unsaved");
  } finally {
    useAppStore.getState().setIsSaving(false);
  }
}

function enqueueSave(): Promise<void> {
  chain = chain.then(performSave, performSave);
  return chain;
}

function debouncedSave() {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    autosaveTimer = null;
    void enqueueSave();
  }, AUTOSAVE_DELAY);
}

export function markUnsaved() {
  const store = useAppStore.getState();
  if (!store.currentFilePath) return;
  store.setHasUnsavedChanges(true);
  store.setSaveStatus("unsaved");
  debouncedSave();
}

/** Grava agora e resolve quando o disco estiver em dia. */
export function saveNow(): Promise<void> {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
  if (!useAppStore.getState().hasUnsavedChanges) return chain;
  return enqueueSave();
}

/** Salva e confirma: false quando o disco recusou (sem perder o buffer). */
export async function ensureSaved(): Promise<boolean> {
  await saveNow();
  return !useAppStore.getState().hasUnsavedChanges;
}

/** Cancela o save pendente e espera o que já está em voo. */
export function cancelPendingSave(): Promise<void> {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
  return chain;
}

export function clearAutosaveStatus() {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
  useAppStore.getState().setHasUnsavedChanges(false);
  useAppStore.getState().setIsSaving(false);
  useAppStore.getState().setSaveStatus("hidden");
}

/** Só para testes: zera timer e cadeia de escrita entre casos. */
export function resetAutosaveForTests() {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
  chain = Promise.resolve();
}

export function initAutosaveStatus() {
  useAppStore.getState().setSaveStatus("hidden");
}

/** Fechar a janela salva o que estiver pendente antes de sair. */
export function initCloseGuard() {
  EventsOn("before-close", async () => {
    await saveNow();
    Quit();
  });
}
