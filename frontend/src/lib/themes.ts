/**
 * Registro de temas. Um tema existe quando:
 *  1. tem um bloco de paleta em `styles/tokens.css` com `[data-theme="<id>"]`
 *  2. aparece nesta lista
 *
 * Componente nenhum conhece cor: o seletor de Aparência e o `data-theme`
 * do <html> bastam. Um tema novo não toca em nenhum .tsx.
 */
export const THEMES = [
  { id: "light", label: "Claro", icon: "sun" },
  { id: "dark", label: "Escuro", icon: "moon" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const isTheme = (value: string): value is ThemeId =>
  THEMES.some((t) => t.id === value);
