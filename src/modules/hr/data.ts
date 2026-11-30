import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { MemberIdentity, MemberRosterRow } from "@/modules/hr/types";

export async function getKnownMembers(): Promise<MemberIdentity[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("members")
    .select("id, full_name, ieee_id, created_at, updated_at")
    .order("full_name");

  if (error || !data) {
    return [];
  }

  return data.map((member) => ({
    createdAt: member.created_at,
    fullName: member.full_name,
    ieeeId: member.ieee_id,
    id: member.id,
    updatedAt: member.updated_at,
  }));
}

export async function getMandateRoster(
  mandateId: string,
  searchQuery = "",
): Promise<MemberRosterRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("mandate_members")
    .select(
      "id, registered_at, member:members!inner(id, full_name, ieee_id, created_at, updated_at)",
    )
    .eq("mandate_id", mandateId)
    .order("registered_at", { ascending: false });

  if (error || !data) {
    return [];
  }

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();

  return data.flatMap((registration) => {
    const member = Array.isArray(registration.member)
      ? registration.member[0]
      : registration.member;

    if (!member) {
      return [];
    }

    if (
      normalizedQuery &&
      !member.full_name.toLocaleLowerCase().includes(normalizedQuery) &&
      !member.ieee_id.toLocaleLowerCase().includes(normalizedQuery)
    ) {
      return [];
    }

    return [
      {
        createdAt: member.created_at,
        fullName: member.full_name,
        ieeeId: member.ieee_id,
        id: member.id,
        registeredAt: registration.registered_at,
        registrationId: registration.id,
        updatedAt: member.updated_at,
      },
    ];
  });
}
