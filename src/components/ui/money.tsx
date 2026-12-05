import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { moneyMask, moneyParts, moneyToCents, type MoneyCurrency, type MoneySign } from "@/lib/money-parts";

type MoneyVariant = "display" | "figure" | "row" | "inline";
type MoneyTone = "inherit" | "auto" | "positive" | "negative" | "foreground" | "muted";

type MoneyProps = {
  /** Mesmo contrato de formatBRL: bigint em centavos; número ou texto em reais. */
  value: string | number | bigint | null | undefined;
  currency?: MoneyCurrency;
  /** auto: "−" só no negativo; always: "+" ou "−"; never: valor absoluto. */
  sign?: MoneySign;
  /** auto: verde no positivo e vermelho no negativo; inherit: cor do pai (símbolo e centavos em cor secundária). */
  tone?: MoneyTone;
  /** Escala do símbolo e dos centavos: display (saldo principal) > figure (totais) > row (linhas) > inline (texto corrido). */
  variant?: MoneyVariant;
  /** "Ocultar saldos": mostra a máscara e não anima. */
  masked?: boolean;
  /** Anima a troca de valor (não anima na primeira exibição nem com "reduzir movimento"). */
  animate?: boolean;
  className?: string;
};

const VARIANT: Record<MoneyVariant, { root: string; symbol: string; fraction: string }> = {
  display: { root: "font-semibold tracking-[-0.035em]", symbol: "mr-[.06em] text-[.5em] font-medium tracking-normal", fraction: "text-[.56em] font-medium tracking-normal" },
  figure: { root: "font-semibold tracking-[-0.025em]", symbol: "mr-[.04em] text-[.62em] font-medium tracking-normal", fraction: "text-[.66em] font-medium tracking-normal" },
  row: { root: "font-semibold tracking-[-0.01em]", symbol: "text-[.82em] font-medium", fraction: "text-[.86em]" },
  inline: { root: "", symbol: "", fraction: "" },
};

const TONE: Record<Exclude<MoneyTone, "auto">, string> = {
  inherit: "",
  positive: "text-positive",
  negative: "text-negative-on-soft",
  foreground: "text-foreground",
  muted: "text-muted-foreground",
};

const SETTLE_MS = 600;
const DURATION_MS = 520;

const reducedMotion = () => typeof window === "undefined" || typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

function useRollingCents(target: bigint, enabled: boolean): bigint {
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);
  const mountedAt = useRef(0);
  const frame = useRef(0);

  useEffect(() => {
    if (!mountedAt.current) mountedAt.current = performance.now();
  }, []);

  useEffect(() => {
    cancelAnimationFrame(frame.current);
    const from = shownRef.current;
    const settled = performance.now() - mountedAt.current > SETTLE_MS;
    const distance = Number(target - from);
    if (!enabled || !settled || reducedMotion() || from === target || !Number.isSafeInteger(distance) || document.visibilityState === "hidden") {
      shownRef.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / DURATION_MS);
      const next = progress >= 1 ? target : from + BigInt(Math.round(distance * easeOutCubic(progress)));
      shownRef.current = next;
      setShown(next);
      if (progress < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [target, enabled]);

  return enabled ? shown : target;
}

/**
 * Valor monetário com hierarquia tipográfica: parte inteira em destaque, símbolo e centavos menores
 * (e em cor secundária quando o valor é neutro), algarismos tabulares e sinal tipográfico (−/+).
 * O texto final continua igual ao formatado ("−R$ 1.234,56"), então buscas e leitores de tela leem o valor inteiro.
 */
export function Money({ value, currency = "BRL", sign = "auto", tone = "inherit", variant = "row", masked = false, animate = false, className }: MoneyProps) {
  const cents = moneyToCents(value);
  const shownCents = useRollingCents(cents, animate && !masked);
  const scale = VARIANT[variant];
  const resolvedTone = tone === "auto" ? (cents > 0n ? "positive" : cents < 0n ? "negative" : "inherit") : tone;
  const neutral = resolvedTone === "inherit" || resolvedTone === "foreground";
  const secondary = cn(neutral && variant !== "inline" && "text-muted-foreground");
  const root = cn("money inline-block whitespace-nowrap tabular-nums", scale.root, TONE[resolvedTone], className);

  if (masked) {
    const [symbol, dots] = moneyMask(currency).split(" ");
    return <span className={root} data-money="masked">
      <span className={cn("money-symbol", scale.symbol, secondary)}>{symbol}{"\u00a0"}</span>
      <span className="money-mask tracking-[.08em]">{dots}</span>
    </span>;
  }

  const parts = moneyParts(shownCents, currency, sign);
  const final = shownCents === cents ? parts : moneyParts(cents, currency, sign);
  const rolling = shownCents !== cents;
  const visual = <>
    {parts.sign && <span className="money-sign">{parts.sign}</span>}
    <span className={cn("money-symbol", scale.symbol, secondary)}>{parts.symbol}{parts.separator}</span>
    <span className="money-int">{parts.integer}</span>
    <span className={cn("money-cents", scale.fraction, secondary)}>{parts.decimal}{parts.fraction}</span>
  </>;

  return <span className={root} data-money={cents < 0n ? "negative" : cents > 0n ? "positive" : "zero"}>
    {rolling ? <><span aria-hidden="true">{visual}</span><span className="sr-only">{final.text}</span></> : visual}
  </span>;
}
