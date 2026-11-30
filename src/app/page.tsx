import { redirect } from "next/navigation";

import { getAuthorizedOfficer } from "@/lib/auth/authorization";

export const instant = false;

export default async function Home() {
  const officer = await getAuthorizedOfficer();

  redirect(officer ? "/workspace" : "/login");
}
