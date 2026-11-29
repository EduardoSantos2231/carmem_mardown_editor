import { EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import type { SyntaxNode } from "@lezer/common";

const PAIRS: [string, string][] = [
  ["**", "**"],
  ["~~", "~~"],
  ["==", "=="],
  ["[[", "]]"],
];

const FENCE_LINE = /^(?:[ \t]*>[ \t]?)*[ \t]*(?:(?:[-+*]|\d+[.)])[ \t]+)?(`{3,}|~{3,})/;

function inCode(state: EditorState, pos: number): boolean {
  let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1);
  while (node) {
    if (node.name === "InlineCode" || node.name === "FencedCode" || node.name === "CodeBlock") {
      return true;
    }
    node = node.parent;
  }
  return false;
}

/** Bloqueia fence dentro de código, mas libera a linha de abertura do fence atual. */
function fenceBlocked(state: EditorState, pos: number): boolean {
  const posLine = state.doc.lineAt(pos).number;
  let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1);
  while (node) {
    if (node.name === "InlineCode" || node.name === "CodeBlock") return true;
    if (node.name === "FencedCode") {
      return state.doc.lineAt(node.from).number !== posLine;
    }
    node = node.parent;
  }
  return false;
}

function atWordBoundary(char: string): boolean {
  return !char || !/[\p{L}\p{N}_]/u.test(char);
}

function hasUnclosedToken(before: string, token: string): boolean {
  let count = 0;
  for (let i = before.indexOf(token); i !== -1; i = before.indexOf(token, i + token.length)) {
    count++;
  }
  return count % 2 === 1;
}

function hasOpenWikilink(before: string): boolean {
  return before.lastIndexOf("[[") > before.lastIndexOf("]]");
}

/** Prefixo de fechamento equivalente: `> ` mantém a citação, lista vira indentação. */
function fencePrefix(text: string): string | null {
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
  if (list) {
    // depois do marcador só pode haver espaço; senão é texto, não fence
    if (!/^[ \t]*$/.test(rest.slice(list[0].length))) return null;
    return quote + " ".repeat(list[0].length);
  }
  if (/^[ \t]*$/.test(rest)) return quote + " ".repeat(rest.length);
  return null;
}

function isFenceLine(state: EditorState, lineNumber: number): boolean {
  return FENCE_LINE.test(state.doc.line(lineNumber).text);
}

function hasOpenFenceBefore(state: EditorState, lineNumber: number): boolean {
  let open = false;
  for (let i = 1; i < lineNumber; i++) {
    if (isFenceLine(state, i)) open = !open;
  }
  return open;
}

function hasFenceAfter(state: EditorState, lineNumber: number): boolean {
  for (let i = lineNumber + 1; i <= state.doc.lines; i++) {
    if (isFenceLine(state, i)) return true;
  }
  return false;
}

function closeOpenFence(view: EditorView): boolean {
  const { state } = view;
  const selection = state.selection.main;
  if (!selection.empty) return false;

  const line = state.doc.lineAt(selection.head);
  if (selection.head !== line.to) return false;
  if (fenceBlocked(state, selection.head)) return false;

  const match = /^((?:[ \t]*>[ \t]?)*[ \t]*(?:(?:[-+*]|\d+[.)])[ \t]+)?)(`{3,}|~{3,})([^`]*)$/.exec(
    line.text
  );
  if (!match) return false;
  if (hasOpenFenceBefore(state, line.number) || hasFenceAfter(state, line.number)) {
    return false;
  }

  const prefix = fencePrefix(match[1]);
  if (prefix === null) return false;

  const insert = `\n${prefix}\n${prefix}${match[2]}`;
  view.dispatch({
    changes: { from: selection.head, insert },
    selection: { anchor: selection.head + 1 + prefix.length },
    scrollIntoView: true,
  });
  return true;
}

function deletePair(view: EditorView): boolean {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty) return false;

  const pos = range.head;
  if (inCode(state, pos)) return false;

  for (const [open, close] of PAIRS) {
    if (pos < open.length || pos + close.length > state.doc.length) continue;
    if (
      state.sliceDoc(pos - open.length, pos) === open &&
      state.sliceDoc(pos, pos + close.length) === close
    ) {
      view.dispatch({
        changes: { from: pos - open.length, to: pos + close.length },
        selection: { anchor: pos - open.length },
      });
      return true;
    }
  }
  return false;
}

function handleInput(
  view: EditorView,
  from: number,
  to: number,
  text: string
): boolean {
  if (text.length !== 1 || from !== to) return false;
  const state = view.state;

  if (text === "`") {
    const line = state.doc.lineAt(from);
    if (fenceBlocked(state, from)) return false;

    const linePrefix = line.text.slice(0, Math.max(0, from - line.from - 2));
    const prefix = fencePrefix(linePrefix);
    const before = from >= 2 ? state.sliceDoc(from - 2, from) : "";
    const beforeRun = from >= 3 ? state.sliceDoc(from - 3, from - 2) : "";

    if (
      before === "``" &&
      beforeRun !== "`" &&
      prefix !== null &&
      !/\S/.test(state.sliceDoc(from, line.to)) &&
      !hasFenceAfter(state, line.number)
    ) {
      // fecha o bloco já na criação; o cursor fica na linha da linguagem
      view.dispatch({
        changes: { from, insert: `\`\n${prefix}\`\`\`` },
        selection: { anchor: from + 1 },
        scrollIntoView: true,
      });
      return true;
    }
    return false;
  }

  const line = state.doc.lineAt(from);
  const beforeLine = line.text.slice(0, from - line.from);

  if (text === "[") {
    if (state.sliceDoc(Math.max(0, from - 1), from) !== "[" || state.sliceDoc(from, from + 1) !== "]") {
      return false;
    }
    if (inCode(state, from)) return false;
    // closeBrackets já criou `[]`; vira `[[]]`
    view.dispatch({
      changes: { from: from - 1, to: from + 1, insert: "[[]]" },
      selection: { anchor: from + 1 },
    });
    return true;
  }

  if (text === "]") {
    if (
      state.sliceDoc(from, from + 1) === "]" &&
      hasOpenWikilink(beforeLine) &&
      !inCode(state, from)
    ) {
      view.dispatch({ selection: { anchor: from + 1 } });
      return true;
    }
    return false;
  }

  if (!"*~=".includes(text)) return false;
  if (state.sliceDoc(from, from + 1) === text && hasUnclosedToken(beforeLine, text + text)) {
    if (inCode(state, from)) return false;
    // fecha o par automático em vez de duplicá-lo
    view.dispatch({ selection: { anchor: from + 1 } });
    return true;
  }

  if (state.sliceDoc(Math.max(0, from - 1), from) !== text) return false;
  const beforeRun = from >= 2 ? state.sliceDoc(from - 2, from - 1) : "";
  if (beforeRun === text) return false;
  if (!atWordBoundary(beforeRun)) return false;
  if (inCode(state, from)) return false;
  // atalho: decide abrir/fechar pela linha atual; negrito multi-linha fica manual
  if (hasUnclosedToken(beforeLine, text + text)) return false;

  view.dispatch({
    changes: { from, insert: text.repeat(3) },
    selection: { anchor: from + 1 },
  });
  return true;
}

export const markdownPairs = [
  Prec.highest(EditorView.inputHandler.of(handleInput)),
  Prec.highest(
    keymap.of([
      { key: "Enter", run: closeOpenFence },
      { key: "Backspace", run: deletePair },
    ])
  ),
];
