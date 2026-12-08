import { useErrorStore } from "@/store/useErrorStore";

export default function ErrorBanner() {
  const notices = useErrorStore((s) => s.notices);
  const dismiss = useErrorStore((s) => s.dismiss);
  const notice = notices[0];
  if (!notice) return null;

  return (
    <div className="error-banner" role="alert" aria-live="assertive">
      <div className="error-banner-text">
        <b>{notice.title}</b>
        <span>{notice.message}</span>
      </div>
      {notices.length > 1 && (
        <span
          className="error-banner-count"
          aria-label={`Mais ${notices.length - 1} ${
            notices.length - 1 === 1 ? "aviso" : "avisos"
          }`}
        >
          +{notices.length - 1}
        </span>
      )}
      <button
        type="button"
        className="error-banner-close"
        aria-label="Fechar aviso"
        title="Fechar aviso"
        onClick={() => dismiss(notice.id)}
      >
        ×
      </button>
    </div>
  );
}
