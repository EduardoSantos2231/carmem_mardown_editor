import {
  EditorView,
  Decoration,
  DecorationSet,
  ViewPlugin,
  ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { syntaxTree } from "@codemirror/language";
import type { SyntaxNode } from "@lezer/common";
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
  Subscript: "cm-live-subscript",
  Superscript: "cm-live-superscript",
  Highlight: "cm-live-highlight",
  LinkReference: "cm-live-link-ref",
  HTMLTag: "cm-live-html-tag",
  HTMLBlock: "cm-live-html-block",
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
  "SubscriptMark",
  "SuperscriptMark",
  "HighlightMark",
]);

/** Frontmatter YAML só vale com `---` na coluna 0 e ao menos uma chave dentro. */
export function frontmatterRange(state: EditorState): { from: number; to: number } | null {
  const doc = state.doc;
  if (doc.lines < 3 || doc.line(1).text !== "---") return null;

  let hasKey = false;
  for (let i = 2; i <= doc.lines; i++) {
    const text = doc.line(i).text;
    if (text === "---" || text === "...") {
      // sem chave, isto é uma régua seguida de texto, não frontmatter
      return hasKey ? { from: doc.line(1).from, to: doc.line(i).to } : null;
    }
    if (frontmatterKeyValue(text)) hasKey = true;
  }
  return null;
}

/** `chave: valor` de uma linha de frontmatter; null quando não é par. */
export function frontmatterKeyValue(text: string): { key: string; value: string } | null {
  const match = /^([^\s:#][^:#]*?):(?:[ \t]+(.*))?$/u.exec(text);
  if (!match) return null;
  return { key: match[1], value: match[2] ?? "" };
}

const BULLETS = ["•", "◦", "▪"];

function listInfo(node: SyntaxNode) {
  let depth = 0;
  let ordered: boolean | null = null;
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.name === "OrderedList") {
      depth++;
      if (ordered === null) ordered = true;
    } else if (parent.name === "BulletList") {
      depth++;
      if (ordered === null) ordered = false;
    }
  }
  return { depth: Math.max(1, depth), ordered: ordered === true };
}

function markerRevealed(state: EditorState, pos: number) {
  const line = state.doc.lineAt(pos).number;
  return state.selection.ranges.some((range) => {
    const first = state.doc.lineAt(range.from).number;
    const last = state.doc.lineAt(range.to).number;
    return line >= first && line <= last;
  });
}

class FrontmatterSpacerWidget extends WidgetType {
  eq() {
    return true;
  }

  toDOM() {
    const spacer = document.createElement("div");
    spacer.className = "cm-live-frontmatter-spacer";
    spacer.setAttribute("aria-hidden", "true");
    return spacer;
  }

  ignoreEvent() {
    return true;
  }
}

class ListBulletWidget extends WidgetType {
  constructor(readonly glyph: string) {
    super();
  }

  eq(other: ListBulletWidget) {
    return this.glyph === other.glyph;
  }

  toDOM() {
    const bullet = document.createElement("span");
    bullet.className = "cm-live-bullet";
    bullet.textContent = this.glyph;
    return bullet;
  }

  ignoreEvent() {
    return true;
  }
}

class TaskCheckboxWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly label: string,
    readonly from: number,
    readonly to: number
  ) {
    super();
  }

  private ariaLabel() {
    const task = this.label ? `: ${this.label}` : "";
    return `${this.checked ? "Desmarcar" : "Marcar"} tarefa${task}`;
  }

  eq(other: TaskCheckboxWidget) {
    return (
      this.checked === other.checked &&
      this.label === other.label &&
      this.from === other.from &&
      this.to === other.to
    );
  }

  toDOM(view: EditorView) {
    const box = document.createElement("input") as HTMLInputElement & {
      cmTask?: TaskCheckboxWidget;
    };
    box.type = "checkbox";
    box.className = "cm-live-task-checkbox";
    box.checked = this.checked;
    box.cmTask = this;
    box.setAttribute("aria-label", this.ariaLabel());
    box.addEventListener("click", (event) => {
      // o input nativo já alternou; o documento só acompanha
      event.stopPropagation();
      const current = box.cmTask;
      if (!current) return;
      view.dispatch({
        changes: {
          from: current.from,
          to: current.to,
          insert: box.checked ? "[x]" : "[ ]",
        },
      });
    });
    return box;
  }

  updateDOM(dom: HTMLElement) {
    if (!(dom instanceof HTMLInputElement)) return false;
    (dom as HTMLInputElement & { cmTask?: TaskCheckboxWidget }).cmTask = this;
    dom.checked = this.checked;
    dom.setAttribute("aria-label", this.ariaLabel());
    return true;
  }

  ignoreEvent() {
    return true;
  }
}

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

function touchesSelection(state: EditorState, from: number, to: number) {
  // mesmo critério da tabela: só o cursor estritamente dentro revela o cru
  return state.selection.ranges.some((range) => range.from > from && range.to < to);
}

type FrontmatterTouch = "outside" | "fence" | "content";

/** Onde a seleção está em relação ao frontmatter; fence só revela após interação. */
function frontmatterTouch(state: EditorState): FrontmatterTouch {
  const frontmatter = frontmatterRange(state);
  if (!frontmatter) return "outside";

  const first = state.doc.lineAt(frontmatter.from).number;
  const last = state.doc.lineAt(frontmatter.to).number;
  const contentFrom = state.doc.line(first + 1).from;
  const contentTo = state.doc.line(last - 1).to;

  if (
    state.selection.ranges.some((range) => range.to >= contentFrom && range.from <= contentTo)
  ) {
    return "content";
  }
  if (
    state.selection.ranges.some(
      (range) => range.to >= frontmatter.from && range.from <= frontmatter.to
    )
  ) {
    return "fence";
  }
  return "outside";
}

function buildDecorations(view: EditorView, revealFrontmatter: boolean): DecorationSet {
  const decorations: { from: number; to: number; value: Decoration }[] = [];
  const tree = syntaxTree(view.state);
  const isPreview = useAppStore.getState().isPreviewVisible;
  const frontmatter = isPreview ? frontmatterRange(view.state) : null;

  if (frontmatter && !revealFrontmatter) {
    const first = view.state.doc.lineAt(frontmatter.from).number;
    const last = view.state.doc.lineAt(frontmatter.to).number;
    for (let ln = first; ln <= last; ln++) {
      const line = view.state.doc.line(ln);
      const fence = ln === first || ln === last;
      const classes = ["cm-live-frontmatter-line"];
      if (ln === first) classes.push("cm-live-frontmatter-first");
      if (ln === last) classes.push("cm-live-frontmatter-last");
      if (fence) classes.push("cm-live-frontmatter-fence");

      decorations.push({
        from: line.from,
        to: line.from,
        value: Decoration.line({ class: classes.join(" ") }),
      });
      if (fence) {
        decorations.push({ from: line.from, to: line.to, value: Decoration.replace({}) });
        continue;
      }

      const pair = frontmatterKeyValue(line.text);
      if (!pair) continue;
      const colon = line.text.indexOf(":");
      let valueFrom = line.from + colon + 1;
      while (
        valueFrom < line.to &&
        /[ \t]/.test(view.state.doc.sliceString(valueFrom, valueFrom + 1))
      ) {
        valueFrom++;
      }
      decorations.push({
        from: line.from,
        to: line.from + colon,
        value: Decoration.mark({ class: "cm-live-frontmatter-key" }),
      });
      if (valueFrom < line.to) {
        decorations.push({
          from: valueFrom,
          to: line.to,
          value: Decoration.mark({ class: "cm-live-frontmatter-value" }),
        });
      }
    }
  }

  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (node) => {
        const name = node.type.name;

        // o parser lê frontmatter como SetextHeading + HR; aqui ele é só metadado
        if (frontmatter && node.from >= frontmatter.from && node.to <= frontmatter.to) {
          return false;
        }

        if (name === "URL") {
          // só o destino `](url)` some; URL solta e autolink já são t.url no tema
          if (!isPreview || !isLinkDestination(view.state, node.node)) return;
          decorations.push({
            from: node.from,
            to: node.to,
            value: Decoration.replace({}),
          });
        } else if (name === "Table") {
          if (isPreview && touchesSelection(view.state, node.from, node.to)) {
            const first = view.state.doc.lineAt(node.from).number;
            const last = view.state.doc.lineAt(node.to).number;
            for (let ln = first; ln <= last; ln++) {
              const line = view.state.doc.line(ln);
              decorations.push({
                from: line.from,
                to: line.from,
                value: Decoration.line({ class: "cm-live-table-source-line" }),
              });
            }
          }
        } else if (name === "TableHeader") {
          const table = node.node.parent;
          if (isPreview && table && touchesSelection(view.state, table.from, table.to)) {
            decorations.push({
              from: node.from,
              to: node.to,
              value: Decoration.mark({ class: "cm-live-table-source-header" }),
            });
          }
        } else if (name === "TableDelimiter" && node.node.parent?.name === "Table") {
          const table = node.node.parent;
          if (isPreview && touchesSelection(view.state, table.from, table.to)) {
            decorations.push({
              from: node.from,
              to: node.to,
              value: Decoration.mark({ class: "cm-live-table-delimiter" }),
            });
          }
        } else if (name === "ListMark") {
          const isTask = node.node.nextSibling?.name === "Task";
          if (isTask && isPreview) {
            // tarefa não precisa do bullet: o checkbox é o marcador
            let end = node.to;
            while (/[ \t]/.test(view.state.doc.sliceString(end, end + 1))) end++;
            decorations.push({
              from: node.from,
              to: end,
              value: Decoration.replace({}),
            });
          } else if (!isTask) {
            const info = listInfo(node.node);
            if (info.ordered) {
              decorations.push({
                from: node.from,
                to: node.to,
                value: Decoration.mark({ class: "cm-live-list-number" }),
              });
            } else if (isPreview || !markerRevealed(view.state, node.from)) {
              let end = node.to;
              while (/[ \t]/.test(view.state.doc.sliceString(end, end + 1))) end++;
              decorations.push({
                from: node.from,
                to: end,
                value: Decoration.replace({
                  widget: new ListBulletWidget(BULLETS[(info.depth - 1) % BULLETS.length]),
                }),
              });
            }
          }
        } else if (name === "TaskMarker" && isPreview) {
          const line = view.state.doc.lineAt(node.from);
          const checked = view.state.doc.sliceString(node.from, node.to).toLowerCase().includes("x");
          const label = line.text.slice(node.to - line.from).trim();
          decorations.push({
            from: node.from,
            to: node.to,
            value: Decoration.replace({
              widget: new TaskCheckboxWidget(checked, label, node.from, node.to),
            }),
          });
        } else if (hideMarkTypes.has(name)) {
          // na definição `[label]: url`, o ":" faz parte da leitura
          const definitionMark = name === "LinkMark" && node.node.parent?.name === "LinkReference";
          if (isPreview && !definitionMark) {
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

function buildFrontmatterSpacer(state: EditorState): DecorationSet {
  if (!useAppStore.getState().isPreviewVisible) return Decoration.none;
  const frontmatter = frontmatterRange(state);
  if (!frontmatter) return Decoration.none;
  return Decoration.set([
    Decoration.widget({
      widget: new FrontmatterSpacerWidget(),
      block: true,
      side: -1,
    }).range(frontmatter.from),
  ]);
}

const frontmatterSpacerField = StateField.define<DecorationSet>({
  create: buildFrontmatterSpacer,
  update(spacer, tr) {
    let rebuild = tr.docChanged;
    for (const eff of tr.effects) {
      if (eff.is(previewToggledEffect)) rebuild = true;
    }
    return rebuild ? buildFrontmatterSpacer(tr.state) : spacer;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const livePreviewView = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    revealFrontmatter = false;

    constructor(view: EditorView) {
      const preview = useAppStore.getState().isPreviewVisible;
      const frontmatter = preview ? frontmatterRange(view.state) : null;
      const touch = preview ? frontmatterTouch(view.state) : "outside";
      const selection = view.state.selection.main;
      // abrir no início do doc não pode deixar o caret dentro de uma fence escondida
      const startsInFence =
        frontmatter !== null &&
        touch === "fence" &&
        selection.empty &&
        selection.head === frontmatter.from;
      const bodyStart = frontmatter ? frontmatter.to + 1 : 0;

      if (startsInFence && bodyStart <= view.state.doc.length) {
        this.revealFrontmatter = false;
        queueMicrotask(() => {
          const current = view.state.selection.main;
          if (view.dom.isConnected && current.empty && current.head === selection.head) {
            view.dispatch({ selection: { anchor: bodyStart } });
          }
        });
      } else {
        this.revealFrontmatter = preview && touch !== "outside";
      }

      this.decorations = buildDecorations(view, this.revealFrontmatter);
    }

    update(update: ViewUpdate) {
      let rebuild =
        update.docChanged ||
        update.viewportChanged ||
        update.selectionSet ||
        syntaxTree(update.startState) !== syntaxTree(update.state);
      let previewToggled = false;

      for (const tr of update.transactions) {
        for (const eff of tr.effects) {
          if (eff.is(previewToggledEffect)) {
            rebuild = true;
            previewToggled = true;
          }
        }
      }

      if (
        (update.docChanged || update.selectionSet || previewToggled) &&
        useAppStore.getState().isPreviewVisible
      ) {
        this.revealFrontmatter = frontmatterTouch(update.state) !== "outside";
      }

      if (rebuild) {
        this.decorations = buildDecorations(update.view, this.revealFrontmatter);
      }
    }
  },
  { decorations: (v) => v.decorations }
);

export const livePreviewPlugin = [frontmatterSpacerField, livePreviewView];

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
