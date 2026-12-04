"use client";

import { CalendarDays } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Select } from "@/components/ui/select";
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
      <div className="relative flex items-center">
        <CalendarDays className="size-4 text-zinc-500" aria-hidden="true" />
        <Select
          ariaLabel="Mandate"
          value={selectedId}
          onValueChange={(value) => {
            const next = new URLSearchParams(searchParams.toString());
            next.set("mandate", value);
            next.delete("q");
            router.replace(`${pathname}?${next.toString()}`);
          }}
          className="ml-2 min-w-40 pl-3 font-medium"
          options={mandates.map((mandate) => ({
            value: mandate.id,
            label: `${mandate.name}${mandate.status === "archived" ? " · Archived" : ""}`,
          }))}
        />
      </div>
      {selectedMandate?.status === "archived" ? <AccessIndicator kind="archived" /> : null}
    </div>
  );
}
