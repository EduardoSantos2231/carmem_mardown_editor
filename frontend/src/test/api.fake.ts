import { fakeVault } from "./fakeVault";
import type { FileNode, UpdateInfo } from "@/types";
import type { GraphData, GraphStats, NoteConnections } from "@/lib/api";

/**
 * Implementação browser/E2E do backend. O Vite troca `@/lib/api` por este
 * módulo quando `VITE_E2E=1`; em produção quem responde é o Go.
 */

export const GetConfig = async () => fakeVault.getConfig();

export const SetTheme = async (theme: string) => {
  fakeVault.setTheme(theme);
};

export const ChooseDocumentsFolder = async () => fakeVault.root;

export const SetDocumentsFolder = async (_path: string) => {};

export const GetFileTree = async (): Promise<FileNode[]> => fakeVault.getFileTree();

export const CreateFile = async (name: string, parentPath: string) => {
  fakeVault.createFile(name, parentPath);
};

export const CreateFolder = async (name: string, parentPath: string) => {
  fakeVault.createFolder(name, parentPath);
};

export const ReadFile = async (path: string) => fakeVault.readFile(path);

export const WriteFile = async (path: string, content: string) => {
  fakeVault.writeFile(path, content);
};

export const WriteFileIfUnchanged = async (
  path: string,
  content: string,
  expected: string
) => {
  const current = fakeVault.files.get(path);
  if (current === undefined) {
    if (expected) {
      return {
        written: false,
        conflict: false,
        deleted: true,
        unreadable: false,
        disk: "",
      };
    }
    fakeVault.writeFile(path, content);
    return {
      written: true,
      conflict: false,
      deleted: false,
      unreadable: false,
      disk: "",
    };
  }
  if (current !== expected) {
    return {
      written: false,
      conflict: true,
      deleted: false,
      unreadable: false,
      disk: current,
    };
  }
  fakeVault.writeFile(path, content);
  return {
    written: true,
    conflict: false,
    deleted: false,
    unreadable: false,
    disk: "",
  };
};

export const Delete = async (path: string) => {
  fakeVault.deletePath(path);
};

export const Rename = async (oldPath: string, newName: string) => {
  fakeVault.rename(oldPath, newName);
  return { referencesUpdated: true, warning: "" };
};

export const MoveFile = async (oldPath: string, newParentPath: string) => {
  fakeVault.moveFile(oldPath, newParentPath);
};

export const FileExists = async (path: string) => fakeVault.fileExists(path);

export const ResolveLink = async (linkName: string, currentPath: string) =>
  fakeVault.resolveLink(linkName, currentPath);

export const CheckUpdate = async (): Promise<UpdateInfo> => ({
  hasUpdate: false,
  latest: "",
  current: "dev",
  downloadUrl: "",
  changelog: "",
});

export const GetGraphData = async (): Promise<GraphData> => fakeVault.getGraphData();

export const GetGraphStats = async (): Promise<GraphStats> =>
  fakeVault.getGraphStats();

export const GetNoteConnections = async (
  path: string
): Promise<NoteConnections> => fakeVault.getNoteConnections(path);

export const GetTrash = async () => fakeVault.getTrash();

export const RestoreFromTrash = async (id: string, name: string) =>
  fakeVault.restoreFromTrash(id, name);

export const GetHistory = async (path: string) => fakeVault.getHistory(path);

export const ReadHistoryVersion = async (path: string, id: string) =>
  fakeVault.readHistoryVersion(path, id);

export const AbortClose = async () => {
  fakeVault.abortCalls += 1;
};

export const ConfirmClose = async () => {
  fakeVault.quitCalls += 1;
};

export const LogError = async (_source: string, _message: string) => {};

export const EventsOn = (
  eventName: string,
  callback: (...args: unknown[]) => void
) => fakeVault.eventsOn(eventName, callback);

export const Quit = () => {
  fakeVault.quitCalls += 1;
};

declare global {
  interface Window {
    __carmemTest?: {
      vault: typeof fakeVault;
      reset: (seed?: Record<string, string>) => void;
    };
  }
}

if (typeof window !== "undefined") {
  window.__carmemTest = {
    vault: fakeVault,
    reset: (seed) => fakeVault.reset(seed),
  };
}
