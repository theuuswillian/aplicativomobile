import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// O tailwind-merge precisa conhecer os tamanhos de texto próprios (text-title/section/body/caption),
// senão "text-section text-foreground" seria tratado como conflito de cor e um dos dois sumiria.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["title", "section", "body", "caption", "display", "figure", "amount"] }],
      "shadow": [{ shadow: ["overlay", "surface"] }],
      "rounded": [{ rounded: ["card", "control", "pill"] }],
    },
  },
});

/** Junta classes condicionais e resolve conflitos do Tailwind (padrão shadcn/ui). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
