import { Palette } from "lucide-react";
import { Card } from "../../components/ui";
import { cn } from "../../lib/utils";
import type { Theme } from "../../types/app";
import { THEME_OPTIONS, effectiveThemeLabel } from "./settings";

type Props = {
  theme: Theme;
  effectiveTheme: "dark" | "light";
  onThemeChange: (theme: Theme) => void;
  balancesHidden: boolean;
  onToggleBalancesHidden: () => void;
};

/** Cartão de aparência de Ajustes: tema claro, escuro ou do sistema, e ocultar saldos. */
export function AppearanceCard({ theme, effectiveTheme, onThemeChange, balancesHidden, onToggleBalancesHidden }: Props) {
  return <Card className="settings-appearance-card bg-background" title="Aparência" titleId="settings-appearance-title" icon={Palette} caption="Tema e exibição de valores">
    <div className="grid gap-1.5">
      <span id="settings-theme-label" className="text-[13px] font-medium text-foreground">Tema</span>
      <div className="grid grid-cols-3 gap-0.5 rounded-control border border-border bg-surface p-[3px]" role="radiogroup" aria-labelledby="settings-theme-label">
        {THEME_OPTIONS.map((option) => <button key={option.value} type="button" role="radio" aria-checked={theme === option.value}
          className={cn("min-h-11 cursor-pointer rounded-lg border-0 bg-transparent px-2 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground lg:min-h-10", theme === option.value && "bg-elevated text-foreground")}
          onClick={() => onThemeChange(option.value)}>{option.label}</button>)}
      </div>
      {theme === "system" && <p className="m-0 text-[13px] text-muted-foreground">Seguindo o tema do sistema: {effectiveThemeLabel(effectiveTheme)} no momento.</p>}
    </div>
    <label className="consent-row">
      <input type="checkbox" checked={balancesHidden} onChange={onToggleBalancesHidden} />
      <span className="grid gap-0.5"><strong className="font-medium text-foreground">Ocultar saldos</strong><small className="text-[13px] text-muted-foreground">Os valores aparecem como ••• até você mostrar de novo.</small></span>
    </label>
  </Card>;
}
