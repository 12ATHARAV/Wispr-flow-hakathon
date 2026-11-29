import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";
import { applyTextSize, parseTextSize } from "./lib/textSize";
import { TEXT_SIZE_KEY, readStorage } from "./lib/storage";

applyTextSize(parseTextSize(readStorage(TEXT_SIZE_KEY)));

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("KaagazBolo: #root element missing from index.html");
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
