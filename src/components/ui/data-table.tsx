import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export function DataTable({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-white/[0.08] bg-black/15",
        className,
      )}
      {...props}
    />
  );
}

export function Table({ className, ...props }: ComponentProps<"table">) {
  return <table className={cn("w-full border-collapse text-left", className)} {...props} />;
}

export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      className={cn(
        "border-b border-white/[0.08] bg-white/[0.025] px-4 py-3 text-xs font-medium uppercase tracking-[0.14em] text-zinc-500",
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: ComponentProps<"td">) {
  return (
    <td
      className={cn("border-b border-white/[0.06] px-4 py-3.5 text-sm text-zinc-300", className)}
      {...props}
    />
  );
}
