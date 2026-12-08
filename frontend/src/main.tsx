import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import "./index.css";

// antes do primeiro paint: evita o flash de tema e de zoom
const savedTheme = localStorage.getItem("carmem-theme");
if (savedTheme === "light" || savedTheme === "dark") {
  document.documentElement.dataset.theme = savedTheme;
}
const savedZoom = parseFloat(localStorage.getItem("carmem-zoom-level") || "");
if (Number.isFinite(savedZoom) && savedZoom > 0) {
  const clamped = Math.min(2, Math.max(0.5, savedZoom));
  document.documentElement.style.fontSize = `${16 * clamped}px`;
}

ReactDOM.createRoot(document.getElementById("app")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
