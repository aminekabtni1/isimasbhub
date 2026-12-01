import { CalendarDays, LockKeyhole, MapPin } from "lucide-react";
import { notFound } from "next/navigation";

import { AppLogo } from "@/components/branding/app-logo";
import { createPublicClient } from "@/lib/supabase/public";

import { PublicAttendanceForm } from "./public-attendance-form";

export const instant = false;

export default async function AttendancePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();

  let event: {
    attendance_open: boolean;
    event_date: string;
    name: string;
    unit: { code: string; name: string } | { code: string; name: string }[];
  } | null = null;
  try {
    const supabase = createPublicClient();
    const result = await supabase.rpc("get_public_attendance_event", {
      event_token: token,
    });
    const publicEvent = result.data?.[0];
    event = publicEvent
      ? {
          attendance_open: publicEvent.attendance_open,
          event_date: publicEvent.event_date,
          name: publicEvent.name,
          unit: { code: publicEvent.unit_code, name: publicEvent.unit_code },
        }
      : null;
  } catch {
    event = null;
  }
  if (!event) notFound();
  const unit = Array.isArray(event.unit) ? event.unit[0] : event.unit;

  return (
    <main className="workspace-surface relative min-h-svh overflow-hidden bg-[#070707] px-4 py-10 text-zinc-100 sm:py-16">
      <div className="workspace-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="pointer-events-none absolute left-1/2 top-0 size-[28rem] -translate-x-1/2 rounded-full bg-white/[0.045] blur-3xl" aria-hidden="true" />
      <section className="relative z-10 mx-auto w-full max-w-md rounded-3xl border border-white/[0.09] bg-black/55 p-6 shadow-2xl shadow-black/50 backdrop-blur-xl sm:p-8">
        <div className="flex items-center">
          <span className="flex h-12 w-28 items-center rounded-xl border border-white/10 bg-white/[0.04] px-3 sm:w-32">
            <AppLogo priority className="w-full" />
          </span>
        </div>
        <div className="mt-8">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-white sm:text-3xl">{event.name}</h1>
          <div className="mt-5 flex flex-wrap gap-4 text-sm text-zinc-400">
            <span className="inline-flex items-center gap-2"><CalendarDays className="size-4" aria-hidden="true" />{new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date(`${event.event_date}T00:00:00`))}</span>
            <span className="inline-flex items-center gap-2"><MapPin className="size-4" aria-hidden="true" />{unit?.code}</span>
          </div>
        </div>
        {event.attendance_open ? (
          <PublicAttendanceForm token={token} />
        ) : (
          <div className="mt-8 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6 text-center">
            <LockKeyhole className="mx-auto size-5 text-zinc-500" aria-hidden="true" />
            <h2 className="mt-4 font-medium text-zinc-200">Attendance is closed</h2>
          </div>
        )}
      </section>
    </main>
  );
}
