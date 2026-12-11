import { useState, useCallback, useEffect, useRef } from "react";

const modalState: {
  show: (
    title: string,
    placeholder: string,
    cb: (value: string) => void | Promise<void>,
    initialValue?: string,
    hint?: string
  ) => void;
  showConfirm: (
    title: string,
    message: string,
    onConfirm: () => void | Promise<void>,
    onCancel?: (() => void) | null,
    isDanger?: boolean
  ) => void;
  showAlert: (title: string, message: string) => void;
} = { show: () => {}, showConfirm: () => {}, showAlert: () => {} };

export function showModal(
  title: string,
  placeholder: string,
  callback: (value: string) => void | Promise<void>,
  initialValue?: string,
  hint?: string
) {
  modalState.show(title, placeholder, callback, initialValue, hint);
}

export function showConfirm(
  title: string,
  message: string,
  onConfirm: () => void | Promise<void>,
  onCancel?: (() => void) | null,
  isDanger?: boolean
) {
  modalState.showConfirm(title, message, onConfirm, onCancel, isDanger);
}

export function showAlert(title: string, message: string) {
  modalState.showAlert(title, message);
}

export default function Modal() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"prompt" | "confirm" | "alert">("prompt");
  const [title, setTitle] = useState("");
  const [placeholder, setPlaceholder] = useState("");
  const [message, setMessage] = useState("");
  const [value, setValue] = useState("");
  const [danger, setDanger] = useState(false);
  const [hint, setHint] = useState("");
  const [cb, setCb] = useState<((v: string) => void | Promise<void>) | null>(null);
  const [confirmCb, setConfirmCb] = useState<(() => void | Promise<void>) | null>(null);
  const [cancelCb, setCancelCb] = useState<(() => void) | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  modalState.show = useCallback((t: string, p: string, c: (v: string) => void, init?: string, h?: string) => {
    setMode("prompt");
    setTitle(t);
    setPlaceholder(p);
    setValue(init || "");
    setHint(h || "");
    setCb(() => c);
    setOpen(true);
  }, []);

  modalState.showConfirm = useCallback(
    (t: string, m: string, onConfirm: () => void, onCancel?: (() => void) | null, isDanger?: boolean) => {
      setMode("confirm");
      setTitle(t);
      setMessage(m);
      setDanger(!!isDanger);
      setConfirmCb(() => onConfirm);
      setCancelCb(() => onCancel || null);
      setOpen(true);
    },
    []
  );

  modalState.showAlert = useCallback((t: string, m: string) => {
    setMode("alert");
    setTitle(t);
    setMessage(m);
    setOpen(true);
  }, []);

  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (open && mode === "prompt") inputRef.current?.focus();
  }, [open, mode]);

  if (!open) return null;

  return (
    /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Esc fecha o modal; o scrim é atalho de mouse */
    <div className="modal-scrim" onClick={(e) => e.target === e.currentTarget && close()}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
      >
        <h3 className="modal-title">{title}</h3>
        {mode === "alert" ? (
          <>
            <p className="modal-text">{message}</p>
            <div className="modal-actions">
              <button className="btn-primary" onClick={close}>
                OK
              </button>
            </div>
          </>
        ) : mode === "confirm" ? (
          <>
            <p className="modal-text">{message}</p>
            <div className="modal-actions">
              <button
                className="btn-ghost"
                onClick={() => {
                  cancelCb?.();
                  close();
                }}
              >
                Cancelar
              </button>
              <button
                className={danger ? "btn-danger" : "btn-primary"}
                onClick={() => {
                  void confirmCb?.();
                  close();
                }}
              >
                Confirmar
              </button>
            </div>
          </>
        ) : (
          <>
            {hint && <p className="modal-hint">{hint}</p>}
            <input
              ref={inputRef}
              type="text"
              className="modal-input"
              value={value}
              placeholder={placeholder}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && value.trim()) {
                  void cb?.(value.trim());
                  close();
                }
                if (e.key === "Escape") close();
              }}
            />
            <div className="modal-actions">
              <button className="btn-ghost" onClick={close}>
                Cancelar
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  if (value.trim()) {
                    void cb?.(value.trim());
                    close();
                  }
                }}
              >
                OK
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
