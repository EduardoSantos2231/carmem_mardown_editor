import { EditorView, Decoration, DecorationSet, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { useAppStore } from "@/store/useAppStore";
import { showConfirm, showAlert } from "@/components/ui/Modal";
import { initCodeMirror } from "@/components/CodeMirrorEditor";
import { saveNow, clearAutosaveStatus, rememberLinkSignature } from "@/hooks/useAutosave";
import { loadFileTree } from "@/components/Sidebar";
import * as go from "@/lib/api";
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
        await saveNow();
        const content = await go.ReadFile(resolved);
        rememberLinkSignature(resolved, content);
        const name = resolved.split("/").pop() || linkName;
        store.setCurrentFile(resolved, name);
        clearAutosaveStatus();
        store.setSaveStatus("saved");
        store.setEditorLocked(false);
            initCodeMirror(content);
        await loadFileTree();
        // a view antiga foi destruída por initCodeMirror
        useAppStore.getState().editor?.focus();
      } else {
        const parentDir = currentPath ? currentPath.substring(0, currentPath.lastIndexOf("/")) : store.config?.documents || "";
        const fileName = linkName.endsWith(".md") ? linkName : linkName + ".md";
        showConfirm(
          "Criar nota",
          `Deseja criar "${fileName}"?`,
          async () => {
            try {
              await saveNow();
              await go.CreateFile(fileName, parentDir);
            } catch (err) {
              showAlert("Não foi possível criar a nota", String(err));
              return;
            }
            const createdPath = parentDir ? parentDir + "/" + fileName : fileName;
            rememberLinkSignature(createdPath, "");
            store.setCurrentFile(createdPath, fileName);
            clearAutosaveStatus();
            store.setSaveStatus("saved");
            store.setEditorLocked(false);
                    initCodeMirror("");
            await loadFileTree();
          }
        );
      }
      break;
    }
  }
}

export const wikiLinkPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    private mousedownHandler: (e: MouseEvent) => void;
    private preview = useAppStore.getState().isPreviewVisible;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);

      this.mousedownHandler = (e: MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.closest(".cm-wikilink")) {
          const pos = view.posAtDOM(target);
          if (pos !== null) {
            e.preventDefault();
            e.stopPropagation();
            handleWikiClick(view, pos);
          }
        }
      };

      view.dom.addEventListener("mousedown", this.mousedownHandler);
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
      // ponytail: cleanup on editor destroy
    }
  },
  { decorations: (v) => v.decorations, eventHandlers: {} }
);
