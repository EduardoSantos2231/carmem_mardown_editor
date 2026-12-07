export function noteFileName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;
  return /\.md$/i.test(trimmed) ? `${trimmed.slice(0, -3)}.md` : `${trimmed}.md`;
}
