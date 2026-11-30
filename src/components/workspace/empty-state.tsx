import { Inbox } from "lucide-react";

export function EmptyState({
  description,
  title,
}: {
  description: string;
  title: string;
}) {
  return (
    <div className="flex min-h-52 flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.09] bg-black/10 px-6 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.035]">
        <Inbox className="size-4 text-zinc-500" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-sm font-medium text-zinc-300">{title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-6 text-zinc-600">{description}</p>
    </div>
  );
}
