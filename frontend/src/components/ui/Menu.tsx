import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface MenuProps {
  x: number;
  y: number;
  onClose: () => void;
  children: ReactNode;
}

/** Popover simples: fecha no clique fora e no Esc, e nunca sai da viewport. */
export default function Menu({ x, y, onClose, children }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - r.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8));
    setPos({ left, top });
  }, [x, y]);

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
