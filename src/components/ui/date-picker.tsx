import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

import { brMonthToIso, brToIso, dateValidationMessage, isoMonthToBR, isoToBR, maskDateBR, maskMonthBR, monthValidationMessage } from "@/lib/date-input";

const pad = (value: number) => String(value).padStart(2, "0");
const fromIso = (iso: string): Date | undefined => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12) : undefined;
};
const toIso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/* ===================== Campo ===================== */

type BaseProps = {
  /** Rótulo visível (associado ao campo de texto). Omita quando o rótulo vem de fora (use `id` no <label htmlFor>). */
  label?: ReactNode;
  /** Ids de mensagens de erro/dica (aria-describedby) quando a validação é feita pelo formulário. */
  describedBy?: string;
  invalid?: boolean;
  required?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
  id?: string;
  name?: string;
  /** Classe do contêiner (ex.: "wide-field" nos formulários em grade). */
  className?: string;
};

type DatePickerProps = BaseProps & {
  /** Data no formato ISO "aaaa-mm-dd" ou "" (mesmo contrato do antigo input type=date). */
  value: string;
  onChange: (iso: string) => void;
};

/** Hook comum: texto digitado, sincronização com o valor externo e validação nativa do formulário. */
function useMaskedField(value: string, toText: (iso: string) => string, message: (text: string) => string) {
  const [text, setText] = useState(() => toText(value));
  const emitted = useRef(value);
  const inputRef = useRef<HTMLInputElement>(null);
  // Valor alterado por fora (ex.: formulário limpo após salvar): reflete no texto.
  useEffect(() => {
    if (value !== emitted.current) { emitted.current = value; setText(toText(value)); }
  }, [value, toText]);
  const validity = message(text);
  useEffect(() => { inputRef.current?.setCustomValidity(validity); }, [validity]);
  return { text, setText, emitted, inputRef, validity };
}

const FIELD_INPUT = "pr-12 tabular-nums";
const TRIGGER = "absolute top-1/2 right-1 inline-grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:text-primary";

/**
 * Seletor de data em português (dd/mm/aaaa): digita com máscara ou escolhe no calendário.
 * Substitui o input type=date nativo (que segue o idioma do sistema e varia entre iOS/Android/desktop).
 * A validação (obrigatória, mínimo, máximo, data inexistente) usa a validação nativa do formulário.
 */
export function DatePicker({ label, value, onChange, required, disabled, min, max, id, name, className, describedBy, invalid }: DatePickerProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [open, setOpen] = useState(false);
  const { text, setText, emitted, inputRef } = useMaskedField(value, isoToBR, (current) => dateValidationMessage(current, { required, min, max }));
  const emit = (iso: string) => { emitted.current = iso; onChange(iso); };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = maskDateBR(event.target.value);
    setText(next);
    const iso = brToIso(next);
    if (iso) emit(iso);
    else if (emitted.current !== "") emit("");
  };

  const selected = fromIso(value);
  const disabledDays = [min ? { before: fromIso(min) as Date } : null, max ? { after: fromIso(max) as Date } : null].filter((item): item is { before: Date } | { after: Date } => item !== null);

  return <div className={cn("grid min-w-0 gap-1.5", className)} data-slot="date-picker">
    {label != null && <label htmlFor={inputId}>{label}</label>}
    <div className="relative min-w-0">
      <input ref={inputRef} id={inputId} name={name} className={FIELD_INPUT} value={text} onChange={handleChange}
        inputMode="numeric" autoComplete="off" placeholder="dd/mm/aaaa" maxLength={10} required={required} disabled={disabled}
        aria-describedby={describedBy} aria-invalid={invalid || undefined} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" className={TRIGGER} disabled={disabled} aria-label="Abrir calendário" aria-describedby={inputId}>
            <CalendarDays size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="p-3" onCloseAutoFocus={(event) => { event.preventDefault(); inputRef.current?.focus(); }}>
          <Calendar mode="single" selected={selected} defaultMonth={selected ?? fromIso(max ?? "") ?? new Date()}
            disabled={disabledDays}
            onSelect={(date) => {
              if (!date) return;
              const iso = toIso(date);
              setText(isoToBR(iso));
              emit(iso);
              setOpen(false);
            }} />
          <div className="mt-2 flex justify-between gap-2 border-t border-border pt-2">
            <button type="button" className="min-h-8 cursor-pointer rounded-lg border-0 bg-transparent px-2 text-[13px] font-semibold text-primary hover:bg-accent"
              onClick={() => { const iso = toIso(new Date()); setText(isoToBR(iso)); emit(iso); setOpen(false); }}>Hoje</button>
            {!required && <button type="button" className="min-h-8 cursor-pointer rounded-lg border-0 bg-transparent px-2 text-[13px] font-medium text-muted-foreground hover:bg-accent"
              onClick={() => { setText(""); emit(""); setOpen(false); }}>Limpar</button>}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  </div>;
}

type MonthPickerProps = BaseProps & {
  /** Mês no formato "aaaa-mm" ou "" (mesmo contrato do antigo input type=month). */
  value: string;
  onChange: (isoMonth: string) => void;
};

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Seletor de mês em português (mm/aaaa) com grade de meses; substitui o input type=month. */
export function MonthPicker({ label, value, onChange, required, disabled, min, max, id, name, className, describedBy, invalid }: MonthPickerProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [open, setOpen] = useState(false);
  const { text, setText, emitted, inputRef } = useMaskedField(value, isoMonthToBR, (current) => monthValidationMessage(current, { required, min, max }));
  const emit = (iso: string) => { emitted.current = iso; onChange(iso); };
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(() => Number(value.slice(0, 4)) || currentYear);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = maskMonthBR(event.target.value);
    setText(next);
    const iso = brMonthToIso(next);
    if (iso) emit(iso);
    else if (emitted.current !== "") emit("");
  };

  return <div className={cn("grid min-w-0 gap-1.5", className)} data-slot="month-picker">
    {label != null && <label htmlFor={inputId}>{label}</label>}
    <div className="relative min-w-0">
      <input ref={inputRef} id={inputId} name={name} className={FIELD_INPUT} value={text} onChange={handleChange}
        inputMode="numeric" autoComplete="off" placeholder="mm/aaaa" maxLength={7} required={required} disabled={disabled}
        aria-describedby={describedBy} aria-invalid={invalid || undefined} />
      <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) setYear(Number(value.slice(0, 4)) || currentYear); }}>
        <PopoverTrigger asChild>
          <button type="button" className={TRIGGER} disabled={disabled} aria-label="Escolher mês" aria-describedby={inputId}>
            <CalendarDays size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[272px] p-3" onCloseAutoFocus={(event) => { event.preventDefault(); inputRef.current?.focus(); }}>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Ano anterior" onClick={() => setYear((current) => current - 1)} className="inline-grid size-9 cursor-pointer place-items-center rounded-control border border-border bg-elevated text-foreground hover:border-ring"><ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" /></button>
            <strong className="text-sm font-semibold tabular-nums text-foreground" aria-live="polite">{year}</strong>
            <button type="button" aria-label="Próximo ano" onClick={() => setYear((current) => current + 1)} className="inline-grid size-9 cursor-pointer place-items-center rounded-control border border-border bg-elevated text-foreground hover:border-ring"><ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" /></button>
          </div>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={`Meses de ${year}`}>
            {MONTHS.map((short, index) => {
              const iso = `${year}-${pad(index + 1)}`;
              const outOfRange = Boolean((min && iso < min) || (max && iso > max));
              const isSelected = iso === value;
              return <button key={short} type="button" disabled={outOfRange} aria-pressed={isSelected} aria-label={`${MONTH_NAMES[index]} de ${year}`}
                onClick={() => { setText(isoMonthToBR(iso)); emit(iso); setOpen(false); }}
                className={cn("min-h-10 cursor-pointer rounded-control border border-transparent text-sm font-medium capitalize transition-colors disabled:cursor-not-allowed disabled:opacity-35",
                  isSelected ? "bg-primary text-primary-foreground hover:bg-primary-hover" : "bg-transparent text-foreground hover:bg-accent")}>{short}</button>;
            })}
          </div>
          {!required && value && <div className="mt-2 border-t border-border pt-2">
            <button type="button" className="min-h-8 cursor-pointer rounded-lg border-0 bg-transparent px-2 text-[13px] font-medium text-muted-foreground hover:bg-accent" onClick={() => { setText(""); emit(""); setOpen(false); }}>Limpar</button>
          </div>}
        </PopoverContent>
      </Popover>
    </div>
  </div>;
}
