import { Archive, Eye, ShieldCheck } from "lucide-react";

import { cn } from "@/lib/utils";

type AccessIndicatorProps = {
  kind: "protected" | "read-only" | "archived";
};

const indicatorConfig = {
  protected: {
    icon: ShieldCheck,
    label: "Protected workspace",
  },
  "read-only": {
    icon: Eye,
    label: "Executive read-only",
  },
  archived: {
    icon: Archive,
    label: "Archived mandate",
  },
};

export function AccessIndicator({ kind }: AccessIndicatorProps) {
  const { icon: Icon, label } = indicatorConfig[kind];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium",
        kind === "protected" && "border-white/10 bg-white/[0.04] text-zinc-300",
        kind === "read-only" && "border-sky-300/15 bg-sky-300/[0.055] text-sky-100",
        kind === "archived" && "border-amber-200/15 bg-amber-200/[0.05] text-amber-100",
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
