import { Folder, LockKeyhole } from "lucide-react";

export function DocumentFolderCard({
  description,
  title,
}: {
  description: string;
  title: string;
}) {
  return (
    <article className="group rounded-2xl border border-white/[0.08] bg-black/15 p-5 transition duration-200 hover:border-white/[0.14] hover:bg-white/[0.035]">
      <div className="flex items-start justify-between gap-4">
        <span className="flex size-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.045]">
          <Folder className="size-4 text-zinc-300" aria-hidden="true" />
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs text-zinc-600">
          <LockKeyhole className="size-3" aria-hidden="true" />
          Protected
        </span>
      </div>
      <h3 className="mt-5 text-base font-medium text-zinc-100">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-zinc-500">{description}</p>
    </article>
  );
}
