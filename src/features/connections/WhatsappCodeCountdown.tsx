import { useEffect, useState } from "react";

/** Formata o tempo restante como mm:ss (00:00 quando zerado). */
export function formatCountdown(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** Contador regressivo do código de vinculação do WhatsApp (expira em 10 minutos). */
export function WhatsappCodeCountdown({ expiresAt }: { expiresAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const remaining = new Date(expiresAt).getTime() - now;
  if (remaining <= 0) return <span>Código expirado — gere outro código.</span>;
  return <span className="tabular-nums">Expira em {formatCountdown(remaining)}.</span>;
}
