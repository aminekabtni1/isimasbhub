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
  page = 1,
  pageSize = 50,
): Promise<{ rows: MemberRosterRow[]; total: number; page: number; pageSize: number }> {
  const supabase = await createClient();
  const normalizedQuery = searchQuery.trim().slice(0, 200);
  const safePage = Math.max(1, Math.trunc(page));
  const offset = (safePage - 1) * pageSize;
  let query = supabase
    .from("mandate_members")
    .select(
      "id, registered_at, member:members!inner(id, full_name, ieee_id, created_at, updated_at)",
      { count: "exact" },
    )
    .eq("mandate_id", mandateId)
    .order("registered_at", { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (normalizedQuery) {
    const escaped = normalizedQuery.replaceAll("%", "\\%").replaceAll(",", "\\,");
    query = query.or(`full_name.ilike.%${escaped}%,ieee_id.ilike.%${escaped}%`, {
      referencedTable: "members",
    });
  }

  const { data, error, count } = await query;

  if (error || !data) {
    return { rows: [], total: 0, page: safePage, pageSize };
  }

  const rows = data.flatMap((registration) => {
    const member = Array.isArray(registration.member)
      ? registration.member[0]
      : registration.member;

    if (!member) {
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

  return { rows, total: count ?? rows.length, page: safePage, pageSize };
}
