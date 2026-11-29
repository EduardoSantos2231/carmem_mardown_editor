import { useAppStore } from "@/store/useAppStore";

export default function UpdateAlert() {
  const updateInfo = useAppStore((s) => s.updateInfo);
  if (!updateInfo?.hasUpdate) return null;

  return (
    <div className="modal-scrim" onClick={() => useAppStore.getState().setUpdateInfo(null)}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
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
