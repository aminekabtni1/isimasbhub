"use client";

import { CalendarDays, ChevronDown } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { AccessIndicator } from "@/components/workspace/access-indicator";
import type { MandateSummary } from "@/lib/auth/authorization";

export function MandateSelector({
  mandates,
  selectedMandateId,
}: {
  mandates: MandateSummary[];
  selectedMandateId?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMandate = mandates.find((mandate) => mandate.status === "active") ?? mandates[0];
  const selectedId = selectedMandateId ?? initialMandate?.id ?? "";
  const selectedMandate = mandates.find((mandate) => mandate.id === selectedId);

  if (!initialMandate) {
    return (
      <div className="flex h-10 items-center gap-2 rounded-xl border border-white/[0.08] bg-black/20 px-3 text-sm text-zinc-500">
        <CalendarDays className="size-4" aria-hidden="true" />
        No mandate available
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative flex h-10 items-center gap-2 rounded-xl border border-white/[0.09] bg-black/20 pl-3 pr-9 text-sm text-zinc-300 transition hover:border-white/15">
        <CalendarDays className="size-4 text-zinc-500" aria-hidden="true" />
        <span className="sr-only">Mandate</span>
        <select
          value={selectedId}
          onChange={(event) => {
            const next = new URLSearchParams(searchParams.toString());
            next.set("mandate", event.target.value);
            next.delete("q");
            router.replace(`${pathname}?${next.toString()}`);
          }}
          className="appearance-none bg-transparent pr-1 font-medium text-zinc-200 outline-none"
        >
          {mandates.map((mandate) => (
            <option key={mandate.id} value={mandate.id} className="bg-zinc-950 text-zinc-100">
              {mandate.name}{mandate.status === "archived" ? " · Archived" : ""}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 size-3.5 text-zinc-500"
          aria-hidden="true"
        />
      </label>
      {selectedMandate?.status === "archived" ? <AccessIndicator kind="archived" /> : null}
    </div>
  );
}
