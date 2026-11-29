import {
  EditorView,
  Decoration,
  DecorationSet,
  ViewPlugin,
  ViewUpdate,
} from "@codemirror/view";
import { EditorState, StateEffect } from "@codemirror/state";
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
  "LinkMark",
]);

/** URL precedida pelo LinkMark `](`, não por um parêntese de prosa. */
function isLinkDestination(state: EditorState, node: { prevSibling: any }): boolean {
  let sibling = node.prevSibling;
  while (sibling && sibling.name !== "LinkMark") {
    if (state.doc.sliceString(sibling.from, sibling.to).trim()) return false;
    sibling = sibling.prevSibling;
  }
  if (!sibling) return false;
  return state.doc.sliceString(sibling.from, sibling.to).includes("(");
}

function buildDecorations(view: EditorView): DecorationSet {
  const decorations: { from: number; to: number; value: Decoration }[] = [];
  const tree = syntaxTree(view.state);
  const isPreview = useAppStore.getState().isPreviewVisible;


  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (node) => {
        const name = node.type.name;

        if (name === "URL") {
          // só o destino `](url)` some; URL solta, autolink e o texto de um
          // link são conteúdo, não marcação
          if (isPreview && isLinkDestination(view.state, node.node)) {
            decorations.push({
              from: node.from,
              to: node.to,
              value: Decoration.replace({}),
            });
          }
        } else if (hideMarkTypes.has(name)) {
          if (isPreview) {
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
          if (isPreview) {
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

export function togglePreview() {
  const store = useAppStore.getState();
  const view = store.editor;
  if (!view || !store.currentFilePath) return;

  const next = !store.isPreviewVisible;
  store.setPreviewVisible(next);

  view.dispatch({
    effects: [
      previewToggledEffect.of(null),
      katexPreviewToggled.of(null),
      tablePreviewToggled.of(null),
    ],
  });
}
