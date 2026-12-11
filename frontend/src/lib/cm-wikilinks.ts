import { EditorView, Decoration, DecorationSet, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { useAppStore } from "@/store/useAppStore";
import { showConfirm, showAlert } from "@/components/ui/Modal";
import { openTab } from "@/lib/editor-tabs";
import { rememberLinkSignature } from "@/hooks/useAutosave";
import { loadFileTree } from "@/components/Sidebar";
import * as go from "@/lib/api";
import { noteFileName } from "@/lib/note-name";
import { logError } from "@/lib/report-error";
import "./wikilink.css";

const wikiRegex = /\[\[([^\]]+)\]\]/g;

function insideCode(view: EditorView, pos: number): boolean {
  for (
    let node: ReturnType<ReturnType<typeof syntaxTree>["resolveInner"]> | null =
      syntaxTree(view.state).resolveInner(pos, 1);
    node;
    node = node.parent
  ) {
    if (node.name.includes("Code") || node.name === "HTMLBlock" || node.name === "CommentBlock")
      return true;
  }
  return false;
}

function buildDecorations(view: EditorView): DecorationSet {
  const decorations: { from: number; to: number; value: Decoration }[] = [];
  const doc = view.state.doc;

  for (const { from, to } of view.visibleRanges) {
    const text = doc.sliceString(from, to);
    let match: RegExpExecArray | null;

    wikiRegex.lastIndex = 0;
    while ((match = wikiRegex.exec(text)) !== null) {
      const start = from + match.index;
      const end = start + match[0].length;
      // código mostra o texto literal: [[x]] ali não é link
      if (insideCode(view, start)) continue;
      decorations.push({
        from: start,
        to: end,
        value: Decoration.mark({ class: "cm-wikilink" }),
      });

      // no modo limpo os colchetes somem, como o resto da marcação
      if (useAppStore.getState().isPreviewVisible) {
        decorations.push({ from: start, to: start + 2, value: Decoration.replace({}) });
        decorations.push({ from: end - 2, to: end, value: Decoration.replace({}) });
      }
    }
  }

  return Decoration.set(decorations, true);
}

async function handleWikiClick(view: EditorView, pos: number) {
  try {
    const doc = view.state.doc;
    const line = doc.lineAt(pos);
    const lineText = line.text;

    wikiRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = wikiRegex.exec(lineText)) !== null) {
      const start = line.from + match.index;
      const end = start + match[0].length;
      if (pos >= start && pos < end) {
        const raw = match[1];
        const parts = raw.split("|");
        const linkName = parts[0].trim();
        const store = useAppStore.getState();
        const currentPath = store.currentFilePath || store.config?.documents || "";

        const resolved = await go.ResolveLink(linkName, currentPath);
        if (resolved) {
          const content = await go.ReadFile(resolved);
          rememberLinkSignature(resolved, content);
          const name = resolved.split("/").pop() || linkName;
          openTab(resolved, name, content);
        } else {
          const parentDir = currentPath
            ? currentPath.substring(0, currentPath.lastIndexOf("/"))
            : store.config?.documents || "";
          const createName = linkName.split("#")[0].trim();
          if (!createName) return;
          const fileName = noteFileName(createName);
          showConfirm(
            "Criar nota",
            `Deseja criar "${fileName}"?`,
            async () => {
              try {
                await go.CreateFile(fileName, parentDir);
              } catch (err) {
                logError("wikilink-create", err);
                showAlert("Não foi possível criar a nota", String(err));
                return;
              }
              const createdPath = parentDir ? parentDir + "/" + fileName : fileName;
              rememberLinkSignature(createdPath, "");
              openTab(createdPath, fileName, "");
              await loadFileTree();
            }
          );
        }
        break;
      }
    }
  } catch (err) {
    logError("wikilink", err);
    showAlert("Não foi possível abrir o link", String(err));
  }
}

export const wikiLinkPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    private mousedownHandler: (e: MouseEvent) => void;
    private dom: HTMLElement;
    private preview = useAppStore.getState().isPreviewVisible;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
      this.dom = view.dom;

      this.mousedownHandler = (e: MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.closest(".cm-wikilink")) {
          const pos = view.posAtDOM(target);
          if (pos !== null) {
            e.preventDefault();
            e.stopPropagation();
            void handleWikiClick(view, pos);
          }
        }
      };

      this.dom.addEventListener("mousedown", this.mousedownHandler);
    }

    update(update: ViewUpdate) {
      const preview = useAppStore.getState().isPreviewVisible;
      const treeChanged =
        syntaxTree(update.startState) !== syntaxTree(update.state);
      if (update.docChanged || update.viewportChanged || preview !== this.preview || treeChanged) {
        this.preview = preview;
        this.decorations = buildDecorations(update.view);
      }
    }

    destroy() {
      this.dom.removeEventListener("mousedown", this.mousedownHandler);
    }
  },
  { decorations: (v) => v.decorations, eventHandlers: {} }
);
