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
  missing?: boolean;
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

type PendingCell = {
  view: EditorView;
  tableFrom: number;
  row: number;
  col: number;
};
let pendingCell: PendingCell | null = null;
let activeTableCommit: (() => void) | null = null;

/** Só para testes: limpa a célula em edição entre casos. */
export function resetTableForTests() {
  pendingCell = null;
  activeTableCommit = null;
}

/** Fecha a célula ativa sem depender de blur/Enter (usado ao fechar a janela). */
export function commitActiveTableCell() {
  activeTableCommit?.();
}

function escapeCellPipes(value: string) {
  let escaped = "";
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "|" && !isEscaped(value, i)) escaped += "\\";
    escaped += value[i];
  }
  return escaped;
}

class TableWidget extends WidgetType {
  private view: EditorView | null = null;
  private wrapper: HTMLElement | null = null;
  private input: HTMLInputElement | null = null;
  private active: { row: number; col: number } | null = null;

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

  private cellFor(row: number, col: number): Cell {
    const rowData = this.table.rows[row];
    if (!rowData) return { from: this.table.to, to: this.table.to, text: "" };
    return (
      rowData.cells[col] ?? {
        from: rowData.to,
        to: rowData.to,
        text: "",
        missing: true,
      }
    );
  }

  private cellElement(row: number, col: number) {
    return (
      this.wrapper?.querySelector<HTMLElement>(
        `[data-row="${row}"][data-col="${col}"]`
      ) ?? null
    );
  }

  private closeEditor() {
    const input = this.input;
    if (!input) {
      activeTableCommit = null;
      return;
    }
    this.input = null;
    activeTableCommit = null;
    const cell = input.parentElement;
    input.remove();
    if (cell) {
      cell.classList.remove("cm-live-table-cell-active");
      const content = cell.querySelector<HTMLElement>(".cm-live-table-cell-content");
      if (content) content.style.visibility = "";
    }
    this.active = null;
  }

  private startEditing(row: number, col: number) {
    const view = this.view;
    if (!view) return;

    row = Math.max(0, Math.min(row, this.table.rows.length - 1));
    col = Math.max(0, Math.min(col, this.table.columns - 1));
    if (this.input && this.active?.row === row && this.active?.col === col) return;
    // cabeçalho não pode ganhar coluna sem o separador correspondente
    if (this.table.rows[row]?.header && col >= this.table.rows[row].cells.length) return;

    const cellElement = this.cellElement(row, col);
    if (!cellElement) return;
    this.closeEditor();

    const cell = this.cellFor(row, col);
    this.active = { row, col };
    cellElement.classList.add("cm-live-table-cell-active");
    const content = cellElement.querySelector<HTMLElement>(".cm-live-table-cell-content");
    if (content) content.style.visibility = "hidden";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "cm-live-table-cell-input";
    input.value = cell.text;
    input.spellcheck = false;
    input.setAttribute("aria-label", `Editar célula ${row + 1}, ${col + 1}`);
    input.addEventListener("mousedown", (event) => event.stopPropagation());
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.closeEditor();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && ["s", "p"].includes(event.key.toLowerCase())) {
        this.commit(null);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        this.goDown(row, col);
      } else if (event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        if (event.shiftKey) this.goLeft(row, col);
        else this.goRight(row, col);
      }
    });
    input.addEventListener("blur", () => {
      if (this.input === input) this.commit(null);
    });

    cellElement.append(input);
    this.input = input;
    activeTableCommit = () => {
      if (this.input !== input || !input.isConnected) {
        this.closeEditor();
        return;
      }
      this.commit(null);
    };
    input.focus();
    input.select();
  }

  private commit(
    target: { row: number; col: number } | null,
    append?: { afterLine: number; row: number; col: number }
  ): "changed" | "unchanged" | "none" {
    const input = this.input;
    if (!input) return "none";
    const active = this.active;
    if (!active) {
      this.closeEditor();
      return "none";
    }

    const cell = this.cellFor(active.row, active.col);
    const value = escapeCellPipes(input.value);
    const view = this.view;
    this.closeEditor();

    const changes: { from: number; to?: number; insert: string }[] = [];
    if (value !== cell.text) {
      if (cell.missing) {
        if (value) {
          const rowData = this.table.rows[active.row];
          const existing = rowData?.cells.length ?? 0;
          const count = Math.max(1, active.col - existing + 1);
          const lineText = view ? view.state.doc.lineAt(cell.from).text : "";
          const trailingPipe = lineText.trimEnd().endsWith("|");
          const values = Array.from({ length: count - 1 }, () => "").concat(value);
          const insert = (trailingPipe ? " " : " | ") + values.join(" | ");
          changes.push({ from: cell.from, to: cell.to, insert });
        }
      } else {
        changes.push({ from: cell.from, to: cell.to, insert: value });
      }
    }

    if (append) {
      if (!view) return changes.length ? "changed" : "none";
      const line = view.state.doc.line(append.afterLine);
      const row = tableRowPrefix(line.text) + emptyRow(this.table.columns);
      changes.push({ from: line.to, insert: "\n" + row });
      pendingCell = {
        view,
        tableFrom: this.table.from,
        row: append.row,
        col: append.col,
      };
      view.dispatch({ changes, scrollIntoView: true });
      return "changed";
    }

    if (!changes.length) return "unchanged";
    if (target && view) {
      pendingCell = { view, tableFrom: this.table.from, row: target.row, col: target.col };
    }
    view?.dispatch({ changes, scrollIntoView: true });
    return "changed";
  }

  private afterLastRow() {
    const view = this.view;
    const last = this.table.rows[this.table.rows.length - 1];
    if (!view || !last) return 0;
    return view.state.doc.lineAt(last.to).number;
  }

  private afterHeader() {
    const view = this.view;
    if (!view) return 0;
    if (this.table.delimiterLine !== null) return this.table.delimiterLine;
    return view.state.doc.lineAt(this.table.rows[0].to).number;
  }

  private moveTo(target: { row: number; col: number }) {
    const result = this.commit(target);
    if (result !== "changed") this.startEditing(target.row, target.col);
  }

  private goDown(row: number, col: number) {
    if (row + 1 < this.table.rows.length) {
      this.moveTo({ row: row + 1, col });
      return;
    }
    if (this.table.rows.length === 1) {
      const target = { row: 1, col };
      this.commit(target, { afterLine: this.afterHeader(), ...target });
      return;
    }
    const target = { row: this.table.rows.length, col };
    this.commit(target, { afterLine: this.afterLastRow(), ...target });
  }

  private goRight(row: number, col: number) {
    if (col + 1 < this.table.columns) {
      this.moveTo({ row, col: col + 1 });
      return;
    }
    if (row + 1 < this.table.rows.length) {
      this.moveTo({ row: row + 1, col: 0 });
      return;
    }
    if (this.table.rows.length === 1) {
      const target = { row: 1, col: 0 };
      this.commit(target, { afterLine: this.afterHeader(), ...target });
      return;
    }
    const target = { row: this.table.rows.length, col: 0 };
    this.commit(target, { afterLine: this.afterLastRow(), ...target });
  }

  private goLeft(row: number, col: number) {
    if (col > 0) {
      this.moveTo({ row, col: col - 1 });
      return;
    }
    if (row > 0) {
      const previous = this.table.rows[row - 1];
      this.moveTo({
        row: row - 1,
        col: Math.max(0, Math.min(this.table.columns - 1, previous.cells.length - 1)),
      });
      return;
    }
    this.moveTo({ row: 0, col: 0 });
  }

  private openCell(row: number, col: number) {
    if (this.input && this.active?.row === row && this.active?.col === col) return;
    if (this.input) {
      const result = this.commit({ row, col });
      if (result === "changed") return;
    }
    this.startEditing(row, col);
  }

  toDOM(view: EditorView) {
    this.view = view;

    const wrapper = document.createElement("div");
    wrapper.className = "cm-live-table-wrapper";
    this.wrapper = wrapper;

    const table = document.createElement("table");
    table.className = "cm-live-table";
    const colgroup = document.createElement("colgroup");
    for (let i = 0; i < this.table.columns; i++) colgroup.append(document.createElement("col"));
    table.append(colgroup);

    const head = document.createElement("thead");
    const body = document.createElement("tbody");
    for (let rowIndex = 0; rowIndex < this.table.rows.length; rowIndex++) {
      const row = this.table.rows[rowIndex];
      const tr = document.createElement("tr");
      if (row.header) head.append(tr);
      else body.append(tr);

      for (let i = 0; i < this.table.columns; i++) {
        const cell = row.cells[i] ?? { from: row.to, to: row.to, text: "" };
        const td = document.createElement(row.header ? "th" : "td");
        td.style.textAlign = this.table.alignments[i] ?? "left";
        td.dataset.from = String(cell.from);
        td.dataset.to = String(cell.to);
        td.dataset.row = String(rowIndex);
        td.dataset.col = String(i);
        td.tabIndex = -1;
        const content = document.createElement("span");
        content.className = "cm-live-table-cell-content";
        appendInline(content, cell.text);
        td.append(content);
        tr.append(td);
      }
    }
    table.append(head, body);
    wrapper.append(table);

    wrapper.addEventListener("mousedown", (event) => {
      const target = event.target as HTMLElement;
      if (target.closest(".cm-live-table-cell-input")) return;
      const cell = target.closest<HTMLElement>("[data-row]");
      if (!cell) return;
      event.preventDefault();
      event.stopPropagation();
      this.openCell(Number(cell.dataset.row), Number(cell.dataset.col));
    });

    const pending = pendingCell;
    if (pending && pending.view === view && pending.tableFrom === this.table.from) {
      pendingCell = null;
      requestAnimationFrame(() => {
        if (wrapper.isConnected) this.startEditing(pending.row, pending.col);
      });
    }

    return wrapper;
  }
}

function selectionTouchesTable(state: EditorState, table: TableData) {
  // clique de célula não move o cursor do CM; só teclado/cursor estritamente
  // dentro revela o markdown cru (fallback para edição estrutural)
  return state.selection.ranges.some(
    (range) => range.from > table.from && range.to < table.to
  );
}

function tableAt(state: EditorState, pos: number) {
  // mesmo critério do widget: borda ainda é renderizada
  return collectTables(state).find((table) => pos > table.from && pos < table.to) ?? null;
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

/** `> ` e indentação de lista sobrevivem na linha nova; o bullet vira espaço. */
function tableRowPrefix(text: string) {
  let i = 0;
  let quote = "";
  while (i < text.length) {
    const match = /^[ \t]*>[ \t]?/.exec(text.slice(i));
    if (!match) break;
    quote += match[0];
    i += match[0].length;
  }

  const rest = text.slice(i);
  const list = /^([ \t]*)(?:[-+*]|\d+[.)])([ \t]+)/.exec(rest);
  if (list) return quote + " ".repeat(list[0].length);

  const leading = rest.slice(0, rest.length - rest.trimStart().length);
  return quote + leading;
}

function insertRowAfter(view: EditorView, table: TableData, lineNumber: number) {
  const state = view.state;
  const line = state.doc.line(lineNumber);
  const from = line.to;
  const row = tableRowPrefix(line.text) + emptyRow(table.columns);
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
    const cellIndex = cellIndexAt(state, table, rowIndex, state.selection.main.head) + direction;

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
