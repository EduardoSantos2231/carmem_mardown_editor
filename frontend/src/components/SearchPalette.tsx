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

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => setIndex(0), [query]);

  if (!open) return null;

  const close = () => useAppStore.getState().setPaletteOpen(false);
  const pick = (node?: FileNode) => {
    const target = node || results[index];
    if (!target) return;
    close();
    void openNode(target);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick();
    }
  };

  return (
    <div className="pal-scrim" onMouseDown={close}>
      <div className="pal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="pal-h">
          <Icon name="search" size={16} />
          <input
            ref={inputRef}
            value={query}
            placeholder="Buscar notas por nome…"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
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
