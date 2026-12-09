import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { isValidDateKey } from "@/core/time";

type BaseProps = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type">;

/** Valor emitido quando o texto digitado não forma uma data válida. */
export const INVALID_DATE = "invalida";

function keyToText(key: string): string {
  if (!isValidDateKey(key)) return "";
  const [y, m, d] = key.split("-");
  return `${d}/${m}/${y}`;
}

function maskDate(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Data no formato brasileiro (dd/mm/aaaa). Emite `yyyy-MM-dd`, "" (vazio) ou INVALID_DATE.
 * Os inputs nativos do WebKitGTK seguem o locale do sistema (às vezes mm/dd e AM/PM).
 */
export function DateInput({
  value,
  onChange,
  ...props
}: BaseProps & { value: string; onChange: (key: string) => void }) {
  const [text, setText] = useState(() => keyToText(value));
  const [lastValue, setLastValue] = useState(value);
  // Valor alterado de fora (ex.: botão limpar): sincroniza o texto durante a renderização.
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== INVALID_DATE) setText(keyToText(value));
  }

  return (
    <Input
      {...props}
      inputMode="numeric"
      placeholder={props.placeholder ?? "dd/mm/aaaa"}
      value={text}
      onChange={(e) => {
        const masked = maskDate(e.target.value);
        setText(masked);
        let next: string;
        if (!masked) next = "";
        else {
          const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(masked);
          const key = m ? `${m[3]}-${m[2]}-${m[1]}` : "";
          next = key && isValidDateKey(key) ? key : INVALID_DATE;
        }
        setLastValue(next);
        onChange(next);
      }}
    />
  );
}

function maskTime(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/** Hora de relógio 24 h (HH:MM). Emite o texto; valide com `parseClock`. */
export function TimeInput({
  value,
  onChange,
  ...props
}: BaseProps & { value: string; onChange: (text: string) => void }) {
  return (
    <Input
      {...props}
      inputMode="numeric"
      placeholder={props.placeholder ?? "09:00"}
      value={value}
      onChange={(e) => onChange(maskTime(e.target.value))}
    />
  );
}
