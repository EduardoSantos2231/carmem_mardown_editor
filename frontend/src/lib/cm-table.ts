import { syntaxTree } from "@codemirror/language";
import { EditorState, Prec, StateEffect, StateField } from "@codemirror/state";
import {
  Decoration,
  DecorationSet,
  EditorView,
  WidgetType,
  keymap,
} from "@codemirror/view";
import { useAppStore } from "@/store/useAppStore";
import "./table-preview.css";

type Cell = {
  from: number;
  to: number;
  text: string;
};

type Row = {
  from: number;
  to: number;
  cells: Cell[];
  header: boolean;
};

type TableData = {
  from: number;
  to: number;
  columns: number;
  alignments: string[];
  rows: Row[];
  delimiterLine: number | null;
};

function isEscaped(text: string, position: number) {
  let slashes = 0;
  for (let i = position - 1; i >= 0 && text[i] === "\\"; i--) slashes++;
  return slashes % 2 === 1;
}

function splitRow(state: EditorState, from: number, to: number): Cell[] {
  const text = state.doc.sliceString(from, to);
  const ranges: { from: number; to: number }[] = [];
  let start = 0;

  for (let i = 0; i < text.length; i++) {
    if (text[i] === "|" && !isEscaped(text, i)) {
      ranges.push({ from: start, to: i });
      start = i + 1;
    }
  }
  ranges.push({ from: start, to: text.length });

  if (text.trimStart().startsWith("|")) ranges.shift();
  if (text.trimEnd().endsWith("|")) ranges.pop();

  return ranges.map((range) => {
    let cellFrom = range.from;
    let cellTo = range.to;
    while (cellFrom < cellTo && /\s/.test(text[cellFrom])) cellFrom++;
    while (cellTo > cellFrom && /\s/.test(text[cellTo - 1])) cellTo--;
    return {
      from: from + cellFrom,
      to: from + cellTo,
      text: text.slice(cellFrom, cellTo),
    };
  });
}

function alignment(value: string) {
  const trimmed = value.trim();
  if (trimmed.startsWith(":") && trimmed.endsWith(":")) return "center";
  if (trimmed.endsWith(":")) return "right";
  return "left";
}

function collectTables(state: EditorState): TableData[] {
  const tables: TableData[] = [];

  syntaxTree(state).iterate({
    enter: (node) => {
      if (node.name !== "Table") return;

      const table = node.node;
      const headers = table.getChildren("TableHeader");
      const bodyRows = table.getChildren("TableRow");
      const header = headers[0];
      if (!header) return;

      const delimiter = table.getChildren("TableDelimiter")[0];
      const rows = [
        {
          from: header.from,
          to: header.to,
          cells: splitRow(state, header.from, header.to),
          header: true,
        },
        ...bodyRows.map((row) => ({
          from: row.from,
          to: row.to,
          cells: splitRow(state, row.from, row.to),
          header: false,
        })),
      ];

      const delimiterCells = delimiter
        ? splitRow(state, delimiter.from, delimiter.to)
        : [];
      const columns = Math.max(
        rows[0].cells.length,
        delimiterCells.length,
        ...rows.map((row) => row.cells.length)
      );

      tables.push({
        from: node.from,
        to: node.to,
        columns,
        alignments: Array.from({ length: columns }, (_, i) =>
          alignment(delimiterCells[i]?.text ?? "")
        ),
        rows,
        delimiterLine: delimiter ? state.doc.lineAt(delimiter.from).number : null,
      });
    },
  });

  return tables;
}

function inlineText(token: string, open: number, close: number) {
  return token.slice(open, token.length - close).replace(/\\\|/g, "|");
}

function inlineLinkText(token: string) {
  const end = token.indexOf("](");
  return inlineText(token, 1, token.length - (end > 0 ? end + 1 : 0));
}

function appendInline(parent: HTMLElement, value: string) {
  const pattern =
    /(`[^`]+`|!\[[^\]]*\]\([^)]*\)|\[\[[^\]]+\]\]|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|==[^=]+==|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\([^)]*\)|\^[^^\n]+\^|~[^~\n]+~|\$[^$\n]+\$)/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(value))) {
    if (match.index > cursor) {
      parent.append(
        document.createTextNode(value.slice(cursor, match.index).replace(/\\\|/g, "|"))
      );
    }

    const token = match[0];
    let element: HTMLElement;
    let text: string;

    if (token.startsWith("![")) {
      element = document.createElement("span");
      element.className = "cm-live-image";
      text = inlineText(token, 2, token.length - token.indexOf("]("));
    } else if (token.startsWith("[[")) {
      element = document.createElement("span");
      element.className = "cm-live-link";
      const raw = inlineText(token, 2, 2);
      text = raw.includes("|") ? raw.slice(raw.lastIndexOf("|") + 1).trim() : raw;
    } else if (token.startsWith("**") || token.startsWith("__")) {
      element = document.createElement("strong");
      text = inlineText(token, 2, 2);
    } else if (token.startsWith("~~")) {
      element = document.createElement("del");
      text = inlineText(token, 2, 2);
    } else if (token.startsWith("==")) {
      element = document.createElement("span");
      element.className = "cm-live-highlight";
      text = inlineText(token, 2, 2);
    } else if (token.startsWith("`")) {
      element = document.createElement("code");
      text = inlineText(token, 1, 1);
    } else if (token.startsWith("*") || token.startsWith("_")) {
      element = document.createElement("em");
      text = inlineText(token, 1, 1);
    } else if (token.startsWith("[")) {
      element = document.createElement("span");
      element.className = "cm-live-link";
      text = inlineLinkText(token);
    } else if (token.startsWith("^")) {
      element = document.createElement("span");
      element.className = "cm-live-superscript";
      text = inlineText(token, 1, 1);
    } else if (token.startsWith("~")) {
      element = document.createElement("span");
      element.className = "cm-live-subscript";
      text = inlineText(token, 1, 1);
    } else {
      element = document.createElement("span");
      element.className = "cm-live-math";
      text = inlineText(token, 1, 1);
    }

    element.textContent = text;
    parent.append(element);
    cursor = match.index + token.length;
  }

  if (cursor < value.length) {
    parent.append(document.createTextNode(value.slice(cursor).replace(/\\\|/g, "|")));
  }
}

class TableWidget extends WidgetType {
  constructor(readonly table: TableData) {
    super();
  }

  eq(other: TableWidget) {
    // from/to sozinhos deixam passar edição de mesmo tamanho
    return this.key() === other.key();
  }

  private key() {
    const cells = this.table.rows
      .map((row) => row.cells.map((cell) => cell.text).join("\u001f"))
      .join("\u001e");
    return [
      this.table.from,
      this.table.to,
      this.table.columns,
      this.table.alignments.join(","),
      cells,
    ].join("|");
  }

  toDOM(view: EditorView) {
    const wrapper = document.createElement("div");
    wrapper.className = "cm-live-table-wrapper";

    const table = document.createElement("table");
    table.className = "cm-live-table";
    const colgroup = document.createElement("colgroup");
    for (let i = 0; i < this.table.columns; i++) colgroup.append(document.createElement("col"));
    table.append(colgroup);

    const head = document.createElement("thead");
    const body = document.createElement("tbody");
    for (const row of this.table.rows) {
      const tr = document.createElement("tr");
      if (row.header) head.append(tr);
      else body.append(tr);

      for (let i = 0; i < this.table.columns; i++) {
        const cell = row.cells[i] ?? { from: row.to, to: row.to, text: "" };
        const td = document.createElement(row.header ? "th" : "td");
        td.style.textAlign = this.table.alignments[i] ?? "left";
        td.dataset.from = String(cell.from);
        td.dataset.to = String(cell.to);
        appendInline(td, cell.text);
        tr.append(td);
      }
    }
    table.append(head, body);
    wrapper.append(table);

    wrapper.addEventListener("mousedown", (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>("[data-from]");
      if (!target) return;
      event.preventDefault();
      // cursor no início da célula: digitar insere em vez de apagar tudo
      view.dispatch({
        selection: { anchor: Number(target.dataset.from) },
        scrollIntoView: true,
      });
      view.focus();
    });
    return wrapper;
  }
}

function selectionTouchesTable(state: EditorState, table: TableData) {
  return state.selection.ranges.some((range) => range.from <= table.to && range.to >= table.from);
}

function tableAt(state: EditorState, pos: number) {
  return collectTables(state).find((table) => pos >= table.from && pos <= table.to) ?? null;
}

function rowIndexAt(state: EditorState, table: TableData, pos: number) {
  const line = state.doc.lineAt(pos).number;
  if (table.delimiterLine === line) return 0;
  return table.rows.findIndex((row) => {
    const from = state.doc.lineAt(row.from).number;
    const to = state.doc.lineAt(row.to).number;
    return line >= from && line <= to;
  });
}

function cellIndexAt(state: EditorState, table: TableData, rowIndex: number, pos: number) {
  const row = table.rows[rowIndex];
  if (!row) return 0;

  const line = state.doc.lineAt(pos);
  if (table.delimiterLine === line.number) {
    const text = line.text;
    const offset = pos - line.from;
    let pipes = 0;
    for (let i = 0; i < offset; i++) {
      if (text[i] === "|" && !isEscaped(text, i)) pipes++;
    }
    return Math.max(0, text.trimStart().startsWith("|") ? pipes - 1 : pipes);
  }

  // pipe/espaço depois de uma célula ainda pertence a ela
  let index = -1;
  for (let i = 0; i < row.cells.length; i++) {
    if (row.cells[i].from <= pos) index = i;
    else break;
  }
  return index === -1 ? 0 : index;
}

function selectCell(view: EditorView, table: TableData, rowIndex: number, cellIndex: number) {
  const row = table.rows[rowIndex];
  if (!row) return;
  const index = Math.min(Math.max(0, cellIndex), Math.max(0, row.cells.length - 1));
  const cell = row.cells[index];
  view.dispatch({
    selection: { anchor: cell ? cell.from : row.to },
    scrollIntoView: true,
  });
}

function emptyRow(columns: number) {
  return "| " + Array.from({ length: columns }, () => " ").join(" | ") + " |";
}

function insertRowAfter(view: EditorView, table: TableData, lineNumber: number) {
  const state = view.state;
  const line = state.doc.line(lineNumber);
  const from = line.to;
  // preserva `> ` / indentação da tabela dentro de citação ou lista
  const prefix = /^((?:[ \t]*>[ \t]?)*[ \t]*)\|/.exec(line.text)?.[1] ?? "";
  const row = prefix + emptyRow(table.columns);
  // a célula vazia começa no segundo pipe da linha (4 colunas após o primeiro)
  const cursorOffset = row.indexOf("|") + 4;
  view.dispatch({
    changes: { from, insert: "\n" + row },
    selection: { anchor: from + 1 + cursorOffset },
    scrollIntoView: true,
  });
}

function addRowFromCursor(view: EditorView, table: TableData): boolean {
  const state = view.state;
  const pos = state.selection.main.head;
  const line = state.doc.lineAt(pos).number;
  const rowIndex = rowIndexAt(state, table, pos);
  const target =
    table.delimiterLine !== null && (rowIndex === 0 || line === table.delimiterLine)
      ? table.delimiterLine
      : line;
  insertRowAfter(view, table, target);
  return true;
}

function moveCell(direction: 1 | -1) {
  return (view: EditorView): boolean => {
    const state = view.state;
    const table = tableAt(state, state.selection.main.head);
    if (!table) return false;

    const rowIndex = rowIndexAt(state, table, state.selection.main.head);
    if (rowIndex < 0) return false;

    const row = table.rows[rowIndex];
    const columns = row.cells.length;
    let cellIndex = cellIndexAt(state, table, rowIndex, state.selection.main.head) + direction;

    if (cellIndex >= columns) {
      if (rowIndex + 1 < table.rows.length) {
        selectCell(view, table, rowIndex + 1, 0);
      } else {
        addRowFromCursor(view, table);
      }
      return true;
    }

    if (cellIndex < 0) {
      if (rowIndex > 0) {
        selectCell(view, table, rowIndex - 1, table.rows[rowIndex - 1].cells.length - 1);
      } else {
        selectCell(view, table, 0, 0);
      }
      return true;
    }

    selectCell(view, table, rowIndex, cellIndex);
    return true;
  };
}

export const tableKeymap = Prec.highest(
  keymap.of([
    { key: "Tab", run: moveCell(1) },
    { key: "Shift-Tab", run: moveCell(-1) },
    {
      key: "Enter",
      run: (view) => {
        const table = tableAt(view.state, view.state.selection.main.head);
        return table ? addRowFromCursor(view, table) : false;
      },
    },
  ])
);

function buildDecorations(state: EditorState): DecorationSet {
  const isPreview = useAppStore.getState().isPreviewVisible;
  const decorations: { from: number; to: number; value: Decoration }[] = [];

  for (const table of collectTables(state)) {
    // fonte: tabela crua, sempre.
    if (!isPreview) continue;
    // no modo limpo, tocar na tabela revela o markdown para edição
    if (selectionTouchesTable(state, table)) continue;
    decorations.push({
      from: table.from,
      to: table.to,
      value: Decoration.replace({ widget: new TableWidget(table), block: true }),
    });
  }

  return Decoration.set(decorations, true);
}

export const tablePreviewToggled = StateEffect.define();

export const tablePreviewField = StateField.define<DecorationSet>({
  create: buildDecorations,
  update(value, transaction) {
    const previewChanged = transaction.effects.some((effect) =>
      effect.is(tablePreviewToggled)
    );
    const treeChanged =
      syntaxTree(transaction.startState) !== syntaxTree(transaction.state);
    if (transaction.docChanged || transaction.selection || previewChanged || treeChanged) {
      return buildDecorations(transaction.state);
    }
    return value;
  },
  provide: (field) => EditorView.decorations.from(field),
});
