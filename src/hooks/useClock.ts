import { useEffect, useState } from "react";

/**
 * Relógio da interface: devolve um `now` que muda a cada `intervalMs` (alinhado ao relógio local)
 * e na virada do dia. Não atualiza enquanto a janela está oculta (economia de CPU).
 */
export function useClock(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (!document.hidden) setNow(new Date());
    };
    const schedule = () => {
      const t = Date.now();
      const offset = new Date(t).getTimezoneOffset() * 60_000;
      const local = t - offset;
      const nextTick = Math.floor(local / intervalMs) * intervalMs + intervalMs + offset;
      const d = new Date(t);
      const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      const delay = Math.max(50, Math.min(nextTick, midnight) - t + 5);
      timer = setTimeout(() => {
        tick();
        schedule();
      }, delay);
    };
    schedule();
    // Ao mudar a frequência, salta para o valor exato imediatamente.
    const first = setTimeout(tick, 0);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      clearTimeout(first);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [intervalMs]);

  return now;
}
