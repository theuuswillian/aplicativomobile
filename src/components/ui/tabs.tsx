import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

/* Abas no padrão shadcn/ui (Radix) com indicador em pílula que desliza até a aba ativa. */
export const Tabs = TabsPrimitive.Root;
export const TabsContent = TabsPrimitive.Content;

export function TabsList({ className, children, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  const listRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const active = list.querySelector<HTMLElement>("[role='tab'][data-state='active']");
      setPill(active ? { left: active.offsetLeft, width: active.offsetWidth } : null);
    };
    measure();
    // A aba ativa muda via atributo data-state; o tamanho muda com fonte/viewport.
    const mutations = new MutationObserver(measure);
    mutations.observe(list, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    resize?.observe(list);
    return () => { mutations.disconnect(); resize?.disconnect(); };
  }, []);

  return <TabsPrimitive.List ref={listRef} data-slot="tabs-list"
    className={cn("relative inline-flex items-center gap-0.5 rounded-control border border-border bg-background p-[3px]", className)} {...props}>
    <span aria-hidden="true" className={cn("absolute top-[3px] bottom-[3px] left-0 rounded-lg bg-elevated shadow-[0_1px_2px_rgb(0_0_0/20%)] transition-[translate,width] duration-200 ease-out-soft", !pill && "opacity-0")}
      style={pill ? { width: pill.width, translate: `${pill.left}px 0` } : undefined} />
    {children}
  </TabsPrimitive.List>;
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return <TabsPrimitive.Trigger data-slot="tabs-trigger"
    className={cn("relative z-[1] inline-flex min-h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-0 bg-transparent px-3 text-[13px] font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground data-[state=active]:text-foreground", className)}
    {...props} />;
}
