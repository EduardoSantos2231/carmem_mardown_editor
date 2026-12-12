import * as go from "../../wailsjs/go/main/App";
import {
  EventsOn as wailsEventsOn,
  Quit as wailsQuit,
} from "../../wailsjs/runtime/runtime";
import type { FileNode, UpdateInfo } from "@/types";

/**
 * Única porta de entrada para o backend Go.
 *
 * Componentes não importam `wailsjs` diretamente: assim os testes trocam esta
 * fachada por um cofre falso e o app real continua usando os bindings.
 */

export interface GraphNode {
  id: string;
  name: string;
  path: string;
  linkCount: number;
  inbound?: number;
  outbound?: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  count?: number;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  totalNodes?: number;
  totalEdges?: number;
  truncated?: boolean;
}

export interface GraphStats {
  notes: number;
  edges: number;
  unresolved: number;
}

export interface NoteConnections {
  backlinks: GraphNode[];
  outbound: GraphNode[];
  inbound: number;
  outboundCount: number;
}

export const GetConfig = go.GetConfig;
export const SetTheme = go.SetTheme;
export const ChooseDocumentsFolder = go.ChooseDocumentsFolder;
export const SetDocumentsFolder = go.SetDocumentsFolder;
export const GetFileTree = go.GetFileTree as () => Promise<FileNode[]>;
export const CreateFile = go.CreateFile;
export const CreateFolder = go.CreateFolder;
export const ReadFile = go.ReadFile;
export const WriteFile = go.WriteFile;
export const WriteFileIfUnchanged = go.WriteFileIfUnchanged;
export const Delete = go.Delete;
export const Rename = go.Rename;
export const MoveFile = go.MoveFile;
export const FileExists = go.FileExists;
export const ResolveLink = go.ResolveLink;
export const CheckUpdate = go.CheckUpdate as () => Promise<UpdateInfo>;
export const GetGraphData = go.GetGraphData as () => Promise<GraphData>;
export const GetGraphStats = go.GetGraphStats as () => Promise<GraphStats>;
export const GetNoteConnections = go.GetNoteConnections as (
  path: string
) => Promise<NoteConnections>;
export const AbortClose = go.AbortClose;
export const ConfirmClose = go.ConfirmClose;
export const LogError = go.LogError;

export const EventsOn = wailsEventsOn as (
  eventName: string,
  callback: (...args: unknown[]) => void | Promise<void>
) => () => void;

export const Quit = wailsQuit;
