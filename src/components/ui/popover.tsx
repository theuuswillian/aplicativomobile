import type { ComponentProps } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "@/lib/utils";
import { portalContainer } from "./portal";

/* Popover no padrão shadcn/ui (Radix). Base do seletor de datas. */
export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;
export const PopoverClose = PopoverPrimitive.Close;

export function PopoverContent({ className, align = "start", sideOffset = 6, ...props }: ComponentProps<typeof PopoverPrimitive.Content>) {
  return <PopoverPrimitive.Portal container={portalContainer()}>
    <PopoverPrimitive.Content data-slot="popover-content" align={align} sideOffset={sideOffset} collisionPadding={8}
      className={cn("z-[80] rounded-card border border-border bg-popover p-3 text-popover-foreground shadow-overlay outline-none data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in motion-reduce:data-[state]:animate-none", className)}
      {...props} />
  </PopoverPrimitive.Portal>;
}
