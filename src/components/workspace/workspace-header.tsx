import Link from "next/link";

import { AppLogo } from "@/components/branding/app-logo";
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
        <Link href="/workspace" className="group flex items-center">
          <span className="flex h-11 w-28 items-center rounded-xl border border-white/10 bg-white/[0.04] px-3 transition group-hover:bg-white/[0.07] sm:w-32">
            <AppLogo priority className="w-full" />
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
