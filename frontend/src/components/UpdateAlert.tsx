import { useEffect, useId, useRef } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useFocusTrap } from "@/hooks/useFocusTrap";

export default function UpdateAlert() {
  const updateInfo = useAppStore((s) => s.updateInfo);
  const open = !!updateInfo?.hasUpdate;
  const cardRef = useRef<HTMLDivElement>(null);
  const laterRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useFocusTrap(open, cardRef, () => useAppStore.getState().setUpdateInfo(null));

  useEffect(() => {
    if (open) laterRef.current?.focus();
  }, [open]);

  if (!updateInfo?.hasUpdate) return null;

  const close = () => useAppStore.getState().setUpdateInfo(null);

  return (
    /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- os botões Depois/Baixar fecham pelo teclado; o scrim é atalho de mouse */
    <div className="modal-scrim" onClick={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={cardRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h3 className="modal-title" id={titleId}>Nova versão disponível</h3>
        <p className="modal-hint">
          v{updateInfo.latest} · você está na v{updateInfo.current}
        </p>
        {updateInfo.changelog && (
          <div
            className="modal-text"
            style={{ whiteSpace: "pre-wrap", maxHeight: "50vh", overflowY: "auto" }}
          >
            {updateInfo.changelog}
          </div>
        )}
        <div className="modal-actions">
          <button ref={laterRef} className="btn-ghost" onClick={close}>
            Depois
          </button>
          <button
            className="btn-primary"
            onClick={() => {
              window.open(updateInfo.downloadUrl, "_blank");
              close();
            }}
          >
            Baixar
          </button>
        </div>
      </div>
    </div>
  );
}
