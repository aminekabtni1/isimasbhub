"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { getOfficerIdentity } from "@/lib/auth/officer-identities";
import { createClient } from "@/lib/supabase/server";

const loginSchema = z.object({
  password: z.string().min(1).max(256),
  username: z.string().min(1).max(64),
});

function rejectLogin(reason: "invalid" | "unauthorized"): never {
  redirect(`/login?error=${reason}`);
}

export async function login(formData: FormData) {
  const parsed = loginSchema.safeParse({
    password: formData.get("password"),
    username: formData.get("username"),
  });

  if (!parsed.success) {
    rejectLogin("invalid");
  }

  const identity = getOfficerIdentity(parsed.data.username);

  if (!identity) {
    rejectLogin("invalid");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: identity.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    rejectLogin("invalid");
  }

  const { data: account, error: accountError } = await supabase
    .from("officer_accounts")
    .select("username, role, unit_id, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (
    accountError ||
    !account ||
    !account.is_active ||
    account.username !== identity.username ||
    account.role !== identity.role
  ) {
    await supabase.auth.signOut();
    rejectLogin("unauthorized");
  }

  const { data: unit, error: unitError } = await supabase
    .from("organizational_units")
    .select("code")
    .eq("id", account.unit_id)
    .maybeSingle();

  if (unitError || !unit || unit.code !== identity.unitCode) {
    await supabase.auth.signOut();
    rejectLogin("unauthorized");
  }

  redirect("/workspace");
}
