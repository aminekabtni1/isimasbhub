"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import type { AttendanceFormField } from "@/modules/hr/attendance-types";
import { responsesFromFormData, validateCustomResponses } from "@/modules/hr/attendance-custom-fields";

export function PublicAttendanceForm({ token, fullNameRequired, ieeeIdRequired, fields }: { token: string; fullNameRequired: boolean; ieeeIdRequired: boolean; fields: AttendanceFormField[] }) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const customResponses = responsesFromFormData(fields, form);
    const validation = validateCustomResponses(fields, customResponses);
    if (validation.error) { setMessage(validation.error); setSuccess(false); setPending(false); return; }

    try {
      const response = await fetch(`/api/attendance/${token}`, {
        body: JSON.stringify({
          fullName: form.get("fullName"),
          ieeeId: form.get("ieeeId"),
          customResponses,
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
        required={fullNameRequired}
        hint={fullNameRequired ? undefined : "Optional for this event."}
      />
      {fields.map((field) => <div key={field.id} className="space-y-2">
        {field.type === "checkbox" ? <label className="flex items-center gap-3 text-sm text-zinc-300"><input type="checkbox" name={`custom_${field.id}`} required={field.required} />{field.label}{field.required ? " *" : ""}</label> : field.type === "dropdown" ? <><label htmlFor={`custom_${field.id}`} className="text-sm font-medium text-zinc-300">{field.label}</label><select id={`custom_${field.id}`} name={`custom_${field.id}`} required={field.required} className="h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3.5 text-sm text-white"><option value="">Select</option>{field.options.map((option) => <option key={option} value={option} className="bg-zinc-950">{option}</option>)}</select></> : field.type === "long_text" ? <><label htmlFor={`custom_${field.id}`} className="text-sm font-medium text-zinc-300">{field.label}</label><textarea id={`custom_${field.id}`} name={`custom_${field.id}`} required={field.required} maxLength={2000} rows={4} className="w-full rounded-xl border border-white/10 bg-black/20 px-3.5 py-3 text-sm text-white" /></> : <FormField id={`custom_${field.id}`} name={`custom_${field.id}`} label={field.label} required={field.required} maxLength={field.type === "short_text" ? 250 : field.type === "phone" ? 32 : undefined} type={field.type === "email" ? "email" : field.type === "number" ? "number" : "text"} inputMode={field.type === "phone" ? "tel" : undefined} />}
      </div>)}
      <FormField
        id="attendance-ieee-id"
        name="ieeeId"
        label="IEEE ID"
        inputMode="numeric"
        maxLength={64}
        required={ieeeIdRequired}
        hint={ieeeIdRequired ? "Enter the ID exactly as issued, including leading zeros." : "Optional. Guests may leave this blank."}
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
