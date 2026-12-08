import React from "react";
import { reportError } from "@/lib/report-error";

interface Props {
  children: React.ReactNode;
}

interface State {
  failed: boolean;
}

export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, _info: React.ErrorInfo) {
    reportError("ui", error, {
      title: "A interface encontrou um erro",
      key: "ui-boundary",
      banner: false,
    });
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="app-shell error-fallback" role="alert">
          <h1>Carmem encontrou um erro</h1>
          <p>
            O erro foi registrado em <code>~/.carmem/carmem.log</code>. Recarregue
            para voltar ao cofre.
          </p>
          <button className="btn-primary" onClick={() => window.location.reload()}>
            Recarregar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
