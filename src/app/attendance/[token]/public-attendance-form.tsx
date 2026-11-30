"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

export function PublicAttendanceForm({ token }: { token: string }) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    try {
      const response = await fetch(`/api/attendance/${token}`, {
        body: JSON.stringify({
          fullName: form.get("fullName"),
          ieeeId: form.get("ieeeId"),
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const result = (await response.json()) as { message?: string };
      setMessage(result.message ?? "Attendance could not be submitted.");
      setSuccess(response.ok);
      if (response.ok) formElement.reset();
    } catch {
      setMessage("Attendance could not be submitted. Check your connection and try again.");
      setSuccess(false);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-5">
      <FormField
        id="attendance-full-name"
        name="fullName"
        label="Full name"
        autoComplete="name"
        maxLength={200}
        required
      />
      <FormField
        id="attendance-ieee-id"
        name="ieeeId"
        label="IEEE ID"
        inputMode="numeric"
        maxLength={64}
        required
        hint="Enter the ID exactly as issued, including leading zeros."
      />
      {message ? (
        <p
          role="status"
          className={
            success
              ? "rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-4 py-3 text-sm text-emerald-100"
              : "rounded-xl border border-red-300/15 bg-red-300/[0.06] px-4 py-3 text-sm text-red-100"
          }
        >
          {message}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-xl bg-zinc-100 text-base text-zinc-950 hover:bg-white"
      >
        {pending ? "Submitting…" : "Submit attendance"}
      </Button>
      <p className="text-center text-xs leading-5 text-zinc-600">
        Your submission may be reviewed by the authorized HR officer.
      </p>
    </form>
  );
}
