import {
  EditorView,
  Decoration,
  DecorationSet,
  ViewPlugin,
  ViewUpdate,
} from "@codemirror/view";
import { StateEffect, StateField } from "@codemirror/state";
import { syntaxTree } from "@codemirror/language";
import { useAppStore } from "@/store/useAppStore";
import { katexPreviewToggled } from "@/lib/cm-katex";
import { tablePreviewToggled } from "@/lib/cm-table";
import "./live-preview.css";

const headingClasses: Record<string, string> = {
  ATXHeading1: "cm-live-heading-1",
  ATXHeading2: "cm-live-heading-2",
  ATXHeading3: "cm-live-heading-3",
  ATXHeading4: "cm-live-heading-4",
  ATXHeading5: "cm-live-heading-5",
  ATXHeading6: "cm-live-heading-6",
  SetextHeading1: "cm-live-heading-1",
  SetextHeading2: "cm-live-heading-2",
};

const markClasses: Record<string, string> = {
  StrongEmphasis: "cm-live-strong",
  Emphasis: "cm-live-emphasis",
  Strikethrough: "cm-live-strikethrough",
  InlineCode: "cm-live-inline-code",
  Link: "cm-live-link",
};

const lineClasses: Record<string, string> = {
  Blockquote: "cm-live-blockquote",
  ListItem: "cm-live-list-item",
};

const codeBlockTypes = new Set(["FencedCode", "CodeBlock"]);

// ponytail: formatting marks to hide when cursor is on a different line
const hideMarkTypes = new Set([
  "HeaderMark",
  "EmphasisMark",
  "CodeMark",
  "StrikethroughMark",
  "QuoteMark",
]);

function buildDecorations(view: EditorView): DecorationSet {
  const decorations: { from: number; to: number; value: Decoration }[] = [];
  const tree = syntaxTree(view.state);
  const isPreview = useAppStore.getState().isPreviewVisible;
  const cursorLine = view.state.doc.lineAt(
    view.state.selection.main.head
  ).number;
  // Com o editor sem foco, nenhuma marca aparece: a nota abre alinhada
  // (título e corpo no mesmo x), como no Obsidian.
  const showMarksHere = view.hasFocus;

  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (node) => {
        const name = node.type.name;

        if (hideMarkTypes.has(name)) {
          const markLine = view.state.doc.lineAt(node.from).number;
          if (isPreview || !showMarksHere || markLine !== cursorLine) {
            // o espaço depois do "#" também some, senão o título fica deslocado
            let end = node.to;
            if (name === "HeaderMark") {
              while (view.state.doc.sliceString(end, end + 1) === " ") end++;
            }
            decorations.push({
              from: node.from,
              to: end,
              value: Decoration.replace({}),
            });
          }
        } else if (name in headingClasses) {
          decorations.push({
            from: node.from,
            to: node.to,
            value: Decoration.mark({ class: headingClasses[name] }),
          });
        } else if (name in markClasses) {
          decorations.push({
            from: node.from,
            to: node.to,
            value: Decoration.mark({ class: markClasses[name] }),
          });
        } else if (codeBlockTypes.has(name)) {
          const lineFrom = view.state.doc.lineAt(node.from).number;
          const lineTo = view.state.doc.lineAt(node.to).number;
          for (let ln = lineFrom; ln <= lineTo; ln++) {
            const line = view.state.doc.line(ln);
            decorations.push({
              from: line.from,
              to: line.from,
              value: Decoration.line({ class: "cm-live-code-block-line" }),
            });
          }
          decorations.push({
            from: node.from,
            to: node.to,
            value: Decoration.mark({ class: "cm-live-code-block" }),
          });
        } else if (name === "CodeInfo") {
          decorations.push({
            from: node.from,
            to: node.to,
            value: Decoration.mark({ class: "cm-live-code-info" }),
          });
        } else if (name === "InlineMath") {
          decorations.push({
            from: node.from,
            to: node.to,
            value: Decoration.mark({ class: "cm-live-math" }),
          });
        } else if (name === "MathBlock" && !isPreview) {
          const lineFrom = view.state.doc.lineAt(node.from).number;
          const lineTo = view.state.doc.lineAt(node.to).number;
          for (let ln = lineFrom; ln <= lineTo; ln++) {
            const line = view.state.doc.line(ln);
            decorations.push({
              from: line.from,
              to: line.from,
              value: Decoration.line({ class: "cm-live-math-line" }),
            });
          }
          decorations.push({
            from: node.from,
            to: node.to,
            value: Decoration.mark({ class: "cm-live-math" }),
          });
        } else if (name === "HorizontalRule") {
          const hrLine = view.state.doc.lineAt(node.from).number;
          if (isPreview || !showMarksHere || hrLine !== cursorLine) {
            decorations.push({
              from: node.from,
              to: node.to,
              value: Decoration.replace({}),
            });
            decorations.push({
              from: node.from,
              to: node.from,
              value: Decoration.line({ class: "cm-live-hr-line" }),
            });
          }
        } else if (name in lineClasses) {
          decorations.push({
            from: node.from,
            to: node.to,
            value: Decoration.mark({ class: lineClasses[name] }),
          });
        }
      },
    });
  }

  return Decoration.set(decorations, true);
}

const previewToggledEffect = StateEffect.define();

export const livePreviewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }

    update(update: ViewUpdate) {
      let rebuild =
        update.docChanged ||
        update.viewportChanged ||
        update.selectionSet ||
        update.focusChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state);

      for (const tr of update.transactions) {
        for (const eff of tr.effects) {
          if (eff.is(previewToggledEffect)) rebuild = true;
        }
      }

      if (rebuild) {
        this.decorations = buildDecorations(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations }
);

const editableEffect = StateEffect.define<boolean>();

export const editableState = StateField.define<boolean>({
  create: () => true,
  update(value, tr) {
    for (const e of tr.effects) if (e.is(editableEffect)) return e.value;
    return value;
  },
  provide: (f) => EditorView.editable.from(f),
});

export function togglePreview() {
  const store = useAppStore.getState();
  const view = store.editor;
  if (!view || !store.currentFilePath) return;

  const next = !store.isPreviewVisible;
  store.setPreviewVisible(next);

  view.dispatch({
    effects: [
      editableEffect.of(!next),
      previewToggledEffect.of(null),
      katexPreviewToggled.of(null),
      tablePreviewToggled.of(null),
    ],
  });

  const wrapper = document.getElementById("editor")?.parentElement;
  wrapper?.classList.toggle("cm-preview-mode", next);

  // O foco devolve a sintaxe da linha do cursor no modo fonte e deixa a
  // troca visível na hora — sem ele, o clique no botão desfoca o editor e
  // as marcas somem nos dois estados.
  view.focus();
}
