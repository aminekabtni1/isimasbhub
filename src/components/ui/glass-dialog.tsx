"use client";

import { X } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type GlassDialogProps = {
  children: ReactNode;
  description: string;
  title: string;
  trigger: ReactNode;
  triggerClassName?: string;
};

export function GlassDialog({
  children,
  description,
  title,
  trigger,
  triggerClassName,
}: GlassDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={cn(
          "h-10 rounded-xl border-white/10 bg-white/[0.035] px-4 text-zinc-300 hover:bg-white/[0.07] hover:text-white",
          triggerClassName,
        )}
        onClick={() => dialogRef.current?.showModal()}
      >
        {trigger}
      </Button>
      <dialog
        ref={dialogRef}
        className="m-auto w-[min(92vw,34rem)] rounded-3xl border border-white/10 bg-[#111]/95 p-0 text-zinc-100 shadow-2xl shadow-black/70 backdrop:bg-black/75 backdrop:backdrop-blur-sm"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            dialogRef.current?.close();
          }
        }}
      >
        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-5">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-white">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-zinc-400">{description}</p>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Close dialog"
              className="rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white"
              onClick={() => dialogRef.current?.close()}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
          <div className="mt-7">{children}</div>
        </div>
      </dialog>
    </>
  );
}
