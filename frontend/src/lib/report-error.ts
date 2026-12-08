import * as go from "@/lib/api";
import { useErrorStore } from "@/store/useErrorStore";

interface ReportOptions {
  title?: string;
  key?: string;
  banner?: boolean;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function write(source: string, error: unknown) {
  const message = errorMessage(error);
  console.error(`[${source}]`, error);
  try {
    void Promise.resolve(go.LogError(source, message)).catch(() => {
      // O log não pode virar uma nova fonte de erro recursivo.
    });
  } catch {
    // Um binding quebrado não pode impedir o banner.
  }
}

/** Grava o erro no log sem criar um banner. */
export function logError(source: string, error: unknown) {
  write(source, error);
}

/** Grava e mostra o erro no banner persistente. */
export function reportError(source: string, error: unknown, options: ReportOptions = {}) {
  if (options.banner !== false) {
    useErrorStore.getState().push({
      title: options.title ?? "Algo deu errado",
      message: errorMessage(error),
      key: options.key,
    });
  }
  write(source, error);
}

export function clearError(key: string) {
  useErrorStore.getState().clearKey(key);
}
