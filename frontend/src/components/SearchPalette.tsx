import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useAppStore } from "@/store/useAppStore";
import { openNode } from "@/components/Sidebar";
import type { FileNode } from "@/types";

function flatten(nodes: FileNode[], out: FileNode[] = []): FileNode[] {
  for (const n of nodes) {
    if (n.isDir) flatten(n.children || [], out);
    else if (n.name.endsWith(".md")) out.push(n);
  }
  return out;
}

export default function SearchPalette() {
  const open = useAppStore((s) => s.paletteOpen);
  const fileTree = useAppStore((s) => s.fileTree);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const notes = useMemo(() => flatten(fileTree), [fileTree]);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return notes.slice(0, 8);
    return notes.filter((n) => n.name.toLowerCase().includes(q) || n.path.toLowerCase().includes(q)).slice(0, 12);
  }, [notes, query]);

  const close = () => useAppStore.getState().setPaletteOpen(false);

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // o filtro mudou: o índice antigo pode não existir mais
  useEffect(() => setIndex(0), [query]);
  useEffect(() => {
    setIndex((i) => Math.max(0, Math.min(i, results.length - 1)));
  }, [results.length]);

  // Teclado no documento: os atalhos não podem depender do input ter foco.
  useEffect(() => {
    if (!open) return;

    const onKey = (e: KeyboardEvent) => {
      // modal por cima: o teclado pertence a ele
      if (document.querySelector(".modal-scrim")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setIndex((i) => Math.min(Math.max(0, results.length - 1), i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const target = results[index];
        if (target) {
          close();
          void openNode(target);
        }
      }
    };

    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, results, index]);

  if (!open) return null;

  const pick = (node?: FileNode) => {
    const target = node || results[index];
    if (!target) return;
    close();
    void openNode(target);
  };

  return (
    /* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Esc fecha a paleta; o scrim é atalho de mouse */
    <div className="pal-scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="pal">
        <div className="pal-h">
          <Icon name="search" size={16} />
          <input
            ref={inputRef}
            value={query}
            placeholder="Buscar notas por nome…"
            onChange={(e) => setQuery(e.target.value)}
          />
          <kbd>Esc</kbd>
        </div>

        <div className="pal-b">
          {results.length ? (
            results.map((n, i) => (
              <button
                key={n.path}
                type="button"
                className="pal-row"
                data-on={i === index ? "true" : undefined}
                onMouseEnter={() => setIndex(i)}
                onClick={() => pick(n)}
              >
                <Icon name="file-text" size={16} />
                <span className="truncate">{n.name}</span>
                <span className="p truncate">{n.path.split("/").slice(-2, -1)[0] || ""}</span>
              </button>
            ))
          ) : (
            <div className="pal-empty">Nenhuma nota encontrada.</div>
          )}
        </div>

        <div className="pal-f">
          <span>↑↓ navegar</span>
          <span>↵ abrir</span>
          <span>esc fechar</span>
          <span className="r">
            <span>
              {results.length} {results.length === 1 ? "resultado" : "resultados"}
            </span>
            <span className="soon-tag" style={{ marginLeft: 0 }}>
              busca no conteúdo
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
