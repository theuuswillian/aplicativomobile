import type { ComponentProps } from "react";
import { DayPicker, type ChevronProps } from "react-day-picker";
import { ptBR } from "react-day-picker/locale/pt-BR";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

function CalendarChevron({ orientation, className }: ChevronProps) {
  const Icon = orientation === "left" ? ChevronLeft : orientation === "right" ? ChevronRight : orientation === "up" ? ChevronUp : ChevronDown;
  return <Icon size={18} strokeWidth={1.75} className={className} aria-hidden="true" />;
}

/** Calendário no padrão shadcn/ui (react-day-picker), em português do Brasil e com os tokens do app. */
export function Calendar({ className, classNames, showOutsideDays = true, ...props }: ComponentProps<typeof DayPicker>) {
  return <DayPicker
    locale={ptBR}
    showOutsideDays={showOutsideDays}
    className={cn("w-fit select-none", className)}
    classNames={{
      root: "relative",
      months: "relative flex flex-col gap-4",
      month: "grid gap-3",
      month_caption: "flex h-9 items-center px-1",
      caption_label: "text-sm font-semibold capitalize text-foreground",
      nav: "absolute top-0 right-0 z-[1] flex items-center gap-1",
      button_previous: "inline-grid size-9 cursor-pointer place-items-center rounded-control border border-border bg-elevated text-foreground transition-colors hover:border-ring disabled:cursor-not-allowed disabled:opacity-40",
      button_next: "inline-grid size-9 cursor-pointer place-items-center rounded-control border border-border bg-elevated text-foreground transition-colors hover:border-ring disabled:cursor-not-allowed disabled:opacity-40",
      month_grid: "border-collapse",
      weekdays: "flex",
      weekday: "w-10 text-center text-caption font-medium capitalize text-muted-foreground",
      week: "mt-1 flex",
      day: "group/day relative size-10 p-0 text-center text-sm",
      day_button: "inline-grid size-10 cursor-pointer place-items-center rounded-control border border-transparent bg-transparent font-medium tabular-nums text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed",
      selected: "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary-hover",
      today: "[&>button]:border-ring",
      outside: "[&>button]:text-subtle",
      disabled: "[&>button]:opacity-35 [&>button]:hover:bg-transparent",
      hidden: "invisible",
      ...classNames,
    }}
    components={{ Chevron: CalendarChevron }}
    {...props}
  />;
}
