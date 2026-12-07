import * as go from "@/lib/api";
import { useErrorStore } from "@/store/useErrorStore";

interface ReportOptions {
  title?: string;
  key?: string;
  banner?: boolean;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function write(source: string, error: unknown) {
  const message = errorMessage(error);
  console.error(`[${source}]`, error);
  void go.LogError(source, message).catch(() => {
    // O log não pode virar uma nova fonte de erro recursivo.
  });
}

/** Grava o erro no log sem criar um banner. */
export function logError(source: string, error: unknown) {
  write(source, error);
}

/** Grava e mostra o erro no banner persistente. */
export function reportError(source: string, error: unknown, options: ReportOptions = {}) {
  write(source, error);
  if (options.banner === false) return;
  useErrorStore.getState().push({
    source,
    title: options.title ?? "Algo deu errado",
    message: errorMessage(error),
    key: options.key,
  });
}

export function clearError(key: string) {
  useErrorStore.getState().clearKey(key);
}
