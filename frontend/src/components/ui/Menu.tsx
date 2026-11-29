import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const EDGE = 8; // respiro mínimo da borda, em px de layout

interface MenuProps {
  x: number;
  y: number;
  /** "end" encosta a borda direita do menu no ponto, para gatilhos à direita. */
  align?: "start" | "end";
  onClose: () => void;
  children: ReactNode;
}

const zoomOf = () => parseFloat(document.body.style.zoom || "1") || 1;

/** Popover simples: fecha no clique fora e no Esc, e nunca sai da viewport. */
export default function Menu({ x, y, align = "start", onClose, children }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    // O app aplica zoom no body: coordenadas de evento vêm multiplicadas por
    // ele, então tudo é convertido para o espaço de layout antes de posicionar.
    const zoom = zoomOf();
    const vw = window.innerWidth / zoom;
    const vh = window.innerHeight / zoom;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const anchor = x / zoom;

    const left = Math.max(EDGE, Math.min(align === "end" ? anchor - w : anchor, vw - w - EDGE));
    const top = Math.max(EDGE, Math.min(y / zoom, vh - h - EDGE));

    setPos({ left, top });
  }, [x, y, align]);

  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);

  return (
    <div ref={ref} className="menu-pop" style={{ left: pos.left, top: pos.top }} role="menu">
      {children}
    </div>
  );
}

interface ItemProps {
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  soon?: boolean;
  onClick?: () => void;
}

export function MenuItem({ label, icon, shortcut, soon, onClick }: ItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      className="mi"
      data-soon={soon ? "true" : undefined}
      disabled={soon}
      title={soon ? "Ainda não implementado" : undefined}
      onClick={soon ? undefined : onClick}
    >
      {icon}
      <span>{label}</span>
      {soon ? (
        <span className="soon-tag">em breve</span>
      ) : shortcut ? (
        <span className="mi-short">{shortcut}</span>
      ) : null}
    </button>
  );
}

export function MenuSeparator() {
  return <div className="menu-sep" />;
}
