import { z } from "zod";
import type { AttendanceCustomResponse, AttendanceFormField } from "@/modules/hr/attendance-types";

const email = z.string().email();
const phone = /^[0-9+() .-]{3,32}$/;
const number = /^-?[0-9]+(?:\.[0-9]+)?$/;

export function validateCustomResponses(fields: AttendanceFormField[], raw: unknown): { data?: AttendanceCustomResponse[]; error?: string } {
  if (!Array.isArray(raw) || raw.length > 40) return { error: "Invalid custom field responses." };
  const provided = new Map(raw.flatMap((item) => item && typeof item === "object" && "fieldId" in item ? [[String(item.fieldId), (item as { value?: unknown }).value]] : []));
  const data: AttendanceCustomResponse[] = [];
  for (const field of fields) {
    const value = provided.get(field.id);
    const empty = value === undefined || value === null || value === "" || (field.type === "checkbox" && value !== true);
    if (field.required && empty) return { error: `${field.label} is required.` };
    if (empty) continue;
    if (field.type === "checkbox") {
      if (typeof value !== "boolean") return { error: `${field.label} is invalid.` };
    } else if (typeof value !== "string") return { error: `${field.label} is invalid.` };
    const text = typeof value === "string" ? value.trim() : "";
    if (field.type === "short_text" && text.length > 250) return { error: `${field.label} is too long.` };
    if (field.type === "long_text" && text.length > 2000) return { error: `${field.label} is too long.` };
    if (field.type === "email" && !email.safeParse(text).success) return { error: `${field.label} must be a valid email.` };
    if (field.type === "phone" && !phone.test(text)) return { error: `${field.label} must be a valid phone number.` };
    if (field.type === "number" && !number.test(text)) return { error: `${field.label} must be a valid number.` };
    if (field.type === "dropdown" && !field.options.includes(text)) return { error: `${field.label} has an invalid selection.` };
    data.push({ fieldId: field.id, label: field.label, type: field.type, value: field.type === "checkbox" ? true : text });
  }
  if ([...provided.keys()].some((id) => !fields.some((field) => field.id === id))) return { error: "An unknown custom field was submitted." };
  return { data };
}

export function responsesFromFormData(fields: AttendanceFormField[], form: FormData) {
  return fields.map((field) => ({ fieldId: field.id, value: field.type === "checkbox" ? form.get(`custom_${field.id}`) === "on" : String(form.get(`custom_${field.id}`) ?? "") }));
}
