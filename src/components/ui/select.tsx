"use client";

import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

export type SelectOption = {
  disabled?: boolean;
  label: string;
  value: string;
};

export function Select({
  ariaLabel,
  className,
  defaultValue,
  disabled,
  id,
  name,
  onValueChange,
  options,
  placeholder = "Select",
  required,
  value,
}: {
  ariaLabel: string;
  className?: string;
  defaultValue?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  onValueChange?: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  required?: boolean;
  value?: string;
}) {
  return (
    <SelectPrimitive.Root
      id={id}
      name={name}
      required={required}
      disabled={disabled}
      items={options}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (next !== null) onValueChange?.(next);
      }}
    >
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className={cn(
          "flex h-10 min-w-0 items-center justify-between gap-2 rounded-xl border border-white/10 bg-zinc-950/90 px-3 text-left text-sm text-zinc-200 outline-none transition hover:border-white/15 focus-visible:border-white/25 focus-visible:ring-2 focus-visible:ring-white/10 data-[disabled]:cursor-not-allowed data-[disabled]:border-white/[0.06] data-[disabled]:bg-white/[0.025] data-[disabled]:text-zinc-600",
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon className="text-zinc-500">
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner sideOffset={6} className="z-[100] outline-none">
          <SelectPrimitive.Popup className="max-h-[min(20rem,var(--available-height))] min-w-[var(--anchor-width)] origin-[var(--transform-origin)] overflow-y-auto rounded-xl border border-white/10 bg-[#0b0b0c]/98 p-1.5 text-zinc-200 shadow-2xl shadow-black/70 outline-none backdrop-blur-xl">
            <SelectPrimitive.List>
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className="grid min-h-9 cursor-default grid-cols-[1rem_1fr] items-center gap-2 rounded-lg px-2.5 text-sm outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-white data-[selected]:text-white"
                >
                  <SelectPrimitive.ItemIndicator className="text-zinc-200">
                    <Check className="size-3.5" aria-hidden="true" />
                  </SelectPrimitive.ItemIndicator>
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
