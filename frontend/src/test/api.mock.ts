import { vi } from "vitest";
import * as fake from "./api.fake";

/**
 * Fachada mockada para Vitest. Cada função é um `vi.fn` com a implementação
 * padrão do cofre falso; testes podem sobrescrever com `...Once`.
 */
export const GetConfig = vi.fn(fake.GetConfig);
export const SetTheme = vi.fn(fake.SetTheme);
export const ChooseDocumentsFolder = vi.fn(fake.ChooseDocumentsFolder);
export const SetDocumentsFolder = vi.fn(fake.SetDocumentsFolder);
export const GetFileTree = vi.fn(fake.GetFileTree);
export const CreateFile = vi.fn(fake.CreateFile);
export const CreateFolder = vi.fn(fake.CreateFolder);
export const ReadFile = vi.fn(fake.ReadFile);
export const WriteFile = vi.fn(fake.WriteFile);
export const WriteFileIfUnchanged = vi.fn(fake.WriteFileIfUnchanged);
export const Delete = vi.fn(fake.Delete);
export const Rename = vi.fn(fake.Rename);
export const MoveFile = vi.fn(fake.MoveFile);
export const FileExists = vi.fn(fake.FileExists);
export const ResolveLink = vi.fn(fake.ResolveLink);
export const CheckUpdate = vi.fn(fake.CheckUpdate);
export const GetGraphData = vi.fn(fake.GetGraphData);
export const GetGraphStats = vi.fn(fake.GetGraphStats);
export const GetNoteConnections = vi.fn(fake.GetNoteConnections);
export const GetTrash = vi.fn(fake.GetTrash);
export const RestoreFromTrash = vi.fn(fake.RestoreFromTrash);
export const GetHistory = vi.fn(fake.GetHistory);
export const ReadHistoryVersion = vi.fn(fake.ReadHistoryVersion);
export const AbortClose = vi.fn(fake.AbortClose);
export const ConfirmClose = vi.fn(fake.ConfirmClose);
export const LogError = vi.fn(fake.LogError);
export const EventsOn = vi.fn(fake.EventsOn);
export const Quit = vi.fn(fake.Quit);

const all = {
  GetConfig,
  SetTheme,
  ChooseDocumentsFolder,
  SetDocumentsFolder,
  GetFileTree,
  CreateFile,
  CreateFolder,
  ReadFile,
  WriteFile,
  WriteFileIfUnchanged,
  Delete,
  Rename,
  MoveFile,
  FileExists,
  ResolveLink,
  CheckUpdate,
  GetGraphData,
  GetGraphStats,
  GetNoteConnections,
  GetTrash,
  RestoreFromTrash,
  GetHistory,
  ReadHistoryVersion,
  AbortClose,
  ConfirmClose,
  LogError,
  EventsOn,
  Quit,
};

/** Limpa chamadas sem descartar a implementação padrão. */
export function resetApiMock() {
  for (const fn of Object.values(all)) fn.mockClear();
}
