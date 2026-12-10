import { getCurrentWindow, currentMonitor, PhysicalPosition } from "@tauri-apps/api/window";
import type { WidgetPosition } from "@/db/settings";

/** Moves the widget to a corner of the current monitor (24 px margin, 48 px at the top because of the bar). */
export async function applyWidgetPosition(position: Exclude<WidgetPosition, "remember">): Promise<void> {
  const win = getCurrentWindow();
  const monitor = await currentMonitor();
  if (!monitor) return;
  const size = await win.outerSize();
  const scale = monitor.scaleFactor;
  const margin = Math.round(24 * scale);
  const top = Math.round(48 * scale);
  const left = monitor.position.x + margin;
  const right = monitor.position.x + monitor.size.width - size.width - margin;
  const upper = monitor.position.y + top;
  const lower = monitor.position.y + monitor.size.height - size.height - top;
  const x = position.endsWith("right") ? right : left;
  const y = position.startsWith("top") ? upper : lower;
  await win.setPosition(new PhysicalPosition(x, y));
}
