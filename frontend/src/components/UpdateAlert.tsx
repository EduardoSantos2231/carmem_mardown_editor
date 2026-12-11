import { useAppStore } from "@/store/useAppStore";

export default function UpdateAlert() {
  const updateInfo = useAppStore((s) => s.updateInfo);
  if (!updateInfo?.hasUpdate) return null;

  return (
    /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- os botões Depois/Baixar fecham pelo teclado; o scrim é atalho de mouse */
    <div className="modal-scrim" onClick={(e) => e.target === e.currentTarget && useAppStore.getState().setUpdateInfo(null)}>
      <div className="modal-card">
        <h3 className="modal-title">Nova versão disponível</h3>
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
          <button className="btn-ghost" onClick={() => useAppStore.getState().setUpdateInfo(null)}>
            Depois
          </button>
          <button
            className="btn-primary"
            onClick={() => {
              window.open(updateInfo.downloadUrl, "_blank");
              useAppStore.getState().setUpdateInfo(null);
            }}
          >
            Baixar
          </button>
        </div>
      </div>
    </div>
  );
}
