import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

// PWA: the service worker is only needed for the installed/offline build.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const loader = (window as Window & { __TM_LOADER__?: { ready: () => void } }).__TM_LOADER__;
if (loader) {
  requestAnimationFrame(() => requestAnimationFrame(() => loader.ready()));
}
