import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

function cssVar(name: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/**
 * O CodeMirror precisa de cores literais, então lemos os tokens em tempo de
 * montagem — depois que `data-theme` já está no <html>. Tema novo = um bloco
 * novo em tokens.css, nada aqui.
 */
function palette() {
  return {
    ink: cssVar("--color-ink", "#e9f0ec"),
    muted: cssVar("--color-ink-muted", "#8a9c94"),
    faint: cssVar("--color-ink-faint", "#74887d"),
    accent: cssVar("--color-accent", "#34d399"),
    soft: cssVar("--color-accent-soft", "rgba(52,211,153,0.12)"),
    surface: cssVar("--color-surface-raised", "#1a231f"),
    hairline: cssVar("--color-hairline", "#232e29"),
    string: cssVar("--color-accent-hover", "#6ee7b7"),
  };
}

function buildHighlight(isDark: boolean) {
  const c = palette();
  const number = isDark ? "#c8d8d0" : "#4a5f57";
  return HighlightStyle.define([
    { tag: [t.heading, t.heading1, t.heading2, t.heading3, t.heading4, t.heading5], color: c.ink, fontWeight: "bold" },
    { tag: t.heading6, color: c.muted, fontWeight: "bold" },
    { tag: t.emphasis, color: c.ink, fontStyle: "italic" },
    { tag: t.strong, color: c.ink, fontWeight: "bold" },
    { tag: t.strikethrough, color: c.faint, textDecoration: "line-through" },
    { tag: [t.link, t.url], color: c.accent, textDecoration: "underline" },
    { tag: t.monospace, color: c.muted },
    { tag: [t.comment, t.processingInstruction], color: c.faint, fontStyle: "italic" },
    { tag: t.content, color: c.ink },
    { tag: [t.keyword, t.atom, t.bool, t.null], color: c.muted },
    { tag: [t.number, t.integer, t.float], color: number },
    { tag: [t.string, t.literal, t.inserted], color: c.string },
    { tag: [t.variableName, t.local(t.variableName)], color: c.ink },
    { tag: [t.definition(t.variableName), t.propertyName, t.definition(t.propertyName)], color: c.ink },
    {
      tag: [
        t.operator,
        t.arithmeticOperator,
        t.logicOperator,
        t.bitwiseOperator,
        t.compareOperator,
        t.punctuation,
        t.separator,
        t.bracket,
        t.angleBracket,
        t.squareBracket,
        t.paren,
        t.brace,
        t.contentSeparator,
        t.quote,
      ],
      color: c.faint,
    },
    { tag: [t.tagName, t.meta], color: c.muted },
    { tag: t.attributeName, color: c.ink },
    { tag: t.attributeValue, color: c.string },
    { tag: t.invalid, color: c.accent, textDecoration: "line-through" },
    { tag: t.list, color: c.ink },
  ]);
}

function buildTheme(isDark: boolean) {
  const c = palette();
  return EditorView.theme(
    {
      "&": { backgroundColor: "transparent", color: c.ink },
      ".cm-content": { caretColor: c.accent, padding: "0 var(--editor-inset)" },
      ".cm-cursor, .cm-dropCursor": { borderLeftColor: c.accent, borderLeftWidth: "0.125rem" },
      "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
        backgroundColor: c.soft,
      },
      ".cm-activeLine": { backgroundColor: "transparent" },
      ".cm-gutters": {
        backgroundColor: "transparent",
        color: c.faint,
        border: "none",
      },
      ".cm-activeLineGutter": { backgroundColor: "transparent", color: c.ink },
      ".cm-lineNumbers .cm-gutterElement": {
        color: c.faint,
        padding: "0 0.5rem 0 0.25rem",
        minWidth: "2.5rem",
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: "0.75rem",
      },
      ".cm-foldPlaceholder": { backgroundColor: "transparent", border: "none", color: c.accent },
      ".cm-tooltip": {
        backgroundColor: c.surface,
        border: `var(--hairline) solid ${c.hairline}`,
        borderRadius: "var(--radius-md)",
        boxShadow: "0 0.75rem 2rem rgba(0,0,0,0.18)",
      },
      ".cm-tooltip-autocomplete": {
        "& > ul > li[aria-selected]": { backgroundColor: c.soft, color: c.ink },
      },
      ".cm-matchingBracket": { backgroundColor: c.soft, outline: `var(--hairline) solid ${c.accent}` },
      ".cm-searchMatch": { backgroundColor: c.soft, outline: `var(--hairline) solid ${c.accent}` },
      ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: c.soft },
    },
    { dark: isDark }
  );
}

export function getTheme(theme: "dark" | "light") {
  const isDark = theme === "dark";
  return [buildTheme(isDark), syntaxHighlighting(buildHighlight(isDark))];
}
