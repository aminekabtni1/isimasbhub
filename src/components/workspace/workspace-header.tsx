import Link from "next/link";

import { MandateSelector } from "@/components/workspace/mandate-selector";
import { OfficerMenu } from "@/components/workspace/officer-menu";
import type { AuthorizedOfficer, MandateSummary } from "@/lib/auth/authorization";

export function WorkspaceHeader({
  mandates,
  officer,
  selectedMandateId,
}: {
  mandates: MandateSummary[];
  officer: AuthorizedOfficer;
  selectedMandateId?: string;
}) {
  return (
    <header className="border-b border-white/[0.07] bg-black/20 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <Link href="/workspace" className="group flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.055] text-xs font-semibold tracking-[0.16em] text-white transition group-hover:bg-white/[0.08]">
            IS
          </span>
          <span>
            <span className="block text-sm font-semibold tracking-tight text-white">ISIMA SBHub</span>
            <span className="block text-xs text-zinc-500">Officer workspace</span>
          </span>
        </Link>
        <div className="order-3 w-full md:order-none md:w-auto">
          <MandateSelector mandates={mandates} selectedMandateId={selectedMandateId} />
        </div>
        <OfficerMenu officer={officer} />
      </div>
    </header>
  );
}
