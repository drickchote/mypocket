import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";

/** Liga/desliga o início com o sistema (no Linux: ~/.config/autostart/My Pocket.desktop). */
export async function setAutostart(enabled: boolean): Promise<void> {
  if (enabled) await enable();
  else await disable();
}

export async function autostartEnabled(): Promise<boolean> {
  try {
    return await isEnabled();
  } catch {
    return false;
  }
}
