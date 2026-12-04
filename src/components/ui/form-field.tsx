import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

type FormFieldProps = ComponentProps<"input"> & {
  hint?: ReactNode;
  label: string;
};

export function FormField({
  "aria-describedby": ariaDescribedBy,
  className,
  hint,
  id,
  label,
  ...props
}: FormFieldProps) {
  const hintId = id && hint ? `${id}-hint` : undefined;
  const descriptionIds = [ariaDescribedBy, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium text-zinc-300">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={descriptionIds}
        className={cn(
          "h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3.5 text-sm text-white outline-none transition duration-200 placeholder:text-zinc-600 focus:border-white/25 focus:ring-2 focus:ring-white/[0.07] disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
      {hint ? <p id={hintId} className="text-xs leading-5 text-zinc-500">{hint}</p> : null}
    </div>
  );
}
