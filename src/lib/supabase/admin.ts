import "server-only";

import { createClient } from "@supabase/supabase-js";

import { env } from "@/config/env";

export function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();

  if (!secretKey) {
    throw new Error("SUPABASE_SECRET_KEY is required for public attendance submissions.");
  }

  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, secretKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}
