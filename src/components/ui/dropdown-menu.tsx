import type { ComponentProps } from "react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/utils";
import { portalContainer } from "./portal";

/* Menu suspenso no padrão shadcn/ui (Radix). Usado no "⋯" de contas e cartões. */
export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
export const DropdownMenuGroup = DropdownMenuPrimitive.Group;

export function DropdownMenuContent({ className, sideOffset = 6, align = "end", ...props }: ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  return <DropdownMenuPrimitive.Portal container={portalContainer()}>
    <DropdownMenuPrimitive.Content data-slot="dropdown-menu-content" sideOffset={sideOffset} align={align}
      className={cn("z-[80] grid min-w-44 gap-0.5 rounded-control border border-border bg-popover p-1 text-popover-foreground shadow-overlay outline-none data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in motion-reduce:data-[state]:animate-none", className)}
      {...props} />
  </DropdownMenuPrimitive.Portal>;
}

type ItemProps = ComponentProps<typeof DropdownMenuPrimitive.Item> & { variant?: "default" | "destructive" };

export function DropdownMenuItem({ className, variant = "default", ...props }: ItemProps) {
  return <DropdownMenuPrimitive.Item data-slot="dropdown-menu-item" data-variant={variant}
    className={cn(
      "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent [&_svg]:shrink-0",
      variant === "destructive" ? "text-negative-on-soft data-[highlighted]:bg-negative-soft [&_svg]:text-negative-on-soft" : "text-foreground [&_svg]:text-muted-foreground",
      className,
    )} {...props} />;
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof DropdownMenuPrimitive.Label>) {
  return <DropdownMenuPrimitive.Label className={cn("px-2.5 py-1.5 text-caption font-medium text-muted-foreground", className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return <DropdownMenuPrimitive.Separator className={cn("-mx-1 my-1 h-px bg-border", className)} {...props} />;
}
