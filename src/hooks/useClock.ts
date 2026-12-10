import { useEffect, useState } from "react";

/**
 * UI clock: returns a `now` that changes every `intervalMs` (aligned to the local clock)
 * and at midnight. Does not update while the window is hidden (saves CPU).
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
    // When the frequency changes, jump to the exact value immediately.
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
