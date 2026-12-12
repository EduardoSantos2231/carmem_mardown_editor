import { useEffect, useState } from "react";
import Icon from "@/components/ui/Icon";
import Menu, { MenuItem, MenuSeparator } from "@/components/ui/Menu";
import { useAppStore } from "@/store/useAppStore";
import { showModal, showConfirm, showAlert } from "@/components/ui/Modal";
import * as go from "@/lib/api";
import type { FileNode } from "@/types";
import { noteFileName } from "@/lib/note-name";
import { clearError, logError, reportError } from "@/lib/report-error";
import { clearAutosaveStatus, ensureSaved, cancelTabSavesUnder, markTabDirty, rememberDiskContent, rememberLinkSignature } from "@/hooks/useAutosave";
import RecoveryDialog, { type RecoveryTarget } from "@/components/RecoveryDialog";
import {
  closeAllTabs,
  closeTabsUnder,
  getTabContent,
  getTabPaths,
  openTab,
  reloadTab,
  renameTabsUnder,
  tabExists,
} from "@/lib/editor-tabs";

const SIDEBAR_STORAGE_KEY = "carmem-sidebar-visible";

declare global {
  interface Window {
    draggedItemPath?: string | null;
  }
}

export function initSidebar() {
  const visible = localStorage.getItem(SIDEBAR_STORAGE_KEY) !== "false";
  useAppStore.getState().setSidebarVisible(visible);
}

export default function Sidebar() {
  const visible = useAppStore((s) => s.sidebarVisible);
  const [menu, setMenu] = useState<{ x: number; y: number; align: "start" | "end"; node: FileNode } | null>(null);
  const [rootMenu, setRootMenu] = useState<{ x: number; y: number } | null>(null);
  const [recovery, setRecovery] = useState<RecoveryTarget | null>(null);

  // Esc limpa a seleção, a menos que exista um modal/paleta por cima
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector(".modal-scrim, .pal-scrim")) return;
      useAppStore.getState().setSelectedPath(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const toggle = () => {
    const next = !visible;
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    useAppStore.getState().setSidebarVisible(next);
  };

  return (
    <aside id="sidebar" className="side" data-collapsed={String(!visible)}>
      <div className="side-h">
        <span className="brand">
          <Icon name="gem" size={18} />
          Carmem
        </span>
        <button
          className="ib side-toggle"
          onClick={toggle}
          title={visible ? "Recolher barra lateral" : "Expandir barra lateral"}
          aria-label={visible ? "Recolher barra lateral" : "Expandir barra lateral"}
        >
          <Icon name="panel-left" size={18} />
        </button>
      </div>

      <button className="side-search" onClick={() => useAppStore.getState().setPaletteOpen(true)}>
        <Icon name="search" size={14} />
        <span>Buscar notas…</span>
        <kbd>Ctrl K</kbd>
      </button>

      <FileTree
        onMenu={(pos, node) => setMenu({ ...pos, node })}
        onRootMenu={(pos) => setRootMenu(pos)}
      />

      <div className="side-foot">
        <button className="ghost-btn" onClick={() => createNote(null)}>
          <Icon name="plus" size={16} />
          Nova nota
        </button>
        <button className="ib" title="Nova pasta" aria-label="Nova pasta" onClick={() => createFolderIn(null)}>
          <Icon name="folder-plus" />
        </button>
        <button className="ib" title="Lixeira" aria-label="Lixeira" onClick={() => setRecovery({ kind: "trash" })}>
          <Icon name="trash-2" />
        </button>
      </div>

      {rootMenu && (
        <Menu x={rootMenu.x} y={rootMenu.y} onClose={() => setRootMenu(null)}>
          <MenuItem
            label="Nova nota"
            icon={<Icon name="file-plus" />}
            onClick={() => {
              setRootMenu(null);
              createNote(null);
            }}
          />
          <MenuItem
            label="Nova pasta"
            icon={<Icon name="folder-plus" />}
            onClick={() => {
              setRootMenu(null);
              createFolderIn(null);
            }}
          />
          <MenuSeparator />
          <MenuItem
            label="Abrir cofre…"
            icon={<Icon name="folder" />}
            onClick={() => {
              setRootMenu(null);
              void chooseVault();
            }}
          />
          <MenuSeparator />
          <MenuItem
            label="Lixeira"
            icon={<Icon name="trash-2" />}
            onClick={() => {
              setRootMenu(null);
              setRecovery({ kind: "trash" });
            }}
          />
        </Menu>
      )}

      {menu && (
        <ItemMenu
          x={menu.x}
          y={menu.y}
          align={menu.align}
          node={menu.node}
          onClose={() => setMenu(null)}
          onHistory={() =>
            setRecovery({
              kind: "history",
              path: menu.node.path,
              name: menu.node.name,
            })
          }
        />
      )}

      {recovery && (
        <RecoveryDialog
          target={recovery}
          onClose={() => setRecovery(null)}
          onRestored={async (path) => {
            await loadFileTree();
            if (path) await openPath(path);
          }}
          onRestoreVersion={restoreVersion}
        />
      )}
    </aside>
  );
}

/* ── actions ─────────────────────────────────────────────────── */

const docRoot = () => useAppStore.getState().config?.documents || "";

function parentOf(path: string) {
  const parts = path.split("/");
  parts.pop();
  return parts.join("/") || docRoot();
}

function relativeHint(path: string) {
  const root = docRoot();
  if (path === root) return "/";
  return path.startsWith(root + "/") ? path.slice(root.length + 1) : path;
}

/** Renomear/mover atualiza o caminho aberto em vez de fechar o editor. */
function remapPaths(oldPath: string, newPath: string) {
  const store = useAppStore.getState();
  renameTabsUnder(oldPath, newPath);

  const map = (p: string | null) =>
    !p
      ? p
      : p === oldPath
        ? newPath
        : p.startsWith(oldPath + "/")
          ? newPath + p.slice(oldPath.length)
          : p;

  const sel = store.selectedPath;
  const nextSel = map(sel);
  if (sel && nextSel && nextSel !== sel) store.setSelectedPath(nextSel);
}

function resetEditorIf(path: string) {
  closeTabsUnder(path);
}

export async function chooseVault() {
  if (!(await ensureSaved())) {
    showAlert(
      "Não foi possível salvar",
      "A nota atual tem alterações que não foram gravadas. O cofre não foi trocado."
    );
    return;
  }
  try {
    const path = await go.ChooseDocumentsFolder();
    if (!path) return;
    await go.SetDocumentsFolder(path);
    const config = await go.GetConfig();
    const store = useAppStore.getState();
    store.setConfig({
      theme: config.theme as "dark" | "light",
      documents: config.documents,
    });
    closeAllTabs();
    store.clearCurrentFile();
    store.setEditorLocked(true);
    store.setSelectedPath(null);
    store.setShowGraph(false);
    clearAutosaveStatus();
    await loadFileTree();
    store.bumpGraphVersion();
  } catch (err) {
    logError("vault", err);
    showAlert("Não foi possível abrir o cofre", String(err));
  }
}

function createNote(parent: FileNode | null) {
  const target = parent ? parent.path : selectionParent();
  showModal(
    "Nova nota",
    "nome-da-nota.md",
    async (name) => {
      try {
        const fileName = noteFileName(name);
        await go.CreateFile(fileName, target);
        await loadFileTree();
        const path = target ? `${target}/${fileName}` : fileName;
        await openNode({ name: fileName, path, isDir: false });
      } catch (err) {
        logError("create-note", err);
        showAlert("Não foi possível criar a nota", String(err));
      }
    },
    undefined,
    relativeHint(target)
  );
}

function createFolderIn(parent: FileNode | null) {
  const target = parent ? parent.path : selectionParent();
  showModal(
    "Nova pasta",
    "nome da pasta",
    async (name) => {
      try {
        await go.CreateFolder(name, target);
        await loadFileTree();
      } catch (err) {
        logError("create-folder", err);
        showAlert("Não foi possível criar a pasta", String(err));
      }
    },
    undefined,
    relativeHint(target)
  );
}

function selectionParent() {
  // Só pasta selecionada define o destino; nota ou nada cai na raiz.
  const selected = useAppStore.getState().selectedPath;
  if (!selected) return docRoot();
  const el = document.querySelector(`[data-path="${selected}"]`);
  return el?.getAttribute("data-is-dir") === "true" ? selected : docRoot();
}

function renameNode(node: FileNode) {
  showModal(
    "Renomear",
    node.name,
    async (name) => {
      const nextName = node.isDir ? name : noteFileName(name);
      if (nextName === node.name) return;
      try {
        if (!(await ensureSaved())) {
          showAlert("Não foi possível salvar", "A nota atual tem alterações que não foram gravadas. Nada foi renomeado.");
          return;
        }
        const result = await go.Rename(node.path, nextName);
        remapPaths(node.path, `${parentOf(node.path)}/${nextName}`);
        await reloadOpenTabsFromDisk();
        await loadFileTree();
        if (!result.referencesUpdated) {
          showAlert(
            "Nota renomeada, referências incompletas",
            result.warning ||
              "O arquivo foi renomeado, mas algumas referências não puderam ser atualizadas."
          );
        }
      } catch (err) {
        logError("rename", err);
        showAlert("Não foi possível renomear", String(err));
      }
    },
    node.name
  );
}

async function duplicateNode(node: FileNode) {
  if (node.isDir) return;
  try {
    const content = await go.ReadFile(node.path);
    const base = node.name.replace(/\.md$/i, "");
    let target = `${parentOf(node.path)}/${base} (cópia).md`;
    let i = 2;
    while (await go.FileExists(target)) {
      target = `${parentOf(node.path)}/${base} (cópia ${i++}).md`;
    }
    await go.WriteFile(target, content);
    await loadFileTree();
  } catch (err) {
    logError("duplicate", err);
    showAlert("Não foi possível duplicar a nota", String(err));
  }
}

function deleteNode(node: FileNode) {
  showConfirm(
    "Confirmar exclusão",
    `Tem certeza que deseja excluir "${node.name}"?`,
    async () => {
      try {
        await cancelTabSavesUnder(node.path);
        await go.Delete(node.path);
        resetEditorIf(node.path);
        if (!useAppStore.getState().currentFilePath) {
          useAppStore.getState().setSelectedPath(null);
        }
        await loadFileTree();
      } catch (err) {
        logError("delete", err);
        showAlert("Não foi possível excluir", String(err));
      }
    },
    null,
    true
  );
}

function ItemMenu({ x, y, align, node, onClose, onHistory }: { x: number; y: number; align: "start" | "end"; node: FileNode; onClose: () => void; onHistory: () => void }) {
  const run = (fn: () => void | Promise<void>) => () => {
    onClose();
    void fn();
  };

  return (
    <Menu x={x} y={y} align={align} onClose={onClose}>
      {node.isDir ? (
        <>
          <MenuItem label="Nova nota" icon={<Icon name="file-plus" />} onClick={run(() => createNote(node))} />
          <MenuItem label="Nova pasta" icon={<Icon name="folder-plus" />} onClick={run(() => createFolderIn(node))} />
          <MenuSeparator />
        </>
      ) : (
        <>
          <MenuItem label="Abrir" icon={<Icon name="file-text" />} onClick={run(() => openNode(node))} />
          <MenuItem label="Duplicar" icon={<Icon name="file" />} onClick={run(() => duplicateNode(node))} />
          <MenuItem label="Histórico" icon={<Icon name="file-text" />} onClick={run(onHistory)} />
          <MenuSeparator />
        </>
      )}
      <MenuItem label="Renomear" icon={<Icon name="edit-3" />} onClick={run(() => renameNode(node))} />
      <MenuItem label="Mover para…" icon={<Icon name="folder" />} soon />
      <MenuItem label="Copiar link" icon={<Icon name="link" />} soon />
      <MenuSeparator />
      <button className="del-btn" type="button" onClick={run(() => deleteNode(node))}>
        <Icon name="trash-2" />
        Excluir {node.isDir ? "pasta" : "nota"}
      </button>
    </Menu>
  );
}

/* ── tree ────────────────────────────────────────────────────── */

let lastTreeSignature: string | null = null;
let treeRequest = 0;

function treeSignature(nodes: FileNode[], out: string[] = []): string {
  for (const n of nodes) {
    out.push(n.path);
    if (n.children?.length) treeSignature(n.children, out);
  }
  return out.sort().join("\n");
}

export async function loadFileTree() {
  const request = ++treeRequest;
  try {
    const tree = await go.GetFileTree();
    if (request !== treeRequest) return;
    const store = useAppStore.getState();
    store.setFileTree(tree || []);
    clearError("tree");

    // Só recarrega o grafo quando a localização dos arquivos mudou de fato.
    // A primeira carga não bumpa: o GraphView já busca ao montar.
    const sig = treeSignature(tree || []);
    if (lastTreeSignature === null) {
      lastTreeSignature = sig;
    } else if (sig !== lastTreeSignature) {
      lastTreeSignature = sig;
      store.bumpGraphVersion();
    }
  } catch (err) {
    if (request !== treeRequest) return;
    reportError("tree", err, {
      title: "Não foi possível carregar o cofre",
      key: "tree",
    });
  }
}

/** Só para testes: a próxima carga volta a ser tratada como primeira. */
export function resetSidebarForTests() {
  lastTreeSignature = null;
  treeRequest = 0;
}

function countNotes(nodes: FileNode[]): number {
  return nodes.reduce((acc, n) => acc + (n.isDir ? countNotes(n.children || []) : 1), 0);
}

type MenuPos = { x: number; y: number; align: "start" | "end" };

function FileTree({
  onMenu,
  onRootMenu,
}: {
  onMenu: (pos: MenuPos, node: FileNode) => void;
  onRootMenu: (pos: { x: number; y: number }) => void;
}) {
  const fileTree = useAppStore((s) => s.fileTree);

  return (
    /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- clicar na área vazia desmarca; Esc já limpa a seleção */
    <div
      className="tree"
      id="file-tree"
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest(".tree-row-wrap")) return;
        e.preventDefault();
        onRootMenu({ x: e.clientX, y: e.clientY });
      }}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest(".tree-row-wrap")) return;
        useAppStore.getState().setSelectedPath(null);
      }}
    >
      <div className="sec-label">
        <span>Notas</span>
        <b>{countNotes(fileTree)}</b>
      </div>
      {fileTree.map((node) => (
        <FileTreeItem key={node.path} node={node} depth={0} onMenu={onMenu} />
      ))}
    </div>
  );
}

function FileTreeItem({
  node,
  depth,
  onMenu,
}: {
  node: FileNode;
  depth: number;
  onMenu: (pos: MenuPos, node: FileNode) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const selectedPath = useAppStore((s) => s.selectedPath);
  const isSelected = selectedPath === node.path;

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const draggedPath = window.draggedItemPath;
    if (!draggedPath || draggedPath === node.path) return;
    const draggedItem = document.querySelector(`[data-path="${draggedPath}"]`);
    if (draggedItem?.getAttribute("data-is-dir") === "true" && draggedPath.startsWith(node.path + "/")) return;
    try {
      if (!(await ensureSaved())) {
        showAlert("Não foi possível salvar", "A nota atual tem alterações que não foram gravadas. Nada foi movido.");
        return;
      }
      const name = draggedPath.split("/").pop() || "";
      await go.MoveFile(draggedPath, node.path);
      remapPaths(draggedPath, `${node.path}/${name}`);
      await reloadOpenTabsFromDisk();
      await loadFileTree();
    } catch (err) {
      logError("move", err);
      showAlert("Não foi possível mover", String(err));
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!node.isDir) return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div>
      <div className="tree-row-wrap">
        <button
          type="button"
          data-path={node.path}
          data-is-dir={node.isDir}
          className="tree-row"
          data-active={isSelected ? "true" : undefined}
          style={{ "--depth": depth } as React.CSSProperties}
          draggable
          onClick={() => {
            void handleClick(node, isSelected);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            onMenu({ x: e.clientX, y: e.clientY, align: "start" }, node);
          }}
          onDragStart={(e) => {
            window.draggedItemPath = node.path;
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", node.path);
          }}
          onDragEnd={() => {
            window.draggedItemPath = null;
          }}
          onDragOver={handleDragOver}
          onDrop={(e) => {
            void handleDrop(e);
          }}
        >
          {node.isDir ? (
            <>
              <span
                className="tree-caret"
                role="button"
                tabIndex={0}
                aria-label={expanded ? "Recolher pasta" : "Expandir pasta"}
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((v) => !v);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    setExpanded((v) => !v);
                  }
                }}
              >
                <Icon
                  name="chevron-right"
                  size={12}
                  style={{
                    transform: expanded ? "rotate(90deg)" : "none",
                    transition: "transform 160ms var(--ease-out)",
                  }}
                />
              </span>
              <span className="tree-row-ic">
                <Icon name="folder" />
              </span>
            </>
          ) : (
            <span className="tree-row-ic">
              <Icon name={node.name.endsWith(".md") ? "file-text" : "file"} />
            </span>
          )}
          <span className="tree-row-name">{node.name}</span>
          {node.isDir && <span className="tree-row-meta">{node.children?.length || 0}</span>}
        </button>
        <button
          type="button"
          className="tree-more"
          aria-label={`Ações de ${node.name}`}
          onClick={(e) => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            onMenu({ x: r.right, y: r.top, align: "end" }, node);
          }}
        >
          <Icon name="more-horizontal" size={16} />
        </button>
      </div>
      {node.isDir && expanded && node.children && (
        <div>
          {node.children.map((child) => (
            <FileTreeItem key={child.path} node={child} depth={depth + 1} onMenu={onMenu} />
          ))}
        </div>
      )}
    </div>
  );
}

async function handleClick(node: FileNode, isSelected: boolean) {
  const store = useAppStore.getState();
  if (node.isDir) {
    // clicar de novo na pasta selecionada desmarca
    store.setSelectedPath(isSelected ? null : node.path);
    return;
  }
  await openNode(node);
}

/** UpdateReferences reescreve links no disco: abas abertas podem ficar velhas. */
async function reloadOpenTabsFromDisk() {
  for (const path of getTabPaths()) {
    try {
      const disk = await go.ReadFile(path);
      if (disk !== getTabContent(path)) {
        rememberLinkSignature(path, disk);
        rememberDiskContent(path, disk);
        reloadTab(path, disk);
      }
    } catch (err) {
      // arquivo pode ter sido renomeado/movido: o remap já resolveu o caminho
      logError("reload-tab", err);
    }
  }
}

export async function openPath(path: string) {
  const name = path.split("/").pop() || "";
  await openNode({ name, path, isDir: false });
}

/** Restaurar versão entra no buffer e segue o save guarded normal. */
async function restoreVersion(path: string, name: string, content: string) {
  const disk = await go.ReadFile(path);
  if (!tabExists(path)) {
    rememberLinkSignature(path, disk);
    rememberDiskContent(path, disk);
    openTab(path, name, content);
  } else {
    reloadTab(path, content);
  }
  markTabDirty(path);
}

export async function openNode(node: FileNode) {
  if (node.isDir || !node.name.endsWith(".md")) return;
  try {
    const store = useAppStore.getState();
    store.setSelectedPath(node.path);
    store.setShowGraph(false);

    if (!tabExists(node.path)) {
      const content = await go.ReadFile(node.path);
      rememberLinkSignature(node.path, content);
      rememberDiskContent(node.path, content);
      openTab(node.path, node.name, content);
    } else {
      openTab(node.path, node.name, "");
    }
  } catch (err) {
    logError("open", err);
    showAlert("Não foi possível abrir a nota", String(err));
  }
}
