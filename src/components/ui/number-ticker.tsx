import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type NumberTickerProps = {
  /** Valor final (na unidade que `format` espera, ex.: reais). */
  value: number;
  /** Formata o número exibido (ex.: formatBRL). */
  format: (value: number) => string;
  /** Quando os saldos estão ocultos, mostra a máscara e não anima. */
  masked?: boolean;
  mask?: string;
  /** Duração da contagem em ms. */
  duration?: number;
  className?: string;
};

const prefersReducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

/**
 * Valor que conta do número anterior até o novo (na primeira exibição, a partir de zero).
 * Respeita "reduzir movimento" e a máscara de saldos ocultos. Leitores de tela recebem só o valor
 * final (texto oculto visualmente); os quadros intermediários ficam aria-hidden.
 */
export function NumberTicker({ value, format, masked = false, mask = "R$ ••••••", duration = 900, className }: NumberTickerProps) {
  const [shown, setShown] = useState(() => (masked || prefersReducedMotion() ? value : 0));
  const fromRef = useRef(shown);
  const frameRef = useRef(0);

  useEffect(() => {
    if (masked || prefersReducedMotion() || !Number.isFinite(value)) {
      cancelAnimationFrame(frameRef.current);
      fromRef.current = value;
      setShown(value);
      return;
    }
    const from = fromRef.current;
    if (from === value) return;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const current = from + (value - from) * easeOutExpo(progress);
      fromRef.current = current;
      setShown(progress >= 1 ? value : current);
      if (progress < 1) frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameRef.current);
  }, [value, masked, duration]);

  if (masked) return <span className={cn("tabular-nums", className)}>{mask}</span>;
  // Arredonda para centavos durante a animação para não piscar casas extras.
  const display = format(Math.round(shown * 100) / 100);
  const final = format(value);
  return <span className={cn("tabular-nums", className)}>
    <span aria-hidden="true">{display}</span>
    <span className="sr-only">{final}</span>
  </span>;
}
