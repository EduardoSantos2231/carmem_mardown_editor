import { useAppStore } from "@/store/useAppStore";
import * as go from "@/lib/api";
import { EventsOn } from "@/lib/api";
import { showAlert } from "@/components/ui/Modal";
import { commitActiveTableCell } from "@/lib/cm-table";

const AUTOSAVE_DELAY = 2000;
let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
/** Serializa as escritas: nunca dois WriteFile do mesmo arquivo em paralelo. */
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

async function performSave() {
  const store = useAppStore.getState();
  const path = store.currentFilePath;
  if (!path) return;

  const content = store.editor?.state.doc.toString() || "";
  const signature = linkSignature(content);
  const linksChanged = savedLinkSignatures.get(path) !== signature;

  store.setIsSaving(true);
  store.setSaveStatus("saving");
  // Limpo já: o que for digitado durante a escrita re-suja e agenda outro save.
  store.setHasUnsavedChanges(false);

  try {
    await go.WriteFile(path, content);
    savedLinkSignatures.set(path, signature);
    // só recarrega grafo/backlinks quando a estrutura de links mudou
    if (linksChanged) {
      useAppStore.getState().bumpGraphVersion();
    }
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
  closeInFlight = false;
  savedLinkSignatures.clear();
}

/** Salva o que estiver pendente e confirma se o disco aceitou. */
export async function saveBeforeClose(): Promise<boolean> {
  commitActiveTableCell();
  await saveNow();
  return !useAppStore.getState().hasUnsavedChanges;
}

/** Fechar a janela salva o pendente; se o save falhar, não sai. */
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
      showAlert(
        "Não foi possível salvar",
        "A janela continua aberta para você não perder o texto. Verifique o disco e tente novamente."
      );
    } catch (err) {
      // Se o próprio handshake falhar, libera a janela para tentar de novo.
      try {
        await go.AbortClose();
      } catch {
        // sem muito a fazer aqui além de manter a janela aberta
      }
      showAlert("Não foi possível fechar", String(err));
    } finally {
      closeInFlight = false;
    }
  });
}

export function initAutosaveStatus() {
  useAppStore.getState().setSaveStatus("hidden");
}
