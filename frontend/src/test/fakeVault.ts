import type { FileNode } from "@/types";
import type {
  GraphData,
  GraphNode,
  HistoryVersion,
  RestoreResult,
  TrashItem,
} from "@/lib/api";

const ROOT = "/vault";

const DEFAULT_SEED: Record<string, string> = {
  [`${ROOT}/Bem-vindo.md`]: [
    "# Bem-vindo",
    "",
    "Esta é a sua primeira nota. Veja [[Projetos]].",
    "",
    "- [ ] Editar uma nota",
    "- [x] Abrir o Carmem",
    "",
  ].join("\n"),
  [`${ROOT}/Projetos.md`]: [
    "# Projetos",
    "",
    "Ideias para o Carmem.",
    "",
    "| Etapa | Status |",
    "| --- | --- |",
    "| Testes | em andamento |",
    "",
    "Volte para [[Bem-vindo]].",
    "",
  ].join("\n"),
};

export interface FakeWrite {
  path: string;
  content: string;
}

interface FakeTrashEntry {
  item: TrashItem;
  originalPath: string;
  content?: string;
  dirs?: string[];
  files?: Map<string, string>;
}

interface FakeHistoryEntry {
  version: HistoryVersion;
  content: string;
}

function join(parent: string, name: string) {
  return `${parent.replace(/\/+$/, "")}/${name.replace(/^\/+/, "")}`;
}

function base(path: string) {
  return path.split("/").pop() || path;
}

function parentOf(path: string) {
  const parts = path.split("/");
  parts.pop();
  return parts.join("/") || ROOT;
}

/**
 * Backend falso em memória.
 *
 * Não tenta replicar o Go inteiro: replica o contrato que a UI usa, com erros
 * injetáveis para os cenários de save/conflito.
 */
export class FakeVault {
  readonly root = ROOT;
  theme = "dark";
  files = new Map<string, string>();
  dirs = new Set<string>([ROOT]);
  writes: FakeWrite[] = [];
  reads: string[] = [];
  treeReads = 0;
  quitCalls = 0;
  abortCalls = 0;
  trash: TrashItem[] = [];
  history = new Map<string, FakeHistoryEntry[]>();
  private trashStore = new Map<string, FakeTrashEntry>();
  private trashCounter = 0;
  private historyCounter = 0;

  failWriteError: Error | null = null;
  failReadError: Error | null = null;
  failDeleteError: Error | null = null;
  failRenameError: Error | null = null;
  failTreeError: Error | null = null;
  failGraphError: Error | null = null;
  failTrashError: Error | null = null;
  failHistoryError: Error | null = null;

  private events = new Map<
    string,
    Set<(...args: unknown[]) => void | Promise<void>>
  >();

  reset(seed: Record<string, string> = DEFAULT_SEED) {
    this.theme = "dark";
    this.files = new Map(Object.entries(seed));
    this.dirs = new Set([ROOT]);
    this.writes = [];
    this.reads = [];
    this.treeReads = 0;
    this.quitCalls = 0;
    this.abortCalls = 0;
    this.trash = [];
    this.history = new Map();
    this.trashStore = new Map();
    this.trashCounter = 0;
    this.historyCounter = 0;
    this.failWriteError = null;
    this.failReadError = null;
    this.failDeleteError = null;
    this.failRenameError = null;
    this.failTreeError = null;
    this.failGraphError = null;
    this.failTrashError = null;
    this.failHistoryError = null;
    this.events.clear();
    for (const path of this.files.keys()) this.ensureParents(path);
  }

  seed(seed: Record<string, string>) {
    this.reset(seed);
  }

  getConfig() {
    return { theme: this.theme, documents: this.root };
  }

  setTheme(theme: string) {
    this.theme = theme;
  }

  getFileTree(): FileNode[] {
    this.treeReads += 1;
    if (this.failTreeError) throw this.failTreeError;
    return this.childrenOf(ROOT);
  }

  private ensureParents(path: string) {
    let dir = parentOf(path);
    while (dir.startsWith(ROOT) && dir !== ROOT) {
      this.dirs.add(dir);
      dir = parentOf(dir);
    }
  }

  private childrenOf(parent: string): FileNode[] {
    const nodes: FileNode[] = [];

    for (const dir of this.dirs) {
      if (dir === parent || parentOf(dir) !== parent) continue;
      nodes.push({
        name: base(dir),
        path: dir,
        isDir: true,
        children: this.childrenOf(dir),
      });
    }

    for (const path of this.files.keys()) {
      if (parentOf(path) !== parent) continue;
      nodes.push({ name: base(path), path, isDir: false });
    }

    return nodes.sort((a, b) =>
      a.isDir === b.isDir
        ? a.name.localeCompare(b.name)
        : a.isDir
          ? -1
          : 1
    );
  }

  createFile(name: string, parentPath: string) {
    const parent = parentPath || this.root;
    const path = join(parent, name);
    if (this.files.has(path) || this.dirs.has(path)) {
      throw new Error("já existe um arquivo com esse nome");
    }
    this.files.set(path, "");
    this.ensureParents(path);
  }

  createFolder(name: string, parentPath: string) {
    const parent = parentPath || this.root;
    const path = join(parent, name);
    if (this.files.has(path) || this.dirs.has(path)) {
      throw new Error("já existe uma pasta com esse nome");
    }
    this.dirs.add(path);
    this.ensureParents(path);
  }

  readFile(path: string) {
    this.reads.push(path);
    if (this.failReadError) throw this.failReadError;
    const content = this.files.get(path);
    if (content === undefined) throw new Error("arquivo não encontrado");
    return content;
  }

  writeFile(path: string, content: string) {
    if (this.failWriteError) throw this.failWriteError;
    this.files.set(path, content);
    this.ensureParents(path);
    this.writes.push({ path, content });
    this.recordHistory(path, content);
  }

  deletePath(path: string) {
    if (this.failDeleteError) throw this.failDeleteError;

    if (this.files.has(path)) {
      const content = this.files.get(path) ?? "";
      this.files.delete(path);
      this.addTrash(path, false, content);
      return;
    }
    if (!this.dirs.has(path)) throw new Error("arquivo não encontrado");

    const dirs = [...this.dirs].filter(
      (dir) => dir === path || dir.startsWith(path + "/")
    );
    const files = new Map(
      [...this.files.entries()].filter(([file]) => file.startsWith(path + "/"))
    );
    for (const dir of dirs) this.dirs.delete(dir);
    for (const file of files.keys()) this.files.delete(file);
    this.addTrash(path, true, undefined, dirs, files);
  }

  private addTrash(
    path: string,
    isDir: boolean,
    content?: string,
    dirs?: string[],
    files?: Map<string, string>
  ) {
    const item: TrashItem = {
      id: `trash-${++this.trashCounter}`,
      name: base(path),
      path: this.relativePath(path),
      isDir,
      deletedAt: new Date().toISOString(),
    };
    this.trash = [item, ...this.trash];
    this.trashStore.set(item.id, {
      item,
      originalPath: path,
      content,
      dirs,
      files,
    });
  }

  getTrash() {
    if (this.failTrashError) throw this.failTrashError;
    return this.trash.map((item) => ({ ...item }));
  }

  restoreFromTrash(id: string, name: string): RestoreResult {
    if (this.failTrashError) throw this.failTrashError;
    const entry = this.trashStore.get(id);
    if (!entry) throw new Error("item da lixeira não encontrado");

    const target = join(parentOf(entry.originalPath), name || entry.item.name);
    if (this.files.has(target) || this.dirs.has(target)) {
      return { restored: false, conflict: true, path: target };
    }
    this.ensureParents(target);

    if (entry.item.isDir) {
      for (const dir of entry.dirs ?? []) {
        this.dirs.add(
          dir === entry.originalPath
            ? target
            : target + dir.slice(entry.originalPath.length)
        );
      }
      for (const [file, content] of entry.files ?? []) {
        this.files.set(
          target + file.slice(entry.originalPath.length),
          content
        );
      }
    } else {
      this.files.set(target, entry.content ?? "");
    }

    this.trash = this.trash.filter((item) => item.id !== id);
    this.trashStore.delete(id);
    return { restored: true, conflict: false, path: target };
  }

  getHistory(path: string): HistoryVersion[] {
    if (this.failHistoryError) throw this.failHistoryError;
    return (this.history.get(path) ?? []).map((entry) => ({
      ...entry.version,
    }));
  }

  readHistoryVersion(path: string, id: string): string {
    if (this.failHistoryError) throw this.failHistoryError;
    const entry = (this.history.get(path) ?? []).find(
      (item) => item.version.id === id
    );
    if (!entry) throw new Error("versão não encontrada");
    return entry.content;
  }

  private recordHistory(path: string, content: string) {
    if (!path.toLowerCase().endsWith(".md")) return;
    const list = this.history.get(path) ?? [];
    if (list[0]?.content === content) return;
    const version: HistoryVersion = {
      id: `history-${++this.historyCounter}`,
      savedAt: new Date().toISOString(),
      size: new TextEncoder().encode(content).length,
    };
    this.history.set(path, [{ version, content }, ...list].slice(0, 50));
  }

  private relativePath(path: string) {
    return path.startsWith(ROOT + "/") ? path.slice(ROOT.length + 1) : path;
  }

  rename(oldPath: string, newName: string) {
    if (this.failRenameError) throw this.failRenameError;
    const newPath = join(parentOf(oldPath), newName);
    if (this.files.has(newPath) || this.dirs.has(newPath)) {
      throw new Error("já existe um item com esse nome");
    }

    if (this.files.has(oldPath)) {
      const content = this.files.get(oldPath) ?? "";
      this.files.delete(oldPath);
      this.files.set(newPath, content);
      return;
    }

    if (this.dirs.has(oldPath)) {
      this.dirs.delete(oldPath);
      this.dirs.add(newPath);
      for (const key of [...this.dirs]) {
        if (key.startsWith(oldPath + "/")) {
          this.dirs.delete(key);
          this.dirs.add(newPath + key.slice(oldPath.length));
        }
      }
      for (const [key, content] of [...this.files.entries()]) {
        if (key.startsWith(oldPath + "/")) {
          this.files.delete(key);
          this.files.set(newPath + key.slice(oldPath.length), content);
        }
      }
      return;
    }

    throw new Error("arquivo não encontrado");
  }

  moveFile(oldPath: string, newParentPath: string) {
    const newPath = join(newParentPath || this.root, base(oldPath));
    if (this.files.has(newPath) || this.dirs.has(newPath)) {
      throw new Error("já existe um item com esse nome no destino");
    }

    if (this.files.has(oldPath)) {
      const content = this.files.get(oldPath) ?? "";
      this.files.delete(oldPath);
      this.files.set(newPath, content);
      this.ensureParents(newPath);
      return;
    }

    if (this.dirs.has(oldPath)) {
      this.dirs.delete(oldPath);
      this.dirs.add(newPath);
      this.ensureParents(newPath);
      for (const key of [...this.dirs]) {
        if (key.startsWith(oldPath + "/")) {
          this.dirs.delete(key);
          this.dirs.add(newPath + key.slice(oldPath.length));
        }
      }
      for (const [key, content] of [...this.files.entries()]) {
        if (key.startsWith(oldPath + "/")) {
          this.files.delete(key);
          this.files.set(newPath + key.slice(oldPath.length), content);
        }
      }
      return;
    }

    throw new Error("arquivo não encontrado");
  }

  fileExists(path: string) {
    return this.files.has(path) || this.dirs.has(path);
  }

  resolveLink(linkName: string, currentPath: string) {
    let name = linkName.split("|")[0].split("#")[0].trim();
    if (!name) return "";
    if (!name.endsWith(".md")) name += ".md";

    const nearby = join(parentOf(currentPath || join(this.root, "x.md")), name);
    if (this.files.has(nearby)) return nearby;
    if (this.files.has(join(this.root, name))) return join(this.root, name);

    const lower = name.toLowerCase();
    for (const path of this.files.keys()) {
      if (base(path).toLowerCase() === lower) return path;
    }
    return "";
  }

  getGraphData(): GraphData {
    if (this.failGraphError) throw this.failGraphError;
    const nodes = [...this.files.keys()].map((path) => ({
      id: path,
      name: base(path).replace(/\.md$/i, ""),
      path,
      linkCount: 0,
      inbound: 0,
      outbound: 0,
    }));
    const edges = new Map<string, { source: string; target: string; count: number }>();
    const inbound = new Map<string, Set<string>>();
    const outbound = new Map<string, Set<string>>();

    for (const [path, content] of this.files) {
      for (const match of content.matchAll(/\[\[([^\]]+)\]\]/g)) {
        const target = this.resolveLink(match[1], path);
        if (!target || target === path) continue;
        const key = `${path}\u0000${target}`;
        const edge = edges.get(key);
        if (edge) edge.count += 1;
        else edges.set(key, { source: path, target, count: 1 });

        const inSet = inbound.get(target) ?? new Set<string>();
        inSet.add(path);
        inbound.set(target, inSet);
        const outSet = outbound.get(path) ?? new Set<string>();
        outSet.add(target);
        outbound.set(path, outSet);
      }
    }

    for (const node of nodes) {
      node.inbound = inbound.get(node.path)?.size ?? 0;
      node.outbound = outbound.get(node.path)?.size ?? 0;
      node.linkCount = node.inbound + node.outbound;
    }

    return {
      nodes,
      edges: [...edges.values()].sort((a, b) =>
        a.source === b.source
          ? a.target.localeCompare(b.target)
          : a.source.localeCompare(b.source)
      ),
      totalNodes: nodes.length,
      totalEdges: edges.size,
      truncated: false,
    };
  }

  getGraphStats() {
    const graph = this.getGraphData();
    return {
      notes: this.files.size,
      edges: graph.edges.length,
      unresolved: 0,
    };
  }

  getNoteConnections(path: string) {
    const graph = this.getGraphData();
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    const backlinks = graph.edges
      .filter((edge) => edge.target === path)
      .map((edge) => byId.get(edge.source))
      .filter((node): node is GraphNode => Boolean(node));
    const outbound = graph.edges
      .filter((edge) => edge.source === path)
      .map((edge) => byId.get(edge.target))
      .filter((node): node is GraphNode => Boolean(node));
    return {
      backlinks,
      outbound,
      inbound: backlinks.length,
      outboundCount: outbound.length,
    };
  }

  eventsOn(eventName: string, callback: (...args: unknown[]) => void | Promise<void>) {
    const set = this.events.get(eventName) ?? new Set();
    set.add(callback);
    this.events.set(eventName, set);
    return () => set.delete(callback);
  }

  emit(eventName: string, ...args: unknown[]) {
    for (const callback of this.events.get(eventName) ?? []) void callback(...args);
  }

  externalEdit(path: string, content: string) {
    this.files.set(path, content);
    this.emit("file-changed", path);
  }

  getWritesFor(path: string) {
    return this.writes.filter((write) => write.path === path);
  }
}

export const fakeVault = new FakeVault();
fakeVault.reset();
