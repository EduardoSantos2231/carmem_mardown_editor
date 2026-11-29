import { DelimiterType, MarkdownConfig } from "@lezer/markdown";

const HighlightDelim: DelimiterType = {
  resolve: "Highlight",
  mark: "HighlightMark",
};

/** `==texto==` no estilo Obsidian, com o conteúdo ainda parseado por dentro. */
export const highlightExtension: MarkdownConfig = {
  defineNodes: ["Highlight", "HighlightMark"],
  parseInline: [
    {
      name: "Highlight",
      parse(cx, next, pos) {
        if (next !== 61) return -1; // "="
        // não abre nem fecha no meio de um run de 3+ iguais
        if (cx.char(pos - 1) === 61) return -1;
        if (cx.char(pos + 1) !== 61 || cx.char(pos + 2) === 61) return -1;

        const before = cx.slice(pos - 1, pos);
        const after = cx.slice(pos + 2, pos + 3);
        const spaceBefore = /\s|^$/.test(before);
        const spaceAfter = /\s|^$/.test(after);

        return cx.addDelimiter(
          HighlightDelim,
          pos,
          pos + 2,
          !spaceAfter,
          !spaceBefore
        );
      },
      after: "Emphasis",
    },
  ],
};
