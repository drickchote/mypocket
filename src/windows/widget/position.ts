import { getCurrentWindow, currentMonitor, PhysicalPosition } from "@tauri-apps/api/window";
import type { WidgetPosition } from "@/db/settings";

/** Move o widget para um canto do monitor atual (margem de 24 px, 48 px no topo por causa da barra). */
export async function applyWidgetPosition(position: Exclude<WidgetPosition, "lembrar">): Promise<void> {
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
  const x = position.endsWith("dir") ? right : left;
  const y = position.startsWith("sup") ? upper : lower;
  await win.setPosition(new PhysicalPosition(x, y));
}
