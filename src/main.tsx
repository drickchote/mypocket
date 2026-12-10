import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./index.css";

const MainWindow = lazy(() => import("./windows/main/MainWindow"));
const WidgetWindow = lazy(() => import("./windows/widget/WidgetWindow"));

function windowLabel(): string {
  try {
    return getCurrentWindow().label;
  } catch {
    // Outside Tauri (e.g. `npm run dev` in the browser).
    return new URLSearchParams(window.location.search).get("window") ?? "main";
  }
}

const label = windowLabel();
document.documentElement.classList.add("dark");
if (label === "widget") document.documentElement.classList.add("widget");

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Suspense fallback={null}>{label === "widget" ? <WidgetWindow /> : <MainWindow />}</Suspense>
  </React.StrictMode>,
);
