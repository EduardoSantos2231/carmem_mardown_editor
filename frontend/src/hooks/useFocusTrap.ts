import { useLayoutEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Pilha de traps abertos: só o topo responde ao teclado.
const stack: symbol[] = [];

function focusable(card: HTMLElement) {
  return Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hasAttribute("disabled") && el.tabIndex >= 0
  );
}

/**
 * Prende Tab/Shift+Tab e Esc no cartão. Ao fechar, devolve o foco ao elemento
 * que abriu o modal; se ele saiu do DOM, cai no body.
 */
export function useFocusTrap(
  open: boolean,
  cardRef: RefObject<HTMLElement>,
  onClose: () => void
) {
  const closeRef = useRef(onClose);
  const idRef = useRef<symbol | null>(null);

  useLayoutEffect(() => {
    closeRef.current = onClose;
  });

  useLayoutEffect(() => {
    if (!open) return;
    if (idRef.current === null) idRef.current = Symbol("focus-trap");
    const id = idRef.current;
    // layout effect: captura o gatilho antes do efeito que move o foco inicial
    const opener =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    stack.push(id);

    const onKeyDown = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      const card = cardRef.current;
      if (!card) return;

      if (e.key === "Escape") {
        e.preventDefault();
        // não deixa o Esc chegar ao listener bubble da Sidebar, que limparia a seleção
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey) return;

      const items = focusable(card);
      e.preventDefault();
      if (!items.length) return;

      const current = items.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey
        ? items[current <= 0 ? items.length - 1 : current - 1]
        : items[current === -1 || current === items.length - 1 ? 0 : current + 1];
      next.focus();
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      const index = stack.indexOf(id);
      const wasTop = index !== -1 && index === stack.length - 1;
      if (index !== -1) stack.splice(index, 1);
      // fechar um modal de baixo não pode roubar o foco do topo
      if (!wasTop) return;
      if (opener?.isConnected) {
        opener.focus();
        return;
      }
      // o subtree focado pode ter saído do DOM; limpa antes de focar o body
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      document.body.focus();
      // o commit do React pode restaurar o foco anterior; refoca o body depois dele
      queueMicrotask(() => {
        if (stack.length) return;
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        document.body.focus();
      });
    };
  }, [open, cardRef]);
}
