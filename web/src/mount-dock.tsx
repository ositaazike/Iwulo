import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { IwuloMenuDock } from "@/components/iwulo-menu-dock";
import "./index.css";

const rootEl = document.getElementById("iwulo-dock-root");
if (rootEl) {
  const whatsappUrl =
    rootEl.dataset.whatsappUrl?.trim() || "#how-it-works";

  createRoot(rootEl).render(
    <StrictMode>
      <IwuloMenuDock whatsappUrl={whatsappUrl} />
    </StrictMode>
  );
}
